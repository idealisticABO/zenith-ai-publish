const express = require('express');
const multer = require('multer');
const path = require('path');
const bcrypt = require('bcryptjs');
const { getDb } = require('../db/database');
const { generateToken, authMiddleware } = require('../middleware/auth');
const ComfyUIService = require('../services/comfyui');

const router = express.Router();

// Avatar upload
const avatarStorage = multer.diskStorage({
  destination: path.join(__dirname, '..', 'uploads', 'avatars'),
  filename: (req, file, cb) => cb(null, 'avatar-' + req.user.id + '-' + Date.now() + path.extname(file.originalname))
});
const uploadAvatar = multer({ storage: avatarStorage, limits: { fileSize: 2 * 1024 * 1024 } });

function generateUid(db) {
  let uid;
  do { uid = String(Math.floor(100000 + Math.random() * 900000)); }
  while (db.prepare('SELECT id FROM users WHERE user_uid=?').get(uid));
  return uid;
}

// Register
router.post('/register', (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ error: '请填写所有必填字段' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: '密码至少6位' });
  }

  const db = getDb();
  const allowReg = db.prepare("SELECT value FROM settings WHERE key='allow_registration'").get();
  if (allowReg && allowReg.value === 'false') {
    return res.status(403).json({ error: '暂未开放注册' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE username=? OR email=?').get(username, email);
  if (existing) return res.status(409).json({ error: '用户名或邮箱已存在' });

  const hash = bcrypt.hashSync(password, 10);
  const uid = generateUid(db);
  const result = db.prepare('INSERT INTO users (user_uid, username, nickname, email, password) VALUES (?,?,?,?,?)')
    .run(uid, username, username, email, hash);
  const user = { id: result.lastInsertRowid, user_uid: uid, username, nickname: username, role: 'user' };
  const token = generateToken(user);
  res.json({ token, user });
});

// Login
router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: '请输入用户名和密码' });
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE username=? OR email=?').get(username, username);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }

  const token = generateToken(user);
  res.json({ token, user: formatUser(user) });
});

// Get current user
router.get('/me', authMiddleware, (req, res) => {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  res.json({ user: formatUser(user) });
});

// Update profile (nickname, avatar)
router.put('/profile', authMiddleware, (req, res) => {
  const db = getDb();
  const { nickname, comfyui_url } = req.body;
  if (nickname !== undefined) {
    db.prepare('UPDATE users SET nickname=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(nickname, req.user.id);
  }
  if (comfyui_url !== undefined) {
    db.prepare('UPDATE users SET comfyui_url=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(comfyui_url, req.user.id);
  }
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  res.json({ user: formatUser(user) });
});

// Upload avatar
router.post('/avatar', authMiddleware, uploadAvatar.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: '请选择图片' });
  const db = getDb();
  const avatarUrl = '/uploads/avatars/' + req.file.filename;
  db.prepare('UPDATE users SET avatar=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(avatarUrl, req.user.id);
  res.json({ avatar: avatarUrl });
});



// Test current user's ComfyUI URL without saving it.
router.post('/comfyui/test', authMiddleware, async (req, res) => {
  const { comfyui_url } = req.body;
  const url = String(comfyui_url || '').trim();
  if (!url) return res.status(400).json({ error: '\u8bf7\u5148\u586b\u5199 ComfyUI \u5730\u5740' });
  if (!/^https?:\/\//i.test(url)) return res.status(400).json({ error: 'ComfyUI \u5730\u5740\u9700\u8981\u4ee5 http:// \u6216 https:// \u5f00\u5934' });

  const comfy = new ComfyUIService(url);
  const status = await comfy.checkConnection();
  res.json(status);
});

// Change password (self)
router.put('/password', authMiddleware, (req, res) => {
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

function formatUser(u) {
  return {
    id: u.id, user_uid: u.user_uid, username: u.username,
    nickname: u.nickname || u.username, email: u.email, role: u.role,
    avatar: u.avatar, comfyui_url: u.comfyui_url || '',
    created_at: u.created_at
  };
}

module.exports = router;
