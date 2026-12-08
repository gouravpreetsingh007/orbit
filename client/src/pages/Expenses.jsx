import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Download, FileText, Loader2, Paperclip, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import Filters, { useUrlFilters } from '../components/Filters';
import { Card, CategoryIcon, Empty, PageHeader, Skeleton, cn, useDebounced } from '../components/ui';
import { api, exportUrl, fileUrl, qs } from '../lib/api';
import { PAYMENT_LABELS, fmtDay, money } from '../lib/format';
import { useUI } from '../hooks/useUI';
import { notifyChanged } from '../hooks/useData';

const PAGE = 40;

export default function Expenses() {
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useUrlFilters(params, setParams);
  const { categories, openExpense, openInvoices } = useUI();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ total: 0, sum: 0, pages: 1 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(new Set());
  const dq = useDebounced(filters.q, 300);
  const query = useMemo(() => ({ ...filters, q: dq }), [JSON.stringify({ ...filters, q: dq })]); // eslint-disable-line react-hooks/exhaustive-deps

  async function load(p = 1, append = false) {
    setLoading(true);
    try {
      const r = await api(`/expenses${qs({ ...query, page: p, limit: PAGE })}`);
      setItems((cur) => (append ? [...cur, ...r.items] : r.items));
      setMeta({ total: r.total, sum: r.sum, pages: r.pages });
      setPage(p);
    } catch (e) { toast.error(e.message); } finally { setLoading(false); }
  }

  useEffect(() => { load(1); setSelected(new Set()); }, [query]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = () => load(1);
    window.addEventListener('orbit:changed', h);
    return () => window.removeEventListener('orbit:changed', h);
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    if (!['newest', 'oldest', undefined].includes(filters.sort)) return [{ key: 'all', label: null, items }];
    const map = new Map();
    items.forEach((e) => { const k = new Date(e.date).toDateString(); if (!map.has(k)) map.set(k, []); map.get(k).push(e); });
    return [...map.entries()].map(([k, list]) => ({ key: k, label: fmtDay(list[0].date), total: list.reduce((s, e) => s + e.amount, 0), items: list }));
  }, [items, filters.sort]);

  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const bulkDelete = async () => {
    try {
      const r = await api('/expenses/bulk-delete', { method: 'POST', body: { ids: [...selected] } });
      toast.success(`Deleted ${r.deleted} expense${r.deleted === 1 ? '' : 's'}`);
      setSelected(new Set()); notifyChanged();
    } catch (e) { toast.error(e.message); }
  };
  const selectedSum = items.filter((i) => selected.has(i._id)).reduce((s, e) => s + e.amount, 0);

  return (
    <>
      <PageHeader title="Expenses" subtitle={`${meta.total} expense${meta.total === 1 ? '' : 's'} · ${money(meta.sum)} total`}
        actions={<><a href={exportUrl(query)} className="btn-outline"><Download size={16} />CSV</a><button onClick={() => openExpense({})} className="btn-primary"><Plus size={16} />Add</button></>} />
      <Filters filters={filters} onChange={setFilters} categories={categories} />

      <AnimatePresence>
        {selected.size > 0 && (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}
            className="glass-strong fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 lg:bottom-6 z-40 flex -translate-x-1/2 items-center gap-4 px-5 py-3">
            <span className="text-sm"><b>{selected.size}</b> selected · <span className="num font-mono">{money(selectedSum)}</span></span>
            <button onClick={() => setSelected(new Set())} className="btn-ghost py-1.5 text-xs">Clear</button>
            <button onClick={bulkDelete} className="btn py-1.5 text-xs bg-rose-500 text-white hover:bg-rose-600"><Trash2 size={14} />Delete</button>
          </motion.div>
        )}
      </AnimatePresence>

      {loading && !items.length ? (
        <div className="space-y-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : !items.length ? (
        <Card><Empty icon="🔭" title="No expenses match" body="Try clearing a filter, or add something new." action={<button onClick={() => openExpense({})} className="btn-primary"><Plus size={16} />Add expense</button>} /></Card>
      ) : (
        <div className="space-y-5">
          {groups.map((g) => (
            <div key={g.key}>
              {g.label && (
                <div className="mb-2 flex items-center justify-between px-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">{g.label}</h3>
                  <span className="num muted font-mono text-xs">{money(g.total)}</span>
                </div>
              )}
              <Card className="divide-y divide-slate-200/70 p-0 dark:divide-white/[0.05]">
                {g.items.map((e, i) => (
                  <motion.div key={e._id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.025 }}
                    className={cn('group flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50/80 dark:hover:bg-white/[0.02]', selected.has(e._id) && 'bg-brand-500/[0.06]')}>
                    <button onClick={() => toggle(e._id)} aria-label="Select"
                      className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-md border transition', selected.has(e._id) ? 'border-brand-500 bg-brand-500 text-white' : 'border-slate-300 opacity-40 group-hover:opacity-100 dark:border-white/20')}>
                      {selected.has(e._id) && <Check size={13} strokeWidth={3} />}
                    </button>
                    <button onClick={() => openExpense(e)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <CategoryIcon category={e.category} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{e.title}</p>
                        <p className="muted flex flex-wrap items-center gap-x-1.5 text-xs">
                          <span style={{ color: e.category?.color }}>{e.category?.name}</span>
                          {e.merchant && <>· <span>{e.merchant}</span></>}
                          · <span>{PAYMENT_LABELS[e.paymentMethod]}</span>
                          {!g.label && <>· <span>{fmtDay(e.date)}</span></>}
                          {e.tags?.filter((t) => t !== 'via-chat').map((t) => <span key={t} className="rounded bg-slate-100 px-1.5 text-[10px] dark:bg-white/[0.06]">#{t}</span>)}
                          {e.tags?.includes('via-chat') && <span className="rounded bg-brand-500/10 px-1.5 text-[10px] text-brand-500">✦ chat</span>}
                        </p>
                      </div>
                    </button>
                    {e.attachments?.length > 0 && (
                      <button onClick={() => openInvoices(e.attachments.map((a) => ({ expense: e, attachment: a })))} className="relative hidden h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 sm:block dark:border-white/10" title="View invoice">
                        {e.attachments[0].mimeType === 'application/pdf'
                          ? <div className="grid h-full place-items-center text-rose-500"><FileText size={18} /></div>
                          : <img src={fileUrl(e._id, e.attachments[0]._id)} alt="" className="h-full w-full object-cover" loading="lazy" />}
                        {e.attachments.length > 1 && <span className="absolute bottom-0 right-0 rounded-tl bg-black/70 px-1 text-[9px] text-white">+{e.attachments.length - 1}</span>}
                      </button>
                    )}
                    {e.attachments?.length > 0 && <Paperclip size={14} className="text-slate-400 sm:hidden" />}
                    <span className="num w-24 text-right font-mono text-sm font-semibold">{money(e.amount)}</span>
                  </motion.div>
                ))}
              </Card>
            </div>
          ))}
          {page < meta.pages && (
            <div className="flex justify-center"><button onClick={() => load(page + 1, true)} disabled={loading} className="btn-outline">{loading ? <Loader2 size={16} className="animate-spin" /> : `Load more (${meta.total - items.length} left)`}</button></div>
          )}
        </div>
      )}
    </>
  );
}
