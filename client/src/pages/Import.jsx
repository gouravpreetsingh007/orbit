import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, FileSpreadsheet, FileText, Loader2, RotateCcw, UploadCloud } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { INCOME_SOURCES, fmtDate, money } from '../lib/format';
import { useUI } from '../hooks/useUI';
import { notifyChanged } from '../hooks/useData';
import { celebrate } from '../lib/effects';
import { Card, PageHeader, Segmented, cn } from '../components/ui';

const BANK_TIPS = [
  ['HDFC / ICICI / SBI / Axis / Kotak', 'Net banking → Statements → choose a period → download as CSV (or XLS, then save as CSV) or PDF.'],
  ['Google Pay / PhonePe / Paytm', 'Most UPI apps email a monthly statement PDF, or let you export history from Settings.'],
  ['Credit cards', 'Download the monthly statement PDF from your card\'s app or net banking.'],
];

export default function Import() {
  const [stage, setStage] = useState('pick'); // pick | reading | review | saving | done
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [result, setResult] = useState(null);
  const [view, setView] = useState('new');
  const [drag, setDrag] = useState(false);
  const inputRef = useRef();
  const { categories } = useUI();
  const navigate = useNavigate();

  const read = async (file) => {
    if (!file) return;
    if (!/\.(csv|txt|pdf)$/i.test(file.name)) { toast.error('Upload a .csv or .pdf statement'); return; }
    if (file.size > 4 * 1024 * 1024) { toast.error('That statement is over 4 MB. Download a shorter date range and try again.'); return; }
    setStage('reading');
    const fd = new FormData(); fd.append('file', file);
    try {
      const r = await api('/import/preview', { method: 'POST', form: fd });
      setRows(r.rows); setSummary(r.summary); setStage('review'); setView(r.summary.duplicates ? 'new' : 'all');
    } catch (e) { toast.error(e.message, { duration: 8000 }); setStage('pick'); }
  };

  const update = (id, patch) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const shown = useMemo(() => rows.filter((r) => (view === 'new' ? !r.duplicate : view === 'dupes' ? r.duplicate : true)), [rows, view]);
  const chosen = rows.filter((r) => r.kind !== 'skip');

  const commit = async () => {
    setStage('saving');
    try {
      const r = await api('/import/commit', { method: 'POST', body: { rows: chosen.map((x) => ({ kind: x.kind, key: x.key, date: x.date, title: x.title, amount: x.amount, category: x.category, source: x.source, paymentMethod: x.paymentMethod })) } });
      setResult(r); setStage('done'); notifyChanged(); celebrate({ count: 90 });
    } catch (e) { toast.error(e.message); setStage('review'); }
  };

  const reset = () => { setStage('pick'); setRows([]); setSummary(null); setResult(null); };

  return (
    <>
      <PageHeader title="Import a statement" subtitle="Bring in months of bank, card or UPI history in one go. Read on your computer, nothing leaves it." />
      <AnimatePresence mode="popLayout" initial={false}>
        {(stage === 'pick' || stage === 'reading') && (
          <motion.div key="pick" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="grid gap-5 lg:grid-cols-[1fr_340px]">
            <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); read(e.dataTransfer.files[0]); }}
              onClick={() => stage === 'pick' && inputRef.current?.click()}
              className={cn('glass liquid-border flex min-h-[320px] cursor-pointer flex-col items-center justify-center gap-4 p-10 text-center transition', drag && 'scale-[1.01] bg-brand-500/10')}>
              {stage === 'reading' ? <><Loader2 size={40} className="animate-spin text-brand-500" /><p className="font-display text-lg font-semibold">Reading your statement…</p></> : (
                <>
                  <motion.div animate={drag ? { y: -6, scale: 1.1 } : { y: [0, -6, 0] }} transition={drag ? {} : { repeat: Infinity, duration: 3, ease: 'easeInOut' }} className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-500/10 text-brand-500"><UploadCloud size={30} /></motion.div>
                  <div><p className="font-display text-lg font-semibold">Drop your statement here</p><p className="muted mt-1 text-sm">or <span className="text-brand-500">browse</span> · CSV or PDF</p></div>
                  <div className="flex gap-3 text-xs text-slate-500"><span className="chip border-slate-200 dark:border-white/10"><FileSpreadsheet size={13} />CSV</span><span className="chip border-slate-200 dark:border-white/10"><FileText size={13} />PDF</span></div>
                </>
              )}
              <input ref={inputRef} type="file" hidden accept=".csv,.txt,.pdf,text/csv,application/pdf" onChange={(e) => { read(e.target.files[0]); e.target.value = ''; }} />
            </div>
            <Card className="space-y-4">
              <p className="muted text-[11px] font-semibold uppercase tracking-wider">Where to get it</p>
              {BANK_TIPS.map(([t, b]) => <div key={t}><p className="text-sm font-medium">{t}</p><p className="muted text-xs leading-relaxed">{b}</p></div>)}
              <p className="muted border-t border-slate-200/60 pt-3 text-xs leading-relaxed dark:border-white/[0.06]">You review every row before anything is saved. Rows you've already imported, or that match something you logged by hand, are skipped automatically. Password-protected or scanned PDFs can't be read; CSV is the most reliable.</p>
            </Card>
          </motion.div>
        )}

        {(stage === 'review' || stage === 'saving') && summary && (
          <motion.div key="review" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
            <Card className="flex flex-wrap items-center gap-x-8 gap-y-3">
              <div><p className="muted text-xs">Period</p><p className="text-sm font-semibold">{fmtDate(summary.from)} – {fmtDate(summary.to)}</p></div>
              <div><p className="muted text-xs">Transactions</p><p className="text-sm font-semibold">{summary.count}</p></div>
              <div><p className="muted text-xs">Money out</p><p className="num text-sm font-semibold text-rose-500">{money(summary.debits)}</p></div>
              <div><p className="muted text-xs">Money in</p><p className="num text-sm font-semibold text-emerald-500">{money(summary.credits)}</p></div>
              {summary.duplicates > 0 && <div><p className="muted text-xs">Already in Orbit</p><p className="text-sm font-semibold text-amber-500">{summary.duplicates} skipped</p></div>}
              <div className="ml-auto flex gap-2">
                <button onClick={reset} className="btn-ghost"><RotateCcw size={15} />Start over</button>
                <button onClick={commit} disabled={!chosen.length || stage === 'saving'} className="btn-primary">{stage === 'saving' ? <Loader2 size={16} className="animate-spin" /> : `Import ${chosen.length}`}</button>
              </div>
            </Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Segmented size="sm" value={view} onChange={setView} layoutId="imp-view" options={[{ id: 'new', label: `New (${rows.filter((r) => !r.duplicate).length})` }, { id: 'dupes', label: `Duplicates (${summary.duplicates})` }, { id: 'all', label: 'All' }]} />
              <div className="flex gap-2 text-xs">
                <button onClick={() => setRows((rs) => rs.map((r) => (shown.includes(r) ? { ...r, kind: r.type === 'debit' ? 'expense' : 'income' } : r)))} className="btn-ghost px-2 py-1 text-xs">Include all shown</button>
                <button onClick={() => setRows((rs) => rs.map((r) => (shown.includes(r) ? { ...r, kind: 'skip' } : r)))} className="btn-ghost px-2 py-1 text-xs">Skip all shown</button>
              </div>
            </div>
            <Card className="overflow-hidden p-0">
              <div className="max-h-[65vh] overflow-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead className="sticky top-0 z-[1] bg-white/90 text-left text-[11px] uppercase tracking-wider text-slate-500 backdrop-blur dark:bg-ink-850/90">
                    <tr><th className="px-4 py-3">Date</th><th className="px-2 py-3">Description</th><th className="px-2 py-3 text-right">Amount</th><th className="px-2 py-3">Save as</th><th className="px-4 py-3">Category / source</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.05]">
                    {shown.map((r) => (
                      <tr key={r.id} className={cn('transition', r.kind === 'skip' && 'opacity-45')}>
                        <td className="whitespace-nowrap px-4 py-2 text-xs">{fmtDate(r.date, { day: 'numeric', month: 'short' })}</td>
                        <td className="px-2 py-2">
                          <input value={r.title} onChange={(e) => update(r.id, { title: e.target.value })} className="w-full rounded-lg bg-transparent px-2 py-1 outline-none ring-brand-500/30 focus:bg-white focus:ring-2 dark:focus:bg-white/5" maxLength={120} />
                          <p className="muted truncate px-2 text-[11px]" title={r.raw}>{r.duplicate === 'imported' ? 'Already imported · ' : r.duplicate === 'similar' ? `Looks like “${r.similarTo}” you logged · ` : ''}{r.raw}</p>
                        </td>
                        <td className={cn('num whitespace-nowrap px-2 py-2 text-right font-mono font-semibold', r.type === 'credit' ? 'text-emerald-500' : '')}>{r.type === 'credit' ? '+' : '−'}{money(r.amount)}</td>
                        <td className="px-2 py-2">
                          <select value={r.kind} onChange={(e) => update(r.id, { kind: e.target.value })} className="input py-1.5 text-xs">
                            <option value="expense">Expense</option><option value="income">Income</option><option value="skip">Skip</option>
                          </select>
                        </td>
                        <td className="px-4 py-2">
                          {r.kind === 'income' ? (
                            <select value={r.source} onChange={(e) => update(r.id, { source: e.target.value })} className="input py-1.5 text-xs">{Object.entries(INCOME_SOURCES).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}</select>
                          ) : r.kind === 'expense' ? (
                            <select value={r.category} onChange={(e) => update(r.id, { category: e.target.value })} className="input py-1.5 text-xs">{categories.map((c) => <option key={c._id} value={c._id}>{c.icon} {c.name}</option>)}</select>
                          ) : <span className="muted text-xs">Not imported</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!shown.length && <p className="muted p-8 text-center text-sm">Nothing in this view.</p>}
              </div>
            </Card>
            <p className="muted text-xs">Tip: transfers to your own accounts, credit card bill payments and money a friend paid you back are best set to Skip (or logged under Lent & borrowed) so they don't count twice.</p>
          </motion.div>
        )}

        {stage === 'done' && result && (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="glass liquid-border mx-auto flex max-w-lg flex-col items-center gap-3 p-10 text-center">
            <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}><CheckCircle2 size={56} className="text-emerald-500" /></motion.div>
            <p className="font-display text-2xl font-bold">Imported!</p>
            <p className="muted">{result.expenses} expense{result.expenses === 1 ? '' : 's'} and {result.incomes} income entr{result.incomes === 1 ? 'y' : 'ies'} added{result.skipped ? `, ${result.skipped} already there` : ''}.</p>
            <div className="mt-3 flex gap-2"><button onClick={reset} className="btn-outline">Import another</button><button onClick={() => navigate('/expenses')} className="btn-primary">See expenses</button></div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
