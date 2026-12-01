import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Card, Modal, ModalHeader, PageHeader, Progress, cn } from '../components/ui';
import { useUI } from '../hooks/useUI';
import { notifyChanged } from '../hooks/useData';
import { api } from '../lib/api';
import { currencySymbol, money } from '../lib/format';

const EMOJIS = ['🍜', '🍕', '☕', '🛒', '🚕', '⛽', '🛍️', '👟', '💡', '📱', '🏠', '🎬', '🎮', '🎵', '💊', '🏋️', '✈️', '🏖️', '📚', '🎓', '🔁', '🐶', '👶', '🎁', '💼', '🧾', '🍺', '💄', '🔧', '🌱', '💸', '✨'];
const COLORS = ['#8b5cf6', '#d946ef', '#ec4899', '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#0ea5e9', '#6366f1', '#64748b'];

export default function Categories() {
  const { categories, openExpense } = useUI();
  const [editing, setEditing] = useState(null);
  const total = categories.reduce((s, c) => s + c.monthSpent, 0);

  return (
    <>
      <PageHeader title="Categories" subtitle={`${categories.length} categories · ${money(total)} spent this month`} actions={<button onClick={() => setEditing({})} className="btn-primary"><Plus size={16} />New category</button>} />
      <motion.div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.04 } } }}>
        {categories.map((c) => (
          <motion.div key={c._id} variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }} whileHover={{ y: -4 }} className="glass group relative overflow-hidden p-5">
            <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-25 blur-2xl transition group-hover:opacity-50" style={{ background: c.color }} />
            <div className="relative flex items-start justify-between">
              <div className="grid h-12 w-12 place-items-center rounded-2xl text-2xl" style={{ background: `${c.color}22`, boxShadow: `inset 0 0 0 1px ${c.color}44` }}>{c.icon}</div>
              <div className="flex gap-1 opacity-0 transition group-hover:opacity-100">
                <button onClick={() => openExpense({ category: c._id })} className="btn-ghost h-8 w-8 p-0" title="Add expense here"><Plus size={15} /></button>
                <button onClick={() => setEditing(c)} className="btn-ghost h-8 w-8 p-0" title="Edit"><Pencil size={14} /></button>
              </div>
            </div>
            <Link to={`/expenses?category=${c._id}`} className="relative mt-4 block">
              <h3 className="font-display font-semibold">{c.name}</h3>
              <p className="muted text-xs">{c.count} expenses · {money(c.total)} all time</p>
              <div className="mt-4 flex items-baseline justify-between">
                <span className="num font-display text-xl font-bold">{money(c.monthSpent)}</span>
                <span className="muted text-xs">{c.budget ? `of ${money(c.budget)}` : 'this month'}</span>
              </div>
              {c.budget > 0 && <Progress className="mt-2" value={(c.monthSpent / c.budget) * 100} color={c.color} height={6} />}
            </Link>
          </motion.div>
        ))}
        <motion.button variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }} onClick={() => setEditing({})} className="flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 text-slate-500 transition hover:border-brand-400 hover:text-brand-500 dark:border-white/10">
          <Plus size={24} /><span className="text-sm font-medium">Create your own</span>
        </motion.button>
      </motion.div>
      <CategoryEditor category={editing} categories={categories} onClose={() => setEditing(null)} />
    </>
  );
}

function CategoryEditor({ category, categories, onClose }) {
  const isEdit = Boolean(category?._id);
  const [form, setForm] = useState({});
  const [moveTo, setMoveTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const open = category !== null;

  const [lastId, setLastId] = useState(undefined);
  if (open && lastId !== (category?._id || 'new')) {
    setLastId(category?._id || 'new');
    setForm({ name: category?.name || '', icon: category?.icon || '✨', color: category?.color || COLORS[0], budget: category?.budget ? String(category.budget) : '' });
    setConfirmDelete(false); setMoveTo('');
  }
  if (!open && lastId !== undefined) setLastId(undefined);

  async function save(e) {
    e.preventDefault();
    if (!form.name?.trim()) return toast.error('Give it a name');
    setBusy(true);
    try {
      const body = { ...form, budget: Number(form.budget) || 0 };
      await api(isEdit ? `/categories/${category._id}` : '/categories', { method: isEdit ? 'PATCH' : 'POST', body });
      toast.success(isEdit ? 'Category updated' : 'Category created');
      notifyChanged(); onClose();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true);
    try {
      const r = await api(`/categories/${category._id}${moveTo ? `?moveTo=${moveTo}` : ''}`, { method: 'DELETE' });
      toast.success('Category deleted', { description: r.moved ? `${r.moved} expenses moved` : undefined });
      notifyChanged(); onClose();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose}>
      <ModalHeader title={isEdit ? 'Edit category' : 'New category'} onClose={onClose} />
      <form onSubmit={save} className="space-y-5 px-6 py-5">
        <div className="flex items-center gap-4">
          <motion.div key={form.icon + form.color} initial={{ scale: 0.7, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-3xl" style={{ background: `${form.color}22`, boxShadow: `inset 0 0 0 1px ${form.color}55, 0 10px 30px -10px ${form.color}` }}>{form.icon}</motion.div>
          <div className="flex-1"><label className="label">Name</label><input className="input" autoFocus value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={40} placeholder="e.g. Pets, Side project, Gifts" /></div>
        </div>
        <div>
          <span className="label">Icon</span>
          <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-[repeat(16,minmax(0,1fr))]">
            {EMOJIS.map((em) => <button type="button" key={em} onClick={() => setForm({ ...form, icon: em })} className={cn('grid aspect-square place-items-center rounded-lg text-lg transition hover:bg-slate-100 dark:hover:bg-white/[0.06]', form.icon === em && 'bg-brand-500/15 ring-2 ring-brand-500')}>{em}</button>)}
          </div>
          <input className="input mt-2 w-32" value={form.icon || ''} onChange={(e) => setForm({ ...form, icon: [...e.target.value].slice(-2).join('') || '✨' })} placeholder="Or any emoji" />
        </div>
        <div>
          <span className="label">Colour</span>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => <button type="button" key={c} onClick={() => setForm({ ...form, color: c })} className={cn('h-8 w-8 rounded-full transition hover:scale-110', form.color === c && 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-ink-850')} style={{ background: c, '--tw-ring-color': c }} />)}
            <label className="relative h-8 w-8 cursor-pointer overflow-hidden rounded-full border-2 border-dashed border-slate-300 dark:border-white/20" title="Custom colour"><input type="color" value={form.color || '#8b5cf6'} onChange={(e) => setForm({ ...form, color: e.target.value })} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" /></label>
          </div>
        </div>
        <div>
          <label className="label">Monthly budget (optional)</label>
          <div className="relative max-w-[200px]"><span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">{currencySymbol()}</span><input className="input pl-8 font-mono" inputMode="numeric" value={form.budget || ''} onChange={(e) => setForm({ ...form, budget: e.target.value.replace(/\D/g, '') })} placeholder="0" /></div>
        </div>

        <AnimatePresence>
          {confirmDelete && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden rounded-xl border border-rose-500/30 bg-rose-500/5 p-4">
              <p className="text-sm font-medium text-rose-500">Delete “{category?.name}”?</p>
              {category?.count > 0 && (
                <div className="mt-2">
                  <p className="muted text-xs">Its {category.count} expenses will move to:</p>
                  <select className="input mt-1.5 py-2" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                    <option value="">Other</option>{categories.filter((c) => c._id !== category._id).map((c) => <option key={c._id} value={c._id}>{c.icon} {c.name}</option>)}
                  </select>
                </div>
              )}
              <div className="mt-3 flex gap-2"><button type="button" onClick={remove} disabled={busy} className="btn bg-rose-500 py-2 text-xs text-white hover:bg-rose-600">Yes, delete</button><button type="button" onClick={() => setConfirmDelete(false)} className="btn-ghost py-2 text-xs">Keep it</button></div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex items-center justify-between">
          {isEdit ? <button type="button" onClick={() => setConfirmDelete(true)} className="btn-ghost text-rose-500 hover:bg-rose-500/10"><Trash2 size={15} />Delete</button> : <span />}
          <div className="flex gap-2"><button type="button" onClick={onClose} className="btn-outline">Cancel</button><button className="btn-primary" disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : isEdit ? 'Save' : 'Create'}</button></div>
        </div>
      </form>
    </Modal>
  );
}
