/**
 * Turn OCR text from a receipt photo (read in the browser with tesseract.js)
 * into expense fields. Free and offline: no AI involved.
 */
import { guessCategory, guessPayment } from './nlp.js';
import { parseStatementDate } from './statement.js';

const NUM = /(\d{1,3}(?:[,\s]\d{2,3})+(?:[.,]\d{1,2})?|\d+[.,]\d{1,2}|\d+)/g;
const toNum = (s) => {
  let x = s.replace(/\s/g, '');
  // "1.234,56" (European) vs "1,234.56"
  if (/,\d{1,2}$/.test(x) && !/\.\d{1,2}$/.test(x)) x = x.replace(/\./g, '').replace(',', '.');
  return Number(x.replace(/,/g, ''));
};

const TOTAL_WORDS = [
  [/\b(grand\s*total|net\s*payable|amount\s*payable|total\s*payable|net\s*amount|amount\s*paid|total\s*amount|bill\s*amount|to\s*pay|balance\s*due|amount\s*due)\b/i, 3],
  [/\btotal\b(?!\s*(items?|qty|quantity|savings?|discount|tax|gst))/i, 2],
  [/\b(paid|payment|card|upi|cash)\b/i, 1],
];
const NOT_TOTAL = /\b(sub\s*-?\s*total|subtotal|cgst|sgst|igst|vat|tax|discount|savings?|change|round\s*off|qty|gstin|phone|tel|mob|invoice\s*no|bill\s*no|order\s*no|tip)\b/i;

export function parseReceiptText(text, categories) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (!lines.length) return null;

  // Total: the best-scoring "total"-like line, preferring the largest amount among ties.
  let best = null;
  lines.forEach((l, i) => {
    if (NOT_TOTAL.test(l) && !/grand\s*total|net\s*payable/i.test(l)) return;
    const score = TOTAL_WORDS.find(([rx]) => rx.test(l))?.[1] || 0;
    if (!score) return;
    let nums = [...l.matchAll(NUM)].map((m) => toNum(m[1])).filter((n) => n > 0 && n < 1e8);
    if (!nums.length && lines[i + 1]) nums = [...lines[i + 1].matchAll(NUM)].map((m) => toNum(m[1])).filter((n) => n > 0 && n < 1e8);
    if (!nums.length) return;
    const amount = nums.at(-1);
    if (!best || score > best.score || (score === best.score && amount > best.amount)) best = { amount, score };
  });
  if (!best) {
    // Fall back to the largest money-looking number (with decimals or a currency sign).
    const money = lines.filter((l) => !NOT_TOTAL.test(l)).flatMap((l) => [...l.matchAll(/(?:₹|rs\.?|inr|\$|€|£)\s*(\d[\d,]*(?:\.\d{1,2})?)|(\d[\d,]*\.\d{2})\b/gi)].map((m) => toNum(m[1] || m[2])));
    const ok = money.filter((n) => n > 0 && n < 1e7);
    if (ok.length) best = { amount: Math.max(...ok), score: 0 };
  }

  // Date: first thing that parses as a date.
  let date = '';
  for (const l of lines) {
    const m = l.match(/\b(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}[-\s][a-z]{3,9}[-\s,]+\d{2,4}|[a-z]{3,9}\s+\d{1,2},?\s+\d{4})\b/i);
    const d = m && parseStatementDate(m[1]);
    if (d && d <= new Date(Date.now() + 86400000) && d.getFullYear() > 2000) { date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; break; }
  }

  // Merchant: first line near the top that looks like a name, not an address or number.
  const merchant = (lines.slice(0, 6).find((l) => /[a-z]{3,}/i.test(l) && !/\d{3,}|gstin|invoice|bill|receipt|tax|phone|tel|www\.|@|road|street|nagar|floor|address|date|time/i.test(l) && l.length <= 40) || '')
    .replace(/[^\p{L}\p{N}&'. -]/gu, '').trim()
    .replace(/\b\p{L}[\p{L}']*/gu, (w) => (w.length >= 3 && w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w));

  const category = guessCategory(`${merchant} ${lines.slice(0, 25).join(' ')}`, categories);
  const invoice = text.match(/\b(?:invoice|bill|order|receipt)\s*(?:no|number|#)?\.?\s*[:#]?\s*([a-z0-9/-]{3,20})/i)?.[1];
  return {
    amount: best ? Math.round(best.amount * 100) / 100 : 0,
    date,
    merchant: merchant.slice(0, 80),
    title: merchant ? merchant.slice(0, 60) : category?.name || 'Receipt',
    category: category?._id,
    paymentMethod: guessPayment(text) || (/\bupi\b|gpay|phonepe|paytm/i.test(text) ? 'upi' : /\b(visa|mastercard|rupay|card)\b/i.test(text) ? 'card' : /\bcash\b/i.test(text) ? 'cash' : 'upi'),
    notes: invoice ? `Invoice ${invoice}` : '',
    confidence: best ? (best.score >= 2 ? 'high' : best.score === 1 ? 'medium' : 'low') : 'none',
  };
}
