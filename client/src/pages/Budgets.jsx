import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, Save, Sparkles, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Card, PageHeader, Progress, Skeleton, cn } from '../components/ui';
import Insights from '../components/Insights';
import { useData, notifyChanged } from '../hooks/useData';
import { useAuth } from '../hooks/useAuth';
import { api } from '../lib/api';
import { currencySymbol, money } from '../lib/format';

const NEEDS = ['Rent', 'Groceries', 'Bills & Utilities', 'Transport', 'Health', 'Education'];
const STATUS = {
  over: { label: 'Over', cls: 'bg-rose-500/15 text-rose-500' },
  risk: { label: 'At risk', cls: 'bg-amber-500/15 text-amber-500' },
  close: { label: 'Close', cls: 'bg-yellow-500/15 text-yellow-600 dark:text-yellow-400' },
  ok: { label: 'On track', cls: 'bg-emerald-500/15 text-emerald-500' },
  none: { label: 'No budget', cls: 'bg-slate-500/10 text-slate-500' },
};

export default function Budgets() {
  const { data, loading } = useData('/analytics/budgets');
  const { user, setUser } = useAuth();
  const [draft, setDraft] = useState({});
  const [overall, setOverall] = useState('');
  const [income, setIncome] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data) return;
    setDraft(Object.fromEntries(data.categories.map((c) => [c._id, c.budget ? String(c.budget) : ''])));
    setOverall(user?.monthlyBudget ? String(user.monthlyBudget) : '');
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const sumCats = useMemo(() => Object.values(draft).reduce((s, v) => s + (Number(v) || 0), 0), [draft]);
  const dirty = data && (data.categories.some((c) => String(c.budget || '') !== (draft[c._id] || '')) || String(user?.monthlyBudget || '') !== overall);

  const applySuggested = () => {
    setDraft(Object.fromEntries(data.categories.map((c) => [c._id, c.suggested ? String(c.suggested) : ''])));
    setOverall(String(data.suggestedTotal));
    toast('Suggestions applied', { description: 'Based on your last 3 months plus a little headroom. Save to keep them.' });
  };

  // 50/30/20 budget maker: needs 50%, wants 30%, savings 20%, split by your history.
  const makeFromIncome = () => {
    const inc = Number(income);
    if (!(inc > 0)) return toast.error('Enter your monthly income first');
    const weight = (c) => Math.max(c.average, c.spent, 1);
    const needs = data.categories.filter((c) => NEEDS.includes(c.name));
    const wants = data.categories.filter((c) => !NEEDS.includes(c.name));
    const split = (list, pot) => { const w = list.reduce((s, c) => s + weight(c), 0); return list.map((c) => [c._id, String(Math.round((pot * weight(c)) / w / 100) * 100)]); };
    setDraft(Object.fromEntries([...split(needs, inc * 0.5), ...split(wants, inc * 0.3)]));
    setOverall(String(Math.round(inc * 0.8)));
    toast.success('Budget drafted with the 50/30/20 rule', { description: `${money(inc * 0.2)} a month goes to savings. Tweak anything, then save.` });
  };

  async function save() {
    setSaving(true);
    try {
      const r = await api('/categories/budgets', { method: 'PUT', body: { budgets: Object.entries(draft).map(([id, b]) => ({ id, budget: Number(b) || 0 })), monthlyBudget: Number(overall) || 0 } });
      setUser(r.user); notifyChanged();
      toast.success('Budgets saved');
    } catch (e) { toast.error(e.message); } finally { setSaving(false); }
  }

  if (loading && !data) return <><PageHeader title="Budgets" /><div className="space-y-4"><Skeleton className="h-40" /><Skeleton className="h-96" /></div></>;
  const o = data.overall;
  const monthName = new Date(data.month).toLocaleString('en', { month: 'long' });

  return (
    <>
      <PageHeader title="Budget planner" subtitle={`${monthName} · day ${data.dayOfMonth} of ${data.daysInMonth} · ${data.daysLeft} days left`}
        actions={<><button onClick={applySuggested} className="btn-outline"><Sparkles size={16} />Use suggestions</button><button onClick={save} disabled={!dirty || saving} className="btn-primary">{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}Save</button></>} />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <Ring pct={o.pct || 0} />
            <div className="flex-1 space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <Stat label="Spent" value={money(o.spent)} />
                <Stat label="Remaining" value={o.budget ? money(o.remaining) : '—'} tone={o.remaining < 0 ? 'bad' : 'good'} />
                <Stat label="Projected" value={money(o.projected)} tone={o.budget && o.projected > o.budget ? 'bad' : undefined} />
              </div>
              <div>
                <label className="label">Monthly budget</label>
                <div className="relative max-w-xs">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-slate-400">{currencySymbol()}</span>
                  <input className="input pl-8 font-mono font-semibold" inputMode="numeric" value={overall} onChange={(e) => setOverall(e.target.value.replace(/\D/g, ''))} placeholder={sumCats ? String(sumCats) : 'e.g. 50000'} />
                </div>
                <p className="muted mt-1 text-xs">Category budgets add up to {money(sumCats)}{Number(overall) && sumCats > Number(overall) ? <span className="text-amber-500"> · {money(sumCats - Number(overall))} more than your monthly budget</span> : ''}.</p>
              </div>
            </div>
          </div>
        </Card>

        <Card className="relative overflow-hidden">
          <div className="absolute -right-10 -top-10 h-36 w-36 rounded-full bg-fuchsia-500/20 blur-3xl" />
          <div className="relative">
            <div className="flex items-center gap-2"><Wand2 size={17} className="text-brand-500" /><h3 className="font-display font-semibold">Budget maker</h3></div>
            <p className="muted mt-1 text-sm">Enter your take-home income and I'll draft a 50/30/20 plan (needs / wants / savings) shaped by how you actually spend.</p>
            <div className="mt-4 flex gap-2">
              <div className="relative flex-1">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-slate-400">{currencySymbol()}</span>
                <input className="input pl-8 font-mono" inputMode="numeric" placeholder="Monthly income" value={income} onChange={(e) => setIncome(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && makeFromIncome()} />
              </div>
              <button onClick={makeFromIncome} className="btn-primary">Draft</button>
            </div>
            {Number(income) > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                {[['Needs', 0.5, '#06b6d4'], ['Wants', 0.3, '#d946ef'], ['Savings', 0.2, '#10b981']].map(([l, p, c]) => (
                  <div key={l} className="rounded-xl p-2" style={{ background: `${c}15` }}><p className="font-semibold" style={{ color: c }}>{l}</p><p className="num font-mono">{money(Number(income) * p)}</p></div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      <Card className="mt-5 p-0">
        <div className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-slate-200/70 px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-white/[0.06] md:grid-cols-[minmax(0,1.6fr)_minmax(0,2fr)_110px_150px]">
          <span>Category</span><span className="hidden md:block">This month</span><span className="hidden text-right md:block">Suggested</span><span className="text-right">Budget</span>
        </div>
        {data.categories.map((c, i) => {
          const b = Number(draft[c._id]) || 0;
          const pct = b ? (c.spent / b) * 100 : 0;
          const st = !b ? 'none' : c.spent > b ? 'over' : c.projected > b ? 'risk' : pct >= 75 ? 'close' : 'ok';
          return (
            <motion.div key={c._id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
              className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-slate-100 px-5 py-3.5 last:border-0 dark:border-white/[0.04] md:grid-cols-[minmax(0,1.6fr)_minmax(0,2fr)_110px_150px]">
              <div className="flex min-w-0 items-center gap-3">
                <span className="text-xl">{c.icon}</span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{c.name}</p>
                  <span className={cn('mt-0.5 inline-block rounded-md px-1.5 py-0.5 text-[10px] font-semibold', STATUS[st].cls)}>{STATUS[st].label}</span>
                </div>
              </div>
              <div className="col-span-2 row-start-2 md:col-span-1 md:row-start-auto">
                <div className="mb-1 flex justify-between text-xs"><span className="num font-mono">{money(c.spent)}{b ? <span className="muted"> / {money(b)}</span> : ''}</span><span className="muted">proj. {money(c.projected)}</span></div>
                <Progress value={b ? pct : 0} color={c.color} height={7} />
              </div>
              <button onClick={() => setDraft((d) => ({ ...d, [c._id]: String(c.suggested) }))} disabled={!c.suggested} title={`Avg ${money(c.average)}/month`}
                className="num hidden text-right font-mono text-xs text-brand-500 hover:underline disabled:text-slate-400 disabled:no-underline md:block">{c.suggested ? money(c.suggested) : '—'}</button>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">{currencySymbol()}</span>
                <input className="input py-2 pl-7 text-right font-mono" inputMode="numeric" placeholder="0" value={draft[c._id] || ''} onChange={(e) => setDraft((d) => ({ ...d, [c._id]: e.target.value.replace(/\D/g, '') }))} />
              </div>
            </motion.div>
          );
        })}
      </Card>

      <div className="mt-6"><Insights title="Suggestions for you" /></div>
    </>
  );
}

function Stat({ label, value, tone }) {
  return <div><p className="muted text-[11px] font-semibold uppercase tracking-wider">{label}</p><p className={cn('num mt-0.5 font-display text-lg font-bold', tone === 'bad' && 'text-rose-500', tone === 'good' && 'text-emerald-500')}>{value}</p></div>;
}

function Ring({ pct }) {
  const r = 52; const c = 2 * Math.PI * r; const v = Math.min(pct, 100);
  const color = pct > 100 ? '#f43f5e' : pct > 85 ? '#f59e0b' : 'url(#ringg)';
  return (
    <div className="relative mx-auto h-36 w-36 shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <defs><linearGradient id="ringg"><stop offset="0" stopColor="#8b5cf6" /><stop offset="1" stopColor="#06b6d4" /></linearGradient></defs>
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="11" className="stroke-slate-200 dark:stroke-white/[0.06]" />
        <motion.circle cx="60" cy="60" r={r} fill="none" strokeWidth="11" strokeLinecap="round" stroke={color} strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c - (v / 100) * c }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="num font-display text-3xl font-bold">{Math.round(pct)}%</span>
        <span className="muted text-[11px]">of budget</span>
      </div>
    </div>
  );
}
