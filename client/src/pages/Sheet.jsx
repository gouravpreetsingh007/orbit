import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowDown, ArrowUp, Download, Paperclip, Printer } from 'lucide-react';
import Filters, { useUrlFilters } from '../components/Filters';
import { Card, Empty, PageHeader, Segmented, Skeleton, cn, useDebounced } from '../components/ui';
import { api, exportUrl, qs } from '../lib/api';
import { PAYMENT_LABELS, fmtDate, money, presetRange } from '../lib/format';
import { useUI } from '../hooks/useUI';
import { useAuth } from '../hooks/useAuth';

const COLS = [
  { id: 'date', label: 'Date', get: (e) => new Date(e.date).getTime() },
  { id: 'title', label: 'Description', get: (e) => e.title.toLowerCase() },
  { id: 'category', label: 'Category', get: (e) => e.category?.name || '' },
  { id: 'merchant', label: 'Merchant', get: (e) => (e.merchant || '').toLowerCase() },
  { id: 'paymentMethod', label: 'Paid with', get: (e) => e.paymentMethod },
  { id: 'amount', label: 'Amount', get: (e) => e.amount, right: true },
];

const weekKey = (d) => { const x = new Date(d); const day = (x.getDay() + 6) % 7; x.setDate(x.getDate() - day); return x.toDateString(); };

export default function Sheet() {
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useUrlFilters(params, setParams, presetRange('lastMonth'));
  const { categories, openExpense, openInvoices } = useUI();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState({ col: 'date', dir: 'asc' });
  const [group, setGroup] = useState('none');
  const dq = useDebounced(filters.q, 300);
  const key = JSON.stringify({ ...filters, q: dq });

  useEffect(() => {
    setLoading(true);
    const f = JSON.parse(key);
    api(`/expenses${qs({ ...f, limit: 500, sort: 'oldest' })}`).then(setData).catch(() => setData({ items: [], total: 0, sum: 0 })).finally(() => setLoading(false));
  }, [key]);
  useEffect(() => {
    const h = () => api(`/expenses${qs({ ...JSON.parse(key), limit: 500, sort: 'oldest' })}`).then(setData).catch(() => {});
    window.addEventListener('orbit:changed', h);
    return () => window.removeEventListener('orbit:changed', h);
  }, [key]);

  const rows = useMemo(() => {
    const col = COLS.find((c) => c.id === sort.col);
    const list = [...(data?.items || [])].sort((a, b) => { const x = col.get(a); const y = col.get(b); return (x > y ? 1 : x < y ? -1 : 0) * (sort.dir === 'asc' ? 1 : -1); });
    if (group === 'none') return [{ key: 'all', items: list }];
    const map = new Map();
    list.forEach((e) => {
      const k = group === 'category' ? e.category?._id : group === 'week' ? weekKey(e.date) : new Date(e.date).toDateString();
      if (!map.has(k)) map.set(k, { key: k, items: [], label: group === 'category' ? `${e.category?.icon} ${e.category?.name}` : group === 'week' ? `Week of ${fmtDate(k, { day: 'numeric', month: 'short' })}` : fmtDate(e.date, { weekday: 'short', day: 'numeric', month: 'short' }), color: group === 'category' ? e.category?.color : undefined });
      map.get(k).items.push(e);
    });
    const groups = [...map.values()];
    if (group === 'category') groups.sort((a, b) => b.items.reduce((s, e) => s + e.amount, 0) - a.items.reduce((s, e) => s + e.amount, 0));
    return groups;
  }, [data, sort, group]);

  const summary = useMemo(() => {
    const m = new Map();
    (data?.items || []).forEach((e) => { const k = e.category?._id; const cur = m.get(k) || { ...e.category, total: 0, count: 0 }; cur.total += e.amount; cur.count += 1; m.set(k, cur); });
    return [...m.values()].sort((a, b) => b.total - a.total);
  }, [data]);

  const total = data?.sum || 0;
  const days = filters.from && filters.to ? Math.max(1, Math.round((new Date(filters.to) - new Date(filters.from)) / 86400000) + 1) : null;
  const rangeText = filters.from || filters.to ? `${filters.from ? fmtDate(filters.from) : 'Start'} – ${filters.to ? fmtDate(filters.to) : 'Today'}` : 'All time';
  const clickSort = (col) => setSort((s) => ({ col, dir: s.col === col && s.dir === 'asc' ? 'desc' : 'asc' }));

  return (
    <>
      <PageHeader title="Expense sheet" subtitle="Pick a period, filter it down, then export or print a clean statement."
        actions={<><a href={exportUrl({ ...filters, q: dq })} className="btn-outline"><Download size={16} />Export CSV</a><button onClick={() => window.print()} className="btn-primary"><Printer size={16} />Print / PDF</button></>} />
      <Filters filters={filters} onChange={setFilters} categories={categories} showSort={false} />

      <Card className="print-area p-0">
        <div className="flex flex-col gap-4 border-b border-slate-200/70 p-5 dark:border-white/[0.06] md:flex-row md:items-end md:justify-between">
          <div>
            <p className="muted text-xs font-semibold uppercase tracking-wider">Statement · {user?.name}</p>
            <h2 className="mt-1 font-display text-xl font-bold">{rangeText}</h2>
            <p className="muted mt-0.5 text-sm">{data?.total ?? 0} expenses{days ? ` over ${days} days · ${money(total / days)}/day avg` : ''}</p>
          </div>
          <div className="text-left md:text-right">
            <p className="muted text-xs font-semibold uppercase tracking-wider">Total</p>
            <motion.p key={total} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="num font-display text-3xl font-bold text-grad">{money(total)}</motion.p>
          </div>
        </div>

        {summary.length > 0 && (
          <div className="border-b border-slate-200/70 p-5 dark:border-white/[0.06]">
            <div className="mb-2 flex h-3 w-full overflow-hidden rounded-full">
              {summary.map((c) => <motion.div key={c._id} initial={{ width: 0 }} animate={{ width: `${(c.total / total) * 100}%` }} transition={{ duration: 0.8 }} style={{ background: c.color }} title={`${c.name}: ${money(c.total)}`} />)}
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5">
              {summary.map((c) => <span key={c._id} className="flex items-center gap-1.5 text-xs"><span className="h-2 w-2 rounded-full" style={{ background: c.color }} />{c.name}<span className="num muted font-mono">{money(c.total)} · {((c.total / total) * 100).toFixed(0)}%</span></span>)}
            </div>
          </div>
        )}

        <div className="no-print flex items-center justify-between gap-3 px-5 py-3">
          <span className="muted text-xs">Group by</span>
          <Segmented size="sm" value={group} onChange={setGroup} layoutId="sheet-group" options={[{ id: 'none', label: 'None' }, { id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }, { id: 'category', label: 'Category' }]} />
        </div>

        {loading && !data ? <div className="space-y-2 p-5">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-9" />)}</div> : !data?.items.length ? (
          <Empty icon="📄" title="No expenses in this period" body="Change the dates or filters above." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="sticky top-0 bg-slate-50/95 text-left text-[11px] uppercase tracking-wider text-slate-500 backdrop-blur dark:bg-ink-900/95">
                <tr>
                  <th className="w-10 px-5 py-2.5 font-semibold">#</th>
                  {COLS.map((c) => (
                    <th key={c.id} className={cn('px-3 py-2.5 font-semibold', c.right && 'text-right')}>
                      <button onClick={() => clickSort(c.id)} className={cn('inline-flex items-center gap-1 hover:text-brand-500', sort.col === c.id && 'text-brand-500')}>
                        {c.label}{sort.col === c.id && (sort.dir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                      </button>
                    </th>
                  ))}
                  <th className="px-3 py-2.5 pr-5 text-center font-semibold">Bill</th>
                </tr>
              </thead>
              <tbody>
                {(() => { let n = 0; return rows.map((g) => (
                  <GroupRows key={g.key} group={g} showHeader={group !== 'none'} start={(n += g.items.length) - g.items.length} openExpense={openExpense} openInvoices={openInvoices} />
                )); })()}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 font-semibold dark:border-white/15">
                  <td className="px-5 py-3" colSpan={6}>Total · {data.items.length} items</td>
                  <td className="num px-3 py-3 text-right font-mono">{money(total)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <p className="hidden p-5 text-xs print:block">Generated by Orbit on {new Date().toLocaleString()}</p>
      </Card>
    </>
  );
}

function GroupRows({ group, showHeader, start, openExpense, openInvoices }) {
  const sum = group.items.reduce((s, e) => s + e.amount, 0);
  return (
    <>
      {showHeader && (
        <tr className="bg-slate-100/70 dark:bg-white/[0.03]">
          <td colSpan={6} className="px-5 py-2 text-xs font-semibold" style={{ color: group.color }}>{group.label} <span className="muted font-normal">· {group.items.length}</span></td>
          <td className="num px-3 py-2 text-right font-mono text-xs font-semibold">{money(sum)}</td><td />
        </tr>
      )}
      {group.items.map((e, i) => (
        <tr key={e._id} onClick={() => openExpense(e)} className="cursor-pointer border-b border-slate-100 transition hover:bg-brand-500/[0.04] dark:border-white/[0.04]">
          <td className="muted num px-5 py-2.5 font-mono text-xs">{start + i + 1}</td>
          <td className="num whitespace-nowrap px-3 py-2.5 font-mono text-xs">{fmtDate(e.date, { day: '2-digit', month: 'short', year: '2-digit' })}</td>
          <td className="max-w-[240px] truncate px-3 py-2.5 font-medium">{e.title}{e.notes && <span className="muted ml-2 text-xs font-normal">{e.notes}</span>}</td>
          <td className="whitespace-nowrap px-3 py-2.5"><span className="inline-flex items-center gap-1.5 text-xs"><span className="h-2 w-2 rounded-full" style={{ background: e.category?.color }} />{e.category?.name}</span></td>
          <td className="muted max-w-[140px] truncate px-3 py-2.5 text-xs">{e.merchant || '—'}</td>
          <td className="muted px-3 py-2.5 text-xs">{PAYMENT_LABELS[e.paymentMethod]}</td>
          <td className="num whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold">{money(e.amount)}</td>
          <td className="px-3 py-2.5 pr-5 text-center" onClick={(ev) => ev.stopPropagation()}>
            {e.attachments?.length > 0 ? <button onClick={() => openInvoices(e.attachments.map((a) => ({ expense: e, attachment: a })))} className="text-brand-500 hover:scale-110"><Paperclip size={14} /></button> : <span className="muted">·</span>}
          </td>
        </tr>
      ))}
    </>
  );
}
