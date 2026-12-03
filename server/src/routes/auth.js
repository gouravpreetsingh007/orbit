import { Income } from '../models/Income.js';
import { Recurring } from '../models/Recurring.js';
import { Loan } from '../models/Loan.js';
import { Goal } from '../models/Goal.js';
import { Split } from '../models/Split.js';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { z } from 'zod';
import { User } from '../models/User.js';
import { Category, seedDefaultCategories } from '../models/Category.js';
import { Expense } from '../models/Expense.js';
import { removeFile } from '../middleware/upload.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import { claimInvites, hasInvite, removeFriendshipsOf } from '../services/friends.js';

const router = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false });

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  currency: z.string().length(3).optional(),
});

router.post('/register', limiter, asyncHandler(async (req, res) => {
  const data = registerSchema.parse(req.body);
  // With sign-ups off, people a friend invited by email can still join.
  if (!config.allowSignups && !(await hasInvite(data.email))) throw new HttpError(403, 'New sign-ups are turned off on this Orbit. Ask a friend who uses it to add your email, or log in.');
  if (await User.exists({ email: data.email.toLowerCase() })) throw new HttpError(409, 'An account with this email already exists');
  const user = await User.create(data);
  await seedDefaultCategories(user._id);
  await claimInvites(user);
  res.status(201).json({ token: signToken(user), user });
}));

const loginSchema = z.object({ email: z.string().trim().email('Enter a valid email'), password: z.string().min(1, 'Password is required') });

router.post('/login', limiter, asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) throw new HttpError(401, 'Wrong email or password');
  res.json({ token: signToken(user), user });
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  await claimInvites(req.user);
  res.json({ user: req.user });
}));

const updateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  currency: z.string().length(3).toUpperCase().optional(),
  monthlyBudget: z.coerce.number().min(0).optional(),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

router.patch('/me', requireAuth, asyncHandler(async (req, res) => {
  Object.assign(req.user, updateSchema.parse(req.body));
  await req.user.save();
  res.json({ user: req.user });
}));

router.post('/password', requireAuth, asyncHandler(async (req, res) => {
  const { current, next } = z.object({ current: z.string(), next: z.string().min(6, 'New password must be at least 6 characters') }).parse(req.body);
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(current))) throw new HttpError(400, 'Current password is incorrect');
  user.password = next;
  await user.save();
  res.json({ ok: true });
}));

// Permanently delete the account and everything in it, including invoice files.
router.delete('/me', requireAuth, asyncHandler(async (req, res) => {
  const { password } = z.object({ password: z.string().min(1, 'Enter your password to confirm') }).parse(req.body || {});
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(password))) throw new HttpError(400, 'Password is incorrect');
  const expenses = await Expense.find({ user: user._id }, 'attachments').lean();
  await Promise.all(expenses.flatMap((e) => e.attachments.map((a) => removeFile(a.filename))));
  await Promise.all([Expense, Category, Income, Recurring, Loan, Goal, Split].map((M) => M.deleteMany({ user: user._id })));
  await removeFriendshipsOf(user._id);
  await user.deleteOne();
  res.json({ ok: true });
}));

export default router;
