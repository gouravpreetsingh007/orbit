import { Router } from 'express';
import { z } from 'zod';
import { Loan } from '../models/Loan.js';
import { Split } from '../models/Split.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import { amountField, dateField, optionalDate, personField, round2 } from '../utils/schemas.js';
import { canonicalPerson, peopleBalances, splitEntries } from '../services/people.js';
import { friendsByAlias } from '../services/friends.js';

const router = Router();

const schema = z.object({
  person: personField,
  direction: z.enum(['lent', 'borrowed']),
  amount: amountField,
  date: dateField,
  dueDate: optionalDate,
  reason: z.string().trim().max(200).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
});
const paymentSchema = z.object({ amount: amountField, date: dateField, note: z.string().trim().max(200).optional().default('') });

const refreshClosed = (loan) => { loan.closedAt = loan.outstanding <= 0 ? loan.closedAt || new Date() : null; };

router.get('/', asyncHandler(async (req, res) => {
  const filter = { user: req.user._id };
  if (req.query.person) filter.person = new RegExp(`^${String(req.query.person).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  const [loans, splits, balances] = await Promise.all([
    Loan.find(filter).sort({ closedAt: 1, date: -1 }),
    Split.find({ user: req.user._id }).sort({ date: -1 }).limit(500).lean(),
    peopleBalances(req.user._id),
  ]);
  const friends = await friendsByAlias(req.user);
  balances.people = balances.people.map((p) => ({ ...p, friend: friends.get(p.name.toLowerCase()) || null }));
  const items = loans.map((l) => ({ ...l.toJSON(), kind: 'loan' }));
  // Split shares owed to/by you show up per person too, next to loans.
  const splitItems = splitEntries(splits).filter((e) => !filter.person || filter.person.test(e.person));
  const open = items.filter((l) => l.outstanding > 0);
  res.json({
    items,
    splitItems,
    ...balances,
    lentOutstanding: round2(open.filter((l) => l.direction === 'lent').reduce((s, l) => s + l.outstanding, 0)),
    borrowedOutstanding: round2(open.filter((l) => l.direction === 'borrowed').reduce((s, l) => s + l.outstanding, 0)),
    overdue: open.filter((l) => l.dueDate && new Date(l.dueDate) < new Date()).length,
  });
}));

router.get('/people', asyncHandler(async (req, res) => res.json(await peopleBalances(req.user._id))));

// Settle everything with one person: open loans both ways and unsettled split shares.
router.post('/people/:name/settle', asyncHandler(async (req, res) => {
  const rx = new RegExp(`^${req.params.name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  const loans = await Loan.find({ user: req.user._id, person: rx });
  for (const l of loans) {
    if (l.outstanding > 0) { l.payments.push({ amount: l.outstanding, date: new Date(), note: 'Settled up' }); refreshClosed(l); await l.save(); }
  }
  const splits = await Split.find({ user: req.user._id, $or: [{ paidBy: rx }, { 'shares.person': rx }] });
  for (const s of splits) {
    let changed = false;
    for (const sh of s.shares) {
      const involved = (s.paidBy === 'me' && rx.test(sh.person)) || (rx.test(s.paidBy) && sh.person === 'me');
      if (involved && !sh.settled) { sh.settled = true; sh.settledAt = new Date(); changed = true; }
    }
    if (changed) await s.save();
  }
  res.json({ ok: true, ...(await peopleBalances(req.user._id)) });
}));

router.post('/', asyncHandler(async (req, res) => {
  const data = schema.parse(req.body);
  data.person = await canonicalPerson(req.user._id, data.person);
  const loan = await Loan.create({ ...data, user: req.user._id });
  res.status(201).json({ loan });
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const loan = await Loan.findOne({ _id: req.params.id, user: req.user._id });
  if (!loan) throw new HttpError(404, 'Entry not found');
  const data = schema.partial().parse(req.body);
  if (data.person) data.person = await canonicalPerson(req.user._id, data.person);
  Object.assign(loan, data);
  refreshClosed(loan);
  await loan.save();
  res.json({ loan });
}));

// Record a repayment (money received for "lent", money paid back for "borrowed").
router.post('/:id/payments', asyncHandler(async (req, res) => {
  const loan = await Loan.findOne({ _id: req.params.id, user: req.user._id });
  if (!loan) throw new HttpError(404, 'Entry not found');
  const p = paymentSchema.parse(req.body);
  if (p.amount > loan.outstanding + 0.001) throw new HttpError(400, `Only ${loan.outstanding} is left on this one`);
  loan.payments.push(p);
  refreshClosed(loan);
  await loan.save();
  res.status(201).json({ loan, settled: loan.outstanding <= 0 });
}));

// Settle in full.
router.post('/:id/settle', asyncHandler(async (req, res) => {
  const loan = await Loan.findOne({ _id: req.params.id, user: req.user._id });
  if (!loan) throw new HttpError(404, 'Entry not found');
  if (loan.outstanding > 0) loan.payments.push({ amount: loan.outstanding, date: new Date(), note: 'Settled in full' });
  refreshClosed(loan);
  await loan.save();
  res.json({ loan, settled: true });
}));

router.delete('/:id/payments/:pid', asyncHandler(async (req, res) => {
  const loan = await Loan.findOne({ _id: req.params.id, user: req.user._id });
  if (!loan) throw new HttpError(404, 'Entry not found');
  loan.payments.pull(req.params.pid);
  refreshClosed(loan);
  await loan.save();
  res.json({ loan });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const r = await Loan.deleteOne({ _id: req.params.id, user: req.user._id });
  if (!r.deletedCount) throw new HttpError(404, 'Entry not found');
  res.json({ ok: true });
}));

export default router;
