const BASE = import.meta.env.VITE_API_BASE || '/api';
const TOKEN_KEY = 'orbit-token';

export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
export const setToken = (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } };

export class ApiError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}

const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

export function qs(params = {}) {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return;
    p.set(k, Array.isArray(v) ? v.join(',') : String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : '';
}

export async function api(path, { method = 'GET', body, form, signal } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }

  let res;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: payload, signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError(0, /^(localhost|127\.)/.test(location.hostname)
      ? "Can't reach the Orbit server. Is it running on port 5000?"
      : "Can't reach Orbit right now. Check your internet, then try again in a moment.");
  }
  const type = res.headers.get('content-type') || '';
  const data = type.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    if (res.status === 401 && token) window.dispatchEvent(new Event('orbit:unauthorized'));
    throw new ApiError(res.status, data?.message || `Request failed (${res.status})`, data?.details);
  }
  return data;
}

/** URL for an invoice file that works directly in <img>/<iframe>. */
export const fileUrl = (expenseId, attId, download = false) =>
  `${BASE}/expenses/${expenseId}/attachments/${attId}${qs({ token: getToken(), download: download ? 1 : undefined })}`;

export const exportUrl = (filters) => `${BASE}/expenses/export.csv${qs({ ...filters, token: getToken() })}`;

export { tz };
