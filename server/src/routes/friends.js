import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { Friendship } from '../models/Friendship.js';
import { User } from '../models/User.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import { personField } from '../utils/schemas.js';
import { canonicalPerson } from '../services/people.js';
import { findFriendship, friendshipsOf, guessAlias, sharedLedger, view } from '../services/friends.js';
import { nudgeFriend } from '../services/reminders.js';
import { mailEnabled } from '../services/mail.js';

const router = Router();
const requestLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

const isMe = (n) => n.trim().toLowerCase() === 'me';
const cleanAlias = async (userId, alias) => {
  if (isMe(alias)) throw new HttpError(400, '"me" is reserved for you. Pick their name.');
  return canonicalPerson(userId, alias);
};

router.get('/', asyncHandler(async (req, res) => {
  const list = (await friendshipsOf(req.user)).map((f) => view(f, req.user._id));
  res.json({
    friends: list.filter((f) => f.status === 'accepted'),
    incoming: list.filter((f) => f.status === 'pending' && !f.outgoing),
    outgoing: list.filter((f) => f.status === 'pending' && f.outgoing),
    email: mailEnabled(),
  });
}));

// Send a friend request by email. If they have no account yet, it waits for them to sign up with that email.
router.post('/', requestLimit, asyncHandler(async (req, res) => {
  const { email, alias } = z.object({ email: z.string().trim().toLowerCase().email('Enter their email'), alias: personField.optional() }).parse(req.body);
  if (email === req.user.email) throw new HttpError(400, "That's your own email");
  const other = await User.findOne({ email });
  // They already asked you: accept instead of creating a second request.
  if (other) {
    const reverse = await Friendship.findOne({ from: other._id, toEmail: req.user.email });
    if (reverse) {
      if (reverse.status === 'pending') {
        reverse.status = 'accepted'; reverse.acceptedAt = new Date(); reverse.to = req.user._id;
        reverse.toAlias = await cleanAlias(req.user._id, alias || await guessAlias(req.user._id, other.name));
        await reverse.save();
      }
      return res.status(200).json({ friendship: view(await findFriendship(req.user, reverse._id), req.user._id), accepted: true });
    }
  }
  if (await Friendship.exists({ from: req.user._id, toEmail: email })) throw new HttpError(409, 'You already sent them a request');
  const fromAlias = await cleanAlias(req.user._id, alias || (other ? await guessAlias(req.user._id, other.name) : email.split('@')[0]));
  const f = await Friendship.create({ from: req.user._id, to: other?._id || null, toEmail: email, fromAlias });
  res.status(201).json({ friendship: view(await findFriendship(req.user, f._id) || f, req.user._id), registered: Boolean(other) });
}));

router.post('/:id/accept', asyncHandler(async (req, res) => {
  const { alias } = z.object({ alias: personField.optional() }).parse(req.body || {});
  const f = await Friendship.findOne({ _id: req.params.id, $or: [{ to: req.user._id }, { toEmail: req.user.email }], status: 'pending' }).populate('from', 'name');
  if (!f) throw new HttpError(404, 'Request not found');
  f.to = req.user._id; f.status = 'accepted'; f.acceptedAt = new Date();
  f.toAlias = await cleanAlias(req.user._id, alias || await guessAlias(req.user._id, f.from.name));
  await f.save();
  res.json({ friendship: view(await findFriendship(req.user, f._id), req.user._id) });
}));

// Change which name in your records means this friend.
router.patch('/:id', asyncHandler(async (req, res) => {
  const { alias } = z.object({ alias: personField }).parse(req.body);
  const f = await findFriendship(req.user, req.params.id);
  if (!f) throw new HttpError(404, 'Friend not found');
  const mine = String(f.from._id) === String(req.user._id);
  f[mine ? 'fromAlias' : 'toAlias'] = await cleanAlias(req.user._id, alias);
  await f.save();
  res.json({ friendship: view(f, req.user._id) });
}));

// The records both of you keep about each other.
router.get('/:id/ledger', asyncHandler(async (req, res) => {
  const f = await findFriendship(req.user, req.params.id);
  if (!f || f.status !== 'accepted') throw new HttpError(404, 'Friend not found');
  res.json(await sharedLedger(req.user, f));
}));

router.post('/:id/nudge', asyncHandler(async (req, res) => {
  const f = await findFriendship(req.user, req.params.id);
  if (!f || f.status !== 'accepted') throw new HttpError(404, 'Friend not found');
  const r = await nudgeFriend(req.user, f);
  if (!r.ok) throw new HttpError(400, r.reason);
  res.json(r);
}));

// Decline, cancel or unfriend. Nobody's records are touched.
router.delete('/:id', asyncHandler(async (req, res) => {
  const r = await Friendship.deleteOne({ _id: req.params.id, $or: [{ from: req.user._id }, { to: req.user._id }, { toEmail: req.user.email }] });
  if (!r.deletedCount) throw new HttpError(404, 'Friend not found');
  res.json({ ok: true });
}));

export default router;
