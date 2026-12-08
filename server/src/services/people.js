import { Loan } from '../models/Loan.js';
import { Split } from '../models/Split.js';
import { round2 } from '../utils/schemas.js';

const key = (name) => name.trim().toLowerCase();
const isMe = (name) => key(name) === 'me';

/**
 * Turn split bills into one entry per person-to-person debt that involves you:
 * a friend's share of a bill you paid ("lent"), or your share of a bill they paid ("borrowed").
 * Shares between two other people are not your money and are left out.
 */
export function splitEntries(splits) {
  const out = [];
  for (const s of splits) {
    for (const sh of s.shares) {
      let person; let direction;
      if (isMe(s.paidBy) && !isMe(sh.person)) { person = sh.person; direction = 'lent'; }
      else if (!isMe(s.paidBy) && isMe(sh.person)) { person = s.paidBy; direction = 'borrowed'; }
      else continue;
      out.push({
        _id: `${s._id}:${sh._id}`, kind: 'split', split: s._id, share: sh._id,
        person, direction, amount: sh.amount, outstanding: sh.settled ? 0 : sh.amount,
        settled: Boolean(sh.settled), settledAt: sh.settledAt || null,
        title: s.title, total: s.total, date: s.date, paidBy: s.paidBy,
      });
    }
  }
  return out;
}

/**
 * Net balance with each person across loans and split bills.
 * Positive `net` = they owe you; negative = you owe them.
 */
export async function peopleBalances(userId) {
  const [loans, splits] = await Promise.all([Loan.find({ user: userId }), Split.find({ user: userId }).lean()]);
  const people = new Map();
  const get = (name) => {
    const k = key(name);
    if (!people.has(k)) people.set(k, { name: name.trim(), owesYou: 0, youOwe: 0, lentTotal: 0, borrowedTotal: 0, openLoans: 0, openSplits: 0, lastActivity: null });
    return people.get(k);
  };
  const touch = (p, d) => { if (!p.lastActivity || d > p.lastActivity) p.lastActivity = d; };

  for (const l of loans) {
    const p = get(l.person);
    touch(p, l.payments.at(-1)?.date || l.date);
    if (l.direction === 'lent') { p.lentTotal += l.amount; p.owesYou += l.outstanding; } else { p.borrowedTotal += l.amount; p.youOwe += l.outstanding; }
    if (l.outstanding > 0) p.openLoans += 1;
  }
  for (const e of splitEntries(splits)) {
    const p = get(e.person);
    touch(p, e.settledAt || e.date);
    if (e.direction === 'lent') { p.lentTotal += e.amount; p.owesYou += e.outstanding; } else { p.borrowedTotal += e.amount; p.youOwe += e.outstanding; }
    if (e.outstanding > 0) p.openSplits += 1;
  }
  const list = [...people.values()].map((p) => ({ ...p, lentTotal: round2(p.lentTotal), borrowedTotal: round2(p.borrowedTotal), owesYou: round2(p.owesYou), youOwe: round2(p.youOwe), net: round2(p.owesYou - p.youOwe) }))
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net) || (b.lastActivity || 0) - (a.lastActivity || 0));
  return {
    people: list,
    toReceive: round2(list.reduce((s, p) => s + Math.max(0, p.net), 0)),
    toPay: round2(list.reduce((s, p) => s + Math.max(0, -p.net), 0)),
  };
}

/** Find an existing spelling of a person's name so "rahul" and "Rahul" stay one person. */
export async function canonicalPerson(userId, name) {
  const rx = new RegExp(`^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  const hit = (await Loan.findOne({ user: userId, person: rx }).select('person').lean())
    || (await Split.findOne({ user: userId, $or: [{ paidBy: rx }, { 'shares.person': rx }] }).lean());
  if (hit?.person) return hit.person;
  if (hit) return rx.test(hit.paidBy) ? hit.paidBy : hit.shares.find((s) => rx.test(s.person))?.person || name.trim();
  return name.trim().replace(/\b\p{Ll}/gu, (c) => c.toUpperCase());
}
