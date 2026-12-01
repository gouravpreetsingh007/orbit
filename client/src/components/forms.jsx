import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Field, FormError, Modal, ModalHeader, MoneyInput, Segmented, SuggestInput, cn } from './ui';
import { api } from '../lib/api';
import { FREQUENCIES, INCOME_SOURCES, PAYMENT_LABELS, money, toInputDate } from '../lib/format';
import { notifyChanged, useData } from '../hooks/useData';
import { celebrate } from '../lib/effects';

/** Names of people from loans and splits, for autocomplete. */
export function usePeople(active = true) {
  const { data } = useData('/loans/people', { skip: !active });
  return useMemo(() => (data?.people || []).map((p) => p.name), [data]);
}

function useSubmit(onDone) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn) => {
    setError(''); setSaving(true);
    try { const r = await fn(); notifyChanged(); onDone?.(r); return r; } catch (e) { setError(e.message); return null; } finally { setSaving(false); }
  };
  return { saving, error, setError, run };
}

function Footer({ saving, onClose, onDelete, label }) {
  return (
    <div className="flex items-center justify-between gap-3 pt-1">
      {onDelete ? <button type="button" onClick={onDelete} disabled={saving} className="btn-ghost text-rose-500 hover:bg-rose-500/10"><Trash2 size={16} />Delete</button> : <span />}
      <div className="flex gap-2">
        <button type="button" onClick={onClose} className="btn-outline">Cancel</button>
        <button type="submit" disabled={saving} className="btn-primary min-w-[120px]">{saving ? <Loader2 size={16} className="animate-spin" /> : label}</button>
      </div>
    </div>
  );
}

const Chips = ({ options, value, onChange }) => (
  <div className="flex flex-wrap gap-2">
    {options.map((o) => {
      const active = value === o.id;
      return (
        <button type="button" key={o.id} onClick={() => onChange(o.id)}
          className={cn('chip cursor-pointer transition', active ? 'scale-[1.03]' : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:text-slate-300')}
          style={active ? { background: `${o.color}22`, borderColor: o.color, color: o.color, boxShadow: `0 0 0 3px ${o.color}22` } : undefined}>
          {o.icon && <span>{o.icon}</span>}{o.label}
        </button>
      );
    })}
  </div>
);

const sourceOptions = Object.entries(INCOME_SOURCES).map(([id, s]) => ({ id, ...s }));
const addMonth = (ymd) => { const d = new Date(`${ymd}T12:00:00`); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return toInputDate(d); };

/* ------------------------------ Income ------------------------------ */
export function IncomeForm({ open, income, onClose }) {
  const isEdit = Boolean(income?._id);
  const [f, setF] = useState({});
  const [repeat, setRepeat] = useState(false);
  const { saving, error, setError, run } = useSubmit(onClose);
  useEffect(() => {
    if (!open) return;
    setError(''); setRepeat(false);
    setF(isEdit ? { title: income.title, amount: String(income.amount), date: toInputDate(income.date), source: income.source, notes: income.notes || '' }
      : { title: '', amount: '', date: toInputDate(), source: 'salary', notes: '', ...income });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));

  const submit = (e) => {
    e.preventDefault();
    const title = f.title.trim() || INCOME_SOURCES[f.source]?.label;
    if (!(Number(f.amount) > 0)) return setError('Enter an amount greater than 0');
    return run(async () => {
      const body = { ...f, title, amount: Number(f.amount) };
      const r = await api(isEdit ? `/income/${income._id}` : '/income', { method: isEdit ? 'PATCH' : 'POST', body });
      if (repeat) await api('/recurring', { method: 'POST', body: { kind: 'income', title, amount: body.amount, source: f.source, frequency: 'monthly', startDate: addMonth(f.date) } });
      toast.success(isEdit ? 'Income updated' : 'Income added', { description: `${title} · ${money(body.amount)}${repeat ? ' · repeats monthly' : ''}` });
      return r;
    });
  };
  const remove = () => run(async () => { await api(`/income/${income._id}`, { method: 'DELETE' }); toast.success('Income deleted'); });

  return (
    <Modal open={open} onClose={onClose}>
      <ModalHeader title={isEdit ? 'Edit income' : 'Add income'} subtitle="Salary, freelance work, refunds, anything that came in" onClose={onClose} />
      <form onSubmit={submit} className="space-y-5 px-6 py-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_170px]">
          <Field label="What was it?" htmlFor="i-title"><input id="i-title" autoFocus className="input" placeholder={INCOME_SOURCES[f.source]?.label || 'Salary'} value={f.title || ''} onChange={set('title')} maxLength={120} /></Field>
          <Field label="Amount" htmlFor="i-amt"><MoneyInput id="i-amt" value={f.amount || ''} onChange={set('amount')} /></Field>
        </div>
        <Field label="Source"><Chips options={sourceOptions} value={f.source} onChange={set('source')} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" htmlFor="i-date"><input id="i-date" type="date" className="input" value={f.date || ''} onChange={set('date')} /></Field>
          <Field label="Notes" htmlFor="i-notes"><input id="i-notes" className="input" placeholder="Optional" value={f.notes || ''} onChange={set('notes')} maxLength={1000} /></Field>
        </div>
        {!isEdit && (
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200/80 bg-white/50 px-4 py-3 text-sm dark:border-white/10 dark:bg-white/[0.03]">
            <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} className="h-4 w-4 accent-violet-500" />
            <span><span className="font-medium">Repeats every month</span><span className="muted block text-xs">Orbit adds it automatically from {f.date ? new Date(`${addMonth(f.date)}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'next month'}</span></span>
          </label>
        )}
        <FormError error={error} />
        <Footer saving={saving} onClose={onClose} onDelete={isEdit ? remove : null} label={isEdit ? 'Save' : 'Add income'} />
      </form>
    </Modal>
  );
}

/* ------------------------------ Loans ------------------------------ */
export function LoanForm({ open, loan, onClose }) {
  const isEdit = Boolean(loan?._id);
  const people = usePeople(open);
  const [f, setF] = useState({});
  const { saving, error, setError, run } = useSubmit(onClose);
  useEffect(() => {
    if (!open) return;
    setError('');
    setF(isEdit
      ? { direction: loan.direction, person: loan.person, amount: String(loan.amount), date: toInputDate(loan.date), dueDate: loan.dueDate ? toInputDate(loan.dueDate) : '', reason: loan.reason || '', notes: loan.notes || '' }
      : { direction: 'lent', person: '', amount: '', date: toInputDate(), dueDate: '', reason: '', notes: '', ...loan });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const lent = f.direction === 'lent';

  const submit = (e) => {
    e.preventDefault();
    if (!f.person?.trim()) return setError(lent ? 'Who did you lend it to?' : 'Who did you borrow from?');
    if (!(Number(f.amount) > 0)) return setError('Enter an amount greater than 0');
    return run(async () => {
      const r = await api(isEdit ? `/loans/${loan._id}` : '/loans', { method: isEdit ? 'PATCH' : 'POST', body: { ...f, amount: Number(f.amount) } });
      toast.success(isEdit ? 'Updated' : lent ? `Lent ${money(f.amount)} to ${r.loan.person}` : `Borrowed ${money(f.amount)} from ${r.loan.person}`);
      return r;
    });
  };
  const remove = () => run(async () => { await api(`/loans/${loan._id}`, { method: 'DELETE' }); toast.success('Deleted'); });

  return (
    <Modal open={open} onClose={onClose}>
      <ModalHeader title={isEdit ? 'Edit entry' : lent ? 'Money you lent' : 'Money you borrowed'} subtitle="Track it until every rupee is back" onClose={onClose} />
      <form onSubmit={submit} className="space-y-5 px-6 py-5">
        <Segmented value={f.direction} onChange={set('direction')} layoutId="loan-dir" options={[{ id: 'lent', label: '↗ I lent money' }, { id: 'borrowed', label: '↙ I borrowed money' }]} />
        <div className="grid gap-4 sm:grid-cols-[1fr_170px]">
          <Field label={lent ? 'Lent to' : 'Borrowed from'} htmlFor="l-person"><SuggestInput id="l-person" autoFocus value={f.person || ''} onChange={set('person')} options={people} placeholder="Name" /></Field>
          <Field label="Amount" htmlFor="l-amt"><MoneyInput id="l-amt" value={f.amount || ''} onChange={set('amount')} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" htmlFor="l-date"><input id="l-date" type="date" className="input" value={f.date || ''} onChange={set('date')} /></Field>
          <Field label={lent ? 'Expect it back by' : 'Pay back by'} htmlFor="l-due" hint="Optional, used for reminders"><input id="l-due" type="date" className="input" value={f.dueDate || ''} onChange={set('dueDate')} /></Field>
        </div>
        <Field label="What for?" htmlFor="l-reason"><input id="l-reason" className="input" placeholder="Rent, trip, emergency…" value={f.reason || ''} onChange={set('reason')} maxLength={200} /></Field>
        <FormError error={error} />
        <Footer saving={saving} onClose={onClose} onDelete={isEdit ? remove : null} label={isEdit ? 'Save' : 'Save'} />
      </form>
    </Modal>
  );
}

export function RepayForm({ open, loan, onClose }) {
  const [f, setF] = useState({ amount: '', date: toInputDate(), note: '' });
  const { saving, error, setError, run } = useSubmit(onClose);
  useEffect(() => { if (open && loan) { setError(''); setF({ amount: String(loan.outstanding), date: toInputDate(), note: '' }); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!loan) return null;
  const lent = loan.direction === 'lent';
  const submit = (e) => {
    e.preventDefault();
    if (!(Number(f.amount) > 0)) return setError('Enter an amount greater than 0');
    return run(async () => {
      const r = await api(`/loans/${loan._id}/payments`, { method: 'POST', body: { ...f, amount: Number(f.amount) } });
      if (r.settled) { celebrate(); toast.success(`All settled with ${loan.person} 🎉`); } else toast.success(`${money(f.amount)} recorded`, { description: `${money(r.loan.outstanding)} left` });
      return r;
    });
  };
  const quick = [['Full', loan.outstanding], ['Half', Math.round(loan.outstanding / 2)]];
  return (
    <Modal open={open} onClose={onClose}>
      <ModalHeader title={lent ? `${loan.person} paid you back` : `You paid ${loan.person} back`} subtitle={`${money(loan.outstanding)} of ${money(loan.amount)} is still open`} onClose={onClose} />
      <form onSubmit={submit} className="space-y-5 px-6 py-5">
        <Field label="Amount" htmlFor="r-amt">
          <MoneyInput id="r-amt" autoFocus value={f.amount} onChange={(v) => setF((x) => ({ ...x, amount: v }))} />
          <div className="mt-2 flex gap-2">{quick.map(([l, v]) => <button type="button" key={l} onClick={() => setF((x) => ({ ...x, amount: String(v) }))} className="chip border-slate-200 hover:border-brand-400 dark:border-white/10">{l} · {money(v)}</button>)}</div>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" htmlFor="r-date"><input id="r-date" type="date" className="input" value={f.date} onChange={(e) => setF((x) => ({ ...x, date: e.target.value }))} /></Field>
          <Field label="Note" htmlFor="r-note"><input id="r-note" className="input" placeholder="Optional" value={f.note} onChange={(e) => setF((x) => ({ ...x, note: e.target.value }))} maxLength={200} /></Field>
        </div>
        <FormError error={error} />
        <Footer saving={saving} onClose={onClose} label="Record" />
      </form>
    </Modal>
  );
}

/* ------------------------------ Splits ------------------------------ */
export function SplitForm({ open, split, categories = [], onClose }) {
  const isEdit = Boolean(split?._id);
  const known = usePeople(open);
  const [f, setF] = useState({});
  const [people, setPeople] = useState([]); // [{ person, amount }]
  const [mode, setMode] = useState('equal');
  const [newName, setNewName] = useState('');
  const { saving, error, setError, run } = useSubmit(onClose);

  useEffect(() => {
    if (!open) return;
    setError(''); setNewName('');
    if (isEdit) {
      setF({ title: split.title, total: String(split.total), date: toInputDate(split.date), paidBy: split.paidBy, category: split.category?._id || split.category || '', notes: split.notes || '', logMyShare: Boolean(split.expense) });
      setPeople(split.shares.map((s) => ({ person: s.person, amount: String(s.amount) })));
      const equal = split.shares.every((s) => Math.abs(s.amount - split.shares[0].amount) < 0.02);
      setMode(equal ? 'equal' : 'custom');
    } else {
      setF({ title: '', total: '', date: toInputDate(), paidBy: 'me', category: categories.find((c) => /food/i.test(c.name))?._id || '', notes: '', logMyShare: true });
      setPeople([{ person: 'me', amount: '' }]); setMode('equal');
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = Number(f.total) || 0;
  const shares = useMemo(() => {
    if (mode !== 'equal' || !people.length) return people.map((p) => ({ ...p, amount: Number(p.amount) || 0 }));
    const each = Math.floor((total / people.length) * 100) / 100;
    const rest = Math.round((total - each * people.length) * 100) / 100;
    return people.map((p, i) => ({ person: p.person, amount: Math.round((each + (i === 0 ? rest : 0)) * 100) / 100 }));
  }, [mode, people, total]);
  const sum = shares.reduce((s, p) => s + p.amount, 0);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? (v.target.type === 'checkbox' ? v.target.checked : v.target.value) : v }));

  const addPerson = (name) => {
    const n = name.trim();
    if (!n) return;
    if (people.some((p) => p.person.toLowerCase() === n.toLowerCase())) return setError(`${n} is already in`);
    setPeople((p) => [...p, { person: n, amount: '' }]); setNewName(''); setError('');
  };
  const others = people.filter((p) => p.person !== 'me');

  const submit = (e) => {
    e.preventDefault();
    if (!f.title.trim()) return setError('What was the bill for?');
    if (!(total > 0)) return setError('Enter the bill total');
    if (people.length < 2) return setError('Add at least one more person');
    if (Math.abs(sum - total) > 0.05) return setError(`Shares add up to ${money(sum)}, not ${money(total)}`);
    return run(async () => {
      const body = { ...f, total, shares, category: f.category || null };
      const r = await api(isEdit ? `/splits/${split._id}` : '/splits', { method: isEdit ? 'PATCH' : 'POST', body });
      toast.success(isEdit ? 'Split updated' : 'Split saved', { description: f.paidBy === 'me' ? `${others.length} ${others.length === 1 ? 'person owes' : 'people owe'} you` : `You owe ${f.paidBy} ${money(shares.find((s) => s.person === 'me')?.amount || 0)}` });
      return r;
    });
  };
  const remove = () => run(async () => { await api(`/splits/${split._id}`, { method: 'DELETE' }); toast.success('Split deleted'); });

  return (
    <Modal open={open} onClose={onClose}>
      <ModalHeader title={isEdit ? 'Edit split' : 'Split a bill'} subtitle="Dinner, trips, rent, anything shared" onClose={onClose} />
      <form onSubmit={submit} className="space-y-5 px-6 py-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_170px]">
          <Field label="What for?" htmlFor="s-title"><input id="s-title" autoFocus className="input" placeholder="Dinner at Toit" value={f.title || ''} onChange={set('title')} maxLength={120} /></Field>
          <Field label="Bill total" htmlFor="s-total"><MoneyInput id="s-total" value={f.total || ''} onChange={set('total')} /></Field>
        </div>

        <Field label="Who's in?">
          <div className="flex flex-wrap gap-2">
            <AnimatePresence initial={false}>
              {people.map((p) => (
                <motion.span layout key={p.person} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="chip border-brand-500/30 bg-brand-500/10 text-brand-600 dark:text-brand-300">
                  {p.person === 'me' ? 'You' : p.person}
                  {p.person !== 'me' && <button type="button" onClick={() => setPeople((x) => x.filter((y) => y.person !== p.person))} aria-label={`Remove ${p.person}`}><X size={12} /></button>}
                </motion.span>
              ))}
            </AnimatePresence>
            {!people.some((p) => p.person === 'me') && <button type="button" onClick={() => setPeople((x) => [{ person: 'me', amount: '' }, ...x])} className="chip border-dashed border-slate-300 dark:border-white/20">+ You</button>}
          </div>
          <div className="mt-2 flex gap-2">
            <div className="flex-1"><SuggestInput value={newName} onChange={setNewName} options={known.filter((k) => !people.some((p) => p.person.toLowerCase() === k.toLowerCase()))} placeholder="Add a friend's name" /></div>
            <button type="button" onClick={() => addPerson(newName)} className="btn-outline"><Plus size={16} />Add</button>
          </div>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Paid by" htmlFor="s-paid">
            <select id="s-paid" className="input" value={f.paidBy || 'me'} onChange={set('paidBy')}>
              <option value="me">You</option>
              {others.map((p) => <option key={p.person} value={p.person}>{p.person}</option>)}
            </select>
          </Field>
          <Field label="Date" htmlFor="s-date"><input id="s-date" type="date" className="input" value={f.date || ''} onChange={set('date')} /></Field>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between"><span className="label mb-0">Shares</span><Segmented size="sm" value={mode} onChange={setMode} layoutId="split-mode" options={[{ id: 'equal', label: 'Equal' }, { id: 'custom', label: 'Custom' }]} /></div>
          <div className="space-y-2">
            {shares.map((s, i) => (
              <div key={s.person} className="flex items-center gap-3">
                <span className="flex-1 truncate text-sm">{s.person === 'me' ? 'You' : s.person}{f.paidBy === s.person && <span className="muted ml-1 text-xs">(paid)</span>}</span>
                {mode === 'equal' ? <span className="num font-mono text-sm font-semibold">{money(s.amount)}</span>
                  : <div className="w-36"><MoneyInput value={people[i]?.amount ?? ''} onChange={(v) => setPeople((x) => x.map((y, j) => (j === i ? { ...y, amount: v } : y)))} /></div>}
              </div>
            ))}
          </div>
          {mode === 'custom' && total > 0 && <p className={cn('mt-2 text-xs', Math.abs(sum - total) > 0.05 ? 'text-amber-500' : 'text-emerald-500')}>{Math.abs(sum - total) > 0.05 ? `${money(total - sum)} left to assign` : 'Adds up ✓'}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" htmlFor="s-cat">
            <select id="s-cat" className="input" value={f.category || ''} onChange={set('category')}>
              <option value="">Other</option>
              {categories.map((c) => <option key={c._id} value={c._id}>{c.icon} {c.name}</option>)}
            </select>
          </Field>
          <label className="mt-6 flex cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" checked={Boolean(f.logMyShare)} onChange={set('logMyShare')} className="h-4 w-4 accent-violet-500" />
            <span>Count my share as an expense</span>
          </label>
        </div>
        <FormError error={error} />
        <Footer saving={saving} onClose={onClose} onDelete={isEdit ? remove : null} label={isEdit ? 'Save' : 'Save split'} />
      </form>
    </Modal>
  );
}

/* ------------------------------ Goals ------------------------------ */
const GOAL_ICONS = ['🎯', '🏝️', '🚗', '🏠', '💻', '📱', '🎮', '💍', '🎓', '🛟', '✈️', '🏍️', '📷', '🎸', '👶', '🐶'];
const GOAL_COLORS = ['#8b5cf6', '#06b6d4', '#22c55e', '#f97316', '#ec4899', '#eab308', '#6366f1', '#ef4444'];

export function GoalForm({ open, goal, onClose }) {
  const isEdit = Boolean(goal?._id);
  const [f, setF] = useState({});
  const { saving, error, setError, run } = useSubmit(onClose);
  useEffect(() => {
    if (!open) return;
    setError('');
    setF(isEdit ? { name: goal.name, icon: goal.icon, color: goal.color, target: String(goal.target), deadline: goal.deadline ? toInputDate(goal.deadline) : '' }
      : { name: '', icon: '🎯', color: '#8b5cf6', target: '', deadline: '', initial: '' });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const submit = (e) => {
    e.preventDefault();
    if (!f.name.trim()) return setError('Name your goal');
    if (!(Number(f.target) > 0)) return setError('Set a target amount');
    return run(async () => {
      const r = await api(isEdit ? `/goals/${goal._id}` : '/goals', { method: isEdit ? 'PATCH' : 'POST', body: { ...f, target: Number(f.target), initial: Number(f.initial) || undefined } });
      if (r.justAchieved) celebrate();
      toast.success(isEdit ? 'Goal updated' : 'Goal created', { description: `${f.icon} ${f.name}` });
      return r;
    });
  };
  const remove = () => run(async () => { await api(`/goals/${goal._id}`, { method: 'DELETE' }); toast.success('Goal deleted'); });
  return (
    <Modal open={open} onClose={onClose}>
      <ModalHeader title={isEdit ? 'Edit goal' : 'New savings goal'} subtitle="Something worth saving up for" onClose={onClose} />
      <form onSubmit={submit} className="space-y-5 px-6 py-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_170px]">
          <Field label="Goal" htmlFor="g-name"><input id="g-name" autoFocus className="input" placeholder="Goa trip, new laptop, emergency fund" value={f.name || ''} onChange={set('name')} maxLength={60} /></Field>
          <Field label="Target" htmlFor="g-target"><MoneyInput id="g-target" value={f.target || ''} onChange={set('target')} /></Field>
        </div>
        <Field label="Icon"><div className="flex flex-wrap gap-1.5">{GOAL_ICONS.map((i) => <button type="button" key={i} onClick={() => set('icon')(i)} className={cn('grid h-10 w-10 place-items-center rounded-xl text-xl transition', f.icon === i ? 'scale-110 bg-brand-500/15 ring-2 ring-brand-500' : 'hover:bg-slate-100 dark:hover:bg-white/[0.06]')}>{i}</button>)}</div></Field>
        <Field label="Colour"><div className="flex gap-2">{GOAL_COLORS.map((c) => <button type="button" key={c} onClick={() => set('color')(c)} className={cn('h-8 w-8 rounded-full transition', f.color === c && 'scale-110 ring-2 ring-offset-2 ring-offset-white dark:ring-offset-ink-850')} style={{ background: c, '--tw-ring-color': c }} aria-label={c} />)}</div></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Target date" htmlFor="g-dl" hint="Optional. Orbit works out how much to save per week"><input id="g-dl" type="date" className="input" min={toInputDate()} value={f.deadline || ''} onChange={set('deadline')} /></Field>
          {!isEdit && <Field label="Already saved" htmlFor="g-init"><MoneyInput id="g-init" value={f.initial || ''} onChange={set('initial')} /></Field>}
        </div>
        <FormError error={error} />
        <Footer saving={saving} onClose={onClose} onDelete={isEdit ? remove : null} label={isEdit ? 'Save' : 'Create goal'} />
      </form>
    </Modal>
  );
}

export function ContributionForm({ open, goal, onClose }) {
  const [f, setF] = useState({ amount: '', note: '', dir: 'add' });
  const { saving, error, setError, run } = useSubmit(onClose);
  useEffect(() => { if (open) { setError(''); setF({ amount: '', note: '', dir: 'add' }); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!goal) return null;
  const submit = (e) => {
    e.preventDefault();
    const n = Number(f.amount);
    if (!(n > 0)) return setError('Enter an amount');
    return run(async () => {
      const r = await api(`/goals/${goal._id}/contributions`, { method: 'POST', body: { amount: f.dir === 'add' ? n : -n, note: f.note } });
      if (r.justAchieved) { celebrate(); toast.success(`${goal.icon} ${goal.name} reached! 🎉`); } else toast.success(f.dir === 'add' ? `Added ${money(n)}` : `Took out ${money(n)}`, { description: `${Math.round(r.goal.pct)}% of ${goal.name}` });
      return r;
    });
  };
  const left = Math.max(0, goal.target - goal.saved);
  return (
    <Modal open={open} onClose={onClose}>
      <ModalHeader title={`${goal.icon} ${goal.name}`} subtitle={`${money(goal.saved)} saved of ${money(goal.target)}`} onClose={onClose} />
      <form onSubmit={submit} className="space-y-5 px-6 py-5">
        <Segmented value={f.dir} onChange={(v) => setF((x) => ({ ...x, dir: v }))} layoutId="contrib-dir" options={[{ id: 'add', label: 'Add money' }, { id: 'take', label: 'Take out' }]} />
        <Field label="Amount" htmlFor="c-amt">
          <MoneyInput id="c-amt" autoFocus value={f.amount} onChange={(v) => setF((x) => ({ ...x, amount: v }))} />
          {f.dir === 'add' && left > 0 && <div className="mt-2 flex flex-wrap gap-2">{[goal.perWeek, goal.perMonth, left].filter(Boolean).map((v, i) => <button type="button" key={i} onClick={() => setF((x) => ({ ...x, amount: String(Math.ceil(v)) }))} className="chip border-slate-200 hover:border-brand-400 dark:border-white/10">{['Weekly target', 'Monthly target', 'Finish it'][goal.perWeek ? i : i + 2]} · {money(Math.ceil(v))}</button>)}</div>}
        </Field>
        <Field label="Note" htmlFor="c-note"><input id="c-note" className="input" placeholder="Optional" value={f.note} onChange={(e) => setF((x) => ({ ...x, note: e.target.value }))} maxLength={200} /></Field>
        <FormError error={error} />
        <Footer saving={saving} onClose={onClose} label={f.dir === 'add' ? 'Add' : 'Take out'} />
      </form>
    </Modal>
  );
}

/* ------------------------------ Recurring ------------------------------ */
export function RecurringForm({ open, item, categories = [], onClose }) {
  const isEdit = Boolean(item?._id);
  const [f, setF] = useState({});
  const { saving, error, setError, run } = useSubmit(onClose);
  useEffect(() => {
    if (!open) return;
    setError('');
    setF(isEdit
      ? { kind: item.kind, title: item.title, amount: String(item.amount), category: item.category?._id || item.category || '', source: item.source || 'salary', merchant: item.merchant || '', paymentMethod: item.paymentMethod || 'upi', frequency: item.frequency, interval: item.interval || 1, startDate: toInputDate(item.nextDate), endDate: item.endDate ? toInputDate(item.endDate) : '', autoLog: item.autoLog, notes: item.notes || '' }
      : { kind: 'expense', title: '', amount: '', category: categories.find((c) => /bill/i.test(c.name))?._id || categories[0]?._id || '', source: 'salary', merchant: '', paymentMethod: 'upi', frequency: 'monthly', interval: 1, startDate: toInputDate(), endDate: '', autoLog: true, notes: '', ...item });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const income = f.kind === 'income';
  const past = f.startDate && f.startDate < toInputDate();

  const submit = (e) => {
    e.preventDefault();
    if (!f.title?.trim()) return setError('Give it a name');
    if (!(Number(f.amount) > 0)) return setError('Enter an amount greater than 0');
    return run(async () => {
      const body = { ...f, amount: Number(f.amount), interval: Number(f.interval) || 1, category: income ? null : f.category || null };
      if (isEdit) { body.nextDate = f.startDate; delete body.startDate; }
      const r = await api(isEdit ? `/recurring/${item._id}` : '/recurring', { method: isEdit ? 'PATCH' : 'POST', body });
      toast.success(isEdit ? 'Schedule updated' : 'Recurring item added', { description: r.logged ? `Logged ${r.logged} past occurrence${r.logged > 1 ? 's' : ''}` : undefined });
      return r;
    });
  };
  const remove = () => run(async () => { await api(`/recurring/${item._id}`, { method: 'DELETE' }); toast.success('Removed. Entries already logged stay.'); });

  return (
    <Modal open={open} onClose={onClose}>
      <ModalHeader title={isEdit ? 'Edit recurring' : 'New recurring item'} subtitle="Rent, subscriptions, EMIs, salary: set once, logged forever" onClose={onClose} />
      <form onSubmit={submit} className="space-y-5 px-6 py-5">
        <Segmented value={f.kind} onChange={set('kind')} layoutId="rec-kind" options={[{ id: 'expense', label: 'Expense' }, { id: 'income', label: 'Income' }]} />
        <div className="grid gap-4 sm:grid-cols-[1fr_170px]">
          <Field label="Name" htmlFor="rc-title"><input id="rc-title" autoFocus className="input" placeholder={income ? 'Salary' : 'Netflix, Rent, Phone bill…'} value={f.title || ''} onChange={set('title')} maxLength={120} /></Field>
          <Field label="Amount" htmlFor="rc-amt"><MoneyInput id="rc-amt" value={f.amount || ''} onChange={set('amount')} /></Field>
        </div>
        {income ? <Field label="Source"><Chips options={sourceOptions} value={f.source} onChange={set('source')} /></Field> : (
          <Field label="Category"><Chips options={categories.map((c) => ({ id: c._id, label: c.name, icon: c.icon, color: c.color }))} value={f.category} onChange={set('category')} /></Field>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Repeats" htmlFor="rc-freq">
            <select id="rc-freq" className="input" value={f.frequency} onChange={set('frequency')}>{Object.entries(FREQUENCIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </Field>
          <Field label="Every" htmlFor="rc-int"><input id="rc-int" type="number" min={1} max={24} className="input" value={f.interval} onChange={set('interval')} /></Field>
          <Field label={isEdit ? 'Next due' : 'First / next due'} htmlFor="rc-start"><input id="rc-start" type="date" className="input" value={f.startDate || ''} onChange={set('startDate')} /></Field>
        </div>
        {past && !isEdit && f.autoLog && <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">That date is in the past, so Orbit will log the occurrences since then right away.</p>}
        {!income && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Merchant" htmlFor="rc-mer"><input id="rc-mer" className="input" placeholder="Optional" value={f.merchant || ''} onChange={set('merchant')} maxLength={80} /></Field>
            <Field label="Paid with" htmlFor="rc-pay"><select id="rc-pay" className="input" value={f.paymentMethod} onChange={set('paymentMethod')}>{Object.entries(PAYMENT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="When it's due">
            <Segmented size="sm" value={f.autoLog ? 'auto' : 'remind'} onChange={(v) => set('autoLog')(v === 'auto')} layoutId="rec-auto" options={[{ id: 'auto', label: 'Log automatically' }, { id: 'remind', label: 'Just remind me' }]} />
          </Field>
          <Field label="Ends" htmlFor="rc-end" hint="Optional, e.g. last EMI"><input id="rc-end" type="date" className="input" value={f.endDate || ''} onChange={set('endDate')} /></Field>
        </div>
        <FormError error={error} />
        <Footer saving={saving} onClose={onClose} onDelete={isEdit ? remove : null} label={isEdit ? 'Save' : 'Add'} />
      </form>
    </Modal>
  );
}
