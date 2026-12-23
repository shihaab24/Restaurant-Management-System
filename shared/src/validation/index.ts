import { z } from 'zod';

export const objectId = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid id');
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));
export const text = (max: number, what = 'This') =>
  z.string().trim().min(1, `${what} cannot be empty`).max(max, `Use ${max} characters or fewer`);
export const optionalText = (max: number) =>
  z.string().trim().max(max, `Use ${max} characters or fewer`).default('');
export const reason = z.string().trim().min(3, 'Give a short reason').max(200, 'Use 200 characters or fewer');
export const tableLabel = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{1,6}$/, 'Use 1 to 6 letters or numbers, for example T03');
export const paise = z.number().int().min(0).max(100_000_00, 'The highest price is ₹1,00,000');
export const quantity = z.number().int().min(1).max(99);
export const businessDate = z.iso.date();
export const otpCode = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code');
export const httpsUrl = z
  .string()
  .trim()
  .max(2000)
  .pipe(z.url({ protocol: /^https$/, error: 'Use a link that starts with https://' }));
/** 15-character GSTIN with its published check digit. */
export function isGstin(v: string): boolean {
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v)) return false;
  const set = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = set.indexOf(v[i]!) * (i % 2 ? 2 : 1);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return set[(36 - (sum % 36)) % 36] === v[14];
}
export const gstin = z.string().trim().toUpperCase().refine(isGstin, 'That is not a valid GSTIN');
export const fssai = z
  .string()
  .trim()
  .regex(/^\d{14}$/, 'An FSSAI licence number has 14 digits');
