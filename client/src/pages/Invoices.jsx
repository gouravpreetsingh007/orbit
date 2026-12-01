import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { FileText, Search } from 'lucide-react';
import { Card, Empty, PageHeader, Segmented, Skeleton } from '../components/ui';
import { useData } from '../hooks/useData';
import { useUI } from '../hooks/useUI';
import { fileUrl } from '../lib/api';
import { fmtDate, fileSize, money } from '../lib/format';

export default function Invoices() {
  const { data, loading } = useData('/expenses/invoices/all');
  const { openInvoices, openExpense } = useUI();
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState('');

  const list = useMemo(() => (data?.invoices || []).filter((i) => (kind === 'all' || (kind === 'pdf' ? i.mimeType === 'application/pdf' : i.mimeType !== 'application/pdf'))
    && (!q || `${i.expense.title} ${i.expense.merchant} ${i.originalName}`.toLowerCase().includes(q.toLowerCase()))), [data, kind, q]);
  const items = list.map((i) => ({ expense: i.expense, attachment: i }));
  const totalSize = (data?.invoices || []).reduce((s, i) => s + i.size, 0);

  return (
    <>
      <PageHeader title="Invoice vault" subtitle={data ? `${data.invoices.length} files · ${fileSize(totalSize)}` : 'Every receipt in one place'}
        actions={<Segmented size="sm" value={kind} onChange={setKind} layoutId="inv-kind" options={[{ id: 'all', label: 'All' }, { id: 'image', label: 'Images' }, { id: 'pdf', label: 'PDFs' }]} />} />
      <div className="relative mb-5 max-w-md"><Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-10" placeholder="Search invoices…" value={q} onChange={(e) => setQ(e.target.value)} /></div>

      {loading && !data ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="aspect-[3/4]" />)}</div> : !list.length ? (
        <Card><Empty icon="🧾" title="No invoices yet" body="Attach a photo or PDF of the bill when you add or edit an expense. They'll all show up here." /></Card>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {list.map((inv, i) => (
            <motion.div key={inv._id} initial={{ opacity: 0, y: 14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: Math.min(i, 15) * 0.03 }} whileHover={{ y: -5 }}
              className="glass group overflow-hidden p-0">
              <button onClick={() => openInvoices(items, i)} className="relative block aspect-[3/4] w-full overflow-hidden bg-slate-100 dark:bg-white/[0.03]">
                {inv.mimeType === 'application/pdf'
                  ? <div className="flex h-full flex-col items-center justify-center gap-2 text-rose-500"><FileText size={42} strokeWidth={1.4} /><span className="text-xs font-semibold">PDF</span></div>
                  : <img src={fileUrl(inv.expense._id, inv._id)} alt={inv.originalName} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-3 pt-10 text-left text-white">
                  <p className="num font-mono text-sm font-bold">{money(inv.expense.amount)}</p>
                  <p className="text-[11px] text-white/70">{fmtDate(inv.expense.date)}</p>
                </div>
              </button>
              <button onClick={() => openExpense({ ...inv.expense, _id: inv.expense._id })} className="block w-full px-3 py-2.5 text-left">
                <p className="truncate text-sm font-medium">{inv.expense.category?.icon} {inv.expense.title}</p>
                <p className="muted truncate text-[11px]">{inv.originalName} · {fileSize(inv.size)}</p>
              </button>
            </motion.div>
          ))}
        </div>
      )}
    </>
  );
}
