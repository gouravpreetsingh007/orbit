import { Loan } from '../models/Loan.js';
import { User } from '../models/User.js';
import { Friendship } from '../models/Friendship.js';
import { config } from '../config.js';
import { peopleBalances } from './people.js';
import { sharedLedger, view } from './friends.js';
import { layout, mailEnabled, sendMail } from './mail.js';

const DAY = 24 * 60 * 60 * 1000;
const money = (n, cur) => new Intl.NumberFormat(cur === 'INR' || !cur ? 'en-IN' : 'en-US', { style: 'currency', currency: cur || 'INR', maximumFractionDigits: 0 }).format(n);
const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** Everything worth reminding this user about right now. Also used for the in-app reminders card. */
export async function remindersFor(user, now = new Date()) {
  const soon = new Date(now.getTime() + 3 * DAY);
  const [loans, balances, friendships] = await Promise.all([
    Loan.find({ user: user._id, closedAt: null, dueDate: { $ne: null, $lte: soon } }).sort({ dueDate: 1 }),
    peopleBalances(user._id),
    Friendship.find({ status: 'accepted', $or: [{ from: user._id }, { to: user._id }] }).populate('from', 'name email').populate('to', 'name email'),
  ]);
  const due = loans.filter((l) => l.outstanding > 0).map((l) => ({
    _id: l._id, person: l.person, direction: l.direction, outstanding: l.outstanding, dueDate: l.dueDate, reason: l.reason, overdue: l.dueDate < now,
  }));
  // What friends have written down that you owe them, so it's not only your own books talking.
  const friendsSay = [];
  const nudges = [];
  for (const f of friendships) {
    const v = view(f, user._id);
    if (!v.friend) continue;
    if (v.nudgedMeAt && now - v.nudgedMeAt < 7 * DAY) nudges.push({ friendshipId: f._id, name: v.friend.name, at: v.nudgedMeAt });
    const l = await sharedLedger(user, f);
    if (l.theirNet < 0) friendsSay.push({ friendshipId: f._id, name: v.friend.name, youOwe: -l.theirNet });
  }
  return {
    due,
    overdue: due.filter((d) => d.overdue).length,
    owedToYou: balances.people.filter((p) => p.net > 0).map((p) => ({ name: p.name, amount: p.net })),
    youOwe: balances.people.filter((p) => p.net < 0).map((p) => ({ name: p.name, amount: -p.net })),
    friendsSay, nudges,
    toReceive: balances.toReceive, toPay: balances.toPay,
  };
}

function digestEmail(user, r) {
  const cur = user.currency;
  const first = user.name.split(' ')[0];
  const parts = [];
  if (r.toPay > 0) parts.push(`you owe ${money(r.toPay, cur)}`);
  if (r.toReceive > 0) parts.push(`${money(r.toReceive, cur)} is owed to you`);
  return layout({
    title: r.overdue ? `${r.overdue} payment${r.overdue > 1 ? 's are' : ' is'} overdue` : 'Your money with friends',
    intro: `Hi ${first}, here's where things stand${parts.length ? `: ${parts.join(' and ')}` : ''}.`,
    sections: [
      { heading: 'Due soon', rows: r.due.map((d) => ({ label: d.direction === 'lent' ? `${d.person} pays you back` : `Pay ${d.person} back`, sub: `${d.overdue ? 'Overdue since' : 'Due'} ${day(d.dueDate)}${d.reason ? ` · ${d.reason}` : ''}`, value: money(d.outstanding, cur), tone: d.direction === 'lent' ? 'in' : 'out' })) },
      { heading: 'You owe', rows: r.youOwe.slice(0, 8).map((p) => ({ label: p.name, value: money(p.amount, cur), tone: 'out' })) },
      { heading: 'Owed to you', rows: r.owedToYou.slice(0, 8).map((p) => ({ label: p.name, value: money(p.amount, cur), tone: 'in' })) },
      { heading: "Friends' records", rows: r.friendsSay.map((p) => ({ label: `${p.name} says you owe them`, value: money(p.youOwe, cur), tone: 'out' })) },
    ],
    cta: { label: 'Open Orbit', href: `${config.appUrl}/lending` },
  });
}

/** Is this user's reminder email due now? Weekly users still hear about loans due within a day. */
function isDue(user, r, now) {
  const prefs = user.reminders || {};
  if (prefs.email === false || prefs.frequency === 'off') return false;
  const last = prefs.lastSentAt ? new Date(prefs.lastSentAt).getTime() : 0;
  const since = now - last;
  if (since < 20 * 60 * 60 * 1000) return false; // never more than once a day
  const urgent = r.due.some((d) => Math.abs(new Date(d.dueDate) - now) < DAY);
  const anything = r.due.length || r.youOwe.length || r.owedToYou.length || r.friendsSay.length;
  if (!anything) return false;
  if (urgent) return true;
  return prefs.frequency === 'daily' ? true : since > 6.5 * DAY;
}

/** Send one user's digest now (used by the scheduled run and by "Send me a test"). */
export async function sendDigest(user, r) {
  const reminders = r || (await remindersFor(user));
  const { html, text } = digestEmail(user, reminders);
  const res = await sendMail({ to: user.email, toName: user.name, subject: reminders.overdue ? 'Orbit: payment overdue' : 'Orbit: your payment reminders', html, text });
  if (res.sent) await User.updateOne({ _id: user._id }, { $set: { 'reminders.lastSentAt': new Date() } });
  return res;
}

let running = false;
/** Check every account and email the ones that are due. Safe to call often: each user gets at most one a day. */
export async function runReminders(now = new Date()) {
  if (!mailEnabled() || running) return { sent: 0, checked: 0, skipped: !mailEnabled() ? 'email not set up' : 'already running' };
  running = true;
  let sent = 0; let checked = 0; const errors = [];
  try {
    const users = await User.find({ 'reminders.email': { $ne: false }, 'reminders.frequency': { $ne: 'off' } });
    for (const user of users) {
      checked += 1;
      try {
        const r = await remindersFor(user, now);
        if (!isDue(user, r, now)) continue;
        if ((await sendDigest(user, r)).sent) sent += 1;
      } catch (e) { errors.push(e.message); }
    }
  } finally { running = false; }
  return { sent, checked, errors: errors.slice(0, 5) };
}

/** Email a friend a friendly nudge about what they owe you, by your records. */
export async function nudgeFriend(user, f) {
  const l = await sharedLedger(user, f);
  const v = l.friendship;
  if (l.myNet <= 0) return { ok: false, reason: `By your records, ${v.friend.name} doesn't owe you anything right now.` };
  const last = v.iNudgedAt ? Date.now() - new Date(v.iNudgedAt).getTime() : Infinity;
  if (last < 20 * 60 * 60 * 1000) return { ok: false, reason: `You already nudged ${v.friend.name} today.` };
  const mineField = v.outgoing ? 'fromNudgedAt' : 'toNudgedAt';
  f[mineField] = new Date();
  await f.save();
  const friend = v.outgoing ? f.to : f.from;
  const wantsEmail = friend.reminders?.fromFriends !== false;
  let email = { sent: false };
  if (wantsEmail) {
    const cur = user.currency;
    const { html, text } = layout({
      title: `${user.name} sent you a reminder`,
      intro: `A friendly nudge from ${user.name}: by their records you owe them ${money(l.myNet, cur)}.`,
      sections: [{ heading: 'Open items', rows: l.mine.filter((e) => e.outstanding > 0 && e.direction === 'lent').slice(0, 8).map((e) => ({ label: e.title || (e.kind === 'split' ? 'Split bill' : 'Loan'), sub: day(e.date), value: money(e.outstanding, cur), tone: 'out' })) }],
      cta: { label: 'See it in Orbit', href: `${config.appUrl}/friends` },
    });
    try { email = await sendMail({ to: friend.email, toName: friend.name, subject: `${user.name.split(' ')[0]} reminded you about ${money(l.myNet, cur)}`, html, text }); } catch (e) { email = { sent: false, reason: e.message }; }
  }
  return { ok: true, amount: l.myNet, emailed: email.sent };
}
