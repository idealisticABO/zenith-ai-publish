import { useEffect, useRef } from 'react';

export default function ClickSpark({ color = '#fff', size = 14, radius = 40, count = 8, duration = 500 }) {
  const canvasRef = useRef(null);
  const sparksRef = useRef([]);
  const animRef = useRef(null);

  const easeOut = t => t * (2 - t);

  // 同步 canvas 像素尺寸与视口
  const syncSize = () => {
    const c = canvasRef.current;
    if (!c) return;
    c.width = window.innerWidth;
    c.height = window.innerHeight;
  };

  useEffect(() => {
    const c = canvasRef.current;
    syncSize();
    window.addEventListener('resize', syncSize);

    const draw = (ts) => {
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, c.width, c.height);
      sparksRef.current = sparksRef.current.filter(s => {
        const elapsed = ts - s.time;
        if (elapsed >= duration) return false;
        const p = easeOut(elapsed / duration), d = p * radius, l = size * (1 - p);
        ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.globalAlpha = 1 - p;
        ctx.beginPath();
        ctx.moveTo(s.x + d * Math.cos(s.a), s.y + d * Math.sin(s.a));
        ctx.lineTo(s.x + (d + l) * Math.cos(s.a), s.y + (d + l) * Math.sin(s.a));
        ctx.stroke();
        return true;
      });
      ctx.globalAlpha = 1;
      if (sparksRef.current.length) animRef.current = requestAnimationFrame(draw);
      else animRef.current = null;
    };

    const onClick = e => {
      for (let i = 0; i < count; i++)
        sparksRef.current.push({ x: e.clientX, y: e.clientY, a: (2 * Math.PI * i) / count, time: performance.now() });
      if (!animRef.current) animRef.current = requestAnimationFrame(draw);
    };

    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('resize', syncSize);
      cancelAnimationFrame(animRef.current);
    };
  }, [count, color, size, radius, duration]);

  return <canvas ref={canvasRef} style={{ position: 'fixed', inset: 0, zIndex: 9999, pointerEvents: 'none' }} />;
}
