import { useEffect, useState } from 'react';
import { api, formatDate } from '../api';

const TYPE_META = {
  info: { icon: '\uD83D\uDCE2', color: 'var(--primary)', bg: 'rgba(108,92,231,0.12)' },
  success: { icon: '\u2705', color: 'var(--success)', bg: 'rgba(34,197,94,0.12)' },
  warning: { icon: '\u26A0\uFE0F', color: 'var(--warning)', bg: 'rgba(250,204,21,0.12)' },
  error: { icon: '\u274C', color: 'var(--danger)', bg: 'rgba(255,61,113,0.12)' },
};

export default function NotificationPanel() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const d = await api('/notifications');
      setItems(d.notifications || []);
      await api('/notifications/read-all', { method: 'POST' });
      window.dispatchEvent(new Event('zenith:notifications-read'));
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) load();
  }, [open]);

  useEffect(() => {
    const openPanel = () => setOpen(value => !value);
    window.addEventListener('zenith:open-notifications', openPanel);
    return () => window.removeEventListener('zenith:open-notifications', openPanel);
  }, []);

  return (
    <>
      {open && (
        <div className="fixed top-0 bottom-0 left-20 right-0 z-[300] flex" onClick={() => setOpen(false)}>
          <aside
            className="h-full w-[28vw] min-w-[420px] max-w-[580px] bg-[#0a0a0f]/82 border-r border-white/15 shadow-[24px_0_80px_rgba(0,0,0,0.48)] backdrop-blur-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center px-[30px] py-5 border-b border-white/10 bg-white/[0.035]">
              <div>
                <h3 className="m-0 text-xl text-white font-semibold">{'\u6d88\u606f\u901a\u77e5'}</h3>
                <p className="m-0 mt-1 text-xs text-white/45">{'\u7ba1\u7406\u5458\u53d1\u5e03\u7684\u516c\u544a\u548c\u66f4\u65b0'}</p>
              </div>
            </div>

            <div className="px-[30px] py-5 overflow-y-auto" style={{ height: 'calc(100vh - 90px)' }}>
              {loading ? (
                <div className="loading"><div className="spinner" />{'\u52a0\u8f7d\u4e2d...'}</div>
              ) : items.length === 0 ? (
                <div className="empty"><div style={{ fontSize: 42 }}>{'\uD83D\uDCEC'}</div><h4>{'\u6682\u65e0\u901a\u77e5'}</h4><p>{'\u7ba1\u7406\u5458\u53d1\u5e03\u901a\u77e5\u540e\u4f1a\u663e\u793a\u5728\u8fd9\u91cc'}</p></div>
              ) : (
                <div className="flex flex-col gap-4 items-center">
                  {items.map(item => {
                    const meta = TYPE_META[item.type] || TYPE_META.info;
                    return (
                      <article key={item.id} className="w-[92%] rounded-2xl border border-white/10 p-5 hover:border-white/20 transition-colors" style={{ background: 'rgba(255,255,255,0.045)' }}>
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ color: meta.color, background: meta.bg }}>{meta.icon}</div>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <h4 className="m-0 text-base text-white font-semibold break-words">{item.title}</h4>
                            <p className="m-0 mt-2 text-sm text-white/65 leading-6 whitespace-pre-wrap break-words">{item.content}</p>
                            <div className="mt-3 text-xs text-white/35">
                              {(item.nickname || item.username || '\u7ba1\u7406\u5458')} · {formatDate(item.created_at)}
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
          <div className="flex-1 bg-black/25 backdrop-blur-md border-l border-white/5" />
        </div>
      )}
    </>
  );
}
