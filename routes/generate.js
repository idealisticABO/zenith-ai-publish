const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getDb } = require('../db/database');
const { optionalAuth } = require('../middleware/auth');

const router = express.Router();

// File upload config
const uploadDir = path.join(__dirname, '..', 'uploads');
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    cb(null, `gen_${Date.now()}_${Math.random().toString(36).slice(2,8)}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /\.(jpg|jpeg|png|gif|webp|bmp)$/i;
    cb(null, allowed.test(path.extname(file.originalname)));
  }
});

// POST /api/generate/image — Text-to-image or image-to-image via Gemini API
router.post('/image', optionalAuth, upload.array('images', 10), async (req, res) => {
  const db = getDb();
  const geminiKey = db.prepare("SELECT value FROM settings WHERE key='gemini_api_key'").get();
  const geminiUrl = db.prepare("SELECT value FROM settings WHERE key='gemini_api_url'").get();
  const geminiModel = db.prepare("SELECT value FROM settings WHERE key='gemini_model'").get();
  const chatgptModel = db.prepare("SELECT value FROM settings WHERE key='chatgpt_model'").get();

  const apiKey = geminiKey?.value || '';
  const apiUrl = (geminiUrl?.value || 'https://ai.t8star.org') + '/v1/chat/completions';

  // User-selected model → admin-configured mapping
  const userModel = req.body.model || 'gemini';
  const modelMap = {
    gemini: geminiModel?.value || 'gemini-3.1-flash-image-preview-2k',
    chatgpt: chatgptModel?.value || 'gpt-image-2'
  };
  const model = modelMap[userModel] || modelMap.gemini;

  if (!apiKey) {
    return res.status(400).json({ error: '请先在管理面板配置 Gemini API Key' });
  }

  const prompt = req.body.prompt || '';
  const aspectRatio = req.body.aspect_ratio || req.body.aspectRatio || '1:1';
  const resolution = req.body.size || req.body.resolution || '2K';
  const allowedRatios = new Set(['21:9', '16:9', '4:3', '3:2', '1:1', '2:3', '3:4', '4:5', '5:4', '9:16', '9:21']);
  const allowedResolutions = new Set(['1K', '2K', '4K']);
  const savedPaths = (req.files || []).map(f => '/uploads/' + f.filename);

  const saveHomeGenTask = (status, resultImages = [], resultText = '', errorMessage = '') => {
    if (!req.user) return;
    db.prepare(`INSERT INTO tasks (user_id, app_id, prompt, status, result_images, result_text, error_message, input_images, completed_at)
      VALUES (?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)`)
      .run(req.user.id, null, prompt, status, JSON.stringify(resultImages || []),
        (resultText || '').substring(0, 2000), (errorMessage || '').substring(0, 1000), JSON.stringify(savedPaths));
  };
  if (!prompt.trim()) {
    return res.status(400).json({ error: '请输入提示词' });
  }

  // Build the message content array
  const contentParts = [];

  // Add text prompt. Keep resolution as prompt guidance because this API's
  // OpenAI-compatible chat endpoint rejects `size: 1K/2K/4K` in the JSON body.
  const safeResolution = allowedResolutions.has(resolution) ? resolution : '2K';
  const finalPrompt = allowedRatios.has(aspectRatio)
    ? `${prompt}\n\naspect_ratio: ${aspectRatio}\nresolution: ${safeResolution}`
    : `${prompt}\n\nresolution: ${safeResolution}`;
  contentParts.push({ type: 'text', text: finalPrompt });

  // Add uploaded images as base64 data URIs
  if (req.files && req.files.length > 0) {
    for (const file of req.files) {
      const imageBuffer = fs.readFileSync(file.path);
      const base64 = imageBuffer.toString('base64');
      const mimeType = file.mimetype || 'image/png';
      contentParts.push({
        type: 'image_url',
        image_url: { url: `data:${mimeType};base64,${base64}` }
      });
    }
  }

  const payload = {
    model,
    messages: [{ role: 'user', content: contentParts }],
    aspect_ratio: allowedRatios.has(aspectRatio) ? aspectRatio : undefined,
    stream: false
  };

  try {
    const https = require('https');
    const http = require('http');
    const urlObj = new URL(apiUrl);
    const transport = urlObj.protocol === 'https:' ? https : http;

    const result = await new Promise((resolve, reject) => {
      const body = JSON.stringify(payload);
      const req2 = transport.request(urlObj, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Content-Length': Buffer.byteLength(body)
        },
        timeout: 120000
      }, (apiRes) => {
        let data = '';
        apiRes.on('data', chunk => data += chunk);
        apiRes.on('end', () => {
          try {
            const json = JSON.parse(data);
            resolve(json);
          } catch (e) {
            reject(new Error('Invalid JSON response'));
          }
        });
      });
      req2.on('error', reject);
      req2.on('timeout', () => { req2.destroy(); reject(new Error('请求超时')); });
      req2.write(body);
      req2.end();
    });

    if (result?.error) {
      const errorMessage = typeof result.error === 'string'
        ? result.error
        : (result.error.message || JSON.stringify(result.error));
      saveHomeGenTask('failed', [], JSON.stringify(result).substring(0, 2000), errorMessage);
      return res.status(502).json({ error: errorMessage });
    }

    // Extract image from response
    let images = [];
    let textOutput = '';

    if (result.choices && result.choices[0]) {
      const msg = result.choices[0].message;
      const content = msg.content;
      if (content) {
        if (typeof content === 'string') {
          textOutput = content;
          // Parse Markdown image syntax: ![image](url) or ![...](url)
          const mdImgRegex = /!\[.*?\]\((https?:\/\/[^\s)]+\.(?:jpg|jpeg|png|gif|webp)[^)]*)\)/gi;
          const mdMatches = content.match(mdImgRegex);
          if (mdMatches) {
            for (const m of mdMatches) {
              const urlMatch = m.match(/\((https?:\/\/[^\s)]+)\)/);
              if (urlMatch) images.push(urlMatch[1]);
            }
          }
          // Also try plain base64 data URIs
          if (images.length === 0) {
            const b64Regex = /data:image\/[^;]+;base64,[A-Za-z0-9+/=]{100,}/g;
            const b64Matches = content.match(b64Regex);
            if (b64Matches) images = b64Matches;
          }
        } else if (Array.isArray(content)) {
          for (const part of content) {
            if (part.type === 'image_url' && part.image_url?.url) {
              images.push(part.image_url.url);
            } else if (part.type === 'text') {
              textOutput += (textOutput ? '\n' : '') + part.text;
            }
          }
        }
      }
    }

    // Download remote images to local storage
    const localImages = [];
    if (images.length > 0) {
      const outputDir = path.join(__dirname, '..', 'output', 'gen');
      if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

      for (const imgUrl of images) {
        if (imgUrl.startsWith('data:')) {
          // Base64 data URI — decode and save
          const matches = imgUrl.match(/^data:image\/(\w+);base64,(.+)$/);
          if (matches) {
            const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
            const fname = 'gen_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.' + ext;
            const fpath = path.join(outputDir, fname);
            fs.writeFileSync(fpath, Buffer.from(matches[2], 'base64'));
            localImages.push('/output/gen/' + fname);
          }
        } else {
          // Remote URL — download
          try {
            const fname = 'gen_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + path.extname(imgUrl).split('?')[0] || '.jpg';
            const fpath = path.join(outputDir, fname);
            await downloadFile(imgUrl, fpath);
            localImages.push('/output/gen/' + fname);
          } catch (err) {
            console.error('Download failed:', imgUrl, err.message);
            // Fall back to original URL
            localImages.push(imgUrl);
          }
        }
      }
    }

    if (localImages.length > 0) {
      saveHomeGenTask('completed', localImages, textOutput || '', '');
      return res.json({ images: localImages, text: textOutput?.substring(0, 2000) || '' });
    }

    // Return plain text
    const summary = textOutput || JSON.stringify(result).substring(0, 2000);
    if (summary) {
      saveHomeGenTask('completed', [], summary, '');
    }
    res.json({ text: summary, images: [] });
  } catch (err) {
    console.error('Gemini API error:', err.message);
    res.status(502).json({ error: '图片生成失败: ' + err.message });
  }
});

module.exports = router;

// Helper: download remote file to local path
function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? require('https') : require('http');
    protocol.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return downloadFile(res.headers.location, dest).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error('HTTP ' + res.statusCode));
      }
      const file = fs.createWriteStream(dest);
      res.pipe(file);
      file.on('finish', () => { file.close(); resolve(); });
      file.on('error', reject);
    }).on('error', reject);
  });
}
