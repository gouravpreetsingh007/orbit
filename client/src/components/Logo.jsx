import { useId } from 'react';
import { motion } from 'framer-motion';

export default function Logo({ size = 34, withText = true }) {
  const id = `lg-${useId().replace(/:/g, '')}`;
  return (
    <div className="flex items-center gap-2.5">
      <motion.svg width={size} height={size} viewBox="0 0 64 64" initial={{ rotate: -30, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 120 }}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a78bfa" /><stop offset=".5" stopColor="#e879f9" /><stop offset="1" stopColor="#22d3ee" /></linearGradient></defs>
        <circle cx="32" cy="32" r="12" fill={`url(#${id})`} />
        <g className="origin-center animate-spin-slow" style={{ transformOrigin: '32px 32px' }}>
          <ellipse cx="32" cy="32" rx="28" ry="11" fill="none" stroke={`url(#${id})`} strokeWidth="3" transform="rotate(-25 32 32)" />
          <circle cx="57" cy="21" r="3.5" fill="#22d3ee" />
        </g>
      </motion.svg>
      {withText && <span className="font-display text-xl font-bold tracking-tight">Orbit</span>}
    </div>
  );
}
