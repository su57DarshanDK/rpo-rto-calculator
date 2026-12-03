/**
 * Lightweight futuristic cloud particle & network canvas background.
 * - Non-blocking (pointer-events: none, z-index: 0 behind .app-shell)
 * - Caps particle count on mobile devices
 * - Pauses automatically when tab is hidden (visibilitychange)
 * - Respects prefers-reduced-motion
 */

export function initBackground() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const canvas = document.getElementById('bgParticleCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reducedMotionQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let particles = [];
  let rafId = null;
  let lastTime = 0;

  const COLORS_DARK = [
    { r: 22, g: 119, b: 255, glow: false }, // #1677FF
    { r: 0, g: 212, b: 255, glow: true },   // #00D4FF
    { r: 134, g: 91, b: 255, glow: false }  // #865BFF
  ];

  const COLORS_LIGHT = [
    { r: 22, g: 119, b: 255, glow: false },
    { r: 0, g: 180, b: 225, glow: false },
    { r: 134, g: 91, b: 255, glow: false }
  ];

  function createParticles() {
    const isMobile = width <= 768;
    const count = isMobile ? 16 : 38;
    const next = [];

    for (let i = 0; i < count; i++) {
      next.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.24,
        vy: (Math.random() - 0.5) * 0.18,
        floatAmp: 0.12 + Math.random() * 0.18,
        floatPhase: Math.random() * Math.PI * 2,
        radius: 1.1 + Math.random() * 1.6,
        alphaBase: 0.22 + Math.random() * 0.35,
        colorIdx: i % 3
      });
    }
    particles = next;
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    createParticles();
  }

  function drawFrame(now) {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const palette = isDark ? COLORS_DARK : COLORS_LIGHT;
    const maxDist = width <= 768 ? 105 : 138;
    const t = now * 0.001;

    ctx.clearRect(0, 0, width, height);

    // Update positions
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy + Math.sin(t * 0.9 + p.floatPhase) * p.floatAmp * 0.15;

      if (p.x < -20) p.x = width + 20;
      if (p.x > width + 20) p.x = -20;
      if (p.y < -20) p.y = height + 20;
      if (p.y > height + 20) p.y = -20;
    }

    // Draw subtle network connections
    ctx.lineWidth = 0.8;
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const a = particles[i];
        const b = particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < maxDist * maxDist) {
          const dist = Math.sqrt(distSq);
          const alpha = (1 - dist / maxDist) * (isDark ? 0.16 : 0.11);
          ctx.strokeStyle = isDark
            ? `rgba(0, 212, 255, ${alpha.toFixed(3)})`
            : `rgba(22, 119, 255, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    // Draw particles & subtle glowing cyan nodes
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const c = palette[p.colorIdx];
      const pulse = 0.78 + 0.22 * Math.sin(t * 1.4 + p.floatPhase);
      const alpha = p.alphaBase * pulse * (isDark ? 1 : 0.72);

      ctx.save();
      if (c.glow && isDark) {
        ctx.shadowColor = `rgba(${c.r}, ${c.g}, ${c.b}, 0.65)`;
        ctx.shadowBlur = 8;
      }
      ctx.fillStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function loop(now) {
    if (document.hidden || (reducedMotionQuery && reducedMotionQuery.matches)) {
      rafId = null;
      return;
    }
    if (now - lastTime >= 16) {
      drawFrame(now);
      lastTime = now;
    }
    rafId = requestAnimationFrame(loop);
  }

  function start() {
    if (rafId) cancelAnimationFrame(rafId);
    if (reducedMotionQuery && reducedMotionQuery.matches) {
      drawFrame(0); // Single calm static frame for reduced-motion users
      return;
    }
    if (!document.hidden) {
      rafId = requestAnimationFrame(loop);
    }
  }

  let resizeTimer = null;
  window.addEventListener(
    'resize',
    () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        resize();
        if (reducedMotionQuery && reducedMotionQuery.matches) drawFrame(0);
      }, 140);
    },
    { passive: true }
  );

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    } else if (!document.hidden) {
      start();
    }
  });

  if (reducedMotionQuery && typeof reducedMotionQuery.addEventListener === 'function') {
    reducedMotionQuery.addEventListener('change', start);
  }

  resize();
  start();
}
