import { useState, useEffect, useContext } from 'react';
import { AuthContext, ToastContext } from '../app';
import { api, formatDate } from '../api';
import '../components/glass.css';

export default function Assets() {
  const { user } = useContext(AuthContext);
  const toast = useContext(ToastContext);
  const [grouped, setGrouped] = useState({});
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [filter, setFilter] = useState('all'); // all | image | video

  useEffect(() => {
    fetchAssets();
  }, []);

  async function fetchAssets() {
    setLoading(true);
    try {
      const d = await api('/assets');
      setGrouped(d.grouped || {});
    } catch (e) {
      toast(e.message, 'error');
    }
    setLoading(false);
  }

  async function handleDelete(item) {
    if (!confirm('确定删除该文件？此操作不可撤销。')) return;
    try {
      const query = `?fileName=${encodeURIComponent(item.url)}`;
      await api(`/assets/${item.taskId}${query}`, { method: 'DELETE' });
      toast('已删除', 'success');
      fetchAssets();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function handleDeleteSelected() {
    if (selected.size === 0) return;
    if (!confirm(`确定删除选中的 ${selected.size} 个文件？`)) return;
    // Find selected items
    const items = [];
    Object.values(grouped).forEach(arr => arr.forEach(a => { if (selected.has(a.id)) items.push(a); }));
    for (const item of items) {
      try {
        const query = `?fileName=${encodeURIComponent(item.url)}`;
        await api(`/assets/${item.taskId}${query}`, { method: 'DELETE' });
      } catch (e) {}
    }
    toast(`已删除 ${items.length} 个文件`, 'success');
    setSelected(new Set());
    fetchAssets();
  }

  function toggleSelect(id) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  const allAssets = Object.values(grouped).flat();
  const filteredAssets = (arr) => filter === 'all' ? arr : arr.filter(a => a.type === filter);

  if (!user) {
    return <div className="container" style={{ padding: '60px 0', textAlign: 'center', color: 'var(--text-secondary)' }}>请先登录</div>;
  }

  const sortedDates = Object.keys(grouped).sort().reverse();

  return (
    <div className="container" style={{ padding: '40px 0' }}>
      <h2>{'\uD83D\uDCE6 \u8d44\u4ea7\u5e93'}</h2>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>{'\u4f60\u751f\u6210\u7684\u6240\u6709\u56fe\u7247\u548c\u89c6\u9891\uff0c\u6309\u65f6\u95f4\u81ea\u52a8\u6392\u5e8f'}</p>

      <div style={{ display: 'flex', gap: 16, marginTop: 20, flexWrap: 'wrap' }}>
        {[
          { label: '\u603b\u6587\u4ef6', value: allAssets.length, icon: '\uD83D\uDCCA', color: 'var(--primary)' },
          { label: '\u56fe\u7247', value: allAssets.filter(a => a.type === 'image').length, icon: '\uD83D\uDDBC\uFE0F', color: 'var(--success)' },
          { label: '\u89c6\u9891', value: allAssets.filter(a => a.type === 'video').length, icon: '\uD83C\uDFAC', color: '#22d3ee' },
          { label: '\u5df2\u9009\u4e2d', value: selected.size, icon: '\u2705', color: '#f59e0b' },
        ].map(s => (
          <div key={s.label} className="glass-info-card"
            style={{ flex: '1 1 140px', textAlign: 'center', padding: 20 }}>
            <div style={{ fontSize: 24, marginBottom: 4 }}>{s.icon}</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>{s.label}</div>
          </div>
        ))}
      </div>

      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:24, gap:12, flexWrap:'wrap' }}>
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          {['all', 'image', 'video'].map(t => (
            <button key={t} onClick={() => setFilter(t)}
              style={{ padding:'8px 20px', borderRadius:20, fontSize:14, border:`1px solid ${filter === t ? 'rgba(167,139,250,0.45)' : 'rgba(255,255,255,0.1)'}`, background: filter === t ? 'rgba(108,92,231,0.18)' : 'rgba(255,255,255,0.05)', color: filter === t ? '#fff' : 'var(--text-secondary)', cursor:'pointer', transition:'all 0.2s' }}>
              {t === 'all' ? '\uD83D\uDCCB \u5168\u90e8' : t === 'image' ? '\uD83D\uDDBC\uFE0F \u56fe\u7247' : '\uD83C\uDFAC \u89c6\u9891'}
            </button>
          ))}
        </div>
        {selected.size > 0 && (
          <button onClick={handleDeleteSelected}
            style={{ padding:'8px 20px', borderRadius:20, fontSize:14, border:'1px solid rgba(255,61,113,0.35)', background:'rgba(255,61,113,0.12)', color:'var(--danger)', cursor:'pointer', transition:'all 0.2s' }}>
            {'\uD83D\uDDD1\uFE0F \u5220\u9664\u9009\u4e2d'} ({selected.size})
          </button>
        )}
      </div>

      <div className="glass-card-fallback" style={{ marginTop: 12, padding: 24, minHeight: 400 }}>
        {loading ? (
          <div className="loading"><div className="spinner" />{'\u52a0\u8f7d\u4e2d...'}</div>
        ) : sortedDates.length === 0 ? (
          <div className="empty"><div style={{ fontSize:48 }}>{'\uD83D\uDCEC'}</div><h4>{'\u6682\u65e0\u8d44\u4ea7'}</h4><p>{'\u524d\u5f80\u9996\u9875\u5f00\u59cb\u4f60\u7684\u7b2c\u4e00\u4e2a AI \u521b\u4f5c'}</p></div>
        ) : (
          <div style={{ display:'flex', flexDirection:'column', gap:40 }}>
            {sortedDates.map(date => {
              const items = filteredAssets(grouped[date] || []);
              if (items.length === 0) return null;
              return (
                <div key={date}>
                  <h3 style={{ fontSize:18, fontWeight:600, color:'rgba(255,255,255,0.82)', margin:'0 0 20px', paddingBottom:12, borderBottom:'1px solid rgba(255,255,255,0.10)', display:'flex', alignItems:'center', gap:10 }}>
                    <span style={{ width:8, height:8, borderRadius:'50%', background:'var(--primary)', display:'inline-block' }} />
                    {date}
                    <span style={{ fontSize:12, color:'rgba(255,255,255,0.45)', fontWeight:400, background:'rgba(255,255,255,0.05)', padding:'2px 8px', borderRadius:6 }}>{items.length} {'\u4e2a\u6587\u4ef6'}</span>
                  </h3>
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(160px, 1fr))', gap:16 }}>
                    {items.map(item => (
                      <div key={item.id} onClick={() => setPreview(item)}
                        style={{ position:'relative', aspectRatio:'4 / 5', borderRadius:16, overflow:'hidden', background:'rgba(0,0,0,0.40)', cursor:'pointer', border:selected.has(item.id) ? '2px solid var(--primary)' : '1px solid rgba(255,255,255,0.10)', boxShadow:selected.has(item.id) ? '0 0 20px rgba(255,100,0,0.30)' : 'none', transition:'all 0.25s' }}>
                        <div style={{ position:'absolute', top:10, right:10, zIndex:3 }} onClick={e => e.stopPropagation()}>
                          <input type="checkbox" checked={selected.has(item.id)} onChange={() => toggleSelect(item.id)} style={{ width:18, height:18, accentColor:'var(--primary)', cursor:'pointer' }} />
                        </div>
                        {item.type === 'video' ? (
                          <video src={item.url} style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover' }} muted loop autoPlay playsInline />
                        ) : (
                          <img src={item.url} style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover' }} alt="" />
                        )}
                        <div style={{ position:'absolute', top:10, left:10, zIndex:3 }}>
                          <span style={{ padding:'2px 8px', borderRadius:6, fontSize:10, background:'rgba(0,0,0,0.50)', color:'rgba(255,255,255,0.65)' }}>{item.source === 'runninghub' ? '\uD83C\uDFC3 RH' : '\uD83C\uDFA8 CF'}</span>
                        </div>
                        <div style={{ position:'absolute', left:0, right:0, bottom:0, padding:12, background:'linear-gradient(to top, rgba(10,10,15,0.95), transparent)', minHeight:'45%', display:'flex', alignItems:'flex-end' }}>
                          <p style={{ margin:0, fontSize:12, color:'rgba(255,255,255,0.9)', lineHeight:1.5, display:'-webkit-box', WebkitLineClamp:3, WebkitBoxOrient:'vertical', overflow:'hidden' }}>{item.prompt || '\u6682\u65e0\u63cf\u8ff0\u4fe1\u606f'}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {preview && (
        <div style={{ position:'fixed', inset:0, zIndex:300, background:'rgba(0,0,0,0.80)', backdropFilter:'blur(6px)', display:'flex', alignItems:'center', justifyContent:'center' }} onClick={() => setPreview(null)}>
          <div style={{ position:'relative', maxWidth:'90vw', maxHeight:'90vh', borderRadius:16, overflow:'hidden', boxShadow:'0 24px 80px rgba(0,0,0,0.65)' }} onClick={e => e.stopPropagation()}>
            <button onClick={() => setPreview(null)} style={{ position:'absolute', top:16, right:16, zIndex:2, width:40, height:40, borderRadius:'50%', background:'rgba(0,0,0,0.5)', border:'1px solid rgba(255,255,255,0.20)', color:'#fff', fontSize:20, cursor:'pointer' }}>?</button>
            {preview.type === 'video' ? <video src={preview.url} controls autoPlay style={{ maxWidth:'90vw', maxHeight:'90vh' }} /> : <img src={preview.url} alt="" style={{ maxWidth:'90vw', maxHeight:'90vh', objectFit:'contain' }} />}
          </div>
        </div>
      )}
    </div>
  );
}
