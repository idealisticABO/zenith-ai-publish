(() => {
  const canvas = document.createElement('canvas');
  canvas.id = 'click-spark';
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:9999;pointer-events:none;';
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  let w, h, sparks = [], animId;

  const SPARK_COLOR = '#fff';
  const SPARK_SIZE = 14;
  const SPARK_RADIUS = 40;
  const SPARK_COUNT = 8;
  const DURATION = 500;

  function resize() { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; }
  resize();
  window.addEventListener('resize', resize);

  function easeOut(t) { return t * (2 - t); }

  document.addEventListener('click', e => {
    const now = performance.now();
    for (let i = 0; i < SPARK_COUNT; i++) {
      sparks.push({
        x: e.clientX, y: e.clientY,
        angle: (2 * Math.PI * i) / SPARK_COUNT,
        startTime: now
      });
    }
    if (!animId) animId = requestAnimationFrame(tick);
  });

  function tick(ts) {
    ctx.clearRect(0, 0, w, h);
    sparks = sparks.filter(s => {
      const elapsed = ts - s.startTime;
      if (elapsed >= DURATION) return false;
      const t = easeOut(elapsed / DURATION);
      const dist = t * SPARK_RADIUS;
      const len = SPARK_SIZE * (1 - t);
      const x1 = s.x + dist * Math.cos(s.angle);
      const y1 = s.y + dist * Math.sin(s.angle);
      const x2 = s.x + (dist + len) * Math.cos(s.angle);
      const y2 = s.y + (dist + len) * Math.sin(s.angle);
      ctx.strokeStyle = SPARK_COLOR;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 1 - t;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      return true;
    });
    ctx.globalAlpha = 1;
    if (sparks.length > 0) animId = requestAnimationFrame(tick);
    else animId = null;
  }
})();
