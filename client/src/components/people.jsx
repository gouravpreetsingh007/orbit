import { initials, personColor } from '../lib/format';
import { cn } from './ui';

export function Avatar({ name, size = 40, className }) {
  const c = personColor(name);
  return (
    <div className={cn('grid shrink-0 place-items-center rounded-full font-display font-bold text-white', className)}
      style={{ width: size, height: size, fontSize: size * 0.38, background: `linear-gradient(135deg, ${c}, ${c}aa)`, boxShadow: `0 6px 18px -6px ${c}99, inset 0 1px 0 rgba(255,255,255,.35)` }}>
      {initials(name)}
    </div>
  );
}
