const API = '/api';

const ERROR_ZH = [
  [/failed to fetch|networkerror|load failed/i, '无法连接服务器，请检查网络或稍后重试'],
  [/unexpected token|json/i, '服务器返回异常，请稍后重试'],
  [/timeout/i, '请求超时，请稍后重试'],
];

function humanizeError(msg) {
  for (const [re, zh] of ERROR_ZH) if (re.test(msg)) return zh;
  return msg;
}

export async function api(path, options = {}) {
  const headers = { ...options.headers };
  const token = localStorage.getItem('token');
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }
  let res, data;
  try {
    res = await fetch(`${API}${path}`, { ...options, headers });
    data = await res.json();
  } catch (e) {
    throw new Error(humanizeError(e.message || ''));
  }
  if (!res.ok) {
    if (res.status === 401) { localStorage.removeItem('token'); localStorage.removeItem('user'); }
    throw new Error(humanizeError(data.error || '请求失败'));
  }
  return data;
}

// 带上传进度回调的文件上传（XMLHttpRequest，fetch 不支持 upload progress）
export function apiUpload(path, file, { onProgress, field = 'file' } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API}${path}`);
    const token = localStorage.getItem('token');
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    }
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText || '{}'); } catch { /* ignore */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else {
        if (xhr.status === 401) { localStorage.removeItem('token'); localStorage.removeItem('user'); }
        reject(new Error(humanizeError(data.error || '上传失败')));
      }
    };
    xhr.onerror = () => reject(new Error(humanizeError('failed to fetch')));
    xhr.ontimeout = () => reject(new Error(humanizeError('timeout')));
    const fd = new FormData();
    fd.append(field, file);
    xhr.send(fd);
  });
}

export const CATEGORIES = ['ComfyUI 应用', 'SLG 美术应用', 'AI工具'];

// 获取所有分类 (返回完整对象数组: [{id, name, icon, description}, ...])
export async function fetchCategories() {
  try {
    const d = await api('/categories');
    return d.categories || [];
  } catch {
    return [];
  }
}

// CRUD 请求方法，供后台 admin.jsx 调用
export const addCategory = (data) => api('/categories', { method: 'POST', body: data });
export const updateCategory = (id, data) => api(`/categories/${id}`, { method: 'PUT', body: data });
export const deleteCategory = (id) => api(`/categories/${id}`, { method: 'DELETE' });
export const updateCategoryOrder = (ids) => api('/categories/reorder', { method: 'PUT', body: { ids } });
export const updateAppOrder = (ids) => api('/apps/reorder', { method: 'PUT', body: { ids } });

export function formatDate(d) {
  if (!d) return '-';
  const t = new Date(d);
  return `${t.getFullYear()}-${pad(t.getMonth()+1)}-${pad(t.getDate())} ${pad(t.getHours())}:${pad(t.getMinutes())}`;
}
function pad(n) { return String(n).padStart(2, '0'); }

export const STATUS_ICONS = { pending:'⏳', queued:'🔄', running:'🎨', completed:'✅', failed:'❌', cancelled:'🚫' };
export const STATUS_LABELS = { pending:'等待中', queued:'队列中', running:'生成中', completed:'已完成', failed:'失败', cancelled:'已取消' };
