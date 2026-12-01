/**
 * Optional Claude-powered features: the chat assistant, receipt scanning and
 * PDF statement import. Enabled when ANTHROPIC_API_KEY is set in server/.env.
 * Without it the assistant uses the rule-based parser in nlp.js.
 *
 * Defaults to Claude Haiku 5.5: fast and very cheap, and plenty for reading
 * expenses. Set ANTHROPIC_MODEL to use another model.
 */
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod/v4';
import { PAYMENT_METHODS } from '../models/Expense.js';
import { INCOME_SOURCES } from '../models/Income.js';

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5';
let client = null;

export const aiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY);
export const aiModel = () => MODEL;
const getClient = () => (client ||= new Anthropic());

// Server-side fallback is offered on the larger models only (Haiku rejects it).
const fallbackOpts = () => (/opus|fable|sonnet/.test(MODEL) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {});

async function parse(format, { system, messages, maxTokens = 4000, effort = 'low' }) {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: maxTokens,
    ...fallbackOpts(),
    output_config: { effort, format: betaZodOutputFormat(format) },
    system,
    messages,
  });
  if (response.stop_reason === 'refusal' || !response.parsed_output) {
    throw new Error(`AI could not read that (stop_reason: ${response.stop_reason})`);
  }
  return response.parsed_output;
}

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** An image or PDF as a content block. */
const fileBlock = (buffer, mimeType) => (mimeType === 'application/pdf'
  ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buffer.toString('base64') } }
  : { type: 'image', source: { type: 'base64', media_type: mimeType, data: buffer.toString('base64') } });

/* ----------------------------- chat ----------------------------- */
const ChatResult = z.object({
  intent: z.enum(['log', 'query', 'undo', 'chat']).describe('log = the user is recording money: spending, income, or lending/borrowing/repayments; query = a question about their money; undo = remove what was just logged; chat = anything else'),
  expenses: z.array(z.object({
    title: z.string().describe('Short, clean name of what was bought, e.g. "Wireless mouse", "Uber to airport". Keep product names and numbers that are part of the name.'),
    amount: z.number().describe('Amount in the user\'s currency. Expand shorthand: 1.2k = 1200, 2 lakh = 200000.'),
    category: z.string().describe('Exactly one of the provided category names'),
    date: z.string().describe('YYYY-MM-DD, resolved against today\'s date'),
    merchant: z.string().describe('Store, app or person paid, or empty string'),
    paymentMethod: z.enum(PAYMENT_METHODS),
    notes: z.string().describe('Any extra detail worth keeping, or empty string'),
    tags: z.array(z.string()).describe('0-3 short lowercase tags'),
  })).describe('Money the user spent. Not loans: giving or lending money to a friend goes in loans.'),
  incomes: z.array(z.object({
    title: z.string().describe('e.g. "November salary", "Logo design project"'),
    amount: z.number(),
    source: z.enum(INCOME_SOURCES),
    date: z.string().describe('YYYY-MM-DD'),
  })).describe('Money the user earned or received that is not a loan repayment: salary, freelance payment, refund, gift, interest, rent received'),
  loans: z.array(z.object({
    action: z.enum(['lent', 'borrowed', 'received_back', 'paid_back']).describe('lent = user gave money to someone to be returned; borrowed = someone gave the user money to be returned; received_back = someone repaid the user; paid_back = the user repaid someone'),
    person: z.string().describe('The other person\'s name as written, e.g. "Rahul"'),
    amount: z.number(),
    date: z.string().describe('YYYY-MM-DD'),
    reason: z.string().describe('What it was for, or empty string'),
  })).describe('Lending, borrowing and repayments between the user and a person'),
  query: z.object({
    from: z.string().describe('YYYY-MM-DD inclusive start of the period asked about'),
    to: z.string().describe('YYYY-MM-DD inclusive end of the period'),
    label: z.string().describe('Human label for the period, e.g. "last month"'),
    category: z.string().describe('Category name the question is about, or empty string for all'),
    search: z.string().describe('Text to search titles/merchants for, e.g. "uber", or empty string'),
    topic: z.enum(['spending', 'income', 'loans', 'budget']).describe('What the question is about'),
  }).describe('Only meaningful when intent is query; fill with this month, topic spending and empty strings otherwise'),
  reply: z.string().describe('A short, friendly reply (1-2 sentences, no markdown headings). For log, confirm what you logged. For chat, answer helpfully about budgeting and money. For query, a lead-in sentence; the app appends the numbers.'),
});

/**
 * @param {string} message - what the user typed
 * @param {{ categories: {name:string}[], currency: string, history: {role:'user'|'assistant', content:string}[], context: string }} opts
 */
export async function understand(message, { categories, currency, history = [], context = '', people = [] }) {
  const now = new Date();
  const system = [
    'You are Orbit, the assistant inside a personal money tracker. The user types free-form messages.',
    'Work out whether they are logging money (spending, income, lending, borrowing, repayments), asking about it, undoing the last entry, or just chatting, and return structured output.',
    `Today is ${now.toDateString()} (${ymd(now)}). The user's currency is ${currency}. Interpret bare numbers as ${currency}.`,
    `Expense categories (use these exact names): ${categories.map((c) => c.name).join(', ')}. Pick the closest one; use "Other" only when nothing fits.`,
    people.length ? `People the user already lends to or borrows from: ${people.join(', ')}. Reuse these spellings when the same person is meant.` : '',
    'One message can mention several things; return each one. Never invent an amount: if something has no amount, leave it out and ask for it in the reply.',
    'Payment method defaults to "upi" unless the user mentions cash, card, bank transfer or a wallet.',
    context && `Snapshot for context:\n${context}`,
  ].filter(Boolean).join('\n');

  const messages = [
    ...history.slice(-8).filter((m) => m.content?.trim()).map((m) => ({ role: m.role, content: m.content.slice(0, 2000) })),
    { role: 'user', content: message },
  ];
  // The API needs the conversation to start with a user turn.
  while (messages.length && messages[0].role !== 'user') messages.shift();
  return parse(ChatResult, { system, messages });
}

/* ----------------------------- receipt scan ----------------------------- */
const Receipt = z.object({
  readable: z.boolean().describe('false if this is not a receipt/invoice/bill or the total cannot be read'),
  title: z.string().describe('Short name of what was bought, e.g. "Groceries", "Dinner at Toit", "AirPods Pro"'),
  amount: z.number().describe('The final total actually paid, including tax and tip. 0 if unreadable.'),
  date: z.string().describe('YYYY-MM-DD of the purchase, or empty string if not shown'),
  merchant: z.string().describe('Store or company name, or empty string'),
  category: z.string().describe('Exactly one of the provided category names'),
  paymentMethod: z.enum(PAYMENT_METHODS).describe('From the receipt if shown, else "upi"'),
  notes: z.string().describe('Invoice/order number and a short list of the main items, max 200 characters, or empty string'),
});

export async function scanReceipt(buffer, mimeType, { categories, currency }) {
  const now = new Date();
  return parse(Receipt, {
    system: [
      'You read receipts, bills and invoices for a personal expense tracker.',
      `Today is ${ymd(now)}. The user's currency is ${currency}; report the amount as a plain number.`,
      `Categories (use these exact names): ${categories.map((c) => c.name).join(', ')}.`,
    ].join('\n'),
    messages: [{ role: 'user', content: [fileBlock(buffer, mimeType), { type: 'text', text: 'Extract this expense.' }] }],
    maxTokens: 3000,
  });
}

/* ----------------------------- statement import ----------------------------- */
const Statement = z.object({
  transactions: z.array(z.object({
    date: z.string().describe('YYYY-MM-DD'),
    description: z.string().describe('The narration/description as printed, shortened to 100 characters'),
    amount: z.number().describe('Positive number'),
    type: z.enum(['debit', 'credit']).describe('debit = money out of the account; credit = money in'),
  })),
});

export async function readStatement(buffer, { currency }) {
  return parse(Statement, {
    system: `You extract every transaction from bank, card or UPI statements. Amounts are in ${currency}. Skip opening/closing balance lines and totals. Dates as YYYY-MM-DD.`,
    messages: [{ role: 'user', content: [fileBlock(buffer, 'application/pdf'), { type: 'text', text: 'List every transaction in this statement.' }] }],
    maxTokens: 16000,
  });
}
