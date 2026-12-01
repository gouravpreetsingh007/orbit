import { Router } from 'express';
import { z } from 'zod';
import { Income, INCOME_SOURCES } from '../models/Income.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import { amountField, dateField, escapeRegex, round2 } from '../utils/schemas.js';
import { addDays } from '../utils/dates.js';

const router = Router();

const schema = z.object({
  title: z.string().trim().min(1, 'Give it a title').max(120),
  amount: amountField,
  date: dateField,
  source: z.enum(INCOME_SOURCES).optional().default('salary'),
  notes: z.string().trim().max(1000).optional().default(''),
});

router.get('/', asyncHandler(async (req, res) => {
  const filter = { user: req.user._id };
  const local = (v) => new Date(`${v}T00:00:00`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '')) filter.date = { ...filter.date, $gte: local(req.query.from) };
  if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '')) filter.date = { ...filter.date, $lt: addDays(local(req.query.to), 1) };
  if (INCOME_SOURCES.includes(req.query.source)) filter.source = req.query.source;
  if (req.query.q) filter.title = new RegExp(escapeRegex(String(req.query.q)), 'i');
  const limit = Math.min(500, Number(req.query.limit) || 200);
  const [items, totals] = await Promise.all([
    Income.find(filter).sort({ date: -1, createdAt: -1 }).limit(limit).lean(),
    Income.aggregate([{ $match: filter }, { $group: { _id: '$source', total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
  ]);
  const total = totals.reduce((s, t) => s + t.total, 0);
  res.json({ items, total: round2(total), count: totals.reduce((s, t) => s + t.count, 0), bySource: totals.map((t) => ({ source: t._id, total: round2(t.total), count: t.count })).sort((a, b) => b.total - a.total) });
}));

router.post('/', asyncHandler(async (req, res) => {
  const income = await Income.create({ ...schema.parse(req.body), user: req.user._id });
  res.status(201).json({ income });
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const income = await Income.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, schema.partial().parse(req.body), { new: true, runValidators: true });
  if (!income) throw new HttpError(404, 'Income entry not found');
  res.json({ income });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const r = await Income.deleteOne({ _id: req.params.id, user: req.user._id });
  if (!r.deletedCount) throw new HttpError(404, 'Income entry not found');
  res.json({ ok: true });
}));

export default router;
