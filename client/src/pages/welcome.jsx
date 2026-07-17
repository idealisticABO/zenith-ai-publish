import { Link } from 'react-router-dom';
import { useContext } from 'react';
import { AuthContext } from '../app';
import '../components/glass.css';

const FEATURES = [
  { icon: '🖼️', title: 'AI 图像生成', desc: 'ComfyUI 工作流驱动，强大灵活的节点式图像处理' },
  { icon: '🏃', title: 'RunningHub 集成', desc: '云端 AI 模型一键调用，无需本地部署 GPU' },
  { icon: '📋', title: '任务管理', desc: '生成历史、提示词复制、一键重新生成' },
  { icon: '🎨', title: 'GLMV 百宝箱', desc: '图片生成、视频生成、PDF 转 PPT 等多种工具' },
];

export default function Welcome() {
  const { user } = useContext(AuthContext);

  return (
    <div style={{
      maxWidth: 960, margin: '0 auto', padding: '60px 24px 40px',
      minHeight: 'calc(100vh - 100px)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    }}>
      {/* Hero */}
      <div style={{ textAlign: 'center', marginBottom: 60 }}>
        <div style={{ fontSize: 64, marginBottom: 16, lineHeight: 1 }}>🔥</div>
        <h1 style={{
          fontSize: 'clamp(36px, 6vw, 52px)', fontWeight: 800,
          margin: '0 0 20px', letterSpacing: -1,
          background: 'linear-gradient(135deg, #a78bfa 20%, #f472b6 80%)',
          WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
        }}>
          Zenith AI
        </h1>
        <p style={{ fontSize: 18, color: 'rgba(255,255,255,0.65)', lineHeight: 1.7, margin: '0 0 4px' }}>
          基于 ComfyUI 与 RunningHub 的 AI 图像生成平台
        </p>
        <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6 }}>
          上传工作流、拖拽生成、一键出图 — 让 AI 创作像呼吸一样简单
        </p>
      </div>

      {/* CTA — glass neon buttons (centered row) */}
      {!user && (
        <div style={{ display: 'flex', gap: 16, marginBottom: 64 }}>
          <Link to="/login" className="glass-btn-neon">✨ 立即开始</Link>
          <Link to="/login?mode=register" className="glass-btn-accent">注册账号</Link>
        </div>
      )}

      {/* Features — CSS glass cards (not LiquidGlass, for stable grid layout) */}
      <div style={{
        width: '100%',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: 24,
      }}>
        {FEATURES.map((f, i) => (
          <div key={i} className="glass-card" style={{ padding: 28, textAlign: 'center' }}>
            <div style={{ fontSize: 40, marginBottom: 16, lineHeight: 1 }}>{f.icon}</div>
            <h3 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 10px', color: '#fff' }}>{f.title}</h3>
            <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)', lineHeight: 1.6, margin: 0 }}>{f.desc}</p>
          </div>
        ))}
      </div>

      {/* Footer hint */}
      <p style={{ marginTop: 56, fontSize: 13, color: 'rgba(255,255,255,0.4)' }}>
        已有账号？
        <Link to="/login" onClick={() => {}} style={{ color: '#a78bfa', marginLeft: 4 }}>登录</Link>
      </p>
    </div>
  );
}
