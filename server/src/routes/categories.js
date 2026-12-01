import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Category } from '../models/Category.js';
import { Expense } from '../models/Expense.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import { monthRange } from '../utils/dates.js';

const router = Router();

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(40),
  icon: z.string().trim().min(1).max(16).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Pick a valid colour').optional(),
  budget: z.coerce.number().min(0).optional(),
});

// List categories with this month's spend and all-time count attached.
router.get('/', asyncHandler(async (req, res) => {
  const { start, end } = monthRange(new Date());
  const [categories, stats] = await Promise.all([
    Category.find({ user: req.user._id }).sort({ createdAt: 1 }).lean(),
    Expense.aggregate([
      { $match: { user: req.user._id } },
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 },
          total: { $sum: '$amount' },
          monthSpent: { $sum: { $cond: [{ $and: [{ $gte: ['$date', start] }, { $lt: ['$date', end] }] }, '$amount', 0] } },
        },
      },
    ]),
  ]);
  const byId = new Map(stats.map((s) => [s._id.toString(), s]));
  res.json({
    categories: categories.map((c) => {
      const s = byId.get(c._id.toString());
      return { ...c, count: s?.count || 0, total: s?.total || 0, monthSpent: s?.monthSpent || 0 };
    }),
  });
}));

router.post('/', asyncHandler(async (req, res) => {
  const category = await Category.create({ ...schema.parse(req.body), user: req.user._id });
  res.status(201).json({ category });
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const category = await Category.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, schema.partial().parse(req.body), { new: true, runValidators: true });
  if (!category) throw new HttpError(404, 'Category not found');
  res.json({ category });
}));

// Bulk-set budgets: { budgets: [{ id, budget }], monthlyBudget? }
router.put('/budgets', asyncHandler(async (req, res) => {
  const { budgets, monthlyBudget } = z
    .object({ budgets: z.array(z.object({ id: z.string(), budget: z.coerce.number().min(0) })), monthlyBudget: z.coerce.number().min(0).optional() })
    .parse(req.body);
  await Category.bulkWrite(
    budgets.filter((b) => mongoose.isValidObjectId(b.id)).map((b) => ({ updateOne: { filter: { _id: b.id, user: req.user._id }, update: { budget: b.budget } } })),
  );
  if (monthlyBudget !== undefined) {
    req.user.monthlyBudget = monthlyBudget;
    await req.user.save();
  }
  res.json({ ok: true, user: req.user });
}));

// Delete a category. Its expenses move to ?moveTo=<id>, or to "Other".
router.delete('/:id', asyncHandler(async (req, res) => {
  const category = await Category.findOne({ _id: req.params.id, user: req.user._id });
  if (!category) throw new HttpError(404, 'Category not found');

  const inUse = await Expense.countDocuments({ user: req.user._id, category: category._id });
  if (inUse) {
    let target = req.query.moveTo && (await Category.findOne({ _id: req.query.moveTo, user: req.user._id }));
    if (!target) {
      target = await Category.findOne({ user: req.user._id, name: 'Other', _id: { $ne: category._id } });
      if (!target) target = await Category.create({ user: req.user._id, name: 'Other', icon: '✨', color: '#64748b' });
    }
    if (target._id.equals(category._id)) throw new HttpError(400, 'Choose a different category to move expenses to');
    await Expense.updateMany({ user: req.user._id, category: category._id }, { category: target._id });
  }
  await category.deleteOne();
  res.json({ ok: true, moved: inUse });
}));

export default router;
