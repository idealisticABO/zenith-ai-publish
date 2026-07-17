const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3456;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

// Static files — React build as primary frontend, legacy public/ as fallback for remaining assets
// index.html must never be cached: hashed asset names change every build and a stale
// cached page would reference deleted JS, leaving users with a dead UI.
const noHtmlCache = {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  }
};
app.use(express.static(path.join(__dirname, 'client', 'dist'), noHtmlCache));
app.use(express.static(path.join(__dirname, 'public'), noHtmlCache));
app.use('/modules', express.static(path.join(__dirname, 'node_modules')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/output', express.static(path.join(__dirname, 'output')));
app.use('/output/gen', express.static(path.join(__dirname, 'output', 'gen')));

// API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/apps', require('./routes/apps'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/prompt', require('./routes/prompt'));
app.use('/api/generate', require('./routes/generate'));
app.use('/api/runninghub', require('./routes/runninghub'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/assets', require('./routes/assets'));
app.use('/api/notifications', require('./routes/notifications'));



app.get('/api/settings/public', (req, res) => {
  const db = require('./db/database').getDb();
  const row = db.prepare("SELECT value FROM settings WHERE key='ai_chat_url'").get();
  res.json({ ai_chat_url: row?.value || 'http://10.10.0.4:3000/' });
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// SPA fallback — serve React build for all non-API routes
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    const reactIndex = path.join(__dirname, 'client', 'dist', 'index.html');
    if (fs.existsSync(reactIndex)) {
      res.sendFile(reactIndex);
    } else {
      res.sendFile(path.join(__dirname, 'public', 'index.html'));
    }
  }
});

// Global JSON error handler for API routes
app.use((err, req, res, next) => {
  if (req.path.startsWith('/api')) {
    console.error('API Error:', err.message);
    return res.status(err.status || 400).json({ error: err.message || '请求参数错误' });
  }
  next(err);
});

// Ensure upload/output dirs
['uploads/covers', 'uploads/workflows', 'uploads/temp', 'uploads/avatars', 'output'].forEach(dir => {
  const p = path.join(__dirname, dir);
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Zenith AI Server running at http://0.0.0.0:${PORT}`);
  console.log(`📂 Uploads: ${path.join(__dirname, 'uploads')}`);
  console.log(`📂 Output: ${path.join(__dirname, 'output')}`);
  console.log(`🔑 Default admin: admin / admin123`);

  // Init DB and default admin
  const db = require('./db/database').getDb();
  const bcrypt = require('bcryptjs');
  const adminExists = db.prepare('SELECT id FROM users WHERE username=?').get('admin');
  if (!adminExists) {
    const hash = bcrypt.hashSync('admin123', 10);
    let uid;
    do { uid = String(Math.floor(100000 + Math.random() * 900000)); }
    while (db.prepare('SELECT id FROM users WHERE user_uid=?').get(uid));
    db.prepare('INSERT INTO users (user_uid, username, nickname, email, password, role) VALUES (?,?,?,?,?,?)')
      .run(uid, 'admin', '管理员', 'admin@zenith.ai', hash, 'admin');
    console.log(`👤 Default admin created: admin / admin123 (UID: ${uid})`);
  }
  console.log(`🗄️  Database initialized`);
});
