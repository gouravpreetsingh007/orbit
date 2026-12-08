import { useMemo } from 'react';

/** Animated aurora blobs + a faint star field. Purely decorative. */
export default function Background() {
  const stars = useMemo(() => Array.from({ length: 70 }, () => ({
    x: Math.random() * 100, y: Math.random() * 100, s: Math.random() * 1.6 + 0.4, o: Math.random() * 0.6 + 0.2, d: Math.random() * 6,
  })), []);
  return (
    <div aria-hidden className="orbit-bg pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute -left-40 -top-40 h-[520px] w-[520px] animate-float rounded-full bg-violet-400/25 blur-[120px] dark:bg-violet-600/25" />
      <div className="absolute -right-32 top-1/4 h-[460px] w-[460px] animate-float-slow rounded-full bg-fuchsia-300/25 blur-[120px] dark:bg-fuchsia-600/15" />
      <div className="absolute -bottom-40 left-1/3 h-[480px] w-[480px] animate-float rounded-full bg-cyan-300/25 blur-[120px] dark:bg-cyan-500/10" />
      <div className="absolute inset-0 hidden dark:block">
        {stars.map((st, i) => (
          <span key={i} className="absolute rounded-full bg-white" style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.s, height: st.s, opacity: st.o, animation: `pulse 4s ease-in-out ${st.d}s infinite` }} />
        ))}
      </div>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,transparent_0%,rgba(248,250,252,.6)_70%)] dark:bg-[radial-gradient(ellipse_at_top,transparent_0%,rgba(5,5,10,.7)_70%)]" />
    </div>
  );
}
