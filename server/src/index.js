import { config } from './config.js';
import app, { connectDb } from './app.js';
import { runDue } from './services/recurring.js';
import { runReminders } from './services/reminders.js';
import { aiEnabled } from './services/ai.js';

/** Long-running server for your PC or Render. On Vercel, api/index.js uses app.js directly. */
async function start() {
  try {
    await connectDb();
    console.log(`✔ MongoDB connected (${config.mongoUri.replace(/\/\/.*@/, '//***@')})`);
  } catch (err) {
    console.error(`✖ Could not connect to MongoDB at ${config.mongoUri}`);
    console.error(config.mongoUri.startsWith('mongodb+srv')
      ? '  Check MONGODB_URI (user, password, database name) and that Atlas Network Access allows 0.0.0.0/0.'
      : '  Is MongoDB running? On Windows: open Services and start "MongoDB Server", or run `mongod`.');
    console.error(`  ${err.message}`);
    process.exit(1);
  }
  // Log recurring bills/income that came due while the app was off, then check hourly.
  const tick = () => runDue().then((n) => n && console.log(`↻ Logged ${n} recurring entr${n === 1 ? 'y' : 'ies'}`)).catch((e) => console.warn('[recurring]', e.message));
  // While the server is awake, also send any reminder emails that are due (at most one per person a day).
  const remind = () => runReminders().then((r) => r.sent && console.log(`✉ Sent ${r.sent} reminder email${r.sent === 1 ? '' : 's'}`)).catch((e) => console.warn('[reminders]', e.message));
  tick();
  setInterval(() => { tick(); remind(); }, 60 * 60 * 1000).unref();
  app.listen(config.port, '0.0.0.0', () => {
    console.log(`🚀 Orbit API on http://localhost:${config.port}  (assistant: ${aiEnabled() ? 'Claude' : 'built-in, free'})`);
  });
}

start();
