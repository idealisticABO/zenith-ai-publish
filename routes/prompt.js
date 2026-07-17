const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const { getDb } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.post('/optimize', authMiddleware, (req, res) => {
  const { prompt } = req.body;
  if (!prompt || !prompt.trim()) {
    return res.status(400).json({ error: '请输入提示词' });
  }

  const db = getDb();
  const modelRow = db.prepare("SELECT value FROM settings WHERE key='siliconflow_model'").get();
  const model = modelRow?.value || 'Pro/zai-org/GLM-5.1';

  const scriptPath = path.join(__dirname, '..', 'prompt_optimize.py');
  const args = [scriptPath, prompt];
  if (model) args.push('--model', model);

  const python = spawn('python', args, {
    cwd: path.join(__dirname, '..'),
    timeout: 50000,
    windowsHide: true,
    env: { ...process.env, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8' }
  });

  let stdout = '';
  let stderr = '';

  python.stdout.on('data', (data) => { stdout += data.toString(); });
  python.stderr.on('data', (data) => { stderr += data.toString(); });

  python.on('close', (code) => {
    if (code !== 0) {
      const errMsg = stderr.trim() || 'Python process exited with code ' + code;
      return res.status(500).json({ error: '优化失败: ' + errMsg.substring(0, 200) });
    }

    const optimized = stdout.trim();
    if (!optimized || optimized.startsWith('ERROR:')) {
      return res.status(500).json({ error: optimized || 'API 返回了空结果' });
    }

    res.json({ optimized });
  });

  python.on('error', (err) => {
    res.status(500).json({ error: '无法启动 Python: ' + err.message + '。请确保 Python 已安装并在 PATH 中' });
  });
});

module.exports = router;
