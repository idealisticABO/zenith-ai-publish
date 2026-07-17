import { useState, useEffect, useContext, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AuthContext, ToastContext } from '../app';
import { api } from '../api';
import ModelViewer, { isModelFile } from '../components/ModelViewer';
import '../components/glass.css';

export default function AppDetail() {
  const { slug } = useParams();
  const { user } = useContext(AuthContext);
  const toast = useContext(ToastContext);
  const nav = useNavigate();
  const [app, setApp] = useState(null);
  const [cfg, setCfg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [servers, setServers] = useState([]);
  const [serverId, setServerId] = useState('');
  const [status, setStatus] = useState({ text: '', type: '' });
  const [results, setResults] = useState({ images: [], text: [] });
  const [submitting, setSubmitting] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState(null);
  const [progressInfo, setProgressInfo] = useState(null);
  // RunningHub state
  const [rhFiles, setRhFiles] = useState([]);
  const [rhTaskId, setRhTaskId] = useState(null);
  const [rhStatus, setRhStatus] = useState({ text: '', type: '' });
  const [rhResults, setRhResults] = useState([]);
  const [rhPollCount, setRhPollCount] = useState(0);
  const [rhNodeFields, setRhNodeFields] = useState([]);
  const [previewImage, setPreviewImage] = useState(null);  // 大图预览
  const [rhCollapsed, setRhCollapsed] = useState(false);  // RunningHub 结果折叠
  const [cfCollapsed, setCfCollapsed] = useState(false);  // ComfyUI 结果折叠
  const rhTimerRef = useRef(null);
  const rhFormRef = useRef(null);
  const formRef = useRef(null);

  useEffect(() => { loadApp(); loadServers(); }, [slug]);

  useEffect(() => {
    if (!activeTaskId) return;
    let alive = true;
    let done = false;
    const tick = async () => {
      if (!alive || done) return;
      try {
        const d = await api(`/tasks/${activeTaskId}/progress`);
        if (!alive || done) return;
        setProgressInfo(d);
        if (d.status === 'queued') {
          setStatus({ text: `⏳ 排队等待：第 ${d.position} / ${d.total} 位（前方 ${d.tasks_ahead} 个）`, type: 'loading' });
        } else if (d.status === 'running') {
          setStatus({ text: `🎨 生成中${d.progress > 0 ? `（${Math.round(d.progress)}%）` : ''}`, type: 'loading' });
        } else if (d.status === 'completed') {
          // ComfyUI done — poll DB for results
          setStatus({ text: '📦 正在获取结果...', type: 'loading' });
          for (let i = 0; i < 120 && alive; i++) {
            await new Promise(r => setTimeout(r, 1000));
            if (!alive || done) return;
            try {
              const td = await api(`/tasks/${activeTaskId}`);
              const t = td.task;
              if (t.status === 'completed') {
                setStatus({ text: '✅ 生成完成！', type: 'success' });
                setResults({ images: t.result_images || [], text: t.result_text || [] });
                setSubmitting(false);
                setActiveTaskId(null);
                done = true;
                return;
              }
              if (t.status === 'failed') {
                setStatus({ text: `❌ 生成失败: ${t.error_message || '未知错误'}`, type: 'error' });
                setSubmitting(false);
                setActiveTaskId(null);
                done = true;
                return;
              }
            } catch(_) {}
          }
          if (!done) {
            setStatus({ text: '⏰ 等待结果超时，请到"我的任务"查看', type: 'error' });
            setSubmitting(false);
            setActiveTaskId(null);
            done = true;
          }
        }
      } catch (_) {}
    };
    tick();
    const timer = setInterval(tick, 3000);
    return () => { alive = false; clearInterval(timer); };
  }, [activeTaskId]);

  async function loadApp() {
    try {
      const d = await api(`/apps/${slug}`);
      setApp(d.app);
      if (d.app.workflow_config) {
        try {
          const parsed = JSON.parse(d.app.workflow_config);
          if (parsed && parsed.version && parsed.version !== 'v1') {
            console.warn('Unknown workflow_config version:', parsed.version);
          }
          setCfg(parsed);
        } catch { setCfg(null); }
      }
      // 解析 RunningHub 节点参数，跳过 image 类型（由上传组件处理）
      if (d.app.app_type === 'runninghub' && d.app.runninghub_node_info) {
        try {
          const rawNodes = JSON.parse(d.app.runninghub_node_info);
          setRhNodeFields(rawNodes); // 保留 image 节点以正确 nodeId
        } catch { setRhNodeFields([]); }
      }

    } catch (e) { toast(e.message, 'error'); nav('/'); }
    setLoading(false);
    setLoading(false);
  }

  async function loadServers() {
    try {
      const d = await api('/apps/data/servers');
      const list = d.servers || [];
      setServers(list);
      setServerId(list[0]?.id ? String(list[0].id) : '');
    } catch {}
  }

  function getVal(nodeId) {
    const el = document.getElementById('ctrl_' + nodeId);
    return el ? el.value : '';
  }

  function getFile(nodeId) {
    const el = document.getElementById('ctrl_' + nodeId);
    return el?.files?.[0] || null;
  }

  async function submit() {
    if (!user) return toast('请先登录', 'warning');
    setSubmitting(true);
    setCfCollapsed(false);
    setResults({ images: [], text: [] });
    setStatus({ text: '正在提交...', type: 'loading' });
    const fd = new FormData();
    fd.append('app_id', app.id);
    if (serverId) fd.append('server_id', serverId);

    let imgIdx = 0;
    for (const c of (cfg?.controls || [])) {
      if (c.type === 'image_upload' || c.type === 'image' || c.type === 'video_upload') {
        const f = getFile(c.nodeId);
        if (f) fd.append('images', f);
        fd.append('file_node_' + imgIdx, c.nodeId);
        imgIdx++;
      } else if (c.type === 'toggle') {
        const el = document.getElementById('ctrl_' + c.nodeId);
        fd.append(c.nodeId, el?.checked ? 'true' : 'false');
      } else if (c.type === 'seed') {
        const el = document.getElementById('ctrl_' + c.nodeId);
        const cb = document.getElementById('seed_rand_' + c.nodeId);
        fd.append(c.nodeId, cb?.checked ? String(Math.floor(Math.random() * 999999999999)) : (el?.value || '0'));
      } else {
        fd.append(c.nodeId, getVal(c.nodeId));
      }
      if (c.subControls) {
        for (const sub of c.subControls) {
          const se = document.getElementById(`ctrl_${c.nodeId}_${sub.key}`);
          if (se) fd.append(`${c.nodeId}:${sub.key}`, sub.type === 'toggle' ? (se.checked ? 'true' : 'false') : se.value);
        }
      }
    }

    try {
      const d = await api('/tasks', { method: 'POST', body: fd });
      setActiveTaskId(d.task_id);
      setStatus({ text: `📋 已提交 (ID: ${d.comfyui_prompt_id})` + (d.queue_position ? ` · 队列第 ${d.queue_position} 位` : '') + `，正在查询状态...`, type: 'loading' });
    } catch (e) {
      setStatus({ text: '❌ ' + e.message, type: 'error' });
      setSubmitting(false);
    }
  }

  async function cancelTask() {
    if (!activeTaskId) return;
    if (!confirm('确认取消任务？')) return;
    try {
      const d = await api(`/tasks/${activeTaskId}`, { method: 'DELETE' });
      if (d.success) {
        setStatus({ text: `🚫 任务已取消${d.prompt_id ? `（${d.prompt_id}）` : ''}`, type: 'error' });
        setActiveTaskId(null);
        setSubmitting(false);
        toast('任务已取消', 'success');
      } else {
        toast(d.message || '取消失败', 'warning');
      }
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  // Cleanup timer on unmount / page switch
  useEffect(() => {
    return () => clearRhTimer();
  }, []);

  if (loading) return <div className="container" style={{ padding:60 }}><div className="loading"><div className="spinner" />加载中...</div></div>;
  if (!app) return null;

  // ── RunningHub handler functions ──────────────────────
  const RH_POLL_INTERVAL = 3000;
  const RH_MAX_POLLS = 300; // 15min max for long video workflows

  /** 解析 RunningHub fieldData 为 select options */
  function parseFieldData(raw) {
    if (!raw) return null;
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (Array.isArray(parsed) && parsed.length > 0 && Array.isArray(parsed[0])) {
        return parsed[0]; // [[\"opt1\",\"opt2\"], {...}]
      }
    } catch {}
    return null;
  }

  /** 判断是否应渲染 textarea */
  function isTextarea(node) {
    if (node.fieldName === 'text') return true;
    if (node.description && /文本/.test(node.description)) return true;
    return false;
  }


  function normalizeRhFileType(file) {
    const raw = String(file?.fileType || file?.outputType || '').toLowerCase();
    const url = String(file?.fileUrl || file?.url || '').toLowerCase();
    if (['video', 'mp4', 'webm', 'mov', 'avi', 'mkv'].includes(raw) || /\.(mp4|webm|mov|avi|mkv)(\?|$)/.test(url)) return 'video';
    if (['glb', 'gltf', 'obj', 'fbx', 'stl', 'model'].includes(raw) || /\.(glb|gltf|obj|fbx|stl)(\?|$)/.test(url)) return 'model';
    return raw || 'image';
  }

  /** 更新节点字段值 */

  function addRhFile(file) {
    if (!file) return;

    const addFile = (preview) => {
      setRhFiles(p => [...p, { file, preview, isImage: file.type?.startsWith('image/') }]);
    };

    if (file.type?.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = e => addFile(e.target.result);
      reader.readAsDataURL(file);
    } else {
      addFile('');
    }
  }

  function removeRhFile(i) {
    setRhFiles(p => p.filter((_, j) => j !== i));
  }

  async function uploadRhFiles() {
    const uploaded = [];
    for (const item of rhFiles) {
      const fd = new FormData();
      fd.append('file', item.file);
      const d = await api('/runninghub/upload', { method: 'POST', body: fd });
      if (!d.success) throw new Error(d.error || '????');
      uploaded.push(d.data);
    }
    return uploaded;
  }

  async function submitRunningHub() {
    if (!user) return toast('请先登录', 'warning');
    setSubmitting(true);
    setRhCollapsed(false);
    setRhResults([]);
    setRhStatus({ text: '正在上传文件并提交...', type: 'loading' });
    setRhPollCount(0);

    try {
      // Step 1: Upload files
      const uploaded = await uploadRhFiles();

      // Step 2: Build node info — 从动态表单收集当前值 + 上传文件
      const nodeInfoList = rhNodeFields.map(n => ({
        nodeId: String(n.nodeId),
        fieldName: String(n.fieldName),
        fieldValue: String(n.fieldValue ?? ''),
      }));
      // Auto-fill uploaded RunningHub fileNames into the image node
      for (const f of uploaded) {
        const imgNode = nodeInfoList.find(n => n.fieldName === 'image');
        if (imgNode) { imgNode.fieldValue = f.fileName; }
        else { nodeInfoList.push({ nodeId: '1', fieldName: 'image', fieldValue: f.fileName }); }
      }

      // Step 3: Create task
      const d = await api('/runninghub/create', {
        method: 'POST',
        body: { workflowId: app.runninghub_workflow_id, appId: app.id, nodeInfoList },
      });
      if (!d.success) throw new Error(d.error || '创建任务失败');

      const taskId = d.data.taskId;
      setRhTaskId(taskId);
      setRhStatus({ text: `任务已提交 (${taskId}) — 轮询中...`, type: 'loading' });
      startRhPolling(taskId);
    } catch (e) {
      setRhStatus({ text: `❌ ${e.message}`, type: 'error' });
      setSubmitting(false);
    }
  }

  function startRhPolling(taskId) {
    clearRhTimer();
    let count = 0;
    const poll = async () => {
      if (count >= RH_MAX_POLLS) {
        setRhStatus({ text: '轮询超时 (15分钟), 请稍后在“我的任务”查看', type: 'error' });
        setSubmitting(false);
        setRhTaskId(null);
        return;
      }
      count++;
      setRhPollCount(count);
      try {
        const d = await api(`/runninghub/status/${taskId}`);
        if (!d.success) throw new Error(d.error);
        const s = d.data;
        if (s.status === 'SUCCESS' || s.status === 'success' || s.status === 'completed') {
          setRhStatus({ text: '✅ 生成完成，正在获取结果...', type: 'success' });
          // 优先从 status response 直接提取 results
          if (s.results && s.results.length > 0) {
            setRhResults(s.results.map((r, i) => ({
              nodeId: r.nodeId || `output_${i}`,
              fileName: r.fileName || `output_${i}`,
              fileUrl: r.url || r.fileUrl || '',
              fileType: normalizeRhFileType(r),
            })));
            setRhStatus({ text: '✅ 生成完成！', type: 'success' });
          } else {
            loadRhOutputs(taskId);
          }
          setSubmitting(false);
          setRhTaskId(null);
          return;
        }
        if (s.status === 'FAILED' || s.status === 'failed' || s.status === 'ERROR' || s.status === 'error') {
          setRhStatus({ text: `❌ 任务失败: ${s.message || '未知错误'}`, type: 'error' });
          setSubmitting(false);
          setRhTaskId(null);
          return;
        }
        if (s.status === 'QUEUED') {
          setRhStatus({ text: `⏳ 排队中... [轮询 ${count}/${RH_MAX_POLLS}]`, type: 'loading' });
          rhTimerRef.current = setTimeout(poll, RH_POLL_INTERVAL);
        } else if (s.status === 'RUNNING' || s.status === 'running') {
          const pct = s.progress !== undefined ? ` (${Math.round(s.progress)}%)` : '';
          setRhStatus({ text: `🎨 生成中${pct} [轮询 ${count}/${RH_MAX_POLLS}]`, type: 'loading' });
          rhTimerRef.current = setTimeout(poll, RH_POLL_INTERVAL);
        } else {
          // unknown/other — keep polling
          rhTimerRef.current = setTimeout(poll, RH_POLL_INTERVAL);
        }
      } catch (e) {
        setRhStatus({ text: `⚠️ 轮询出错 (${count}/${RH_MAX_POLLS}): ${e.message}`, type: 'loading' });
        rhTimerRef.current = setTimeout(poll, RH_POLL_INTERVAL);
      }
    };
    rhTimerRef.current = setTimeout(poll, RH_POLL_INTERVAL);
  }

  async function loadRhOutputs(taskId) {
    try {
      const d = await api(`/runninghub/outputs/${taskId}`);
      if (!d.success) throw new Error(d.error);
      setRhResults(d.data?.outputs || []);
      setRhStatus({ text: '✅ 生成完成！', type: 'success' });
    } catch (e) {
      setRhStatus({ text: `⚠️ 获取结果失败: ${e.message}`, type: 'error' });
    }
    setSubmitting(false);
    setRhTaskId(null);
  }

  function clearRhTimer() {
    if (rhTimerRef.current) { clearTimeout(rhTimerRef.current); rhTimerRef.current = null; }
  }

  function cancelRhTask() {
    clearRhTimer();
    setRhTaskId(null);
    setSubmitting(false);
    setRhStatus({ text: '🚫 已取消轮询', type: 'error' });
  }

  // ── End RunningHub ───────────────────────────────────

  const cover = app.cover_image ? (/^https?:\/\//i.test(app.cover_image) || app.cover_image.startsWith('/') ? app.cover_image : '/' + app.cover_image) : null;
  const badges = (app.category || '').split(',').map(c => c.trim()).filter(Boolean);
  const qText = progressInfo?.status === 'queued' ? `第 ${progressInfo.position} / ${progressInfo.total} 位，前方 ${progressInfo.tasks_ahead} 个任务` : '';
  const runningText = progressInfo?.status === 'running' ? `正在执行${progressInfo.progress > 0 ? ` · ${Math.round(progressInfo.progress)}%` : ''}` : '';
  const isRunningHub = app.app_type === 'runninghub';

  return (
    <div className="container" style={{ padding: '40px 0' }}>
      <button className="btn" onClick={() => nav('/')} style={{ marginBottom: 24 }}>← 返回首页</button>
      {/* App header — pure CSS glass, no canvas overlay to avoid layout issues */}
      <div className="glass-card-fallback" style={{ padding: 28, marginBottom: 28 }}>
      <div style={{ display:'flex', gap:36, flexWrap:'wrap' }}>
        <div style={{ width:340, maxWidth:'100%', flexShrink:0 }}>
          {cover ? <img src={cover} alt={app.name} style={{ width:'100%', aspectRatio:1, borderRadius:'var(--radius)', objectFit:'cover' }} /> : <div style={{ width:'100%', aspectRatio:1, borderRadius:'var(--radius)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:72 }}>🤖</div>}
          <div style={{ marginTop:10, display:'flex', gap:4, flexWrap:'wrap', alignItems:'center' }}>
            {badges.map((c,i) => <span key={i} className="card-badge">{c}</span>)}
            {isRunningHub && <span style={{ fontSize:11, padding:'2px 8px', borderRadius:4, background:'rgba(250,204,21,0.15)', color:'var(--warning)', fontWeight:600, marginLeft:4 }}>🏃 RunningHub</span>}
          </div>
        </div>
        <div style={{ flex:1, minWidth:280, wordBreak:'break-word' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:12, marginBottom:12, flexWrap:'wrap' }}>
            <div style={{ flex:1, minWidth:0 }}>
              <h2 style={{ fontSize:24, margin:0, wordBreak:'break-word' }}>{app.name}</h2>
              <p style={{ color:'var(--text-secondary)', fontSize:13, margin:0 }}>已使用 {app.usage_count || 0} 次</p>
            </div>
                        {!isRunningHub && (
              <div style={{ display:'flex', alignItems:'center', gap:8, flexShrink:0 }}>
                <span style={{ fontSize:13, color:'var(--text-secondary)', whiteSpace:'nowrap' }}>{'ComfyUI \u5730\u5740'}</span>
                <select className="glass-input" style={{ width:'auto', fontSize:13, flexShrink:0 }} value={serverId} onChange={e => setServerId(e.target.value)}>
                  {servers.map(s => <option key={s.source + '-' + s.id} value={s.id}>{s.name}{s.source === 'admin' ? ' ? \u516c\u5171' : ''}</option>)}
                </select>
              </div>
            )}
          </div>
          <p style={{ color:'var(--text-secondary)', marginBottom:0 }}>{app.description}</p>
        </div>
      </div>
      </div>

          {isRunningHub ? (
            /* ─── RunningHub 执行区域 ─── */
            <div className="glass-card-fallback" style={{ padding: 24 }}>
            <div ref={rhFormRef}>
              <p style={{ fontSize:15, fontWeight:600, marginBottom:12, color:'var(--warning)' }}>🏃 RunningHub 工作流执行</p>
              <div style={{ fontSize:13, color:'var(--text-secondary)', marginBottom:16 }}>
                Workflow ID: <code style={{ background:'var(--bg-card)', padding:'1px 6px', borderRadius:3 }}>{app.runninghub_workflow_id || '未配置'}</code>
              </div>

              {/* ???? */}
              <div className="form-group">
                <label>{'\u4e0a\u4f20\u56fe\u7247'}</label>
                <div
                  className="glass-upload-zone"
                  style={{
                    minHeight: 160, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: 'pointer', padding: 16,
                  }}
                  onClick={() => document.getElementById('rhFileInput')?.click()}
                  onDragOver={e => { e.preventDefault(); e.stopPropagation(); }}
                  onDrop={e => { e.preventDefault(); e.stopPropagation(); Array.from(e.dataTransfer.files || []).forEach(addRhFile); }}
                >
                  {rhFiles.length === 0 ? (
                    <div style={{ textAlign: 'center' }}>
                      <span style={{ fontSize: 32 }}>{'\uD83D\uDCC1'}</span>
                      <p style={{ margin: '4px 0', fontSize: 13 }}>{'\u62d6\u62fd\u56fe\u7247\u5230\u6b64\u5904\u4e0a\u4f20'}</p>
                      <p style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{'\u652f\u6301 JPG\u3001PNG\u3001WebP'}</p>
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 10, width: '100%' }}>
                      {rhFiles.map((item, i) => (
                        <div key={`${item.file.name}_${i}`} style={{ position: 'relative', aspectRatio: '1 / 1', borderRadius: 10, overflow: 'hidden', background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.10)' }}>
                          {item.preview ? (
                            <img src={item.preview} alt={item.file.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8, textAlign: 'center', fontSize: 12, color: 'var(--text-secondary)' }}>{item.file.name}</div>
                          )}
                          <button type="button" style={{ position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: '50%', background: 'rgba(0,0,0,0.7)', color: '#fff', border: 'none', cursor: 'pointer' }}
                            onClick={e => { e.stopPropagation(); removeRhFile(i); }}>{'\u00d7'}</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <input id="rhFileInput" type="file" accept="image/*" multiple hidden
                  onChange={e => { Array.from(e.target.files || []).forEach(addRhFile); e.target.value = ''; }} />
              </div>

              {/* 已选文件列表 */}
              {rhFiles.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                  <label style={{ display: 'block', marginBottom: 8, fontWeight: 600 }}>已选文件</label>
                  {rhFiles.map((item, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', background: 'var(--bg-input)', borderRadius: 4, fontSize: 13, marginBottom: 4 }}>
                      <span>📎</span>
                      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.file.name}</span>
                      <button style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--danger)', fontSize: 16, padding: '0 4px' }}
                        onClick={() => removeRhFile(i)}>✕</button>
                    </div>
                  ))}
                </div>
              )}

              {/* 节点参数动态表单 */}
              {rhNodeFields.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: 8 }}>⚙️ 工作流参数</label>
                  {rhNodeFields.map((n, i) => {
                    // 图片节点由上传组件处理，不渲染表单控件
                    if (n.fieldName === 'image') return null;
                    const options = parseFieldData(n.fieldData);
                    const textarea = isTextarea(n);
                    const updateVal = v => {
                      const next = [...rhNodeFields];
                      next[i] = { ...next[i], fieldValue: v };
                      setRhNodeFields(next);
                    };
                    return (
                      <div key={`${n.nodeId}_${n.fieldName}`} style={{ marginBottom: 8 }}>
                        <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 3 }}>
                          {n.description || n.fieldName}
                          <span style={{ color: 'var(--text-muted)', marginLeft: 4 }}>(节点 {n.nodeId})</span>
                        </label>
                        {options ? (
                          <select value={n.fieldValue || (options[0] || '')}
                            onChange={e => updateVal(e.target.value)}
                            className="glass-input"
                            style={{ width: '100%' }}>
                            {options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                          </select>
                        ) : textarea ? (
                          <textarea value={n.fieldValue || ''}
                            onChange={e => updateVal(e.target.value)}
                            placeholder={n.fieldName}
                            rows={5}
                            className="glass-input"
                            style={{ width: '100%' }}
                          />
                        ) : (
                          <input value={n.fieldValue || ''}
                            onChange={e => updateVal(e.target.value)}
                            placeholder={n.fieldName}
                            className="glass-input"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 状态区 */}
              {rhStatus.text && (
                <div className="glass-result-card" style={{
                  padding: 12, marginBottom: 16,
                  borderColor: rhStatus.type === 'error' ? 'rgba(255,61,113,0.35)' : rhStatus.type === 'success' ? 'rgba(0,214,143,0.35)' : undefined,
                }}>
                  {rhStatus.type === 'loading' && <div className="spinner" style={{ display:'inline-block', width:16, height:16, marginRight:8, verticalAlign:'middle' }} />}
                  {rhStatus.text}
                </div>
              )}

              {/* 按钮组 */}
              <div style={{ display: 'flex', gap: 12 }}>
                <button className="btn btn-primary" disabled={submitting && !rhTaskId}
                  onClick={submitRunningHub}>
                  {submitting && !rhTaskId ? '⏳ 提交中...' : '🚀 开始生成'}
                </button>
                {rhTaskId && (
                  <button className="btn" onClick={cancelRhTask}>🚫 取消</button>
                )}
              </div>

              {/* 结果展示 */}
              {rhResults.length > 0 && (
                <div className="glass-result-card" style={{ marginTop: 16, padding: 16 }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: rhCollapsed ? 0 : 12 }}>
                    <h4 style={{ margin:0 }}>📦 本次生成结果</h4>
                    <button className="btn btn-sm" onClick={() => setRhCollapsed(v => !v)}
                      style={{ fontSize:12, padding:'4px 12px' }}>
                      {rhCollapsed ? '▶ 展开' : '▼ 收起'}
                    </button>
                  </div>
                  {rhCollapsed ? (
                    <div style={{ fontSize:13, color:'var(--text-secondary)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', paddingTop:8 }}>
                      {[
                        `本次生成 ${rhResults.length} 个结果`,
                        rhResults.filter(r => isModelFile(r.fileUrl, r.fileType) || normalizeRhFileType(r) === 'model').length > 0 ? `${rhResults.filter(r => isModelFile(r.fileUrl, r.fileType) || normalizeRhFileType(r) === 'model').length} 个模型` : '',
                        rhResults.filter(r => normalizeRhFileType(r) === 'video').length > 0 ? `${rhResults.filter(r => normalizeRhFileType(r) === 'video').length} 个视频` : '',
                        rhResults.filter(r => !isModelFile(r.fileUrl, r.fileType) || normalizeRhFileType(r) === 'model' && r.fileType !== 'video').length > 0 ? '含图片' : '',
                      ].filter(Boolean).join(' · ')}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {rhResults.map((r, i) => (
                        <div key={i} style={{ position: 'relative' }}>
                          {isModelFile(r.fileUrl, r.fileType) || normalizeRhFileType(r) === 'model' ? (
                            <ModelViewer src={r.fileUrl} width={300} height={300} />
                          ) : normalizeRhFileType(r) === 'video' ? (
                            <video src={r.fileUrl} controls style={{ maxWidth: 300, borderRadius: 8 }} />
                          ) : (
                            <img src={r.fileUrl} alt={`结果 ${i + 1}`}
                              style={{ maxWidth: 300, borderRadius: 8, cursor: 'pointer' }}
                              onClick={() => setPreviewImage(r.fileUrl)} />
                          )}
                          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4, textAlign: 'center' }}>
                            节点 {r.nodeId} · {r.fileName || r.fileType}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            </div>
          ) : cfg?.controls?.length > 0 ? (
            <div className="glass-card-fallback" style={{ padding: 24 }}>
            <div ref={formRef}>
              <p style={{ fontSize:15, fontWeight:600, marginBottom:12 }}>🎯 开始生成</p>
              {cfg.controls.map(c => <Control key={c.nodeId} ctrl={c} />)}
              {status.text && <div className="glass-result-card" style={{ padding:12, marginBottom:12, borderColor: status.type==='error' ? 'rgba(255,61,113,0.35)' : status.type==='success' ? 'rgba(0,214,143,0.35)' : undefined }}>
                {status.text}
                {qText ? <div style={{ marginTop:8, fontSize:13, color:'var(--text-secondary)' }}>队列：{qText}</div> : null}
                {runningText ? <div style={{ marginTop:8, fontSize:13, color:'var(--text-secondary)' }}>{runningText}</div> : null}
              </div>}
              <div style={{ display:'flex', gap:12 }}>
                <button className="btn btn-primary" disabled={submitting && !activeTaskId} onClick={submit}>🚀 开始生成</button>
                {activeTaskId && <button className="btn" onClick={cancelTask}>🚫 取消任务</button>}
              </div>
              {(results.images.length > 0 || results.text.length > 0) && (
                <div className="glass-result-card" style={{ marginTop:16, padding:16 }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: cfCollapsed ? 0 : 12 }}>
                    <h4 style={{ margin:0 }}>📦 本次生成结果</h4>
                    <button className="btn btn-sm" onClick={() => setCfCollapsed(v => !v)}
                      style={{ fontSize:12, padding:'4px 12px' }}>
                      {cfCollapsed ? '▶ 展开' : '▼ 收起'}
                    </button>
                  </div>
                  {cfCollapsed ? (
                    <div style={{ fontSize:13, color:'var(--text-secondary)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', paddingTop:8 }}>
                      本次生成：{[
                        results.images.length > 0 ? `${results.images.length} 张图片` : '',
                        results.text.length > 0 ? `${results.text.length} 段文本` : '',
                      ].filter(Boolean).join(' · ')}
                    </div>
                  ) : (
                    <>
                      {results.images.length > 0 && <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>{results.images.map((img,i) => <img key={i} src={img} alt="" style={{ maxWidth:200, borderRadius:8, cursor:'pointer' }} onClick={() => window.open(img)} />)}</div>}
                      {results.text.length > 0 && <div style={{ marginTop: results.images.length > 0 ? 12 : 0 }}>{results.text.map((t,i) => <div key={i} style={{ padding:8, marginBottom:8, whiteSpace:'pre-wrap', background:'rgba(255,255,255,0.03)', borderRadius:6, fontSize:13 }}>{t}</div>)}</div>}
                    </>
                  )}
                </div>
              )}
            </div>
            </div>
          ) : <p style={{ color:'var(--text-secondary)' }}>该应用未配置控件</p>}

      {/* 大图预览模态框 */}
      {previewImage && (
        <div style={{
          position:'fixed', inset:0, zIndex:9999,
          background:'rgba(0,0,0,0.88)', display:'flex',
          alignItems:'center', justifyContent:'center', cursor:'pointer'
        }} onClick={() => setPreviewImage(null)}>
          <button style={{
            position:'absolute', top:20, right:20,
            background:'rgba(255,255,255,0.15)', border:'none',
            color:'#fff', fontSize:20, width:40, height:40,
            borderRadius:'50%', cursor:'pointer', zIndex:1
          }} onClick={() => setPreviewImage(null)}>✕</button>
          <img src={previewImage} alt="预览" style={{
            maxWidth:'90vw', maxHeight:'90vh', objectFit:'contain', borderRadius:8
          }} onClick={e => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}

function Control({ ctrl }) {
  const [seedVal, setSeedVal] = useState(ctrl.defaultValue || 0);
  const [seedRand, setSeedRand] = useState(false);

  if (ctrl.type === 'text_input' || ctrl.type === 'text' || ctrl.type === 'textarea') {
    return <div className="form-group"><label>{ctrl.label}{ctrl.required && ' *'}</label><textarea id={`ctrl_${ctrl.nodeId}`} className="glass-input" rows={4} defaultValue={ctrl.defaultValue || ''} placeholder={ctrl.placeholder || '请输入...'} /></div>;
  }
  if (ctrl.type === 'image_upload' || ctrl.type === 'image') {
    return <ImageUpload ctrl={ctrl} accept="image/*" formatHint="JPG、PNG、WebP 格式" icon="📁" />;
  }
  if (ctrl.type === 'video_upload') {
    return <ImageUpload ctrl={ctrl} accept="video/*" formatHint="MP4、WebM、AVI 格式" icon="🎬" />;
  }
  if (ctrl.type === 'number_input') {
    return <div className="form-group"><label>{ctrl.label}</label><input type="number" className="glass-input" id={`ctrl_${ctrl.nodeId}`} defaultValue={ctrl.defaultValue ?? ''} min={ctrl.min ?? ''} max={ctrl.max ?? ''} step={ctrl.step || 1} /></div>;
  }
  if (ctrl.type === 'seed') {
    return <div className="form-group"><label>{ctrl.label}</label><div style={{ display:'flex', gap:8, alignItems:'center' }}><input type="number" id={`ctrl_${ctrl.nodeId}`} className="glass-input" style={{ flex:1 }} value={seedVal} onChange={e => setSeedVal(e.target.value)} disabled={seedRand} /><label><input type="checkbox" id={`seed_rand_${ctrl.nodeId}`} checked={seedRand} onChange={e => setSeedRand(e.target.checked)} /> 随机</label><button className="btn btn-sm" onClick={() => { setSeedRand(false); setSeedVal(Math.floor(Math.random() * 999999999999)); }}>🎲</button></div></div>;
  }
  if (ctrl.type === 'toggle') {
    return <div className="form-group"><label>{ctrl.label}</label><label><input type="checkbox" id={`ctrl_${ctrl.nodeId}`} defaultChecked={ctrl.defaultValue === 'true'} /> {ctrl.defaultValue === 'true' ? '开' : '关'}</label></div>;
  }
  if (ctrl.type === 'select') {
    return <div className="form-group"><label>{ctrl.label}</label><select id={`ctrl_${ctrl.nodeId}`} className="glass-input">{ctrl.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>;
  }
  if (ctrl.type === 'model_select') {
    return <div className="form-group"><label>{ctrl.label}</label><input type="text" id={`ctrl_${ctrl.nodeId}`} className="glass-input" defaultValue={ctrl.defaultValue || ''} placeholder="模型名称" /></div>;
  }
  return null;
}

function ImageUpload({ ctrl, accept, formatHint, icon }) {
  const [preview, setPreview] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef(null);

  function handleFile(file) {
    if (!file) return;
    const dt = new DataTransfer();
    dt.items.add(file);
    if (inputRef.current) {
      inputRef.current.files = dt.files;
      inputRef.current.setAttribute('data-has-file', '1');
    }
    if (accept.startsWith('image')) {
      const reader = new FileReader();
      reader.onload = e => setPreview(e.target.result);
      reader.readAsDataURL(file);
    } else {
      setPreview(URL.createObjectURL(file));
    }
  }

  function clearFile() {
    if (inputRef.current) {
      inputRef.current.value = '';
      inputRef.current.setAttribute('data-has-file', '0');
    }
    setPreview(null);
  }

  return (
    <div className="form-group">
      <label>{ctrl.label}{ctrl.required && ' *'}</label>
      <div
        className={`glass-upload-zone${dragOver ? ' drag-over' : ''}`}
        style={{ minHeight: 160, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', position: 'relative', overflow: 'hidden' }}
        onClick={() => inputRef.current?.click()}
        onDragOver={e => { e.preventDefault(); e.stopPropagation(); setDragOver(true); }}
        onDragLeave={e => { e.preventDefault(); setDragOver(false); }}
        onDrop={e => { e.preventDefault(); e.stopPropagation(); setDragOver(false); handleFile(e.dataTransfer.files[0]); }}
      >
        {!preview ? (
          <div style={{ padding: '32px 16px', textAlign: 'center' }}>
            <span style={{ fontSize: 36 }}>{icon}</span>
            <p style={{ margin: '8px 0 4px', fontSize: 14 }}>拖拽文件到此处，或点击选择</p>
            <p style={{ fontSize: 11, color: 'var(--text-secondary)' }}>支持 {formatHint}</p>
          </div>
        ) : accept.startsWith('image') ? (
          <>
            <img src={preview} alt="预览" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: '#1a1a24', borderRadius: 'var(--radius)' }} />
            <button
              style={{ position: 'absolute', top: 8, right: 8, width: 26, height: 26, borderRadius: '50%', background: 'rgba(0,0,0,0.7)', color: '#fff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontSize: 14 }}
              onClick={e => { e.stopPropagation(); clearFile(); }}
              title="移除文件"
            >✕</button>
          </>
        ) : (
          <>
            <video src={preview} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: '#1a1a24', borderRadius: 'var(--radius)' }} controls />
            <button
              style={{ position: 'absolute', top: 8, right: 8, width: 26, height: 26, borderRadius: '50%', background: 'rgba(0,0,0,0.7)', color: '#fff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontSize: 14 }}
              onClick={e => { e.stopPropagation(); clearFile(); }}
              title="移除文件"
            >✕</button>
          </>
        )}
      </div>
      <input
        type="file"
        id={`ctrl_${ctrl.nodeId}`}
        ref={inputRef}
        accept={accept}
        data-has-file="0"
        style={{ display: 'none' }}
        onChange={e => handleFile(e.target.files[0])}
      />
    </div>
  );
}
