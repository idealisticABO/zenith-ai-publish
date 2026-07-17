const express = require('express');
const { getDb } = require('../db/database');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

const router = express.Router();

router.get('/', authMiddleware, (req, res) => {
  const db = getDb();
  const notifications = db.prepare(`
    SELECT n.id, n.title, n.content, n.type, n.created_at, u.nickname, u.username
    FROM notifications n
    LEFT JOIN users u ON n.created_by = u.id
    WHERE n.is_published = 1
    ORDER BY n.created_at DESC
    LIMIT 100
  `).all();
  res.json({ notifications });
});

router.get('/unread-count', authMiddleware, (req, res) => {
  const db = getDb();
  const me = db.prepare('SELECT notifications_read_at FROM users WHERE id=?').get(req.user.id);
  const readAt = me?.notifications_read_at;
  const row = readAt
    ? db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE is_published=1 AND created_at > ?').get(readAt)
    : db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE is_published=1').get();
  res.json({ count: row.c });
});

router.post('/read-all', authMiddleware, (req, res) => {
  const db = getDb();
  db.prepare('UPDATE users SET notifications_read_at=CURRENT_TIMESTAMP WHERE id=?').run(req.user.id);
  res.json({ success: true });
});

router.get('/admin', authMiddleware, adminMiddleware, (req, res) => {
  const db = getDb();
  const notifications = db.prepare(`
    SELECT n.*, u.nickname, u.username
    FROM notifications n
    LEFT JOIN users u ON n.created_by = u.id
    ORDER BY n.created_at DESC
    LIMIT 200
  `).all();
  res.json({ notifications });
});

router.post('/', authMiddleware, adminMiddleware, (req, res) => {
  const db = getDb();
  const { title, content, type = 'info', is_published = 1 } = req.body;
  if (!title || !content) return res.status(400).json({ error: '标题和内容不能为空' });
  if (!['info', 'success', 'warning', 'error'].includes(type)) return res.status(400).json({ error: '通知类型无效' });

  const result = db.prepare(`
    INSERT INTO notifications (title, content, type, is_published, created_by)
    VALUES (?,?,?,?,?)
  `).run(String(title), String(content), type, is_published ? 1 : 0, req.user.id);
  res.json({ success: true, id: result.lastInsertRowid });
});

router.put('/:id', authMiddleware, adminMiddleware, (req, res) => {
  const db = getDb();
  const current = db.prepare('SELECT * FROM notifications WHERE id=?').get(req.params.id);
  if (!current) return res.status(404).json({ error: '通知不存在' });
  const { title, content, type, is_published } = req.body;
  const nextType = type || current.type;
  if (!['info', 'success', 'warning', 'error'].includes(nextType)) return res.status(400).json({ error: '通知类型无效' });

  db.prepare(`
    UPDATE notifications
    SET title=?, content=?, type=?, is_published=?, updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(
    title !== undefined ? String(title) : current.title,
    content !== undefined ? String(content) : current.content,
    nextType,
    is_published !== undefined ? (is_published ? 1 : 0) : current.is_published,
    req.params.id
  );
  res.json({ success: true });
});

router.delete('/:id', authMiddleware, adminMiddleware, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM notifications WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
