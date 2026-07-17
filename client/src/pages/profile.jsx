import { useState, useEffect, useContext, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext, ToastContext } from '../app';
import { api, formatDate } from '../api';
import '../components/glass.css';

export default function Profile() {
  const { user, updateUser } = useContext(AuthContext);
  const toast = useContext(ToastContext);
  const nav = useNavigate();
  const [nickname, setNickname] = useState('');
  const [comfyUrl, setComfyUrl] = useState('');
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newPass2, setNewPass2] = useState('');
  const [testingComfy, setTestingComfy] = useState(false);
  const avRef = useRef(null);

  useEffect(() => {
    if (!user) { nav('/login'); return; }
    setNickname(user.nickname || '');
    setComfyUrl(user.comfyui_url || '');
  }, [user, nav]);

  async function saveProfile() {
    try {
      const d = await api('/auth/profile', { method: 'PUT', body: { nickname } });
      updateUser(d.user);
      toast('\u4fdd\u5b58\u6210\u529f', 'success');
    } catch (e) { toast(e.message, 'error'); }
  }

  async function saveComfyUrl() {
    const value = comfyUrl.trim();
    if (value && !/^https?:\/\//i.test(value)) return toast('ComfyUI \u5730\u5740\u9700\u8981\u4ee5 http:// \u6216 https:// \u5f00\u5934', 'warning');
    try {
      const d = await api('/auth/profile', { method: 'PUT', body: { comfyui_url: value } });
      updateUser(d.user);
      setComfyUrl(d.user.comfyui_url || '');
      toast('ComfyUI \u5730\u5740\u5df2\u4fdd\u5b58', 'success');
    } catch (e) { toast(e.message, 'error'); }
  }

  async function testComfyUrl() {
    const value = comfyUrl.trim();
    if (!value) return toast('\u8bf7\u5148\u586b\u5199 ComfyUI \u5730\u5740', 'warning');
    if (!/^https?:\/\//i.test(value)) return toast('ComfyUI \u5730\u5740\u9700\u8981\u4ee5 http:// \u6216 https:// \u5f00\u5934', 'warning');
    setTestingComfy(true);
    try {
      const d = await api('/auth/comfyui/test', { method: 'POST', body: { comfyui_url: value } });
      if (d.connected) toast('ComfyUI \u8fde\u63a5\u6210\u529f', 'success');
      else toast('ComfyUI \u8fde\u63a5\u5931\u8d25\uff1a' + (d.error || '\u672a\u77e5\u9519\u8bef'), 'error');
    } catch (e) { toast(e.message, 'error'); }
    finally { setTestingComfy(false); }
  }

  async function uploadAvatar(file) {
    const fd = new FormData();
    fd.append('file', file);
    try {
      const d = await api('/auth/avatar', { method: 'POST', body: fd });
      if (d.user) updateUser(d.user);
      toast('\u5934\u50cf\u5df2\u66f4\u65b0', 'success');
    } catch (e) { toast(e.message, 'error'); }
  }

  async function changePassword() {
    if (newPass !== newPass2) return toast('\u4e24\u6b21\u5bc6\u7801\u4e0d\u4e00\u81f4', 'error');
    try {
      await api('/auth/password', { method: 'PUT', body: { current_password: curPass, new_password: newPass } });
      toast('\u5bc6\u7801\u5df2\u4fee\u6539', 'success');
      setCurPass(''); setNewPass(''); setNewPass2('');
    } catch (e) { toast(e.message, 'error'); }
  }

  if (!user) return null;

  return (
    <div className="container" style={{ padding: '40px 0', maxWidth: 600 }}>
      <h2>{'\uD83D\uDC64 \u4e2a\u4eba\u4e2d\u5fc3'}</h2>

      <div className="glass-info-card" style={{ marginTop: 24 }}>
        <div style={{ textAlign:'center', marginBottom: 24 }}>
          <div style={{ position:'relative', display:'inline-block', cursor:'pointer' }} onClick={() => avRef.current?.click()}>
            {user.avatar
              ? <img src={user.avatar.startsWith('/') ? user.avatar : '/' + user.avatar} style={{ width:88, height:88, borderRadius:'50%', objectFit:'cover', border:'3px solid rgba(167,139,250,0.5)' }} alt="" />
              : <div style={{ width:88, height:88, borderRadius:'50%', background:'linear-gradient(135deg, var(--primary), #8b5cf6)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:36, color:'white' }}>{(user.nickname||user.username)[0].toUpperCase()}</div>}
            <div style={{ position:'absolute', bottom:0, right:0, background:'rgba(20,25,50,0.8)', borderRadius:'50%', width:30, height:30, display:'flex', alignItems:'center', justifyContent:'center', fontSize:14, border:'2px solid rgba(255,255,255,0.2)', backdropFilter:'blur(4px)' }}>{'\uD83D\uDCF7'}</div>
          </div>
          <input ref={avRef} type="file" accept="image/*" hidden onChange={e => e.target.files[0] && uploadAvatar(e.target.files[0])} />
          <p style={{ color:'var(--text-secondary)', fontSize:13, marginTop:8 }}>UID: <strong style={{ color:'var(--primary)' }}>{user.user_uid || '------'}</strong></p>
        </div>

        <div className="form-group"><label>{'\u7528\u6237\u540d'}</label><input className="glass-input" disabled value={user.username} style={{ opacity:0.6 }} /></div>
        <div className="form-group"><label>{'\u6635\u79f0'}</label><input className="glass-input" value={nickname} onChange={e => setNickname(e.target.value)} placeholder="\u8bbe\u7f6e\u6635\u79f0" /></div>
        <div className="form-group"><label>{'\u90ae\u7bb1'}</label><input className="glass-input" disabled value={user.email || ''} style={{ opacity:0.6 }} /></div>
        <div className="form-group"><label>{'\u89d2\u8272'}</label><input className="glass-input" disabled value={user.role === 'admin' ? '\u7ba1\u7406\u5458' : '\u7528\u6237'} style={{ opacity:0.6 }} /></div>
        <div className="form-group"><label>{'\u6ce8\u518c\u65f6\u95f4'}</label><input className="glass-input" disabled value={formatDate(user.created_at)} style={{ opacity:0.6 }} /></div>
        <button className="glass-btn-neon" style={{ width:'100%' }} onClick={saveProfile}>{'\uD83D\uDCBE \u4fdd\u5b58\u8d44\u6599'}</button>
      </div>

      <div className="glass-info-card" style={{ marginTop: 28 }}>
        <h4 style={{ margin: '0 0 16px' }}>{'\uD83D\uDDA5\uFE0F \u6211\u7684 ComfyUI'}</h4>
        <div className="form-group">
          <label>{'\u672c\u5730 ComfyUI \u5730\u5740'}</label>
          <div style={{ display:'flex', gap:10, flexWrap:'wrap' }}>
            <input className="glass-input" style={{ flex:'1 1 260px' }} value={comfyUrl} onChange={e => setComfyUrl(e.target.value)} placeholder="http://127.0.0.1:8188" />
            <button type="button" className="btn" style={{ whiteSpace:'nowrap' }} onClick={testComfyUrl} disabled={testingComfy}>{testingComfy ? '\u6d4b\u8bd5\u4e2d...' : '\u8fde\u901a\u6027\u6d4b\u8bd5'}</button>
            <button type="button" className="btn btn-primary" style={{ whiteSpace:'nowrap' }} onClick={saveComfyUrl}>{'\u4fdd\u5b58\u5730\u5740'}</button>
          </div>
          <div className="hint">{'\u4fdd\u5b58\u540e\u4f1a\u51fa\u73b0\u5728 ComfyUI \u5e94\u7528\u7684\u670d\u52a1\u5668\u9009\u62e9\u6846\u4e2d\uff0c\u540d\u79f0\u4e3a\u201c\u6211\u7684 ComfyUI\u201d\u3002\u7559\u7a7a\u5e76\u4fdd\u5b58\u53ef\u6e05\u9664\u4e2a\u4eba\u5730\u5740\u3002'}</div>
        </div>
      </div>

      <div className="glass-info-card" style={{ marginTop: 28 }}>
        <h4 style={{ margin: '0 0 16px' }}>{'\uD83D\uDD12 \u4fee\u6539\u5bc6\u7801'}</h4>
        <div className="form-group"><label>{'\u5f53\u524d\u5bc6\u7801'}</label><input type="password" className="glass-input" value={curPass} onChange={e => setCurPass(e.target.value)} /></div>
        <div className="form-group"><label>{'\u65b0\u5bc6\u7801'}</label><input type="password" className="glass-input" value={newPass} onChange={e => setNewPass(e.target.value)} /></div>
        <div className="form-group"><label>{'\u786e\u8ba4\u65b0\u5bc6\u7801'}</label><input type="password" className="glass-input" value={newPass2} onChange={e => setNewPass2(e.target.value)} /></div>
        <button className="glass-btn-neon" style={{ width:'100%' }} onClick={changePassword}>{'\u4fee\u6539\u5bc6\u7801'}</button>
      </div>
    </div>
  );
}
