import { useState, useEffect, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext, ToastContext, RegenerateContext } from '../app';
import { api, formatDate, STATUS_ICONS, STATUS_LABELS } from '../api';
import '../components/glass.css';

export default function Dashboard() {
  const { user } = useContext(AuthContext);
  const toast = useContext(ToastContext);
  const { setRegenerateData } = useContext(RegenerateContext);
  const nav = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showFavorites, setShowFavorites] = useState(false);
  const [preview, setPreview] = useState(null);
  // Stable stats (unfiltered) — don't change when filtering
  const [totalStats, setTotalStats] = useState({ total: 0, completed: 0, failed: 0, favorites: 0 });

  useEffect(() => {
    if (!user) { nav('/login'); return; }
    loadTasks();
  }, []);

  async function loadTasks(favs) {
    const fav = favs !== undefined ? favs : showFavorites;
    try {
      const d = await api('/tasks?limit=200' + (fav ? '&favorites=1' : ''));
      setTasks(d.tasks || []);
      // Update stats only on unfiltered (all) load
      if (!fav) {
        const arr = d.tasks || [];
        setTotalStats({
          total: d.grandTotal || arr.length,
          completed: arr.filter(t => t.status === 'completed').length,
          failed: arr.filter(t => t.status === 'failed').length,
          favorites: d.grandFavorites || arr.filter(t => t.is_favorited).length,
        });
      }
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }

  function toggleFavorite(t) {
    api('/tasks/' + t.id + '/favorite', { method: 'PUT' }).then(d => {
      setTasks(prev => prev.map(x => x.id === t.id ? { ...x, is_favorited: d.is_favorited } : x));
      toast(d.is_favorited ? '⭐ 已收藏' : '已取消收藏', 'success');
    }).catch(e => toast(e.message, 'error'));
  }

  function switchFilter(favs) {
    setShowFavorites(favs);
    setLoading(true);
    loadTasks(favs);
  }

  function copyPrompt(p) {
    if (!p) return toast('无提示词', 'warning');
    navigator.clipboard.writeText(p).then(() => toast('已复制', 'success'));
  }

  function regenerate(t) {
    // input_images 可能是完整路径 (/uploads/xxx) 或裸文件名，统一规范，避免双重 /uploads 前缀
    const normUrl = (img) => {
      const s = String(img || '');
      if (!s) return '';
      if (s.startsWith('http://') || s.startsWith('https://') || s.startsWith('/uploads/')) return s;
      return '/uploads/' + s.replace(/^\/+/, '');
    };
    setRegenerateData({
      prompt: t.prompt || '',
      model: 'gemini',
      inputImages: (t.input_images || []).map(normUrl).filter(Boolean),
      appSlug: t.app_slug || null,
      appId: t.app_id || null,
    });
    if (t.app_id && t.app_slug) nav('/app/' + t.app_slug);
    else nav('/');
  }


  function getMediaType(url) {
    const clean = String(url || '').split('?')[0].toLowerCase();
    if (/\.(mp4|webm|mov|avi|mkv)$/.test(clean)) return 'video';
    if (/\.(glb|gltf|obj|fbx|stl)$/.test(clean)) return 'model';
    return 'image';
  }

  function openPreview(url) {
    setPreview({ url, type: getMediaType(url) });
  }

  function renderResultThumb(url, i) {
    const type = getMediaType(url);
    const baseStyle = { width: 56, height: 56, objectFit: 'cover', borderRadius: 8, margin: 2, cursor: 'pointer', border: '1px solid rgba(255,255,255,0.10)', background: 'rgba(0,0,0,0.35)' };
    if (type === 'video') {
      return (
        <div key={i} onClick={() => openPreview(url)} style={{ ...baseStyle, position: 'relative', display: 'inline-block', overflow: 'hidden', verticalAlign: 'middle' }}>
          <video src={url} muted preload="metadata" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 18, background: 'rgba(0,0,0,0.22)' }}>?</span>
        </div>
      );
    }
    return <img key={i} src={url} style={baseStyle} alt="" onClick={() => openPreview(url)} />;
  }


  return (
    <div className="container" style={{ padding: '40px 0' }}>
      <h2>📋 我的任务</h2>
      <p style={{ fontSize:12, color:'var(--text-secondary)', marginTop:4 }}>⚠️ 任务记录保留最近30天</p>

      {/* Stats row */}
      <div style={{ display: 'flex', gap: 16, marginTop: 20, flexWrap: 'wrap' }}>
        {[
          { label: '总任务', value: totalStats.total, icon: '📊', color: 'var(--primary)' },
          { label: '已完成', value: totalStats.completed, icon: '✅', color: 'var(--success)' },
          { label: '失败', value: totalStats.failed, icon: '❌', color: 'var(--danger)' },
          { label: '已收藏', value: totalStats.favorites, icon: '⭐', color: '#f59e0b' },
        ].map(s => (
          <div key={s.label} className="glass-info-card"
            style={{ flex: '1 1 140px', textAlign: 'center', padding: 20 }}>
            <div style={{ fontSize: 24, marginBottom: 4 }}>{s.icon}</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Tasks table */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:24 }}>
        <div style={{ display:'flex', gap:8 }}>
          <button onClick={() => switchFilter(false)}
            style={{ padding:'8px 20px', borderRadius:20, fontSize:14, border:`1px solid ${showFavorites ? 'rgba(255,255,255,0.1)' : 'rgba(167,139,250,0.45)'}`, background: showFavorites ? 'rgba(255,255,255,0.05)' : 'rgba(108,92,231,0.18)', color: showFavorites ? 'var(--text-secondary)' : '#fff', cursor:'pointer', transition:'all 0.2s' }}>
            📋 全部
          </button>
          <button onClick={() => switchFilter(true)}
            style={{ padding:'8px 20px', borderRadius:20, fontSize:14, border:`1px solid ${showFavorites ? 'rgba(167,139,250,0.45)' : 'rgba(255,255,255,0.1)'}`, background: showFavorites ? 'rgba(108,92,231,0.18)' : 'rgba(255,255,255,0.05)', color: showFavorites ? '#fff' : 'var(--text-secondary)', cursor:'pointer', transition:'all 0.2s' }}>
            ⭐ 已收藏
          </button>
        </div>
      </div>
      <div className="table-wrap glass-table" style={{ marginTop: 12, padding: 4, minHeight: 400 }}>
        <table>
          <thead><tr><th>ID</th><th>应用</th><th>提示词</th><th>状态</th><th>结果</th><th>时间</th><th>操作</th></tr></thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7}><div className="loading"><div className="spinner" />加载中...</div></td></tr>
            ) : tasks.length === 0 ? (
              <tr><td colSpan={7}><div className="empty"><div style={{ fontSize:48 }}>📭</div><h4>暂无任务</h4></div></td></tr>
            ) : tasks.map(t => (
              <tr key={t.id}>
                <td>#{t.id}</td>
                <td>{t.app_name || (t.app_id ? '已删除' : '🏠 首页生图')}</td>
                <td style={{ maxWidth:200, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{t.prompt || '-'}</td>
                <td><span className={`status-badge status-${t.status}`}>{STATUS_ICONS[t.status] || '❓'} {STATUS_LABELS[t.status] || t.status}</span></td>
                <td>{t.result_images?.length > 0 ? t.result_images.map((img,i) => renderResultThumb(img, i)) : '-'}</td>
                <td style={{ fontSize:12, color:'var(--text-secondary)' }}>{formatDate(t.created_at)}</td>
                <td>
                  <button className="task-btn" title={t.is_favorited ? '取消收藏' : '收藏'} onClick={() => toggleFavorite(t)} style={{ color: t.is_favorited ? '#f59e0b' : 'var(--text-secondary)' }}>{t.is_favorited ? '★' : '☆'}</button>
                  <button className="task-btn" title="复制提示词" onClick={() => copyPrompt(t.prompt)}>📋</button>
                  <button className="task-btn" title="重新生成" onClick={() => regenerate(t)}>🔄</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {preview && (
        <div style={{ position:'fixed', inset:0, zIndex:300, background:'rgba(0,0,0,0.82)', backdropFilter:'blur(6px)', display:'flex', alignItems:'center', justifyContent:'center', padding:24 }} onClick={() => setPreview(null)}>
          <div style={{ position:'relative', maxWidth:'92vw', maxHeight:'90vh', borderRadius:16, overflow:'hidden', boxShadow:'0 24px 80px rgba(0,0,0,0.65)', background:'#050507' }} onClick={e => e.stopPropagation()}>
            <button onClick={() => setPreview(null)} style={{ position:'absolute', top:14, right:14, zIndex:2, width:38, height:38, borderRadius:'50%', background:'rgba(0,0,0,0.58)', border:'1px solid rgba(255,255,255,0.22)', color:'#fff', fontSize:20, cursor:'pointer' }}>?</button>
            {preview.type === 'video' ? (
              <video src={preview.url} controls autoPlay style={{ maxWidth:'92vw', maxHeight:'90vh', display:'block' }} />
            ) : (
              <img src={preview.url} alt="" style={{ maxWidth:'92vw', maxHeight:'90vh', objectFit:'contain', display:'block' }} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
