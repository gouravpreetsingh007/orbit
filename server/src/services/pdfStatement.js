/**
 * Free, offline reading of PDF bank statements: pull the text out with pdf.js,
 * rebuild the rows, and pick out date / description / amount / balance.
 * Works for text-based PDFs (what net banking downloads give you). Scanned,
 * image-only PDFs have no text to read.
 */
import { parseStatementDate, cleanDescription } from './statement.js';

const DATE_START = /^(\d{1,2}[-/.](?:\d{1,2}|[a-z]{3,4})[-/.]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}\s+[a-z]{3,4}\s+\d{2,4}|[a-z]{3}\s+\d{1,2},?\s+\d{4})\b/i;
const AMOUNT = /(?<![\d/.-])(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+\.\d{2})(?:\s*(cr|dr)\b)?/gi;

async function textLines(buffer) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, useSystemFonts: false, disableFontFace: true, verbosity: 0 }).promise;
  const lines = [];
  for (let p = 1; p <= Math.min(doc.numPages, 60); p += 1) {
    const page = await doc.getPage(p);
    const { items } = await page.getTextContent();
    const rows = [];
    for (const it of items) {
      if (!it.str?.trim()) continue;
      const y = it.transform[5]; const x = it.transform[4];
      let row = rows.find((r) => Math.abs(r.y - y) < 3);
      if (!row) { row = { y, parts: [] }; rows.push(row); }
      row.parts.push({ x, s: it.str.trim() });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) lines.push(r.parts.sort((a, b) => a.x - b.x).map((q) => q.s).join(' ').replace(/\s+/g, ' ').trim());
  }
  await doc.destroy();
  return lines;
}

/** Plain text of a PDF, line by line (first few pages). */
export async function pdfText(buffer) {
  try { return (await textLines(buffer)).join('\n'); } catch { return ''; }
}

export async function readPdfStatement(buffer) {
  let lines;
  try { lines = await textLines(buffer); } catch (e) {
    throw Object.assign(new Error(/password/i.test(e.message) ? 'That PDF is password protected. Open it, print/save it as a new PDF without a password, and upload that.' : "Couldn't open that PDF."), { status: 400 });
  }
  if (!lines.join('').trim()) throw Object.assign(new Error('That PDF has no readable text (it may be a scanned image). Download a CSV statement from your bank instead.'), { status: 400 });

  // Rebuild rows: a row starts with a date. Lines without a date are wrapped description text;
  // they belong to the row before, unless the row after has no description of its own
  // (tall cells put the first wrapped line above the date).
  const ANY_DATE = new RegExp(DATE_START.source.slice(1, -2), 'gi');
  const seq = [];
  for (const l of lines) {
    if (DATE_START.test(l)) seq.push({ row: l, extra: [] });
    else if (!/opening|closing|balance b\/f|total|page \d|statement|^date\b/i.test(l) && l.length < 140 && ![...l.matchAll(AMOUNT)].length) seq.push({ text: l });
    else if (/opening balance|closing balance|brought forward/i.test(l)) seq.push({ row: l, marker: true, extra: [] });
  }
  const bare = (r) => r.slice(r.match(DATE_START)?.[0].length || 0).replace(ANY_DATE, ' ').replace(AMOUNT, ' ').replace(/\b\w*\d{4,}\w*\b/g, ' ').replace(/[^a-z]/gi, '').length < 3;
  const rows = seq.filter((x) => x.row);
  let pending = [];
  let prevRow = null;
  for (const x of seq) {
    if (x.text) { pending.push(x.text); continue; }
    if (!x.marker && bare(x.row)) { x.extra.push(...pending); } else if (prevRow && !prevRow.marker) prevRow.extra.push(...pending);
    pending = [];
    prevRow = x;
  }
  if (prevRow && !prevRow.marker) prevRow.extra.push(...pending);

  const monthFirst = rows.some((r) => { const m = r.row.match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/); return m && Number(m[2]) > 12; });
  const out = [];
  let prevBalance = null;
  for (const { row: r, extra, marker } of rows) {
    if (marker) {
      const nums = [...r.matchAll(AMOUNT)];
      if (nums.length) prevBalance = Number(nums.at(-1)[1].replace(/,/g, ''));
      continue;
    }
    const dm = r.match(DATE_START);
    const date = parseStatementDate(dm[1], monthFirst);
    if (!date) continue;
    let rest = r.slice(dm[0].length).trim();
    const nums = [...rest.matchAll(AMOUNT)].map((m) => ({ n: Number(m[1].replace(/,/g, '')), flag: (m[2] || '').toLowerCase(), i: m.index }));
    if (!nums.length) continue;
    let amount; let type = null; let balance = null;
    if (nums.length >= 2) { balance = nums.at(-1).n; amount = nums.at(-2).n; } else amount = nums[0].n;
    const flagged = nums.length >= 2 ? nums.at(-2).flag : nums[0].flag;
    if (flagged) type = flagged === 'cr' ? 'credit' : 'debit';
    else if (balance !== null && prevBalance !== null) type = balance > prevBalance ? 'credit' : 'debit';
    else type = /\b(cr|credit|deposit|salary|refund|received|reversal)\b/i.test(rest) ? 'credit' : 'debit';
    if (balance !== null) prevBalance = balance;
    rest = [rest.slice(0, nums[0].i), ...extra].join(' ').replace(ANY_DATE, ' ').replace(/\s+/g, ' ').trim();
    if (!(amount > 0)) continue;
    out.push({ date, raw: rest.slice(0, 300), description: cleanDescription(rest), amount: Math.round(amount * 100) / 100, type });
  }
  if (!out.length) throw Object.assign(new Error("Couldn't find any transactions in that PDF. If your bank offers a CSV or Excel-to-CSV download, that's the most reliable option."), { status: 400 });
  return out;
}
