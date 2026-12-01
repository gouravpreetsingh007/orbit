import { Router } from 'express';
import { z } from 'zod';
import { Goal } from '../models/Goal.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import { dateField, optionalDate, round2 } from '../utils/schemas.js';

const router = Router();

const schema = z.object({
  name: z.string().trim().min(1, 'Name your goal').max(60),
  icon: z.string().trim().min(1).max(16).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  target: z.coerce.number().positive('Target must be more than 0').max(1e11),
  deadline: optionalDate,
  archived: z.boolean().optional(),
});
const contribSchema = z.object({
  amount: z.coerce.number().refine((n) => n !== 0, 'Enter an amount').refine((n) => Math.abs(n) <= 1e10),
  date: dateField.optional().default(() => new Date()),
  note: z.string().trim().max(200).optional().default(''),
});

/** Add pace info: how much per week/month is needed to hit the deadline. */
function decorate(goal) {
  const g = goal.toJSON();
  const left = Math.max(0, g.target - g.saved);
  g.pct = round2(Math.min(100, (g.saved / g.target) * 100));
  g.left = round2(left);
  if (g.deadline && left > 0) {
    const days = Math.max(1, Math.ceil((new Date(g.deadline) - new Date()) / 86400000));
    g.daysLeft = days;
    g.perWeek = round2(left / Math.max(1, days / 7));
    g.perMonth = round2(left / Math.max(1, days / 30.44));
  }
  const recent = g.contributions.filter((c) => new Date(c.date) > new Date(Date.now() - 90 * 86400000));
  const monthlyPace = recent.reduce((s, c) => s + c.amount, 0) / 3;
  if (left > 0 && monthlyPace > 0) g.eta = new Date(Date.now() + (left / monthlyPace) * 30.44 * 86400000);
  return g;
}

async function save(goal) {
  const wasAchieved = Boolean(goal.achievedAt);
  goal.achievedAt = goal.saved >= goal.target ? goal.achievedAt || new Date() : null;
  await goal.save();
  return { goal: decorate(goal), justAchieved: !wasAchieved && Boolean(goal.achievedAt) };
}

router.get('/', asyncHandler(async (req, res) => {
  const goals = await Goal.find({ user: req.user._id }).sort({ archived: 1, achievedAt: 1, createdAt: -1 });
  const items = goals.map(decorate);
  const live = items.filter((g) => !g.archived);
  res.json({ items, saved: round2(live.reduce((s, g) => s + g.saved, 0)), target: round2(live.reduce((s, g) => s + g.target, 0)) });
}));

router.post('/', asyncHandler(async (req, res) => {
  const data = schema.extend({ initial: z.coerce.number().min(0).optional() }).parse(req.body);
  const { initial, ...rest } = data;
  const goal = new Goal({ ...rest, user: req.user._id, contributions: initial ? [{ amount: initial, note: 'Starting amount' }] : [] });
  res.status(201).json(await save(goal));
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const goal = await Goal.findOne({ _id: req.params.id, user: req.user._id });
  if (!goal) throw new HttpError(404, 'Goal not found');
  Object.assign(goal, schema.partial().parse(req.body));
  res.json(await save(goal));
}));

router.post('/:id/contributions', asyncHandler(async (req, res) => {
  const goal = await Goal.findOne({ _id: req.params.id, user: req.user._id });
  if (!goal) throw new HttpError(404, 'Goal not found');
  const c = contribSchema.parse(req.body);
  if (c.amount < 0 && -c.amount > goal.saved) throw new HttpError(400, `You can take out at most ${goal.saved}`);
  goal.contributions.push(c);
  res.status(201).json(await save(goal));
}));

router.delete('/:id/contributions/:cid', asyncHandler(async (req, res) => {
  const goal = await Goal.findOne({ _id: req.params.id, user: req.user._id });
  if (!goal) throw new HttpError(404, 'Goal not found');
  goal.contributions.pull(req.params.cid);
  res.json(await save(goal));
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const r = await Goal.deleteOne({ _id: req.params.id, user: req.user._id });
  if (!r.deletedCount) throw new HttpError(404, 'Goal not found');
  res.json({ ok: true });
}));

export default router;
