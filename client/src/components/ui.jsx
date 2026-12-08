import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, animate, useIsPresent } from 'framer-motion';
import { X } from 'lucide-react';
import clsx from 'clsx';
import { currencySymbol } from '../lib/format';

export const cn = clsx;

export function Card({ className, children, ...props }) {
  const customPadding = /(^|\s)p-\d/.test(className || '');
  return <div className={cn('glass min-w-0', !customPadding && 'p-5', className)} {...props}>{children}</div>;
}

export function AnimatedNumber({ value, format = (v) => v.toFixed(0), duration = 0.9 }) {
  const ref = useRef(null);
  const prev = useRef(0);
  useEffect(() => {
    const ctrl = animate(prev.current, value || 0, {
      duration, ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => { if (ref.current) ref.current.textContent = format(v); },
    });
    prev.current = value || 0;
    return () => ctrl.stop();
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={ref} className="num">{format(0)}</span>;
}

export function Skeleton({ className }) {
  return (
    <div className={cn('relative overflow-hidden rounded-xl bg-slate-200/70 dark:bg-white/[0.05]', className)}>
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/40 to-transparent dark:via-white/[0.06]" />
    </div>
  );
}

export function Empty({ icon = '🪐', title, body, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <motion.div initial={{ scale: 0.6, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }} className="mb-4 text-5xl">{icon}</motion.div>
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      {body && <p className="muted mt-1 max-w-sm text-sm">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/**
 * Locks page scrolling while any sheet or dialog is open. Counts open layers, so closing one
 * dialog that sits on top of another doesn't unlock the page underneath.
 */
let scrollLocks = 0;
export function useScrollLock(active) {
  useEffect(() => {
    if (!active) return undefined;
    scrollLocks += 1;
    document.body.style.overflow = 'hidden';
    return () => { scrollLocks = Math.max(0, scrollLocks - 1); if (!scrollLocks) document.body.style.overflow = ''; };
  }, [active]);
}

/**
 * Full-screen layer for dialogs and sheets. While it animates away it stops catching taps,
 * so a fade-out that gets paused (common on iPhone when the app goes to the background)
 * can never leave an invisible layer that blocks the whole screen.
 */
export function Overlay({ className, children, style, ...props }) {
  const present = useIsPresent();
  return (
    <motion.div className={cn('fixed inset-0', className)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
      style={{ ...style, pointerEvents: present ? undefined : 'none' }} {...props}>
      {children}
    </motion.div>
  );
}

/** Grab bar at the top of a phone bottom sheet. */
export const SheetHandle = () => <div className="mx-auto mb-1 mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-white/20 sm:hidden" />;

export function Modal({ open, onClose, children, className, wide }) {
  useScrollLock(open);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <Overlay className="z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
          <div className="absolute inset-0 bg-slate-900/40 dark:bg-black/60 sm:backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog" aria-modal="true"
            className={cn('glass-strong pb-safe relative z-10 flex max-h-[92dvh] w-full flex-col overflow-y-auto overscroll-contain rounded-b-none sm:rounded-2xl sm:pb-0', wide ? 'sm:max-w-4xl' : 'sm:max-w-xl', className)}
            initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          >
            <SheetHandle />
            {children}
          </motion.div>
        </Overlay>
      )}
    </AnimatePresence>
  );
}

export function ModalHeader({ title, subtitle, onClose }) {
  return (
    <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200/70 bg-white/80 px-6 py-4 backdrop-blur-xl dark:border-white/[0.06] dark:bg-ink-850/80">
      <div>
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        {subtitle && <p className="muted text-sm">{subtitle}</p>}
      </div>
      <button onClick={onClose} className="btn-ghost -mr-2 h-9 w-9 p-0" aria-label="Close"><X size={18} /></button>
    </div>
  );
}

export function Segmented({ options, value, onChange, size = 'md', layoutId }) {
  const id = useRef(layoutId || `seg-${Math.random().toString(36).slice(2)}`).current;
  return (
    <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/70 p-1 dark:border-white/[0.07] dark:bg-white/[0.03]">
      {options.map((o) => {
        const active = o.id === value;
        return (
          <button key={o.id} onClick={() => onChange(o.id)}
            className={cn('relative rounded-lg font-medium transition-colors', size === 'sm' ? 'px-3 py-1.5 text-xs sm:px-2.5 sm:py-1' : 'px-3.5 py-2 text-sm sm:py-1.5', active ? 'text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200')}>
            {active && <motion.span layoutId={id} className="absolute inset-0 rounded-lg bg-white shadow-sm dark:bg-white/10" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
            <span className="relative whitespace-nowrap">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function CategoryBadge({ category, size = 'md' }) {
  if (!category) return null;
  return (
    <span className={cn('chip whitespace-nowrap border-transparent', size === 'sm' && 'px-2 py-0.5 text-[11px]')} style={{ background: `${category.color}1f`, color: category.color }}>
      <span>{category.icon}</span>{category.name}
    </span>
  );
}

export function CategoryIcon({ category, size = 40 }) {
  return (
    <div className="grid shrink-0 place-items-center rounded-xl" style={{ width: size, height: size, background: `${category?.color || '#64748b'}22`, fontSize: size * 0.48, boxShadow: `inset 0 0 0 1px ${category?.color || '#64748b'}33` }}>
      {category?.icon || '💸'}
    </div>
  );
}

export function Progress({ value, color = '#8b5cf6', className, height = 8 }) {
  const pct = Math.max(0, Math.min(100, value || 0));
  const over = value > 100;
  return (
    <div className={cn('w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/[0.06]', className)} style={{ height }}>
      <motion.div className="h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
        style={{ background: over ? 'linear-gradient(90deg,#f43f5e,#fb923c)' : `linear-gradient(90deg, ${color}, ${color}cc)` }} />
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="muted mt-1 text-sm">{subtitle}</p>}
      </motion.div>
      {actions && <div className="no-print flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export const stagger = {
  container: { hidden: {}, show: { transition: { staggerChildren: 0.05 } } },
  item: { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 24 } } },
};

export function Field({ label, htmlFor, hint, className, children }) {
  return (
    <div className={className}>
      {label && <label className="label" htmlFor={htmlFor}>{label}</label>}
      {children}
      {hint && <p className="muted mt-1 text-xs">{hint}</p>}
    </div>
  );
}

/** Amount input with the currency symbol inside. */
export function MoneyInput({ id, value, onChange, autoFocus, placeholder = '0', className, inputRef }) {
  return (
    <div className={cn('relative', className)}>
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">{currencySymbol()}</span>
      <input id={id} ref={inputRef} autoFocus={autoFocus} className="input pl-8 font-mono text-base font-semibold" inputMode="decimal" placeholder={placeholder}
        value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))} />
    </div>
  );
}

/** Circular progress with an animated sweep. */
export function ProgressRing({ value = 0, size = 64, stroke = 7, color = '#8b5cf6', children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-slate-200/80 dark:stroke-white/[0.07]" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" stroke={color}
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - pct / 100) }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
          style={{ filter: `drop-shadow(0 0 6px ${color}66)` }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/** Small popover menu anchored to a trigger. */
export function Menu({ trigger, items, align = 'right' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef();
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', close); window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.97 }} transition={{ type: 'spring', stiffness: 500, damping: 32 }}
            className={cn('glass-strong absolute top-full z-50 mt-2 min-w-[220px] origin-top-right p-1.5', align === 'right' ? 'right-0' : 'left-0')}>
            {items.map((it) => (
              <button key={it.label} onClick={() => { setOpen(false); it.onClick(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-slate-100/80 dark:hover:bg-white/[0.06]">
                <span className="grid h-8 w-8 place-items-center rounded-lg text-base" style={{ background: `${it.color || '#8b5cf6'}1f`, color: it.color }}>{it.icon}</span>
                <span className="flex-1"><span className="block font-medium">{it.label}</span>{it.hint && <span className="muted block text-xs">{it.hint}</span>}</span>
                {it.kbd && <kbd className="rounded border border-slate-200 px-1.5 text-[10px] text-slate-400 dark:border-white/10">{it.kbd}</kbd>}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Text input with suggestions (people you've dealt with before). */
export function SuggestInput({ id, value, onChange, options = [], placeholder, autoFocus }) {
  const listId = useRef(`dl-${Math.random().toString(36).slice(2)}`).current;
  return (
    <>
      <input id={id} list={listId} autoFocus={autoFocus} className="input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} maxLength={60} autoComplete="off" />
      <datalist id={listId}>{options.map((o) => <option key={o} value={o} />)}</datalist>
    </>
  );
}

export function FormError({ error }) {
  return (
    <AnimatePresence>
      {error && <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-500">{error}</motion.p>}
    </AnimatePresence>
  );
}

export function StatTile({ label, value, format, accent = '#8b5cf6', foot, icon: Icon }) {
  return (
    <motion.div variants={stagger.item} whileHover={{ y: -3 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }} className="glass group min-w-0 overflow-hidden p-5">
      <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full opacity-20 blur-2xl transition group-hover:opacity-40" style={{ background: accent }} />
      <div className="relative flex items-center gap-2.5">
        {Icon && <div className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: `${accent}1f`, color: accent }}><Icon size={18} /></div>}
        <span className="muted text-xs font-medium uppercase tracking-wider">{label}</span>
      </div>
      <p className="relative mt-4 font-display text-2xl font-bold tracking-tight sm:text-[28px]"><AnimatedNumber value={value} format={format} /></p>
      {foot && <div className="muted relative mt-1 text-xs">{foot}</div>}
    </motion.div>
  );
}
