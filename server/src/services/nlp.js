/**
 * Rule-based natural-language expense parser. Used when no Anthropic API key
 * is configured (and as a safety net if the AI call fails).
 *
 * Handles things like:
 *   "I paid 7500 for GTA 6"
 *   "spent ₹250 on coffee at starbucks yesterday and 1.2k on uber"
 *   "netflix 649 via upi on 3rd nov"
 *   "how much did I spend on food this month?"
 */
import { CATEGORY_HINTS, PAYMENT_HINTS } from './keywords.js';
import { startOfDay, addDays } from '../utils/dates.js';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const AMOUNT_RX = /(?:₹|rs\.?|inr|\$|usd|€|£)?\s*(\d{1,3}(?:,\d{2,3})+|\d+(?:\.\d+)?)\s*(k|thousand|lakh|lac|l)?\b\s*(?:rs|rupees|bucks|inr|dollars)?/gi;

const lower = (s) => s.toLowerCase();

/* ----------------------------- dates ----------------------------- */
export function parseDate(text, now = new Date()) {
  const t = lower(text);
  const today = startOfDay(now);
  if (/\bday before yesterday\b/.test(t)) return addDays(today, -2);
  if (/\byesterday\b|\byday\b|\blast night\b/.test(t)) return addDays(today, -1);
  if (/\btoday\b|\btonight\b|\bthis morning\b/.test(t)) return today;

  let m = t.match(/\b(\d+)\s+days?\s+ago\b/);
  if (m) return addDays(today, -Number(m[1]));
  m = t.match(/\b(a|one|\d+)\s+weeks?\s+ago\b/);
  if (m) return addDays(today, -7 * (Number(m[1]) || 1));

  m = t.match(/\blast\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/) || t.match(/\bon\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
  if (m) {
    const target = WEEKDAYS.indexOf(m[1]);
    let diff = (today.getDay() - target + 7) % 7;
    if (diff === 0) diff = 7;
    return addDays(today, -diff);
  }

  // 2024-11-03 or 03/11/2024 (day first) or 3/11
  m = t.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = t.match(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/);
  if (m && Number(m[2]) <= 12 && Number(m[1]) <= 31) {
    let y = m[3] ? Number(m[3]) : today.getFullYear();
    if (y < 100) y += 2000;
    const d = new Date(y, Number(m[2]) - 1, Number(m[1]));
    if (!m[3] && d > today) d.setFullYear(y - 1);
    return d;
  }

  // "3rd nov", "nov 3", "3 november"
  const mon = MONTHS.join('|');
  m = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${mon})[a-z]*\\b`)) || null;
  let day; let month;
  if (m) { day = Number(m[1]); month = MONTHS.indexOf(m[2]); } else {
    m = t.match(new RegExp(`\\b(${mon})[a-z]*\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`));
    if (m) { month = MONTHS.indexOf(m[1]); day = Number(m[2]); }
  }
  if (m && day >= 1 && day <= 31) {
    const d = new Date(today.getFullYear(), month, day);
    if (d > today) d.setFullYear(d.getFullYear() - 1);
    return d;
  }
  return null;
}

/* ----------------------------- periods (for questions) ----------------------------- */
export function parsePeriod(text, now = new Date()) {
  const t = lower(text);
  const today = startOfDay(now);
  const tomorrow = addDays(today, 1);
  if (/\btoday\b/.test(t)) return { from: today, to: tomorrow, label: 'today' };
  if (/\byesterday\b/.test(t)) return { from: addDays(today, -1), to: today, label: 'yesterday' };
  if (/\blast week\b/.test(t)) {
    const start = addDays(today, -((today.getDay() + 6) % 7) - 7);
    return { from: start, to: addDays(start, 7), label: 'last week' };
  }
  if (/\bthis week\b|\bweek\b/.test(t)) return { from: addDays(today, -((today.getDay() + 6) % 7)), to: tomorrow, label: 'this week' };
  if (/\blast month\b|\bprevious month\b/.test(t)) {
    return { from: new Date(today.getFullYear(), today.getMonth() - 1, 1), to: new Date(today.getFullYear(), today.getMonth(), 1), label: 'last month' };
  }
  let m = t.match(/\blast (\d+) days\b/);
  if (m) return { from: addDays(today, -Number(m[1]) + 1), to: tomorrow, label: `the last ${m[1]} days` };
  if (/\bthis year\b|\byear\b/.test(t)) return { from: new Date(today.getFullYear(), 0, 1), to: tomorrow, label: 'this year' };
  m = t.match(new RegExp(`\\b(${MONTHS.join('|')})[a-z]*\\b`));
  if (m && /\bin\b/.test(t)) {
    const month = MONTHS.indexOf(m[1]);
    let year = today.getFullYear();
    if (month > today.getMonth()) year -= 1;
    return { from: new Date(year, month, 1), to: new Date(year, month + 1, 1), label: new Date(year, month, 1).toLocaleString('en', { month: 'long', year: 'numeric' }) };
  }
  if (/\ball time\b|\bever\b|\btotal\b(?!.*month)/.test(t) && !/\bmonth\b/.test(t)) return { from: new Date(2000, 0, 1), to: tomorrow, label: 'all time' };
  return { from: new Date(today.getFullYear(), today.getMonth(), 1), to: tomorrow, label: 'this month' };
}

/* ----------------------------- helpers ----------------------------- */
function toNumber(raw, unit) {
  let n = Number(String(raw).replace(/,/g, ''));
  const u = (unit || '').toLowerCase();
  if (u === 'k' || u === 'thousand') n *= 1000;
  if (u === 'lakh' || u === 'lac' || u === 'l') n *= 100000;
  return n;
}

export function guessCategory(text, categories) {
  const t = ` ${lower(text)} `;
  // 1. a category the user owns is named directly ("on groceries", "for rent")
  const direct = categories.find((c) => {
    const words = lower(c.name).split(/[^a-z0-9]+/).filter((w) => w.length > 2);
    return words.some((w) => new RegExp(`\\b${w}s?\\b`).test(t));
  });
  if (direct) return direct;
  // 2. keyword hints for the built-in categories
  let best = null; let bestLen = 0;
  for (const [name, words] of Object.entries(CATEGORY_HINTS)) {
    for (const w of words) {
      if (new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(t) && w.length > bestLen) {
        const cat = categories.find((c) => lower(c.name) === lower(name));
        if (cat) { best = cat; bestLen = w.length; }
      }
    }
  }
  return best || categories.find((c) => lower(c.name) === 'other') || categories[0];
}

export function guessPayment(text) {
  const t = lower(text);
  for (const [method, words] of Object.entries(PAYMENT_HINTS)) {
    if (words.some((w) => new RegExp(`\\b${w}\\b`).test(t))) return method;
  }
  return null;
}

const FILLER = /\b(i|i've|ive|we|just|today|yesterday|tonight|last night|this morning|day before|paid|pay|spent|spend|spending|bought|buy|purchased|got|gave|for|on|of|a|an|the|my|me|some|worth|rs|rupees|inr|bucks|via|using|with|by|through|upi|cash|card|gpay|paytm|phonepe|to|in|was|it|that|cost|costs|costed|total|about|around|approx|like|and|also|plus|ago|days?|weeks?|at|from|log|add|expense|please|pls)\b/gi;

function cleanTitle(fragment) {
  const merchantMatch = fragment.match(/\b(?:at|from)\s+([a-z0-9&'.\- ]{2,40}?)(?=\s+(?:on|for|yesterday|today|via|using|with|by|and)\b|[,.!]|$)/i);
  const merchant = merchantMatch ? merchantMatch[1].trim() : '';
  let title = fragment
    .replace(merchantMatch ? merchantMatch[0] : '\u0000', ' ')
    .replace(/[₹$€£]/g, ' ')
    .replace(/\b(\d+)(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/gi, ' ')
    .replace(/\b(last|on)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/gi, ' ')
    .replace(FILLER, ' ')
    .replace(/[^\p{L}\p{N}&'+\- ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title && merchant) title = merchant;
  if (!title) return { title: '', merchant };
  title = title.split(' ').map((w) => (w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(' ');
  return { title: title.slice(0, 120), merchant: merchant.replace(/(^|\s)\S/g, (c) => c.toUpperCase()) };
}

/* ----------------------------- intent ----------------------------- */
const QUESTION_RX = /^(how much|how many|what|what's|whats|show|list|where|which|did i|have i|am i|tell me|give me|summary|summarize|total|top|biggest|largest|budget)\b|\?$/i;
const UNDO_RX = /^(undo|delete (that|the last|last)|remove (that|the last|last)|oops|cancel( that)?)\b/i;
const GREETING_RX = /^(hi|hey|hello|yo|sup|hola|namaste|good (morning|evening|afternoon))\b/i;
const HELP_RX = /^(help|what can you do|how does this work|commands)\b/i;

export function detectIntent(text) {
  const t = text.trim();
  if (UNDO_RX.test(t)) return 'undo';
  if (HELP_RX.test(t)) return 'help';
  const hasAmount = /\d/.test(t) && new RegExp(AMOUNT_RX.source, 'i').test(t);
  const looksLikeLog = /\b(paid|spent|bought|purchased|gave|cost|got|ordered|booked|recharged|renewed)\b/i.test(t);
  if (QUESTION_RX.test(t) && !(looksLikeLog && hasAmount && !/\?$/.test(t))) return 'query';
  if (hasAmount) return 'log';
  if (GREETING_RX.test(t)) return 'greeting';
  return 'unknown';
}

/**
 * Split a message into individual expenses and parse each one.
 * Returns [{ title, amount, date, category, paymentMethod, merchant }]
 */
export function parseExpenses(text, categories, now = new Date()) {
  const sharedPayment = guessPayment(text);
  // split on "and", ",", ";", "+", "also", "then" when each part has its own number
  const parts = text.split(/\s*(?:,(?!\d)|;|\band\b|\balso\b|\bthen\b|\bplus\b|\+|\n)\s*/i).filter(Boolean);
  const chunks = [];
  for (const p of parts) {
    if (new RegExp(AMOUNT_RX.source, 'i').test(p) && /\d/.test(p)) chunks.push(p);
    else if (chunks.length) chunks[chunks.length - 1] += ` ${p}`;
    else chunks.push(p);
  }
  // A date in the first purchase ("yesterday I paid…") applies to the rest unless they name their own.
  const sharedDate = (chunks[0] && parseDate(chunks[0], now)) || startOfDay(now);
  const results = [];
  for (const chunk of chunks) {
    const amounts = [...chunk.matchAll(new RegExp(AMOUNT_RX.source, 'gi'))]
      .map((m) => ({ value: toNumber(m[1], m[2]), raw: m[0] }))
      .filter((a) => a.value > 0);
    if (!amounts.length) continue;
    // prefer an amount with a currency marker; otherwise the largest number that isn't part of a title like "GTA 6"
    const marked = amounts.find((a) => /₹|rs|inr|\$|€|£|k\b|rupees|bucks/i.test(a.raw));
    const amount = marked ? marked.value : amounts.reduce((a, b) => (b.value > a.value ? b : a)).value;
    const chosen = marked || amounts.reduce((a, b) => (b.value > a.value ? b : a));
    const withoutAmount = chunk.replace(chosen.raw, ' ');
    const { title, merchant } = cleanTitle(withoutAmount);
    const category = guessCategory(chunk, categories);
    results.push({
      title: title || category?.name || 'Expense',
      amount: Math.round(amount * 100) / 100,
      date: parseDate(chunk, now) || sharedDate,
      category: category?._id,
      categoryName: category?.name,
      paymentMethod: guessPayment(chunk) || sharedPayment || 'upi',
      merchant,
    });
  }
  return results;
}

/* ----------------------------- income & loans ----------------------------- */
const NAME = "([a-z][a-z.'-]*(?:\\s+(?!for\\b|on\\b|as\\b|via\\b|by\\b|today\\b|yesterday\\b|back\\b|rs\\b|me\\b|and\\b|the\\b)[a-z][a-z.'-]*)?)";
const NOT_A_NAME = /^(me|him|her|them|my|the|a|an|back|rs|inr|for|on|today|yesterday|it)$/i;

function firstAmount(text) {
  const all = [...text.matchAll(new RegExp(AMOUNT_RX.source, 'gi'))].map((m) => toNumber(m[1], m[2])).filter((n) => n > 0);
  if (!all.length) return 0;
  return Math.round(Math.max(...all) * 100) / 100;
}

const titleCase = (s) => s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());

function findName(text, patterns) {
  for (const p of patterns) {
    const m = text.match(new RegExp(p, 'i'));
    if (m && m[1] && !NOT_A_NAME.test(m[1].split(/\s+/)[0])) return titleCase(m[1].trim());
  }
  return '';
}

/** "lent 500 to Rahul", "Rahul paid me back 200", "borrowed 2k from Aman", "returned 500 to Aman". */
export function parseLoan(text, now = new Date()) {
  const t = text.trim();
  const amount = firstAmount(t);
  if (!amount) return null;
  const date = parseDate(t, now) || startOfDay(now);
  const reason = (t.match(/\bfor\s+([a-z0-9 '&-]{2,60}?)(?=\s+(?:yesterday|today|on|via)\b|[,.!]|$)/i)?.[1] || '').trim();
  let action = null; let person = '';

  if (/\b(paid me back|repaid me|returned (?:me|my)|gave (?:me )?(?:it )?back|sent (?:me )?back|got (?:it |my money |\S+ )?back)\b/i.test(t)) {
    action = 'received_back';
    person = findName(t, [`^${NAME}\\s+(?:has\\s+)?(?:paid|repaid|returned|gave|sent)`, `\\bback\\s+from\\s+${NAME}`, `\\bfrom\\s+${NAME}`]);
  } else if (/\b(paid back|repaid|returned|gave back|settled)\b/i.test(t)) {
    action = 'paid_back';
    person = findName(t, [`\\bto\\s+${NAME}`, `\\b(?:paid back|repaid|returned|gave back|settled with)\\s+${NAME}`]);
  } else if (/\b(lent|lend|loaned|udhaar diya|udhar diya)\b/i.test(t) || /\bgave\b.*\bloan\b/i.test(t)) {
    action = 'lent';
    person = findName(t, [`\\bto\\s+${NAME}`, `\\b(?:lent|lend|loaned|gave)\\s+(?!\\d)${NAME}`]);
  } else if (/\b(borrowed|borrow|took a loan|i owe|owe)\b/i.test(t) || /\btook\b.*\bfrom\b/i.test(t)) {
    action = 'borrowed';
    person = findName(t, [`\\bfrom\\s+${NAME}`, `\\bowe\\s+(?!\\d)${NAME}`]);
  }
  if (!action || !person) return null;
  return { action, person, amount, date, reason: titleCase(reason) };
}

const INCOME_RX = /\b(salary|got paid|paycheck|payslip|stipend|earned|income|bonus|freelance|commission|dividend|interest|cashback|refund|credited|received|got\s+(?:\S+\s+)?(?:from|as)|sold)\b/i;

/** "salary 85000 credited", "received 12k for the logo project", "got 500 cashback". */
export function parseIncome(text, now = new Date()) {
  if (!INCOME_RX.test(text)) return null;
  if (/\b(paid|spent|bought|purchased)\b/i.test(text) && !/\bgot paid\b/i.test(text)) return null;
  const amount = firstAmount(text);
  if (!amount) return null;
  const t = text.toLowerCase();
  const source = /salary|paycheck|payslip|stipend/.test(t) ? 'salary'
    : /freelance|client|project|gig|commission/.test(t) ? 'freelance'
      : /dividend|interest|stock|mutual fund|\bsip\b|fd\b/.test(t) ? 'investment'
        : /rent/.test(t) ? 'rental'
          : /refund|cashback|reimburse/.test(t) ? 'refund'
            : /gift|birthday|shagun/.test(t) ? 'gift'
              : /business|sale|sold|order/.test(t) ? 'business' : 'other';
  const { title } = cleanTitle(text.replace(new RegExp(AMOUNT_RX.source, 'gi'), ' ').replace(/\b(received|credited|earned|got)\b/gi, ' '));
  const fallback = { salary: 'Salary', freelance: 'Freelance work', investment: 'Investment returns', rental: 'Rent received', refund: 'Refund', gift: 'Gift', business: 'Business income', other: 'Income' }[source];
  return { title: title || fallback, amount, source, date: parseDate(text, now) || startOfDay(now) };
}
