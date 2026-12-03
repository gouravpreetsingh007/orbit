import { Router } from 'express';
import { z } from 'zod';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import { remindersFor, sendDigest } from '../services/reminders.js';
import { mailEnabled } from '../services/mail.js';

const router = Router();

router.get('/', asyncHandler(async (req, res) => {
  res.json({ ...(await remindersFor(req.user)), settings: req.user.reminders, email: mailEnabled() });
}));

router.patch('/settings', asyncHandler(async (req, res) => {
  const data = z.object({ email: z.boolean().optional(), frequency: z.enum(['daily', 'weekly', 'off']).optional(), fromFriends: z.boolean().optional() }).parse(req.body);
  for (const [k, v] of Object.entries(data)) req.user.set(`reminders.${k}`, v);
  await req.user.save();
  res.json({ settings: req.user.reminders });
}));

// Send yourself the reminder email now, to check it arrives.
router.post('/test', asyncHandler(async (req, res) => {
  if (!mailEnabled()) throw new HttpError(400, 'Email is not set up yet. Add BREVO_API_KEY and MAIL_FROM (or SMTP_USER and SMTP_PASS) on the server.');
  try { await sendDigest(req.user); } catch (e) { throw new HttpError(502, e.message); }
  res.json({ ok: true, to: req.user.email });
}));

export default router;
