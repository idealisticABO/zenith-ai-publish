/**
 * RunningHub API 适配层
 *
 * 官方 API (2025-05-21):
 *   创建任务: POST /openapi/v2/run/ai-app/{APP_ID}
 *   查询任务: POST /openapi/v2/query
 *   上传文件: POST /openapi/v2/media/upload/binary
 *
 * 状态值: QUEUED → RUNNING → SUCCESS / FAILED
 * 结果: results[].url (24h 有效期)
 */

const https = require('https');
const http = require('http');
const fs = require('fs');
const FormData = require('form-data');

// ── 辅助 ────────────────────────────────────────────────

function maskKey(key) {
  if (!key) return '(none)';
  if (key.length <= 8) return key.slice(0, 2) + '***';
  return key.slice(0, 4) + '***' + key.slice(-4);
}

function parseUrl(raw) {
  const u = new URL(raw.replace(/\/+$/, ''));
  return {
    hostname: u.hostname,
    port: u.port || (u.protocol === 'https:' ? 443 : 80),
    isHttps: u.protocol === 'https:',
  };
}

function jsonRequest(method, fullUrl, { headers = {}, body = null, timeout = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    const { hostname, port, isHttps } = parseUrl(fullUrl);
    const path = fullUrl.replace(/^https?:\/\/[^/]+/, '') || '/';

    const opts = {
      hostname, port, path, method,
      headers: { ...headers },
      timeout,
    };
    if (body && typeof body !== 'string') {
      opts.headers['Content-Type'] = 'application/json';
    }

    const mod = isHttps ? https : http;
    const req = mod.request(opts, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on('timeout', () => { req.destroy(); reject(new Error('RunningHub 请求超时')); });
    req.on('error', err => reject(new Error(`RunningHub 网络错误: ${err.message}`)));

    if (body) {
      if (typeof body === 'string') req.write(body);
      else req.write(JSON.stringify(body));
    }
    req.end();
  });
}

// ── 文件上传到 RunningHub ───────────────────────────────

/**
 * POST /openapi/v2/media/upload/binary
 * multipart/form-data, field: file
 *
 * 返回: { code:0, message:"success", data:{ download_url, fileName, size } }
 */
async function uploadFileToRunningHub(localPath, baseUrl, apiToken) {
  if (!fs.existsSync(localPath)) throw new Error('上传文件不存在');

  const fileStats = fs.statSync(localPath);
  const MAX_SIZE = 20 * 1024 * 1024;
  if (fileStats.size > MAX_SIZE) {
    throw new Error(`文件过大 (${(fileStats.size / 1024 / 1024).toFixed(1)}MB > 20MB)`);
  }

  const form = new FormData();
  form.append('file', fs.createReadStream(localPath));

  const uploadUrl = `${baseUrl}/openapi/v2/media/upload/binary`;

  return new Promise((resolve, reject) => {
    const { hostname, port, isHttps } = parseUrl(uploadUrl);
    const path = '/openapi/v2/media/upload/binary';

    const opts = {
      hostname, port, path, method: 'POST',
      headers: {
        ...form.getHeaders(),
        'Authorization': `Bearer ${apiToken}`,
      },
      timeout: 60000,
    };

    const mod = isHttps ? https : http;
    const req = mod.request(opts, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.code !== 0) {
            return reject(new Error(`RunningHub 上传失败: ${json.message || '未知错误'}`));
          }
          resolve({
            fileName: json.data?.fileName || '',
            downloadUrl: json.data?.download_url || '',
            size: json.data?.size,
          });
        } catch (e) {
          reject(new Error(`RunningHub 上传返回解析失败: ${data.slice(0, 200)}`));
        }
      });
    });

    req.on('timeout', () => { req.destroy(); reject(new Error('RunningHub 上传超时')); });
    req.on('error', err => reject(new Error(`RunningHub 上传网络错误: ${err.message}`)));

    form.pipe(req);
  });
}

// ── 创建任务 ─────────────────────────────────────────────

/**
 * POST /openapi/v2/run/ai-app/{workflowId}
 *
 * Body: { nodeInfoList, instanceType, usePersonalQueue, retainSeconds, webhookUrl }
 * 返回: { code:0, data:{ taskId } }
 */
async function createTask({ workflowId, nodeInfoList = [], baseUrl, apiToken }) {
  if (!workflowId) throw new Error('缺少 workflowId');
  if (!baseUrl) throw new Error('缺少 RunningHub API 地址');
  if (!apiToken) throw new Error('缺少 RunningHub API Token');

  // 处理用户可能粘贴的完整路径 /openapi/v2/run/ai-app/2057308551613337602
  const cleanId = String(workflowId).replace(/^.*\//, '').trim();

  console.log(`[RunningHub] 创建任务 workflowId=${cleanId} token=${maskKey(apiToken)}`);

  const url = `${baseUrl}/openapi/v2/run/ai-app/${cleanId}`;

  const body = {
    nodeInfoList: nodeInfoList.map(n => ({
      nodeId: String(n.nodeId),
      fieldName: String(n.fieldName),
      fieldValue: String(n.fieldValue || ''),
    })),
    instanceType: 'default',
    usePersonalQueue: 'false',
    retainSeconds: 30,
  };

  const result = await jsonRequest('POST', url, {
    headers: { 'Authorization': `Bearer ${apiToken}` },
    body,
    timeout: 60000,
  });

  if (result.status !== 200) {
    throw new Error(`RunningHub 返回 HTTP ${result.status}`);
  }

  // 官方返回格式: { taskId, status, errorCode, errorMessage, results, clientId, promptTips }
  const resp = result.body || {};

  // 检查错误: status=FAILED 或 有 errorCode/errorMessage 且无有效 taskId
  if (resp.status === 'FAILED' || (resp.errorCode && !resp.taskId) || (resp.errorMessage && !resp.taskId)) {
    throw new Error(`RunningHub 创建失败: ${resp.errorMessage || resp.errorCode || '未知错误'}`);
  }

  const taskId = resp.taskId;
  if (!taskId) {
    console.error('[RunningHub] 无法提取 taskId, body:', JSON.stringify(resp));
    throw new Error('RunningHub 未返回 taskId，响应内容: ' + (resp.errorMessage || resp.errorCode || JSON.stringify(resp).slice(0, 200)));
  }

  return { taskId: String(taskId), status: resp.status || 'RUNNING' };
}

// ── 查询任务状态 ─────────────────────────────────────────

/**
 * POST /openapi/v2/query
 *
 * Body: { taskId }
 * 状态: QUEUED | RUNNING | SUCCESS | FAILED
 * 成功时含 results[].url
 */
async function getTaskStatus(taskId, baseUrl, apiToken) {
  if (!taskId) throw new Error('缺少 taskId');

  const url = `${baseUrl}/openapi/v2/query`;

  const result = await jsonRequest('POST', url, {
    headers: { 'Authorization': `Bearer ${apiToken}` },
    body: { taskId },
    timeout: 15000,
  });

  if (result.status !== 200) {
    throw new Error(`RunningHub 查询 HTTP ${result.status}`);
  }

  const data = result.body?.data || result.body || {};

  // 状态值规范化
  const rawStatus = (data.status || 'UNKNOWN').toUpperCase();
  let status = rawStatus;
  let results = data.results || [];

  return {
    status,
    results,
    message: data.errorMessage || data.message || data.msg || data.error || null,
    progress: data.progress !== undefined ? Number(data.progress) : undefined,
  };
}

// ── 获取任务输出 ─────────────────────────────────────────

/**
 * 通过 /query 接口获取结果 (与 getTaskStatus 相同, 但聚焦输出)
 */

function inferFileType(result) {
  const raw = String(result?.fileType || result?.file_type || result?.outputType || result?.output_type || result?.type || '').toLowerCase();
  const url = String(result?.url || result?.fileUrl || result?.file_url || '').toLowerCase();
  if (['video', 'mp4', 'webm', 'mov', 'avi', 'mkv'].includes(raw) || /\.(mp4|webm|mov|avi|mkv)(\?|$)/.test(url)) return 'video';
  if (['model', 'glb', 'gltf', 'obj', 'fbx', 'stl'].includes(raw) || /\.(glb|gltf|obj|fbx|stl)(\?|$)/.test(url)) return 'model';
  return raw || 'image';
}

function normalizeResultFile(r, i = 0) {
  return {
    nodeId: r.nodeId || r.node_id || `output_${i}`,
    fileName: r.fileName || r.file_name || r.name || `output_${i}`,
    fileUrl: r.url || r.fileUrl || r.file_url || '',
    fileType: inferFileType(r),
    outputType: r.outputType || r.output_type || null,
  };
}

async function getTaskOutputs(taskId, baseUrl, apiToken) {
  const statusResult = await getTaskStatus(taskId, baseUrl, apiToken);
  const outputs = (statusResult.results || []).map(normalizeResultFile);

  return { outputs };
}

module.exports = {
  uploadFileToRunningHub,
  createTask,
  getTaskStatus,
  getTaskOutputs,
  normalizeResultFile,
  maskKey,
};
