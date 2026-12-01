/** Small, purposeful effects: confetti for wins, a pointer-following glow on glass, tactile ripples. */

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const COLORS = ['#8b5cf6', '#d946ef', '#06b6d4', '#22c55e', '#f59e0b', '#f43f5e'];

/** A short confetti burst from a point (defaults to the top centre). */
export function celebrate({ x = 0.5, y = 0.35, count = 140 } = {}) {
  if (reduced()) return;
  const canvas = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 100 });
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const ox = innerWidth * x; const oy = innerHeight * y;
  const parts = Array.from({ length: count }, () => {
    const a = Math.random() * Math.PI * 2; const v = 6 + Math.random() * 9;
    return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, r: 4 + Math.random() * 5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: COLORS[(Math.random() * COLORS.length) | 0], shape: Math.random() > 0.5 ? 0 : 1 };
  });
  const start = performance.now();
  const frame = (t) => {
    const age = (t - start) / 1000;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.32; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - age / 2.2); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
      if (p.shape) ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); else { ctx.beginPath(); ctx.arc(0, 0, p.r / 2.4, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    if (age < 2.3) requestAnimationFrame(frame); else canvas.remove();
  };
  requestAnimationFrame(frame);
}

/** Celebrate from the element that was clicked. */
export const celebrateFrom = (el) => {
  const r = el?.getBoundingClientRect?.();
  celebrate(r ? { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight, count: 90 } : {});
};

/** Install the global glass glow + button ripple handlers. Returns a cleanup. */
export function installFluidEffects() {
  let raf = 0; let last = null;
  const onMove = (e) => {
    if (e.pointerType === 'touch') return;
    last = e;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const el = last.target.closest?.('.glass');
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${last.clientX - r.left}px`);
      el.style.setProperty('--my', `${last.clientY - r.top}px`);
    });
  };
  const onDown = (e) => {
    if (reduced()) return;
    const btn = e.target.closest?.('.btn, [data-ripple]');
    if (!btn || btn.disabled) return;
    const r = btn.getBoundingClientRect();
    const size = Math.max(r.width, r.height);
    const s = document.createElement('span');
    s.className = 'ripple';
    Object.assign(s.style, { width: `${size}px`, height: `${size}px`, left: `${e.clientX - r.left - size / 2}px`, top: `${e.clientY - r.top - size / 2}px` });
    btn.appendChild(s);
    setTimeout(() => s.remove(), 650);
  };
  const onTouchHaptic = (e) => {
    // A tiny vibration on Android for primary actions (iOS Safari ignores this).
    if (e.target.closest?.('.btn-primary') && navigator.vibrate) navigator.vibrate(8);
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointerup', onTouchHaptic, { passive: true });
  return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerdown', onDown); window.removeEventListener('pointerup', onTouchHaptic); cancelAnimationFrame(raf); };
}
