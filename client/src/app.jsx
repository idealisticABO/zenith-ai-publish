import { Routes, Route, useLocation } from 'react-router-dom';
import { useState, useEffect, createContext, useCallback, Component } from 'react';
import { api } from './api';
import Navbar from './components/Navbar';
import Toast from './components/Toast';
import LiquidBg from './components/LiquidBg';
import ClickSpark from './components/ClickSpark';
import Home from './pages/Home';
import Welcome from './pages/Welcome';
import Dashboard from './pages/Dashboard';
import Tutorial from './pages/Tutorial';
import Profile from './pages/Profile';
import Admin from './pages/Admin';
import AppDetail from './pages/AppDetail';
import Assets from './pages/Assets';
import Login from './pages/Login';
import NotificationPanel from './components/NotificationPanel';

const NOOP = () => {};
export const AuthContext = createContext({ user: null, login: async() => {}, logout: NOOP, updateUser: NOOP });
export const ToastContext = createContext(null);
export const RegenerateContext = createContext({ regenerateData: null, setRegenerateData: NOOP });

class ErrorBoundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(e) { return { err: e }; }
  componentDidCatch(e, info) { console.error(e, info); }
  render() {
    if (this.state.err) return <div style={{ padding: 40, color: 'var(--danger)', textAlign: 'center' }}><h2>页面出错</h2><pre style={{ marginTop: 12, fontSize: 13 }}>{this.state.err.message}</pre></div>;
    return this.props.children;
  }
}

export default function App() {
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } });
  const [toasts, setToasts] = useState([]);
  const [regenerateData, setRegenerateData] = useState(null);
  const location = useLocation();
  const isHome = location.pathname === '/';

  const toast = useCallback((msg, type = '') => {
    const id = Date.now();
    setToasts(t => [...t, { id, message: msg, type }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3000);
  }, []);

  const login = useCallback(async (username, password) => {
    const d = await api('/auth/login', { method: 'POST', body: { username, password } });
    localStorage.setItem('token', d.token); localStorage.setItem('user', JSON.stringify(d.user)); setUser(d.user);
  }, []);

  const logout = useCallback(() => { localStorage.removeItem('token'); localStorage.removeItem('user'); setUser(null); }, []);
  const updateUser = useCallback(u => { localStorage.setItem('user', JSON.stringify(u)); setUser(u); }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout, updateUser }}>
      <ToastContext.Provider value={toast}>
        <RegenerateContext.Provider value={{ regenerateData, setRegenerateData }}>
        <ErrorBoundary>
          {/* Background layer — z-index 0 */}
          <LiquidBg />
          {/* Content layers — z-index >= 3 */}
          <div style={{ position: 'relative', zIndex: 3 }} className="pl-28 md:pl-32">
            <ClickSpark />
            <Navbar />
            <div className="relative min-h-screen">
              {/* 全局毛玻璃背景 — 除首页外所有页面 */}
              {!isHome && (
                <div className="absolute inset-0 mx-4 my-6 rounded-3xl bg-white/[0.03] backdrop-blur-2xl border border-white/5 shadow-[0_12px_60px_rgba(0,0,0,0.45)] -z-10" />
              )}
              <Routes>
                <Route path="/" element={user ? <Home /> : <Welcome />} />
                <Route path="/login" element={<Login />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/tutorial" element={<Tutorial />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="/assets" element={<Assets />} />
                <Route path="/app/:slug" element={<AppDetail />} />
              </Routes>
              {user && isHome && <NotificationPanel />}
            </div>
          </div>
          {/* Toast — always on top */}
          <div style={{ position: 'relative', zIndex: 300 }}>
            <Toast toasts={toasts} />
          </div>
        </ErrorBoundary>
        </RegenerateContext.Provider>
      </ToastContext.Provider>
    </AuthContext.Provider>
  );
}
