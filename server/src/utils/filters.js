import mongoose from 'mongoose';
import { PAYMENT_METHODS } from '../models/Expense.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const list = (v) => (Array.isArray(v) ? v : String(v || '').split(',')).map((s) => s.trim()).filter(Boolean);

/**
 * Turns query-string filters into a Mongo match for the signed-in user.
 * Supports: q, category (comma list), from, to, min, max, payment (comma list), hasInvoice, tag
 */
export function buildExpenseFilter(userId, query = {}) {
  const match = { user: new mongoose.Types.ObjectId(userId) };

  if (query.q) {
    const rx = new RegExp(escapeRegex(String(query.q).trim()), 'i');
    match.$or = [{ title: rx }, { merchant: rx }, { notes: rx }, { tags: rx }];
  }

  const cats = list(query.category).filter((id) => mongoose.isValidObjectId(id));
  if (cats.length) match.category = { $in: cats.map((id) => new mongoose.Types.ObjectId(id)) };

  const pay = list(query.payment).filter((p) => PAYMENT_METHODS.includes(p));
  if (pay.length) match.paymentMethod = { $in: pay };

  if (query.from || query.to) {
    match.date = {};
    const local = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? new Date(`${v}T00:00:00`) : new Date(v));
    if (query.from) match.date.$gte = local(query.from);
    if (query.to) {
      const to = local(query.to);
      // a bare YYYY-MM-DD "to" date is inclusive of the whole day
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(query.to))) to.setDate(to.getDate() + 1);
      match.date.$lt = to;
    }
  }

  if (query.min !== undefined && query.min !== '') match.amount = { ...match.amount, $gte: Number(query.min) };
  if (query.max !== undefined && query.max !== '') match.amount = { ...match.amount, $lte: Number(query.max) };

  if (query.hasInvoice === 'true') match['attachments.0'] = { $exists: true };
  if (query.hasInvoice === 'false') match['attachments.0'] = { $exists: false };

  const tags = list(query.tag).map((t) => t.toLowerCase());
  if (tags.length) match.tags = { $all: tags };

  return match;
}

const SORTS = {
  newest: { date: -1, createdAt: -1 },
  oldest: { date: 1, createdAt: 1 },
  highest: { amount: -1 },
  lowest: { amount: 1 },
  title: { title: 1 },
};
export const sortFor = (key) => SORTS[key] || SORTS.newest;
