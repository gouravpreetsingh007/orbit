import { Router } from 'express';
import { z } from 'zod';
import { Expense, PAYMENT_METHODS } from '../models/Expense.js';
import { Category } from '../models/Category.js';
import { upload, removeFile } from '../middleware/upload.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import { buildExpenseFilter, sortFor } from '../utils/filters.js';
import { openFile } from '../services/storage.js';

const router = Router();

const tagsField = z
  .union([z.array(z.string()), z.string()])
  .transform((v) => {
    if (Array.isArray(v)) return v;
    try { const parsed = JSON.parse(v); if (Array.isArray(parsed)) return parsed.map(String); } catch { /* comma list */ }
    return v.split(',');
  })
  .transform((arr) => [...new Set(arr.map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 10));

const expenseSchema = z.object({
  title: z.string().trim().min(1, 'Give the expense a title').max(120),
  amount: z.coerce.number({ invalid_type_error: 'Amount must be a number' }).positive('Amount must be more than 0').max(1e10),
  // A bare "YYYY-MM-DD" means that calendar day in local time (stored at noon so it never slips a day).
  date: z.preprocess((v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T12:00:00` : v), z.coerce.date({ invalid_type_error: 'Pick a valid date' })),
  category: z.string().min(1, 'Pick a category'),
  merchant: z.string().trim().max(80).optional().default(''),
  paymentMethod: z.enum(PAYMENT_METHODS).optional().default('card'),
  notes: z.string().trim().max(1000).optional().default(''),
  tags: tagsField.optional().default([]),
});

const toAttachment = (f) => ({ filename: f.filename, originalName: f.originalname, mimeType: f.mimetype, size: f.size });

async function assertCategory(userId, categoryId) {
  const cat = await Category.findOne({ _id: categoryId, user: userId });
  if (!cat) throw new HttpError(400, 'That category does not exist');
  return cat;
}

/** Clean up uploaded files if the request fails after multer saved them. */
const withUploadCleanup = (fn) => asyncHandler(async (req, res, next) => {
  try {
    await fn(req, res, next);
  } catch (err) {
    await Promise.all((req.files || []).map((f) => removeFile(f.filename)));
    throw err;
  }
});

router.get('/', asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 25));
  const filter = buildExpenseFilter(req.user._id, req.query);

  const [items, totals] = await Promise.all([
    Expense.find(filter).sort(sortFor(req.query.sort)).skip((page - 1) * limit).limit(limit).populate('category', 'name icon color').lean(),
    Expense.aggregate([{ $match: filter }, { $group: { _id: null, count: { $sum: 1 }, sum: { $sum: '$amount' } } }]),
  ]);
  const { count = 0, sum = 0 } = totals[0] || {};
  res.json({ items, page, limit, total: count, sum, pages: Math.max(1, Math.ceil(count / limit)) });
}));

// CSV export of whatever the current filters match.
router.get('/export.csv', asyncHandler(async (req, res) => {
  const items = await Expense.find(buildExpenseFilter(req.user._id, req.query)).sort(sortFor(req.query.sort)).populate('category', 'name').lean();
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [
    ['Date', 'Title', 'Category', 'Merchant', 'Amount', 'Currency', 'Payment method', 'Tags', 'Notes', 'Invoices'],
    ...items.map((e) => [
      new Date(e.date).toISOString().slice(0, 10), e.title, e.category?.name, e.merchant, e.amount.toFixed(2), req.user.currency,
      e.paymentMethod, (e.tags || []).join(' '), e.notes, e.attachments?.length || 0,
    ]),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="orbit-expenses-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n'));
}));

router.get('/tags', asyncHandler(async (req, res) => {
  const tags = await Expense.aggregate([
    { $match: { user: req.user._id } }, { $unwind: '$tags' }, { $group: { _id: '$tags', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 50 },
  ]);
  res.json({ tags: tags.map((t) => ({ tag: t._id, count: t.count })) });
}));

// Every invoice the user has uploaded, newest first (for the gallery).
router.get('/invoices/all', asyncHandler(async (req, res) => {
  const items = await Expense.find({ user: req.user._id, 'attachments.0': { $exists: true } })
    .sort({ date: -1 }).populate('category', 'name icon color').lean();
  const invoices = items.flatMap((e) => e.attachments.map((a) => ({
    ...a, expense: { _id: e._id, title: e.title, amount: e.amount, date: e.date, merchant: e.merchant, category: e.category },
  })));
  res.json({ invoices });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const expense = await Expense.findOne({ _id: req.params.id, user: req.user._id }).populate('category', 'name icon color');
  if (!expense) throw new HttpError(404, 'Expense not found');
  res.json({ expense });
}));

router.post('/', upload.array('invoices', 5), withUploadCleanup(async (req, res) => {
  const data = expenseSchema.parse(req.body);
  await assertCategory(req.user._id, data.category);
  const expense = await Expense.create({ ...data, user: req.user._id, attachments: (req.files || []).map(toAttachment) });
  await expense.populate('category', 'name icon color');
  res.status(201).json({ expense });
}));

router.patch('/:id', upload.array('invoices', 5), withUploadCleanup(async (req, res) => {
  const expense = await Expense.findOne({ _id: req.params.id, user: req.user._id });
  if (!expense) throw new HttpError(404, 'Expense not found');
  const data = expenseSchema.partial().parse(req.body);
  if (data.category) await assertCategory(req.user._id, data.category);

  // removeAttachments: JSON array or comma list of attachment ids
  let remove = req.body.removeAttachments || [];
  if (typeof remove === 'string') { try { remove = JSON.parse(remove); } catch { remove = remove.split(','); } }
  const removed = expense.attachments.filter((a) => remove.includes(a._id.toString()));
  expense.attachments = expense.attachments.filter((a) => !remove.includes(a._id.toString()));

  Object.assign(expense, data);
  expense.attachments.push(...(req.files || []).map(toAttachment));
  if (expense.attachments.length > 10) throw new HttpError(400, 'An expense can have at most 10 invoices');
  await expense.save();
  await Promise.all(removed.map((a) => removeFile(a.filename)));
  await expense.populate('category', 'name icon color');
  res.json({ expense });
}));

router.post('/bulk-delete', asyncHandler(async (req, res) => {
  const { ids } = z.object({ ids: z.array(z.string()).min(1) }).parse(req.body);
  const items = await Expense.find({ _id: { $in: ids }, user: req.user._id });
  await Expense.deleteMany({ _id: { $in: items.map((i) => i._id) } });
  await Promise.all(items.flatMap((i) => i.attachments.map((a) => removeFile(a.filename))));
  res.json({ deleted: items.length });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const expense = await Expense.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!expense) throw new HttpError(404, 'Expense not found');
  await Promise.all(expense.attachments.map((a) => removeFile(a.filename)));
  res.json({ ok: true });
}));

// Stream an invoice file. Accepts ?token= so it works in <img>/<iframe>; ?download=1 forces download.
router.get('/:id/attachments/:attId', asyncHandler(async (req, res) => {
  const expense = await Expense.findOne({ _id: req.params.id, user: req.user._id }).lean();
  const att = expense?.attachments.find((a) => a._id.toString() === req.params.attId);
  if (!att) throw new HttpError(404, 'Invoice not found');
  const stream = await openFile(att.filename);
  if (!stream) throw new HttpError(404, 'Invoice file is missing');
  res.setHeader('Content-Type', att.mimeType);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  const disposition = req.query.download ? 'attachment' : 'inline';
  res.setHeader('Content-Disposition', `${disposition}; filename="${encodeURIComponent(att.originalName)}"`);
  stream.on('error', () => res.destroy()).pipe(res);
}));

export default router;
