import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import mongoose from 'mongoose';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import dgram from 'node:dgram';
import { config } from './config.js';
import { requireAuth } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/error.js';
import { HttpError } from './utils/httpError.js';
import authRoutes from './routes/auth.js';
import expenseRoutes from './routes/expenses.js';
import categoryRoutes from './routes/categories.js';
import analyticsRoutes from './routes/analytics.js';
import chatRoutes from './routes/chat.js';
import incomeRoutes from './routes/income.js';
import recurringRoutes from './routes/recurring.js';
import loanRoutes from './routes/loans.js';
import goalRoutes from './routes/goals.js';
import splitRoutes from './routes/splits.js';
import importRoutes from './routes/import.js';
import friendRoutes from './routes/friends.js';
import reminderRoutes from './routes/reminders.js';
import { runReminders } from './services/reminders.js';
import { runDue } from './services/recurring.js';
import { aiEnabled } from './services/ai.js';

const app = express();

// One shared database connection, reused across requests (and across warm serverless calls on Vercel).
let connecting;
export function connectDb() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  connecting ||= mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 15000 }).catch((err) => { connecting = null; throw err; });
  return connecting;
}
app.set('trust proxy', 1);
// The page loads Google Fonts and, for receipt scanning, Tesseract's worker and language data from jsDelivr.
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: {
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'", 'blob:', 'https://cdn.jsdelivr.net'],
      'worker-src': ["'self'", 'blob:', 'https://cdn.jsdelivr.net'],
      'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
      'img-src': ["'self'", 'data:', 'blob:'],
      'connect-src': ["'self'", 'blob:', 'data:', 'https://cdn.jsdelivr.net', 'https://tessdata.projectnaptha.com'],
      'frame-src': ["'self'", 'blob:'],
      'object-src': ["'self'", 'blob:'],
      'manifest-src': ["'self'"],
      'script-src-attr': ["'unsafe-inline'"],
      'upgrade-insecure-requests': config.isProd ? [] : null,
    },
  },
}));
app.use(cors({ origin: config.clientOrigin, credentials: true }));
app.use(express.json({ limit: '1mb' }));
// Make sure the database is connected before any API route runs (health check excluded).
app.use('/api', (req, _res, next) => (req.path === '/health' ? next() : connectDb().then(() => next(), (err) => {
  console.error('[db]', err.message);
  next(new HttpError(503, "Orbit can't reach its database right now. Try again in a moment."));
})));
// Log requests, but never write login tokens (used in ?token= for invoice links) to the console.
morgan.token('safe-url', (req) => req.originalUrl.replace(/([?&]token=)[^&]+/, '$1***'));
if (!config.isProd) app.use(morgan(':method :safe-url :status :response-time ms'));

app.get('/api/health', (_req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1, ai: aiEnabled(), signups: config.allowSignups }));
// Wi-Fi addresses of this computer, so the phone setup card can show the right link.
// Finds the address of the adapter that carries the default route (the real Wi-Fi/Ethernet),
// so virtual adapters like VirtualBox (192.168.56.x) or WSL never end up in the phone QR code.
// A UDP "connect" only picks a route; no packet is sent.
function routeAddress() {
  return new Promise((resolve) => {
    const sock = dgram.createSocket('udp4');
    const done = (ip) => { try { sock.close(); } catch { /* closed */ } resolve(ip); };
    sock.on('error', () => done(null));
    try { sock.connect(53, '1.1.1.1', () => { try { done(sock.address().address); } catch { done(null); } }); } catch { done(null); }
    setTimeout(() => done(null), 1000);
  });
}
const VIRTUAL = /virtualbox|vmware|vethernet|hyper-v|wsl|docker|loopback|bluetooth|tailscale|zerotier/i;
app.get('/api/network', requireAuth, async (_req, res) => {
  const all = Object.entries(os.networkInterfaces())
    .flatMap(([name, list]) => (list || []).map((i) => ({ ...i, name })))
    .filter((i) => i.family === 'IPv4' && !i.internal && !/^169\.254\./.test(i.address));
  const primary = await routeAddress();
  const score = (i) => (i.address === primary ? 0 : VIRTUAL.test(i.name) || /^192\.168\.56\./.test(i.address) ? 2 : 1);
  const ips = [...new Set(all.sort((a, b) => score(a) - score(b)).map((i) => i.address))];
  res.json({ ips });
});
app.use('/api/auth', authRoutes);
app.use('/api/expenses', requireAuth, expenseRoutes);
app.use('/api/categories', requireAuth, categoryRoutes);
app.use('/api/analytics', requireAuth, analyticsRoutes);
app.use('/api/chat', requireAuth, chatRoutes);
app.use('/api/income', requireAuth, incomeRoutes);
app.use('/api/recurring', requireAuth, recurringRoutes);
app.use('/api/loans', requireAuth, loanRoutes);
app.use('/api/goals', requireAuth, goalRoutes);
app.use('/api/splits', requireAuth, splitRoutes);
app.use('/api/import', requireAuth, importRoutes);
app.use('/api/friends', requireAuth, friendRoutes);
app.use('/api/reminders', requireAuth, reminderRoutes);
// Scheduled reminder run. Render's free plan sleeps when idle, so a GitHub Actions cron calls this daily
// (see .github/workflows/reminders.yml); the call also wakes the server up.
// Vercel Cron calls GET with "Authorization: Bearer <CRON_SECRET>"; the GitHub Actions job sends x-cron-key.
const cronAllowed = (req) => Boolean(config.cronSecret) && (req.get('x-cron-key') === config.cronSecret || req.get('authorization') === `Bearer ${config.cronSecret}`);
const daily = async (req, res, next) => {
  try {
    if (!cronAllowed(req)) return res.status(401).json({ error: 'Not allowed' });
    const recurring = await runDue();
    res.json({ recurring, reminders: await runReminders() });
  } catch (e) { next(e); }
};
app.get('/api/cron/daily', daily);
app.post('/api/cron/reminders', daily);

// In production, serve the built React app from the same server.
const clientDist = path.resolve(config.root, '../client/dist');
if (fs.existsSync(clientDist)) {
  // Hashed build files can be cached for a year; index.html, sw.js and the manifest must always be fresh.
  app.use(express.static(clientDist, {
    setHeaders: (res, file) => res.setHeader('Cache-Control', /[\\/]assets[\\/]/.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache'),
  }));
  app.get(/^\/(?!api).*/, (_req, res) => res.setHeader('Cache-Control', 'no-cache').sendFile(path.join(clientDist, 'index.html')));
}

app.use('/api', notFound);
app.use(errorHandler);

export default app;
