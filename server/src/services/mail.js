import nodemailer from 'nodemailer';
import { config } from '../config.js';

/**
 * Two free ways to send reminder emails:
 * - Brevo's HTTP API (BREVO_API_KEY): 300 emails a day. Use this on Render, whose free plan blocks SMTP ports.
 * - Plain SMTP (SMTP_USER + SMTP_PASS, Gmail by default): fine when Orbit runs on your own computer.
 * With neither set, emails are skipped and reminders show up in the app only.
 */
const sender = () => config.mailFrom || config.smtp.user;
export const mailEnabled = () => Boolean(sender() && (config.brevoKey || (config.smtp.user && config.smtp.pass)));

let transport;
const smtp = () => {
  transport ||= nodemailer.createTransport({
    host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465,
    auth: { user: config.smtp.user, pass: config.smtp.pass },
    connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 20000,
  });
  return transport;
};

export async function sendMail({ to, toName, subject, html, text }) {
  if (!mailEnabled()) return { sent: false, reason: 'Email is not set up on this Orbit' };
  if (!config.brevoKey) {
    await smtp().sendMail({ from: { name: 'Orbit', address: sender() }, to: toName ? { name: toName, address: to } : to, subject, html, text });
    return { sent: true };
  }
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': config.brevoKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { email: sender(), name: 'Orbit' },
      to: [{ email: to, ...(toName ? { name: toName } : {}) }],
      subject, htmlContent: html, textContent: text,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Email failed (${res.status}): ${body.slice(0, 200)}`);
  }
  return { sent: true };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** A small, clean email layout that reads well in Gmail light and dark. */
export function layout({ title, intro, sections = [], cta }) {
  const block = (s) => `
    <tr><td style="padding:18px 0 6px;font:600 13px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;color:#6b7280;text-transform:uppercase;letter-spacing:.06em">${esc(s.heading)}</td></tr>
    ${s.rows.map((r) => `<tr><td style="padding:10px 14px;border-radius:12px;background:#f5f3ff;font:15px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;color:#111827">
      <table width="100%" cellspacing="0" cellpadding="0"><tr>
        <td>${esc(r.label)}${r.sub ? `<div style="font-size:12px;color:#6b7280">${esc(r.sub)}</div>` : ''}</td>
        <td align="right" style="font-weight:700;white-space:nowrap;color:${r.tone === 'in' ? '#059669' : r.tone === 'out' ? '#e11d48' : '#111827'}">${esc(r.value)}</td>
      </tr></table></td></tr><tr><td style="height:6px"></td></tr>`).join('')}`;
  const html = `<!doctype html><html><body style="margin:0;background:#f8fafc;padding:24px 12px">
  <table width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:20px;padding:24px;border:1px solid #ede9fe">
    <tr><td style="font:700 20px/1.3 -apple-system,Segoe UI,Roboto,sans-serif;color:#7c3aed">● Orbit</td></tr>
    <tr><td style="padding-top:14px;font:700 22px/1.3 -apple-system,Segoe UI,Roboto,sans-serif;color:#111827">${esc(title)}</td></tr>
    <tr><td style="padding-top:8px;font:15px/1.55 -apple-system,Segoe UI,Roboto,sans-serif;color:#374151">${esc(intro)}</td></tr>
    ${sections.filter((s) => s.rows.length).map(block).join('')}
    ${cta ? `<tr><td style="padding-top:20px"><a href="${esc(cta.href)}" style="display:inline-block;background:#7c3aed;color:#fff;text-decoration:none;font:600 15px -apple-system,Segoe UI,Roboto,sans-serif;padding:12px 20px;border-radius:12px">${esc(cta.label)}</a></td></tr>` : ''}
    <tr><td style="padding-top:22px;font:12px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#9ca3af">You can change or turn off these reminders in Orbit → Settings.</td></tr>
  </table></body></html>`;
  const text = [title, '', intro, ...sections.filter((s) => s.rows.length).flatMap((s) => ['', s.heading.toUpperCase(), ...s.rows.map((r) => `- ${r.label}${r.sub ? ` (${r.sub})` : ''}: ${r.value}`)]), cta ? `\n${cta.label}: ${cta.href}` : ''].join('\n');
  return { html, text };
}
