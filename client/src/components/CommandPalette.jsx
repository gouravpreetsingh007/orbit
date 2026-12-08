import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CornerDownLeft, Search, Sparkles } from 'lucide-react';
import { api, qs } from '../lib/api';
import { fmtDay, money } from '../lib/format';
import { useUI } from '../hooks/useUI';
import { useDebounced, CategoryIcon, cn, Overlay, useScrollLock } from './ui';
import { NAV } from './nav';

export default function CommandPalette({ open, onClose }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [active, setActive] = useState(0);
  const dq = useDebounced(q, 180);
  const navigate = useNavigate();
  const { openExpense, openForm, setChatOpen } = useUI();
  const inputRef = useRef();
  useScrollLock(open);

  useEffect(() => { if (open) { setQ(''); setActive(0); setTimeout(() => inputRef.current?.focus(), 50); } }, [open]);
  useEffect(() => {
    if (!open || dq.trim().length < 2) { setResults([]); return; }
    api(`/expenses${qs({ q: dq, limit: 6 })}`).then((r) => setResults(r.items)).catch(() => {});
  }, [dq, open]);

  const items = useMemo(() => {
    const t = q.toLowerCase();
    const actions = [
      { id: 'new', label: 'Add a new expense', hint: 'N', icon: '➕', run: () => openExpense({}) },
      { id: 'income', label: 'Add income', icon: '💼', run: () => openForm('income') },
      { id: 'lent', label: 'Log money I lent', icon: '↗️', run: () => openForm('loan', { direction: 'lent' }) },
      { id: 'borrowed', label: 'Log money I borrowed', icon: '↙️', run: () => openForm('loan', { direction: 'borrowed' }) },
      { id: 'split', label: 'Split a bill', icon: '🍕', run: () => openForm('split') },
      { id: 'goal', label: 'New savings goal', icon: '🎯', run: () => openForm('goal') },
      { id: 'chat', label: q && /\d/.test(q) ? `Log with assistant: "${q}"` : 'Ask the assistant', icon: '✨', run: () => setChatOpen(q && /\d/.test(q) ? q : true) },
      ...NAV.map((n) => ({ id: n.to, label: `Go to ${n.label}`, icon: <n.icon size={16} />, run: () => navigate(n.to) })),
    ].filter((a) => !t || a.label.toLowerCase().includes(t) || a.id === 'chat');
    return [...results.map((e) => ({ id: e._id, expense: e, run: () => openExpense(e) })), ...actions];
  }, [q, results, navigate, openExpense, openForm, setChatOpen]);

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    if (e.key === 'Enter') { e.preventDefault(); items[active]?.run(); onClose(); }
    if (e.key === 'Escape') onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <Overlay className="z-[55] flex items-start justify-center px-3 pt-[max(env(safe-area-inset-top),1rem)] sm:px-4 sm:pt-[12vh]">
          <div className="absolute inset-0 bg-slate-900/40 dark:bg-black/60 sm:backdrop-blur-sm" onClick={onClose} />
          <motion.div className="glass-strong relative w-full max-w-xl overflow-hidden" initial={{ y: -16, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: -10, scale: 0.98, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 32 }}>
            <div className="flex items-center gap-3 border-b border-slate-200/70 px-4 dark:border-white/[0.07]">
              <Search size={18} className="text-slate-400" />
              <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} onKeyDown={onKey}
                placeholder="Search expenses, jump to a page, or type “paid 450 for lunch”" className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-slate-400" />
              <kbd className="hidden rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-400 dark:border-white/10">ESC</kbd>
            </div>
            <div className="max-h-[50vh] overflow-y-auto p-2">
              {results.length > 0 && <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Expenses</p>}
              {items.map((it, i) => (
                <button key={it.id} onMouseEnter={() => setActive(i)} onClick={() => { it.run(); onClose(); }}
                  className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition', active === i ? 'bg-brand-500/10 text-brand-600 dark:text-brand-300' : '')}>
                  {it.expense ? (
                    <>
                      <CategoryIcon category={it.expense.category} size={32} />
                      <div className="min-w-0 flex-1"><p className="truncate font-medium text-slate-800 dark:text-slate-100">{it.expense.title}</p><p className="muted text-xs">{it.expense.category?.name} · {fmtDay(it.expense.date)}</p></div>
                      <span className="num font-mono text-sm font-semibold">{money(it.expense.amount)}</span>
                    </>
                  ) : (
                    <>
                      <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-base dark:bg-white/[0.05]">{it.icon}</span>
                      <span className="flex-1">{it.label}</span>
                      {it.hint && <kbd className="rounded border border-slate-200 px-1.5 text-[10px] text-slate-400 dark:border-white/10">{it.hint}</kbd>}
                      {active === i && (it.id === 'chat' ? <Sparkles size={14} /> : <ArrowRight size={14} />)}
                    </>
                  )}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-4 border-t border-slate-200/70 px-4 py-2 text-[11px] text-slate-400 dark:border-white/[0.07]">
              <span className="flex items-center gap-1"><CornerDownLeft size={11} /> select</span><span>↑↓ navigate</span><span className="ml-auto">Ctrl K</span>
            </div>
          </motion.div>
        </Overlay>
      )}
    </AnimatePresence>
  );
}
