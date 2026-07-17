import { useState, useEffect, useContext } from 'react';

import { useNavigate } from 'react-router-dom';

import { AuthContext, ToastContext } from '../app';

import { api, apiUpload, formatDate, CATEGORIES, fetchCategories, addCategory, updateCategory, deleteCategory, updateCategoryOrder, updateAppOrder } from '../api';

import '../components/glass.css';
import EmojiPicker from '../components/EmojiPicker';

const DEFAULT_CATEGORY = 'ComfyUI 应用';



export default function Admin() {

  const { user } = useContext(AuthContext);

  const toast = useContext(ToastContext);

  const nav = useNavigate();

  const [tab, setTab] = useState('apps');

  const [settings, setSettings] = useState({});

  const [stats, setStats] = useState(null);



  useEffect(() => {

    if (!user || user.role !== 'admin') { nav('/'); return; }

    loadSettings();

    loadStats();

  }, []);



  async function loadSettings() {

    try { const d = await api('/admin/settings'); setSettings(d.settings || {}); } catch {}

  }



  async function loadStats() {

    try { const d = await api('/admin/stats'); setStats(d); } catch {}

  }



  if (!user || user.role !== 'admin') return null;



  return (

    <div className="container" style={{ padding: '40px 0' }}>

      <h2>⚙️ 管理面板</h2>



      {/* Stats cards */}

      <div style={{ display: 'flex', gap: 16, marginTop: 20, flexWrap: 'wrap' }}>

        {[

          { label: '应用数', value: stats?.apps ?? '…', icon: '📱', color: 'var(--primary)' },

          { label: '用户数', value: stats?.users ?? '…', icon: '👥', color: 'var(--success)' },

          { label: '服务器', value: stats?.servers ?? '…', icon: '🖥️', color: 'var(--warning)' },

          { label: '总任务', value: stats?.tasks ?? '…', icon: '📊', color: '#22d3ee' },

        ].map(s => (

          <div key={s.label} className="glass-info-card"

            style={{ flex: '1 1 140px', textAlign: 'center', padding: 20 }}>

            <div style={{ fontSize: 24, marginBottom: 4 }}>{s.icon}</div>

            <div style={{ fontSize: 28, fontWeight: 800, color: s.color }}>{s.value}</div>

            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>{s.label}</div>

          </div>

        ))}

      </div>

      <div style={{ display:'flex', gap:8, margin:'20px 0', flexWrap:'wrap' }}>

        {['apps','users','servers','settings','categories','notifications'].map(t => (

          <button key={t} className={`hero-btn ${tab===t?'active':''}`} onClick={() => setTab(t)}>

            {{apps:'\uD83D\uDCF1 \u5e94\u7528',users:'\uD83D\uDC65 \u7528\u6237',servers:'\uD83D\uDDA5\uFE0F \u670d\u52a1\u5668',settings:'\u2699\uFE0F \u8bbe\u7f6e',categories:'\uD83C\uDFF7\uFE0F \u5206\u7c7b',notifications:'\uD83D\uDD14 \u901a\u77e5'}[t]}

          </button>

        ))}

      </div>

      <div style={{ marginTop: 24 }}>

        {tab === 'apps' && <AppsTab toast={toast} />}

        {tab === 'users' && <UsersTab toast={toast} />}

        {tab === 'servers' && <ServersTab toast={toast} />}

        {tab === 'settings' && <SettingsTab settings={settings} toast={toast} onSave={loadSettings} />}


        {tab === 'categories' && <CategoriesTab toast={toast} />}

        {tab === 'notifications' && <NotificationsTab toast={toast} />}

      </div>

    </div>

  );

}



function AppsTab({ toast }) {

  const [apps, setApps] = useState([]);

  const [dragId, setDragId] = useState(null);

  const [dragOverId, setDragOverId] = useState(null);

  const [showAdd, setShowAdd] = useState(false);

  const [editId, setEditId] = useState(null);

  const [form, setForm] = useState({ name: '', description: '', long_description: '', category: DEFAULT_CATEGORY, app_type: 'comfyui', cover_image: '', cover_video: '', workflow_file: '', runninghub_workflow_id: '', runninghub_node_info: '', sort_order: 0, is_published: true });

  const [coverFile, setCoverFile] = useState(null);

  const [coverVideoFile, setCoverVideoFile] = useState(null);

  const [coverPreview, setCoverPreview] = useState('');

  const [coverVideoPreview, setCoverVideoPreview] = useState('');

  const [workflowFile, setWorkflowFile] = useState(null);

  const [wfNodes, setWfNodes] = useState([]);         // 解析出的所有节点

  const [exposedIds, setExposedIds] = useState([]);   // 选中暴露的节点 ID

  const [parsingWf, setParsingWf] = useState(false);  // 解析中

  const [uploading, setUploading] = useState(false);

  const [uploadPct, setUploadPct] = useState(null);

  const [wfParseError, setWfParseError] = useState('');

  const [catList, setCatList] = useState(CATEGORIES.map(c => ({ name: c, icon: '🏷️', description: '' })));



  useEffect(() => { load(); loadCategories(); }, []);

  useEffect(() => {
    if (!showAdd) return;
    const warn = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [showAdd]);

  async function load() { try { const d = await api('/apps?limit=100'); setApps(d.apps||[]); } catch(e){ toast(e.message,'error'); } }

  async function loadCategories() { try { const d = await api('/categories'); setCatList(d.categories || []); } catch {} }



  async function handleWorkflowFile(f) {

    if (f && f.size > 5 * 1024 * 1024) { toast('工作流文件超过 5MB 限制', 'warning'); return; }

    setWorkflowFile(f || null);

    setWfNodes([]); setExposedIds([]); setWfParseError('');

    if (!f) return;

    // 只解析不落盘，提交时才真正上传

    try {

      setParsingWf(true);

      const fd = new FormData(); fd.append('file', f);

      const d = await api('/apps/parse-workflow-upload', { method: 'POST', body: fd });

      const nodes = d.nodes || [];

      setWfNodes(nodes);

      const autoExpose = nodes.filter(n => n.control && !['internal','api_key'].includes(n.control.type)).map(n => n.nodeId);

      setExposedIds(autoExpose);

      toast(`解析到 ${nodes.length} 个节点, 自动选中 ${autoExpose.length} 个可用控件`, 'success');

    } catch (err) {

      // 保留文件引用，支持「重试解析」

      setWfParseError(err.message || '解析失败');

      setWfNodes([]); setExposedIds([]);

      toast('工作流解析失败: ' + err.message, 'error');

    }

    finally { setParsingWf(false); }

  }



  function setCoverImageFile(file) {

    if (file && file.size > 10 * 1024 * 1024) { toast('封面图超过 10MB 限制', 'warning'); return; }

    setCoverFile(file || null);

    setCoverPreview(prev => {

      if (prev?.startsWith('blob:')) URL.revokeObjectURL(prev);

      return file ? URL.createObjectURL(file) : '';

    });

  }



  function setCoverHoverFile(file) {

    if (file && file.size > 50 * 1024 * 1024) { toast('封面视频/GIF 超过 50MB 限制', 'warning'); return; }

    setCoverVideoFile(file || null);

    setCoverVideoPreview(prev => {

      if (prev?.startsWith('blob:')) URL.revokeObjectURL(prev);

      return file ? URL.createObjectURL(file) : '';

    });

  }



  function normalizeAdminMediaUrl(url) {

    if (!url) return '';

    if (/^https?:\/\//i.test(url) || url.startsWith('/')) return url;

    return '/' + url;

  }



  async function delApp(id) {

    if (!confirm('确认删除？')) return;

    try { await api('/apps/'+id, { method:'DELETE' }); toast('已删除','success'); load(); } catch(e){ toast(e.message,'error'); }

  }



  async function startEdit(app) {

    setEditId(app.id);

    setForm({

      name: app.name || '',

      description: app.description || '',

      long_description: app.long_description || '',

      category: app.category || DEFAULT_CATEGORY,

      app_type: app.app_type || 'comfyui',

      cover_image: app.cover_image || '',

      cover_video: app.cover_video || '',

      workflow_file: app.workflow_file || '',

      runninghub_workflow_id: app.runninghub_workflow_id || '',

      runninghub_node_info: app.runninghub_node_info || '',

      sort_order: app.sort_order || 0,

      is_published: !!app.is_published,

    });

    setCoverPreview(normalizeAdminMediaUrl(app.cover_image || ''));

    setCoverVideoPreview(normalizeAdminMediaUrl(app.cover_video || ''));

    setWfNodes([]);

    setExposedIds([]);

    if ((app.app_type || 'comfyui') === 'comfyui' && app.workflow_file) {

      setParsingWf(true);

      try {

        const d = await api('/apps/parse-workflow', { method: 'POST', body: { workflow_file: app.workflow_file } });

        const nodes = d.nodes || [];

        setWfNodes(nodes);

        let preset = [];

        try {

          const cfg = app.workflow_config ? JSON.parse(app.workflow_config) : null;

          if (cfg?.controls?.length) preset = cfg.controls.map(c => String(c.nodeId));

        } catch {}

        if (!preset.length) {

          preset = nodes.filter(n => n.control && !['internal','api_key'].includes(n.control.type)).map(n => n.nodeId);

        }

        setExposedIds(preset);

      } catch (e) { toast('\u5de5\u4f5c\u6d41\u89e3\u6790\u5931\u8d25\uff0c\u8282\u70b9\u5217\u8868\u4e0d\u53ef\u7528: ' + (e?.message || ''), 'warning'); }
      finally { setParsingWf(false); }

    }

    setShowAdd(true);

  }



  function resetForm() {

    setEditId(null);

    setShowAdd(false);

    setForm({ name: '', description: '', long_description: '', category: DEFAULT_CATEGORY, app_type: 'comfyui', cover_image: '', cover_video: '', workflow_file: '', runninghub_workflow_id: '', runninghub_node_info: '', sort_order: 0, is_published: true });

    setCoverFile(null);

    setCoverVideoFile(null);

    setCoverPreview('');

    setCoverVideoPreview('');

    setWorkflowFile(null); setWfParseError('');

    setWfNodes([]);

    setExposedIds([]);

  }



  async function updateApp() {

    if (!form.name.trim()) { toast('请填写应用名称', 'warning'); return; }
    if (form.app_type === 'runninghub' && form.runninghub_node_info && form.runninghub_node_info.trim()) {
      try { JSON.parse(form.runninghub_node_info); } catch (e) { toast('RunningHub \u8282\u70b9\u4fe1\u606f\u4e0d\u662f\u6709\u6548\u7684 JSON', 'error'); return; }
    }

    try {

      setUploading(true);

      const cover = await uploadCover();

      const coverVid = await uploadCoverVideo();

      const wf = await uploadWorkflow();

      const editWfPath = wf || form.workflow_file;
      let editWorkflowConfig = null;
      if (form.app_type !== 'runninghub' && exposedIds.length > 0 && editWfPath) {
        try {
          const cfg = await api('/apps/save-config', {
            method: 'POST',
            body: { workflow_file: editWfPath, exposed_nodes: exposedIds, node_overrides: {} }
          });
          editWorkflowConfig = JSON.stringify(cfg.config);
        } catch (e) { toast('\u5de5\u4f5c\u6d41\u914d\u7f6e\u4fdd\u5b58\u5931\u8d25\uff0c\u5df2\u4e2d\u6b62\u4fdd\u5b58: ' + e.message, 'error'); setUploading(false); return; }
      }

      await api('/apps/' + editId, {

        method: 'PUT',

        body: {

          ...form,

          cover_image: cover || form.cover_image,

          cover_video: coverVid || form.cover_video,

          workflow_file: editWfPath,

          workflow_config: editWorkflowConfig,
          exposed_nodes: exposedIds,
          sort_order: Number(form.sort_order || 0),

          is_published: !!form.is_published,

        }

      });

      toast('已更新', 'success');

      resetForm();

      load();

    } catch(e) { toast(e.message, 'error'); }

    setUploading(false);

  }



  async function uploadCover() {

    if (!coverFile) return null;

    try {

      const d = await apiUpload('/apps/upload/cover', coverFile, { onProgress: setUploadPct });

      return d.url;

    } finally { setUploadPct(null); }

  }



  async function uploadCoverVideo() {

    if (!coverVideoFile) return null;

    try {

      const d = await apiUpload('/apps/upload/cover-video', coverVideoFile, { onProgress: setUploadPct });

      return d.url;

    } finally { setUploadPct(null); }

  }



  async function uploadWorkflow() {

    if (!workflowFile) return null;

    try {

      const d = await apiUpload('/apps/upload/workflow', workflowFile, { onProgress: setUploadPct });

      return d.path;

    } finally { setUploadPct(null); }

  }



  async function createApp() {

    if (!form.name.trim()) { toast('请填写应用名称', 'warning'); return; }

    if (form.app_type === 'comfyui') {

      if (!workflowFile && !form.workflow_file) { toast('请上传工作流 JSON 文件或填写文件路径', 'warning'); return; }

    } else {

      if (!form.runninghub_workflow_id.trim()) { toast('请填写 RunningHub Workflow ID', 'warning'); return; }
      if (form.runninghub_node_info && form.runninghub_node_info.trim()) {
        try { JSON.parse(form.runninghub_node_info); } catch (e) { toast('RunningHub \u8282\u70b9\u4fe1\u606f\u4e0d\u662f\u6709\u6548\u7684 JSON', 'error'); return; }
      }

    }

    try {

      setUploading(true);

      const cover = await uploadCover();

      const coverVid = await uploadCoverVideo();

      const wf = await uploadWorkflow();



      // 用最终工作流路径生成暴露配置并传给后端

      const finalWfPath = form.app_type === 'runninghub' ? '' : (wf || form.workflow_file);

      let workflowConfig = null;

      if (finalWfPath) {

        try {

          const cfg = await api('/apps/save-config', {

            method: 'POST',

            body: { workflow_file: finalWfPath, exposed_nodes: exposedIds, node_overrides: {} }

          });

          workflowConfig = JSON.stringify(cfg.config);

        } catch (e) { toast('\u5de5\u4f5c\u6d41\u914d\u7f6e\u4fdd\u5b58\u5931\u8d25\uff0c\u5df2\u4e2d\u6b62\u63d0\u4ea4: ' + e.message, 'error'); setUploading(false); return; }

      }



      await api('/apps', {

        method:'POST',

        body: {

          ...form,

          cover_image: cover || form.cover_image,

          cover_video: coverVid || form.cover_video,

          workflow_file: finalWfPath,

          workflow_config: workflowConfig,
          exposed_nodes: exposedIds,

          sort_order: Number(form.sort_order || 0),

          is_published: !!form.is_published,

        }

      });

      toast('应用已添加','success');

      setShowAdd(false);

      setForm({ name: '', description: '', long_description: '', category: DEFAULT_CATEGORY, app_type: 'comfyui', cover_image: '', cover_video: '', workflow_file: '', runninghub_workflow_id: '', runninghub_node_info: '', sort_order: 0, is_published: true });

      setCoverFile(null);

      setCoverVideoFile(null);

      setWorkflowFile(null); setWfParseError('');

      setWfNodes([]);

      setExposedIds([]);

      load();

    } catch(e){ toast(e.message,'error'); }

    setUploading(false);

  }



  return (

    <div>

      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: 16 }}>

        <h3 style={{ margin:0 }}>应用管理</h3>

        <button className="btn btn-primary" onClick={() => { if (showAdd) resetForm(); else setShowAdd(true); }}>{showAdd ? '收起' : (editId ? '＋ 添加应用' : '＋ 添加应用')}</button>

      </div>



      {showAdd && (

        <div style={{ padding:16, border:'1px solid var(--border)', borderRadius:12, marginBottom: 20, background:'var(--bg-input)' }}>

          <p style={{ fontSize:12, color:'var(--text-secondary)', margin:'0 0 12px' }}><span style={{color:'var(--danger)'}}>*</span> 为必填项</p>



          {/* --- App type switch --- */}

          <div className="form-group">

            <label>应用类型 <span style={{color:'var(--danger)'}}>*</span></label>

            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>

              {[

                { key:'comfyui', icon:'🖥️', title:'ComfyUI 工作流', desc:'本地/局域网 ComfyUI 执行，上传 .json 工作流' },

                { key:'runninghub', icon:'🏃', title:'RunningHub 在线', desc:'RunningHub 云端执行，填 Workflow ID' },

              ].map(t => {

                const sel = form.app_type === t.key;

                return (

                  <div key={t.key} onClick={() => setForm(f => ({ ...f, app_type: t.key }))}

                    style={{

                      position:'relative', cursor:'pointer', padding:'14px 16px', borderRadius:'var(--radius)',

                      border: sel ? '2px solid var(--primary)' : '2px solid var(--border)',

                      background: sel ? 'rgba(139,92,246,0.12)' : 'var(--bg-input)',

                      transition:'all 0.15s',

                    }}>

                    {sel && <span style={{ position:'absolute', top:8, right:10, color:'var(--primary)', fontWeight:700 }}>✓</span>}

                    <div style={{ fontSize:15, fontWeight:600, color: sel ? 'var(--primary)' : 'var(--text-primary)' }}>{t.icon} {t.title}</div>

                    <div style={{ fontSize:12, color:'var(--text-secondary)', marginTop:4 }}>{t.desc}</div>

                  </div>

                );

              })}

            </div>

          </div>



          {/* --- Shared fields --- */}

          <div className="form-group"><label>名称 <span style={{color:'var(--danger)'}}>*</span></label><input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></div>

          <div className="form-group"><label>描述</label><input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></div>

          <div className="form-group"><label>长描述</label><textarea rows={4} value={form.long_description} onChange={e => setForm(f => ({ ...f, long_description: e.target.value }))} /></div>



          {/* 动态分类选择器 */}

          <div style={{ marginBottom: 16 }}>

            <label style={{ display: 'block', fontWeight: 600, fontSize: 13, marginBottom: 8 }}>所属分类 (可多选)</label>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>

              {catList.map(c => {

                const catName = c.name || c;

                const currentCats = form.category ? form.category.split(',').map(s => s.trim()) : [];

                const isChecked = currentCats.includes(catName);

                return (

                  <label key={c.id || catName}

                    style={{

                      display: 'flex', alignItems: 'center', gap: '4px',

                      background: isChecked ? 'rgba(139,92,246,0.22)' : 'var(--bg-input)',

                      border: isChecked ? '2px solid var(--primary)' : '2px solid var(--border)',

                      boxShadow: isChecked ? '0 0 0 1px rgba(139,92,246,0.35)' : 'none',

                      padding: '6px 12px', borderRadius: '20px', cursor: 'pointer', fontSize: '13px',

                      transition: 'border-color 0.15s, background 0.15s, box-shadow 0.15s'

                    }}>

                    <input type="checkbox" checked={isChecked} style={{ display: 'none' }}

                      onChange={(e) => {

                        let newCats = [...currentCats];

                        if (e.target.checked) { newCats.push(catName); }

                        else { newCats = newCats.filter(name => name !== catName); }

                        setForm(f => ({ ...f, category: newCats.join(', ') }));

                      }} />

                    <span style={{ opacity: 0.8 }}>{c.icon || '🏷️'}</span>

                    <span style={{ color: isChecked ? 'var(--primary)' : 'var(--text-primary)', fontWeight: isChecked ? 600 : 400 }}>{catName}</span>

                    <span style={{ color: 'var(--primary)', marginLeft: 2, opacity: isChecked ? 1 : 0, transition: 'opacity 0.15s' }}>{'\u2713'}</span>

                  </label>

                );

              })}

              {catList.length === 0 && <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>暂无分类，请先在"分类管理"中添加</span>}

            </div>

          </div>



          <div className="form-group"><label>{'\u6392\u5e8f'}</label><input type="number" value={form.sort_order} onChange={e => setForm(f => ({ ...f, sort_order: e.target.value }))} /></div>



          <div className="form-group">

            <label>{'\u5c01\u9762\u56fe'}</label>

            <div

              className="glass-upload-zone"

              style={{ minHeight: 180, display:'flex', alignItems:'center', justifyContent:'center', padding:16, cursor:'pointer', overflow:'hidden', position:'relative' }}

              onClick={() => document.getElementById('adminCoverInput')?.click()}

              onDragOver={e => { e.preventDefault(); e.stopPropagation(); }}

              onDrop={e => { e.preventDefault(); e.stopPropagation(); const file = Array.from(e.dataTransfer.files || []).find(f => f.type.startsWith('image/')); if (file) setCoverImageFile(file); }}

            >

              {coverPreview || form.cover_image ? (

                <img src={coverPreview || normalizeAdminMediaUrl(form.cover_image)} alt="cover preview" style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover' }} />

              ) : (

                <div style={{ textAlign:'center', color:'var(--text-secondary)' }}>

                  <div style={{ fontSize:32 }}>{'\uD83D\uDDBC\uFE0F'}</div>

                  <div style={{ fontSize:13, marginTop:6 }}>{'\u62d6\u62fd\u5c01\u9762\u56fe\u5230\u8fd9\u91cc\uff0c\u6216\u70b9\u51fb\u9009\u62e9'}</div>

                  <div style={{ fontSize:11, marginTop:4 }}>{'\u652f\u6301 JPG\u3001PNG\u3001WebP\uff0c\u2264 10MB'}</div>

                </div>

              )}

              {(coverPreview || form.cover_image) && (

                <button type="button" onClick={e => { e.stopPropagation(); setCoverImageFile(null); setForm(f => ({ ...f, cover_image:'' })); }}

                  style={{ position:'absolute', top:8, right:8, width:28, height:28, borderRadius:'50%', border:'none', background:'rgba(0,0,0,0.70)', color:'#fff', cursor:'pointer' }}>{'\u00d7'}</button>

              )}

            </div>

            <input id="adminCoverInput" type="file" accept="image/*" hidden onChange={e => setCoverImageFile(e.target.files?.[0] || null)} />

          </div>

          <div className="form-group"><label>{'\u5c01\u9762\u56fe\u8def\u5f84\uff08\u53ef\u9009\uff09'}</label><input value={form.cover_image} onChange={e => { const v = e.target.value; setForm(f => ({ ...f, cover_image: v })); setCoverPreview(normalizeAdminMediaUrl(v)); }} placeholder="/uploads/covers/xxx.png" /></div>



          <div className="form-group">

            <label>{'\u60ac\u505c\u9884\u89c8\uff08\u89c6\u9891/GIF\uff0c\u53ef\u9009\uff09'}</label>

            <div

              className="glass-upload-zone"

              style={{ minHeight: 180, display:'flex', alignItems:'center', justifyContent:'center', padding:16, cursor:'pointer', overflow:'hidden', position:'relative' }}

              onClick={() => document.getElementById('adminCoverVideoInput')?.click()}

              onDragOver={e => { e.preventDefault(); e.stopPropagation(); }}

              onDrop={e => { e.preventDefault(); e.stopPropagation(); const file = Array.from(e.dataTransfer.files || []).find(f => f.type.startsWith('video/') || f.type === 'image/gif'); if (file) setCoverHoverFile(file); }}

            >

              {coverVideoPreview || form.cover_video ? (

                (coverVideoPreview || form.cover_video).toLowerCase().endsWith('.gif') ? (

                  <img src={coverVideoPreview || normalizeAdminMediaUrl(form.cover_video)} alt="hover preview" style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover' }} />

                ) : (

                  <video src={coverVideoPreview || normalizeAdminMediaUrl(form.cover_video)} controls muted loop style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover' }} />

                )

              ) : (

                <div style={{ textAlign:'center', color:'var(--text-secondary)' }}>

                  <div style={{ fontSize:32 }}>{'\uD83C\uDFAC'}</div>

                  <div style={{ fontSize:13, marginTop:6 }}>{'\u62d6\u62fd\u5c01\u9762\u89c6\u9891/GIF\u5230\u8fd9\u91cc'}</div>

                  <div style={{ fontSize:11, marginTop:4 }}>{'\u7528\u6237\u9f20\u6807\u60ac\u505c\u65f6\u64ad\u653e\uff0c\u4e0d\u4f20\u5219\u59cb\u7ec8\u663e\u793a\u5c01\u9762\u56fe\uff0c\u2264 50MB'}</div>

                </div>

              )}

              {(coverVideoPreview || form.cover_video) && (

                <button type="button" onClick={e => { e.stopPropagation(); setCoverHoverFile(null); setForm(f => ({ ...f, cover_video:'' })); }}

                  style={{ position:'absolute', top:8, right:8, width:28, height:28, borderRadius:'50%', border:'none', background:'rgba(0,0,0,0.70)', color:'#fff', cursor:'pointer' }}>{'\u00d7'}</button>

              )}

            </div>

            <input id="adminCoverVideoInput" type="file" accept="video/*,image/gif" hidden onChange={e => setCoverHoverFile(e.target.files?.[0] || null)} />

          </div>

          <div className="form-group"><label>{'\u60ac\u505c\u89c6\u9891\u8def\u5f84\uff08\u53ef\u9009\uff09'}</label><input value={form.cover_video} onChange={e => { const v = e.target.value; setForm(f => ({ ...f, cover_video: v })); setCoverVideoPreview(normalizeAdminMediaUrl(v)); }} placeholder="/uploads/covers/vid-xxx.mp4" /></div>



          {/* --- ComfyUI-specific fields --- */}

          {form.app_type === 'comfyui' && (

            <>

              <div className="form-group"><label>工作流 JSON <span style={{color:'var(--danger)'}}>*</span></label>

                <div className="glass-upload-zone"

                  onClick={() => document.getElementById('adminWfInput')?.click()}

                  onDragOver={e => { e.preventDefault(); e.stopPropagation(); }}

                  onDrop={e => {

                    e.preventDefault(); e.stopPropagation();

                    const file = Array.from(e.dataTransfer.files || []).find(f => f.name.toLowerCase().endsWith('.json'));

                    if (file) handleWorkflowFile(file);

                    else toast('请拖入 .json 工作流文件', 'warning');

                  }}

                  style={{ minHeight:110, display:'flex', alignItems:'center', justifyContent:'center', padding:16, cursor:'pointer', position:'relative', textAlign:'center' }}

                >

                  {parsingWf ? (

                    <div style={{ color:'var(--text-secondary)' }}>⏳ 解析中...</div>

                  ) : workflowFile || form.workflow_file ? (

                    <div>

                      <div style={{ fontSize:24 }}>📄</div>

                      <div style={{ fontSize:13, marginTop:4, wordBreak:'break-all' }}>{workflowFile ? workflowFile.name : form.workflow_file.split('/').pop()}</div>

                      {wfNodes.length > 0 && <div style={{ fontSize:11, color:'var(--text-secondary)', marginTop:2 }}>{wfNodes.length} 个节点 · 已选 {exposedIds.length}</div>}

                      {wfParseError && (

                        <div style={{ marginTop:6 }}>

                          <div style={{ fontSize:12, color:'var(--danger)' }}>解析失败：{wfParseError}</div>

                          <button type="button" className="btn btn-sm" style={{ marginTop:4 }}

                            onClick={e => { e.stopPropagation(); handleWorkflowFile(workflowFile); }}>重试解析</button>

                        </div>

                      )}

                      <button type="button" onClick={e => { e.stopPropagation(); setWorkflowFile(null); setWfNodes([]); setExposedIds([]); setWfParseError(''); setForm(f => ({ ...f, workflow_file:'' })); }}

                        style={{ position:'absolute', top:8, right:8, width:28, height:28, borderRadius:'50%', border:'none', background:'rgba(0,0,0,0.70)', color:'#fff', cursor:'pointer' }}>{'\u00d7'}</button>

                    </div>

                  ) : (

                    <div style={{ color:'var(--text-secondary)' }}>

                      <div style={{ fontSize:28 }}>📄</div>

                      <div style={{ fontSize:13, marginTop:6 }}>{'拖拽 .json 工作流到这里，或点击选择'}</div>

                      <div style={{ fontSize:11, marginTop:4 }}>{'选择后自动解析节点，保存时才上传，≤ 5MB'}</div>

                    </div>

                  )}

                </div>

                <input id="adminWfInput" type="file" accept="application/json,.json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) handleWorkflowFile(f); e.target.value = ''; }} />

              </div>



              {/* 节点暴露配置 */}

              {wfNodes.length > 0 && (

                <div className="form-group" style={{ border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:12 }}>

                  {(() => {

                    const exposable = wfNodes.filter(n => n.control && !['internal','api_key'].includes(n.control.type));

                    const selMode = exposedIds.length === 0 ? 'none' : (exposedIds.length >= exposable.length ? 'all' : 'partial');

                    return (

                      <label style={{ fontWeight:600, marginBottom:8, display:'block' }}>

                        {'🔧 选择暴露的节点'}（<button type="button" className="btn btn-sm" style={{padding:'2px 8px',fontSize:11}}

                          onClick={() => setExposedIds(selMode === 'all' ? [] : exposable.map(n => n.nodeId))}

                          >{selMode === 'all' ? '全部取消' : (selMode === 'partial' ? '全选可用（已选部分）' : '全选可用')}</button>）

                        <span style={{ fontWeight:400, fontSize:11, color:'var(--text-secondary)', marginLeft:8 }}>

                          总节点 {wfNodes.length} · 可暴露 {exposable.length} · 已选 {exposedIds.length}

                        </span>

                      </label>

                    );

                  })()}

                  <div style={{ maxHeight:'clamp(280px, 60vh, 600px)', overflowY:'auto', fontSize:12 }}>

                    {wfNodes.map(n => {

                      const ctrlType = n.control?.type || 'internal';

                      const typeLabel = { image_upload:'🖼️ 图片', video_upload:'🎬 视频', text_input:'📝 文本', number_input:'🔢 数字', select:'📋 选择', toggle:'🔘 开关', model_select:'🤖 模型', seed:'🎲 种子', internal:'⚙️ 内部', internal_image:'🖼️ 内图', api_key:'🔑 API' }[ctrlType] || `📦 ${ctrlType}`;

                      const canExpose = n.control && !['internal','api_key'].includes(n.control.type);

                      return (

                        <label key={n.nodeId} style={{ display:'flex', alignItems:'center', gap:8, padding:'4px 0', cursor: canExpose ? 'pointer' : 'default', opacity: canExpose ? 1 : 0.5, borderBottom:'1px solid var(--border)' }}>

                          <input type="checkbox" checked={exposedIds.includes(n.nodeId)} disabled={!canExpose}

                            onChange={e => setExposedIds(prev => e.target.checked ? [...prev, n.nodeId] : prev.filter(id => id !== n.nodeId))} />

                          <span style={{ color:'var(--primary)', minWidth:32, fontWeight:600 }}>#{n.nodeId}</span>

                          <span style={{ minWidth:80 }}>{typeLabel}</span>

                          <span style={{ color:'var(--text-secondary)', flex:1 }}>{n.title || n.classType}</span>

                          <span style={{ color:'var(--text-secondary)', opacity:0.7, fontSize:11 }}>{n.classType}</span>

                        </label>

                      );

                    })}

                  </div>

                </div>

              )}

            </>

          )}



          {/* --- RunningHub-specific fields --- */}

          {form.app_type === 'runninghub' && (

            <>

              <div className="form-group"><label>Workflow ID <span style={{color:'var(--danger)'}}>*</span></label><input value={form.runninghub_workflow_id} onChange={e => setForm(f => ({ ...f, runninghub_workflow_id: e.target.value }))} placeholder="仅填数字 ID，如 2057308551613337602" /></div>

              <div className="form-group"><label>节点参数（JSON，可选）</label>

                <div style={{display:'flex',gap:8}}>

                  <textarea rows={4} value={form.runninghub_node_info} onChange={e => setForm(f => ({ ...f, runninghub_node_info: e.target.value }))}

                    placeholder='[{"nodeId":"5","fieldName":"lora_name","fieldValue":"model.safetensors"},{"nodeId":"4","fieldName":"ckpt_name","fieldValue":"checkpoint.safetensors"}]'

                    style={{ fontFamily:'monospace', fontSize:12, flex:1 }} />

                  <button type="button" className="btn btn-sm" style={{alignSelf:'flex-start',whiteSpace:'nowrap'}}

                    onClick={() => {

                      const raw = prompt('粘贴 RunningHub 请求示例（支持完整 Python 代码或纯 JSON）：');

                      if (!raw) return;

                      try {

                        let nodes = [];

                        let wfId = '';



                        // 检测是否为 Python 代码 → 提取 payload 块

                        if (/(?:import\s|def\s|payload\s*=)/.test(raw)) {

                          // 提取 url 中的 workflow ID

                          const urlMatch = raw.match(/run\/ai-app\/(\d+)/);

                          if (urlMatch) wfId = urlMatch[1];



                          // 用括号深度匹配提取 payload = { ... } 块

                          const payloadStart = raw.search(/payload\s*=\s*\{/);

                          if (payloadStart >= 0) {

                            let depth = 0, start = -1, end = -1;

                            for (let i = raw.indexOf('{', payloadStart); i < raw.length; i++) {

                              if (raw[i] === '{') { if (depth === 0) start = i; depth++; }

                              else if (raw[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }

                            }

                            if (start >= 0 && end > start) {

                              const payloadJson = raw.slice(start, end);

                              const payload = JSON.parse(payloadJson);

                              nodes = payload.nodeInfoList || [];

                            }

                          }

                        } else {

                          // 纯 JSON

                          const parsed = JSON.parse(raw);

                          nodes = Array.isArray(parsed) ? parsed : (parsed.nodeInfoList || []);

                        }



                        if (nodes.length === 0) { toast('未找到 nodeInfoList', 'warning'); return; }



                        const update = { runninghub_node_info: JSON.stringify(nodes, null, 2) };

                        if (wfId) update.runninghub_workflow_id = wfId;

                        setForm(f => ({ ...f, ...update }));



                        const extras = wfId ? ` + Workflow ID ${wfId}` : '';

                        toast(`✅ 已导入 ${nodes.length} 个节点参数${extras}`, 'success');

                      } catch { toast('解析失败，请检查内容是否为有效的 RunningHub 请求示例', 'error'); }

                    }}

                  >📥 粘贴导入</button>

                </div>

                <div className="hint" style={{fontSize:11,marginTop:4}}>💡 image 节点由上传组件自动处理，无需填写。其他节点（lora_name、ckpt_name、seed 等）在此定义，用户可在应用页编辑。可直接粘贴 RunningHub 请求示例 JSON 自动导入。</div>

              </div>

            </>

          )}



          <label style={{ display:'flex', alignItems:'center', gap:8, marginBottom: 16 }}>

            <input type="checkbox" checked={!!form.is_published} onChange={e => setForm(f => ({ ...f, is_published: e.target.checked }))} /> 上架

          </label>

          <button className="btn btn-primary" onClick={editId ? updateApp : createApp} disabled={uploading}>{uploading ? (uploadPct != null ? `上传中 ${uploadPct}%` : '提交中...') : (editId ? '保存应用' : '创建应用')}</button>

        </div>

      )}



      <table className="glass-table" style={{ borderRadius:12, overflow:'hidden' }}><thead><tr><th style={{ width:30 }}></th><th>ID</th><th>名称</th><th>类型</th><th>分类</th><th>状态</th><th>使用次数</th><th>操作</th></tr></thead>

        <tbody>{apps.map(a => (

          <tr key={a.id}
            draggable
            onDragStart={() => setDragId(a.id)}
            onDragOver={e => { e.preventDefault(); if (dragOverId !== a.id) setDragOverId(a.id); }}
            onDragLeave={() => { if (dragOverId === a.id) setDragOverId(null); }}
            onDragEnd={() => { setDragId(null); setDragOverId(null); }}
            onDrop={async e => {
              e.preventDefault();
              const from = dragId; const to = a.id; setDragId(null); setDragOverId(null);
              if (from == null || from === to) return;
              const ids = apps.map(x => x.id);
              const fromIdx = ids.indexOf(from); const toIdx = ids.indexOf(to);
              if (fromIdx < 0 || toIdx < 0) return;
              const next = ids.slice();
              next.splice(fromIdx, 1);
              next.splice(toIdx, 0, from);
              const reordered = next.map(id => apps.find(x => x.id === id));
              setApps(reordered);
              try { await updateAppOrder(next); toast('✅ 排序已保存'); }
              catch (err) { toast(err.message || '保存失败', 'error'); load(); }
            }}
            style={{
              cursor: 'grab',
              background: dragOverId === a.id && dragId !== a.id ? 'rgba(108,92,231,0.18)' : (dragId === a.id ? 'rgba(108,92,231,0.08)' : undefined),
              opacity: dragId === a.id ? 0.5 : 1,
              transition: 'background 0.12s',
            }}
          >
            <td style={{ textAlign:'center', color:'rgba(255,255,255,0.35)', fontSize:14, userSelect:'none' }}>⋮⋮</td>
            <td>{a.id}</td><td>{a.name}</td>

            <td><span style={{ fontSize:12, padding:'1px 6px', borderRadius:4, background:a.app_type==='runninghub'?'rgba(250,204,21,0.15)':'rgba(108,92,231,0.1)', color:a.app_type==='runninghub'?'var(--warning)':'var(--primary)' }}>{a.app_type==='runninghub'?'🏃 RunningHub':'🖥️ ComfyUI'}</span></td>

            <td>{a.category}</td>

            <td><span className={`status-badge ${a.is_published ? 'status-completed' : ''}`}>{a.is_published ? '已上架' : '已下架'}</span></td>

            <td>{a.usage_count}</td>

            <td><div style={{ display:'flex', gap:8 }}><button className="btn btn-sm" onClick={() => startEdit(a)}>✏️ 编辑</button><button className="btn btn-sm" style={{ color:'#ef4444', background:'rgba(239, 68, 68, 0.1)' }} onClick={() => delApp(a.id)}>删除</button></div></td>

          </tr>

        ))}</tbody>

      </table>

    </div>

  );

}



function UsersTab({ toast }) {

  const [users, setUsers] = useState([]);

  const [detailUser, setDetailUser] = useState(null);  // 详情弹窗

  const [detailStats, setDetailStats] = useState(null);

  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => { load(); }, []);

  async function load() { try { const d = await api('/admin/users'); setUsers(d.users||[]); } catch(e){ toast(e.message,'error'); } }



  async function openDetail(u) {

    setDetailUser(u);

    setDetailStats(null);

    setLoadingDetail(true);

    try {

      const d = await api('/admin/users/' + u.id + '/stats');

      setDetailStats(d);

    } catch (e) { toast(e.message, 'error'); }

    finally { setLoadingDetail(false); }

  }



  async function changeRole(userId, newRole) {

    try {

      await api('/admin/users/' + userId + '/role', { method: 'PUT', body: { role: newRole } });

      toast('角色已更新', 'success');

      load();

      // 更新弹窗中的角色

      setDetailUser(u => u ? { ...u, role: newRole } : null);

    } catch (e) { toast(e.message, 'error'); }

  }



  return (

    <>

    <table className="glass-table" style={{ borderRadius:12, overflow:'hidden' }}><thead><tr><th>UID</th><th>昵称</th><th>用户名</th><th>邮箱</th><th>角色</th><th>注册时间</th><th>操作</th></tr></thead>

      <tbody>{users.map(u => (

        <tr key={u.id}><td>{u.user_uid}</td><td>{u.nickname}</td><td>{u.username}</td><td>{u.email}</td>

          <td><span style={{ padding:'2px 8px', borderRadius:4, fontSize:12, background: u.role==='admin'?'rgba(250,204,21,0.15)':'rgba(108,92,231,0.1)', color: u.role==='admin'?'var(--warning)':'var(--primary)' }}>{u.role==='admin'?'管理员':'用户'}</span></td>

          <td>{formatDate(u.created_at)}</td>

          <td><button className="btn btn-sm btn-primary" onClick={() => openDetail(u)}>📋 详情</button></td></tr>

      ))}</tbody>

    </table>



    {/* 用户详情弹窗 */}

    {detailUser && (

      <div style={{ position:'fixed', inset:0, zIndex:9999, background:'rgba(0,0,0,0.6)', display:'flex', alignItems:'center', justifyContent:'center' }}

        onClick={e => { if (e.target === e.currentTarget) setDetailUser(null); }}>

        <div className="glass-info-card" style={{ maxWidth:560, width:'90%', maxHeight:'80vh', overflowY:'auto' }}>

          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>

            <h3 style={{ margin:0 }}>👤 {detailUser.nickname || detailUser.username}</h3>

            <button className="btn btn-sm" onClick={() => setDetailUser(null)}>✕</button>

          </div>



          {/* 基本信息 */}

          <div style={{ marginBottom:16, padding:12, background:'var(--bg-input)', borderRadius:8, fontSize:13 }}>

            <div style={{ marginBottom:4 }}><strong>UID:</strong> {detailUser.user_uid || '-'}</div>

            <div style={{ marginBottom:4 }}><strong>用户名:</strong> {detailUser.username}</div>

            <div style={{ marginBottom:4 }}><strong>邮箱:</strong> {detailUser.email || '-'}</div>

            <div><strong>注册时间:</strong> {formatDate(detailUser.created_at)}</div>

          </div>



          {/* 角色切换 */}

          <div style={{ marginBottom:16 }}>

            <label style={{ fontWeight:600, fontSize:13, display:'block', marginBottom:6 }}>角色</label>

            <div style={{ display:'flex', gap:10 }}>
              {[{ key:'user', label:'\u7528\u6237', icon:'\uD83D\uDC64', color:'#6c5ce7' },
                { key:'admin', label:'\u7ba1\u7406\u5458', icon:'\u2699\uFE0F', color:'#facc15' }].map(opt => {
                const active = detailUser.role === opt.key;
                return (
                  <button key={opt.key} type="button" onClick={() => changeRole(detailUser.id, opt.key)}
                    style={{
                      flex:1,
                      padding:'10px 14px',
                      borderRadius:10,
                      fontSize:13,
                      fontWeight:600,
                      cursor:'pointer',
                      transition:'all 0.2s',
                      border: active ? `1px solid ${opt.color}` : '1px solid rgba(255,255,255,0.15)',
                      background: active ? `${opt.color}26` : 'rgba(255,255,255,0.05)',
                      color: active ? opt.color : 'rgba(255,255,255,0.85)',
                      boxShadow: active ? `0 0 0 2px ${opt.color}33` : 'none'
                    }}>
                    <span style={{ marginRight:6 }}>{opt.icon}</span>{opt.label}
                  </button>
                );
              })}
            </div>

          </div>



          {/* 使用统计 */}

          <div style={{ marginBottom:16 }}>

            <label style={{ fontWeight:600, fontSize:13, display:'block', marginBottom:6 }}>使用统计</label>

            {loadingDetail ? (

              <div style={{ textAlign:'center', padding:12, color:'var(--text-secondary)' }}>⏳ 加载中...</div>

            ) : detailStats ? (

              <div style={{ fontSize:13 }}>

                <div style={{ display:'flex', gap:12, marginBottom:12, flexWrap:'wrap' }}>

                  <div style={{ flex:1, minWidth:100, padding:10, background:'var(--bg-input)', borderRadius:6, textAlign:'center' }}>

                    <div style={{ fontSize:24, fontWeight:700, color:'var(--primary)' }}>{detailStats.totalTasks}</div>

                    <div style={{ fontSize:11, color:'var(--text-secondary)' }}>总任务数</div>

                  </div>

                  <div style={{ flex:1, minWidth:100, padding:10, background:'var(--bg-input)', borderRadius:6, textAlign:'center' }}>

                    <div style={{ fontSize:24, fontWeight:700, color:'var(--success)' }}>{detailStats.homeGenCount}</div>

                    <div style={{ fontSize:11, color:'var(--text-secondary)' }}>首页生图</div>

                  </div>

                  <div style={{ flex:1, minWidth:100, padding:10, background:'var(--bg-input)', borderRadius:6, textAlign:'center' }}>

                    <div style={{ fontSize:24, fontWeight:700, color:'var(--warning)' }}>{detailStats.rhCount}</div>

                    <div style={{ fontSize:11, color:'var(--text-secondary)' }}>RunningHub</div>

                  </div>

                </div>

                {detailStats.appUsage.length > 0 && (

                  <div>

                    <div style={{ fontWeight:600, marginBottom:6, fontSize:12 }}>📱 应用使用详情</div>

                    <table style={{ width:'100%', fontSize:12 }}>

                      <thead><tr><th>应用</th><th style={{ textAlign:'right' }}>次数</th></tr></thead>

                      <tbody>

                        {detailStats.appUsage.map((a, i) => (

                          <tr key={i}><td>{a.app_name || '已删除应用'}</td><td style={{ textAlign:'right', fontWeight:600 }}>{a.count}</td></tr>

                        ))}

                      </tbody>

                    </table>

                  </div>

                )}

              </div>

            ) : (

              <div style={{ textAlign:'center', padding:12, color:'var(--text-secondary)' }}>加载失败</div>

            )}

          </div>

        </div>

      </div>

    )}

    </>

  );

}



function ServersTab({ toast }) {

  const [servers, setServers] = useState([]);

  const [name, setName] = useState('');

  const [url, setUrl] = useState('');



  useEffect(() => { load(); }, []);

  async function load() { try { const d = await api('/admin/servers'); setServers(d.servers||[]); } catch(e){ toast(e.message,'error'); } }

  async function add() {

    try { await api('/admin/servers', { method:'POST', body:{ name, url } }); setName(''); setUrl(''); toast('已添加','success'); load(); } catch(e){ toast(e.message,'error'); }

  }

  async function del(id) { try { await api('/admin/servers/'+id, { method:'DELETE' }); toast('已删除','success'); load(); } catch(e){ toast(e.message,'error'); } }



  return (

    <div>

      <div style={{ display:'flex', gap:8, marginBottom:16 }}>

        <input value={name} onChange={e => setName(e.target.value)} placeholder="服务器名称" style={{ flex:1 }} />

        <input value={url} onChange={e => setUrl(e.target.value)} placeholder="http://127.0.0.1:8188" style={{ flex:2 }} />

        <button className="btn btn-primary" onClick={add}>添加</button>

      </div>

      <table className="glass-table" style={{ borderRadius:12, overflow:'hidden' }}><thead><tr><th>ID</th><th>名称</th><th>地址</th><th>操作</th></tr></thead>

        <tbody>{servers.map(s => (

          <tr key={s.id}><td>{s.id}</td><td>{s.name}</td><td>{s.url}</td><td><button className="btn btn-sm" onClick={() => del(s.id)}>删除</button></td></tr>

        ))}</tbody>

      </table>

    </div>

  );

}



function SettingsTab({ settings, toast, onSave }) {

  const [form, setForm] = useState(settings);



  useEffect(() => { setForm(settings); }, [settings]);



  // Fetch RunningHub config for token status display

  useEffect(() => {

    api('/runninghub/config').then(d => {

      if (d.success) setForm(f => ({ ...f, _rhTokenMask: d.data.tokenMask }));

    }).catch(() => {});

  }, []);



  function set(k, v) { setForm(f => ({ ...f, [k]: v })); }



  async function save() {

    const { _rhTokenMask, site_name, comfyui_url, ...cleanForm } = form;

    try { await api('/admin/settings', { method:'PUT', body:{ settings: cleanForm } }); toast('已保存','success'); onSave(); } catch(e){ toast(e.message,'error'); }

  }



  return (

    <div>



      <div className="form-group"><label>{'AI \u804a\u5929\u8df3\u8f6c\u94fe\u63a5'}</label><input value={form.ai_chat_url||'http://10.10.0.4:3000/'} onChange={e => set('ai_chat_url', e.target.value)} placeholder="http://10.10.0.4:3000/" /></div>
      <div className="form-group"><label>ComfyUI 安装路径</label><input value={form.comfyui_models_path||''} onChange={e => set('comfyui_models_path', e.target.value)} placeholder="D:\\ComfyUI" /></div>

      <div className="form-group"><label>开放注册</label><select value={form.allow_registration||'true'} onChange={e => set('allow_registration', e.target.value)}><option value="true">是</option><option value="false">否</option></select></div>

      <hr style={{ borderColor:'var(--border)', margin:'24px 0' }} />

      <h4 style={{ marginBottom:12, color:'var(--primary)' }}>🤖 图片生成 API</h4>

      <div className="form-group"><label>API Key</label><input value={form.gemini_api_key||''} onChange={e => set('gemini_api_key', e.target.value)} /></div>

      <div className="form-group"><label>API URL</label><input value={form.gemini_api_url||''} onChange={e => set('gemini_api_url', e.target.value)} /></div>

      <div className="form-group"><label>Gemini 模型</label><input value={form.gemini_model||'gemini-3.1-flash-image-preview-2k'} onChange={e => set('gemini_model', e.target.value)} /></div>

      <div className="form-group"><label>ChatGPT 模型</label><input value={form.chatgpt_model||'gpt-image-2'} onChange={e => set('chatgpt_model', e.target.value)} /></div>

      <hr style={{ borderColor:'var(--border)', margin:'24px 0' }} />

      <h4 style={{ marginBottom:12 }}>SiliconFlow</h4>

      <div className="form-group"><label>API Key</label><input value={form.siliconflow_api_key||''} onChange={e => set('siliconflow_api_key', e.target.value)} /></div>

      <div className="form-group"><label>模型</label><input value={form.siliconflow_model||''} onChange={e => set('siliconflow_model', e.target.value)} /></div>

      <hr style={{ borderColor:'var(--border)', margin:'24px 0' }} />

      <h4 style={{ marginBottom:12, color:'var(--warning)' }}>🏃 RunningHub API</h4>

      <div className="form-group"><label>API 地址</label><input value={form.runninghub_api_url||'https://www.runninghub.cn'} onChange={e => set('runninghub_api_url', e.target.value)} placeholder="https://www.runninghub.cn" /></div>

      <div className="form-group">

        <label>API Token</label>

        <input type="password" value={form.runninghub_api_token||''} onChange={e => set('runninghub_api_token', e.target.value)} placeholder="RunningHub API Token (32位)" />

        {form._rhTokenMask ? <span style={{ display:'block', marginTop:4, fontSize:12, color:'var(--success)' }}>✅ 已连接 — {form._rhTokenMask}</span> : <span style={{ display:'block', marginTop:4, fontSize:12, color:'var(--text-secondary)' }}>⚠️ 未填写 Token，或已设置环境变量 RUNNINGHUB_API_KEY 优先</span>}

      </div>

      <button className="btn btn-primary" onClick={save}>💾 保存设置</button>

    </div>

  );

}



function CategoriesTab({ toast }) {

  const [categories, setCategories] = useState([]);

  const [catForm, setCatForm] = useState({ id: null, name: '', icon: '🏷️', description: '' });

  const [isCatSubmitting, setIsCatSubmitting] = useState(false);

  const [dragId, setDragId] = useState(null);

  const [dragOverId, setDragOverId] = useState(null);



  useEffect(() => { load(); }, []);



  async function load() {

    try { const d = await fetchCategories(); setCategories(d); } catch (e) { toast(e.message, 'error'); }

  }



  return (

    <div className="animate-fade-in">

      {/* 顶部分类表单 */}

      <div className="glass-panel" style={{ padding: 24, marginBottom: 24, borderRadius: 16 }}>

        <h3 style={{ marginTop: 0, marginBottom: 16 }}>{catForm.id ? '✏️ 编辑分类' : '➕ 新增分类'}</h3>

        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>

          <div style={{ flex: '0 0 80px' }}>

            <label className="form-label">图标(Emoji)</label>

            <EmojiPicker value={catForm.icon} onChange={v => setCatForm(f => ({ ...f, icon: v }))} placeholder="🏷️" />

          </div>

          <div style={{ flex: 1, minWidth: 200 }}>

            <label className="form-label">分类名称 (修改将自动同步至所有应用)</label>

            <input className="form-input" value={catForm.name} onChange={e => setCatForm(f => ({ ...f, name: e.target.value }))} placeholder="例如: AI生图" />

          </div>

          <div style={{ flex: 2, minWidth: 250 }}>

            <label className="form-label">描述</label>

            <input className="form-input" value={catForm.description} onChange={e => setCatForm(f => ({ ...f, description: e.target.value }))} placeholder="一句简短的描述..." />

          </div>

          <div style={{ display: 'flex', gap: 8 }}>

            <button className="btn btn-primary" disabled={isCatSubmitting || !catForm.name}

              onClick={async () => {

                setIsCatSubmitting(true);

                try {

                  if (catForm.id) {

                    await updateCategory(catForm.id, catForm);

                    toast('✅ 分类更新成功, 已同步至相关应用');

                  } else {

                    await addCategory(catForm);

                    toast('✅ 分类添加成功');

                  }

                  setCatForm({ id: null, name: '', icon: '🏷️', description: '' });

                  load();

                } catch (err) {

                  toast(err.message || '操作失败', 'error');

                }

                setIsCatSubmitting(false);

              }}>

              {isCatSubmitting ? '保存中...' : '💾 保存'}

            </button>

            {catForm.id && (

              <button className="btn" onClick={() => setCatForm({ id: null, name: '', icon: '🏷️', description: '' })}>取消</button>

            )}

          </div>

        </div>

      </div>



      {/* 分类列表表格 */}

      <table className="glass-table" style={{ borderRadius: 12, overflow: 'hidden', width: '100%' }}>

        <thead>

          <tr>

            <th style={{ width: 30 }}></th>

            <th style={{ width: 60 }}>图标</th>

            <th>名称</th>

            <th>描述</th>

            <th style={{ width: 150 }}>操作</th>

          </tr>

        </thead>

        <tbody>

          {categories.map(c => (

            <tr key={c.id}
              draggable
              onDragStart={() => setDragId(c.id)}
              onDragOver={e => { e.preventDefault(); if (dragOverId !== c.id) setDragOverId(c.id); }}
              onDragLeave={() => { if (dragOverId === c.id) setDragOverId(null); }}
              onDragEnd={() => { setDragId(null); setDragOverId(null); }}
              onDrop={async e => {
                e.preventDefault();
                const from = dragId; const to = c.id; setDragId(null); setDragOverId(null);
                if (from == null || from === to) return;
                const ids = categories.map(x => x.id);
                const fromIdx = ids.indexOf(from); const toIdx = ids.indexOf(to);
                if (fromIdx < 0 || toIdx < 0) return;
                const next = ids.slice();
                next.splice(fromIdx, 1); next.splice(toIdx, 0, from);
                const reordered = next.map(id => categories.find(x => x.id === id));
                setCategories(reordered);
                try { await updateCategoryOrder(next); toast('✅ 排序已保存'); }
                catch (err) { toast(err.message || '保存失败', 'error'); load(); }
              }}
              style={{
                cursor: 'grab',
                background: dragOverId === c.id && dragId !== c.id ? 'rgba(108,92,231,0.18)' : (dragId === c.id ? 'rgba(108,92,231,0.08)' : undefined),
                opacity: dragId === c.id ? 0.5 : 1,
                transition: 'background 0.12s',
              }}
            >

              <td style={{ textAlign:'center', color:'rgba(255,255,255,0.35)', fontSize:14, userSelect:'none' }}>⋮⋮</td>

              <td style={{ fontSize: '20px', textAlign: 'center' }}>{c.icon || '🏷️'}</td>

              <td style={{ fontWeight: 600 }}>{c.name}</td>

              <td style={{ color: 'var(--text-secondary)', fontSize: 13 }}>{c.description || '-'}</td>

              <td>

                <div style={{ display: 'flex', gap: 8 }}>

                  <button className="btn btn-sm" onClick={() => setCatForm(c)}>✏️ 编辑</button>

                  <button className="btn btn-sm" style={{ color: '#ef4444', background: 'rgba(239, 68, 68, 0.1)' }}

                    onClick={async () => {

                      if (confirm(`确定要删除分类 [${c.name}] 吗？\n删除后，引用了该分类的应用将自动移除此标签。`)) {

                        try {

                          await deleteCategory(c.id);

                          toast('🗑️ 分类已删除');

                          load();

                        } catch (err) { toast(err.message, 'error'); }

                      }

                    }}>删除</button>

                </div>

              </td>

            </tr>

          ))}

          {categories.length === 0 && (

            <tr><td colSpan="4" style={{ textAlign: 'center', padding: 32, color: 'var(--text-secondary)' }}>暂无分类数据</td></tr>

          )}

        </tbody>

      </table>

    </div>

  );

}






function NotificationsTab({ toast }) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ title: '', content: '', type: 'info', is_published: true });
  const [editing, setEditing] = useState(null);

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      const d = await api('/notifications/admin');
      setItems(d.notifications || []);
    } catch (e) { toast(e.message, 'error'); }
  }

  function reset() {
    setEditing(null);
    setForm({ title: '', content: '', type: 'info', is_published: true });
  }

  async function save() {
    if (!form.title.trim() || !form.content.trim()) return toast('\u6807\u9898\u548c\u5185\u5bb9\u4e0d\u80fd\u4e3a\u7a7a', 'warning');
    try {
      if (editing) await api('/notifications/' + editing, { method: 'PUT', body: form });
      else await api('/notifications', { method: 'POST', body: form });
      toast(editing ? '\u901a\u77e5\u5df2\u66f4\u65b0' : '\u901a\u77e5\u5df2\u53d1\u5e03', 'success');
      reset();
      load();
    } catch (e) { toast(e.message, 'error'); }
  }

  async function del(id) {
    if (!confirm('\u786e\u8ba4\u5220\u9664\u8fd9\u6761\u901a\u77e5\uff1f')) return;
    try {
      await api('/notifications/' + id, { method: 'DELETE' });
      toast('\u5df2\u5220\u9664', 'success');
      load();
    } catch (e) { toast(e.message, 'error'); }
  }

  function edit(item) {
    setEditing(item.id);
    setForm({ title: item.title || '', content: item.content || '', type: item.type || 'info', is_published: !!item.is_published });
  }

  return (
    <div className="glass-card-fallback" style={{ padding: 24 }}>
      <h3 style={{ marginTop: 0 }}>{'\uD83D\uDD14 \u901a\u77e5\u7ba1\u7406'}</h3>
      <div style={{ display:'grid', gridTemplateColumns:'minmax(280px, 420px) 1fr', gap:24, alignItems:'start' }}>
        <div style={{ padding:20, border:'1px solid rgba(255,255,255,0.08)', borderRadius:16, background:'rgba(255,255,255,0.04)' }}>
          <div className="form-group"><label>{'\u6807\u9898'}</label><input value={form.title} onChange={e => setForm(f => ({ ...f, title:e.target.value }))} placeholder={'\u4f8b\u5982\uff1a\u7cfb\u7edf\u7ef4\u62a4\u901a\u77e5'} /></div>
          <div className="form-group"><label>{'\u5185\u5bb9'}</label><textarea rows={7} value={form.content} onChange={e => setForm(f => ({ ...f, content:e.target.value }))} placeholder={'\u8f93\u5165\u901a\u77e5\u6b63\u6587\uff0c\u652f\u6301\u6362\u884c'} /></div>
          <div className="form-group"><label>{'\u7c7b\u578b'}</label><select value={form.type} onChange={e => setForm(f => ({ ...f, type:e.target.value }))}>
            <option value="info">{'\u666e\u901a'}</option><option value="success">{'\u6210\u529f'}</option><option value="warning">{'\u8b66\u544a'}</option><option value="error">{'\u9519\u8bef'}</option>
          </select></div>
          <label style={{ display:'flex', alignItems:'center', gap:8, margin:'12px 0 18px', color:'var(--text-secondary)' }}><input type="checkbox" checked={form.is_published} onChange={e => setForm(f => ({ ...f, is_published:e.target.checked }))} /> {'\u7acb\u5373\u53d1\u5e03'}</label>
          <div style={{ display:'flex', gap:10 }}>
            <button className="btn btn-primary" onClick={save}>{editing ? '\u66f4\u65b0\u901a\u77e5' : '\u53d1\u5e03\u901a\u77e5'}</button>
            {editing && <button className="btn" onClick={reset}>{'\u53d6\u6d88\u7f16\u8f91'}</button>}
          </div>
        </div>

        <div className="table-wrap glass-table" style={{ padding:4, minHeight:320 }}>
          <table><thead><tr><th style={{ width:'30%' }}>{'\u6807\u9898'}</th><th style={{ width:60 }}>{'\u7c7b\u578b'}</th><th style={{ width:70 }}>{'\u72b6\u6001'}</th><th style={{ width:100 }}>{'\u65f6\u95f4'}</th><th style={{ width:150 }}>{'\u64cd\u4f5c'}</th></tr></thead><tbody>
            {items.length === 0 ? <tr><td colSpan={5}><div className="empty"><div style={{ fontSize:42 }}>{'\uD83D\uDCEC'}</div><h4>{'\u6682\u65e0\u901a\u77e5'}</h4></div></td></tr> : items.map(item => (
              <tr key={item.id}>
                <td><div style={{ fontWeight:600 }}>{item.title}</div><div style={{ fontSize:12, color:'var(--text-secondary)', maxWidth:360, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{item.content}</div></td>
                <td>{item.type}</td>
                <td style={{ whiteSpace:'nowrap', textAlign:'center', fontSize:13 }}>{item.is_published ? '\u5df2\u53d1\u5e03' : '\u8349\u7a3f'}</td>
                <td style={{ fontSize:12, color:'var(--text-secondary)', whiteSpace:'nowrap' }}>{formatDate(item.created_at)}</td>
                                <td><div style={{ display:'flex', gap:8 }}><button className="btn btn-sm" onClick={() => edit(item)}>{'✏️ 编辑'}</button><button className="btn btn-sm" style={{ color:'#ef4444', background:'rgba(239, 68, 68, 0.1)' }} onClick={() => del(item.id)}>{'删除'}</button></div></td>
              </tr>
            ))}
          </tbody></table>
        </div>
      </div>
    </div>
  );
}
