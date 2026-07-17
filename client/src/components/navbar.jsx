import React, { useContext, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthContext } from '../app';

export default function Navbar() {
  const { user, logout } = useContext(AuthContext);
  const location = useLocation();
  const nav = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatUrl, setChatUrl] = useState('http://10.10.0.4:3000/');
  const [unreadCount, setUnreadCount] = useState(0);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!user) { setUnreadCount(0); return; }
    let alive = true;
    const token = localStorage.getItem('token');
    const fetchUnread = () => {
      fetch('/api/notifications/unread-count', { headers: { Authorization: `Bearer ${token}` } })
        .then(res => res.ok ? res.json() : { count: 0 })
        .then(data => { if (alive) setUnreadCount(data.count || 0); })
        .catch(() => {});
    };
    fetchUnread();
    const timer = setInterval(fetchUnread, 60000);
    const onRead = () => setUnreadCount(0);
    window.addEventListener('zenith:notifications-read', onRead);
    return () => { alive = false; clearInterval(timer); window.removeEventListener('zenith:notifications-read', onRead); };
  }, [user]);

  useEffect(() => {
    fetch('/api/settings/public')
      .then(res => res.json())
      .then(data => setChatUrl(data.ai_chat_url || 'http://10.10.0.4:3000/'))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [menuOpen]);

  const isActive = (item) => {
    if (item.external) return false;
    if (item.tab) {
      const tab = new URLSearchParams(location.search).get('tab') || 'image_gen';
      return location.pathname === '/' && tab === item.tab;
    }
    return location.pathname === item.path;
  };

  const MENU_ITEMS = [
    { path: '/', label: 'AI \u751f\u56fe', icon: '\u2728', tab: 'image_gen' },
    { path: chatUrl, label: 'AI \u804a\u5929', icon: '\uD83D\uDCAC', external: true },
    { path: '/?tab=canvas', label: '\u65e0\u9650\u753b\u5e03', icon: '\u267E\uFE0F', tab: 'canvas' },
    { path: '/dashboard', label: '\u6211\u7684\u4efb\u52a1', icon: '\uD83D\uDCC1' },
    { path: '/assets', label: '\u8d44\u4ea7\u5e93', icon: '\uD83D\uDCE6' },
    { path: '/tutorial', label: '\u6559\u7a0b', icon: '\uD83D\uDCD6' },
  ];

  return (
    <aside className="fixed left-0 top-0 h-screen w-20 bg-white/[0.06] backdrop-blur-2xl border-r border-white/15 shadow-[0_10px_40px_rgba(0,0,0,0.35)] z-50 overflow-visible">
      <Link to="/" className="absolute top-[52px] left-1/2 -translate-x-1/2 cursor-pointer hover:scale-105 transition-transform flex flex-col items-center gap-1">
        <span className="text-3xl drop-shadow-[0_0_10px_rgba(255,100,0,0.8)]">{'\uD83D\uDD25'}</span>
      </Link>

      <nav className="absolute top-[140px] left-0 w-full flex flex-col gap-6 overflow-visible hide-scrollbar">
        {MENU_ITEMS.map((item) => {
          const active = isActive(item);
          return (
            <Link
              key={item.path}
              to={item.path}
              target={item.external ? '_blank' : undefined}
              rel={item.external ? 'noreferrer' : undefined}
              reloadDocument={item.external || undefined}
              className="flex flex-col items-center gap-1.5 group w-full relative"
              title={item.label}
            >
              {active && <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-brand rounded-r-md shadow-[0_0_10px_var(--color-brand)]" />}
              <span className={`text-[22px] transition-transform duration-300 group-hover:scale-110 ${active ? 'text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.5)]' : 'text-white/40 group-hover:text-white/80'}`}>
                {item.icon}
              </span>
              <span className={`text-[10px] transition-colors ${active ? 'text-white font-medium' : 'text-white/40 group-hover:text-white/80'}`}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="absolute bottom-[40px] left-0 flex flex-col items-center gap-6 w-full pt-6 border-t border-white/5">
        <div className="relative" ref={menuRef}>
          {user ? (
            <div
              className="w-10 h-10 rounded-full bg-gradient-to-tr from-brand to-purple-600 p-[2px] cursor-pointer hover:scale-105 transition-transform shadow-[0_0_15px_rgba(255,255,255,0.1)]"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              <div className="w-full h-full rounded-full bg-[#141416] flex items-center justify-center text-sm font-bold text-white overflow-hidden">
                {user.avatar
                  ? <img src={user.avatar.startsWith('/') ? user.avatar : '/' + user.avatar} alt="" className="w-full h-full object-cover rounded-full" />
                  : (user.nickname || user.username || 'U').charAt(0).toUpperCase()
                }
              </div>
            </div>
          ) : (
            <button
              onClick={() => nav('/login')}
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 flex items-center justify-center text-white/60 hover:text-white transition-all text-xs"
            >
              {'\u767b\u5f55'}
            </button>
          )}

          {user && menuOpen && (
            <div className="absolute bottom-14 left-16 w-64 bg-white/[0.08] border border-white/15 rounded-3xl shadow-[0_24px_80px_rgba(0,0,0,0.65)] p-5 z-[320] backdrop-blur-2xl">
              <div className="px-4 py-3 border-b border-white/10 mb-3">
                <div className="text-base text-white font-semibold truncate">{user.nickname || user.username}</div>
                <div className="text-xs text-white/45 mt-1 truncate">@{user.username}</div>
              </div>
              <div className="flex flex-col gap-2">
                <div className="px-4 py-3 text-[15px] text-white/70 hover:bg-white/10 hover:text-white cursor-pointer rounded-2xl transition-colors flex items-center gap-3" onClick={() => { nav('/profile'); setMenuOpen(false); }}>
                  <span className="text-lg">{'\uD83D\uDC64'}</span> {'\u4e2a\u4eba\u4e2d\u5fc3'}
                </div>
                {user.role === 'admin' && (
                  <div className="px-4 py-3 text-[15px] text-warning hover:bg-warning/10 hover:text-warning cursor-pointer rounded-2xl transition-colors flex items-center gap-3" onClick={() => { nav('/admin'); setMenuOpen(false); }}>
                    <span className="text-lg">{'\u2699\uFE0F'}</span> {'\u7ba1\u7406\u9762\u677f'}
                  </div>
                )}
                <div className="px-4 py-3 text-[15px] text-danger hover:bg-danger/10 cursor-pointer rounded-2xl transition-colors border-t border-white/10 flex items-center gap-3 mt-2 pt-4" onClick={() => { logout(); setMenuOpen(false); nav('/'); }}>
                  <span className="text-lg">{'\uD83D\uDEAA'}</span> {'\u9000\u51fa\u767b\u5f55'}
                </div>
              </div>
            </div>
          )}
        </div>

        <button className="text-white/40 hover:text-white transition-colors group flex flex-col items-center gap-1" title="Multi task panel">
          <span className="text-xl group-hover:scale-110 transition-transform">{'\u2630'}</span>
        </button>

        <button
          className="text-white/40 hover:text-white relative transition-colors group flex flex-col items-center gap-1"
          title="Messages"
          onClick={() => window.dispatchEvent(new Event('zenith:open-notifications'))}
        >
          <span className="text-xl group-hover:scale-110 transition-transform">{'\uD83D\uDD14'}</span>
          {unreadCount > 0 && (
            <span className="absolute -top-1 right-0 min-w-[16px] h-4 px-1 bg-red-500 rounded-full border border-[#0a0a0f] text-[10px] leading-[14px] text-white text-center font-bold shadow-[0_0_8px_rgba(239,68,68,0.8)]">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      </div>
    </aside>
  );
}
