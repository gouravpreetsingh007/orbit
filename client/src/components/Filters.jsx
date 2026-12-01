import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { PAYMENT_LABELS, PRESETS, presetRange } from '../lib/format';
import { cn } from './ui';

/** Shared filter bar for Expenses and Sheet. `filters` is a flat object of strings. */
export default function Filters({ filters, onChange, categories, showSort = true }) {
  const [open, setOpen] = useState(Boolean(filters.min || filters.max || filters.payment || filters.hasInvoice));
  const set = (patch) => onChange({ ...filters, ...patch });
  const cats = filters.category ? filters.category.split(',') : [];
  const toggleCat = (id) => set({ category: (cats.includes(id) ? cats.filter((c) => c !== id) : [...cats, id]).join(',') });
  const activePreset = PRESETS.find((p) => { const r = presetRange(p.id); return r.from === filters.from && r.to === filters.to; })?.id;
  const activeCount = ['category', 'from', 'min', 'max', 'payment', 'hasInvoice', 'q'].filter((k) => filters[k]).length;

  return (
    <div className="glass no-print mb-5 p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input pl-10" placeholder="Search title, merchant, notes or tags…" value={filters.q || ''} onChange={(e) => set({ q: e.target.value })} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <input type="date" className="input w-[150px] py-2" value={filters.from || ''} onChange={(e) => set({ from: e.target.value })} aria-label="From date" />
            <span className="muted text-xs">to</span>
            <input type="date" className="input w-[150px] py-2" value={filters.to || ''} onChange={(e) => set({ to: e.target.value })} aria-label="To date" />
          </div>
          {showSort && (
            <select className="input w-auto py-2" value={filters.sort || 'newest'} onChange={(e) => set({ sort: e.target.value })} aria-label="Sort">
              <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="highest">Highest amount</option><option value="lowest">Lowest amount</option><option value="title">A → Z</option>
            </select>
          )}
          <button onClick={() => setOpen((o) => !o)} className={cn('btn-outline py-2', open && 'border-brand-400 text-brand-500')}>
            <SlidersHorizontal size={15} />More<ChevronDown size={14} className={cn('transition', open && 'rotate-180')} />
          </button>
          {activeCount > 0 && <button onClick={() => onChange({ sort: filters.sort })} className="btn-ghost py-2 text-xs"><X size={14} />Clear ({activeCount})</button>}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button key={p.id} onClick={() => set(presetRange(p.id))} className={cn('chip transition', activePreset === p.id ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-300' : 'border-slate-200 text-slate-500 hover:border-slate-300 dark:border-white/10 dark:text-slate-400')}>{p.label}</button>
        ))}
        <button onClick={() => set({ from: '', to: '' })} className={cn('chip transition', !filters.from && !filters.to ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-300' : 'border-slate-200 text-slate-500 dark:border-white/10 dark:text-slate-400')}>All time</button>
        <span className="mx-1 w-px self-stretch bg-slate-200 dark:bg-white/10" />
        {categories.map((c) => {
          const on = cats.includes(c._id);
          return (
            <button key={c._id} onClick={() => toggleCat(c._id)} className={cn('chip transition', !on && 'border-slate-200 text-slate-500 hover:border-slate-300 dark:border-white/10 dark:text-slate-400')}
              style={on ? { background: `${c.color}22`, borderColor: c.color, color: c.color } : undefined}>{c.icon} {c.name}</button>
          );
        })}
      </div>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-4 grid gap-3 border-t border-slate-200/70 pt-4 dark:border-white/[0.06] sm:grid-cols-2 lg:grid-cols-4">
              <div><label className="label">Min amount</label><input className="input" inputMode="decimal" value={filters.min || ''} onChange={(e) => set({ min: e.target.value.replace(/[^\d.]/g, '') })} placeholder="0" /></div>
              <div><label className="label">Max amount</label><input className="input" inputMode="decimal" value={filters.max || ''} onChange={(e) => set({ max: e.target.value.replace(/[^\d.]/g, '') })} placeholder="Any" /></div>
              <div>
                <label className="label">Paid with</label>
                <select className="input" value={filters.payment || ''} onChange={(e) => set({ payment: e.target.value })}>
                  <option value="">Any method</option>{Object.entries(PAYMENT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Invoice</label>
                <select className="input" value={filters.hasInvoice || ''} onChange={(e) => set({ hasInvoice: e.target.value })}>
                  <option value="">Any</option><option value="true">Has invoice</option><option value="false">Missing invoice</option>
                </select>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Read/write filters from the URL so views are shareable and survive refresh. */
export function useUrlFilters(searchParams, setSearchParams, defaults = {}) {
  const filters = { ...defaults, ...Object.fromEntries(searchParams.entries()) };
  const setFilters = (next) => {
    const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== '' && v !== undefined && v !== null));
    setSearchParams(clean, { replace: true });
  };
  return [filters, setFilters];
}
