import { Router } from 'express';
import { z } from 'zod';
import { Split } from '../models/Split.js';
import { Expense } from '../models/Expense.js';
import { Category } from '../models/Category.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import { amountField, dateField, personField, round2 } from '../utils/schemas.js';
import { canonicalPerson, peopleBalances } from '../services/people.js';

const router = Router();

const schema = z.object({
  title: z.string().trim().min(1, 'What was it for?').max(120),
  total: amountField,
  date: dateField,
  paidBy: personField.default('me'),
  shares: z.array(z.object({ person: personField, amount: z.coerce.number().min(0) })).min(2, 'Add at least one other person'),
  category: z.string().optional().nullable(),
  notes: z.string().trim().max(1000).optional().default(''),
  logMyShare: z.boolean().optional().default(true),
});

const isMe = (n) => n.trim().toLowerCase() === 'me';

async function normalise(userId, data) {
  data.paidBy = isMe(data.paidBy) ? 'me' : await canonicalPerson(userId, data.paidBy);
  const seen = new Set();
  data.shares = await Promise.all(data.shares.map(async (s) => ({ ...s, amount: round2(s.amount), person: isMe(s.person) ? 'me' : await canonicalPerson(userId, s.person) })));
  for (const s of data.shares) {
    const k = s.person.toLowerCase();
    if (seen.has(k)) throw new HttpError(400, `${s.person} is listed twice`);
    seen.add(k);
  }
  const sum = round2(data.shares.reduce((s, x) => s + x.amount, 0));
  if (Math.abs(sum - data.total) > 0.05) throw new HttpError(400, `Shares add up to ${sum}, but the bill is ${data.total}`);
  if (!data.shares.some((s) => s.person === 'me') && data.paidBy !== 'me') throw new HttpError(400, 'You need to be part of the split, or the one who paid');
  // The payer's own share is already "settled" with themselves.
  data.shares = data.shares.map((s) => ({ ...s, settled: s.person === data.paidBy, settledAt: s.person === data.paidBy ? new Date() : null }));
  if (data.category && !(await Category.exists({ _id: data.category, user: userId }))) throw new HttpError(400, 'That category does not exist');
  return data;
}

/** Keep "my share" in sync as a normal expense, so splits show up in spending. */
async function syncExpense(split, userId, log) {
  const mine = split.shares.find((s) => s.person === 'me')?.amount || 0;
  if (!log || mine <= 0) {
    if (split.expense) await Expense.deleteOne({ _id: split.expense, user: userId });
    split.expense = null;
    return;
  }
  const category = split.category || (await Category.findOne({ user: userId, name: 'Other' }))?._id || (await Category.findOne({ user: userId }))?._id;
  const fields = { title: split.title, amount: mine, date: split.date, category, notes: split.paidBy === 'me' ? `Your share of ${split.total} (split)` : `Your share, paid by ${split.paidBy}`, tags: ['split'] };
  const existing = split.expense && (await Expense.findOneAndUpdate({ _id: split.expense, user: userId }, fields));
  if (!existing) split.expense = (await Expense.create({ ...fields, user: userId, paymentMethod: 'upi' }))._id;
}

router.get('/', asyncHandler(async (req, res) => {
  const [items, balances] = await Promise.all([
    Split.find({ user: req.user._id }).sort({ date: -1, createdAt: -1 }).limit(300).populate('category', 'name icon color').lean(),
    peopleBalances(req.user._id),
  ]);
  res.json({ items: items.map((s) => ({ ...s, open: s.shares.some((x) => !x.settled) })), ...balances });
}));

router.post('/', asyncHandler(async (req, res) => {
  const data = await normalise(req.user._id, schema.parse(req.body));
  const { logMyShare, ...rest } = data;
  const split = new Split({ ...rest, user: req.user._id });
  await syncExpense(split, req.user._id, logMyShare);
  await split.save();
  res.status(201).json({ split });
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const split = await Split.findOne({ _id: req.params.id, user: req.user._id });
  if (!split) throw new HttpError(404, 'Split not found');
  const data = await normalise(req.user._id, schema.parse(req.body));
  const { logMyShare, ...rest } = data;
  // keep settled flags for people who were already settled
  const prev = new Map(split.shares.map((s) => [s.person.toLowerCase(), s]));
  rest.shares = rest.shares.map((s) => (prev.get(s.person.toLowerCase())?.settled ? { ...s, settled: true, settledAt: prev.get(s.person.toLowerCase()).settledAt } : s));
  Object.assign(split, rest);
  await syncExpense(split, req.user._id, logMyShare);
  await split.save();
  res.json({ split });
}));

// Toggle a share as settled / unsettled.
router.post('/:id/shares/:sid/settle', asyncHandler(async (req, res) => {
  const split = await Split.findOne({ _id: req.params.id, user: req.user._id });
  const share = split?.shares.id(req.params.sid);
  if (!share) throw new HttpError(404, 'Split not found');
  share.settled = req.body?.settled ?? !share.settled;
  share.settledAt = share.settled ? new Date() : null;
  await split.save();
  res.json({ split, allSettled: split.shares.every((s) => s.settled) });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const split = await Split.findOne({ _id: req.params.id, user: req.user._id });
  if (!split) throw new HttpError(404, 'Split not found');
  if (split.expense) await Expense.deleteOne({ _id: split.expense, user: req.user._id });
  await split.deleteOne();
  res.json({ ok: true });
}));

export default router;
