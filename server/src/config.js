import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const config = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/orbit',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  // Set ALLOW_SIGNUPS=false once your own account exists, so strangers can't sign up on a public site.
  allowSignups: !/^(false|0|no|off)$/i.test(process.env.ALLOW_SIGNUPS || 'true'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  uploadDir: path.resolve(root, process.env.UPLOAD_DIR || 'uploads'),
  maxUploadBytes: (Number(process.env.MAX_UPLOAD_MB) || 10) * 1024 * 1024,
  clientOrigin: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()),
  isProd: process.env.NODE_ENV === 'production',
  // Payment reminder emails (free Brevo account). Leave empty to keep reminders in the app only.
  brevoKey: process.env.BREVO_API_KEY || '',
  mailFrom: process.env.MAIL_FROM || '',
  smtp: {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT) || 465,
    user: process.env.SMTP_USER || '',
    pass: (process.env.SMTP_PASS || '').replace(/\s+/g, ''), // Gmail shows app passwords with spaces
  },
  // Public address of the app, used for links in emails. Render and Vercel provide it themselves.
  appUrl: (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) || 'http://localhost:5173').replace(/\/$/, ''),
  // Shared secret for the daily run (Vercel Cron, or the GitHub Actions job on Render).
  cronSecret: process.env.CRON_SECRET || '',
  root,
};

if (config.isProd && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16)) {
  console.error('✖ JWT_SECRET must be set to a long random string in production.');
  if (process.env.VERCEL) throw new Error('JWT_SECRET must be set to a long random string (Vercel > Settings > Environment Variables).');
  process.exit(1);
}
