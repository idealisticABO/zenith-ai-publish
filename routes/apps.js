const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getDb } = require('../db/database');
const { authMiddleware, adminMiddleware, optionalAuth } = require('../middleware/auth');
const { parseAllNodes, buildWorkflowConfig } = require('../services/workflow-parser');

const router = express.Router();

const coverStorage = multer.diskStorage({
  destination: path.join(__dirname, '..', 'uploads', 'covers'),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + Math.round(Math.random() * 1e9) + path.extname(file.originalname))
});
const workflowStorage = multer.diskStorage({
  destination: path.join(__dirname, '..', 'uploads', 'workflows'),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + Math.round(Math.random() * 1e9) + path.extname(file.originalname))
});
const uploadCover = multer({ storage: coverStorage, limits: { fileSize: 10 * 1024 * 1024 } });
const uploadWorkflow = multer({ storage: workflowStorage, limits: { fileSize: 5 * 1024 * 1024 } });
const parseWorkflowMem = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// Video/GIF cover upload (separate from image cover)
const videoCoverStorage = multer.diskStorage({
  destination: path.join(__dirname, '..', 'uploads', 'covers'),
  filename: (req, file, cb) => cb(null, 'vid-' + Date.now() + '-' + Math.round(Math.random() * 1e9) + path.extname(file.originalname))
});
const uploadCoverVideo = multer({ storage: videoCoverStorage, limits: { fileSize: 50 * 1024 * 1024 } });

function slugify(text) {
  return text.toLowerCase().replace(/[^\w\u4e00-\u9fff]+/g, '-').replace(/^-|-$/g, '') || 'app';
}

// Base slug first; only append -2, -3... on collision.
function uniqueSlug(db, name) {
  const base = slugify(name);
  let slug = base;
  let i = 2;
  while (db.prepare('SELECT 1 FROM apps WHERE slug=?').get(slug)) slug = `${base}-${i++}`;
  return slug;
}

// Shared by POST / PUT: build workflow_config JSON from a workflow file + exposure selection.
// Throws on invalid path, missing file, or parse failure.
function buildConfigFromFile(workflowFile, exposedNodes) {
  const wfPath = resolveWorkflowPath(workflowFile);
  if (!wfPath) throw new Error('非法的工作流文件路径');
  if (!fs.existsSync(wfPath)) throw new Error('工作流文件不存在: ' + workflowFile);
  const wfJson = JSON.parse(fs.readFileSync(wfPath, 'utf-8'));
  const allNodes = parseAllNodes(wfJson);
  const exposedIds = Array.isArray(exposedNodes)
    ? exposedNodes.map(String)
    : allNodes.filter(n => n.control && AUTO_EXPOSE_TYPES.includes(n.control.type)).map(n => n.nodeId);
  return JSON.stringify(buildWorkflowConfig(allNodes, exposedIds, {}));
}

const AUTO_EXPOSE_TYPES = ['image_upload','video_upload','text_input','number_input','select','toggle','model_select','internal_image'];

const { resolveWorkflowPath } = require('../services/workflow-path');

// --- Public routes ---
router.get('/', optionalAuth, (req, res) => {
  const db = getDb();
  const { category, search } = req.query;
  let sql = `SELECT a.id, a.name, a.slug, a.description, a.cover_image, a.cover_video, a.category, a.app_type, a.usage_count, a.is_published, a.created_at,
    a.created_by AS creator_id, u.username AS creator_username, u.nickname AS creator_nickname, u.avatar AS creator_avatar
    FROM apps a LEFT JOIN users u ON a.created_by = u.id WHERE a.is_published=1`;
  const params = [];
  if (category) { sql += ' AND a.category LIKE ?'; params.push(`%${category}%`); }
  if (search) { sql += ' AND (a.name LIKE ? OR a.description LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
  sql += ' ORDER BY a.sort_order DESC, a.created_at DESC';
  const apps = db.prepare(sql).all(...params);
  res.json({ apps });
});

// Get single app (by slug or numeric id)
router.get('/:slug', optionalAuth, (req, res) => {
  const db = getDb();
  const param = req.params.slug;
  const isNumeric = /^\d+$/.test(param);
  const app = isNumeric
    ? db.prepare('SELECT * FROM apps WHERE id=?').get(param)
    : db.prepare('SELECT * FROM apps WHERE slug=?').get(param);
  if (!app) return res.status(404).json({ error: '应用不存在' });
  res.json({ app });
});

// Get available ComfyUI servers (public)
router.get('/data/servers', optionalAuth, (req, res) => {
  const db = getDb();
  const servers = [];

  if (req.user?.id) {
    const user = db.prepare('SELECT comfyui_url FROM users WHERE id=?').get(req.user.id);
    if (user?.comfyui_url) {
      servers.push({ id: 'user', name: '\u6211\u7684 ComfyUI', url: user.comfyui_url, source: 'user' });
    }
  }

  const publicServers = db.prepare('SELECT id, name, url FROM comfyui_servers WHERE is_public=1 ORDER BY id').all()
    .map(server => ({ ...server, source: 'admin' }));
  servers.push(...publicServers);

  res.json({ servers });
});

// List available models from ComfyUI
router.get('/data/models', authMiddleware, (req, res) => {
  const db = getDb();
  const pathRow = db.prepare("SELECT value FROM settings WHERE key='comfyui_models_path'").get();
  const modelsPath = pathRow?.value || '';
  const { type } = req.query;

  if (!modelsPath) {
    return res.json({ models: {}, error: '未配置 ComfyUI 模型目录，请在管理面板设置' });
  }

  const { spawn } = require('child_process');
  const scriptPath = path.join(__dirname, '..', 'list_models.py');
  const args = [scriptPath, modelsPath];
  if (type) args.push(type);

  const python = spawn('python', args, { timeout: 10000, windowsHide: true });
  let stdout = '';
  python.stdout.on('data', d => stdout += d.toString());
  python.on('close', code => {
    try {
      const result = JSON.parse(stdout);
      res.json({ models: result });
    } catch (e) {
      res.json({ models: {}, error: '解析模型列表失败' });
    }
  });
  python.on('error', () => res.json({ models: {}, error: 'Python 不可用' }));
});

router.get('/data/categories', (req, res) => {
  const db = getDb();
  const cats = db.prepare('SELECT DISTINCT category FROM apps WHERE is_published=1').all();
  res.json({ categories: cats.map(c => c.category) });
});

// Get workflow UI config for an app
router.get('/:slug/config', optionalAuth, (req, res) => {
  const db = getDb();
  const param = req.params.slug;
  const isNumeric = /^\d+$/.test(param);
  const app = isNumeric
    ? db.prepare('SELECT id, slug, workflow_file, workflow_config FROM apps WHERE id=?').get(param)
    : db.prepare('SELECT id, slug, workflow_file, workflow_config FROM apps WHERE slug=?').get(param);
  if (!app) return res.status(404).json({ error: '应用不存在' });

  let config;
  if (app.workflow_config) {
    try { config = JSON.parse(app.workflow_config); } catch (e) { config = null; }
  }
  if (!config || !config.controls || config.controls.length === 0) {
    const wfPath = resolveWorkflowPath(app.workflow_file);
    if (wfPath && fs.existsSync(wfPath)) {
      try {
        const wfJson = JSON.parse(fs.readFileSync(wfPath, 'utf-8'));
        const allNodes = parseAllNodes(wfJson);
        const exposedIds = allNodes.filter(n => n.control && AUTO_EXPOSE_TYPES.includes(n.control.type)).map(n => n.nodeId);
        config = buildWorkflowConfig(allNodes, exposedIds, {});
        db.prepare('UPDATE apps SET workflow_config=? WHERE id=?').run(JSON.stringify(config), app.id);
      } catch (e) {
        return res.status(400).json({ error: '工作流解析失败: ' + e.message });
      }
    }
  }
  res.json({ config: config || { controls: [], internalImages: {}, outputNodes: { images: [], text: [] } } });
});

// Parse uploaded workflow and return all detected nodes (admin wizard)
router.post('/parse-workflow', authMiddleware, adminMiddleware, (req, res) => {
  const { workflow_file } = req.body;
  if (!workflow_file) return res.status(400).json({ error: '请提供工作流文件路径' });
  const wfPath = resolveWorkflowPath(workflow_file);
  if (!wfPath) return res.status(400).json({ error: '非法的工作流文件路径' });
  if (!fs.existsSync(wfPath)) return res.status(400).json({ error: '工作流文件不存在' });
  try {
    const wfJson = JSON.parse(fs.readFileSync(wfPath, 'utf-8'));
    const nodes = parseAllNodes(wfJson);
    res.json({ nodes });
  } catch (e) {
    res.status(400).json({ error: '工作流解析失败: ' + e.message });
  }
});

// Parse a workflow JSON directly from the request body without persisting it (admin wizard preview)
router.post('/parse-workflow-upload', authMiddleware, adminMiddleware, parseWorkflowMem.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: '请选择工作流文件' });
  let wfJson;
  try { wfJson = JSON.parse(req.file.buffer.toString('utf-8')); } catch (e) {
    return res.status(400).json({ error: '工作流文件不是有效的 JSON' });
  }
  const nodeCount = Array.isArray(wfJson?.nodes) ? wfJson.nodes.length : Object.keys(wfJson || {}).length;
  if (nodeCount > 1000) return res.status(400).json({ error: '工作流节点数超过 1000，拒绝解析' });
  try {
    res.json({ nodes: parseAllNodes(wfJson) });
  } catch (e) {
    res.status(400).json({ error: '工作流解析失败: ' + e.message });
  }
});

// Save workflow config (admin configures which nodes to expose)
router.post('/save-config', authMiddleware, adminMiddleware, (req, res) => {
  const { workflow_file, exposed_nodes, node_overrides } = req.body;
  if (!workflow_file) return res.status(400).json({ error: '请提供工作流文件路径' });
  const wfPath = resolveWorkflowPath(workflow_file);
  if (!wfPath) return res.status(400).json({ error: '非法的工作流文件路径' });
  if (!fs.existsSync(wfPath)) return res.status(400).json({ error: '工作流文件不存在' });
  try {
    const wfJson = JSON.parse(fs.readFileSync(wfPath, 'utf-8'));
    const allNodes = parseAllNodes(wfJson);
    const exposedIds = Array.isArray(exposed_nodes) ? exposed_nodes.map(String) : [];
    const config = buildWorkflowConfig(allNodes, exposedIds, node_overrides || {});
    res.json({ config });
  } catch (e) {
    res.status(400).json({ error: '配置生成失败: ' + e.message });
  }
});

// --- Admin routes ---

// PUT /api/apps/reorder - drag and drop sort
router.put('/reorder', authMiddleware, adminMiddleware, (req, res) => {
  const db = getDb();
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: 'ids 必须为非空数组' });
  const stmt = db.prepare('UPDATE apps SET sort_order=? WHERE id=?');
  // Higher sort_order = earlier on the homepage. Reverse so the first id has the highest order.
  const total = ids.length;
  const tx = db.transaction(items => {
    items.forEach((id, idx) => stmt.run(total - idx, id));
  });
  tx(ids);
  res.json({ success: true });
});

router.post('/', authMiddleware, adminMiddleware, (req, res) => {
  const db = getDb();
  const { name, description, long_description, category, cover_image, cover_video, workflow_file, sort_order, workflow_config, exposed_nodes, app_type, runninghub_workflow_id, runninghub_node_info } = req.body;
  if (!name) return res.status(400).json({ error: '名称为必填项' });
  if (app_type !== 'runninghub' && !workflow_file) return res.status(400).json({ error: 'ComfyUI 应用必须提供工作流文件' });
  if (app_type === 'runninghub' && !runninghub_workflow_id) return res.status(400).json({ error: 'RunningHub 应用必须提供 Workflow ID' });

  const slug = uniqueSlug(db, name);
  let workflowConfig = workflow_config ? (typeof workflow_config === 'string' ? workflow_config : JSON.stringify(workflow_config)) : null;
  if (!workflowConfig && workflow_file) {
    try {
      workflowConfig = buildConfigFromFile(workflow_file, exposed_nodes);
    } catch (e) {
      return res.status(400).json({ error: '工作流解析失败，应用未创建: ' + e.message });
    }
  }

  const result = db.prepare(`INSERT INTO apps (name, slug, description, long_description, category, cover_image, cover_video, workflow_file, sort_order, workflow_config, app_type, runninghub_workflow_id, runninghub_node_info, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(name, slug, description || '', long_description || '', category || 'ComfyUI 应用', cover_image || null, cover_video || null, workflow_file || '', sort_order || 0, workflowConfig, app_type || 'comfyui', runninghub_workflow_id || null, runninghub_node_info || null, req.user.id);
  res.json({ id: result.lastInsertRowid, slug });
});

router.put('/:id', authMiddleware, adminMiddleware, (req, res) => {
  const db = getDb();
  const app = db.prepare('SELECT * FROM apps WHERE id=?').get(req.params.id);
  if (!app) return res.status(404).json({ error: '应用不存在' });

  const { name, description, long_description, category, cover_image, cover_video, workflow_file, is_published, sort_order, workflow_config, exposed_nodes, runninghub_workflow_id, runninghub_node_info } = req.body;

  let workflowConfig = app.workflow_config;
  // 1) Explicit workflow_config from the admin form always wins.
  if (workflow_config !== undefined && workflow_config !== null) {
    workflowConfig = typeof workflow_config === 'string' ? workflow_config : JSON.stringify(workflow_config);
  } else if (Array.isArray(exposed_nodes) && (workflow_file || app.workflow_file)) {
    // 2) If admin sent an exposed_nodes selection, rebuild config from the chosen workflow file.
    try {
      workflowConfig = buildConfigFromFile(workflow_file || app.workflow_file, exposed_nodes);
    } catch (e) { console.error('[Workflow] PUT 应用 exposed_nodes 失败:', e.message); }
  } else if (workflow_file && workflow_file !== app.workflow_file) {
    // 3) Workflow file changed and no explicit selection — fall back to auto-detect.
    try {
      workflowConfig = buildConfigFromFile(workflow_file, undefined);
    } catch (e) { console.error('[Workflow] PUT 更新时自动解析失败:', e.message); }
  }

  const normalizeText = (value, fallback = '') => {
    if (value === undefined) return fallback;
    if (value === null) return null;
    if (typeof value === 'string') return value;
    return JSON.stringify(value);
  };
  const normalizeBool = (value, fallback = 0) => (value === undefined ? fallback : (value ? 1 : 0));
  const normalizeNumber = (value, fallback = 0) => {
    if (value === undefined || value === null || value === '') return fallback;
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };

  db.prepare(`UPDATE apps SET name=?, description=?, long_description=?, category=?, cover_image=?, cover_video=?, workflow_file=?, is_published=?, sort_order=?, workflow_config=?, runninghub_workflow_id=?, runninghub_node_info=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .run(
      normalizeText(name, app.name),
      normalizeText(description, app.description),
      normalizeText(long_description, app.long_description),
      normalizeText(category, app.category),
      normalizeText(cover_image, app.cover_image),
      normalizeText(cover_video, app.cover_video),
      normalizeText(workflow_file || app.workflow_file, app.workflow_file),
      normalizeBool(is_published, app.is_published),
      normalizeNumber(sort_order, app.sort_order),
      normalizeText(workflowConfig, app.workflow_config),
      normalizeText(runninghub_workflow_id, app.runninghub_workflow_id),
      normalizeText(runninghub_node_info, app.runninghub_node_info),
      req.params.id
    );
  res.json({ success: true });
});

router.delete('/:id', authMiddleware, adminMiddleware, (req, res) => {
  const db = getDb();
  const app = db.prepare('SELECT * FROM apps WHERE id=?').get(req.params.id);
  if (!app) return res.status(404).json({ error: '应用不存在' });

  db.prepare('DELETE FROM tasks WHERE app_id=?').run(req.params.id);
  if (app.app_type === 'runninghub' && app.runninghub_workflow_id) {
    db.prepare('DELETE FROM runninghub_tasks WHERE workflow_id=?').run(app.runninghub_workflow_id);
  }
  db.prepare('DELETE FROM apps WHERE id=?').run(req.params.id);

  // Remove the workflow JSON only if no other app still references it.
  if (app.workflow_file) {
    const stillUsed = db.prepare('SELECT 1 FROM apps WHERE workflow_file=?').get(app.workflow_file);
    if (!stillUsed) {
      const wfPath = resolveWorkflowPath(app.workflow_file);
      if (wfPath && fs.existsSync(wfPath)) {
        try { fs.unlinkSync(wfPath); } catch (e) { console.warn('[Apps] 删除工作流文件失败:', e.message); }
      }
    }
  }

  // Remove cover image/video files that live under uploads/covers and are not shared.
  const COVERS_DIR = path.join(__dirname, '..', 'uploads', 'covers');
  for (const [col, url] of [['cover_image', app.cover_image], ['cover_video', app.cover_video]]) {
    if (!url || !url.startsWith('/uploads/covers/')) continue;
    const stillUsed = db.prepare(`SELECT 1 FROM apps WHERE ${col}=?`).get(url);
    if (stillUsed) continue;
    const abs = path.resolve(COVERS_DIR, path.basename(url));
    if (abs.startsWith(COVERS_DIR) && fs.existsSync(abs)) {
      try { fs.unlinkSync(abs); } catch (e) { console.warn('[Apps] 删除封面文件失败:', e.message); }
    }
  }
  res.json({ success: true });
});

router.post('/upload/cover', authMiddleware, adminMiddleware, uploadCover.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: '请选择文件' });
  res.json({ url: '/uploads/covers/' + req.file.filename });
});

router.post('/upload/cover-video', authMiddleware, adminMiddleware, uploadCoverVideo.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: '请选择文件' });
  res.json({ url: '/uploads/covers/' + req.file.filename });
});

router.post('/upload/workflow', authMiddleware, adminMiddleware, uploadWorkflow.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: '请选择工作流文件' });
  let wfJson;
  try { wfJson = JSON.parse(fs.readFileSync(req.file.path, 'utf-8')); } catch (e) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: '工作流文件不是有效的 JSON' });
  }
  const nodeCount = Array.isArray(wfJson?.nodes) ? wfJson.nodes.length : Object.keys(wfJson || {}).length;
  if (nodeCount > 1000) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: '工作流节点数超过 1000，拒绝解析' });
  }
  res.json({ path: 'uploads/workflows/' + req.file.filename, filename: req.file.originalname });
});

module.exports = router;
