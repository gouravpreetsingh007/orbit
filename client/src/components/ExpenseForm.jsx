import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FileText, ImagePlus, Loader2, ScanText, Trash2, UploadCloud, X } from 'lucide-react';
import { toast } from 'sonner';
import { Modal, ModalHeader, cn } from './ui';
import { api, fileUrl } from '../lib/api';
import { MAX_UPLOAD_TOTAL, shrinkImage } from '../lib/shrink';
import { PAYMENT_LABELS, currencySymbol, fileSize, toInputDate } from '../lib/format';
import { notifyChanged } from '../hooks/useData';
import { readReceipt } from '../lib/ocr';

const empty = { title: '', amount: '', date: toInputDate(), category: '', merchant: '', paymentMethod: 'upi', notes: '', tags: '' };

export default function ExpenseForm({ open, expense, categories, onClose }) {
  const isEdit = Boolean(expense?._id);
  const [form, setForm] = useState(empty);
  const [files, setFiles] = useState([]); // new File objects with preview urls
  const [removed, setRemoved] = useState([]);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef();
  const titleRef = useRef();
  const [scan, setScan] = useState(null); // null | { progress } | { done: true, confidence }

  useEffect(() => {
    if (!open) return;
    setError(''); setFiles([]); setRemoved([]); setScan(null);
    if (isEdit) {
      setForm({
        title: expense.title, amount: String(expense.amount), date: toInputDate(expense.date), category: expense.category?._id || expense.category,
        merchant: expense.merchant || '', paymentMethod: expense.paymentMethod || 'upi', notes: expense.notes || '', tags: (expense.tags || []).join(', '),
      });
    } else {
      setForm({ ...empty, date: toInputDate(), category: expense?.category || categories[0]?._id || '' });
    }
    setTimeout(() => titleRef.current?.focus(), 120);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.preview)), [files]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target ? e.target.value : e }));

  const addFiles = (list) => {
    const ok = [...list].filter((f) => /^image\/|application\/pdf/.test(f.type));
    if (ok.length < list.length) toast.error('Only images and PDFs can be attached');
    const big = ok.filter((f) => f.size > 10 * 1024 * 1024);
    if (big.length) toast.error('Files must be under 10 MB');
    const fresh = ok.filter((f) => f.size <= 10 * 1024 * 1024).map((f) => Object.assign(f, { preview: URL.createObjectURL(f) }));
    setFiles((cur) => [...cur, ...fresh].slice(0, 5));
    // New expense with nothing typed yet: read the receipt straight away.
    if (!isEdit && fresh[0] && !form.amount && !scan) scanFile(fresh[0]);
  };

  async function scanFile(file) {
    setScan({ progress: 0.05 });
    try {
      const r = await readReceipt(file, (p) => setScan({ progress: Math.max(0.05, p) }));
      setForm((f) => ({
        ...f,
        title: f.title || r.title || f.title,
        amount: r.amount ? String(r.amount) : f.amount,
        date: r.date && r.date <= toInputDate() ? r.date : f.date,
        merchant: f.merchant || r.merchant || '',
        category: r.category || f.category,
        paymentMethod: r.paymentMethod || f.paymentMethod,
        notes: f.notes || r.notes || '',
      }));
      setScan({ done: true, confidence: r.confidence });
      toast.success('Receipt read', { description: r.confidence === 'high' ? 'Check the details and save.' : 'Double-check the amount, the photo was hard to read.' });
    } catch (e) {
      setScan(null);
      toast.error(e.message || "Couldn't read that receipt");
    }
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!form.title.trim()) return setError('Give it a title');
    if (!(Number(form.amount) > 0)) return setError('Enter an amount greater than 0');
    if (!form.category) return setError('Pick a category');
    setSaving(true);
    const ready = await Promise.all(files.map(shrinkImage));
    if (ready.reduce((s, f) => s + f.size, 0) > MAX_UPLOAD_TOTAL) { setSaving(false); return setError('Attachments are too big together (max 4 MB). Remove a PDF or two and try again.'); }
    const fd = new FormData();
    Object.entries({ ...form, date: new Date(`${form.date}T12:00:00`).toISOString() }).forEach(([k, v]) => fd.append(k, v));
    ready.forEach((f) => fd.append('invoices', f));
    if (removed.length) fd.append('removeAttachments', JSON.stringify(removed));
    try {
      await api(isEdit ? `/expenses/${expense._id}` : '/expenses', { method: isEdit ? 'PATCH' : 'POST', form: fd });
      toast.success(isEdit ? 'Expense updated' : 'Expense added', { description: `${form.title} · ${currencySymbol()}${Number(form.amount).toLocaleString()}` });
      notifyChanged();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!isEdit) return;
    setSaving(true);
    try {
      await api(`/expenses/${expense._id}`, { method: 'DELETE' });
      toast.success('Expense deleted');
      notifyChanged(); onClose();
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  }

  const existing = (expense?.attachments || []).filter((a) => !removed.includes(a._id));

  return (
    <Modal open={open} onClose={onClose}>
      <ModalHeader title={isEdit ? 'Edit expense' : 'New expense'} subtitle={isEdit ? 'Update details or attach more invoices' : 'Log what you spent, attach the bill if you have it'} onClose={onClose} />
      <form onSubmit={submit} className="space-y-5 px-6 py-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_170px]">
          <div>
            <label className="label" htmlFor="title">What was it?</label>
            <input id="title" ref={titleRef} className="input" placeholder="e.g. Groceries, Uber home, New headphones" value={form.title} onChange={set('title')} maxLength={120} />
          </div>
          <div>
            <label className="label" htmlFor="amount">Amount</label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">{currencySymbol()}</span>
              <input id="amount" className="input pl-8 font-mono text-base font-semibold" inputMode="decimal" placeholder="0" value={form.amount} onChange={(e) => set('amount')(e.target.value.replace(/[^\d.]/g, ''))} />
            </div>
          </div>
        </div>

        <div>
          <span className="label">Category</span>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => {
              const active = form.category === c._id;
              return (
                <button type="button" key={c._id} onClick={() => set('category')(c._id)}
                  className={cn('chip cursor-pointer transition', active ? 'scale-[1.03]' : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:text-slate-300 dark:hover:border-white/20')}
                  style={active ? { background: `${c.color}22`, borderColor: c.color, color: c.color, boxShadow: `0 0 0 3px ${c.color}22` } : undefined}>
                  <span>{c.icon}</span>{c.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="date">Date</label>
            <input id="date" type="date" className="input" value={form.date} max={toInputDate()} onChange={set('date')} />
          </div>
          <div>
            <label className="label" htmlFor="merchant">Merchant</label>
            <input id="merchant" className="input" placeholder="Where?" value={form.merchant} onChange={set('merchant')} maxLength={80} />
          </div>
          <div>
            <label className="label" htmlFor="pay">Paid with</label>
            <select id="pay" className="input" value={form.paymentMethod} onChange={set('paymentMethod')}>
              {Object.entries(PAYMENT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="notes">Notes</label>
            <textarea id="notes" rows={2} className="input resize-none" placeholder="Optional" value={form.notes} onChange={set('notes')} maxLength={1000} />
          </div>
          <div>
            <label className="label" htmlFor="tags">Tags</label>
            <input id="tags" className="input" placeholder="goa-trip, work, gift" value={form.tags} onChange={set('tags')} />
            <p className="muted mt-1 text-xs">Comma separated</p>
          </div>
        </div>

        <div>
          <span className="label">Invoices & receipts</span>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
            onClick={() => inputRef.current?.click()}
            className={cn('group relative flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition',
              dragging ? 'border-brand-500 bg-brand-500/10' : 'border-slate-200 hover:border-brand-400 hover:bg-brand-500/[0.04] dark:border-white/10')}>
            <motion.div animate={dragging ? { y: -4, scale: 1.1 } : { y: 0, scale: 1 }} className="grid h-11 w-11 place-items-center rounded-xl bg-brand-500/10 text-brand-500"><UploadCloud size={22} /></motion.div>
            <p className="text-sm font-medium">Drop files here or <span className="text-brand-500">browse</span></p>
            <p className="muted text-xs">JPG, PNG, WEBP or PDF · photos are shrunk automatically · max 5 · receipts are read automatically</p>
            <input ref={inputRef} type="file" hidden multiple accept="image/*,application/pdf" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          </div>

          <AnimatePresence>
            {scan && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-3 overflow-hidden">
                {scan.done ? (
                  <p className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400"><ScanText size={14} />Filled in from the receipt{scan.confidence !== 'high' ? ', please check the amount' : ''}.</p>
                ) : (
                  <div className="rounded-xl bg-brand-500/10 px-3 py-2">
                    <p className="flex items-center gap-2 text-xs text-brand-600 dark:text-brand-300"><Loader2 size={14} className="animate-spin" />Reading receipt on this device…</p>
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-brand-500/15"><motion.div className="h-full rounded-full" style={{ background: 'var(--grad)' }} animate={{ width: `${Math.round(scan.progress * 100)}%` }} transition={{ ease: 'easeOut' }} /></div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence>
            {(existing.length > 0 || files.length > 0) && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
                {existing.map((a) => (
                  <Thumb key={a._id} name={a.originalName} size={a.size} isPdf={a.mimeType === 'application/pdf'} src={fileUrl(expense._id, a._id)} onRemove={() => setRemoved((r) => [...r, a._id])} />
                ))}
                {files.map((f, i) => (
                  <Thumb key={f.preview} name={f.name} size={f.size} isPdf={f.type === 'application/pdf'} src={f.preview} fresh onRemove={() => setFiles((cur) => cur.filter((_, j) => j !== i))}
                    onScan={scan && !scan.done ? null : () => scanFile(f)} />
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence>
          {error && <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-500">{error}</motion.p>}
        </AnimatePresence>

        <div className="flex items-center justify-between gap-3 pt-1">
          {isEdit ? <button type="button" onClick={remove} disabled={saving} className="btn-ghost text-rose-500 hover:bg-rose-500/10"><Trash2 size={16} />Delete</button> : <span className="muted hidden text-xs sm:block">Tip: press <kbd className="rounded border border-slate-300 px-1 dark:border-white/20">N</kbd> anywhere to add</span>}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-outline">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary min-w-[120px]">{saving ? <Loader2 size={16} className="animate-spin" /> : isEdit ? 'Save changes' : 'Add expense'}</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function Thumb({ src, name, size, isPdf, onRemove, fresh, onScan }) {
  return (
    <motion.div layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
      className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-white/10 dark:bg-white/[0.04]" title={name}>
      {isPdf
        ? <div className="flex h-full flex-col items-center justify-center gap-1 p-2 text-rose-500"><FileText size={26} /><span className="line-clamp-2 break-all text-center text-[10px] text-slate-500">{name}</span></div>
        : <img src={src} alt={name} className="h-full w-full object-cover" />}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1.5 pb-1 pt-4 text-[10px] text-white opacity-0 transition group-hover:opacity-100">{fileSize(size)}</div>
      {fresh && <span className="absolute left-1 top-1 rounded-md bg-brand-500 px-1.5 text-[9px] font-bold uppercase text-white"><ImagePlus size={10} className="inline" /> new</span>}
      <button type="button" onClick={(e) => { e.stopPropagation(); onRemove(); }} className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white transition [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100" aria-label="Remove"><X size={13} /></button>
      {onScan && <button type="button" onClick={(e) => { e.stopPropagation(); onScan(); }} className="absolute bottom-1 left-1 right-1 flex items-center justify-center gap-1 rounded-lg bg-black/60 py-1 text-[10px] font-semibold text-white backdrop-blur transition hover:bg-brand-500" title="Fill the form from this receipt"><ScanText size={11} />Read</button>}
    </motion.div>
  );
}
