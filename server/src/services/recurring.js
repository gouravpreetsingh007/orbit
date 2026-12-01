import { Recurring } from '../models/Recurring.js';
import { Expense } from '../models/Expense.js';
import { Income } from '../models/Income.js';
import { Category } from '../models/Category.js';
import { startOfDay, addDays } from '../utils/dates.js';

/** Next occurrence after `date` for a schedule. Month ends are clamped (31 Jan -> 28/29 Feb), anchored to the start day. */
export function advance(date, frequency, interval = 1, anchorDay = null) {
  const d = new Date(date);
  if (frequency === 'daily') return addDays(d, interval);
  if (frequency === 'weekly') return addDays(d, 7 * interval);
  const day = anchorDay || d.getDate();
  const months = frequency === 'yearly' ? 12 * interval : interval;
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1, 12);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, last));
  return target;
}

/** Upcoming occurrences between now and `until` for a list of schedules. */
export function occurrences(rules, until) {
  const out = [];
  for (const r of rules) {
    if (!r.active) continue;
    let d = new Date(r.nextDate);
    const anchor = new Date(r.startDate).getDate();
    for (let i = 0; i < 60 && d <= until; i += 1) {
      if (r.endDate && d > r.endDate) break;
      out.push({ rule: r, date: d });
      d = advance(d, r.frequency, r.interval, anchor);
    }
  }
  return out.sort((a, b) => a.date - b.date);
}

async function logOne(rule, date, fallbackCategory) {
  const base = { user: rule.user, title: rule.title, amount: rule.amount, date, notes: rule.notes, recurring: rule._id };
  if (rule.kind === 'income') return Income.create({ ...base, source: rule.source });
  return Expense.create({
    ...base,
    category: rule.category || fallbackCategory,
    merchant: rule.merchant,
    paymentMethod: rule.paymentMethod,
    tags: ['recurring'],
  });
}

/**
 * Log every due occurrence of auto-logging schedules (for one user, or everyone).
 * Safe to call often: each occurrence moves nextDate forward before the next one is written.
 */
export async function runDue(userId = null) {
  const endOfToday = addDays(startOfDay(new Date()), 1);
  const filter = { active: true, autoLog: true, nextDate: { $lt: endOfToday } };
  if (userId) filter.user = userId;
  const rules = await Recurring.find(filter);
  let logged = 0;
  for (const rule of rules) {
    const anchor = new Date(rule.startDate).getDate();
    let fallback = null;
    if (rule.kind === 'expense' && !rule.category) {
      fallback = (await Category.findOne({ user: rule.user, name: 'Other' }))?._id || (await Category.findOne({ user: rule.user }))?._id;
    }
    for (let i = 0; i < 36 && rule.nextDate < endOfToday; i += 1) {
      if (rule.endDate && rule.nextDate > rule.endDate) { rule.active = false; break; }
      const when = rule.nextDate;
      // Claim the occurrence first so two overlapping runs can't log it twice.
      const next = advance(when, rule.frequency, rule.interval, anchor);
      const claimed = await Recurring.updateOne({ _id: rule._id, nextDate: when }, { nextDate: next });
      if (!claimed.modifiedCount) break;
      rule.nextDate = next;
      await logOne(rule, when, fallback);
      rule.lastLoggedAt = new Date();
      rule.timesLogged += 1;
      logged += 1;
    }
    if (rule.endDate && rule.nextDate > rule.endDate) rule.active = false;
    await Recurring.updateOne({ _id: rule._id }, { lastLoggedAt: rule.lastLoggedAt, timesLogged: rule.timesLogged, active: rule.active });
  }
  return logged;
}

/** Log one occurrence right now ("pay now"), and move the schedule on. */
export async function logNow(rule) {
  const anchor = new Date(rule.startDate).getDate();
  let fallback = null;
  if (rule.kind === 'expense' && !rule.category) fallback = (await Category.findOne({ user: rule.user, name: 'Other' }))?._id;
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const doc = await logOne(rule, today, fallback);
  rule.nextDate = advance(rule.nextDate, rule.frequency, rule.interval, anchor);
  rule.lastLoggedAt = new Date();
  rule.timesLogged += 1;
  if (rule.endDate && rule.nextDate > rule.endDate) rule.active = false;
  await rule.save();
  return doc;
}

/** Rough monthly equivalent of a schedule's amount. */
export const monthlyEquivalent = (r) => {
  const per = { daily: 30.44, weekly: 4.345, monthly: 1, yearly: 1 / 12 }[r.frequency] || 1;
  return (r.amount * per) / (r.interval || 1);
};
