const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

class ComfyUIService {
  constructor(baseUrl = 'http://127.0.0.1:8188') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.clientId = uuidv4();
  }

  setBaseUrl(url) {
    this.baseUrl = url.replace(/\/+$/, '');
  }

  _request(method, apiPath, body = null) {
    return new Promise((resolve, reject) => {
      const url = new URL(apiPath, this.baseUrl);
      const options = {
        method,
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        headers: { 'Content-Type': 'application/json' },
        timeout: 30000
      };
      const req = http.request(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try { resolve(JSON.parse(data)); }
          catch { resolve(data); }
        });
      });
      req.on('error', reject);
      req.on('timeout', () => { req.destroy(); reject(new Error('ComfyUI 请求超时')); });
      if (body) req.write(JSON.stringify(body));
      req.end();
    });
  }

  async checkConnection() {
    try {
      const res = await this._request('GET', '/system_stats');
      return { connected: true, info: res };
    } catch (err) {
      return { connected: false, error: err.message };
    }
  }

  async getQueue() {
    return this._request('GET', '/queue');
  }

  async cancelTask(promptId) {
    const id = String(promptId);
    console.log('[ComfyUI] cancelTask called for prompt:', id);

    // Strategy 1: Find task in queue and delete by index (correct ComfyUI API)
    try {
      const queue = await this.getQueue();
      const running = queue.queue_running || [];
      const pending = queue.queue_pending || [];

      // Build delete list: queue indices for this prompt_id
      const deleteIndices = [];
      pending.forEach((entry, idx) => {
        if (String(entry[1]) === id) deleteIndices.push(idx);
      });

      if (deleteIndices.length > 0) {
        console.log('[ComfyUI] Deleting from pending queue, indices:', deleteIndices);
        const result = await this._request('POST', '/queue', { delete: deleteIndices });
        console.log('[ComfyUI] Queue delete result:', JSON.stringify(result));
        // Also try /cancel as supplementary
        try { await this._request('POST', '/cancel', { id }); } catch(_) {}
        return { success: true, method: 'queue_delete', indices: deleteIndices };
      }

      // If in running queue, try /cancel then /interrupt fallback
      const isRunning = running.some(entry => String(entry[1]) === id);
      if (isRunning) {
        console.log('[ComfyUI] Task is running, trying /cancel');
        try {
          await this._request('POST', '/cancel', { id });
          console.log('[ComfyUI] /cancel sent for running task');
          return { success: true, method: 'cancel' };
        } catch(_) {}
        // /interrupt would kill all tasks — not doing that per user requirement
        console.log('[ComfyUI] Cannot interrupt running task without affecting others');
        return { success: false, reason: 'running_cannot_interrupt' };
      }

      console.log('[ComfyUI] Task not found in queue (may be completed or already cancelled)');
      return { success: true, method: 'already_gone' };
    } catch (err) {
      console.error('[ComfyUI] cancelTask error:', err.message);
    }

    // Strategy 2: Try /cancel directly
    try {
      console.log('[ComfyUI] Attempting /cancel directly');
      return await this._request('POST', '/cancel', { id });
    } catch (_) {}

    console.error('[ComfyUI] All cancel attempts failed');
    return { success: false, reason: 'all_methods_failed' };
  }

  async getTaskProgress(promptId) {
    const result = { status: 'unknown', progress: 0, current_step: 0, total_steps: 0 };
    try {
      const queue = await this.getQueue();
      const running = queue.queue_running || [];
      const pending = queue.queue_pending || [];
      for (let i = 0; i < running.length; i++) {
        if (String(running[i][1]) === String(promptId)) {
          result.status = 'running'; result.position = 1; result.tasks_ahead = 0; result.total = running.length + pending.length;
          return result;
        }
      }
      for (let i = 0; i < pending.length; i++) {
        if (String(pending[i][1]) === String(promptId)) {
          result.status = 'queued'; result.position = running.length + i + 1; result.tasks_ahead = running.length + i; result.total = running.length + pending.length;
          return result;
        }
      }
      // Not in queue — check history
      const history = await this.checkProgress(promptId);
      if (history && history[promptId]) {
        const h = history[promptId];
        if (h.status) {
          result.status = h.status;
          result.progress = h.progress || 0;
          return result;
        }
        // History entry exists but no status — probably errored or in progress
        if (h.outputs) {
          result.status = 'completed';
          result.progress = 100;
          return result;
        }
      }
      // Not in queue, not in history → task is either brand new (just submitted) or already done
      // Assume queued with optimistic position
      result.status = 'queued';
      result.position = (running.length + pending.length) + 1;
      result.tasks_ahead = running.length + pending.length;
      result.total = running.length + pending.length + 1;
    } catch(_) {}
    return result;
  }

  async checkProgress(promptId) {
    try {
      return await this._request('GET', '/history/' + promptId);
    } catch (_) {
      return null;
    }
  }

  async getHistory(promptId) {
    return this._request('GET', `/history/${promptId}`);
  }

  async uploadImage(filePath, filename) {
    return new Promise((resolve, reject) => {
      const url = new URL('/upload/image', this.baseUrl);
      const boundary = '----ComfyUIUpload' + Date.now();
      const fileBuffer = fs.readFileSync(filePath);
      const ext = path.extname(filename) || '.png';
      const uploadName = `${uuidv4()}${ext}`;

      const body = Buffer.concat([
        Buffer.from(`--${boundary}\r\n`),
        Buffer.from(`Content-Disposition: form-data; name="image"; filename="${uploadName}"\r\n`),
        Buffer.from(`Content-Type: image/${ext.replace('.','')}\r\n\r\n`),
        fileBuffer,
        Buffer.from(`\r\n--${boundary}--\r\n`)
      ]);

      const options = {
        method: 'POST',
        hostname: url.hostname,
        port: url.port,
        path: '/upload/image',
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': body.length
        },
        timeout: 60000
      };

      const req = http.request(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const result = JSON.parse(data);
            resolve(result.name || uploadName);
          } catch {
            resolve(uploadName);
          }
        });
      });
      req.on('error', reject);
      req.write(body);
      req.end();
    });
  }

  async submitWorkflow(workflowPath, overrides = {}) {
    const workflow = JSON.parse(fs.readFileSync(workflowPath, 'utf-8'));

    // Convert to API format if needed
    const apiWorkflow = workflow.nodes ? this._toApiFormat(workflow) : workflow;

    // Apply overrides
    for (const [nodeId, value] of Object.entries(overrides)) {
      if (apiWorkflow[nodeId] && apiWorkflow[nodeId].inputs) {
        const inputs = apiWorkflow[nodeId].inputs;
        const classType = (apiWorkflow[nodeId].class_type || '').toLowerCase();
        let applied = false;

        // Match by known input field names
        if (inputs.text !== undefined)          { inputs.text = value; applied = true; }
        else if (inputs.image !== undefined)    { inputs.image = value; applied = true; }
        else if (inputs.Number !== undefined)   { inputs.Number = Number(value); applied = true; }
        else if (inputs.number !== undefined)   { inputs.number = Number(value); applied = true; }
        else if (inputs.seed !== undefined)     { inputs.seed = Number(value); applied = true; }
        else if (inputs.ckpt_name !== undefined){ inputs.ckpt_name = value; applied = true; }
        else if (inputs.boolean !== undefined)  { inputs.boolean = value === true || value === 'true'; applied = true; }
        else if (inputs.value !== undefined)    { inputs.value = value; applied = true; }

        // Generic fallback: find first non-reference input
        if (!applied) {
          for (const [key, val] of Object.entries(inputs)) {
            if (!Array.isArray(val) && typeof val !== 'object') {
              inputs[key] = typeof val === 'number' ? Number(value) : value;
              applied = true;
              break;
            }
          }
        }

        if (!applied) {
          console.warn(`Override: could not find settable input for node ${nodeId} (${classType})`);
        }
      }
    }

    const payload = {
      client_id: this.clientId,
      prompt: apiWorkflow
    };

    const res = await this._request('POST', '/prompt', payload);
    return { prompt_id: res.prompt_id, workflow: apiWorkflow };
  }

  _toApiFormat(workflow) {
    const api = {};
    for (const node of workflow.nodes) {
      api[node.id] = {
        inputs: { ...node.inputs },
        class_type: node.type,
        _meta: { title: node.title || node.type }
      };
    }
    return api;
  }

  async pollResult(promptId, maxWait = 600, interval = 2000) {
    const start = Date.now();
    while ((Date.now() - start) < maxWait * 1000) {
      await new Promise(r => setTimeout(r, interval));
      const history = await this.getHistory(promptId);
      if (history && history[promptId]) {
        const outputs = history[promptId].outputs || {};
        const files = [];
        for (const [nodeId, output] of Object.entries(outputs)) {
          if (output.images) {
            for (const img of output.images) {
              files.push({
                nodeId,
                filename: img.filename,
                subfolder: img.subfolder || '',
                type: img.type || 'output',
                url: `${this.baseUrl}/view?filename=${encodeURIComponent(img.filename)}&subfolder=${encodeURIComponent(img.subfolder || '')}&type=${img.type || 'output'}`
              });
            }
          }
          if (output.gifs) {
            for (const gif of output.gifs) {
              files.push({
                nodeId,
                filename: gif.filename,
                subfolder: gif.subfolder || '',
                type: gif.type || 'output',
                url: `${this.baseUrl}/view?filename=${encodeURIComponent(gif.filename)}&subfolder=${encodeURIComponent(gif.subfolder || '')}&type=${gif.type || 'output'}`
              });
            }
          }
        }
        if (files.length > 0) return { status: 'completed', files };
        if (history[promptId].status?.completed === false) return { status: 'failed', error: '任务执行失败' };
      }
    }
    return { status: 'timeout', error: '任务超时' };
  }
}

module.exports = ComfyUIService;
