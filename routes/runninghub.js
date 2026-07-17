/**
 * RunningHub API 路由
 *
 * 所有接口要求 JWT 鉴权。
 * 统一返回格式:
 *   成功: { success: true,  data: {...} }
 *   失败: { success: false, error: "...", code: "ERROR_CODE" }
 *
 * 敏感配置 (env):
 *   RUNNINGHUB_API_KEY  — API Token (必填, 不暴露给前端)
 *   RUNNINGHUB_BASE_URL — 默认 https://www.runninghub.cn
 */

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getDb } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');
const rh = require('../services/runninghub');

const router = express.Router();

// ── Multer 配置 ─────────────────────────────────────────

const uploadDir = path.join(__dirname, '..', 'uploads', 'runninghub');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    cb(null, Date.now() + '-' + Math.round(Math.random() * 1e9) + ext);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /\.(jpg|jpeg|png|webp|gif|bmp|mp4|webm|avi|mov)$/i;
    if (allowed.test(path.extname(file.originalname))) {
      cb(null, true);
    } else {
      cb(new Error('不支持的文件类型'));
    }
  },
});

// ── 辅助 ────────────────────────────────────────────────

function ok(res, data = {}, status = 200) {
  return res.status(status).json({ success: true, data });
}

function fail(res, error, code = 'UNKNOWN_ERROR', status = 400) {
  return res.status(status).json({ success: false, error, code });
}

function getRhConfig() {
  const db = getDb();

  // API Key: env优先, 否则从 DB 读取
  let apiToken = process.env.RUNNINGHUB_API_KEY || '';
  if (!apiToken) {
    const tokenRow = db.prepare("SELECT value FROM settings WHERE key='runninghub_api_token'").get();
    apiToken = tokenRow?.value || '';
  }

  // Base URL: env > DB > 默认值
  let baseUrl = process.env.RUNNINGHUB_BASE_URL || '';
  if (!baseUrl) {
    const row = db.prepare("SELECT value FROM settings WHERE key='runninghub_api_url'").get();
    baseUrl = row?.value || 'https://www.runninghub.cn';
  }

  return { baseUrl, apiToken };
}

function insertRhTask(userId, workflowId, rhTaskId, nodeInfo) {
  const db = getDb();
  const r = db.prepare(
    `INSERT INTO runninghub_tasks (user_id, workflow_id, rh_task_id, status, node_info)
     VALUES (?,?,?,?,?)`
  ).run(userId, workflowId, rhTaskId, 'RUNNING', JSON.stringify(nodeInfo));
  return r.lastInsertRowid;
}

function updateRhTask(localId, status, resultFiles) {
  const db = getDb();
  if (resultFiles) {
    db.prepare(
      'UPDATE runninghub_tasks SET status=?, result_files=?, completed_at=CURRENT_TIMESTAMP WHERE id=?'
    ).run(status, JSON.stringify(resultFiles), localId);
  } else {
    db.prepare('UPDATE runninghub_tasks SET status=? WHERE id=?').run(status, localId);
  }
}

// Multer error wrapper
function handleMulter(field) {
  return (req, res, next) => {
    upload.single(field)(req, res, err => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') return fail(res, '文件过大 (最大20MB)', 'FILE_TOO_LARGE');
          return fail(res, `上传错误: ${err.message}`, 'UPLOAD_ERROR');
        }
        return fail(res, err.message, 'FILE_TYPE_ERROR');
      }
      next();
    });
  };
}

// ── 路由 ────────────────────────────────────────────────

/**
 * POST /api/runninghub/upload
 * 上传图片 → 本地保存 → 转发至 RunningHub → 返回 RunningHub 文件名
 */
router.post('/upload', authMiddleware, handleMulter('file'), async (req, res) => {
  try {
    if (!req.file) return fail(res, '请选择文件', 'NO_FILE');

    const { baseUrl, apiToken } = getRhConfig();
    if (!apiToken) return fail(res, '未配置 RUNNINGHUB_API_KEY 环境变量', 'MISSING_API_KEY');

    console.log(`[RunningHub] 转发上传 ${req.file.originalname} -> RunningHub`);

    // 上传到 RunningHub
    const rhResult = await rh.uploadFileToRunningHub(req.file.path, baseUrl, apiToken);

    return ok(res, {
      fileName: rhResult.fileName,         // RunningHub 内部文件名 (如 openapi/xxx)
      downloadUrl: rhResult.downloadUrl,   // RunningHub 临时下载链接
      localUrl: `/uploads/runninghub/${req.file.filename}`,
      size: rhResult.size || req.file.size,
    });
  } catch (e) {
    console.error('[RunningHub] 上传错误:', e.message);
    return fail(res, `上传失败: ${e.message}`, 'UPLOAD_ERROR', 500);
  }
});

/**
 * POST /api/runninghub/create
 * 创建 RunningHub 任务
 *
 * Body: { workflowId, nodeInfoList }
 * nodeInfoList[].fieldValue 应为 RunningHub 文件名 (如 openapi/xxx)
 */
router.post('/create', authMiddleware, async (req, res) => {
  try {
    const { workflowId, nodeInfoList, appId } = req.body;

    if (!workflowId?.trim()) return fail(res, '缺少 workflowId', 'MISSING_WORKFLOW_ID');
    if (!nodeInfoList || !Array.isArray(nodeInfoList)) {
      return fail(res, 'nodeInfoList 必须是数组', 'INVALID_NODE_INFO');
    }

    const { baseUrl, apiToken } = getRhConfig();
    if (!apiToken) return fail(res, '未配置 RUNNINGHUB_API_KEY 环境变量', 'MISSING_API_KEY');

    console.log(`[RunningHub] 创建任务 wf=${workflowId.trim()} token=${rh.maskKey(apiToken)} nodes=${nodeInfoList.length}`);

    const cleanNodes = nodeInfoList
      .filter(n => n?.nodeId && n?.fieldName)
      .map(n => ({
        nodeId: String(n.nodeId),
        fieldName: String(n.fieldName),
        fieldValue: n.fieldValue !== undefined && n.fieldValue !== null ? String(n.fieldValue) : '',
      }));

    const result = await rh.createTask({
      workflowId: workflowId.trim(),
      nodeInfoList: cleanNodes,
      baseUrl,
      apiToken,
    });

    const localId = insertRhTask(req.user.id, workflowId.trim(), result.taskId, cleanNodes);
    console.log(`[RunningHub] 创建成功 localId=${localId} rhTaskId=${result.taskId}`);

    // 同时写入 tasks 表, 以便"我的任务"页面显示
    const db = getDb();
    const textNode = cleanNodes.find(n => n.fieldName === 'text');
    const prompt = textNode?.fieldValue || '';
    const inputImages = cleanNodes
      .filter(n => n.fieldName === 'image')
      .map(n => n.fieldValue)
      .filter(Boolean);
    let localTaskId = null;
    if (appId) {
      const taskResult = db.prepare(
        `INSERT INTO tasks (app_id, user_id, prompt, input_images, comfyui_prompt_id, status, task_type)
         VALUES (?,?,?,?,?,?,?)`
      ).run(appId, req.user.id, prompt, JSON.stringify(inputImages), result.taskId, 'running', 'runninghub');
      localTaskId = taskResult.lastInsertRowid;
      db.prepare('UPDATE apps SET usage_count = usage_count + 1 WHERE id=?').run(appId);
    }

    return ok(res, { localId, taskId: result.taskId, status: result.status || 'RUNNING', localTaskId });
  } catch (e) {
    console.error('[RunningHub] 创建错误:', e.message);
    if (e.message.includes('超时')) return fail(res, e.message, 'TIMEOUT', 504);
    if (e.message.includes('网络')) return fail(res, e.message, 'NETWORK_ERROR', 502);
    if (e.message.includes('Token') || e.message.includes('API Key')) return fail(res, e.message, 'MISSING_API_KEY', 401);
    return fail(res, e.message, 'RUNNINGHUB_ERROR', 502);
  }
});

/**
 * GET /api/runninghub/status/:taskId
 * 查询 RunningHub 任务状态
 *
 * 返回: { status, results?, message? }
 */
router.get('/status/:taskId', authMiddleware, async (req, res) => {
  try {
    const { taskId } = req.params;
    if (!taskId) return fail(res, '缺少 taskId', 'MISSING_TASK_ID');

    const { baseUrl, apiToken } = getRhConfig();
    if (!apiToken) return fail(res, '未配置 RUNNINGHUB_API_KEY 环境变量', 'MISSING_API_KEY');

    const status = await rh.getTaskStatus(taskId, baseUrl, apiToken);

    // 状态映射到 DB
    const dbStatusMap = {
      QUEUED: 'QUEUED', RUNNING: 'RUNNING', SUCCESS: 'SUCCESS', FAILED: 'FAILED',
    };

    // 查找本地记录并更新
    const db = getDb();
    const normalizedResults = (status.results || []).map(rh.normalizeResultFile);
    const local = db.prepare('SELECT id FROM runninghub_tasks WHERE rh_task_id=?').get(taskId);
    if (local) {
      updateRhTask(local.id, dbStatusMap[status.status] || status.status,
        status.status === 'SUCCESS' ? normalizedResults : null);
    }

    // 同步更新 tasks 表（我的任务页面）
    const taskRecord = db.prepare("SELECT id, status FROM tasks WHERE comfyui_prompt_id=? AND task_type='runninghub'").get(taskId);
    if (taskRecord) {
      if (status.status === 'SUCCESS') {
        const resultUrls = normalizedResults.map(r => r.fileUrl).filter(Boolean);
        db.prepare("UPDATE tasks SET status='completed', result_images=?, completed_at=CURRENT_TIMESTAMP WHERE id=?")
          .run(JSON.stringify(resultUrls), taskRecord.id);
      } else if (status.status === 'FAILED') {
        db.prepare("UPDATE tasks SET status='failed', error_message=?, completed_at=CURRENT_TIMESTAMP WHERE id=?")
          .run(status.message || 'RunningHub 任务失败', taskRecord.id);
      }
    }

    return ok(res, {
      ...status,
      results: normalizedResults,
    });
  } catch (e) {
    console.error('[RunningHub] 状态查询错误:', e.message);
    if (e.message.includes('超时')) return fail(res, e.message, 'TIMEOUT', 504);
    return fail(res, e.message, 'STATUS_ERROR', 502);
  }
});

/**
 * GET /api/runninghub/outputs/:taskId
 * 获取 RunningHub 任务输出 (提取 results[].url)
 */
router.get('/outputs/:taskId', authMiddleware, async (req, res) => {
  try {
    const { taskId } = req.params;
    if (!taskId) return fail(res, '缺少 taskId', 'MISSING_TASK_ID');

    const { baseUrl, apiToken } = getRhConfig();
    if (!apiToken) return fail(res, '未配置 RUNNINGHUB_API_KEY 环境变量', 'MISSING_API_KEY');

    const data = await rh.getTaskOutputs(taskId, baseUrl, apiToken);
    return ok(res, data);
  } catch (e) {
    console.error('[RunningHub] 结果获取错误:', e.message);
    if (e.message.includes('超时')) return fail(res, e.message, 'TIMEOUT', 504);
    return fail(res, e.message, 'OUTPUT_ERROR', 502);
  }
});

/**
 * GET /api/runninghub/config
 * 返回配置状态 (不返回 Token 原文)
 */
router.get('/config', authMiddleware, (req, res) => {
  try {
    const { baseUrl, apiToken } = getRhConfig();
    return ok(res, {
      baseUrl,
      hasToken: !!apiToken,
      tokenMask: apiToken ? rh.maskKey(apiToken) : null,
    });
  } catch (e) {
    return fail(res, e.message, 'CONFIG_ERROR', 500);
  }
});

module.exports = router;
