import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Area, AreaChart, Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowDownRight, ArrowUpRight, CalendarDays, Paperclip, Receipt, Sparkles, Wallet } from 'lucide-react';
import { useData } from '../hooks/useData';
import { useAuth } from '../hooks/useAuth';
import { useUI } from '../hooks/useUI';
import { qs, tz } from '../lib/api';
import { PRESETS, PAYMENT_LABELS, compact, fmtDay, money, relDay } from '../lib/format';
import { AnimatedNumber, Card, CategoryIcon, Empty, PageHeader, Progress, Segmented, Skeleton, cn, stagger } from '../components/ui';
import { ChartTooltip, axisProps } from '../components/charts';
import Insights from '../components/Insights';
import { Avatar } from '../components/people';
import { ProgressRing } from '../components/ui';

const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

export default function Dashboard() {
  const { user } = useAuth();
  const { openExpense, setChatOpen } = useUI();
  const [preset, setPreset] = useState('month');
  const { data, loading } = useData(`/analytics/overview${qs({ preset, tz })}`);
  const { data: budget } = useData('/analytics/budgets');

  const first = user?.name?.split(' ')[0];
  const presetLabel = PRESETS.find((p) => p.id === preset)?.label.toLowerCase();

  return (
    <>
      <PageHeader
        title={<>{greeting()}, <span className="text-grad">{first}</span> ✦</>}
        subtitle={data ? `You've spent ${money(data.total)} ${presetLabel === 'this month' ? 'so far this month' : `in the ${presetLabel}`}.` : 'Loading your universe…'}
        actions={<div className="-mx-1 max-w-full overflow-x-auto px-1"><Segmented value={preset} onChange={setPreset} options={PRESETS.slice(0, 5)} size="sm" layoutId="dash-preset" /></div>}
      />

      {loading && !data ? <DashSkeleton /> : data && data.count === 0 && preset === 'month' && !data.previous.count ? (
        <div className="space-y-5">
          <Card className="liquid-border"><Empty icon="🚀" title="Your dashboard is waiting for liftoff" body="Add your first expense, import a bank statement, or just tell the assistant something like “spent 450 on lunch”." action={<div className="flex flex-wrap justify-center gap-2"><button onClick={() => openExpense({})} className="btn-primary">Add expense</button><Link to="/import" className="btn-outline">Import statement</Link><button onClick={() => setChatOpen(true)} className="btn-outline"><Sparkles size={16} />Use assistant</button></div>} /></Card>
          <MoneyRow />
        </div>
      ) : data && (
        <motion.div variants={stagger.container} initial="hidden" animate="show" className="space-y-5">
          {/* KPI row */}
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <Kpi icon={Wallet} label="Total spent" value={data.total} format={money} accent="#8b5cf6"
              foot={data.change === null ? 'No earlier data' : <Change value={data.change} />} />
            <Kpi icon={CalendarDays} label="Daily average" value={data.avgPerDay} format={money} accent="#06b6d4" foot={`over ${data.range.days} days`} />
            <Kpi icon={Receipt} label="Transactions" value={data.count} format={(v) => Math.round(v).toString()} accent="#f97316" foot={`avg ${money(data.avgPerExpense)} each`} />
            <BudgetKpi budget={budget} />
          </div>

          <MoneyRow />

          <div className="grid gap-5 xl:grid-cols-3">
            <Card className="flex flex-col xl:col-span-2">
              <div className="mb-4 flex items-start justify-between">
                <div><h3 className="font-display font-semibold">Spending flow</h3><p className="muted text-xs">Daily totals · {presetLabel}</p></div>
                <p className="num font-mono text-sm text-slate-500">peak {money(Math.max(0, ...data.daily.map((d) => d.total)))}</p>
              </div>
              <div className="min-h-[16rem] flex-1">
                <ResponsiveContainer>
                  <AreaChart data={data.daily} margin={{ left: -10, right: 4, top: 6 }}>
                    <defs>
                      <linearGradient id="flow" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a855f7" stopOpacity={0.45} /><stop offset="100%" stopColor="#a855f7" stopOpacity={0} /></linearGradient>
                      <linearGradient id="flowStroke" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#8b5cf6" /><stop offset="50%" stopColor="#d946ef" /><stop offset="100%" stopColor="#06b6d4" /></linearGradient>
                    </defs>
                    <XAxis dataKey="date" {...axisProps} tickFormatter={(d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} minTickGap={28} />
                    <YAxis {...axisProps} tickFormatter={compact} width={56} />
                    <Tooltip content={<ChartTooltip labelFormat={(d) => fmtDay(d)} />} />
                    <Area type="monotone" dataKey="total" stroke="url(#flowStroke)" strokeWidth={2.5} fill="url(#flow)" animationDuration={1200} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <h3 className="font-display font-semibold">Where it went</h3>
              <p className="muted text-xs">By category</p>
              {data.byCategory.length ? (
                <>
                  <div className="relative mx-auto h-48 w-48">
                    <ResponsiveContainer>
                      <PieChart>
                        <Pie data={data.byCategory} dataKey="total" nameKey="name" innerRadius="68%" outerRadius="100%" paddingAngle={2} stroke="none" animationDuration={1000}>
                          {data.byCategory.map((c) => <Cell key={c._id} fill={c.color} />)}
                        </Pie>
                        <Tooltip content={<ChartTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="muted text-[11px] uppercase tracking-wider">Total</span>
                      <span className="num font-display text-xl font-bold">{compact(data.total)}</span>
                    </div>
                  </div>
                  <div className="mt-3 space-y-2">
                    {data.byCategory.slice(0, 5).map((c) => (
                      <Link to={`/expenses?category=${c._id}`} key={c._id} className="group flex items-center gap-2.5 text-sm">
                        <span className="text-base">{c.icon}</span>
                        <span className="flex-1 truncate group-hover:text-brand-500">{c.name}</span>
                        <span className="muted text-xs">{c.pct.toFixed(0)}%</span>
                        <span className="num w-20 text-right font-mono text-xs font-semibold">{money(c.total)}</span>
                      </Link>
                    ))}
                  </div>
                </>
              ) : <Empty icon="🌌" title="Nothing here yet" />}
            </Card>
          </div>

          <Insights />

          <div className="grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display font-semibold">Recent activity</h3>
                <Link to="/expenses" className="text-xs font-medium text-brand-500 hover:underline">View all →</Link>
              </div>
              <div className="divide-y divide-slate-200/70 dark:divide-white/[0.05]">
                {data.recent.map((e, i) => (
                  <motion.button key={e._id} onClick={() => openExpense(e)} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}
                    className="flex w-full items-center gap-3 py-3 text-left transition hover:translate-x-0.5">
                    <CategoryIcon category={e.category} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{e.title}</p>
                      <p className="muted truncate text-xs">{e.category?.name}{e.merchant && ` · ${e.merchant}`} · {fmtDay(e.date)}</p>
                    </div>
                    {e.attachments?.length > 0 && <Paperclip size={14} className="text-slate-400" />}
                    <span className="num font-mono text-sm font-semibold">-{money(e.amount)}</span>
                  </motion.button>
                ))}
              </div>
            </Card>

            <Card>
              <h3 className="font-display font-semibold">6-month trend</h3>
              <p className="muted text-xs">Monthly totals</p>
              <div className="mt-2 h-44">
                <ResponsiveContainer>
                  <BarChart data={data.monthly} margin={{ left: -18, right: 0, top: 8 }}>
                    <defs><linearGradient id="bar" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#d946ef" /><stop offset="100%" stopColor="#8b5cf6" stopOpacity={0.6} /></linearGradient></defs>
                    <XAxis dataKey="label" {...axisProps} />
                    <YAxis {...axisProps} tickFormatter={compact} width={52} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="total" fill="url(#bar)" radius={[8, 8, 3, 3]} maxBarSize={34} animationDuration={1000} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200/70 pt-4 dark:border-white/[0.05]">
                <div>
                  <p className="muted mb-2 text-[11px] font-semibold uppercase tracking-wider">Top merchants</p>
                  {data.topMerchants.slice(0, 4).map((m) => <p key={m.name} className="flex justify-between gap-2 py-0.5 text-xs"><span className="truncate">{m.name}</span><span className="num font-mono font-semibold">{compact(m.total)}</span></p>)}
                  {!data.topMerchants.length && <p className="muted text-xs">Add merchants to see this</p>}
                </div>
                <div>
                  <p className="muted mb-2 text-[11px] font-semibold uppercase tracking-wider">Paid with</p>
                  {data.byPayment.slice(0, 4).map((p) => <p key={p.method} className="flex justify-between gap-2 py-0.5 text-xs"><span>{PAYMENT_LABELS[p.method]}</span><span className="num font-mono font-semibold">{compact(p.total)}</span></p>)}
                </div>
              </div>
            </Card>
          </div>

          <Card>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div><h3 className="font-display font-semibold">Weekly rhythm</h3><p className="muted text-xs">Which days drain the wallet · {presetLabel}</p></div>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-2 sm:gap-3">
              {data.byWeekday.map((d) => {
                const max = Math.max(1, ...data.byWeekday.map((x) => x.total));
                const h = (d.total / max) * 100;
                return (
                  <div key={d.day} className="flex flex-col items-center gap-2">
                    <div className="relative flex h-28 w-full items-end overflow-hidden rounded-xl bg-slate-100 dark:bg-white/[0.03]">
                      <motion.div className="w-full rounded-xl" initial={{ height: 0 }} animate={{ height: `${h}%` }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                        style={{ background: h > 80 ? 'linear-gradient(180deg,#f43f5e,#d946ef)' : 'linear-gradient(180deg,#a78bfa,#8b5cf6aa)' }} />
                    </div>
                    <span className="text-xs font-medium">{d.day}</span>
                    <span className="num muted hidden font-mono text-[10px] sm:block">{compact(d.total)}</span>
                  </div>
                );
              })}
            </div>
          </Card>
        </motion.div>
      )}
    </>
  );
}

function Kpi({ icon: Icon, label, value, format, foot, accent }) {
  return (
    <motion.div variants={stagger.item} whileHover={{ y: -3 }} className="glass group relative min-w-0 overflow-hidden p-5">
      <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full opacity-20 blur-2xl transition group-hover:opacity-40" style={{ background: accent }} />
      <div className="relative flex items-center gap-2.5">
        <div className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: `${accent}1f`, color: accent }}><Icon size={18} /></div>
        <span className="muted text-xs font-medium uppercase tracking-wider">{label}</span>
      </div>
      <p className="relative mt-4 font-display text-2xl font-bold tracking-tight sm:text-[28px]"><AnimatedNumber value={value} format={format} /></p>
      <div className="muted relative mt-1 text-xs">{foot}</div>
    </motion.div>
  );
}

function Change({ value }) {
  const up = value > 0;
  return (
    <span className={cn('inline-flex items-center gap-0.5 font-semibold', up ? 'text-rose-500' : 'text-emerald-500')}>
      {up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{Math.abs(value).toFixed(1)}%<span className="muted ml-1 font-normal">vs previous</span>
    </span>
  );
}

function BudgetKpi({ budget }) {
  const o = budget?.overall;
  if (!o) return <Skeleton className="h-full min-h-[132px]" />;
  if (!o.budget) {
    return (
      <motion.div variants={stagger.item} className="glass flex flex-col justify-between p-5">
        <span className="muted text-xs font-medium uppercase tracking-wider">Monthly budget</span>
        <p className="mt-2 text-sm">No budget yet. Want a plan based on your habits?</p>
        <Link to="/budgets" className="mt-3 text-sm font-semibold text-brand-500 hover:underline">Plan my budget →</Link>
      </motion.div>
    );
  }
  const pct = o.pct || 0;
  const color = pct > 100 ? '#f43f5e' : pct > 85 ? '#f59e0b' : '#10b981';
  return (
    <motion.div variants={stagger.item} whileHover={{ y: -3 }} className="glass relative overflow-hidden p-5">
      <div className="flex items-center justify-between">
        <span className="muted text-xs font-medium uppercase tracking-wider">Budget left</span>
        <span className="num text-xs font-semibold" style={{ color }}>{pct.toFixed(0)}% used</span>
      </div>
      <p className="mt-4 font-display text-2xl font-bold tracking-tight sm:text-[28px]" style={{ color: o.remaining < 0 ? '#f43f5e' : undefined }}><AnimatedNumber value={o.remaining} format={money} /></p>
      <Progress value={pct} color={color} className="mt-2" height={6} />
      <p className="muted mt-2 text-xs">{o.remaining >= 0 ? `${money(o.dailyAllowance)}/day for ${budget.daysLeft + 1} days` : 'Over budget this month'}</p>
    </motion.div>
  );
}

function DashSkeleton() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[132px]" />)}</div>
      <div className="grid gap-5 xl:grid-cols-3"><Skeleton className="h-80 xl:col-span-2" /><Skeleton className="h-80" /></div>
    </div>
  );
}

/** Cash flow, upcoming bills, people and goals at a glance. */
function MoneyRow() {
  const { data: flow } = useData(`/analytics/cashflow${qs({ months: 2, tz })}`);
  const { data: x } = useData('/analytics/extras');
  if (!flow || !x) return <div className="grid gap-5 lg:grid-cols-3"><Skeleton className="h-52" /><Skeleton className="h-52" /><Skeleton className="h-52" /></div>;
  const t = flow.thisMonth;
  const rate = t.income > 0 ? Math.max(0, Math.min(100, t.rate)) : 0;
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <motion.div variants={stagger.item} className="glass liquid-border p-5">
        <div className="flex items-center justify-between"><h3 className="font-display font-semibold">This month</h3><Link to="/income" className="text-xs font-medium text-brand-500 hover:underline">Income →</Link></div>
        {t.income > 0 ? (
          <div className="mt-4 flex items-center gap-5">
            <ProgressRing value={rate} size={92} stroke={9} color={t.rate >= 20 ? '#22c55e' : t.rate >= 0 ? '#f59e0b' : '#f43f5e'}>
              <div className="text-center"><p className="num font-display text-lg font-bold leading-none">{Math.round(t.rate)}%</p><p className="muted text-[10px]">saved</p></div>
            </ProgressRing>
            <div className="min-w-0 flex-1 space-y-1.5 text-sm">
              <p className="flex justify-between gap-2"><span className="muted">In</span><span className="num font-mono font-semibold text-emerald-500">{money(t.income)}</span></p>
              <p className="flex justify-between gap-2"><span className="muted">Out</span><span className="num font-mono font-semibold text-rose-500">{money(t.expenses)}</span></p>
              <p className="flex justify-between gap-2 border-t border-slate-200/60 pt-1.5 dark:border-white/[0.06]"><span className="muted">Kept</span><span className="num font-mono font-semibold">{money(t.net)}</span></p>
            </div>
          </div>
        ) : (
          <div className="mt-4"><p className="muted text-sm">Add your income to see how much you keep each month.</p><Link to="/income" className="btn-outline mt-3 inline-flex py-2 text-xs">Add income</Link></div>
        )}
      </motion.div>

      <motion.div variants={stagger.item} className="glass p-5">
        <div className="flex items-center justify-between"><h3 className="font-display font-semibold">Coming up</h3><Link to="/recurring" className="text-xs font-medium text-brand-500 hover:underline">All →</Link></div>
        {x.upcoming.length ? (
          <ul className="mt-3 space-y-2.5">
            {x.upcoming.slice(0, 4).map((u, i) => (
              <li key={`${u.id}-${i}`} className="flex items-center gap-3 text-sm">
                <CategoryIcon category={u.kind === 'income' ? { icon: '💼', color: '#22c55e' } : u.category || { icon: '🔁', color: '#8b5cf6' }} size={32} />
                <div className="min-w-0 flex-1"><p className="truncate font-medium">{u.title}</p><p className={cn('text-xs', u.overdue ? 'text-amber-500' : 'muted')}>{relDay(u.date)}</p></div>
                <span className={cn('num font-mono text-xs font-semibold', u.kind === 'income' && 'text-emerald-500')}>{money(u.amount)}</span>
              </li>
            ))}
          </ul>
        ) : <div className="mt-4"><p className="muted text-sm">No bills scheduled. Add rent or subscriptions once and they log themselves.</p><Link to="/recurring" className="btn-outline mt-3 inline-flex py-2 text-xs">Set up recurring</Link></div>}
      </motion.div>

      <motion.div variants={stagger.item} className="glass p-5">
        <div className="flex items-center justify-between"><h3 className="font-display font-semibold">People & goals</h3><Link to="/lending" className="text-xs font-medium text-brand-500 hover:underline">Lending →</Link></div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-emerald-500/10 p-3"><p className="muted text-[11px]">Owed to you</p><p className="num font-display font-bold text-emerald-500">{compact(x.toReceive)}</p></div>
          <div className="rounded-xl bg-rose-500/10 p-3"><p className="muted text-[11px]">You owe</p><p className="num font-display font-bold text-rose-500">{compact(x.toPay)}</p></div>
        </div>
        {x.people.length > 0 && (
          <div className="mt-3 flex -space-x-2">{x.people.map((p) => <div key={p.name} title={`${p.name}: ${p.net > 0 ? 'owes you' : 'you owe'} ${money(Math.abs(p.net))}`}><Avatar name={p.name} size={30} className="ring-2 ring-white dark:ring-ink-900" /></div>)}</div>
        )}
        <div className="mt-3 space-y-2">
          {x.goals.slice(0, 2).map((g) => (
            <Link to="/goals" key={g._id} className="block">
              <div className="flex items-center gap-2 text-xs"><span>{g.icon}</span><span className="flex-1 truncate font-medium">{g.name}</span><span className="muted">{Math.round(g.pct)}%</span></div>
              <Progress value={g.pct} color={g.color} height={5} className="mt-1" />
            </Link>
          ))}
          {!x.goals.length && <Link to="/goals" className="text-xs font-medium text-brand-500 hover:underline">+ Start a savings goal</Link>}
        </div>
      </motion.div>
    </div>
  );
}
