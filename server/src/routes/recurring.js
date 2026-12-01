import { Router } from 'express';
import { z } from 'zod';
import { Recurring, FREQUENCIES } from '../models/Recurring.js';
import { Category } from '../models/Category.js';
import { PAYMENT_METHODS } from '../models/Expense.js';
import { INCOME_SOURCES } from '../models/Income.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import { amountField, dateField, optionalDate, round2 } from '../utils/schemas.js';
import { addDays, startOfDay } from '../utils/dates.js';
import { advance, logNow, monthlyEquivalent, occurrences, runDue } from '../services/recurring.js';

const router = Router();

const schema = z.object({
  kind: z.enum(['expense', 'income']).optional().default('expense'),
  title: z.string().trim().min(1, 'Give it a name').max(120),
  amount: amountField,
  category: z.string().optional().nullable(),
  source: z.enum(INCOME_SOURCES).optional(),
  merchant: z.string().trim().max(80).optional().default(''),
  paymentMethod: z.enum(PAYMENT_METHODS).optional().default('upi'),
  notes: z.string().trim().max(1000).optional().default(''),
  frequency: z.enum(FREQUENCIES).default('monthly'),
  interval: z.coerce.number().int().min(1).max(24).optional().default(1),
  startDate: dateField,
  endDate: optionalDate,
  autoLog: z.boolean().optional().default(true),
  remindDays: z.coerce.number().int().min(0).max(30).optional().default(3),
});

async function checkCategory(userId, data) {
  if (data.kind === 'income' || !data.category) { data.category = data.kind === 'income' ? null : data.category || null; return; }
  if (!(await Category.exists({ _id: data.category, user: userId }))) throw new HttpError(400, 'That category does not exist');
}

const decorate = (r) => ({ ...r, monthly: round2(monthlyEquivalent(r)) });

router.get('/', asyncHandler(async (req, res) => {
  await runDue(req.user._id);
  const rules = await Recurring.find({ user: req.user._id }).sort({ active: -1, nextDate: 1 }).populate('category', 'name icon color').lean();
  const today = startOfDay(new Date());
  const until = addDays(today, Number(req.query.days) || 30);
  const upcoming = occurrences(rules, until).map(({ rule, date }) => ({
    id: rule._id, title: rule.title, amount: rule.amount, kind: rule.kind, date, category: rule.category, autoLog: rule.autoLog, overdue: date < today,
  }));
  const active = rules.filter((r) => r.active);
  res.json({
    items: rules.map(decorate),
    upcoming,
    monthlyExpenses: round2(active.filter((r) => r.kind === 'expense').reduce((s, r) => s + monthlyEquivalent(r), 0)),
    monthlyIncome: round2(active.filter((r) => r.kind === 'income').reduce((s, r) => s + monthlyEquivalent(r), 0)),
  });
}));

router.post('/', asyncHandler(async (req, res) => {
  const data = schema.parse(req.body);
  await checkCategory(req.user._id, data);
  // The first occurrence is the start date. If that's in the past, earlier ones are logged now (auto-log only).
  const rule = await Recurring.create({ ...data, user: req.user._id, nextDate: data.startDate });
  const logged = await runDue(req.user._id);
  res.status(201).json({ recurring: await Recurring.findById(rule._id).populate('category', 'name icon color'), logged });
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const rule = await Recurring.findOne({ _id: req.params.id, user: req.user._id });
  if (!rule) throw new HttpError(404, 'Recurring item not found');
  const data = schema.partial().extend({ active: z.boolean().optional(), nextDate: optionalDate }).parse(req.body);
  if (data.category !== undefined || data.kind) await checkCategory(req.user._id, { kind: data.kind || rule.kind, ...data });
  // Changing the start date moves the schedule to it if nothing has been logged yet.
  if (data.startDate && !rule.timesLogged && !data.nextDate) data.nextDate = data.startDate;
  Object.assign(rule, data);
  await rule.save();
  const logged = await runDue(req.user._id);
  res.json({ recurring: await Recurring.findById(rule._id).populate('category', 'name icon color'), logged });
}));

// Log the next occurrence now (used for remind-only items, or paying early).
router.post('/:id/log', asyncHandler(async (req, res) => {
  const rule = await Recurring.findOne({ _id: req.params.id, user: req.user._id });
  if (!rule) throw new HttpError(404, 'Recurring item not found');
  const entry = await logNow(rule);
  res.json({ recurring: rule, entry });
}));

// Skip the next occurrence without logging it.
router.post('/:id/skip', asyncHandler(async (req, res) => {
  const rule = await Recurring.findOne({ _id: req.params.id, user: req.user._id });
  if (!rule) throw new HttpError(404, 'Recurring item not found');
  rule.nextDate = advance(rule.nextDate, rule.frequency, rule.interval, new Date(rule.startDate).getDate());
  await rule.save();
  res.json({ recurring: rule });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const r = await Recurring.deleteOne({ _id: req.params.id, user: req.user._id });
  if (!r.deletedCount) throw new HttpError(404, 'Recurring item not found');
  res.json({ ok: true });
}));

export default router;
