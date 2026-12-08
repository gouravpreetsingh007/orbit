// End-to-end check for split balances, friends and reminders.
// Starts the API on port 5055 against a throwaway database, runs the flows, then drops that database.
// Usage (from server/): node scripts/e2e-friends.mjs   (needs local MongoDB on 27017)
import { spawn } from 'node:child_process';
import mongoose from 'mongoose';

const DB = 'mongodb://127.0.0.1:27017/orbit_pr_test';
const BASE = 'http://127.0.0.1:5055/api';
let failures = 0; let passes = 0;
const ok = (cond, msg, extra) => { if (cond) { passes += 1; console.log('  ✔', msg); } else { failures += 1; console.log('  ✖', msg, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ''); } };

const srv = spawn(process.execPath, ['src/index.js'], { env: { ...process.env, PORT: '5055', MONGODB_URI: DB, ALLOW_SIGNUPS: 'true', CRON_SECRET: 'test-cron-secret-123', BREVO_API_KEY: '', SMTP_USER: '', SMTP_PASS: '', NODE_ENV: 'development' }, stdio: ['ignore', 'pipe', 'pipe'] });
srv.stderr.on('data', (d) => process.stderr.write(`[server] ${d}`));

async function call(token, path, { method = 'GET', body, headers = {} } = {}) {
  if (body && method === 'POST' && /^\/(splits|loans)$/.test(path) && !body.date) body = { ...body, date: new Date().toISOString() };
  const res = await fetch(BASE + path, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, ...json };
}

try {
  for (let i = 0; i < 60; i += 1) { try { if ((await fetch(`${BASE}/health`)).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 500)); }
  await mongoose.connect(DB); await mongoose.connection.dropDatabase();
  const stamp = Date.now();
  const emailA = `a-${stamp}@orbit.test`; const emailB = `b-${stamp}@orbit.test`; const emailC = `c-${stamp}@orbit.test`;
  const A = (await call(null, '/auth/register', { method: 'POST', body: { name: 'Gourav Singh', email: emailA, password: 'secret123' } })).token;
  const B = (await call(null, '/auth/register', { method: 'POST', body: { name: 'Rahul Sharma', email: emailB, password: 'secret123' } })).token;
  ok(A && B, 'two accounts registered');

  console.log('Split shares per person');
  const tomorrow = new Date(Date.now() + 20 * 3600 * 1000).toISOString();
  ok((await call(A, '/splits', { method: 'POST', body: { title: 'Dinner', total: 900, paidBy: 'me', shares: [{ person: 'me', amount: 300 }, { person: 'Rahul', amount: 300 }, { person: 'Amit', amount: 300 }] } })).status === 201, 'A splits dinner (A paid)');
  ok((await call(A, '/loans', { method: 'POST', body: { person: 'rahul', direction: 'lent', amount: 500, dueDate: tomorrow, reason: 'Concert tickets' } })).status === 201, 'A lends 500 to rahul (due tomorrow)');
  ok((await call(A, '/splits', { method: 'POST', body: { title: 'Pizza', total: 400, paidBy: 'Amit', shares: [{ person: 'me', amount: 200 }, { person: 'Amit', amount: 200 }] } })).status === 201, 'A splits pizza (Amit paid)');
  let loans = await call(A, '/loans');
  const rahul = loans.people.find((p) => p.name === 'Rahul');
  const amit = loans.people.find((p) => p.name === 'Amit');
  ok(rahul?.net === 800 && rahul.openSplits === 1 && rahul.openLoans === 1, 'Rahul owes A 800 (300 split + 500 loan)', rahul);
  ok(amit?.net === 100, 'Amit net +100 (owes 300, A owes 200)', amit);
  ok(loans.splitItems.filter((e) => e.person === 'Rahul' && e.direction === 'lent' && e.outstanding === 300).length === 1, 'Rahul split share listed under Rahul', loans.splitItems);
  ok(loans.splitItems.some((e) => e.person === 'Amit' && e.direction === 'borrowed' && e.amount === 200), 'A owes Amit for pizza listed under Amit');
  const filtered = await call(A, '/loans?person=rahul');
  ok(filtered.items.length === 1 && filtered.splitItems.length === 1 && filtered.splitItems[0].person === 'Rahul', 'person filter returns loan + split for Rahul');
  const share = loans.splitItems.find((e) => e.person === 'Rahul');
  ok((await call(A, `/splits/${share.split}/shares/${share.share}/settle`, { method: 'POST', body: { settled: true } })).status === 200, 'mark Rahul split share paid');
  loans = await call(A, '/loans');
  ok(loans.people.find((p) => p.name === 'Rahul').net === 500, 'Rahul now owes 500');
  await call(A, `/splits/${share.split}/shares/${share.share}/settle`, { method: 'POST', body: { settled: false } });

  console.log('Friends');
  ok((await call(B, '/splits', { method: 'POST', body: { title: 'Cab', total: 600, paidBy: 'me', shares: [{ person: 'me', amount: 200 }, { person: 'Gourav', amount: 200 }, { person: 'Neha', amount: 200 }] } })).status === 201, 'B splits a cab with "Gourav"');
  const req = await call(A, '/friends', { method: 'POST', body: { email: emailB } });
  ok(req.status === 201 && req.registered === true && req.friendship.alias === 'Rahul', 'A adds B by email; alias guessed as Rahul', req);
  ok((await call(A, '/friends', { method: 'POST', body: { email: emailB } })).status === 409, 'duplicate request rejected');
  ok((await call(A, '/friends', { method: 'POST', body: { email: emailA } })).status === 400, 'cannot add yourself');
  const inbox = await call(B, '/friends');
  ok(inbox.incoming.length === 1 && inbox.incoming[0].friend.name === 'Gourav Singh', 'B sees the incoming request', inbox);
  ok((await call(B, `/friends/${inbox.incoming[0]._id}/ledger`)).status === 404, 'ledger hidden before accepting');
  const acc = await call(B, `/friends/${inbox.incoming[0]._id}/accept`, { method: 'POST', body: {} });
  ok(acc.status === 200 && acc.friendship.alias === 'Gourav', 'B accepts; alias guessed as Gourav', acc);
  const fid = acc.friendship._id;
  const la = await call(A, `/friends/${fid}/ledger`);
  ok(la.myNet === 800 && la.theirNet === -200 && la.agree === false, "A's view: own records +800, B's records say A owes 200", { myNet: la.myNet, theirNet: la.theirNet });
  ok(la.theirs.length === 1 && la.theirs[0].title === 'Cab' && la.theirs[0].direction === 'borrowed', "B's cab shows to A as money A owes");
  ok(!JSON.stringify(la.theirs).includes('Neha'), "B's records about other people are not shown");
  const lb = await call(B, `/friends/${fid}/ledger`);
  ok(lb.myNet === 200 && lb.theirNet === -800, "B's view mirrors it: +200 / A says B owes 800", { myNet: lb.myNet, theirNet: lb.theirNet });
  const stranger = (await call(null, '/auth/register', { method: 'POST', body: { name: 'Stranger', email: `s-${stamp}@orbit.test`, password: 'secret123' } })).token;
  ok((await call(stranger, `/friends/${fid}/ledger`)).status === 404, 'a non-friend cannot read the ledger');

  console.log('Nudges and reminders');
  const n1 = await call(A, `/friends/${fid}/nudge`, { method: 'POST' });
  ok(n1.status === 200 && n1.amount === 800 && n1.emailed === false, 'A nudges B (no email configured)', n1);
  ok((await call(A, `/friends/${fid}/nudge`, { method: 'POST' })).status === 400, 'second nudge same day refused');
  const rb = await call(B, '/reminders');
  ok(rb.nudges.length === 1 && rb.friendsSay[0]?.youOwe === 800, "B's reminders: nudge from Gourav + Gourav's records say 800", rb);
  const ra = await call(A, '/reminders');
  ok(ra.due.length === 1 && ra.due[0].person === 'Rahul' && ra.email === false, "A's reminders: loan due tomorrow", ra.due);
  ok((await call(A, '/reminders/settings', { method: 'PATCH', body: { frequency: 'daily', fromFriends: false } })).settings.frequency === 'daily', 'reminder settings saved');
  ok((await call(A, '/reminders/test', { method: 'POST' })).status === 400, 'test email explains email is not set up');
  ok((await call(null, '/cron/reminders', { method: 'POST' })).status === 401, 'cron without key refused');
  const cron = await call(null, '/cron/reminders', { method: 'POST', headers: { 'x-cron-key': 'test-cron-secret-123' } });
  ok(cron.status === 200 && cron.sent === 0, 'cron with key runs (email off)', cron);

  console.log('Invites and clean-up');
  const inv = await call(A, '/friends', { method: 'POST', body: { email: emailC, alias: 'Chris' } });
  ok(inv.status === 201 && inv.registered === false, 'invite to someone not on Orbit yet', inv);
  const C = (await call(null, '/auth/register', { method: 'POST', body: { name: 'Chris', email: emailC, password: 'secret123' } })).token;
  ok((await call(C, '/friends')).incoming.length === 1, 'invite waiting after they sign up');
  ok((await call(A, '/friends/' + fid, { method: 'PATCH', body: { alias: 'Amit' } })).friendship.alias === 'Amit', 'alias can be changed');
  await call(A, '/friends/' + fid, { method: 'PATCH', body: { alias: 'Rahul' } });
  ok((await call(A, '/auth/me', { method: 'DELETE', body: { password: 'secret123' } })).status === 200, 'A deletes account');
  ok((await call(B, '/friends')).friends.length === 0, 'friendship removed with the account');
} catch (e) {
  failures += 1; console.error('✖ crashed:', e);
} finally {
  try { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); } catch { /* ignore */ }
  srv.kill();
  console.log(`\n${passes} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
}
