/* ========== Zenith AI - Main App ========== */

const API = '/api';
const APP_CATEGORIES = ['ComfyUI 应用', 'SLG 美术应用', 'AI工具'];
let currentUser = null;
let currentPage = 'home';

// ===== Init =====
document.addEventListener('DOMContentLoaded', () => {
  checkAuth();
  handleRoute();
  window.addEventListener('popstate', handleRoute);
  initBorderGlow();
  initGlobalDrop();
});

// ===== BorderGlow — mouse-tracking edge glow on cards =====
function initBorderGlow() {
  document.addEventListener('pointermove', e => {
    document.querySelectorAll('.border-glow').forEach(card => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const dx = Math.abs(x - cx);
      const dy = Math.abs(y - cy);
      const kx = dx !== 0 ? cx / dx : 999;
      const ky = dy !== 0 ? cy / dy : 999;
      const edge = Math.min(Math.max(1 / Math.min(kx, ky), 0), 1);
      const angle = Math.atan2(y - cy, x - cx) * (180 / Math.PI) + 90;
      card.style.setProperty('--edge-proximity', (edge * 100).toFixed(1));
      card.style.setProperty('--cursor-angle', angle.toFixed(1) + 'deg');
    });
  });
}

// Global drag-drop
function initGlobalDrop() {
  document.addEventListener('dragover', e => { e.preventDefault(); });
  document.addEventListener('drop', e => {
    e.preventDefault();
    // Only process on home page (genCard exists)
    var card = document.getElementById('genCard');
    if (!card) return;
    // Skip drops on the card itself (card handles its own)
    if (card.contains(e.target)) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleGenFiles(e.dataTransfer.files);
    }
  });
}

// ===== Auth =====
function checkAuth() {
  const token = localStorage.getItem('token');
  const user = localStorage.getItem('user');
  if (token && user) {
    currentUser = JSON.parse(user);
    updateNavAuth();
  }
}

async function doLogin() {
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;
  if (!username || !password) return toast('请填写用户名和密码', 'warning');

  try {
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    currentUser = data.user;
    updateNavAuth();
    closeModal('login');
    toast('登录成功！', 'success');
    handleRoute();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function doRegister() {
  const username = document.getElementById('regUsername').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  if (!username || !email || !password) return toast('请填写所有字段', 'warning');
  if (password.length < 6) return toast('密码至少6位', 'warning');

  try {
    const res = await fetch(`${API}/auth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    currentUser = data.user;
    updateNavAuth();
    closeModal('register');
    toast('注册成功！', 'success');
    handleRoute();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function doLogout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  currentUser = null;
  updateNavAuth();
  toast('已退出登录');
  navigate('/');
}

function updateNavAuth() {
  const navAuth = document.getElementById('navAuth');
  const navUser = document.getElementById('navUser');
  const navLinks = document.getElementById('navLinks');

  if (currentUser) {
    navAuth.style.display = 'none';
    navUser.style.display = 'flex';
    document.getElementById('userAvatarSmall').textContent = (currentUser.nickname || currentUser.username)[0].toUpperCase();
    document.getElementById('userNameDisplay').textContent = currentUser.nickname || currentUser.username;

    // Show admin link if admin
    document.getElementById('adminMenuLink').style.display = currentUser.role === 'admin' ? 'block' : 'none';

    navLinks.innerHTML = `
      <a href="#" onclick="navigate('/')">首页</a>
      <a href="#" onclick="navigate('/dashboard')">我的任务</a>
      <a href="#" onclick="navigate('/tutorial')">教程</a>
    `;
  } else {
    navAuth.style.display = 'flex';
    navUser.style.display = 'none';
    navLinks.innerHTML = `
      <a href="#" onclick="navigate('/')">首页</a>
      <a href="#" onclick="navigate('/tutorial')">教程</a>
    `;
  }
}

function toggleUserMenu() {
  const dd = document.getElementById('userDropdown');
  dd.style.display = dd.style.display === 'none' ? 'block' : 'none';
}

function closeUserMenu() {
  document.getElementById('userDropdown').style.display = 'none';
}

// Close dropdown when clicking outside
document.addEventListener('click', (e) => {
  const navUser = document.getElementById('navUser');
  if (navUser && !navUser.contains(e.target)) {
    document.getElementById('userDropdown').style.display = 'none';
  }
});

// ===== API Helpers =====
async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const token = localStorage.getItem('token');
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401) { doLogout(); throw new Error('请重新登录'); }
    throw new Error(data.error || '请求失败');
  }
  return data;
}

// ===== Navigation =====
function navigate(path) {
  history.pushState(null, '', path);
  handleRoute();
  window.scrollTo(0, 0);
}

function handleRoute() {
  const path = window.location.pathname;
  document.getElementById('navSearch').value = '';

  // Save gen state before leaving home page
  if (currentPage === 'home' && path !== '/') {
    const promptEl = document.getElementById('genPrompt');
    if (promptEl) genState.prompt = promptEl.value;
    const modelEl = document.getElementById('genModel');
    if (modelEl) genState.model = modelEl.value;
  }

  if (path === '/') renderHome();
  else if (path === '/profile') renderProfile();
  else if (path === '/dashboard') renderDashboard();
  else if (path === '/admin') renderAdmin();
  else if (path === '/tutorial') renderTutorial();
  else if (path.startsWith('/app/')) {
    const slug = path.split('/app/')[1];
    renderAppDetail(slug);
  }
  else renderHome();
}

// ===== Home Page =====
function renderHome() {
  currentPage = 'home';
  const catBtns = APP_CATEGORIES.map(c =>
    `<button class="hero-btn" onclick="filterCategory('${c}')"><span>📱</span>${c}</button>`
  ).join('');

  document.getElementById('app').innerHTML = `
    <div class="hero">
      <h1>Zenith AI</h1>
      <p class="hero-desc">基于 ComfyUI 的强大 AI 图像处理工具集</p>
      <div class="hero-buttons">
        <button class="hero-btn active" onclick="filterCategory('')"><span>📱</span>全部应用</button>
        ${catBtns}
      </div>
    </div>
    <div class="container">
      ${renderImageGenCard()}
      <div class="section">
        <div class="section-header">
          <div class="section-tag">Zenith AI APPS</div>
          <h2 class="section-title">AI 应用工具集</h2>
          <p class="section-desc">专业的 AI 图像处理工具集，覆盖多种应用场景</p>
        </div>
        <div class="app-grid" id="appGrid">
          <div class="loading"><div class="spinner"></div>加载中...</div>
        </div>
      </div>
    </div>
  `;
  loadApps();
}

let currentCategory = '';

async function loadApps(category = '') {
  currentCategory = category;
  const grid = document.getElementById('appGrid');
  if (!grid) return;
  grid.innerHTML = '<div class="loading"><div class="spinner"></div>加载中...</div>';

  try {
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    const data = await api(`/apps?${params}`);
    if (data.apps.length === 0) {
      grid.innerHTML = '<div class="empty-state"><div class="empty-icon">📭</div><h4>暂无应用</h4><p>该分类下暂无可用的应用</p></div>';
      return;
    }
    grid.innerHTML = data.apps.map(app => createAppCard(app)).join('');
  } catch (err) {
    grid.innerHTML = `<div class="empty-state"><div class="empty-icon">❌</div><h4>加载失败</h4><p>${escapeHtml(err.message)}</p></div>`;
  }
}

function filterCategory(cat) {
  document.querySelectorAll('.hero-btn').forEach(b => b.classList.remove('active'));
  const btns = document.querySelectorAll('.hero-btn');
  btns.forEach(b => {
    if (!cat && b.textContent.includes('全部')) b.classList.add('active');
    else if (cat && b.textContent.includes(cat)) b.classList.add('active');
  });
  loadApps(cat);
}

// ===== Image Generation Card (Homepage) =====
// Persistent state — survives navigation away/back
const genState = {
  images: [],
  imageCount: 0,
  prompt: '',
  model: 'gemini',
  status: 'idle',
  results: [],
  resultText: '',
  currentTaskId: null,
  inputImages: []     // URLs from previous generation for re-generate
};

function renderImageGenCard() {
  const gs = genState;
  const slotsHtml = renderGenSlots();
  return `
    <div class="img-gen-card border-glow" id="genCard"
         ondragover="event.preventDefault();document.getElementById('genCard').classList.add('drag-over')"
         ondragleave="document.getElementById('genCard').classList.remove('drag-over')"
         ondrop="handleGenDrop(event)">
      <span class="edge-light"></span>
      <div class="img-gen-upload-grid" id="genUploadGrid">
        ${slotsHtml}
      </div>
      <input type="file" id="genFileInput" accept="image/*" multiple style="display:none" onchange="handleGenFiles(this.files)">
      <div class="img-gen-right">
        <div class="img-gen-input">
          <textarea id="genPrompt" placeholder="请输入图片生成的提示词，例如 "一把中世纪斧头"" rows="5">${escapeHtml(gs.prompt)}</textarea>
        </div>
        <div class="img-gen-controls">
          <select id="genModel" class="gen-model-select">
            <option value="gemini" ${gs.model==='gemini'?'selected':''}>Gemini 模型</option>
            <option value="chatgpt" ${gs.model==='chatgpt'?'selected':''}>ChatGPT 模型</option>
          </select>
          <button class="img-gen-submit" id="genSubmitBtn" onclick="submitImageGen()"${gs.status==='generating'?' disabled':''}>${gs.status === 'generating' ? '⏳ 生成中...' : '立即生成'}</button>
        </div>
      </div>
    </div>
    <div class="img-gen-result" id="genResults" style="display:${gs.results.length > 0 || gs.resultText ? 'flex' : 'none'}">${renderGenResults()}</div>
  `;
}

function renderGenSlots() {
  const imgs = genState.images;
  let html = '';

  // Show result images from re-generate (accessible URLs)
  if (genState.inputImages && genState.inputImages.length > 0) {
    for (let i = 0; i < genState.inputImages.length; i++) {
      html += '<div class="img-gen-slot img-gen-slot-filled" onclick="event.stopPropagation()">'
        + '<img src="' + escapeHtml(genState.inputImages[i]) + '" alt="参考图">'
        + '</div>';
    }
  }

  // Show File objects (newly uploaded)
  for (let i = 0; i < imgs.length; i++) {
    const url = URL.createObjectURL(imgs[i]);
    html += '<div class="img-gen-slot img-gen-slot-filled" onclick="event.stopPropagation()">'
      + '<img src="' + url + '" alt="">'
      + '<button class="img-gen-slot-delete" onclick="removeGenImage(' + i + ');event.stopPropagation()" title="删除">×</button>'
      + '</div>';
  }
  html += '<div class="img-gen-slot img-gen-slot-empty" onclick="document.getElementById(\'genFileInput\').click()">'
    + '<span class="plus">+</span>'
    + ((imgs.length + genState.inputImages.length) === 0 ? '<span class="img-gen-slot-add-hint">添加图片</span>' : '')
    + '</div>';
  return html;
}

function renderGenResults() {
  const gs = genState;
  if (gs.status === 'generating') return '<div class="loading"><div class="spinner"></div>正在生成图片，请稍候...</div>';
  if (gs.results.length > 0) return gs.results.map(img => '<img src="' + img + '" alt="生成结果" onclick="previewImage(\'' + img + '\')">').join('');
  if (gs.resultText) return '<div class="error-msg">' + escapeHtml(gs.resultText) + '</div>';
  return '';
}

function handleGenDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  var card = document.getElementById('genCard');
  if (card) card.classList.remove('drag-over');
  handleGenFiles(e.dataTransfer.files);
}

function handleGenFiles(files) {
  genState.images = [...genState.images, ...Array.from(files)];
  refreshGenSlots();
}

function removeGenImage(idx) {
  genState.images.splice(idx, 1);
  refreshGenSlots();
}

function refreshGenSlots() {
  const grid = document.getElementById('genUploadGrid');
  if (!grid) return;
  grid.innerHTML = renderGenSlots();
}

async function submitImageGen() {
  const prompt = document.getElementById('genPrompt').value.trim();
  if (!prompt) return toast('请输入提示词', 'warning');

  // Save state before generating
  genState.prompt = prompt;
  genState.model = document.getElementById('genModel').value;
  genState.status = 'generating';
  genState.results = [];
  genState.resultText = '';

  const btn = document.getElementById('genSubmitBtn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ 生成中...'; }

  const re = document.getElementById('genResults');
  if (re) { re.style.display = 'flex'; re.innerHTML = '<div class="loading"><div class="spinner"></div>正在生成图片，请稍候...</div>'; }

  const formData = new FormData();
  formData.append('prompt', prompt);
  formData.append('model', genState.model);
  genState.images.forEach((file, i) => formData.append('images', file));

  try {
    const token = localStorage.getItem('token');
    const headers = token ? { 'Authorization': 'Bearer ' + token } : {};
    const res = await fetch(API + '/generate/image', {
      method: 'POST', headers, body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    if (data.images && data.images.length > 0) {
      genState.results = data.images;
      genState.status = 'done';
      const re = document.getElementById('genResults');
      if (re) { re.style.display = 'flex'; re.innerHTML = data.images.map(img => '<img src="' + img + '" alt="结果" onclick="previewImage(\'' + img + '\')">').join(''); }
    } else if (data.text) {
      genState.resultText = data.text;
      genState.status = 'done';
      const re = document.getElementById('genResults');
      if (re) { re.style.display = 'flex'; re.innerHTML = '<div class="error-msg">' + escapeHtml(data.text) + '</div>'; }
    } else {
      genState.status = 'done';
      const re = document.getElementById('genResults');
      if (re) re.innerHTML = '<div class="error-msg">未获取到生成结果</div>';
    }
  } catch (err) {
    genState.status = 'done';
    genState.resultText = err.message;
    const re = document.getElementById('genResults');
    if (re) { re.style.display = 'flex'; re.innerHTML = '<div class="error-msg">❌ ' + escapeHtml(err.message) + '</div>'; }
  } finally {
    const btn = document.getElementById('genSubmitBtn');
    if (btn) { btn.disabled = false; btn.textContent = '立即生成'; }
  }
}

function searchApps() {
  const q = document.getElementById('navSearch').value.trim();
  if (q) {
    document.getElementById('app').innerHTML = `
      <div class="hero"><h1>搜索结果</h1><p class="hero-desc">"${escapeHtml(q)}"</p></div>
      <div class="container"><div class="section"><div class="app-grid" id="appGrid"></div></div></div>
    `;
    (async () => {
      const grid = document.getElementById('appGrid');
      try {
        const data = await api(`/apps?search=${encodeURIComponent(q)}`);
        if (data.apps.length === 0) {
          grid.innerHTML = '<div class="empty-state"><div class="empty-icon">🔍</div><h4>未找到结果</h4></div>';
          return;
        }
        grid.innerHTML = data.apps.map(app => createAppCard(app)).join('');
      } catch (err) {
        grid.innerHTML = `<div class="empty-state"><h4>搜索失败</h4><p>${escapeHtml(err.message)}</p></div>`;
      }
    })();
  }
}

function renderCategoryBadges(categoryStr) {
  if (!categoryStr) return '<span class="card-badge">未分类</span>';
  return categoryStr.split(',').map(c => c.trim()).filter(c => c).map(c =>
    `<span class="card-badge">${escapeHtml(c)}</span>`
  ).join(' ');
}

function createAppCard(app) {
  const badges = renderCategoryBadges(app.category);
  const coverSrc = app.cover_image ? (app.cover_image.startsWith('/') ? app.cover_image : '/' + app.cover_image) : null;
  return `
    <div class="app-card glare-hover" onclick="navigate('/app/${app.slug}')">
      ${coverSrc
        ? `<img class="card-img" src="${coverSrc}" alt="${app.name}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="cover-placeholder card-img" style="display:none">🤖</div>`
        : `<div class="cover-placeholder card-img">🤖</div>`
      }
      <div style="padding:4px 12px;display:flex;gap:4px;flex-wrap:wrap">${badges}</div>
      <div class="card-body">
        <div class="card-title">${escapeHtml(app.name)}</div>
        <div class="card-desc">${escapeHtml(app.description || '暂无描述')}</div>
      </div>
    </div>
  `;
}

// ===== App Detail =====
async function renderAppDetail(slug) {
  currentPage = 'detail';
  const el = document.getElementById('app');
  el.innerHTML = '<div class="loading"><div class="spinner"></div>加载中...</div>';

  try {
    const [appData, configData] = await Promise.all([
      api(`/apps/${slug}`),
      api(`/apps/${slug}/config`).catch(() => ({ config: null }))
    ]);
    const a = appData.app;
    const cfg = configData.config;
    document.title = `${a.name} - Zenith AI`;
    const badges = renderCategoryBadges(a.category);
    const coverSrc = a.cover_image ? (a.cover_image.startsWith('/') ? a.cover_image : '/' + a.cover_image) : null;

    el.innerHTML = `
      <div class="container app-detail">
        <button class="btn" onclick="navigate('/')" style="margin-bottom:24px">← 返回首页</button>
        <div class="detail-header">
          <div class="detail-cover-wrap">
            ${coverSrc
              ? `<img class="detail-cover" src="${coverSrc}" alt="${a.name}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="cover-placeholder detail-cover" style="display:none">🤖</div>`
              : `<div class="cover-placeholder detail-cover" style="width:100%;aspect-ratio:1">🤖</div>`
            }
            <div style="margin-top:10px;display:flex;gap:4px;flex-wrap:wrap;color:var(--text-secondary);font-size:13px">${badges}</div>
          </div>
          <div class="detail-info" style="flex:1">
            <div class="title-row">
              <div>
                <h2>${escapeHtml(a.name)}</h2>
                <p class="meta">已使用 ${a.usage_count || 0} 次</p>
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
                <span style="font-size:13px;color:var(--text-secondary);white-space:nowrap">🖥️ 平台</span>
                <select id="taskServerId" style="width:auto;padding:6px 12px;font-size:13px">
                  <option value="">默认</option>
                </select>
              </div>
            </div>
            <p style="color:var(--text-secondary);margin-bottom:16px">${escapeHtml(a.description || '')}</p>
            ${a.long_description ? `<p style="color:var(--text-secondary);white-space:pre-wrap;margin-bottom:16px">${escapeHtml(a.long_description)}</p>` : ''}
            <div class="detail-actions" id="taskForm">
              ${currentUser ? renderDynamicForm(cfg, a) : '<p style="color:var(--text-secondary)">请先<button class="btn btn-sm btn-primary" onclick="openModal(\'login\')" style="margin:0 4px">登录</button>后使用</p>'}
            </div>
          </div>
        </div>
      </div>
    `;

    // Store config for submit
    window._appConfig = cfg;
    window._appId = a.id;
    window._appSlug = a.slug;

    // Resume active task if returning to the same app page
    if (window._activeTask && window._activeTask.appSlug === a.slug) {
      var sid = document.getElementById('taskStatus');
      if (sid) {
        sid.innerHTML = '<div id="taskStatusBox" style="padding:16px;background:rgba(0,214,143,0.1);border:1px solid var(--success);border-radius:8px"><div id="taskStatusText"><div class="loading"><div class="spinner" style="width:18px;height:18px;display:inline-block;vertical-align:middle;margin-right:8px"></div>恢复任务状态...</div></div><div style="margin-top:8px"><button class="btn btn-sm" onclick="cancelActiveTask(' + window._activeTask.id + ')">🚫 取消任务</button></div></div>';
        pollDynamicTask(window._activeTask.id);
      }
    }

    // Load available servers
    loadServerSelector();

    // Load model options for all model_select controls
    if (cfg && cfg.controls) {
      for (const ctrl of cfg.controls) {
        if (ctrl.type === 'model_select') {
          loadModelOptions(ctrl.nodeId, ctrl.modelType || 'checkpoints', String(ctrl.defaultValue || ''));
        }
      }
    }
  } catch (err) {
    el.innerHTML = `<div class="container" style="padding:60px;text-align:center"><h3>${escapeHtml(err.message)}</h3><button class="btn" onclick="navigate('/')">返回首页</button></div>`;
  }
}

function renderDynamicForm(cfg, app) {
  if (!cfg || !cfg.controls || cfg.controls.length === 0) {
    // Fallback: simple prompt form for old apps
    return `
      <h4 style="margin-bottom:8px">🎨 开始生成</h4>
      <p style="color:var(--text-secondary);font-size:13px;margin-bottom:12px">该应用未配置控件，使用默认生成方式</p>
      ${app.prompt_node_id ? `<div class="form-group"><label>提示词</label><textarea id="taskPrompt" rows="3" placeholder="描述你想要生成的图像..."></textarea></div>` : ''}
      ${app.negative_prompt_node_id ? `<div class="form-group"><label>负向提示词</label><input type="text" id="taskNegPrompt"></div>` : ''}
      ${app.image_node_id ? `<div class="form-group"><label>上传图片</label><input type="file" id="taskImages" multiple accept="image/*"></div>` : ''}
      <div style="display:flex;gap:12px;align-items:center">
      <button class="btn btn-primary btn-lg" onclick="submitTask(${app.id}, ${!!app.prompt_node_id}, ${!!app.negative_prompt_node_id}, ${!!app.image_node_id})" id="submitBtn">🚀 开始生成</button>
      <button class="btn btn-lg" id="downloadAllBtn" onclick="downloadAllOutputs()" style="display:none">⬇️ 下载所有输出</button>
      </div>
      <div id="taskStatus" style="margin-top:12px"></div>
      <div class="result-gallery" id="taskResults" style="margin-top:16px"></div>
      <div id="taskTextResults" style="margin-top:12px"></div>
    `;
  }

  let html = '<div class="form-group" style="margin-bottom:8px"><span style="font-size:15px;font-weight:600">🎯 开始生成</span></div>';

  for (const ctrl of cfg.controls) {
    html += '<div class="form-group">';
    html += `<label for="ctrl_${ctrl.nodeId}">${escapeHtml(ctrl.label)}${ctrl.required ? ' <span class="field-required" style="color:var(--danger)">*</span>' : ''}</label>`;

    // ── Text Input ──
    if (ctrl.type === 'text' || ctrl.type === 'text_input') {
      html += `<div style="position:relative">`;
      html += `<textarea id="ctrl_${ctrl.nodeId}" name="${ctrl.nodeId}" rows="4" placeholder="${escapeHtml(ctrl.placeholder || '请输入...')}" style="min-height:100px;padding:12px 16px;padding-bottom:40px" data-type="textarea">${escapeHtml(ctrl.defaultValue || '')}</textarea>`;
      html += `<div style="position:absolute;right:8px;bottom:6px;display:flex;gap:6px">
        <button class="btn btn-sm" type="button" onclick="document.getElementById('reverseImgInput').click();return false" style="font-size:12px;padding:3px 10px">🔮 图像反推</button>
        <label class="optimize-toggle" style="display:flex;align-items:center;gap:4px;cursor:pointer;font-size:12px;color:var(--text-secondary);padding:3px 8px;border-radius:12px;border:1px solid var(--border);background:var(--bg-card);margin:0">
          <input type="checkbox" class="optimize-check" data-target="ctrl_${ctrl.nodeId}" onchange="togglePromptOptimize(this)" style="accent-color:var(--primary);width:14px;height:14px;cursor:pointer">
          ✨ 提示词优化
        </label>
      </div>`;
      html += `<input type="file" id="reverseImgInput" accept="image/*" style="display:none" onchange="onReverseImageSelect(this)">`;
      html += `<span id="reverseStatus" style="font-size:11px;color:var(--text-secondary);margin-top:2px;display:inline-block"></span>`;
      html += `</div>`;
    // ── Textarea ──
    } else if (ctrl.type === 'textarea') {
      html += `<textarea id="ctrl_${ctrl.nodeId}" rows="4" placeholder="${escapeHtml(ctrl.placeholder || '')}" style="min-height:100px">${escapeHtml(ctrl.defaultValue || '')}</textarea>`;
    // ── Image Upload ──
    } else if (ctrl.type === 'image' || ctrl.type === 'image_upload') {
      html += renderUploadZone(ctrl, 'image/*', 'JPG、PNG、WebP 格式');
    // ── Video Upload ──
    } else if (ctrl.type === 'video_upload') {
      html += renderUploadZone(ctrl, 'video/*', 'MP4、WebM、AVI 格式');
    // ── Select ──
    } else if (ctrl.type === 'select') {
      html += `<select id="ctrl_${ctrl.nodeId}">`;
      for (const opt of (ctrl.options || [])) {
        html += `<option value="${escapeHtml(opt.value)}" ${opt.value === ctrl.defaultValue ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`;
      }
      html += '</select>';
    // ── Model Select ──
    } else if (ctrl.type === 'model-select' || ctrl.type === 'model_select') {
      html += `<select id="ctrl_${ctrl.nodeId}" style="max-width:100%"><option value="${escapeHtml(String(ctrl.defaultValue || ''))}">${escapeHtml(String(ctrl.defaultValue || '请选择...'))}</option></select>`;
      html += `<div class="hint">正在加载模型列表...</div>`;
    // ── Number Input ──
    } else if (ctrl.type === 'number_input') {
      const minAttr = ctrl.min !== undefined ? ` min="${ctrl.min}"` : '';
      const maxAttr = ctrl.max !== undefined ? ` max="${ctrl.max}"` : '';
      html += `<input type="number" id="ctrl_${ctrl.nodeId}" name="${ctrl.nodeId}" value="${ctrl.defaultValue ?? ''}"${minAttr}${maxAttr} step="${ctrl.step || 1}" style="width:160px" data-min="${ctrl.min ?? ''}" data-max="${ctrl.max ?? ''}" data-type="number">`;
      if (ctrl.min !== undefined || ctrl.max !== undefined) {
        html += `<span class="field-hint" style="font-size:11px;color:var(--text-secondary);margin-left:8px">`;
        if (ctrl.min !== undefined) html += `最小: ${ctrl.min}`;
        if (ctrl.min !== undefined && ctrl.max !== undefined) html += ` · `;
        if (ctrl.max !== undefined) html += `最大: ${ctrl.max}`;
        html += `</span>`;
      }
    // ── Seed ──
    } else if (ctrl.type === 'seed') {
      const seedVal = ctrl.defaultValue ?? 0;
      html += `<div style="display:flex;align-items:center;gap:8px">`;
      html += `<input type="number" id="ctrl_${ctrl.nodeId}" value="${seedVal}" min="0" max="999999999999" style="width:160px">`;
      html += `<label class="toggle-switch" style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px;white-space:nowrap;margin:0">`;
      html += `<input type="checkbox" id="seed_rand_${ctrl.nodeId}" onchange="toggleSeedRandom('${ctrl.nodeId}',this)" style="display:none">`;
      html += `<span class="switch-track"></span> 随机`;
      html += `</label>`;
      html += `<button class="btn btn-sm" onclick="regenSeed('${ctrl.nodeId}')" style="font-size:12px;padding:2px 8px;width:30px;height:30px;display:flex;align-items:center;justify-content:center" title="重新生成">🎲</button>`;
      html += `</div>`;
    // ── Toggle / Switch ──
    } else if (ctrl.type === 'toggle') {
      const checked = ctrl.defaultValue === 'true';
      html += `<label class="toggle-switch" style="display:flex;align-items:center;gap:8px;cursor:pointer;margin:4px 0">`;
      html += `<input type="checkbox" id="ctrl_${ctrl.nodeId}" ${checked ? 'checked' : ''} onchange="this.nextElementSibling.nextElementSibling.textContent=this.checked?'开':'关'" style="display:none">`;
      html += `<span class="switch-track"></span>`;
      html += `<span style="font-size:13px;color:var(--text-secondary)">${checked ? '开' : '关'}</span>`;
      html += `</label>`;
    }

    // Sub-controls (multi-level nodes)
    if (ctrl.subControls && ctrl.subControls.length > 0) {
      html += `<div style="margin-top:8px;padding:12px;background:var(--bg-input);border-radius:8px;border:1px solid var(--border)">`;
      html += `<div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px">⚙️ 高级选项</div>`;
      for (const sub of ctrl.subControls) {
        const subId = `ctrl_${ctrl.nodeId}_${sub.key}`;
        html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">`;
        html += `<label style="width:80px;min-width:80px;font-size:13px;margin:0">${escapeHtml(sub.label)}</label>`;
        if (sub.type === 'number_input') {
          html += `<input type="number" id="${subId}" value="${sub.defaultValue ?? ''}" min="${sub.min ?? ''}" max="${sub.max ?? ''}" step="${sub.step || 1}" style="width:120px">`;
        } else if (sub.type === 'toggle') {
          const subChecked = sub.defaultValue === 'true';
          html += `<label class="toggle-switch" style="display:flex;align-items:center;gap:6px;cursor:pointer;margin:0">`;
          html += `<input type="checkbox" id="${subId}" ${subChecked ? 'checked' : ''} style="display:none">`;
          html += `<span class="switch-track"></span>`;
          html += `</label>`;
        } else if (sub.type === 'model_select') {
          html += `<select id="${subId}" style="flex:1"><option value="${escapeHtml(String(sub.defaultValue || ''))}">${escapeHtml(String(sub.defaultValue || '请选择...'))}</option></select>`;
        } else {
          html += `<input type="text" id="${subId}" value="${escapeHtml(String(sub.defaultValue || ''))}" style="flex:1">`;
        }
        html += `</div>`;
      }
      html += `</div>`;
    }

    if (ctrl.hint) html += `<div class="hint">${escapeHtml(ctrl.hint)}</div>`;
    html += '</div>';
  }

  html += `
    <div id="formErrors" style="display:none;padding:12px;background:rgba(255,61,113,0.1);border:1px solid var(--danger);border-radius:8px;margin-bottom:16px"></div>
    <div style="display:flex;gap:12px;align-items:center">
    <button class="btn btn-primary btn-lg" onclick="submitDynamicTask()" id="submitBtn" type="button">
      🚀 开始生成
    </button>
    <button class="btn btn-lg" id="downloadAllBtn" onclick="downloadAllOutputs()" style="display:none">⬇️ 下载所有输出</button>
    </div>
    </button>
    <div id="taskStatus" style="margin-top:12px"></div>
    <div id="outputAreas" style="margin-top:16px"></div>
    <div class="result-gallery" id="taskResults" style="margin-top:16px"></div>
    <div id="taskTextResults" style="margin-top:12px"></div>
  `;
  return html;
}

function renderUploadZone(ctrl, accept, formatHint) {
  const icon = accept.startsWith('video') ? '🎬' : '📁';
  return `
    <div class="upload-zone" id="zone_${ctrl.nodeId}"
         onclick="document.getElementById('ctrl_${ctrl.nodeId}').click()"
         ondragover="event.preventDefault();this.classList.add('drag-over')"
         ondragleave="this.classList.remove('drag-over')"
         ondrop="handleDrop(event,'${ctrl.nodeId}');this.classList.remove('drag-over')">
      <div class="upload-placeholder" id="placeholder_${ctrl.nodeId}">
        <span style="font-size:36px">${icon}</span>
        <p style="margin:8px 0 4px;font-size:14px">拖拽文件到此处，或点击选择</p>
        <p style="font-size:11px;color:var(--text-secondary)">支持 ${formatHint}</p>
      </div>
      <img class="upload-preview-img" id="previewImg_${ctrl.nodeId}" style="display:none" alt="">
      <video class="upload-preview-video" id="previewVideo_${ctrl.nodeId}" style="display:none" controls></video>
      <button class="upload-clear-btn" id="clearBtn_${ctrl.nodeId}" style="display:none" onclick="event.stopPropagation();clearUpload('${ctrl.nodeId}')" title="移除文件">✕</button>
    </div>
    <input type="file" id="ctrl_${ctrl.nodeId}" accept="${accept}" onchange="previewCtrlFile(this,'${ctrl.nodeId}')" style="display:none">
  `;
}

async function loadServerSelector() {
  try {
    const data = await api('/apps/data/servers');
    const sel = document.getElementById('taskServerId');
    if (!sel) return;
    sel.innerHTML = '<option value="">默认</option>';
    data.servers.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.name;
      sel.appendChild(opt);
    });
  } catch (_) {}
}

// Load available models from ComfyUI
async function loadModelOptions(nodeId, modelType, defaultVal) {
  const sel = document.getElementById('ctrl_' + nodeId);
  if (!sel) return;
  try {
    const data = await api('/apps/data/models?type=' + modelType);
    const models = data.models?.[modelType] || [];
    sel.innerHTML = '';
    if (models.length === 0) {
      sel.innerHTML = '<option value="">(暂无可用模型)</option>';
      if (defaultVal) { const o = document.createElement('option'); o.value = defaultVal; o.textContent = defaultVal; o.selected = true; sel.prepend(o); }
    } else {
      models.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m;
        opt.textContent = m;
        if (m === defaultVal) opt.selected = true;
        sel.appendChild(opt);
      });
    }
    // Update hint
    const hint = sel.parentElement.querySelector('.hint');
    if (hint) hint.textContent = models.length > 0 ? `共 ${models.length} 个模型` : '未配置模型目录，请在管理面板设置 ComfyUI 安装路径';
  } catch (_) {
    sel.innerHTML = '<option value="">加载失败</option>';
  }
}

function toggleSeedRandom(nodeId, cb) {
  const input = document.getElementById('ctrl_' + nodeId);
  if (!input) return;
  input.disabled = cb.checked;
  if (cb.checked) input.value = -1;
}

function regenSeed(nodeId) {
  const input = document.getElementById('ctrl_' + nodeId);
  const cb = document.getElementById('seed_rand_' + nodeId);
  if (cb) cb.checked = false;
  if (input) { input.disabled = false; input.value = Math.floor(Math.random() * 999999999999); }
}

function previewCtrlFile(input, nodeId) {
  if (!input.files || !input.files[0]) return;
  const file = input.files[0];
  const isVideo = file.type.startsWith('video/');
  if (isVideo) {
    previewCtrlVideo(input, nodeId);
  } else {
    previewCtrlImage(input, nodeId);
  }
}

function previewCtrlImage(input, nodeId) {
  if (input.files && input.files[0]) {
    const reader = new FileReader();
    reader.onload = e => {
      const zone = document.getElementById('zone_' + nodeId);
      const placeholder = document.getElementById('placeholder_' + nodeId);
      const img = document.getElementById('previewImg_' + nodeId);
      const clearBtn = document.getElementById('clearBtn_' + nodeId);
      if (placeholder) placeholder.style.display = 'none';
      if (img) { img.src = e.target.result; img.style.display = 'block'; }
      if (clearBtn) clearBtn.style.display = 'flex';
      if (zone) zone.style.cursor = 'default';
    };
    reader.readAsDataURL(input.files[0]);
  }
}

function handleDrop(e, nodeId) {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (!file) return;
  const dt = new DataTransfer();
  dt.items.add(file);
  document.getElementById('ctrl_' + nodeId).files = dt.files;
  previewCtrlFile({ files: dt.files }, nodeId);
  document.getElementById('zone_' + nodeId).classList.remove('drag-over');
}

function clearUpload(nodeId) {
  const fi = document.getElementById('ctrl_' + nodeId);
  if (fi) fi.value = '';
  const ph = document.getElementById('placeholder_' + nodeId);
  const img = document.getElementById('previewImg_' + nodeId);
  const vid = document.getElementById('previewVideo_' + nodeId);
  const cb = document.getElementById('clearBtn_' + nodeId);
  const zone = document.getElementById('zone_' + nodeId);
  if (ph) ph.style.display = '';
  if (img) { img.src = ''; img.style.display = 'none'; }
  if (vid) { vid.src = ''; vid.style.display = 'none'; }
  if (cb) cb.style.display = 'none';
  if (zone) zone.style.cursor = 'pointer';
}

function previewCtrlVideo(input, nodeId) {
  if (input.files && input.files[0]) {
    const reader = new FileReader();
    reader.onload = e => {
      const zone = document.getElementById('zone_' + nodeId);
      const placeholder = document.getElementById('placeholder_' + nodeId);
      const video = document.getElementById('previewVideo_' + nodeId);
      const img = document.getElementById('previewImg_' + nodeId);
      const clearBtn = document.getElementById('clearBtn_' + nodeId);
      if (placeholder) placeholder.style.display = 'none';
      if (img) img.style.display = 'none';
      if (video) { video.src = e.target.result; video.style.display = 'block'; }
      if (clearBtn) clearBtn.style.display = 'flex';
      if (zone) zone.style.cursor = 'default';
    };
    reader.readAsDataURL(input.files[0]);
  }
}

// ===== Form Validation =====
function validateForm(cfg) {
  const errors = [];
  const errEl = document.getElementById('formErrors');
  // Clear previous error highlights
  document.querySelectorAll('.field-error').forEach(el => el.style.borderColor = '');
  document.querySelectorAll('.field-error-hint').forEach(el => el.remove());

  for (const ctrl of (cfg.controls || [])) {
    // Check required text inputs
    if ((ctrl.type === 'text_input' || ctrl.type === 'text' || ctrl.type === 'textarea') && ctrl.required) {
      const el = document.getElementById('ctrl_' + ctrl.nodeId);
      if (el && !el.value.trim()) {
        errors.push(`${escapeHtml(ctrl.label)} 为必填项`);
        el.style.borderColor = 'var(--danger)';
      }
    }
    // Check required uploads
    if ((ctrl.type === 'image_upload' || ctrl.type === 'image' || ctrl.type === 'video_upload') && ctrl.required) {
      const el = document.getElementById('ctrl_' + ctrl.nodeId);
      if (el && (!el.files || el.files.length === 0)) {
        errors.push(`${escapeHtml(ctrl.label)} 请上传文件`);
      }
    }
    // Check number range
    if (ctrl.type === 'number_input') {
      const el = document.getElementById('ctrl_' + ctrl.nodeId);
      if (el && el.value !== '') {
        const v = Number(el.value);
        if (isNaN(v)) {
          errors.push(`${escapeHtml(ctrl.label)} 请输入有效数字`);
          el.style.borderColor = 'var(--danger)';
        }
        if (ctrl.min !== undefined && v < ctrl.min) {
          errors.push(`${escapeHtml(ctrl.label)} 不能小于 ${ctrl.min}`);
          el.style.borderColor = 'var(--danger)';
        }
        if (ctrl.max !== undefined && v > ctrl.max) {
          errors.push(`${escapeHtml(ctrl.label)} 不能大于 ${ctrl.max}`);
          el.style.borderColor = 'var(--danger)';
        }
      }
    }
    // Check model select
    if (ctrl.type === 'model_select' && ctrl.required) {
      const el = document.getElementById('ctrl_' + ctrl.nodeId);
      if (el && !el.value.trim()) {
        errors.push(`${escapeHtml(ctrl.label)} 请选择模型`);
      }
    }
  }

  if (errors.length > 0) {
    if (errEl) {
      errEl.style.display = 'block';
      errEl.innerHTML = errors.map(e => `<div>⚠️ ${e}</div>`).join('');
    }
    return false;
  }
  if (errEl) errEl.style.display = 'none';
  return true;
}

// Render task results with output-node aware display
function renderTaskResults(task, cfg) {
  const resultEl = document.getElementById('taskResults');
  const textEl = document.getElementById('taskTextResults');
  let html = '';

  const images = task.result_images || [];
  const comparerData = task.comparer_outputs || [];

  // Render comparer sliders
  let sliderCount = 0;
  if (comparerData.length > 0) {
    for (const comp of comparerData) {
      if (comp.images && comp.images.length >= 2) {
        html += renderCompareSlider(comp.images[0], comp.images[1]);
        sliderCount++;
      }
    }
  }

  // Show remaining images (exclude only those used in sliders)
  if (sliderCount > 0) {
    const sliderImgs = comparerData.filter(c => c.images?.length >= 2).flatMap(c => c.images || []);
    const remaining = images.filter(img => !sliderImgs.includes(img));
    if (remaining.length > 0) {
      html += '<div style="margin-bottom:8px;font-size:13px;color:var(--text-secondary)">🖼️ 其他输出 (' + remaining.length + ')</div>';
      html += remaining.map(img => '<img src="' + img + '" alt="输出" onclick="previewImage(\'' + img + '\')" loading="lazy">').join('');
    }
  } else {
    // No sliders rendered — show all images normally
    if (images.length > 0) {
      html += '<div style="margin-bottom:8px;font-size:13px;color:var(--text-secondary)">🖼️ 输出图片 (' + images.length + ')</div>';
      html += images.map(img => '<img src="' + img + '" alt="输出" onclick="previewImage(\'' + img + '\')" loading="lazy">').join('');
    }
  }

  if (task.result_videos && task.result_videos.length > 0) {
    html += '<div style="margin-bottom:8px;font-size:13px;color:var(--text-secondary)">🎬 输出视频 (' + task.result_videos.length + ')</div>';
    html += task.result_videos.map(v => '<video src="' + v + '" controls style="max-width:100%;max-height:400px;border-radius:8px"></video>').join('');
  }
  if (html) resultEl.innerHTML = html;

  if (task.result_text && task.result_text.length > 0) {
    textEl.innerHTML = '<div style="margin-bottom:8px;font-size:13px;color:var(--text-secondary)">📝 文本输出</div>'
      + task.result_text.map(t => '<div style="padding:12px;background:var(--bg-input);border:1px solid var(--border);border-radius:8px;margin-bottom:8px;white-space:pre-wrap">' + escapeHtml(t) + '</div>').join('');
  }
}

function renderCompareSlider(imgA, imgB) {
  return '<div class="img-compare" id="imgCompare" onmousemove="moveCompareDivider(event)" onmouseleave="resetCompareDivider()">'
    + '<img src="' + imgA + '" alt="图片A" class="img-a">'
    + '<div class="img-b"><img src="' + imgB + '" alt="图片B"></div>'
    + '<div class="divider" id="compareDivider"></div>'
    + '<div class="label-a">图片A</div>'
    + '<div class="label-b">图片B</div>'
    + '</div>';
}

function moveCompareDivider(e) {
  var el = document.getElementById('imgCompare');
  var div = document.getElementById('compareDivider');
  var imgB = el.querySelector('.img-b');
  if (!el || !div || !imgB) return;
  var rect = el.getBoundingClientRect();
  var x = e.clientX - rect.left;
  var pct = Math.max(0, Math.min(100, (x / rect.width) * 100));
  div.style.left = pct + '%';
  imgB.style.clipPath = 'inset(0 ' + (100 - pct) + '% 0 0)';
}

function resetCompareDivider() {
  var div = document.getElementById('compareDivider');
  var el = document.getElementById('imgCompare');
  if (!div || !el) return;
  div.style.left = '50%';
  var imgB = el.querySelector('.img-b');
  if (imgB) imgB.style.clipPath = 'inset(0 50% 0 0)';
}

function downloadAllOutputs() {
  var imgs = document.querySelectorAll('#taskResults img:not(.img-a):not(.img-b img)');
  if (imgs.length === 0) return toast('没有可下载的输出', 'warning');
  var count = 0;
  imgs.forEach(function(img, i) {
    var url = img.src;
    if (!url || url.startsWith('blob:')) return;
    setTimeout(function() {
      var a = document.createElement('a');
      a.href = url;
      a.download = 'output_' + (i + 1) + '_' + url.split('/').pop().split('?')[0];
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      count++;
    }, i * 300);
  });
  setTimeout(function() { toast('已下载 ' + imgs.length + ' 张图片', 'success'); }, imgs.length * 350);
}

function onReverseImageSelect(input) {
  const file = input.files[0];
  if (!file) return;
  const status = document.getElementById('reverseStatus');
  if (status) { status.textContent = '已选择: ' + file.name; status.style.color = 'var(--success)'; }
  window._reverseImageFile = file;
}

// Toggle prompt optimization
async function togglePromptOptimize(cb) {
  const targetId = cb.dataset.target;
  const inputEl = document.getElementById(targetId);
  if (!inputEl) return;

  if (cb.checked) {
    // Save original text
    if (!inputEl.dataset.originalText) {
      inputEl.dataset.originalText = inputEl.value;
    }
    const originalText = inputEl.dataset.originalText;
    if (!originalText.trim()) {
      toast('请先输入提示词', 'warning');
      cb.checked = false;
      return;
    }

    // Show loading state
    inputEl.disabled = true;
    inputEl.placeholder = '正在优化提示词...';
    const label = cb.parentElement;
    const origLabelText = label.childNodes[label.childNodes.length - 1]?.textContent || '';
    label.childNodes[label.childNodes.length - 1].textContent = '⏳ 优化中...';

    try {
      const res = await fetch(`${API}/prompt/optimize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ prompt: originalText })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      inputEl.value = data.optimized;
      toast('提示词已优化', 'success');
    } catch (err) {
      toast('优化失败: ' + err.message, 'error');
      cb.checked = false;
      inputEl.value = inputEl.dataset.originalText || '';
    } finally {
      inputEl.disabled = false;
      inputEl.placeholder = '';
      label.childNodes[label.childNodes.length - 1].textContent = origLabelText || '✨ 优化';
    }
  } else {
    // Restore original text
    if (inputEl.dataset.originalText) {
      inputEl.value = inputEl.dataset.originalText;
    }
    const label = cb.parentElement;
    if (label) label.childNodes[label.childNodes.length - 1].textContent = '✨ 优化';
  }
}

async function submitDynamicTask() {
  if (!currentUser) return toast('请先登录', 'warning');

  const cfg = window._appConfig;
  const appId = window._appId;

  // Validate form
  if (!validateForm(cfg)) return;

  const btn = document.getElementById('submitBtn');
  const statusEl = document.getElementById('taskStatus');
  btn.disabled = true;
  btn.textContent = '⏳ 提交中...';
  statusEl.innerHTML = '<div class="loading"><div class="spinner"></div>正在提交任务...</div>';

  const formData = new FormData();
  formData.append('app_id', appId);
  const serverSel = document.getElementById('taskServerId');
  if (serverSel && serverSel.value) formData.append('server_id', serverSel.value);

  // Collect all control values
  let imgIdx = 0;
  for (const ctrl of (cfg.controls || [])) {
    // Sub-controls (multi-level nodes)
    if (ctrl.subControls) {
      for (const sub of ctrl.subControls) {
        const subId = `ctrl_${ctrl.nodeId}_${sub.key}`;
        const el = document.getElementById(subId);
        if (el) {
          if (sub.type === 'toggle') {
            formData.append(`${ctrl.nodeId}:${sub.key}`, el.checked ? 'true' : 'false');
          } else {
            formData.append(`${ctrl.nodeId}:${sub.key}`, el.value);
          }
        }
      }
      continue;
    }

    if (ctrl.type === 'image' || ctrl.type === 'image_upload' || ctrl.type === 'video_upload') {
      const fileInput = document.getElementById('ctrl_' + ctrl.nodeId);
      if (fileInput && fileInput.files && fileInput.files[0]) {
        formData.append('files', fileInput.files[0]);
      }
      formData.append('file_node_' + imgIdx, ctrl.nodeId);
      imgIdx++;
    } else if (ctrl.type === 'select' || ctrl.type === 'model_select') {
      const sel = document.getElementById('ctrl_' + ctrl.nodeId);
      if (sel) formData.append(ctrl.nodeId, sel.value);
    } else if (ctrl.type === 'toggle') {
      const cb = document.getElementById('ctrl_' + ctrl.nodeId);
      if (cb) formData.append(ctrl.nodeId, cb.checked ? 'true' : 'false');
    } else if (ctrl.type === 'seed') {
      const cb = document.getElementById('seed_rand_' + ctrl.nodeId);
      const input = document.getElementById('ctrl_' + ctrl.nodeId);
      if (cb && cb.checked) {
        formData.append(ctrl.nodeId, String(Math.floor(Math.random() * 999999999999)));
      } else if (input) {
        formData.append(ctrl.nodeId, input.value);
      }
    } else {
      const input = document.getElementById('ctrl_' + ctrl.nodeId);
      if (input) formData.append(ctrl.nodeId, input.value);
    }
  }

  try {
    const token = localStorage.getItem('token');
    const res = await fetch(`${API}/tasks`, {
      method: 'POST', headers: { 'Authorization': `Bearer ${token}` },
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    // Store active task for persistence across page navigation
    window._activeTask = { id: data.task_id, appSlug: window._appSlug, queuePos: data.queue_position || 0 };

    var qPos = data.queue_position || 0;
    var posText = qPos > 0 ? '<p>📊 队列位置: 第 <strong>' + qPos + '</strong> 位 (共 ' + qPos + ' 个任务)</p>' : '';
    statusEl.innerHTML = `
      <div id="taskStatusBox" style="padding:16px;background:rgba(0,214,143,0.1);border:1px solid var(--success);border-radius:8px">
        <p>✅ 任务已提交 (ID: ${data.comfyui_prompt_id})</p>
        ${posText}
        <div id="taskStatusText"><div class="loading"><div class="spinner" style="width:18px;height:18px;display:inline-block;vertical-align:middle;margin-right:8px"></div>排队等待中...</div></div>
        <div style="margin-top:8px">
          <button class="btn btn-sm" onclick="cancelActiveTask(${data.task_id})">🚫 取消任务</button>
        </div>
      </div>
    `;
    pollDynamicTask(data.task_id);
  } catch (err) {
    statusEl.innerHTML = `<p style="color:var(--danger)">❌ ${escapeHtml(err.message)}</p>`;
    btn.disabled = false;
    btn.textContent = '🚀 开始生成';
  }
}

async function cancelActiveTask(taskId) {
  if (!confirm('确认取消这个任务？')) return;
  try {
    var token = localStorage.getItem('token');
    var res = await fetch(API + '/tasks/' + taskId, { method: 'DELETE', headers: { 'Authorization': 'Bearer ' + token } });
    var data = await res.json();
    if (!res.ok) throw new Error(data.error || '取消失败');
    if (data.success) {
      document.getElementById('taskStatus').innerHTML = '<p style="color:var(--warning)">🚫 任务已取消</p>';
      window._activeTask = null;
      toast('任务已取消', 'success');
    } else {
      toast(data.message || '任务可能仍在执行中', 'warning');
    }
    document.getElementById('submitBtn').disabled = false;
    document.getElementById('submitBtn').textContent = '🚀 开始生成';
  } catch(e) {
    toast(e.message || '取消失败', 'error');
  }
}

async function pollDynamicTask(taskId) {
  const statusEl = document.getElementById('taskStatus');
  const resultEl = document.getElementById('taskResults');
  const textEl = document.getElementById('taskTextResults');
  var statusTextEl = document.getElementById('taskStatusText');
  const cfg = window._appConfig;
  const maxPolls = 180;
  let polls = 0;
  let runningPolls = 0;
  var lastStatus = '';

  while (polls < 300) { // longer total wait for queue
    await new Promise(r => setTimeout(r, 2000));
    polls++;
    try {
      const data = await api(`/tasks/${taskId}`);
      const task = data.task;
      if (task.status === 'completed') {
        statusEl.innerHTML = '<p style="color:var(--success)">✅ 生成完成！</p>';
        renderTaskResults(task, cfg);
        document.getElementById('submitBtn').disabled = false;
        document.getElementById('submitBtn').textContent = '🚀 再次生成';
        var dlBtn = document.getElementById('downloadAllBtn');
        if (dlBtn) dlBtn.style.display = '';
        return;
      }
      if (task.status === 'failed') {
        statusEl.innerHTML = '<p style="color:var(--danger)">❌ 生成失败: ' + escapeHtml(task.error_message || '未知错误') + '</p>';
        document.getElementById('submitBtn').disabled = false;
        document.getElementById('submitBtn').textContent = '🚀 重试';
        return;
      }
      // Check ComfyUI progress every 2 polls (4s)
      if (task.comfyui_prompt_id && polls % 2 === 0) {
        try {
          var progData = await api('/tasks/' + taskId + '/progress');
          var stEl = document.getElementById('taskStatusText');
          if (stEl) {
            if (progData.status === 'queued') {
              var aheadText = progData.tasks_ahead > 0 ? '，前方 ' + progData.tasks_ahead + ' 个任务' : '，你是下一个';
              stEl.innerHTML = '<div style="display:flex;align-items:center;gap:8px"><div class="spinner" style="width:18px;height:18px;flex-shrink:0"></div>⏳ 排队等待: 第 <strong>' + progData.position + '</strong> / ' + progData.total + ' 位' + aheadText + '</div>';
            } else if (progData.status === 'running') {
              runningPolls = Math.max(runningPolls, 1);
              var progText = progData.progress > 0 ? ' (进度 ' + Math.round(progData.progress) + '%)' : '';
              stEl.innerHTML = '<div style="display:flex;align-items:center;gap:8px"><div class="spinner" style="width:18px;height:18px;flex-shrink:0"></div>🎨 生成中' + progText + '</div>';
            }
          }
        } catch(_) {}
      }
      if (task.status === 'running') runningPolls++;
      if (runningPolls >= maxPolls) {
        statusEl.innerHTML = '<p style="color:var(--warning)">⏰ 任务超时，请查看我的任务页面</p>';
        document.getElementById('submitBtn').disabled = false;
        document.getElementById('submitBtn').textContent = '🚀 开始生成';
        return;
      }
      var isRunning = (runningPolls > 0);
      var statusLabel = isRunning ? '🎨 生成中...' : '⏳ 排队等待';
      var elapsed = isRunning ? ' (已生成 ' + (runningPolls * 2) + 's)' : ' (已等待 ' + (polls * 2) + 's)';
      statusTextEl = document.getElementById('taskStatusText');
      if (statusTextEl) {
        statusTextEl.innerHTML = '<div class="loading"><div class="spinner" style="width:18px;height:18px;display:inline-block;vertical-align:middle;margin-right:8px"></div>' + statusLabel + elapsed + '</div>';
      }
    } catch (err) {
      statusEl.innerHTML = '<p style="color:var(--danger)">轮询失败: ' + escapeHtml(err.message) + '</p>';
      document.getElementById('submitBtn').disabled = false;
      document.getElementById('submitBtn').textContent = '🚀 开始生成';
      return;
    }
  }
  statusEl.innerHTML = '<p style="color:var(--warning)">⏰ 任务超时，请查看我的任务页面</p>';
  document.getElementById('submitBtn').disabled = false;
  document.getElementById('submitBtn').textContent = '🚀 开始生成';
}

async function submitTask(appId, hasPrompt, hasNegative, hasImage) {
  if (!currentUser) return toast('请先登录', 'warning');

  const btn = document.getElementById('submitBtn');
  const statusEl = document.getElementById('taskStatus');
  btn.disabled = true;
  btn.textContent = '⏳ 提交中...';
  statusEl.innerHTML = '<div class="loading"><div class="spinner"></div>正在提交任务...</div>';

  const formData = new FormData();
  formData.append('app_id', appId);
  if (hasPrompt) {
    const p = document.getElementById('taskPrompt')?.value.trim();
    if (p) formData.append('prompt', p);
  }
  if (hasNegative) {
    const n = document.getElementById('taskNegPrompt')?.value.trim();
    if (n) formData.append('negative_prompt', n);
  }
  if (hasImage) {
    const files = document.getElementById('taskImages')?.files;
    if (files) Array.from(files).forEach(f => formData.append('images', f));
  }

  try {
    const token = localStorage.getItem('token');
    const res = await fetch(`${API}/tasks`, {
      method: 'POST', headers: { 'Authorization': `Bearer ${token}` },
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    var qPos = data.queue_position || 0;
    var posText = qPos > 0 ? '<p style="color:var(--text-secondary);font-size:13px">队列位置: 第 ' + qPos + ' 位</p>' : '';
    statusEl.innerHTML = `
      <div style="padding:16px;background:rgba(0,214,143,0.1);border:1px solid var(--success);border-radius:8px">
        <p>✅ 任务已提交 (ID: ${data.comfyui_prompt_id})</p>
        ${posText}
        <p style="color:var(--text-secondary);font-size:13px">正在生成中，请稍候...</p>
      </div>
    `;
    pollTask(data.task_id);
  } catch (err) {
    statusEl.innerHTML = `<p style="color:var(--danger)">❌ ${escapeHtml(err.message)}</p>`;
    btn.disabled = false;
    btn.textContent = '🚀 开始生成';
  }
}

async function pollTask(taskId) {
  const statusEl = document.getElementById('taskStatus');
  const resultEl = document.getElementById('taskResults');
  const maxPolls = 180;
  let polls = 0;
  let runningPolls = 0;

  while (polls < 300) {
    await new Promise(r => setTimeout(r, 2000));
    polls++;
    try {
      const data = await api(`/tasks/${taskId}`);
      const task = data.task;
      if (task.status === 'completed') {
        statusEl.innerHTML = '<p style="color:var(--success)">✅ 生成完成！</p>';
        if (task.result_images.length > 0) {
          const compData = task.comparer_outputs || [];
          let sliderCount = 0, h = '';
          for (const comp of compData) {
            if (comp.images && comp.images.length >= 2) { h += renderCompareSlider(comp.images[0], comp.images[1]); sliderCount++; }
          }
          if (sliderCount > 0) {
            const sliderImgs = compData.filter(c => c.images?.length >= 2).flatMap(c => c.images || []);
            const remaining = task.result_images.filter(img => !sliderImgs.includes(img));
            if (remaining.length > 0) h += remaining.map(img => '<img src="' + img + '" alt="结果" onclick="previewImage(\'' + img + '\')" loading="lazy">').join('');
          } else {
            h += task.result_images.map(img => '<img src="' + img + '" alt="结果" onclick="previewImage(\'' + img + '\')" loading="lazy">').join('');
          }
          h += '<div style="margin-top:12px;text-align:right"><button class="btn btn-sm btn-primary" onclick="downloadAllOutputs()">⬇️ 下载所有输出</button></div>';
          resultEl.innerHTML = h;
        }
        document.getElementById('submitBtn').disabled = false;
        document.getElementById('submitBtn').textContent = '🚀 再次生成';
        var dlBtn = document.getElementById('downloadAllBtn');
        if (dlBtn) dlBtn.style.display = '';
        return;
      }
      if (task.status === 'failed') {
        statusEl.innerHTML = '<p style="color:var(--danger)">❌ 生成失败: ' + escapeHtml(task.error_message || '未知错误') + '</p>';
        document.getElementById('submitBtn').disabled = false;
        document.getElementById('submitBtn').textContent = '🚀 重试';
        return;
      }
      if (task.status === 'running') runningPolls++;
      if (runningPolls >= maxPolls) {
        statusEl.innerHTML = '<p style="color:var(--warning)">⏰ 任务超时，请查看我的任务页面</p>';
        document.getElementById('submitBtn').disabled = false;
        document.getElementById('submitBtn').textContent = '🚀 开始生成';
        return;
      }
      var statusText = { pending: '⏳ 等待中', queued: '🔄 队列中', running: '🎨 生成中...' };
      var elapsedText = task.status === 'running' ? ' (生成中 ' + (runningPolls * 2) + 's)' : ' (排队中 ' + (polls * 2) + 's)';
      statusEl.innerHTML = '<div class="loading"><div class="spinner"></div>' + (statusText[task.status] || task.status) + elapsedText + '</div>';
    } catch (err) {
      statusEl.innerHTML = '<p style="color:var(--danger)">轮询失败: ' + escapeHtml(err.message) + '</p>';
      document.getElementById('submitBtn').disabled = false;
      document.getElementById('submitBtn').textContent = '🚀 开始生成';
      return;
    }
  }
  statusEl.innerHTML = '<p style="color:var(--warning)">⏰ 任务超时，请查看我的任务页面</p>';
  document.getElementById('submitBtn').disabled = false;
  document.getElementById('submitBtn').textContent = '🚀 开始生成';
}

// ===== Dashboard =====
async function renderDashboard() {
  if (!currentUser) { navigate('/'); return toast('请先登录', 'warning'); }
  currentPage = 'dashboard';
  document.title = '我的任务 - Zenith AI';
  document.getElementById('app').innerHTML = `
    <div class="container" style="padding:40px 0">
      <h2>📋 我的任务</h2>
      <div class="table-container" style="margin-top:24px">
        <table>
          <thead><tr><th>ID</th><th>应用</th><th>提示词</th><th>状态</th><th>结果</th><th>时间</th><th>操作</th></tr></thead>
          <tbody id="taskTableBody"><tr><td colspan="7"><div class="loading"><div class="spinner"></div>加载中...</div></td></tr></tbody>
        </table>
      </div>
    </div>
  `;
  await loadUserTasks();
}

async function loadUserTasks() {
  const tbody = document.getElementById('taskTableBody');
  try {
    const data = await api('/tasks?limit=50');
    if (data.tasks.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state"><div class="empty-icon">📭</div><h4>暂无任务</h4><p>去首页选择一个应用试试吧</p></div></td></tr>';
      return;
    }
    tbody.innerHTML = data.tasks.map(t => `
      <tr>
        <td>#${t.id}</td>
        <td>${escapeHtml(t.app_name || t.app_id ? t.app_name || '已删除' : '🏠 首页生图')}</td>
        <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(t.prompt || '-')}</td>
        <td><span class="status-badge status-${t.status}">${statusIcon(t.status)} ${statusLabel(t.status)}</span></td>
        <td>${t.result_images.length > 0 ? t.result_images.map(img => `<img src="${img}" style="width:48px;height:48px;object-fit:cover;border-radius:4px;cursor:pointer;margin:2px" onclick="previewImage('${img}')">`).join('') : '-'}</td>
        <td style="font-size:12px;color:var(--text-secondary)">${formatDate(t.created_at)}</td>
        <td style="white-space:nowrap">
          <button class="task-action-btn" onclick="copyTaskPrompt('${escapeAttr(t.prompt || '')}')" title="复制提示词">📋</button>
          <button class="task-action-btn" onclick="regenerateTask('${t.app_id || ''}','${escapeAttr(t.app_slug || '')}','${escapeAttr(t.prompt || '')}','${escapeAttr(JSON.stringify(t.input_images || []))}')" title="重新生成">🔄</button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state">❌ ${escapeHtml(err.message)}</div></td></tr>`;
  }
}

function statusIcon(status) {
  const icons = { pending: '⏳', queued: '🔄', running: '🎨', completed: '✅', failed: '❌', cancelled: '🚫' };
  return icons[status] || '❓';
}

function statusLabel(status) {
  const labels = { pending: '等待中', queued: '队列中', running: '生成中', completed: '已完成', failed: '失败', cancelled: '已取消' };
  return labels[status] || status;
}

function escapeAttr(str) {
  return (str || '').replace(/'/g, "\\'").replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function copyTaskPrompt(prompt) {
  if (!prompt) return toast('无提示词可复制', 'warning');
  navigator.clipboard.writeText(prompt).then(() => toast('提示词已复制', 'success')).catch(() => toast('复制失败', 'error'));
}

function regenerateTask(appId, appSlug, prompt, imagesJson) {
  let inputImages = [];
  try { inputImages = JSON.parse(imagesJson || '[]'); } catch(_) {}
  if (appId && appSlug) {
    navigate('/app/' + appSlug);
  } else {
    genState.prompt = prompt;
    genState.images = [];
    genState.model = 'gemini';
    genState.status = 'idle';
    genState.results = [];
    genState.resultText = '';
    genState.inputImages = Array.isArray(inputImages) ? inputImages : [];
    if (genState.inputImages.length > 0) {
      toast('已还原提示词和 ' + genState.inputImages.length + ' 张参考图', 'success');
    }
    navigate('/');
  }
}

// ===== Admin Panel =====
async function renderAdmin() {
  if (!currentUser || currentUser.role !== 'admin') { navigate('/'); return toast('需要管理员权限', 'error'); }
  currentPage = 'admin';
  document.title = '管理面板 - Zenith AI';
  document.getElementById('app').innerHTML = `
    <div class="container" style="padding:40px 0">
      <h2>⚙️ 管理面板</h2>
      <div class="tabs" style="margin-top:20px">
        <button class="tab active" onclick="switchAdminTab('apps')">📱 应用管理</button>
        <button class="tab" onclick="switchAdminTab('users')">👥 用户管理</button>
        <button class="tab" onclick="switchAdminTab('servers')">🖥️ 服务器管理</button>
        <button class="tab" onclick="switchAdminTab('settings')">🔧 系统设置</button>
      </div>
      <div id="adminContent"></div>
    </div>
  `;
  switchAdminTab('apps');
}

function switchAdminTab(tab) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  const targetBtn = document.querySelector(`.tab[onclick*="${tab}"]`);
  if (targetBtn) targetBtn.classList.add('active');

  if (tab === 'apps') renderAdminApps();
  else if (tab === 'users') renderAdminUsers();
  else if (tab === 'servers') renderAdminServers();
  else if (tab === 'settings') renderAdminSettings();
}

// ===== Category toggle switches =====
function renderCategoryCheckboxes(selectedStr) {
  const selected = selectedStr ? selectedStr.split(',').map(s => s.trim()) : [];
  return APP_CATEGORIES.map(c => `
    <label class="toggle-switch" style="display:inline-flex;align-items:center;gap:8px;margin-right:20px;cursor:pointer;font-size:14px">
      <span class="toggle-track" style="position:relative;width:40px;height:22px;background:${selected.includes(c)?'var(--primary)':'var(--border)'};border-radius:11px;transition:0.2s;flex-shrink:0">
        <span class="toggle-thumb" style="position:absolute;top:2px;left:${selected.includes(c)?'20px':'2px'};width:18px;height:18px;background:white;border-radius:50%;transition:0.2s;box-shadow:0 1px 3px rgba(0,0,0,0.3)"></span>
      </span>
      <input type="checkbox" class="cat-checkbox" value="${c}" ${selected.includes(c) ? 'checked' : ''} style="display:none">
      ${c}
    </label>
  `).join('');
}

// Delegate click for toggle switches
document.addEventListener('change', (e) => {
  if (e.target.classList.contains('cat-checkbox')) {
    const track = e.target.parentElement.querySelector('.toggle-track');
    const thumb = e.target.parentElement.querySelector('.toggle-thumb');
    if (e.target.checked) {
      track.style.background = 'var(--primary)';
      thumb.style.left = '20px';
    } else {
      track.style.background = 'var(--border)';
      thumb.style.left = '2px';
    }
  }
});

function getSelectedCategories() {
  const boxes = document.querySelectorAll('.cat-checkbox:checked');
  const vals = Array.from(boxes).map(b => b.value);
  return vals.length > 0 ? vals.join(',') : 'ComfyUI 应用';
}

// --- Admin: Apps ---
async function renderAdminApps() {
  const content = document.getElementById('adminContent');
  content.innerHTML = `
    <div style="margin:20px 0;display:flex;justify-content:space-between;align-items:center">
      <h4>所有应用</h4>
      <button class="btn btn-primary" onclick="showAddAppForm()">+ 添加应用</button>
    </div>
    <div class="table-container">
      <table>
        <thead><tr><th>ID</th><th>名称</th><th>分类</th><th>状态</th><th>使用次数</th><th>操作</th></tr></thead>
        <tbody id="adminAppsTable"></tbody>
      </table>
    </div>
    <div id="appEditForm" style="margin-top:24px"></div>
  `;
  await loadAdminApps();
}

async function loadAdminApps() {
  const tbody = document.getElementById('adminAppsTable');
  try {
    const data = await api('/admin/apps');
    if (data.apps.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state">暂无应用</div></td></tr>';
      return;
    }
    tbody.innerHTML = data.apps.map(a => `
      <tr>
        <td>#${a.id}</td>
        <td>${escapeHtml(a.name)}</td>
        <td>${renderCategoryBadges(a.category)}</td>
        <td>${a.is_published ? '<span style="color:var(--success)">已发布</span>' : '<span style="color:var(--text-secondary)">未发布</span>'}</td>
        <td>${a.usage_count || 0}</td>
        <td>
          <button class="btn btn-sm" onclick="showEditAppForm(${a.id})">编辑</button>
          <button class="btn btn-sm" onclick="toggleAppPublish(${a.id}, ${a.is_published})">${a.is_published ? '下架' : '发布'}</button>
          <button class="btn btn-sm btn-danger" onclick="deleteApp(${a.id})">删除</button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6">${escapeHtml(err.message)}</td></tr>`;
  }
}

function showAddAppForm() {
  const container = document.getElementById('appEditForm');
  container.innerHTML = `
    <h4 style="margin-bottom:16px">添加新应用</h4>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 24px">
      <div class="form-group"><label>应用名称 *</label><input type="text" id="editAppName"></div>
      <div class="form-group"><label>简短描述</label><input type="text" id="editAppDesc"></div>
    </div>
    <div class="form-group"><label>详细描述</label><textarea id="editAppLongDesc" rows="3"></textarea></div>
    <div class="form-group">
      <label>应用分类 (可多选) *</label>
      <div style="padding:8px 0">${renderCategoryCheckboxes('ComfyUI 应用')}</div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 24px">
      <div class="form-group"><label>封面图片</label><input type="file" id="editCoverFile" accept="image/*"></div>
      <div class="form-group"><label>排序权重</label><input type="number" id="editSortOrder" value="0"></div>
    </div>

    <div class="form-group" style="background:var(--bg-input);padding:16px;border-radius:var(--radius);border:1px dashed var(--primary);margin-top:8px">
      <label style="font-size:15px;color:var(--primary)">📂 工作流文件 * (上传 JSON 后自动解析节点)</label>
      <input type="file" id="editWorkflowFile" accept=".json" onchange="onWorkflowFileSelected(this)" style="margin-top:8px">
      <div class="hint">上传 ComfyUI API 格式的工作流 JSON 文件</div>
    </div>

    <div id="workflowNodeConfig" style="margin-top:16px"></div>

    <div style="display:flex;gap:12px;margin-top:16px">
      <button class="btn btn-primary btn-lg" onclick="createApp()">🚀 创建应用</button>
      <button class="btn" onclick="document.getElementById('appEditForm').innerHTML=''">取消</button>
    </div>
  `;
  window._wfParsedNodes = null;
  window._wfExposedNodes = [];
  window._wfNodeOverrides = {};
}

async function onWorkflowFileSelected(input) {
  const file = input.files[0];
  if (!file) return;

  const panel = document.getElementById('workflowNodeConfig');
  panel.innerHTML = '<div class="loading"><div class="spinner"></div>正在解析工作流节点...</div>';

  try {
    // Upload workflow first
    const uploadResult = await uploadFile(file, 'workflow');
    window._wfFilePath = uploadResult.path;

    // Parse nodes
    const data = await api('/apps/parse-workflow', {
      method: 'POST',
      body: JSON.stringify({ workflow_file: uploadResult.path })
    });

    window._wfParsedNodes = data.nodes;
    renderWorkflowNodes(data.nodes, panel);
  } catch (err) {
    panel.innerHTML = `<p style="color:var(--danger)">解析失败: ${escapeHtml(err.message)}</p>`;
  }
}

function renderWorkflowNodes(nodes, panel) {
  // Separate nodes by category
  const controllable = nodes.filter(n => n.control && n.control.type !== 'internal');
  const internal = nodes.filter(n => !n.control || n.control.type === 'internal');
  const outputs = nodes.filter(n => n.isOutput);
  const apiKeys = nodes.filter(n => n.control && n.control.type === 'api_key');

  // Auto-expose all controllable nodes by default
  window._wfExposedNodes = controllable.map(n => n.nodeId);
  window._wfNodeOverrides = {};

  const typeLabels = {
    image_upload: '📷 图片上传', video_upload: '🎬 视频上传',
    text_input: '📝 文本输入', number_input: '🔢 数值输入',
    select: '📋 下拉选择', toggle: '🔘 开关切换',
    model_select: '🧠 模型选择', internal_image: '🖼️ 内置图片',
    api_key: '🔑 API密钥', internal: '⚙️ 内部节点'
  };

  const typeColors = {
    image_upload: '#ff6b6b', video_upload: '#ff6b6b',
    text_input: '#4ecdc4', number_input: '#45b7d1',
    select: '#a29bfe', toggle: '#fdcb6e',
    model_select: '#6c5ce7', internal_image: '#636e72',
    api_key: '#e17055', internal: '#636e72'
  };

  function renderNodeRow(n, showToggle = true) {
    const ctrl = n.control || { type: 'internal', label: n.title };
    const isOutput = n.isOutput;
    const isApi = ctrl.type === 'api_key';
    const exposed = window._wfExposedNodes.includes(n.nodeId);
    const color = typeColors[ctrl.type] || '#636e72';
    const label = typeLabels[ctrl.type] || '❓ 未知';

    let valuePreview = '';
    if (n.inputs && Object.keys(n.inputs).length > 0) {
      const firstKey = Object.keys(n.inputs)[0];
      const firstVal = n.inputs[firstKey];
      if (firstVal && typeof firstVal === 'string' && firstVal.length < 40) {
        valuePreview = `<span style="color:var(--text-secondary);font-size:11px;margin-left:8px">= ${escapeHtml(firstVal)}</span>`;
      }
    }

    return `
      <div style="display:flex;align-items:center;padding:10px 12px;margin:4px 0;background:var(--bg-card);border-radius:8px;border:1px solid var(--border);gap:12px">
        <span style="width:6px;height:6px;border-radius:50%;background:${color};flex-shrink:0" title="${label}"></span>
        <span style="font-size:11px;color:var(--text-secondary);width:60px;flex-shrink:0">${escapeHtml(label)}</span>
        <span style="flex:1;font-size:13px;font-weight:500">${escapeHtml(n.title || n.classType)}${valuePreview}</span>
        <span style="font-size:10px;color:var(--text-secondary);width:70px;text-align:right;flex-shrink:0">ID:${n.nodeId}</span>
        <span style="font-size:10px;color:var(--text-secondary);width:100px;text-align:right;flex-shrink:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${n.classType}">${n.classType}</span>
        ${showToggle ? `
        <label style="display:flex;align-items:center;gap:4px;cursor:pointer;flex-shrink:0;margin-left:8px">
          <span style="font-size:11px;color:${exposed?'var(--success)':'var(--text-secondary)'}">${exposed ? '已暴露' : '隐藏'}</span>
          <input type="checkbox" ${exposed ? 'checked' : ''} onchange="toggleNodeExpose('${n.nodeId}',this.checked)"
            style="accent-color:var(--primary);width:16px;height:16px;cursor:pointer">
        </label>
        ` : (isOutput ? '<span style="font-size:11px;color:var(--warning);flex-shrink:0">输出</span>' : '')}
        ${isApi ? '<span style="font-size:11px;color:var(--danger);flex-shrink:0">🔒 内置</span>' : ''}
      </div>
    `;
  }

  let html = '';

  // Controllable nodes
  if (controllable.length > 0) {
    html += `<div style="margin-bottom:12px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
        <h5 style="color:var(--success)">✅ 可暴露的用户控件 (${controllable.length}个)</h5>
        <div>
          <button class="btn btn-sm" onclick="selectAllNodes(true)" style="margin-right:4px">全选</button>
          <button class="btn btn-sm" onclick="selectAllNodes(false)">全不选</button>
        </div>
      </div>
      ${controllable.map(n => renderNodeRow(n, true)).join('')}
    </div>`;
  }

  // Output nodes
  if (outputs.length > 0) {
    html += `<div style="margin-bottom:12px">
      <h5 style="color:var(--warning);margin-bottom:8px">📤 输出节点 (自动处理)</h5>
      ${outputs.map(n => renderNodeRow(n, false)).join('')}
    </div>`;
  }

  // Internal nodes
  if (internal.length > 0) {
    html += `<div style="margin-bottom:12px">
      <h5 style="color:var(--text-secondary);margin-bottom:8px">⚙️ 内部节点 (不对用户暴露)</h5>
      ${internal.slice(0, 10).map(n => renderNodeRow(n, false)).join('')}
      ${internal.length > 10 ? `<p style="font-size:12px;color:var(--text-secondary);text-align:center;padding:8px">... 还有 ${internal.length - 10} 个内部节点</p>` : ''}
    </div>`;
  }

  // API keys
  if (apiKeys.length > 0) {
    html += `<div style="margin-bottom:12px">
      <h5 style="color:var(--danger);margin-bottom:8px">🔑 API 密钥节点 (内置，不暴露)</h5>
      ${apiKeys.map(n => renderNodeRow(n, false)).join('')}
    </div>`;
  }

  panel.innerHTML = html;
}

function toggleNodeExpose(nodeId, checked) {
  if (checked) {
    if (!window._wfExposedNodes.includes(nodeId)) window._wfExposedNodes.push(nodeId);
  } else {
    window._wfExposedNodes = window._wfExposedNodes.filter(id => id !== nodeId);
  }
  // Update UI
  const label = document.querySelector(`input[onchange*="${nodeId}"]`)?.parentElement?.querySelector('span');
  if (label) {
    label.textContent = checked ? '已暴露' : '隐藏';
    label.style.color = checked ? 'var(--success)' : 'var(--text-secondary)';
  }
}

function selectAllNodes(select) {
  if (!window._wfParsedNodes) return;
  const controllable = window._wfParsedNodes.filter(n => n.control && n.control.type !== 'internal');
  window._wfExposedNodes = select ? controllable.map(n => n.nodeId) : [];
  // Re-render
  const panel = document.getElementById('workflowNodeConfig');
  if (panel) renderWorkflowNodes(window._wfParsedNodes, panel);
}

async function uploadFile(file, type) {
  const formData = new FormData();
  formData.append('file', file);
  const token = localStorage.getItem('token');
  const res = await fetch(`${API}/apps/upload/${type}`, {
    method: 'POST', headers: { 'Authorization': `Bearer ${token}` },
    body: formData
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

async function showEditAppForm(id) {
  const container = document.getElementById('appEditForm');
  try {
    const data = await api(`/apps/${id}`);
    const a = data.app;
    container.innerHTML = `
      <h4 style="margin-bottom:16px">编辑: ${escapeHtml(a.name)}</h4>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 24px">
        <div class="form-group"><label>应用名称</label><input type="text" id="editAppName" value="${escapeHtml(a.name)}"></div>
        <div class="form-group"><label>简短描述</label><input type="text" id="editAppDesc" value="${escapeHtml(a.description || '')}"></div>
      </div>
      <div class="form-group"><label>详细描述</label><textarea id="editAppLongDesc" rows="3">${escapeHtml(a.long_description || '')}</textarea></div>
      <div class="form-group">
        <label>应用分类</label>
        <div style="padding:8px 0">${renderCategoryCheckboxes(a.category)}</div>
      </div>
      ${a.cover_image ? `<p style="font-size:12px;color:var(--text-secondary)">当前封面: ${escapeHtml(a.cover_image)}</p>` : ''}
      <div class="form-group"><label>封面图片 (留空不修改)</label><input type="file" id="editCoverFile" accept="image/*"></div>
      <div class="form-group"><label>排序权重</label><input type="number" id="editSortOrder" value="${a.sort_order || 0}"></div>
      <p style="font-size:12px;color:var(--text-secondary)">工作流: ${escapeHtml(a.workflow_file)}</p>
      <div style="display:flex;gap:12px">
        <button class="btn btn-primary" onclick="updateApp(${id})">保存修改</button>
        <button class="btn" onclick="document.getElementById('appEditForm').innerHTML=''">取消</button>
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<p style="color:var(--danger)">${escapeHtml(err.message)}</p>`;
  }
}

async function createApp() {
  const name = document.getElementById('editAppName').value.trim();
  const desc = document.getElementById('editAppDesc').value.trim();
  const longDesc = document.getElementById('editAppLongDesc').value.trim();
  const cat = getSelectedCategories();
  const sortOrder = parseInt(document.getElementById('editSortOrder').value) || 0;
  const coverFile = document.getElementById('editCoverFile').files[0];
  const wfFile = document.getElementById('editWorkflowFile').files[0];

  if (!name) return toast('请输入应用名称', 'warning');

  // Get workflow file path
  let workflowFile = window._wfFilePath;
  if (!workflowFile && wfFile) {
    try { const r = await uploadFile(wfFile, 'workflow'); workflowFile = r.path; } catch (e) { return toast(e.message, 'error'); }
  }
  if (!workflowFile) return toast('请上传工作流文件', 'warning');

  try {
    // Upload cover
    let coverUrl = null;
    if (coverFile) {
      const coverResult = await uploadFile(coverFile, 'cover');
      coverUrl = coverResult.url;
    }

    // Build workflow config from admin's selections
    let workflowConfig = null;
    if (window._wfExposedNodes && window._wfExposedNodes.length > 0) {
      const configRes = await api('/apps/save-config', {
        method: 'POST',
        body: JSON.stringify({
          workflow_file: workflowFile,
          exposed_nodes: window._wfExposedNodes,
          node_overrides: window._wfNodeOverrides || {}
        })
      });
      workflowConfig = JSON.stringify(configRes.config);
    }

    await api('/apps', {
      method: 'POST',
      body: JSON.stringify({
        name, description: desc, long_description: longDesc, category: cat,
        cover_image: coverUrl, workflow_file: workflowFile,
        workflow_config: workflowConfig,
        sort_order: sortOrder
      })
    });

    toast('应用创建成功！', 'success');
    document.getElementById('appEditForm').innerHTML = '';
    window._wfParsedNodes = null;
    window._wfExposedNodes = [];
    window._wfFilePath = null;
    loadAdminApps();
    if (currentPage === 'home') loadApps();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function updateApp(id) {
  const body = {};
  const name = document.getElementById('editAppName').value.trim();
  if (name) body.name = name;
  body.description = document.getElementById('editAppDesc').value.trim();
  body.long_description = document.getElementById('editAppLongDesc').value.trim();
  body.category = getSelectedCategories();
  body.sort_order = parseInt(document.getElementById('editSortOrder').value) || 0;

  const coverFile = document.getElementById('editCoverFile').files[0];

  try {
    if (coverFile) {
      const coverResult = await uploadFile(coverFile, 'cover');
      body.cover_image = coverResult.url;
    }

    await api(`/apps/${id}`, { method: 'PUT', body: JSON.stringify(body) });
    toast('应用更新成功！', 'success');
    document.getElementById('appEditForm').innerHTML = '';
    loadAdminApps();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function toggleAppPublish(id, current) {
  try {
    await api(`/apps/${id}`, { method: 'PUT', body: JSON.stringify({ is_published: current ? 0 : 1 }) });
    toast(current ? '已下架' : '已发布', 'success');
    loadAdminApps();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteApp(id) {
  if (!confirm('确定要删除这个应用吗？此操作不可撤销。')) return;
  try {
    await api(`/apps/${id}`, { method: 'DELETE' });
    toast('应用已删除', 'success');
    loadAdminApps();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// --- Admin: Users ---
async function renderAdminUsers() {
  const content = document.getElementById('adminContent');
  content.innerHTML = `
    <div style="margin:20px 0"><h4>所有用户</h4></div>
    <div class="table-container">
      <table>
        <thead><tr><th>UID</th><th>昵称</th><th>用户名</th><th>邮箱</th><th>角色</th><th>注册时间</th><th>操作</th></tr></thead>
        <tbody id="adminUsersTable"></tbody>
      </table>
    </div>
  `;
  await loadAdminUsers();
}

async function loadAdminUsers() {
  const tbody = document.getElementById('adminUsersTable');
  try {
    const data = await api('/admin/users');
    tbody.innerHTML = data.users.map(u => `
      <tr>
        <td><span style="color:var(--primary);font-family:monospace">${escapeHtml(u.user_uid || '------')}</span></td>
        <td>${escapeHtml(u.nickname || u.username)}</td>
        <td>${escapeHtml(u.username)}</td>
        <td>${escapeHtml(u.email)}</td>
        <td><span style="color:${u.role==='admin'?'var(--warning)':'var(--text-secondary)'}">${u.role==='admin'?'管理员':'用户'}</span></td>
        <td>${formatDate(u.created_at)}</td>
        <td>
          <button class="btn btn-sm" onclick="toggleUserRole(${u.id},'${u.role}')">${u.role==='admin'?'降级':'提升'}</button>
          ${u.id !== currentUser.id ? `<button class="btn btn-sm btn-danger" onclick="deleteUser(${u.id})">删除</button>` : ''}
        </td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6">${escapeHtml(err.message)}</td></tr>`;
  }
}

async function toggleUserRole(id, currentRole) {
  const newRole = currentRole === 'admin' ? 'user' : 'admin';
  try {
    await api(`/admin/users/${id}/role`, { method: 'PUT', body: JSON.stringify({ role: newRole }) });
    toast(`用户角色已更新为 ${newRole}`, 'success');
    loadAdminUsers();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteUser(id) {
  if (!confirm('确定要删除这个用户吗？')) return;
  try {
    await api(`/admin/users/${id}`, { method: 'DELETE' });
    toast('用户已删除', 'success');
    loadAdminUsers();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// --- Admin: Servers ---
async function renderAdminServers() {
  const content = document.getElementById('adminContent');
  content.innerHTML = `
    <div style="margin:20px 0;display:flex;justify-content:space-between;align-items:center">
      <h4>ComfyUI 服务器</h4>
      <button class="btn btn-primary" onclick="showAddServerForm()">+ 添加服务器</button>
    </div>
    <div class="table-container">
      <table>
        <thead><tr><th>ID</th><th>名称</th><th>地址</th><th>操作</th></tr></thead>
        <tbody id="adminServersTable"></tbody>
      </table>
    </div>
    <div id="serverEditForm" style="margin-top:16px"></div>
  `;
  await loadAdminServers();
}

async function loadAdminServers() {
  const tbody = document.getElementById('adminServersTable');
  try {
    const data = await api('/admin/servers');
    if (data.servers.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4"><div class="empty-state">暂无服务器</div></td></tr>';
      return;
    }
    tbody.innerHTML = data.servers.map(s => `
      <tr>
        <td>#${s.id}</td>
        <td>${escapeHtml(s.name)}</td>
        <td style="font-family:monospace;font-size:13px">${escapeHtml(s.url)}</td>
        <td>
          <button class="btn btn-sm" onclick="showEditServerForm(${s.id},'${escapeHtml(s.name)}','${escapeHtml(s.url)}')">编辑</button>
          <button class="btn btn-sm btn-danger" onclick="deleteServer(${s.id})">删除</button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="4">${escapeHtml(err.message)}</td></tr>`;
  }
}

function showAddServerForm() {
  document.getElementById('serverEditForm').innerHTML = `
    <h5>添加服务器</h5>
    <div style="display:flex;gap:12px;align-items:flex-end">
      <div class="form-group" style="flex:1"><label>名称</label><input type="text" id="newServerName" placeholder="例如: 云端 ComfyUI"></div>
      <div class="form-group" style="flex:2"><label>地址</label><input type="text" id="newServerUrl" placeholder="http://xxx:8188"></div>
      <button class="btn btn-primary" onclick="addServer()" style="margin-bottom:20px">添加</button>
      <button class="btn" onclick="document.getElementById('serverEditForm').innerHTML=''" style="margin-bottom:20px">取消</button>
    </div>
  `;
}

async function addServer() {
  const name = document.getElementById('newServerName').value.trim();
  const url = document.getElementById('newServerUrl').value.trim();
  if (!name || !url) return toast('请填写完整', 'warning');
  try {
    await api('/admin/servers', { method: 'POST', body: JSON.stringify({ name, url }) });
    toast('服务器已添加', 'success');
    document.getElementById('serverEditForm').innerHTML = '';
    loadAdminServers();
  } catch (err) { toast(err.message, 'error'); }
}

function showEditServerForm(id, name, url) {
  document.getElementById('serverEditForm').innerHTML = `
    <h5>编辑服务器 #${id}</h5>
    <div style="display:flex;gap:12px;align-items:flex-end">
      <div class="form-group" style="flex:1"><label>名称</label><input type="text" id="editServerName" value="${escapeHtml(name)}"></div>
      <div class="form-group" style="flex:2"><label>地址</label><input type="text" id="editServerUrl" value="${escapeHtml(url)}"></div>
      <button class="btn btn-primary" onclick="updateServer(${id})" style="margin-bottom:20px">保存</button>
      <button class="btn" onclick="document.getElementById('serverEditForm').innerHTML=''" style="margin-bottom:20px">取消</button>
    </div>
  `;
}

async function updateServer(id) {
  const name = document.getElementById('editServerName').value.trim();
  const url = document.getElementById('editServerUrl').value.trim();
  try {
    await api(`/admin/servers/${id}`, { method: 'PUT', body: JSON.stringify({ name, url }) });
    toast('已更新', 'success');
    document.getElementById('serverEditForm').innerHTML = '';
    loadAdminServers();
  } catch (err) { toast(err.message, 'error'); }
}

async function deleteServer(id) {
  if (!confirm('确定删除此服务器？')) return;
  try {
    await api(`/admin/servers/${id}`, { method: 'DELETE' });
    toast('已删除', 'success');
    loadAdminServers();
  } catch (err) { toast(err.message, 'error'); }
}

// --- Admin: Settings ---
async function renderAdminSettings() {
  const content = document.getElementById('adminContent');
  content.innerHTML = '<div class="loading"><div class="spinner"></div>加载设置...</div>';

  try {
    const data = await api('/admin/settings');
    const s = data.settings;
    content.innerHTML = `
      <div style="margin:20px 0"><h4>系统设置</h4></div>
      <div class="form-group"><label>ComfyUI 服务地址</label><input type="text" id="settingComfyUrl" value="${escapeHtml(s.comfyui_url || 'http://127.0.0.1:8188')}"><div class="hint">ComfyUI 默认 API 地址</div></div>
      <div class="form-group"><label>ComfyUI 安装路径</label><input type="text" id="settingComfyPath" value="${escapeHtml(s.comfyui_models_path || '')}" placeholder="D:\ComfyUI"><div class="hint">用于读取可用模型列表，填写 ComfyUI 根目录</div></div>
      <div class="form-group"><label>站点名称</label><input type="text" id="settingSiteName" value="${escapeHtml(s.site_name || 'Zenith AI')}"></div>
      <div class="form-group"><label>站点描述</label><input type="text" id="settingSiteDesc" value="${escapeHtml(s.site_description || '')}"></div>
      <div class="form-group"><label>开放注册</label><select id="settingReg"><option value="true" ${s.allow_registration==='true'?'selected':''}>是</option><option value="false" ${s.allow_registration==='false'?'selected':''}>否</option></select></div>
      <div class="form-group"><label>最大并发任务数</label><input type="number" id="settingMaxTasks" value="${escapeHtml(s.max_concurrent_tasks || '3')}"></div>
      <div class="form-group"><label>SiliconFlow API Key</label><input type="text" id="settingSiliconKey" value="${escapeHtml(s.siliconflow_api_key || '')}" placeholder="sk-..."><div class="hint">用于提示词优化，在 siliconflow.cn 获取</div></div>
      <div class="form-group"><label>SiliconFlow 模型</label><input type="text" id="settingSiliconModel" value="${escapeHtml(s.siliconflow_model || 'Pro/zai-org/GLM-5.1')}"></div>

      <hr style="border-color:var(--border);margin:24px 0">
      <h4 style="margin-bottom:12px;color:var(--primary)">🤖 图片生成 API</h4>
      <div class="form-group"><label>API Key</label><input type="text" id="settingGeminiKey" value="${escapeHtml(s.gemini_api_key || '')}" placeholder="您的 API Key"><div class="hint">从 ai.t8star.org 获取</div></div>
      <div class="form-group"><label>API URL</label><input type="text" id="settingGeminiUrl" value="${escapeHtml(s.gemini_api_url || 'https://ai.t8star.org')}"></div>
      <div class="form-group"><label>Gemini 模型映射</label><input type="text" id="settingGeminiModel" value="${escapeHtml(s.gemini_model || 'gemini-3.1-flash-image-preview-2k')}"><div class="hint">首页选择"Gemini 模型"时调用的模型名</div></div>
      <div class="form-group"><label>ChatGPT 模型映射</label><input type="text" id="settingChatgptModel" value="${escapeHtml(s.chatgpt_model || 'gpt-image-2')}"><div class="hint">首页选择"ChatGPT 模型"时调用的模型名</div></div>

      <div style="display:flex;gap:12px;margin-top:8px">
        <button class="btn btn-primary" onclick="saveSettings()">💾 保存设置</button>
        <button class="btn" onclick="testComfyConnection()">🔗 测试 ComfyUI 连接</button>
      </div>
      <div id="comfyTestResult" style="margin-top:12px"></div>

      <hr style="border-color:var(--border);margin:32px 0">

      <h4 style="margin-bottom:16px">修改管理员密码</h4>
      <div class="form-group"><label>当前密码</label><input type="password" id="adminCurPass"></div>
      <div class="form-group"><label>新密码</label><input type="password" id="adminNewPass"></div>
      <div class="form-group"><label>确认新密码</label><input type="password" id="adminNewPass2"></div>
      <button class="btn btn-primary" onclick="changeAdminPassword()">修改密码</button>
    `;
  } catch (err) {
    content.innerHTML = `<p style="color:var(--danger)">${escapeHtml(err.message)}</p>`;
  }
}

async function saveSettings() {
  const settings = {
    comfyui_url: document.getElementById('settingComfyUrl').value.trim(),
    comfyui_models_path: document.getElementById('settingComfyPath').value.trim(),
    site_name: document.getElementById('settingSiteName').value.trim(),
    site_description: document.getElementById('settingSiteDesc').value.trim(),
    allow_registration: document.getElementById('settingReg').value,
    max_concurrent_tasks: document.getElementById('settingMaxTasks').value,
    siliconflow_api_key: document.getElementById('settingSiliconKey').value.trim(),
    siliconflow_model: document.getElementById('settingSiliconModel').value.trim(),
    gemini_api_key: document.getElementById('settingGeminiKey').value.trim(),
    gemini_api_url: document.getElementById('settingGeminiUrl').value.trim(),
    gemini_model: document.getElementById('settingGeminiModel').value.trim(),
    chatgpt_model: document.getElementById('settingChatgptModel').value.trim()
  };
  try {
    await api('/admin/settings', { method: 'PUT', body: JSON.stringify({ settings }) });
    toast('设置已保存', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function testComfyConnection() {
  const url = document.getElementById('settingComfyUrl').value.trim();
  const resultEl = document.getElementById('comfyTestResult');
  resultEl.innerHTML = '<div class="loading"><div class="spinner"></div>正在测试连接...</div>';

  try {
    const data = await api('/admin/comfyui/test', {
      method: 'POST', body: JSON.stringify({ url })
    });
    if (data.connected) {
      resultEl.innerHTML = `<div style="padding:12px;background:rgba(0,214,143,0.1);border:1px solid var(--success);border-radius:8px">✅ 连接成功！ComfyUI 服务正常运行</div>`;
    } else {
      resultEl.innerHTML = `<div style="padding:12px;background:rgba(255,61,113,0.1);border:1px solid var(--danger);border-radius:8px">❌ 连接失败: ${escapeHtml(data.error)}</div>`;
    }
  } catch (err) {
    resultEl.innerHTML = `<div style="padding:12px;background:rgba(255,61,113,0.1);border:1px solid var(--danger);border-radius:8px">❌ ${escapeHtml(err.message)}</div>`;
  }
}

async function changeAdminPassword() {
  const cur = document.getElementById('adminCurPass').value;
  const newPass = document.getElementById('adminNewPass').value;
  const newPass2 = document.getElementById('adminNewPass2').value;
  if (newPass !== newPass2) return toast('两次密码不一致', 'warning');
  if (newPass.length < 6) return toast('新密码至少6位', 'warning');

  try {
    await api('/admin/password', {
      method: 'PUT', body: JSON.stringify({ current_password: cur, new_password: newPass })
    });
    toast('密码修改成功', 'success');
    document.getElementById('adminCurPass').value = '';
    document.getElementById('adminNewPass').value = '';
    document.getElementById('adminNewPass2').value = '';
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ===== Profile Page =====
async function renderProfile() {
  if (!currentUser) { navigate('/'); return toast('请先登录', 'warning'); }
  currentPage = 'profile';
  document.title = '个人中心 - Zenith AI';

  try {
    const data = await api('/auth/me');
    const u = data.user;
    currentUser = u;
    localStorage.setItem('user', JSON.stringify(u));
    updateNavAuth();

    document.getElementById('app').innerHTML = `
      <div class="container" style="padding:40px 0;max-width:600px">
        <h2>👤 个人中心</h2>
        <div style="text-align:center;margin:24px 0">
          <div style="position:relative;display:inline-block;cursor:pointer" onclick="document.getElementById('profileAvUpload').click()">
            ${u.avatar
              ? `<img src="${u.avatar.startsWith('/')?u.avatar:'/'+u.avatar}" style="width:88px;height:88px;border-radius:50%;object-fit:cover;border:3px solid var(--primary)">`
              : `<div style="width:88px;height:88px;border-radius:50%;background:var(--primary);display:flex;align-items:center;justify-content:center;font-size:36px;color:white">${(u.nickname||u.username)[0].toUpperCase()}</div>`
            }
            <div style="position:absolute;bottom:0;right:0;background:var(--bg-card);border-radius:50%;width:30px;height:30px;display:flex;align-items:center;justify-content:center;font-size:14px;border:2px solid var(--border)">📷</div>
          </div>
          <input type="file" id="profileAvUpload" accept="image/*" style="display:none" onchange="uploadProfileAvatar(this)">
          <p style="color:var(--text-secondary);font-size:13px;margin-top:8px">UID: <strong style="color:var(--primary)">${escapeHtml(u.user_uid || '------')}</strong></p>
        </div>
        <div class="form-group"><label>用户名</label><input type="text" value="${escapeHtml(u.username)}" disabled style="opacity:0.6"></div>
        <div class="form-group"><label>昵称</label><input type="text" id="profileNickname" value="${escapeHtml(u.nickname || '')}" placeholder="设置你的昵称"></div>
        <div class="form-group"><label>本地 ComfyUI 地址</label><input type="text" id="profileComfyUrl" value="${escapeHtml(u.comfyui_url || '')}" placeholder="http://127.0.0.1:8188"><div class="hint">你的本地 ComfyUI 服务地址，生成任务时默认使用</div></div>
        <div class="form-group"><label>邮箱</label><input type="text" value="${escapeHtml(u.email || '')}" disabled style="opacity:0.6"></div>
        <div class="form-group"><label>角色</label><input type="text" value="${u.role === 'admin' ? '管理员' : '普通用户'}" disabled style="opacity:0.6"></div>
        <div class="form-group"><label>注册时间</label><input type="text" value="${formatDate(u.created_at)}" disabled style="opacity:0.6"></div>
        <button class="btn btn-primary btn-block" onclick="saveProfile()" style="margin-bottom:12px">💾 保存资料</button>

        <hr style="border-color:var(--border);margin:28px 0">
        <h4 style="margin-bottom:12px">🔒 修改密码</h4>
        <div class="form-group"><label>当前密码</label><input type="password" id="profileCurPass"></div>
        <div class="form-group"><label>新密码</label><input type="password" id="profileNewPass"></div>
        <div class="form-group"><label>确认新密码</label><input type="password" id="profileNewPass2"></div>
        <button class="btn btn-primary btn-block" onclick="changeSelfPassword()">修改密码</button>
      </div>
    `;
  } catch (err) {
    document.getElementById('app').innerHTML = `<div class="container" style="padding:60px;text-align:center"><h3>${escapeHtml(err.message)}</h3></div>`;
  }
}

async function uploadProfileAvatar(input) {
  const file = input.files[0];
  if (!file) return;
  const formData = new FormData();
  formData.append('file', file);
  try {
    const token = localStorage.getItem('token');
    const res = await fetch(`${API}/auth/avatar`, { method: 'POST', headers: { 'Authorization': `Bearer ${token}` }, body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    currentUser.avatar = data.avatar;
    localStorage.setItem('user', JSON.stringify(currentUser));
    updateNavAuth();
    renderProfile();
    toast('头像已更新', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function saveProfile() {
  const nickname = document.getElementById('profileNickname').value.trim();
  const comfyui_url = document.getElementById('profileComfyUrl').value.trim();
  try {
    const data = await api('/auth/profile', { method: 'PUT', body: JSON.stringify({ nickname, comfyui_url }) });
    currentUser = data.user;
    localStorage.setItem('user', JSON.stringify(data.user));
    updateNavAuth();
    toast('资料已保存', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function changeSelfPassword() {
  const cur = document.getElementById('profileCurPass').value;
  const np = document.getElementById('profileNewPass').value;
  const np2 = document.getElementById('profileNewPass2').value;
  if (np !== np2) return toast('两次密码不一致', 'warning');
  if (np.length < 6) return toast('新密码至少6位', 'warning');
  try {
    await api('/auth/password', { method: 'PUT', body: JSON.stringify({ current_password: cur, new_password: np }) });
    toast('密码已修改', 'success');
    document.getElementById('profileCurPass').value = '';
    document.getElementById('profileNewPass').value = '';
    document.getElementById('profileNewPass2').value = '';
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ===== Tutorial Page =====
function renderTutorial() {
  currentPage = 'tutorial';
  document.title = '教程 - Zenith AI';
  document.getElementById('app').innerHTML = `
    <div class="container" style="padding:40px 0;max-width:800px">
      <h2>📖 ComfyUI 跨域配置教程</h2>
      <div style="margin-top:24px;line-height:1.8">
        <h3>为什么需要配置跨域？</h3>
        <p style="color:var(--text-secondary);margin-bottom:20px">本平台通过浏览器直接调用本地 ComfyUI 服务，需要 ComfyUI 允许跨域请求。</p>

        <h3>方法一：修改启动参数（推荐）</h3>
        <p style="color:var(--text-secondary)">在 ComfyUI 启动命令中添加 CORS 相关参数：</p>
        <div style="background:var(--bg-input);padding:16px;border-radius:8px;margin:12px 0;font-family:monospace;font-size:13px">
          python main.py --enable-cors-header --listen 0.0.0.0
        </div>
        <p style="color:var(--text-secondary)">如果使用秋叶V8启动器，可以在启动器设置中勾选"启用CORS"选项。</p>

        <h3 style="margin-top:28px">方法二：使用 Nginx 反向代理</h3>
        <p style="color:var(--text-secondary)">配置 Nginx 添加 CORS 头：</p>
        <div style="background:var(--bg-input);padding:16px;border-radius:8px;margin:12px 0;font-family:monospace;font-size:13px;white-space:pre-wrap">location / {
    proxy_pass http://127.0.0.1:8188;
    add_header Access-Control-Allow-Origin *;
    add_header Access-Control-Allow-Methods "GET,POST,OPTIONS";
    add_header Access-Control-Allow-Headers "*";
}</div>

        <h3 style="margin-top:28px">验证跨域是否生效</h3>
        <p style="color:var(--text-secondary)">启动 ComfyUI 后，在浏览器控制台执行以下代码测试：</p>
        <div style="background:var(--bg-input);padding:16px;border-radius:8px;margin:12px 0;font-family:monospace;font-size:13px">
          fetch('http://127.0.0.1:8188/system_stats').then(r=>r.json()).then(console.log)
        </div>
        <p style="color:var(--text-secondary)">如果能正常返回数据，说明跨域配置成功。</p>

        <h3 style="margin-top:28px">常见问题</h3>
        <div style="color:var(--text-secondary)">
          <p><strong>Q: 提示 "Network Error"？</strong></p>
          <p>A: 检查 ComfyUI 是否已启动，并且地址/端口配置正确。</p>
          <p style="margin-top:12px"><strong>Q: 提示 "CORS Error"？</strong></p>
          <p>A: 需要按上述方法配置 ComfyUI 允许跨域。</p>
        </div>
      </div>
    </div>
  `;
}

// ===== Modals =====
function openModal(name) {
  document.getElementById(name + 'Modal').style.display = 'flex';
  if (name === 'login') document.getElementById('loginUsername').focus();
  if (name === 'register') document.getElementById('regUsername').focus();
}

function closeModal(name) {
  document.getElementById(name + 'Modal').style.display = 'none';
}

function previewImage(src) {
  document.getElementById('imagePreviewImg').src = src;
  document.getElementById('imagePreviewModal').style.display = 'flex';
}

// ===== Toast =====
function toast(message, type = '') {
  const container = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = '0.3s'; setTimeout(() => el.remove(), 300); }, 3000);
}

// ===== Helpers =====
function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

