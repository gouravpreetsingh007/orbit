import { Router } from 'express';
import { asyncHandler } from '../utils/httpError.js';
import { overview, budgetStatus, insights, cashflow, extras } from '../services/analytics.js';
import { runDue } from '../services/recurring.js';
import { addDays, startOfDay } from '../utils/dates.js';

const router = Router();

function rangeFromQuery(q) {
  const now = new Date();
  let from; let to;
  const local = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? new Date(`${v}T00:00:00`) : new Date(v));
  if (q.from) from = local(q.from);
  if (q.to) { to = local(q.to); if (/^\d{4}-\d{2}-\d{2}$/.test(q.to)) to = addDays(to, 1); }
  switch (q.preset) {
    case '7d': from = addDays(startOfDay(now), -6); break;
    case '30d': from = addDays(startOfDay(now), -29); break;
    case '90d': from = addDays(startOfDay(now), -89); break;
    case 'month': from = new Date(now.getFullYear(), now.getMonth(), 1); break;
    case 'lastMonth': from = new Date(now.getFullYear(), now.getMonth() - 1, 1); to = new Date(now.getFullYear(), now.getMonth(), 1); break;
    case 'year': from = new Date(now.getFullYear(), 0, 1); break;
    default: break;
  }
  if (!from || Number.isNaN(from.getTime())) from = new Date(now.getFullYear(), now.getMonth(), 1);
  if (!to || Number.isNaN(to.getTime())) to = addDays(startOfDay(now), 1);
  return { from, to };
}

router.get('/overview', asyncHandler(async (req, res) => {
  res.json(await overview(req.user._id, { ...rangeFromQuery(req.query), tz: req.query.tz }));
}));

router.get('/cashflow', asyncHandler(async (req, res) => res.json(await cashflow(req.user, Math.min(24, Math.max(2, Number(req.query.months) || 6)), req.query.tz))));

router.get('/extras', asyncHandler(async (req, res) => { await runDue(req.user._id); res.json(await extras(req.user)); }));

router.get('/budgets', asyncHandler(async (req, res) => res.json(await budgetStatus(req.user))));

router.get('/insights', asyncHandler(async (req, res) => res.json({ insights: await insights(req.user) })));

export default router;
