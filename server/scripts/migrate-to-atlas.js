/**
 * Copies everything from your local Orbit database to MongoDB Atlas (or any other MongoDB),
 * including invoice files saved in server/uploads. Nothing is deleted or overwritten:
 * documents that already exist in the target are skipped, so it's safe to run again.
 *
 *   cd server
 *   node scripts/migrate-to-atlas.js "mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/orbit"
 *
 * The source is MONGODB_URI from server/.env (default mongodb://localhost:27017/orbit).
 * Run it BEFORE you sign up on the hosted site, so your account keeps the same login.
 */
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { config } from '../src/config.js';

const { MongoClient, GridFSBucket } = mongoose.mongo;

const target = process.argv[2];
if (!target || !/^mongodb(\+srv)?:\/\//.test(target)) {
  console.error('Usage: node scripts/migrate-to-atlas.js "mongodb+srv://USER:PASSWORD@HOST/orbit"');
  process.exit(1);
}
const source = config.mongoUri;
if (source === target) { console.error('Source and target are the same database.'); process.exit(1); }
const hide = (u) => u.replace(/\/\/[^@]*@/, '//***@');

const mime = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.heic': 'image/heic', '.pdf': 'application/pdf' };

const from = new MongoClient(source, { serverSelectionTimeoutMS: 8000 });
const to = new MongoClient(target, { serverSelectionTimeoutMS: 20000 });
try {
  await from.connect();
  console.log(`✔ Source: ${hide(source)}`);
  try { await to.connect(); } catch (e) {
    throw new Error(`Couldn't reach the target database (${e.message}).\n  Check the password in the link, that Atlas Network Access allows 0.0.0.0/0, and try a phone hotspot if campus Wi-Fi blocks it.`);
  }
  console.log(`✔ Target: ${hide(target)}`);
  const src = from.db();
  const dst = to.db();
  if (!/\/[^/?]+(\?|$)/.test(target.replace(/^mongodb(\+srv)?:\/\/[^/]+/, ''))) console.warn('! The target link has no database name; data goes to "test". Add /orbit before the "?" to match the server.');

  // Accounts with the same email but a different id would leave data without an owner.
  const localUsers = await src.collection('users').find({}, { projection: { email: 1 } }).toArray();
  for (const u of localUsers) {
    const there = await dst.collection('users').findOne({ email: u.email });
    if (there && String(there._id) !== String(u._id)) {
      throw new Error(`${u.email} already has a different account on the target. Delete that account on the website (Settings > Delete account) or use another email, then run this again.`);
    }
  }

  const collections = (await src.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name).filter((n) => !n.startsWith('system.'));
  for (const name of collections) {
    const docs = await src.collection(name).find().toArray();
    if (!docs.length) continue;
    const ids = new Set((await dst.collection(name).find({ _id: { $in: docs.map((d) => d._id) } }, { projection: { _id: 1 } }).toArray()).map((d) => String(d._id)));
    const fresh = docs.filter((d) => !ids.has(String(d._id)));
    for (let i = 0; i < fresh.length; i += 500) await dst.collection(name).insertMany(fresh.slice(i, i + 500), { ordered: false });
    console.log(`  ${name.padEnd(18)} ${fresh.length} copied${ids.size ? `, ${ids.size} already there` : ''}`);
  }

  // Invoice files still on disk from older versions go into the database's "invoices" bucket.
  const bucket = new GridFSBucket(dst, { bucketName: 'invoices' });
  const expenses = await src.collection('expenses').find({ 'attachments.0': { $exists: true } }, { projection: { attachments: 1 } }).toArray();
  let moved = 0; let missing = 0; let present = 0;
  for (const a of expenses.flatMap((e) => e.attachments)) {
    const name = path.basename(a.filename);
    if (await dst.collection('invoices.files').findOne({ filename: name }, { projection: { _id: 1 } })) { present++; continue; }
    const file = path.join(config.uploadDir, name);
    if (!fs.existsSync(file)) { missing++; continue; }
    await new Promise((resolve, reject) => {
      fs.createReadStream(file).pipe(bucket.openUploadStream(name, { metadata: { mimeType: a.mimeType || mime[path.extname(name).toLowerCase()] } }))
        .on('error', reject).on('finish', resolve);
    });
    moved++;
  }
  console.log(`  invoice files      ${moved} uploaded${present ? `, ${present} already there` : ''}${missing ? `, ${missing} missing on disk (skipped)` : ''}`);
  console.log('\n✔ Done. Your local database was not changed.');
} catch (e) {
  console.error(`\n✖ ${e.message}`);
  process.exitCode = 1;
} finally {
  await Promise.allSettled([from.close(), to.close()]);
}
