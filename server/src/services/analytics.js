import mongoose from 'mongoose';
import { Expense } from '../models/Expense.js';
import { Category } from '../models/Category.js';
import { Income } from '../models/Income.js';
import { Recurring } from '../models/Recurring.js';
import { Loan } from '../models/Loan.js';
import { Goal } from '../models/Goal.js';
import { occurrences } from './recurring.js';
import { peopleBalances } from './people.js';
import { addDays, dayKey, daysBetween, monthRange, startOfDay } from '../utils/dates.js';

const oid = (id) => new mongoose.Types.ObjectId(id);
const round = (n) => Math.round(n * 100) / 100;

export const safeTz = (tz) => {
  try { if (tz) { Intl.DateTimeFormat('en', { timeZone: tz }); return tz; } } catch { /* fall through */ }
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
};

async function totalsBetween(userId, from, to) {
  const [r] = await Expense.aggregate([
    { $match: { user: oid(userId), date: { $gte: from, $lt: to } } },
    { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
  ]);
  return { total: r?.total || 0, count: r?.count || 0 };
}

/** Everything the dashboard needs for one period. */
export async function overview(userId, { from, to, tz }) {
  const match = { user: oid(userId), date: { $gte: from, $lt: to } };
  const span = to - from;
  const prevFrom = new Date(from.getTime() - span);
  const timezone = safeTz(tz);

  const [facet] = await Expense.aggregate([
    { $match: match },
    {
      $facet: {
        totals: [{ $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 }, max: { $max: '$amount' } } }],
        byCategory: [{ $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } }, { $sort: { total: -1 } }],
        daily: [{ $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$date', timezone } }, total: { $sum: '$amount' }, count: { $sum: 1 } } }],
        byPayment: [{ $group: { _id: '$paymentMethod', total: { $sum: '$amount' }, count: { $sum: 1 } } }, { $sort: { total: -1 } }],
        byWeekday: [{ $group: { _id: { $dayOfWeek: { date: '$date', timezone } }, total: { $sum: '$amount' }, count: { $sum: 1 } } }],
        topMerchants: [
          { $match: { merchant: { $nin: ['', null] } } },
          { $group: { _id: { $toLower: '$merchant' }, name: { $first: '$merchant' }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
          { $sort: { total: -1 } }, { $limit: 6 },
        ],
        biggest: [{ $sort: { amount: -1 } }, { $limit: 5 }, { $lookup: { from: 'categories', localField: 'category', foreignField: '_id', as: 'category' } }, { $set: { category: { $first: '$category' } } }],
      },
    },
  ]);

  const [prev, categories, recent, monthly] = await Promise.all([
    totalsBetween(userId, prevFrom, from),
    Category.find({ user: userId }).lean(),
    Expense.find({ user: userId }).sort({ date: -1, createdAt: -1 }).limit(6).populate('category', 'name icon color').lean(),
    monthlyTrend(userId, 6, timezone),
  ]);
  const catMap = new Map(categories.map((c) => [c._id.toString(), c]));
  const t = facet.totals[0] || { total: 0, count: 0, max: 0 };
  const days = daysBetween(from, to);

  // fill every day in range so the chart has no gaps
  const dailyMap = new Map(facet.daily.map((d) => [d._id, d]));
  const daily = [];
  const lastDay = Math.min(to.getTime(), addDays(startOfDay(new Date()), 1).getTime());
  for (let d = startOfDay(from); d.getTime() < lastDay && daily.length < 400; d = addDays(d, 1)) {
    const key = dayKey(d);
    daily.push({ date: key, total: round(dailyMap.get(key)?.total || 0), count: dailyMap.get(key)?.count || 0 });
  }

  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return {
    range: { from, to, days },
    total: round(t.total),
    count: t.count,
    avgPerDay: round(t.total / days),
    avgPerExpense: t.count ? round(t.total / t.count) : 0,
    previous: { total: round(prev.total), count: prev.count, from: prevFrom, to: from },
    change: prev.total ? round(((t.total - prev.total) / prev.total) * 100) : null,
    byCategory: facet.byCategory.map((c) => {
      const cat = catMap.get(c._id?.toString()) || { name: 'Unknown', icon: '❔', color: '#64748b' };
      return { _id: c._id, name: cat.name, icon: cat.icon, color: cat.color, budget: cat.budget || 0, total: round(c.total), count: c.count, pct: t.total ? round((c.total / t.total) * 100) : 0 };
    }),
    daily,
    byPayment: facet.byPayment.map((p) => ({ method: p._id, total: round(p.total), count: p.count })),
    byWeekday: WD.map((name, i) => {
      const w = facet.byWeekday.find((x) => x._id === i + 1);
      return { day: name, total: round(w?.total || 0), count: w?.count || 0 };
    }),
    topMerchants: facet.topMerchants.map((m) => ({ name: m.name, total: round(m.total), count: m.count })),
    biggest: facet.biggest,
    recent,
    monthly,
  };
}

export async function monthlyTrend(userId, months = 6, tz) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);
  const rows = await Expense.aggregate([
    { $match: { user: oid(userId), date: { $gte: start } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date', timezone: safeTz(tz) } }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
  ]);
  const map = new Map(rows.map((r) => [r._id, r]));
  return Array.from({ length: months }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { month: key, label: d.toLocaleString('en', { month: 'short' }), total: round(map.get(key)?.total || 0), count: map.get(key)?.count || 0 };
  });
}

/** Budget status for the current month + suggested budgets from history. */
export async function budgetStatus(user) {
  const now = new Date();
  const { start, end } = monthRange(now);
  const histStart = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const dayOfMonth = now.getDate();

  const [categories, thisMonth, history] = await Promise.all([
    Category.find({ user: user._id }).sort({ createdAt: 1 }).lean(),
    Expense.aggregate([{ $match: { user: user._id, date: { $gte: start, $lt: end } } }, { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    Expense.aggregate([
      { $match: { user: user._id, date: { $gte: histStart, $lt: start } } },
      { $group: { _id: { c: '$category', m: { $month: '$date' } }, total: { $sum: '$amount' } } },
      { $group: { _id: '$_id.c', avg: { $avg: '$total' }, months: { $sum: 1 } } },
    ]),
  ]);
  const spentMap = new Map(thisMonth.map((r) => [r._id.toString(), r]));
  const histMap = new Map(history.map((r) => [r._id.toString(), r]));
  const histMonths = Math.max(1, ...history.map((h) => h.months), 1);
  const suggest = (n) => (n > 0 ? Math.ceil((n * 1.05) / 100) * 100 : 0);

  const rows = categories.map((c) => {
    const spent = round(spentMap.get(c._id.toString())?.total || 0);
    const h = histMap.get(c._id.toString());
    const avg = h ? (h.avg * h.months) / histMonths : 0; // average across months incl. zero months
    const projected = round((spent / dayOfMonth) * daysInMonth);
    const pct = c.budget ? round((spent / c.budget) * 100) : null;
    let status = 'none';
    if (c.budget) status = spent > c.budget ? 'over' : projected > c.budget ? 'risk' : pct >= 75 ? 'close' : 'ok';
    return {
      _id: c._id, name: c.name, icon: c.icon, color: c.color,
      budget: c.budget || 0, spent, remaining: round((c.budget || 0) - spent), pct, projected, status,
      average: round(avg), suggested: suggest(Math.max(avg, projected * 0.9)),
    };
  });

  const spent = round(rows.reduce((s, r) => s + r.spent, 0));
  const categoryBudgetSum = rows.reduce((s, r) => s + r.budget, 0);
  const overall = user.monthlyBudget || categoryBudgetSum;
  const projected = round((spent / dayOfMonth) * daysInMonth);
  return {
    month: start, daysInMonth, dayOfMonth, daysLeft: daysInMonth - dayOfMonth,
    overall: {
      budget: overall, spent, remaining: round(overall - spent), projected,
      pct: overall ? round((spent / overall) * 100) : null,
      dailyAllowance: overall ? round(Math.max(0, overall - spent) / Math.max(1, daysInMonth - dayOfMonth + 1)) : null,
      fromCategories: !user.monthlyBudget && categoryBudgetSum > 0,
    },
    categories: rows,
    suggestedTotal: rows.reduce((s, r) => s + r.suggested, 0),
  };
}

const money = (n, cur) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: cur || 'INR', maximumFractionDigits: 0 }).format(n);

/** Smart, rule-based suggestions about spending habits. */
export async function insights(user) {
  const cur = user.currency;
  const now = new Date();
  const { start } = monthRange(now);
  const last30 = addDays(startOfDay(now), -29);
  const prev30 = addDays(last30, -30);
  const tomorrow = addDays(startOfDay(now), 1);
  const out = [];

  const [budget, cur30, prevTotals, merchants, weekdaySplit, small, noInvoice, subs, catNow, catPrev] = await Promise.all([
    budgetStatus(user),
    totalsBetween(user._id, last30, tomorrow),
    totalsBetween(user._id, prev30, last30),
    Expense.aggregate([
      { $match: { user: user._id, date: { $gte: last30 }, merchant: { $nin: ['', null] } } },
      { $group: { _id: { $toLower: '$merchant' }, name: { $first: '$merchant' }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      { $sort: { count: -1, total: -1 } }, { $limit: 1 },
    ]),
    Expense.aggregate([
      { $match: { user: user._id, date: { $gte: last30 } } },
      { $group: { _id: { $in: [{ $dayOfWeek: '$date' }, [1, 7]] }, total: { $sum: '$amount' }, days: { $addToSet: { $dateToString: { format: '%Y-%m-%d', date: '$date' } } } } },
    ]),
    Expense.aggregate([{ $match: { user: user._id, date: { $gte: last30 }, amount: { $lt: 300 } } }, { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    Expense.countDocuments({ user: user._id, amount: { $gte: 5000 }, 'attachments.0': { $exists: false } }),
    Category.findOne({ user: user._id, name: /subscription/i }).lean().then((c) => c && Expense.aggregate([{ $match: { user: user._id, category: c._id, date: { $gte: last30 } } }, { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }])),
    Expense.aggregate([{ $match: { user: user._id, date: { $gte: last30 } } }, { $group: { _id: '$category', total: { $sum: '$amount' } } }]),
    Expense.aggregate([{ $match: { user: user._id, date: { $gte: addDays(last30, -90), $lt: last30 } } }, { $group: { _id: '$category', total: { $sum: '$amount' } } }]),
  ]);

  // 1. overall budget pace
  const o = budget.overall;
  if (o.budget) {
    if (o.spent > o.budget) out.push({ tone: 'danger', icon: '🚨', title: 'Over your monthly budget', body: `You've spent ${money(o.spent, cur)} of ${money(o.budget, cur)} with ${budget.daysLeft} days to go.` });
    else if (o.projected > o.budget) out.push({ tone: 'warn', icon: '📈', title: 'On pace to overspend', body: `At this rate you'll end the month around ${money(o.projected, cur)}, ${money(o.projected - o.budget, cur)} over budget. Keep daily spend under ${money(o.dailyAllowance, cur)} to stay on track.` });
    else out.push({ tone: 'good', icon: '🎯', title: 'Budget on track', body: `${money(o.remaining, cur)} left this month. That's ${money(o.dailyAllowance, cur)} a day for the next ${budget.daysLeft + 1} days.` });
  } else {
    out.push({ tone: 'info', icon: '🧭', title: 'Set a monthly budget', body: budget.suggestedTotal ? `Based on your history, a budget of about ${money(budget.suggestedTotal, cur)} fits how you spend. Open Budgets to apply suggestions in one click.` : 'Pick a monthly limit, or use the 50/30/20 planner in Budgets to split your income into needs, wants and savings.', action: { label: 'Plan budget', to: '/budgets' } });
  }

  // 2. category budgets
  for (const c of budget.categories.filter((x) => x.status === 'over').slice(0, 2)) {
    out.push({ tone: 'danger', icon: c.icon, title: `${c.name} is over budget`, body: `${money(c.spent, cur)} spent against a ${money(c.budget, cur)} budget (${Math.round(c.pct)}%).` });
  }
  for (const c of budget.categories.filter((x) => x.status === 'risk').slice(0, 2)) {
    out.push({ tone: 'warn', icon: c.icon, title: `${c.name} may run over`, body: `Projected ${money(c.projected, cur)} this month vs a ${money(c.budget, cur)} budget.` });
  }

  // 3. 30-day trend
  if (prevTotals.total > 0 && cur30.total > 0) {
    const ch = ((cur30.total - prevTotals.total) / prevTotals.total) * 100;
    if (ch <= -10) out.push({ tone: 'good', icon: '🌱', title: `Spending down ${Math.abs(Math.round(ch))}%`, body: `You spent ${money(cur30.total, cur)} in the last 30 days, ${money(prevTotals.total - cur30.total, cur)} less than the 30 days before. Nice.` });
    else if (ch >= 15) out.push({ tone: 'warn', icon: '⚡', title: `Spending up ${Math.round(ch)}%`, body: `${money(cur30.total, cur)} in the last 30 days vs ${money(prevTotals.total, cur)} the 30 days before.` });
  }

  // 4. category spikes vs 3-month average
  const prevMap = new Map(catPrev.map((c) => [c._id.toString(), c.total / 3]));
  const catNames = new Map(budget.categories.map((c) => [c._id.toString(), c]));
  const spikes = catNow
    .map((c) => ({ ...c, avg: prevMap.get(c._id.toString()) || 0 }))
    .filter((c) => c.avg > 500 && c.total > c.avg * 1.4)
    .sort((a, b) => b.total / b.avg - a.total / a.avg);
  if (spikes[0]) {
    const c = catNames.get(spikes[0]._id.toString());
    if (c) out.push({ tone: 'warn', icon: c.icon, title: `${c.name} spiked`, body: `${money(spikes[0].total, cur)} in 30 days, about ${Math.round((spikes[0].total / spikes[0].avg - 1) * 100)}% above your usual ${money(spikes[0].avg, cur)}.` });
  }

  // 5. habit: most frequent merchant
  const m = merchants[0];
  if (m && m.count >= 4) {
    out.push({ tone: 'info', icon: '🔁', title: `${m.name} habit`, body: `${m.count} payments to ${m.name} in 30 days, ${money(m.total, cur)} total. Cutting that in half would save about ${money(m.total / 2, cur)} a month.` });
  }

  // 6. small purchases add up
  const s = small[0];
  if (s && s.count >= 8) out.push({ tone: 'info', icon: '🪙', title: 'Small buys add up', body: `${s.count} purchases under ${money(300, cur)} came to ${money(s.total, cur)} this month. That's the "latte factor".` });

  // 7. weekend vs weekday
  const we = weekdaySplit.find((w) => w._id === true);
  const wd = weekdaySplit.find((w) => w._id === false);
  if (we && wd && we.days.length && wd.days.length) {
    const wePerDay = we.total / we.days.length;
    const wdPerDay = wd.total / wd.days.length;
    if (wePerDay > wdPerDay * 1.5) out.push({ tone: 'info', icon: '🎉', title: 'Weekend splurges', body: `You spend about ${money(wePerDay, cur)} per weekend day vs ${money(wdPerDay, cur)} on weekdays.` });
  }

  // 8. subscriptions audit
  const sub = subs?.[0];
  if (sub && sub.total > 0) out.push({ tone: 'info', icon: '🔍', title: 'Subscription check', body: `${sub.count} subscription payments in 30 days, ${money(sub.total, cur)} total (${money(sub.total * 12, cur)} a year). Cancel the ones you no longer use.` });

  // 9. missing invoices
  if (noInvoice > 0) out.push({ tone: 'info', icon: '🧾', title: 'Missing invoices', body: `${noInvoice} expense${noInvoice > 1 ? 's' : ''} over ${money(5000, cur)} ${noInvoice > 1 ? 'have' : 'has'} no invoice attached. Handy for returns and warranty claims.`, action: { label: 'Review', to: '/expenses?hasInvoice=false&min=5000' } });

  // 10. no-spend days this month
  const spendDays = await Expense.aggregate([
    { $match: { user: user._id, date: { $gte: start, $lt: tomorrow } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } } } },
  ]);
  const noSpend = now.getDate() - spendDays.length;
  if (noSpend >= 3 && spendDays.length) out.push({ tone: 'good', icon: '🧘', title: `${noSpend} no-spend days`, body: `You've had ${noSpend} days without spending this month. Keep the streak going.` });

  out.push(...(await moneyInsights(user, cur)));
  // Most urgent first, then good news, then tips.
  const rank = { danger: 0, warn: 1, good: 2, info: 3 };
  return out.map((x, i) => ({ ...x, i })).sort((a, b) => rank[a.tone] - rank[b.tone] || a.i - b.i).map(({ i, ...x }) => x);
}

/** Income vs spending per month, plus this month's savings rate. */
export async function cashflow(user, months = 6, tz) {
  const timezone = safeTz(tz);
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);
  const group = (M) => M.aggregate([
    { $match: { user: user._id, date: { $gte: from } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date', timezone } }, total: { $sum: '$amount' } } },
  ]);
  const [inc, exp] = await Promise.all([group(Income), group(Expense)]);
  const im = new Map(inc.map((x) => [x._id, x.total])); const em = new Map(exp.map((x) => [x._id, x.total]));
  const list = [];
  for (let i = 0; i < months; i += 1) {
    const d = new Date(from.getFullYear(), from.getMonth() + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const income = round(im.get(key) || 0); const expenses = round(em.get(key) || 0);
    list.push({ key, label: d.toLocaleString('en', { month: 'short' }), income, expenses, net: round(income - expenses), rate: income > 0 ? round(((income - expenses) / income) * 100) : null });
  }
  const cur = list.at(-1);
  const withIncome = list.filter((m) => m.income > 0);
  return {
    months: list,
    thisMonth: cur,
    avgRate: withIncome.length ? round(withIncome.reduce((s, m) => s + m.rate, 0) / withIncome.length) : null,
    totalSaved: round(list.reduce((s, m) => s + m.net, 0)),
  };
}

/** One call for the dashboard's side widgets: upcoming bills, who owes whom, goals. */
export async function extras(user) {
  const today = startOfDay(new Date());
  const [rules, balances, goals] = await Promise.all([
    Recurring.find({ user: user._id, active: true }).populate('category', 'name icon color').lean(),
    peopleBalances(user._id),
    Goal.find({ user: user._id, archived: false }).sort({ achievedAt: 1, createdAt: -1 }).limit(4),
  ]);
  const upcoming = occurrences(rules, addDays(today, 14)).slice(0, 6).map(({ rule, date }) => ({ id: rule._id, title: rule.title, amount: rule.amount, kind: rule.kind, date, category: rule.category, overdue: date < today, autoLog: rule.autoLog }));
  return {
    upcoming,
    upcomingTotal: round(upcoming.filter((u) => u.kind === 'expense').reduce((s, u) => s + u.amount, 0)),
    people: balances.people.filter((p) => p.net !== 0).slice(0, 5),
    toReceive: balances.toReceive,
    toPay: balances.toPay,
    goals: goals.map((g) => { const j = g.toJSON(); return { _id: j._id, name: j.name, icon: j.icon, color: j.color, target: j.target, saved: j.saved, pct: Math.min(100, round((j.saved / j.target) * 100)), achievedAt: j.achievedAt }; }),
  };
}

/** Extra suggestions from income, recurring bills, loans and goals. */
async function moneyInsights(user, cur) {
  const out = [];
  const now = new Date();
  const { start } = monthRange(now);
  const today = startOfDay(now);
  const [flow, expenseCount, incomeEver, rules, loans, goals, monthTop, catShare] = await Promise.all([
    cashflow(user, 3),
    Expense.countDocuments({ user: user._id }),
    Income.exists({ user: user._id }),
    Recurring.find({ user: user._id }).lean(),
    Loan.find({ user: user._id, closedAt: null }),
    Goal.find({ user: user._id, archived: false, achievedAt: null }),
    Expense.findOne({ user: user._id, date: { $gte: start } }).sort({ amount: -1 }).populate('category', 'name icon').lean(),
    Expense.aggregate([{ $match: { user: user._id, date: { $gte: start } } }, { $group: { _id: '$category', total: { $sum: '$amount' } } }, { $sort: { total: -1 } }]),
  ]);

  // Getting started
  if (expenseCount < 5) out.push({ tone: 'info', icon: '📥', title: 'Bring in your history', body: 'Import a bank or UPI statement (CSV or PDF) to fill Orbit with past spending in one go. Suggestions get smarter with more data.', action: { label: 'Import statement', to: '/import' } });
  if (!incomeEver) out.push({ tone: 'info', icon: '💼', title: 'Add your income', body: 'Log your salary or other income to see how much you actually save each month.', action: { label: 'Add income', to: '/income' } });
  if (!rules.length && expenseCount >= 1) out.push({ tone: 'info', icon: '🔁', title: 'Automate fixed bills', body: 'Rent, phone, Netflix, EMIs: add them once as recurring and Orbit logs them for you every month.', action: { label: 'Set up recurring', to: '/recurring' } });

  // Savings rate
  const m = flow.thisMonth;
  if (m.income > 0) {
    if (m.rate >= 20) out.push({ tone: 'good', icon: '💪', title: `Saving ${Math.round(m.rate)}% this month`, body: `${money(m.net, cur)} kept from ${money(m.income, cur)} of income. The 20% mark is a solid target and you're past it.` });
    else if (m.rate >= 0) out.push({ tone: 'warn', icon: '🪫', title: `Saving ${Math.round(m.rate)}% this month`, body: `You've kept ${money(m.net, cur)} of ${money(m.income, cur)}. Trimming ${money(Math.max(0, m.income * 0.2 - m.net), cur)} would get you to a 20% savings rate.` });
    else out.push({ tone: 'danger', icon: '🔻', title: 'Spending more than you earn', body: `This month's spending is ${money(-m.net, cur)} above your income of ${money(m.income, cur)}.` });
  } else if (incomeEver && now.getDate() >= 5) {
    out.push({ tone: 'info', icon: '🗓️', title: 'No income logged this month', body: 'Add this month\'s salary so your savings rate stays accurate. Making it recurring means you never have to again.', action: { label: 'Add income', to: '/income' } });
  }

  // Upcoming bills
  const soon = occurrences(rules.filter((r) => r.kind === 'expense'), addDays(today, 7));
  if (soon.length) {
    const total = soon.reduce((s, o) => s + o.rule.amount, 0);
    out.push({ tone: 'info', icon: '⏰', title: `${soon.length} bill${soon.length > 1 ? 's' : ''} due this week`, body: `${soon.slice(0, 3).map((o) => o.rule.title).join(', ')}${soon.length > 3 ? '…' : ''}: ${money(total, cur)} in total.`, action: { label: 'See schedule', to: '/recurring' } });
  }

  // Spot repeating payments that aren't set up as recurring yet
  const tracked = new Set(rules.map((r) => r.title.toLowerCase()));
  const repeats = await Expense.aggregate([
    { $match: { user: user._id, date: { $gte: addDays(today, -95) }, recurring: null } },
    { $group: { _id: { t: { $toLower: '$title' }, a: { $round: ['$amount', 0] } }, title: { $first: '$title' }, amount: { $first: '$amount' }, months: { $addToSet: { $dateToString: { format: '%Y-%m', date: '$date' } } } } },
    { $match: { 'months.2': { $exists: true } } }, { $sort: { amount: -1 } }, { $limit: 3 },
  ]);
  const candidate = repeats.find((r) => !tracked.has(r._id.t));
  if (candidate) out.push({ tone: 'info', icon: '🧲', title: `${candidate.title} looks monthly`, body: `You've paid ${money(candidate.amount, cur)} for it in each of the last ${candidate.months.length} months. Make it recurring so it's logged automatically and shows in upcoming bills.`, action: { label: 'Make recurring', to: '/recurring' } });

  // Lending
  for (const l of loans.filter((x) => x.outstanding > 0)) {
    const overdue = l.dueDate && l.dueDate < today;
    const old = (today - l.date) / 86400000 > 30;
    if (l.direction === 'lent' && (overdue || old)) {
      out.push({ tone: overdue ? 'warn' : 'info', icon: '🤝', title: `${l.person} owes you ${money(l.outstanding, cur)}`, body: overdue ? `It was due on ${l.dueDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}. A friendly reminder might help.` : `Lent ${Math.round((today - l.date) / 86400000)} days ago${l.reason ? ` for ${l.reason}` : ''}.`, action: { label: 'Open lending', to: '/lending' } });
      break;
    }
  }
  const iOwe = loans.find((l) => l.direction === 'borrowed' && l.outstanding > 0 && l.dueDate && l.dueDate < addDays(today, 7));
  if (iOwe) out.push({ tone: 'warn', icon: '📌', title: `Pay back ${iOwe.person}`, body: `${money(iOwe.outstanding, cur)} is due ${iOwe.dueDate < today ? 'already' : `on ${iOwe.dueDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}.`, action: { label: 'Open lending', to: '/lending' } });

  // Goals
  for (const g of goals) {
    const pct = (g.saved / g.target) * 100;
    if (pct >= 85) { out.push({ tone: 'good', icon: g.icon, title: `${g.name} is ${Math.round(pct)}% there`, body: `Just ${money(g.target - g.saved, cur)} to go.`, action: { label: 'Add money', to: '/goals' } }); break; }
    if (g.deadline && g.deadline > today) {
      const monthsLeft = Math.max(0.5, (g.deadline - today) / (30.44 * 86400000));
      const need = (g.target - g.saved) / monthsLeft;
      if (m.income > 0 && need > Math.max(0, m.net)) { out.push({ tone: 'warn', icon: g.icon, title: `${g.name} needs ${money(need, cur)}/month`, body: `To hit it by ${g.deadline.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })} you'd need to set aside more than you're saving right now.`, action: { label: 'Open goals', to: '/goals' } }); break; }
    }
  }

  // Concentration and biggest buy
  const totalMonth = catShare.reduce((s, c) => s + c.total, 0);
  if (catShare[0] && totalMonth > 0 && catShare[0].total / totalMonth > 0.45 && catShare.length > 2) {
    const c = await Category.findById(catShare[0]._id).lean();
    if (c) out.push({ tone: 'info', icon: c.icon, title: `${Math.round((catShare[0].total / totalMonth) * 100)}% went to ${c.name}`, body: `${money(catShare[0].total, cur)} of ${money(totalMonth, cur)} this month. That's where a small cut saves the most.` });
  }
  if (monthTop && totalMonth > 0 && monthTop.amount / totalMonth > 0.25 && catShare.length > 1) out.push({ tone: 'info', icon: '🏷️', title: 'Biggest buy this month', body: `${monthTop.title} at ${money(monthTop.amount, cur)} was ${Math.round((monthTop.amount / totalMonth) * 100)}% of everything you spent.` });
  return out;
}

/** Compact text snapshot for the AI assistant's context. */
export async function snapshot(user) {
  const b = await budgetStatus(user);
  const lines = [
    `This month so far: ${money(b.overall.spent, user.currency)}${b.overall.budget ? ` of ${money(b.overall.budget, user.currency)} budget` : ''}, day ${b.dayOfMonth}/${b.daysInMonth}.`,
    ...b.categories.filter((c) => c.spent || c.budget).map((c) => `- ${c.name}: spent ${money(c.spent, user.currency)}${c.budget ? ` / budget ${money(c.budget, user.currency)}` : ''}`),
  ];
  return lines.join('\n');
}
