const express = require('express');
const router = express.Router();
const { getDb } = require('../db/database');
const path = require('path');
const fs = require('fs');
const { authMiddleware } = require('../middleware/auth');

// GET /api/assets
router.get('/', authMiddleware, (req, res, next) => {
  try {
    const db = getDb();
    const userId = req.user.id;

    // Completed ComfyUI tasks with images
    const tasks = db.prepare(`
      SELECT id, app_id, prompt, result_images, result_text, created_at, completed_at, task_type
      FROM tasks WHERE user_id = ? AND status = 'completed' AND result_images != '[]'
      ORDER BY created_at DESC LIMIT 500
    `).all(userId);

    // Completed RunningHub tasks with files
    const rhTasks = db.prepare(`
      SELECT id, workflow_id, result_files, created_at, completed_at
      FROM runninghub_tasks WHERE user_id = ? AND status = 'SUCCESS' AND result_files != '[]'
      ORDER BY created_at DESC LIMIT 500
    `).all(userId);

    const assets = [];

    tasks.forEach(task => {
      try {
        JSON.parse(task.result_images || '[]').forEach((img, idx) => {
          const ext = (img || '').toLowerCase();
          assets.push({
            id: `t_${task.id}_${idx}`,
            taskId: task.id,
            url: img,
            prompt: task.prompt || '',
            type: /\.(mp4|webm|mov)$/i.test(ext) ? 'video' : 'image',
            source: task.task_type || 'comfyui',
            createdAt: task.created_at,
            appId: task.app_id,
          });
        });
      } catch (e) {}
    });

    rhTasks.forEach(task => {
      try {
        JSON.parse(task.result_files || '[]').forEach((file, idx) => {
          const url = typeof file === 'string' ? file : (file.url || file.path || '');
          if (!url) return;
          const ext = url.toLowerCase();
          assets.push({
            id: `rh_${task.id}_${idx}`,
            taskId: task.id,
            url,
            prompt: '',
            type: /\.(mp4|webm|mov)$/i.test(ext) ? 'video' : 'image',
            source: 'runninghub',
            createdAt: task.created_at,
          });
        });
      } catch (e) {}
    });

    assets.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const grouped = {};
    assets.forEach(a => {
      const date = (a.createdAt || '').split('T')[0].split(' ')[0];
      if (!date) return;
      (grouped[date] ||= []).push(a);
    });

    res.json({ assets, grouped, total: assets.length });
  } catch (e) { next(e); }
});

// DELETE /api/assets/:taskId
router.delete('/:taskId', authMiddleware, (req, res, next) => {
  try {
    const db = getDb();
    const userId = req.user.id;
    const { taskId } = req.params;
    const { fileName, source } = req.query;

    const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(taskId, userId);
    if (!task) {
      const rhTask = db.prepare('SELECT * FROM runninghub_tasks WHERE id = ? AND user_id = ?').get(taskId, userId);
      if (!rhTask) return res.status(404).json({ error: '资产不存在或无权操作' });

      if (fileName) {
        try {
          const files = JSON.parse(rhTask.result_files || '[]').filter(f => {
            const u = typeof f === 'string' ? f : (f.url || f.path || '');
            return u !== fileName;
          });
          db.prepare('UPDATE runninghub_tasks SET result_files = ? WHERE id = ?').run(JSON.stringify(files), taskId);
        } catch (e) { return res.status(400).json({ error: '文件解析失败' }); }
      } else {
        try {
          JSON.parse(rhTask.result_files || '[]').forEach(f => {
            const u = typeof f === 'string' ? f : (f.url || f.path || '');
            if (u) try { fs.unlinkSync(path.join(__dirname, '..', u.replace(/^\//, ''))); } catch (e) {}
          });
        } catch (e) {}
        db.prepare('DELETE FROM runninghub_tasks WHERE id = ?').run(taskId);
      }
      return res.json({ success: true });
    }

    if (fileName) {
      try {
        const updated = JSON.parse(task.result_images || '[]').filter(img => img !== fileName);
        if (fileName) try { fs.unlinkSync(path.join(__dirname, '..', fileName.replace(/^\//, ''))); } catch (e) {}
        db.prepare('UPDATE tasks SET result_images = ? WHERE id = ?').run(JSON.stringify(updated), taskId);
      } catch (e) { return res.status(400).json({ error: '文件解析失败' }); }
    } else {
      try {
        JSON.parse(task.result_images || '[]').forEach(img => {
          if (img) try { fs.unlinkSync(path.join(__dirname, '..', img.replace(/^\//, ''))); } catch (e) {}
        });
      } catch (e) {}
      db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);
    }

    res.json({ success: true });
  } catch (e) { next(e); }
});

module.exports = router;
