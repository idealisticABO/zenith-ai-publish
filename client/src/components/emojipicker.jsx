import React, { useEffect, useRef, useState } from 'react';

// Curated emoji set for category icons - organized by group
const EMOJI_GROUPS = [
  {
    name: '常用',
    emojis: ['🏷️','✨','🎨','🖼️','🎬','📷','📸','🎵','🎤','🎮','🤖','💡','🚀','⚡','🔥','💎','⭐','🌟','🎯','🎁'],
  },
  {
    name: 'AI/科技',
    emojis: ['🤖','🧠','💻','🖥️','⌨️','🖱️','💾','💿','📡','🛰️','🔬','🔭','🧪','⚗️','🔮','💫','🌐','📱','📲','🔋'],
  },
  {
    name: '创作',
    emojis: ['🎨','🖌️','🖍️','✏️','✒️','🖊️','🖋️','📝','📐','📏','✂️','📌','📎','🗂️','📁','📂','🗃️','🗄️','📋','📊'],
  },
  {
    name: '影像',
    emojis: ['📷','📸','📹','🎥','🎞️','📽️','🎬','📺','🖼️','🎭','🎪','🎟️','🎫','🌅','🌄','🌃','🌆','🌇','🌉','🌌'],
  },
  {
    name: '声音/音乐',
    emojis: ['🎵','🎶','🎤','🎧','🎼','🎹','🥁','🎸','🎻','🎺','🎷','🪕','🪗','🪘','📯','📻','📢','📣','🔔','🔕'],
  },
  {
    name: '人物',
    emojis: ['👤','👥','👨','👩','🧑','👶','🧒','👦','👧','🧓','👴','👵','🧔','👨‍🎨','👩‍🎨','👨‍💻','👩‍💻','👨‍🚀','👩‍🚀','🤴'],
  },
  {
    name: '动物',
    emojis: ['🐶','🐱','🦊','🐼','🐯','🦁','🐮','🐷','🐸','🐵','🐔','🐧','🦅','🦆','🦉','🐺','🐗','🐴','🦄','🐝'],
  },
  {
    name: '食物',
    emojis: ['🍎','🍊','🍋','🍌','🍉','🍇','🍓','🫐','🍒','🍑','🥭','🍍','🥥','🥝','🍅','🍆','🥑','🥦','🥬','🥒'],
  },
  {
    name: '物品',
    emojis: ['🎁','🎀','🎊','🎉','🪅','🎈','🪄','🔮','🧿','🎭','🛍️','💼','🎒','👑','💎','💍','📿','🔑','🗝️','🛎️'],
  },
  {
    name: '符号',
    emojis: ['❤️','💔','💕','💖','💗','💘','💞','💯','✅','❌','⭕','❓','❗','‼️','⚠️','🔴','🟠','🟡','🟢','🔵'],
  },
  {
    name: '自然',
    emojis: ['🌸','🌺','🌻','🌷','🌹','🥀','🌼','🌱','🌲','🌳','🌴','🌵','🍀','🍁','🍂','🍃','☀️','🌙','⭐','🌈'],
  },
  {
    name: '运动/工具',
    emojis: ['⚽','🏀','🎾','🏐','🏈','🎱','🎳','🏓','🏸','🏒','🥋','🎿','🏆','🥇','🛠️','🔧','🔨','⚙️','🧰','🔩'],
  },
];

export default function EmojiPicker({ value, onChange, placeholder = '🏷️', className = 'form-input', style = {} }) {
  const [open, setOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState(0);
  const [search, setSearch] = useState('');
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const allEmojis = EMOJI_GROUPS.flatMap(g => g.emojis);
  const groupEmojis = search.trim()
    ? Array.from(new Set(allEmojis))
    : EMOJI_GROUPS[activeGroup].emojis;

  function pick(e) {
    onChange(e);
    setOpen(false);
    setSearch('');
  }

  return (
    <div ref={wrapRef} style={{ position: 'relative', ...style }}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className={className}
        style={{
          width: '100%',
          textAlign: 'center',
          fontSize: 22,
          lineHeight: '36px',
          height: 38,
          padding: '0 8px',
          cursor: 'pointer',
          background: 'rgba(255,255,255,0.04)',
          border: open ? '2px solid rgba(108,92,231,0.8)' : '1px solid rgba(255,255,255,0.12)',
          borderRadius: 8,
          color: '#fff',
          transition: 'border-color 0.15s',
        }}
        title="点击选择 emoji"
      >
        {value || placeholder}
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            zIndex: 1000,
            width: 320,
            maxHeight: 360,
            background: 'rgba(20,20,28,0.96)',
            backdropFilter: 'blur(12px)',
            border: '1px solid rgba(255,255,255,0.15)',
            borderRadius: 12,
            boxShadow: '0 16px 48px rgba(0,0,0,0.6)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* 顶部 tab + 清除按钮 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '8px 8px 6px', borderBottom: '1px solid rgba(255,255,255,0.08)', overflowX: 'auto' }}>
            {EMOJI_GROUPS.map((g, i) => (
              <button
                key={g.name}
                type="button"
                onClick={() => { setActiveGroup(i); setSearch(''); }}
                style={{
                  padding: '4px 10px',
                  fontSize: 11,
                  borderRadius: 6,
                  border: '1px solid transparent',
                  background: !search && activeGroup === i ? 'rgba(108,92,231,0.25)' : 'transparent',
                  color: !search && activeGroup === i ? '#fff' : 'rgba(255,255,255,0.55)',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  fontWeight: !search && activeGroup === i ? 600 : 400,
                }}
              >
                {g.name}
              </button>
            ))}
          </div>

          {/* emoji 网格 */}
          <div style={{ flex: 1, overflowY: 'auto', padding: 10, display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 4 }}>
            {groupEmojis.map((em, idx) => (
              <button
                key={`${em}-${idx}`}
                type="button"
                onClick={() => pick(em)}
                style={{
                  fontSize: 22,
                  height: 36,
                  background: value === em ? 'rgba(108,92,231,0.35)' : 'transparent',
                  border: value === em ? '1px solid rgba(108,92,231,0.8)' : '1px solid transparent',
                  borderRadius: 6,
                  cursor: 'pointer',
                  padding: 0,
                  transition: 'background 0.1s',
                }}
                onMouseEnter={e => { if (value !== em) e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; }}
                onMouseLeave={e => { if (value !== em) e.currentTarget.style.background = 'transparent'; }}
                title={em}
              >
                {em}
              </button>
            ))}
          </div>

          {/* 底部清除/手动输入 */}
          <div style={{ display: 'flex', gap: 6, padding: '6px 10px 10px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <input
              type="text"
              value={value || ''}
              onChange={e => onChange(e.target.value)}
              placeholder="或手动输入..."
              maxLength={4}
              style={{
                flex: 1,
                fontSize: 13,
                padding: '4px 8px',
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 6,
                color: '#fff',
                outline: 'none',
              }}
            />
            <button
              type="button"
              onClick={() => { onChange(''); }}
              style={{
                padding: '4px 10px',
                fontSize: 12,
                background: 'rgba(255,61,113,0.15)',
                border: '1px solid rgba(255,61,113,0.3)',
                borderRadius: 6,
                color: 'rgba(255,180,200,0.9)',
                cursor: 'pointer',
              }}
            >
              清除
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
