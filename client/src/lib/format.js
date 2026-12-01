let currency = 'INR';
export const setCurrency = (c) => { currency = c || 'INR'; };
export const getCurrency = () => currency;

const locale = () => (currency === 'INR' ? 'en-IN' : undefined);

export const money = (n, opts = {}) => new Intl.NumberFormat(locale(), {
  style: 'currency', currency, maximumFractionDigits: opts.decimals ?? (Math.abs(n) >= 1000 ? 0 : 2), minimumFractionDigits: 0,
}).format(Number(n) || 0);

export const compact = (n) => new Intl.NumberFormat(locale(), { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(Number(n) || 0);

export const currencySymbol = () => (0).toLocaleString(locale(), { style: 'currency', currency, maximumFractionDigits: 0 }).replace(/[\d\s.,]/g, '');

export const fmtDate = (d, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(d).toLocaleDateString('en-IN', opts);
export const fmtDay = (d) => {
  const date = new Date(d); const today = new Date(); const y = new Date(); y.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === y.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};
export const toInputDate = (d = new Date()) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
export const fileSize = (b) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`);

export const PAYMENT_LABELS = { upi: 'UPI', card: 'Card', cash: 'Cash', bank: 'Bank', wallet: 'Wallet', other: 'Other' };
export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'CAD', 'AUD', 'JPY'];

export const PRESETS = [
  { id: 'month', label: 'This month' },
  { id: 'lastMonth', label: 'Last month' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: '90d', label: '90 days' },
  { id: 'year', label: 'This year' },
];

export function presetRange(id) {
  const now = new Date(); const t = toInputDate;
  const d = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return x; };
  switch (id) {
    case '7d': return { from: t(d(6)), to: t(now) };
    case '30d': return { from: t(d(29)), to: t(now) };
    case '90d': return { from: t(d(89)), to: t(now) };
    case 'lastMonth': return { from: t(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: t(new Date(now.getFullYear(), now.getMonth(), 0)) };
    case 'year': return { from: t(new Date(now.getFullYear(), 0, 1)), to: t(now) };
    case 'month': default: return { from: t(new Date(now.getFullYear(), now.getMonth(), 1)), to: t(now) };
  }
}

export const INCOME_SOURCES = {
  salary: { label: 'Salary', icon: '💼', color: '#22c55e' },
  freelance: { label: 'Freelance', icon: '🧑‍💻', color: '#06b6d4' },
  business: { label: 'Business', icon: '🏪', color: '#f97316' },
  investment: { label: 'Investments', icon: '📈', color: '#8b5cf6' },
  rental: { label: 'Rent received', icon: '🏠', color: '#6366f1' },
  gift: { label: 'Gift', icon: '🎁', color: '#ec4899' },
  refund: { label: 'Refund / cashback', icon: '↩️', color: '#eab308' },
  other: { label: 'Other', icon: '✨', color: '#64748b' },
};

export const FREQUENCIES = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };
export const freqLabel = (f, n = 1) => (n > 1 ? `Every ${n} ${{ daily: 'days', weekly: 'weeks', monthly: 'months', yearly: 'years' }[f]}` : FREQUENCIES[f]);

/** "in 3 days", "today", "2 days ago" */
export const relDay = (d) => {
  const a = new Date(d); a.setHours(0, 0, 0, 0);
  const b = new Date(); b.setHours(0, 0, 0, 0);
  const n = Math.round((a - b) / 86400000);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
};

export const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
/** A stable colour per person name. */
export const personColor = (name = '') => {
  const palette = ['#8b5cf6', '#06b6d4', '#f97316', '#22c55e', '#ec4899', '#eab308', '#6366f1', '#14b8a6', '#ef4444'];
  let h = 0; for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return palette[h % palette.length];
};
