import { Friendship } from '../models/Friendship.js';
import { Loan } from '../models/Loan.js';
import { Split } from '../models/Split.js';
import { escapeRegex, round2 } from '../utils/schemas.js';
import { splitEntries } from './people.js';

const exact = (name) => new RegExp(`^${escapeRegex(name.trim())}$`, 'i');
const flip = (d) => (d === 'lent' ? 'borrowed' : 'lent');

/** Both sides of a friendship, seen from `userId`. */
export function view(f, userId) {
  const mine = String(f.from?._id || f.from) === String(userId);
  const other = mine ? f.to : f.from;
  return {
    _id: f._id,
    status: f.status,
    outgoing: mine,
    friend: other && other.name ? { _id: other._id, name: other.name, email: other.email, avatarColor: other.avatarColor } : null,
    email: mine ? f.toEmail : other?.email,
    alias: mine ? f.fromAlias : f.toAlias, // what I call them in my records
    theirAlias: mine ? f.toAlias : f.fromAlias, // what they call me in theirs
    since: f.acceptedAt || f.createdAt,
    nudgedMeAt: mine ? f.toNudgedAt : f.fromNudgedAt,
    iNudgedAt: mine ? f.fromNudgedAt : f.toNudgedAt,
  };
}

/** Every friendship this user is part of, sent and received, with the other person filled in. */
export async function friendshipsOf(user) {
  const list = await Friendship.find({ $or: [{ from: user._id }, { to: user._id }, { toEmail: user.email, to: null }] })
    .populate('from', 'name email avatarColor').populate('to', 'name email avatarColor').sort({ updatedAt: -1 });
  return list;
}

/** Find a friendship the user belongs to. */
export async function findFriendship(user, id) {
  const f = await Friendship.findOne({ _id: id, $or: [{ from: user._id }, { to: user._id }] })
    .populate('from', 'name email avatarColor reminders').populate('to', 'name email avatarColor reminders');
  return f;
}

/** Map of lower-cased alias -> friend, for marking people as friends on the Lending page. */
export async function friendsByAlias(user) {
  const list = await Friendship.find({ status: 'accepted', $or: [{ from: user._id }, { to: user._id }] })
    .populate('from', 'name').populate('to', 'name').lean();
  const map = new Map();
  for (const f of list) {
    const v = view(f, user._id);
    if (v.alias && v.friend) map.set(v.alias.toLowerCase(), { friendshipId: String(f._id), name: v.friend.name });
  }
  return map;
}

/** One person's records (loans + split shares) about someone called `alias`. */
async function recordsAbout(userId, alias) {
  if (!alias) return [];
  const rx = exact(alias);
  const [loans, splits] = await Promise.all([
    Loan.find({ user: userId, person: rx }).sort({ date: -1 }),
    Split.find({ user: userId, $or: [{ paidBy: rx }, { 'shares.person': rx }] }).sort({ date: -1 }).lean(),
  ]);
  const fromLoans = loans.map((l) => ({
    _id: String(l._id), kind: 'loan', direction: l.direction, amount: l.amount, outstanding: l.outstanding, repaid: l.repaid,
    settled: l.outstanding <= 0, title: l.reason || '', date: l.date, dueDate: l.dueDate,
  }));
  const fromSplits = splitEntries(splits).filter((e) => rx.test(e.person))
    .map(({ person, split, share, paidBy, ...e }) => ({ ...e, _id: String(e._id) }));
  return [...fromLoans, ...fromSplits].sort((a, b) => new Date(b.date) - new Date(a.date));
}

const netOf = (items) => round2(items.reduce((s, e) => s + (e.direction === 'lent' ? e.outstanding : -e.outstanding), 0));

/**
 * What both friends have written down about each other, from the viewer's side:
 * "lent" always means the viewer is owed. Their records are flipped to match.
 */
export async function sharedLedger(user, f) {
  const v = view(f, user._id);
  const friendId = v.friend._id;
  const [mine, theirsRaw] = await Promise.all([recordsAbout(user._id, v.alias), recordsAbout(friendId, v.theirAlias)]);
  const theirs = theirsRaw.map((e) => ({ ...e, direction: flip(e.direction) }));
  const myNet = netOf(mine);
  const theirNet = netOf(theirs);
  return {
    friendship: v,
    mine, theirs,
    myNet, // > 0: by your records, they owe you
    theirNet, // > 0: by their records, they owe you
    agree: Math.abs(myNet - theirNet) < 0.01,
  };
}

/** A sensible default for what you call a new friend: an existing name in your records that matches theirs. */
export async function guessAlias(userId, friendName) {
  const first = friendName.trim().split(/\s+/)[0];
  for (const candidate of [friendName.trim(), first]) {
    const rx = exact(candidate);
    const hit = (await Loan.findOne({ user: userId, person: rx }).select('person').lean())?.person
      || (await Split.findOne({ user: userId, $or: [{ paidBy: rx }, { 'shares.person': rx }] }).lean());
    if (typeof hit === 'string') return hit;
    if (hit) return rx.test(hit.paidBy) ? hit.paidBy : hit.shares.find((s) => rx.test(s.person))?.person || candidate;
  }
  return friendName.trim().slice(0, 60);
}

/** When someone signs up, attach any friend requests that were sent to their email. */
export async function claimInvites(user) {
  await Friendship.updateMany({ toEmail: user.email, to: null }, { $set: { to: user._id } });
}

export const hasInvite = (email) => Friendship.exists({ toEmail: email.toLowerCase().trim() });

export const removeFriendshipsOf = (userId) => Friendship.deleteMany({ $or: [{ from: userId }, { to: userId }] });

