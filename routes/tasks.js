const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getDb } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');
const ComfyUIService = require('../services/comfyui');
const { buildOverrides } = require('../services/workflow-parser');
const { resolveWorkflowPath } = require('../services/workflow-path');

const router = express.Router();

const upload = multer({ dest: path.join(__dirname, '..', 'uploads', 'temp'), limits: { fileSize: 50 * 1024 * 1024 } });

function getComfyUIUrl(serverId, userId) {
  const db = getDb();
  if (serverId) {
    const server = db.prepare('SELECT url FROM comfyui_servers WHERE id=?').get(serverId);
    if (server) return server.url;
  }
  // User's personal ComfyUI address
  if (userId) {
    const user = db.prepare('SELECT comfyui_url FROM users WHERE id=?').get(userId);
    if (user && user.comfyui_url) return user.comfyui_url;
  }
  const row = db.prepare("SELECT value FROM settings WHERE key='comfyui_url'").get();
  return row ? row.value : 'http://127.0.0.1:8188';
}

// Submit a generation task
router.post('/', authMiddleware, upload.fields([{ name: 'images', maxCount: 5 }, { name: 'files', maxCount: 10 }]), async (req, res) => {
  const db = getDb();
  const { app_id, prompt, negative_prompt, server_id } = req.body;

  if (!app_id) return res.status(400).json({ error: '请指定应用' });

  const app = db.prepare('SELECT * FROM apps WHERE id=? AND is_published=1').get(app_id);
  if (!app) return res.status(404).json({ error: '应用不存在或未上架' });

  // Check ComfyUI connection
  const comfyUrl = getComfyUIUrl(server_id, req.user.id);
  const comfy = new ComfyUIService(comfyUrl);
  const status = await comfy.checkConnection();
  if (!status.connected) {
    return res.status(503).json({ error: 'ComfyUI 服务未连接: ' + status.error });
  }

  // Collect uploaded files (supports both 'images' and 'files' field names)
  const uploadedFiles = [];
  const allFiles = [...(req.files?.images || []), ...(req.files?.files || [])];
  if (allFiles.length > 0) {
    for (const file of allFiles) {
      try {
        const uploadedName = await comfy.uploadImage(file.path, file.originalname);
        uploadedFiles.push(uploadedName);
        fs.unlinkSync(file.path); // Cleanup temp
      } catch (err) {
        return res.status(500).json({ error: '图片上传到 ComfyUI 失败: ' + err.message });
      }
    }
  }

  // Resolve workflow path
  const workflowPath = resolveWorkflowPath(app.workflow_file);
  if (!workflowPath) {
    return res.status(400).json({ error: '非法的工作流文件路径: ' + app.workflow_file });
  }
  if (!fs.existsSync(workflowPath)) {
    return res.status(400).json({ error: '工作流文件不存在: ' + app.workflow_file });
  }

  // Build overrides using workflow config (or fallback to legacy)
  let overrides = {};
  let workflowConfig = null;
  try { workflowConfig = JSON.parse(app.workflow_config || 'null'); } catch (_) {}

  if (workflowConfig && workflowConfig.controls && workflowConfig.controls.length > 0) {
    // New dynamic config system
    const formValues = {};
    for (const key of Object.keys(req.body)) {
      if (key !== 'app_id' && key !== 'prompt' && key !== 'negative_prompt') {
        formValues[key] = req.body[key];
      }
    }
    // Build file mapping from file_node_ fields
    for (const key of Object.keys(req.body)) {
      if (key.startsWith('file_node_') && req.body[key]) {
        formValues[req.body[key]] = uploadedFiles[parseInt(key.split('file_node_')[1])] || '';
      }
    }
    overrides = buildOverrides(workflowConfig, formValues, uploadedFiles);
  } else {
    // Legacy fallback
    if (req.body.prompt && app.prompt_node_id) {
      overrides[app.prompt_node_id] = req.body.prompt;
    }
    if (req.body.negative_prompt && app.negative_prompt_node_id) {
      overrides[app.negative_prompt_node_id] = req.body.negative_prompt;
    }
    const imageNodeIds = app.image_node_id ? app.image_node_id.split(',').map(s => s.trim()) : [];
    for (let i = 0; i < uploadedFiles.length && i < imageNodeIds.length; i++) {
      overrides[imageNodeIds[i]] = uploadedFiles[i];
    }
  }

  // Check ComfyUI queue position before submitting
  let queuePosition = 0;
  try {
    const queue = await comfy.getQueue();
    const pending = (queue.queue_running || []).length + (queue.queue_pending || []).length;
    queuePosition = pending + 1; // +1 for our new task
  } catch (_) {}

  // Submit to ComfyUI
  let submitResult;
  try {
    submitResult = await comfy.submitWorkflow(workflowPath, overrides);
  } catch (err) {
    return res.status(500).json({ error: '提交工作流失败: ' + err.message });
  }

  // Save task record
  const result = db.prepare(
    'INSERT INTO tasks (app_id, user_id, prompt, negative_prompt, input_images, comfyui_prompt_id, status) VALUES (?,?,?,?,?,?,?)'
  ).run(app_id, req.user.id, prompt || '', negative_prompt || '', JSON.stringify(uploadedFiles), submitResult.prompt_id, 'queued');

  // Increment usage count
  db.prepare('UPDATE apps SET usage_count = usage_count + 1 WHERE id=?').run(app_id);

  // Poll for result asynchronously (background)
  pollTaskCompletion(result.lastInsertRowid, submitResult.prompt_id, comfy, db);

  res.json({
    task_id: result.lastInsertRowid,
    comfyui_prompt_id: submitResult.prompt_id,
    status: 'queued',
    queue_position: queuePosition
  });
});

async function pollTaskCompletion(taskId, promptId, comfy, db) {
  try {
    const result = await comfy.pollResult(promptId, 600, 2000);

    if (result.status === 'completed') {
      // Copy result images to local output
      const outputDir = path.join(__dirname, '..', 'output', String(taskId));
      fs.mkdirSync(outputDir, { recursive: true });

      const localFiles = [];
      let textOutputs = [];
      for (const file of result.files) {
        const localPath = path.join(outputDir, file.filename);
        try {
          const response = await fetch(file.url);
          const buffer = Buffer.from(await response.arrayBuffer());
          fs.writeFileSync(localPath, buffer);
          localFiles.push(`/output/${taskId}/${file.filename}`);
        } catch (e) {
          console.error('Failed to download result:', e.message);
        }
      }

      // Check for comparer outputs per-node
      let comparerOutputs = [];
      try {
        const history = await comfy.getHistory(promptId);
        if (history && history[promptId] && history[promptId].outputs) {
          for (const [nid, out] of Object.entries(history[promptId].outputs)) {
            if (out.text && Array.isArray(out.text)) {
              textOutputs = out.text;
            }
            // Only collect comparer outputs (nodes with exactly 2 images)
            if (out.images && Array.isArray(out.images) && out.images.length === 2) {
              const nodeOutput = { nodeId: nid, images: [] };
              for (const img of out.images) {
                const idx = localFiles.findIndex(f => f.includes(img.filename || ''));
                if (idx >= 0) nodeOutput.images.push(localFiles[idx]);
              }
              if (nodeOutput.images.length === 2) comparerOutputs.push(nodeOutput);
            }
          }
        }
      } catch (_) {}

      db.prepare("UPDATE tasks SET status='completed', result_images=?, result_text=?, comparer_outputs=?, completed_at=CURRENT_TIMESTAMP WHERE id=?")
        .run(JSON.stringify(localFiles), JSON.stringify(textOutputs), JSON.stringify(comparerOutputs), taskId);
    } else {
      db.prepare("UPDATE tasks SET status='failed', error_message=?, completed_at=CURRENT_TIMESTAMP WHERE id=?")
        .run(result.error || '未知错误', taskId);
    }
  } catch (err) {
    db.prepare("UPDATE tasks SET status='failed', error_message=?, completed_at=CURRENT_TIMESTAMP WHERE id=?")
      .run(err.message, taskId);
  }
}

// Get ComfyUI queue status (and task position if prompt_id provided)
router.get('/comfyui-queue', authMiddleware, (req, res) => {
  const db = getDb();
  const row = db.prepare("SELECT value FROM settings WHERE key='comfyui_url'").get();
  const url = row?.value || 'http://127.0.0.1:8188';
  const comfy = new ComfyUIService(url);
  comfy.getQueue().then(q => {
    const running = q.queue_running || [];
    const pending = q.queue_pending || [];
    const response = { running_count: running.length, pending_count: pending.length, total: running.length + pending.length };

    // Find specific task position if prompt_id provided
    const promptId = req.query.prompt_id;
    if (promptId) {
      let position = -1, ahead = 0;
      // Check running queue first
      for (let i = 0; i < running.length; i++) {
        if (String(running[i][1]) === String(promptId)) { position = i + 1; ahead = i; break; }
      }
      // Then pending queue
      if (position === -1) {
        for (let i = 0; i < pending.length; i++) {
          if (String(pending[i][1]) === String(promptId)) { position = running.length + i + 1; ahead = running.length + i; break; }
        }
      }
      response.task_position = position;
      response.tasks_ahead = ahead;
    }

    res.json(response);
  }).catch(() => res.json({ running_count: 0, pending_count: 0, total: 0 }));
});

// Get real-time task progress from ComfyUI
router.get('/:id/progress', authMiddleware, async (req, res) => {
  const db = getDb();
  const task = db.prepare('SELECT * FROM tasks WHERE id=? AND user_id=?').get(req.params.id, req.user.id);
  if (!task || !task.comfyui_prompt_id) return res.json({ status: 'unknown' });
  try {
    const row = db.prepare("SELECT value FROM settings WHERE key='comfyui_url'").get();
    const comfy = new ComfyUIService(row?.value || 'http://127.0.0.1:8188');
    const progress = await comfy.getTaskProgress(task.comfyui_prompt_id);
    res.json({
      ...progress,
      comfyui_prompt_id: task.comfyui_prompt_id,
      task_id: task.id,
    });
  } catch(_) { res.json({ status: 'unknown' }); }
});

// Cancel/delete a task
router.delete('/:id', authMiddleware, async (req, res) => {
  const db = getDb();
  const task = db.prepare('SELECT * FROM tasks WHERE id=? AND user_id=?').get(req.params.id, req.user.id);
  if (!task) return res.status(404).json({ error: '任务不存在' });
  if (task.status !== 'pending' && task.status !== 'queued' && task.status !== 'running') {
    return res.status(400).json({ error: '只能取消未完成的任务' });
  }

  try {
    const comfyUrlRow = db.prepare("SELECT value FROM settings WHERE key='comfyui_url'").get();
    const comfyUrl = comfyUrlRow?.value || 'http://127.0.0.1:8188';
    const comfy = new ComfyUIService(comfyUrl);

    if (!task.comfyui_prompt_id) {
      db.prepare("UPDATE tasks SET status='cancelled', completed_at=CURRENT_TIMESTAMP WHERE id=?").run(req.params.id);
      return res.json({ success: true, message: '任务已取消（无 ComfyUI ID）' });
    }

    const cancelResult = await comfy.cancelTask(task.comfyui_prompt_id);

    // Wait and verify
    await new Promise(r => setTimeout(r, 1500));
    const progress = await comfy.getTaskProgress(task.comfyui_prompt_id);

    if (progress.status !== 'queued' && progress.status !== 'running') {
      // Confirmed removed from queue
      db.prepare("UPDATE tasks SET status='cancelled', completed_at=CURRENT_TIMESTAMP WHERE id=?").run(req.params.id);
      return res.json({
        success: true,
        message: '任务已取消',
        prompt_id: task.comfyui_prompt_id,
        method: cancelResult.method,
        queue_status: progress.status
      });
    }

    // Still in queue/running
    return res.json({
      success: false,
      message: progress.status === 'running'
        ? '任务正在执行中，已发送取消请求但可能需等待当前步骤完成'
        : '任务仍在队列中，请重试',
      prompt_id: task.comfyui_prompt_id,
      method: cancelResult.method,
      queue_status: progress.status
    });
  } catch (err) {
    return res.status(500).json({ error: '取消失败: ' + err.message });
  }
});

// Get task status
router.get('/:id', authMiddleware, (req, res) => {
  const db = getDb();
  const task = db.prepare('SELECT t.*, a.name as app_name, a.slug as app_slug, a.workflow_config FROM tasks t LEFT JOIN apps a ON t.app_id=a.id WHERE t.id=? AND t.user_id=?')
    .get(req.params.id, req.user.id);
  if (!task) return res.status(404).json({ error: '任务不存在' });
  task.input_images = JSON.parse(task.input_images || '[]');
  task.result_images = JSON.parse(task.result_images || '[]');
  task.result_text = JSON.parse(task.result_text || '[]');
  task.comparer_outputs = JSON.parse(task.comparer_outputs || '[]');
  res.json({ task });
});

// List user's tasks (last 30 days, but favorited tasks persist indefinitely)
router.get('/', authMiddleware, (req, res) => {
  const db = getDb();
  const { limit = 200, offset = 0, favorites } = req.query;
  // Favorited tasks bypass the 30-day cutoff
  const dateFilter = favorites === '1'
    ? ''  // favorites mode: no date filter needed (is_favorited=1 already applied below)
    : `AND (t.created_at >= datetime('now', '-30 days') OR t.is_favorited = 1)`;
  const favFilter = favorites === '1' ? 'AND t.is_favorited = 1' : '';
  const tasks = db.prepare(
    `SELECT t.id, t.app_id, a.name as app_name, a.slug as app_slug, t.prompt, t.status, t.result_images, t.input_images, t.error_message, t.created_at, t.completed_at, t.is_favorited FROM tasks t LEFT JOIN apps a ON t.app_id=a.id WHERE t.user_id=? ${dateFilter} ${favFilter} ORDER BY t.created_at DESC LIMIT ? OFFSET ?`
  ).all(req.user.id, Number(limit), Number(offset));
  const total = db.prepare(`SELECT COUNT(*) as count FROM tasks t WHERE t.user_id=? ${dateFilter} ${favFilter}`).get(req.user.id);
  // Unfiltered stats (for stat cards to stay stable)
  const grandTotal = db.prepare(`SELECT COUNT(*) as count FROM tasks t WHERE t.user_id=? AND (t.created_at >= datetime('now', '-30 days') OR t.is_favorited = 1)`).get(req.user.id);
  const grandFavorites = db.prepare('SELECT COUNT(*) as count FROM tasks WHERE user_id=? AND is_favorited = 1').get(req.user.id);
  const parsed = tasks.map(t => ({ ...t, result_images: JSON.parse(t.result_images || '[]'), input_images: JSON.parse(t.input_images || '[]') }));
  res.json({ tasks: parsed, total: total.count, grandTotal: grandTotal.count, grandFavorites: grandFavorites.count });
});

// Toggle favorite (unfavoriting resets the 30-day clock)
router.put('/:id/favorite', authMiddleware, (req, res) => {
  const db = getDb();
  const task = db.prepare('SELECT id, is_favorited FROM tasks WHERE id=? AND user_id=?').get(req.params.id, req.user.id);
  if (!task) return res.status(404).json({ error: '任务不存在' });
  const newVal = task.is_favorited ? 0 : 1;
  if (newVal === 0) {
    // Unfavoriting: reset created_at so 30-day countdown starts fresh
    db.prepare('UPDATE tasks SET is_favorited=0, created_at=CURRENT_TIMESTAMP WHERE id=?').run(req.params.id);
  } else {
    db.prepare('UPDATE tasks SET is_favorited=1 WHERE id=?').run(req.params.id);
  }
  res.json({ is_favorited: newVal });
});

module.exports = router;
