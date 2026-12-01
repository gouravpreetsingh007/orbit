import { Router } from 'express';
import { z } from 'zod';
import { Expense } from '../models/Expense.js';
import { Category } from '../models/Category.js';
import { Income } from '../models/Income.js';
import { Loan } from '../models/Loan.js';
import { asyncHandler } from '../utils/httpError.js';
import { detectIntent, parseExpenses, parsePeriod, guessCategory, parseIncome, parseLoan } from '../services/nlp.js';
import { canonicalPerson, peopleBalances } from '../services/people.js';
import { aiEnabled, understand } from '../services/ai.js';
import { snapshot } from '../services/analytics.js';
import { addDays } from '../utils/dates.js';

const router = Router();

const money = (n, cur) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: cur || 'INR', maximumFractionDigits: 2 }).format(n);
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const bodySchema = z.object({
  message: z.string().trim().min(1, 'Type something').max(2000),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() })).max(30).optional().default([]),
  lastLoggedIds: z.array(z.string()).optional().default([]),
  lastLogged: z.object({
    expenses: z.array(z.string()).optional().default([]),
    incomes: z.array(z.string()).optional().default([]),
    loans: z.array(z.object({ id: z.string(), paymentId: z.string().optional() })).optional().default([]),
  }).optional(),
});

const noon = (d) => { const x = new Date(d); x.setHours(12, 0, 0, 0); return x; };
const ymdDate = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? new Date(`${s}T12:00:00`) : noon(new Date()));

/** Create loans, or apply repayments to the oldest open loans with that person. */
async function applyLoans(user, items) {
  const out = []; const notes = [];
  for (const it of items) {
    const person = await canonicalPerson(user._id, it.person);
    if (it.action === 'lent' || it.action === 'borrowed') {
      const loan = await Loan.create({ user: user._id, person, direction: it.action, amount: it.amount, date: noon(it.date), reason: it.reason || '' });
      out.push({ action: it.action, person, amount: it.amount, loan: loan.toJSON(), ref: { id: loan._id.toString() } });
      continue;
    }
    const direction = it.action === 'received_back' ? 'lent' : 'borrowed';
    const rx = new RegExp(`^${person.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    const open = (await Loan.find({ user: user._id, person: rx, direction }).sort({ date: 1 })).filter((l) => l.outstanding > 0);
    if (!open.length) {
      notes.push(direction === 'lent' ? `I couldn't find money you lent to ${person} that's still open.` : `I couldn't find an open amount you owe ${person}.`);
      continue;
    }
    let left = it.amount;
    for (const loan of open) {
      if (left <= 0) break;
      const pay = Math.min(left, loan.outstanding);
      loan.payments.push({ amount: pay, date: noon(it.date), note: 'via chat' });
      const p = loan.payments.at(-1);
      if (loan.outstanding <= 0) loan.closedAt = new Date();
      await loan.save();
      left = Math.round((left - pay) * 100) / 100;
      out.push({ action: it.action, person, amount: pay, loan: loan.toJSON(), settled: loan.outstanding <= 0, ref: { id: loan._id.toString(), paymentId: p._id.toString() } });
    }
    if (left > 0) notes.push(`That's ${money(left, user.currency)} more than what was open with ${person}, so I recorded only the open amount.`);
  }
  return { loans: out, notes };
}

function describeLoans(loans, cur) {
  return loans.map((l) => {
    const m = money(l.amount, cur);
    if (l.action === 'lent') return `Noted: you lent **${m}** to ${l.person}.`;
    if (l.action === 'borrowed') return `Noted: you borrowed **${m}** from ${l.person}.`;
    if (l.action === 'received_back') return `${l.person} paid you back **${m}**.${l.settled ? ' All settled 🎉' : ` ${money(l.loan.outstanding, cur)} still to come.`}`;
    return `You paid ${l.person} back **${m}**.${l.settled ? ' All settled 🎉' : ` ${money(l.loan.outstanding, cur)} left to pay.`}`;
  }).join('\n');
}

async function incomeAnswer(user, q) {
  const r = await Income.aggregate([{ $match: { user: user._id, date: { $gte: q.from, $lt: q.to } } }, { $group: { _id: '$source', total: { $sum: '$amount' } } }, { $sort: { total: -1 } }]);
  const spent = await Expense.aggregate([{ $match: { user: user._id, date: { $gte: q.from, $lt: q.to } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]);
  const total = r.reduce((s, x) => s + x.total, 0);
  const out = spent[0]?.total || 0;
  const lines = [`You received **${money(total, user.currency)}** ${q.label}.`];
  if (r.length > 1) lines.push(`By source: ${r.map((x) => `${x._id} ${money(x.total, user.currency)}`).join(', ')}.`);
  if (total > 0) lines.push(`You spent ${money(out, user.currency)} in the same period, so you ${total >= out ? `saved **${money(total - out, user.currency)}** (${Math.round(((total - out) / total) * 100)}%)` : `overspent by **${money(out - total, user.currency)}**`}.`);
  return lines.join('\n');
}

async function loansAnswer(user) {
  const b = await peopleBalances(user._id);
  const owe = b.people.filter((p) => p.net > 0); const iOwe = b.people.filter((p) => p.net < 0);
  if (!owe.length && !iOwe.length) return "You're all square with everyone. Nobody owes you and you don't owe anyone.";
  const lines = [];
  if (owe.length) lines.push(`People owe you **${money(b.toReceive, user.currency)}**: ${owe.slice(0, 6).map((p) => `${p.name} ${money(p.net, user.currency)}`).join(', ')}.`);
  if (iOwe.length) lines.push(`You owe **${money(b.toPay, user.currency)}**: ${iOwe.slice(0, 6).map((p) => `${p.name} ${money(-p.net, user.currency)}`).join(', ')}.`);
  return lines.join('\n');
}

const HELP = [
  'Just tell me about your money the way you would text a friend. For example:',
  '• "Spent 450 on lunch" or "250 on coffee and 1.2k on Uber yesterday"',
  '• "Salary 85000 credited" or "got 12k for the logo project"',
  '• "Lent 500 to Rahul", "borrowed 2k from Aman", "Rahul paid me back 200"',
  'You can also ask "how much did I spend on food last month?", "who owes me money?" or "what\'s left in my budget?". Say "undo" to remove what I just logged.',
].join('\n');

async function answerQuery(user, categories, q) {
  const match = { user: user._id, date: { $gte: q.from, $lt: q.to } };
  if (q.category) match.category = q.category._id;
  if (q.search) { const rx = new RegExp(escapeRegex(q.search), 'i'); match.$or = [{ title: rx }, { merchant: rx }]; }

  const [totals, byCat, top] = await Promise.all([
    Expense.aggregate([{ $match: match }, { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    Expense.aggregate([{ $match: match }, { $group: { _id: '$category', total: { $sum: '$amount' } } }, { $sort: { total: -1 } }, { $limit: 3 }]),
    Expense.find(match).sort({ amount: -1 }).limit(3).populate('category', 'name icon color').lean(),
  ]);
  const t = totals[0] || { total: 0, count: 0 };
  const scope = [q.category && q.category.name, q.search && `"${q.search}"`].filter(Boolean).join(' / ');
  const lines = [`You spent **${money(t.total, user.currency)}**${scope ? ` on ${scope}` : ''} ${q.label} across ${t.count} expense${t.count === 1 ? '' : 's'}.`];
  if (!q.category && byCat.length) {
    const names = new Map(categories.map((c) => [c._id.toString(), c]));
    lines.push(`Top categories: ${byCat.map((c) => { const k = names.get(c._id.toString()); return `${k?.icon || ''} ${k?.name || 'Other'} ${money(c.total, user.currency)}`; }).join(', ')}.`);
  }
  if (q.category?.budget) {
    const pct = Math.round((t.total / q.category.budget) * 100);
    lines.push(`That's ${pct}% of your ${money(q.category.budget, user.currency)} ${q.category.name} budget.`);
  }
  return { text: lines.join('\n'), expenses: top, filter: { from: q.from, to: addDays(q.to, -1), category: q.category?._id, q: q.search || undefined } };
}

async function budgetAnswer(user) {
  const s = await snapshot(user);
  return s;
}

router.post('/', asyncHandler(async (req, res) => {
  const { message, history, lastLoggedIds, lastLogged } = bodySchema.parse(req.body);
  const user = req.user;
  const categories = await Category.find({ user: user._id }).lean();
  const byName = (name) => categories.find((c) => c.name.toLowerCase() === String(name || '').toLowerCase());

  let parsed = null;
  let engine = 'rules';
  if (aiEnabled()) {
    try {
      const people = (await Loan.distinct('person', { user: user._id })).slice(0, 40);
      parsed = await understand(message, { categories, currency: user.currency, history, context: await snapshot(user), people });
      engine = 'ai';
    } catch (err) {
      console.warn('[chat] AI unavailable, falling back to rules:', err.message);
    }
  }

  // Normalise AI or rule-based output into one shape.
  let intent; let drafts = []; let incomes = []; let loanItems = []; let reply = ''; let query = null; let topic = 'spending';
  if (parsed) {
    intent = parsed.intent;
    reply = parsed.reply;
    drafts = parsed.expenses.filter((e) => e.amount > 0).map((e) => ({
      ...e,
      category: (byName(e.category) || guessCategory(`${e.title} ${e.category}`, categories))?._id,
      date: ymdDate(e.date),
    }));
    incomes = (parsed.incomes || []).filter((i) => i.amount > 0).map((i) => ({ ...i, date: ymdDate(i.date) }));
    loanItems = (parsed.loans || []).filter((l) => l.amount > 0 && l.person?.trim()).map((l) => ({ ...l, date: ymdDate(l.date) }));
    if (intent === 'query') {
      topic = parsed.query.topic || 'spending';
      const from = new Date(`${parsed.query.from}T00:00:00`);
      const to = addDays(new Date(`${parsed.query.to}T00:00:00`), 1);
      query = Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())
        ? parsePeriod(message)
        : { from, to, label: parsed.query.label || 'in that period' };
      query.category = byName(parsed.query.category) || null;
      query.search = parsed.query.search || '';
    }
    if (intent === 'log' && !drafts.length && !incomes.length && !loanItems.length) intent = 'chat';
  } else {
    intent = detectIntent(message);
    const loan = parseLoan(message);
    const income = !loan && parseIncome(message);
    if (intent === 'query') {
      if (/\b(owe|owes|lent|borrow|lend|loan|udhaar|udhar)/i.test(message)) topic = 'loans';
      else if (/\b(earn|earned|income|salary|received|made)\b/i.test(message)) topic = 'income';
      query = parsePeriod(message);
      const mentioned = categories.find((c) => message.toLowerCase().includes(c.name.toLowerCase().split(/[ &]/)[0]));
      query.category = mentioned || (/\bon\s+\w+/i.test(message) ? guessCategory(message.replace(/how much|did i|spend|spent|this|last|month|week|year|today/gi, ''), categories) : null);
      if (query.category?.name === 'Other') query.category = null;
      query.search = '';
    } else if (loan) { intent = 'log'; loanItems = [loan]; } else if (income) { intent = 'log'; incomes = [{ ...income, date: noon(income.date) }]; } else if (intent === 'log') {
      drafts = parseExpenses(message, categories).map((d) => ({ ...d, date: noon(d.date) }));
    }
  }

  if (intent === 'log' && (drafts.length || incomes.length || loanItems.length)) {
    const created = drafts.length ? await Expense.insertMany(drafts.map((d) => ({
      user: user._id,
      title: String(d.title || 'Expense').slice(0, 120),
      amount: Math.round(Number(d.amount) * 100) / 100,
      date: d.date,
      category: d.category || categories[0]._id,
      merchant: String(d.merchant || '').slice(0, 80),
      paymentMethod: d.paymentMethod || 'upi',
      notes: String(d.notes || '').slice(0, 1000),
      tags: [...new Set(['via-chat', ...(d.tags || []).map((t) => String(t).toLowerCase().slice(0, 30))])].slice(0, 10),
    }))) : [];
    const expenses = await Expense.find({ _id: { $in: created.map((c) => c._id) } }).populate('category', 'name icon color').lean();
    const incomeDocs = incomes.length ? await Income.insertMany(incomes.map((i) => ({ user: user._id, title: String(i.title || 'Income').slice(0, 120), amount: Math.round(i.amount * 100) / 100, date: i.date, source: i.source || 'other', notes: 'via chat' }))) : [];
    const { loans, notes } = loanItems.length ? await applyLoans(user, loanItems) : { loans: [], notes: [] };

    const parts = [];
    if (expenses.length === 1) parts.push(`Logged **${expenses[0].title}** for **${money(expenses[0].amount, user.currency)}** under ${expenses[0].category?.icon} ${expenses[0].category?.name}.`);
    else if (expenses.length) parts.push(`Logged ${expenses.length} expenses totalling **${money(expenses.reduce((s, e) => s + e.amount, 0), user.currency)}**.`);
    if (incomeDocs.length) parts.push(`Added **${money(incomeDocs.reduce((s, i) => s + i.amount, 0), user.currency)}** of income${incomeDocs.length === 1 ? ` (${incomeDocs[0].title})` : ''} 💰`);
    if (loans.length) parts.push(describeLoans(loans, user.currency));
    parts.push(...notes);
    if (!expenses.length && !incomeDocs.length && !loans.length) {
      return res.json({ intent: 'chat', engine, reply: notes.join('\n') || reply || "I couldn't log that." });
    }
    // Rules always get a precise summary; the AI's own reply is kept when it only logged expenses.
    const text = engine === 'ai' && reply && !loans.length && !notes.length ? reply : parts.join('\n');
    return res.json({ intent: 'log', engine, reply: text, expenses, incomes: incomeDocs, loans });
  }

  if (intent === 'undo') {
    const lg = lastLogged || { expenses: lastLoggedIds, incomes: [], loans: [] };
    const removed = [];
    if (lg.expenses?.length) {
      const docs = await Expense.find({ _id: { $in: lg.expenses }, user: user._id }).lean();
      await Expense.deleteMany({ _id: { $in: docs.map((r) => r._id) } });
      removed.push(...docs.map((d) => d.title));
    }
    if (lg.incomes?.length) {
      const docs = await Income.find({ _id: { $in: lg.incomes }, user: user._id }).lean();
      await Income.deleteMany({ _id: { $in: docs.map((r) => r._id) } });
      removed.push(...docs.map((d) => d.title));
    }
    for (const ref of lg.loans || []) {
      const loan = await Loan.findOne({ _id: ref.id, user: user._id });
      if (!loan) continue;
      if (ref.paymentId) { loan.payments.pull(ref.paymentId); loan.closedAt = loan.outstanding <= 0 ? loan.closedAt : null; await loan.save(); removed.push(`repayment with ${loan.person}`); } else { await loan.deleteOne(); removed.push(`loan with ${loan.person}`); }
    }
    return res.json({ intent: 'undo', engine, reply: removed.length ? `Done, removed ${removed.map((r) => `**${r}**`).join(', ')}.` : "There's nothing from this chat to undo yet.", removed });
  }

  if (intent === 'query' && query) {
    if (topic === 'loans') return res.json({ intent: 'query', engine, reply: await loansAnswer(user) });
    if (topic === 'income') return res.json({ intent: 'query', engine, reply: await incomeAnswer(user, query) });
    if ((topic === 'budget' || /\bbudget|left|remaining\b/i.test(message)) && !query.category && !query.search) {
      return res.json({ intent: 'query', engine, reply: `Here's where your budgets stand:\n${await budgetAnswer(user)}` });
    }
    const a = await answerQuery(user, categories, query);
    return res.json({ intent: 'query', engine, reply: engine === 'ai' && reply ? `${reply}\n${a.text}` : a.text, expenses: a.expenses, filter: a.filter });
  }

  if (intent === 'help') return res.json({ intent: 'help', engine, reply: HELP });
  if (intent === 'greeting') return res.json({ intent: 'chat', engine, reply: `Hey ${user.name.split(' ')[0]}! Tell me what you spent, earned, lent or borrowed and I'll log it.` });
  if (engine === 'ai' && reply) return res.json({ intent: 'chat', engine, reply });
  return res.json({ intent: 'unknown', engine, reply: "I couldn't find an amount in that. Try something like \"spent 450 on lunch\" or type **help**." });
}));

router.get('/status', (_req, res) => res.json({ ai: aiEnabled() }));

export default router;
