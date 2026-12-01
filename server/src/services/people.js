import { Loan } from '../models/Loan.js';
import { Split } from '../models/Split.js';
import { round2 } from '../utils/schemas.js';

const key = (name) => name.trim().toLowerCase();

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
  for (const s of splits) {
    for (const sh of s.shares) {
      if (sh.settled) continue;
      if (s.paidBy === 'me' && key(sh.person) !== 'me') { const p = get(sh.person); p.owesYou += sh.amount; p.openSplits += 1; touch(p, s.date); }
      if (s.paidBy !== 'me' && key(sh.person) === 'me') { const p = get(s.paidBy); p.youOwe += sh.amount; p.openSplits += 1; touch(p, s.date); }
    }
  }
  const list = [...people.values()].map((p) => ({ ...p, owesYou: round2(p.owesYou), youOwe: round2(p.youOwe), net: round2(p.owesYou - p.youOwe) }))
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
