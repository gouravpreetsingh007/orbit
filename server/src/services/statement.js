/**
 * Bank / card / UPI statement CSV parsing. Works with the column layouts most
 * Indian and international banks export (HDFC, ICICI, SBI, Axis, Kotak, Paytm,
 * PhonePe, Google Pay, Revolut, Chase...). Detects the header row, the date
 * format, and whether amounts are split into debit/credit columns.
 */
import crypto from 'node:crypto';

/** RFC-4180-ish CSV parser that copes with quotes, CRLF and ; or tab delimiters. */
export function parseCsv(text) {
  const clean = text.replace(/^﻿/, '');
  const firstLines = clean.split(/\r?\n/).slice(0, 30).join('\n');
  const counts = { ',': (firstLines.match(/,/g) || []).length, ';': (firstLines.match(/;/g) || []).length, '\t': (firstLines.match(/\t/g) || []).length };
  const delim = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < clean.length; i += 1) {
    const c = clean[i];
    if (q) {
      if (c === '"' && clean[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell.trim()); cell = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(cell.trim()); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some((x) => x !== ''));
}

const H = {
  date: /^(txn |transaction |tran |value |posting |booking )?date|^date|completed date|started date/i,
  desc: /narration|description|particulars|details|remarks|transaction details|merchant|payee|name|memo|reference/i,
  debit: /debit|withdrawal|withdrawl|dr\b|paid out|money out|outflow|spent/i,
  credit: /credit|deposit|cr\b|paid in|money in|inflow|received/i,
  amount: /^amount|amount \(|amt|transaction amount|value/i,
  type: /^(type|dr\s*\/\s*cr|cr\s*\/\s*dr|debit\s*\/\s*credit|txn type|transaction type)$/i,
  balance: /balance/i,
};

const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };

/** Parse statement dates, day-first by default (Indian / European banks). */
export function parseStatementDate(raw, monthFirst = false) {
  const s = String(raw || '').trim().replace(/\s+\d{1,2}:\d{2}(:\d{2})?(\s*[ap]m)?$/i, '').trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return mk(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    let [a, b] = [+m[1], +m[2]];
    if (monthFirst || b > 12) [a, b] = [b, a];
    return mk(year(m[3]), b - 1, a);
  }
  m = s.match(/^(\d{1,2})[-/ ]([a-z]{3,4})[a-z]*[-/ ,]+(\d{2,4})$/i);
  if (m && MON[m[2].toLowerCase()] !== undefined) return mk(year(m[3]), MON[m[2].toLowerCase()], +m[1]);
  m = s.match(/^([a-z]{3,4})[a-z]*[ -](\d{1,2}),?[ -](\d{2,4})$/i);
  if (m && MON[m[1].toLowerCase()] !== undefined) return mk(year(m[3]), MON[m[1].toLowerCase()], +m[2]);
  return null;
}
const year = (y) => (y.length === 2 ? 2000 + Number(y) : Number(y));
const mk = (y, mo, d) => { const x = new Date(y, mo, d, 12); return Number.isNaN(x.getTime()) || x.getDate() !== d ? null : x; };

export const parseAmount = (raw) => {
  const s = String(raw || '').trim();
  if (!s || s === '-') return null;
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /\bdr\b/i.test(s);
  const n = Number(s.replace(/[^\d.]/g, ''));
  if (!Number.isFinite(n) || n === 0) return null;
  return neg ? -n : n;
};

/** Turn "UPI/DR/412345678901/SWIGGY/YESB/swiggy@yesbank/Payment" into "Swiggy". */
export function cleanDescription(raw) {
  const s = String(raw || '').replace(/\s+/g, ' ').trim();
  const parts = s.split(/^(upi|imps|neft|rtgs|pos|ach|nach|mmt)-/i.test(s) ? /[-/|]+/ : /[/|]+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 3 && /^(upi|imps|neft|rtgs|pos|ach|nach|mmt|bil|ecom|atm)/i.test(parts[0])) {
    const words = parts.slice(1).filter((p) => /[a-z]{3,}/i.test(p) && !/^(upi|dr|cr|p2a|p2m|payment|pay|paid|to|from|txn|ref|yesb|hdfc|icic|sbin|utib|kkbk|axis|paytm|ybl|okaxis|okicici|oksbi|okhdfcbank)$/i.test(p) && !/@/.test(p) && !/\d{4,}/.test(p));
    if (words[0]) return title(words[0]);
  }
  return title(s.replace(/\b(upi|imps|neft|rtgs|pos)\b[-/:]?(\s*(dr|cr)\b[-/:]?)?/gi, '').replace(/\b\d{6,}\b/g, '').replace(/\s+/g, ' ').trim()).slice(0, 100) || 'Transaction';
}
const title = (s) => s.toLowerCase().replace(/(^|[^\p{L}'])(\p{L})/gu, (_m, pre, c) => pre + c.toUpperCase());

export const importKey = (t) => crypto.createHash('sha1').update(`${t.date.toISOString().slice(0, 10)}|${t.amount.toFixed(2)}|${t.type}|${String(t.raw || t.description).toLowerCase().replace(/\s+/g, ' ').trim()}`).digest('hex').slice(0, 20);

/** Returns [{ date, description, raw, amount, type: 'debit'|'credit' }] */
export function readCsvStatement(text) {
  const rows = parseCsv(text);
  const headerIdx = rows.findIndex((r) => r.some((c) => H.date.test(c)) && r.some((c) => H.debit.test(c) || H.credit.test(c) || H.amount.test(c)));
  if (headerIdx < 0) throw Object.assign(new Error("Couldn't find the header row (needs a Date column and an Amount or Debit/Credit column)."), { status: 400 });
  const header = rows[headerIdx].map((h) => h.toLowerCase());
  const col = (rx, exclude) => header.findIndex((h) => rx.test(h) && !(exclude && exclude.test(h)));
  const iDate = col(H.date);
  const iDesc = col(H.desc, /date|amount|balance/);
  const iDebit = col(H.debit, /balance|card/);
  const iCredit = col(H.credit, /balance|card/);
  const iAmount = iDebit < 0 && iCredit < 0 ? col(H.amount, /balance/) : -1;
  const iType = col(H.type);

  const body = rows.slice(headerIdx + 1);
  // Month-first if any date's second number is > 12 (US style).
  const monthFirst = body.some((r) => { const m = String(r[iDate] || '').match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/); return m && Number(m[2]) > 12; });

  const out = [];
  for (const r of body) {
    const date = parseStatementDate(r[iDate], monthFirst);
    if (!date) continue;
    let amount; let type;
    if (iAmount >= 0) {
      const a = parseAmount(r[iAmount]);
      if (a === null) continue;
      const t = iType >= 0 ? String(r[iType]).toLowerCase() : '';
      type = /cr|credit|deposit|in/.test(t) ? 'credit' : /dr|debit|withdraw|out/.test(t) ? 'debit' : a < 0 ? 'debit' : 'credit';
      // Card statements often list purchases as positive numbers with no type column.
      if (iType < 0 && !body.some((x) => (parseAmount(x[iAmount]) || 0) < 0)) type = 'debit';
      amount = Math.abs(a);
    } else {
      const d = parseAmount(r[iDebit]); const c = parseAmount(r[iCredit]);
      if (d) { amount = Math.abs(d); type = 'debit'; } else if (c) { amount = Math.abs(c); type = 'credit'; } else continue;
    }
    const raw = iDesc >= 0 ? r[iDesc] : r.filter((_, i) => ![iDate, iDebit, iCredit, iAmount, iType].includes(i)).join(' ');
    out.push({ date, raw: String(raw || '').slice(0, 300), description: cleanDescription(raw), amount: Math.round(amount * 100) / 100, type });
  }
  if (!out.length) throw Object.assign(new Error('No transactions found in that file.'), { status: 400 });
  return out;
}
