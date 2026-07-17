import { useState, useContext } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AuthContext, ToastContext } from '../app';
import { api } from '../api';
import BackgroundCarousel from '../components/BackgroundCarousel';
import '../components/glass.css';

export default function Login() {
  const { login } = useContext(AuthContext);
  const toast = useContext(ToastContext);
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [mode, setMode] = useState(sp.get('mode') === 'register' ? 'register' : 'login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [regUser, setRegUser] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPass, setRegPass] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin(e) {
    e?.preventDefault();
    const name = username.trim();
    const pass = password.trim();

    if (!name || !pass) {
      toast('请输入用户名和密码', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      await login(name, pass);
      toast('登录成功', 'success');
      nav('/');
    } catch (e) {
      toast(e.message || '登录失败，请重试', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e) {
    e?.preventDefault();
    const name = regUser.trim();
    const email = regEmail.trim();
    const pass = regPass.trim();

    if (!name || !email || !pass) {
      toast('请完整填写注册信息', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      await api('/auth/register', { method:'POST', body:{ username:name, email, password:pass } });
      toast('注册成功', 'success');
      setMode('login');
    } catch (e) {
      toast(e.message || '注册失败，请重试', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 200,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(0,0,0,0.55)',
      overflow: 'hidden',
    }} onClick={e => { if (e.target===e.currentTarget) nav('/'); }}>
      <BackgroundCarousel />
      <div style={{ position: 'absolute', inset: 0, zIndex: 1, background: 'rgba(0,0,0,0.35)' }} />
      <div className="glass-modal" style={{
        width: '90%', maxWidth: 400, padding: 32, position: 'relative', zIndex: 2,
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h3 style={{ margin: 0, fontSize: 22, color: '#fff' }}>{mode === 'login' ? '登录' : '注册'}</h3>
          <button type="button" onClick={() => nav('/')} style={{
            background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)',
            fontSize: 22, cursor: 'pointer', padding: '0 4px', lineHeight: 1,
          }}>×</button>
        </div>

        {mode === 'login' ? (
          <form onSubmit={handleLogin}>
            <div className="form-group">
              <label>用户名 / 邮箱</label>
              <input className="glass-input" value={username} onChange={e => setUsername(e.target.value)} autoFocus />
            </div>
            <div className="form-group">
              <label>密码</label>
              <input className="glass-input" type="password" value={password} onChange={e => setPassword(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 24 }}>
              <button type="button" className="glass-btn-accent" onClick={() => nav('/')}>取消</button>
              <button type="submit" className="glass-btn-neon" disabled={submitting} style={{ opacity: submitting ? 0.65 : 1 }}>
                {submitting ? '登录中...' : '登录'}
              </button>
            </div>
            <div style={{ textAlign: 'center', marginTop: 20, fontSize: 14, color: 'rgba(255,255,255,0.45)' }}>
              没有账号？
              <button type="button" onClick={() => setMode('register')} style={{ background:'none', border:'none', color:'var(--primary)', cursor:'pointer', fontSize:14, textDecoration:'underline' }}>立即注册</button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRegister}>
            <div className="form-group">
              <label>用户名</label>
              <input className="glass-input" value={regUser} onChange={e => setRegUser(e.target.value)} autoFocus />
            </div>
            <div className="form-group">
              <label>邮箱</label>
              <input className="glass-input" type="email" value={regEmail} onChange={e => setRegEmail(e.target.value)} />
            </div>
            <div className="form-group">
              <label>密码</label>
              <input className="glass-input" type="password" value={regPass} onChange={e => setRegPass(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 24 }}>
              <button type="button" className="glass-btn-accent" onClick={() => setMode('login')}>返回</button>
              <button type="submit" className="glass-btn-neon" disabled={submitting} style={{ opacity: submitting ? 0.65 : 1 }}>
                {submitting ? '注册中...' : '注册'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
