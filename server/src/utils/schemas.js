import { z } from 'zod';

/** A bare "YYYY-MM-DD" means that calendar day locally; store it at noon so it never slips a day. */
export const localDate = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T12:00:00` : v);

export const dateField = z.preprocess(localDate, z.coerce.date({ invalid_type_error: 'Pick a valid date' }));
export const optionalDate = z.preprocess((v) => (v === '' || v === undefined ? null : localDate(v)), z.coerce.date().nullable()).optional();
export const amountField = z.coerce.number({ invalid_type_error: 'Amount must be a number' }).positive('Amount must be more than 0').max(1e10);
export const personField = z.string().trim().min(1, 'Who was it?').max(60);

export const round2 = (n) => Math.round(Number(n) * 100) / 100;
export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
