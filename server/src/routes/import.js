import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { Expense, PAYMENT_METHODS } from '../models/Expense.js';
import { Income, INCOME_SOURCES } from '../models/Income.js';
import { Category } from '../models/Category.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import { readCsvStatement, cleanDescription, importKey } from '../services/statement.js';
import { guessCategory, guessPayment } from '../services/nlp.js';
import { aiEnabled, readStatement, scanReceipt } from '../services/ai.js';
import { readPdfStatement, pdfText } from '../services/pdfStatement.js';
import { parseReceiptText } from '../services/receipt.js';
import { config } from '../config.js';
import { addDays } from '../utils/dates.js';

const router = Router();

const memory = (allowed, message) => multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: 1 },
  fileFilter: (_req, file, cb) => (allowed(file) ? cb(null, true) : cb(new HttpError(415, message))),
}).single('file');

const isCsv = (f) => /\.(csv|txt)$/i.test(f.originalname) || /csv|text\/plain|excel/.test(f.mimetype);
const isPdf = (f) => f.mimetype === 'application/pdf' || /\.pdf$/i.test(f.originalname);
const isImage = (f) => /^image\/(jpeg|png|webp|gif)$/.test(f.mimetype);

const incomeSource = (text) => {
  const t = text.toLowerCase();
  if (/salary|sal\b|payroll|stipend/.test(t)) return 'salary';
  if (/refund|reversal|cashback|reimb/.test(t)) return 'refund';
  if (/interest|int\.pd|dividend|div\b|mutual|redemption/.test(t)) return 'investment';
  if (/rent/.test(t)) return 'rental';
  return 'other';
};

// Step 1: read the file and return a preview the user can review.
router.post('/preview', memory((f) => isCsv(f) || isPdf(f), 'Upload a CSV or PDF statement'), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose a statement file');
  let txns;
  let engine = 'csv';
  if (isPdf(req.file)) {
    engine = 'pdf';
    try {
      txns = await readPdfStatement(req.file.buffer);
    } catch (err) {
      // Only if the user has opted in to Claude: let it try PDFs the local reader can't handle.
      if (!aiEnabled()) throw err;
      const r = await readStatement(req.file.buffer, { currency: req.user.currency });
      engine = 'ai';
      txns = r.transactions
        .map((t) => ({ date: /^\d{4}-\d{2}-\d{2}$/.test(t.date) ? new Date(`${t.date}T12:00:00`) : null, raw: t.description, description: cleanDescription(t.description), amount: Math.abs(t.amount), type: t.type }))
        .filter((t) => t.date && t.amount > 0);
    }
  } else {
    txns = readCsvStatement(req.file.buffer.toString('utf8'));
  }
  if (txns.length > 2000) throw new HttpError(400, 'That statement has more than 2000 rows. Split it into smaller periods.');

  const categories = await Category.find({ user: req.user._id }).lean();
  const keys = txns.map(importKey);
  const minDate = new Date(Math.min(...txns.map((t) => t.date))); const maxDate = addDays(new Date(Math.max(...txns.map((t) => t.date))), 1);
  const [doneE, doneI, existing] = await Promise.all([
    Expense.find({ user: req.user._id, importKey: { $in: keys } }).select('importKey').lean(),
    Income.find({ user: req.user._id, importKey: { $in: keys } }).select('importKey').lean(),
    Expense.find({ user: req.user._id, date: { $gte: addDays(minDate, -1), $lt: addDays(maxDate, 1) } }).select('date amount title').lean(),
  ]);
  const imported = new Set([...doneE, ...doneI].map((d) => d.importKey));
  // Something with the same amount within a day of it is probably the same transaction logged by hand.
  const looksLogged = (t) => existing.find((e) => Math.abs(e.amount - t.amount) < 0.01 && Math.abs(new Date(e.date) - t.date) <= 36 * 3600 * 1000);

  const rows = txns.map((t, i) => {
    const key = keys[i];
    const dup = imported.has(key) ? 'imported' : t.type === 'debit' && looksLogged(t) ? 'similar' : null;
    const cat = guessCategory(`${t.description} ${t.raw}`, categories);
    return {
      id: i, key, date: t.date, raw: t.raw, title: t.description, amount: t.amount, type: t.type,
      kind: dup ? 'skip' : t.type === 'debit' ? 'expense' : 'income',
      category: cat?._id, source: incomeSource(`${t.description} ${t.raw}`),
      paymentMethod: guessPayment(t.raw) || (/upi/i.test(t.raw) ? 'upi' : /pos|card/i.test(t.raw) ? 'card' : /atm|cash/i.test(t.raw) ? 'cash' : 'bank'),
      duplicate: dup, similarTo: dup === 'similar' ? looksLogged(t)?.title : undefined,
    };
  });
  res.json({
    rows,
    summary: {
      count: rows.length,
      debits: rows.filter((r) => r.type === 'debit').reduce((s, r) => s + r.amount, 0),
      credits: rows.filter((r) => r.type === 'credit').reduce((s, r) => s + r.amount, 0),
      duplicates: rows.filter((r) => r.duplicate).length,
      from: minDate, to: addDays(maxDate, -1),
    },
    engine,
  });
}));

const commitSchema = z.object({
  rows: z.array(z.object({
    kind: z.enum(['expense', 'income']),
    key: z.string().max(40),
    date: z.coerce.date(),
    title: z.string().trim().min(1).max(120),
    amount: z.coerce.number().positive().max(1e10),
    category: z.string().optional().nullable(),
    source: z.enum(INCOME_SOURCES).optional(),
    paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  })).min(1, 'Pick at least one transaction').max(2000),
});

// Step 2: save the rows the user kept.
router.post('/commit', asyncHandler(async (req, res) => {
  const { rows } = commitSchema.parse(req.body);
  const categories = await Category.find({ user: req.user._id }).lean();
  const valid = new Set(categories.map((c) => c._id.toString()));
  const other = categories.find((c) => c.name === 'Other')?._id || categories[0]?._id;
  const keys = rows.map((r) => r.key);
  const already = new Set([
    ...(await Expense.find({ user: req.user._id, importKey: { $in: keys } }).select('importKey').lean()),
    ...(await Income.find({ user: req.user._id, importKey: { $in: keys } }).select('importKey').lean()),
  ].map((d) => d.importKey));
  const fresh = rows.filter((r) => !already.has(r.key));
  const expenses = fresh.filter((r) => r.kind === 'expense').map((r) => ({
    user: req.user._id, title: r.title, amount: r.amount, date: r.date, importKey: r.key,
    category: r.category && valid.has(r.category) ? r.category : other, paymentMethod: r.paymentMethod || 'bank', tags: ['imported'],
  }));
  const incomes = fresh.filter((r) => r.kind === 'income').map((r) => ({
    user: req.user._id, title: r.title, amount: r.amount, date: r.date, importKey: r.key, source: r.source || 'other', notes: 'Imported from statement',
  }));
  await Promise.all([expenses.length && Expense.insertMany(expenses), incomes.length && Income.insertMany(incomes)]);
  res.json({ expenses: expenses.length, incomes: incomes.length, skipped: rows.length - fresh.length });
}));

// Turn receipt text (OCR'd in the browser, free) into expense fields.
router.post('/receipt-text', asyncHandler(async (req, res) => {
  const { text } = z.object({ text: z.string().max(20000) }).parse(req.body);
  const categories = await Category.find({ user: req.user._id }).lean();
  const r = parseReceiptText(text, categories);
  if (!r || !r.amount) throw new HttpError(422, "Couldn't find a total on that receipt. Try a straighter, brighter photo, or type it in.");
  res.json(r);
}));

// Text-based PDF invoices (Amazon, Swiggy, Flipkart e-bills…): extract the text locally and parse it.
router.post('/receipt-pdf', memory(isPdf, 'Upload a PDF'), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose a PDF');
  const text = await pdfText(req.file.buffer);
  if (!text.trim()) throw new HttpError(422, 'That PDF has no readable text (it may be a scanned image).');
  const categories = await Category.find({ user: req.user._id }).lean();
  const r = parseReceiptText(text, categories);
  if (!r || !r.amount) throw new HttpError(422, "Couldn't find a total in that PDF. Fill it in by hand.");
  res.json(r);
}));

// Optional: read a receipt photo or PDF with Claude (only when an API key is set) and return the expense fields.
router.post('/receipt', memory((f) => isImage(f) || isPdf(f), 'Receipts must be a JPG, PNG, WEBP, GIF or PDF'), asyncHandler(async (req, res) => {
  if (!aiEnabled()) throw new HttpError(400, 'Receipt scanning needs the Claude API key (ANTHROPIC_API_KEY in server/.env).');
  if (!req.file) throw new HttpError(400, 'Choose a receipt');
  const categories = await Category.find({ user: req.user._id }).lean();
  const r = await scanReceipt(req.file.buffer, isPdf(req.file) ? 'application/pdf' : req.file.mimetype, { categories, currency: req.user.currency });
  if (!r.readable || !(r.amount > 0)) throw new HttpError(422, "Couldn't read a total from that. Try a sharper photo, or fill it in by hand.");
  const cat = categories.find((c) => c.name.toLowerCase() === r.category.toLowerCase()) || guessCategory(`${r.title} ${r.merchant}`, categories);
  res.json({ ...r, category: cat?._id, date: /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : '' });
}));

export default router;
