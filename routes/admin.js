const express = require('express');
const bcrypt = require('bcryptjs');
const { getDb } = require('../db/database');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');
const ComfyUIService = require('../services/comfyui');

const router = express.Router();

// All admin routes require auth + admin
router.use(authMiddleware, adminMiddleware);

// --- Dashboard stats ---
router.get('/stats', (req, res) => {
  const db = getDb();
  const users = db.prepare('SELECT COUNT(*) as count FROM users').get();
  const apps = db.prepare('SELECT COUNT(*) as count FROM apps').get();
  const tasks = db.prepare('SELECT COUNT(*) as count FROM tasks').get();
  const completed = db.prepare("SELECT COUNT(*) as count FROM tasks WHERE status='completed'").get();
  res.json({ users: users.count, apps: apps.count, tasks: tasks.count, completed: completed.count });
});

// --- User management ---
router.get('/users', (req, res) => {
  const db = getDb();
  const users = db.prepare('SELECT id, user_uid, username, nickname, email, role, avatar, created_at FROM users ORDER BY created_at DESC').all();
  res.json({ users });
});

router.put('/users/:id/role', (req, res) => {
  const db = getDb();
  const { role } = req.body;
  if (!['user', 'admin'].includes(role)) return res.status(400).json({ error: '无效角色' });
  db.prepare('UPDATE users SET role=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(role, req.params.id);
  res.json({ success: true });
});

// User detail stats
router.get('/users/:id/stats', (req, res) => {
  const db = getDb();
  const id = req.params.id;

  // App usage: grouped by app
  const appUsage = db.prepare(`
    SELECT a.id as app_id, a.name as app_name, COUNT(*) as count
    FROM tasks t LEFT JOIN apps a ON t.app_id = a.id
    WHERE t.user_id = ? AND t.app_id IS NOT NULL
    GROUP BY t.app_id ORDER BY count DESC
  `).all(id);

  // Homepage image generation count (app_id IS NULL)
  const homeGenCount = db.prepare(
    "SELECT COUNT(*) as count FROM tasks WHERE user_id=? AND app_id IS NULL"
  ).get(id);

  // RunningHub tasks
  const rhCount = db.prepare(
    "SELECT COUNT(*) as count FROM tasks WHERE user_id=? AND task_type='runninghub'"
  ).get(id);

  // Total tasks
  const totalTasks = db.prepare(
    "SELECT COUNT(*) as count FROM tasks WHERE user_id=?"
  ).get(id);

  res.json({
    appUsage: appUsage || [],
    homeGenCount: homeGenCount?.count || 0,
    rhCount: rhCount?.count || 0,
    totalTasks: totalTasks?.count || 0,
  });
});

router.delete('/users/:id', (req, res) => {
  const db = getDb();
  if (Number(req.params.id) === req.user.id) return res.status(400).json({ error: '不能删除自己' });
  db.prepare('DELETE FROM users WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

// --- All apps (including unpublished) ---
router.get('/apps', (req, res) => {
  const db = getDb();
  const apps = db.prepare('SELECT a.*, u.username as creator_name FROM apps a LEFT JOIN users u ON a.created_by=u.id ORDER BY a.sort_order DESC, a.created_at DESC').all();
  res.json({ apps });
});

// --- ComfyUI Servers ---
router.get('/servers', (req, res) => {
  const db = getDb();
  const servers = db.prepare('SELECT * FROM comfyui_servers ORDER BY created_at DESC').all();
  res.json({ servers });
});

router.post('/servers', (req, res) => {
  const db = getDb();
  const { name, url } = req.body;
  if (!name || !url) return res.status(400).json({ error: '名称和地址为必填项' });
  const result = db.prepare('INSERT INTO comfyui_servers (name, url) VALUES (?,?)').run(name, url);
  res.json({ id: result.lastInsertRowid });
});

router.put('/servers/:id', (req, res) => {
  const db = getDb();
  const { name, url } = req.body;
  db.prepare('UPDATE comfyui_servers SET name=COALESCE(?,name), url=COALESCE(?,url) WHERE id=?').run(name || null, url || null, req.params.id);
  res.json({ success: true });
});

router.delete('/servers/:id', (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM comfyui_servers WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

// --- Settings ---
router.get('/settings', (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM settings').all();
  const settings = {};
  for (const row of rows) settings[row.key] = row.value;
  res.json({ settings });
});

router.put('/settings', (req, res) => {
  const db = getDb();
  const { settings } = req.body;
  if (!settings || typeof settings !== 'object') return res.status(400).json({ error: '无效设置' });

  const stmt = db.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?,?,CURRENT_TIMESTAMP)");
  const transaction = db.transaction(() => {
    for (const [key, value] of Object.entries(settings)) {
      stmt.run(key, String(value));
    }
  });
  transaction();
  res.json({ success: true });
});

// --- ComfyUI connection test ---
router.post('/comfyui/test', async (req, res) => {
  const { url } = req.body;
  const comfy = new ComfyUIService(url || 'http://127.0.0.1:8188');
  const status = await comfy.checkConnection();
  res.json(status);
});

// --- Password change ---
router.put('/password', (req, res) => {
  const db = getDb();
  const { current_password, new_password } = req.body;
  if (!new_password || new_password.length < 6) return res.status(400).json({ error: '新密码至少6位' });

  const user = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  if (!bcrypt.compareSync(current_password, user.password)) {
    return res.status(400).json({ error: '当前密码错误' });
  }
  const hash = bcrypt.hashSync(new_password, 10);
  db.prepare('UPDATE users SET password=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(hash, req.user.id);
  res.json({ success: true });
});

module.exports = router;
