import { z } from 'zod';

export const objectId = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid id');
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));

/** Characters nobody can see. Zero-width joiners stay out of this list because Telugu spelling needs them. */
const INVISIBLE =
  /(?!\s)\p{Cc}|[\u00AD\u115F\u1160\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0]/gu;
const JOINERS = /[\u200C\u200D]/g;
/** Tidies typed text: no invisible characters, and one plain space where several were typed. */
export function cleanText(v: string): string {
  const s = v.normalize('NFC').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
  return s.replace(JOINERS, '') ? s : '';
}
/** The same for longer text, where line breaks mean something. */
const cleanLines = (v: string): string =>
  v
    .split(/\r\n?|\n/)
    .map(cleanText)
    .join('\n')
    .trim();
/** Two names with the same key are the same name to a person: 'Dum  Biryani' and 'dum biryani'. */
export const nameKey = (v: string): string => cleanText(v).replace(JOINERS, '').toLowerCase();

export const text = (max: number, what = 'This') =>
  z
    .string()
    .overwrite(cleanText)
    .min(1, `${what} cannot be empty`)
    .max(max, `Use ${max} characters or fewer`);
export const optionalText = (max: number) =>
  z.string().overwrite(cleanLines).max(max, `Use ${max} characters or fewer`).default('');
export const reason = z
  .string()
  .overwrite(cleanText)
  .min(3, 'Give a short reason')
  .max(200, 'Use 200 characters or fewer');
/** A name that is printed on bills or shown to guests, so it needs real letters. */
export const properName = (max: number, what: string) =>
  text(max, what).refine((v) => new Set(v.match(/\p{L}/gu) ?? []).size >= 2, `${what} needs letters in it`);
/** Indian postal address, on one line, with its PIN code. */
export const postalAddress = z
  .string()
  .overwrite(cleanLines)
  .min(1, 'Address cannot be empty')
  .max(240, 'Use 240 characters or fewer')
  .refine((v) => (v.match(/\p{L}/gu) ?? []).length >= 5, 'Enter the full address: building, street and town')
  .refine((v) => /(^|\D)[1-9]\d{2} ?\d{3}(?!\d)/.test(v), 'Include the 6-digit PIN code in the address');
export const optionalPhone = z
  .string()
  .overwrite(cleanText)
  .max(20, 'Use 20 characters or fewer')
  .refine((v) => {
    if (!v) return true;
    const digits = v.replace(/\D/g, '');
    return /^\+?[\d ()-]+$/.test(v) && digits.length >= 8 && digits.length <= 13 && !/^(\d)\1+$/.test(digits);
  }, 'Enter a phone number, for example +91 98480 12345')
  .default('');

export const tableLabel = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{1,6}$/, 'Use 1 to 6 letters or numbers, for example T03');
export const paise = z.number().int().min(0).max(100_000_00, 'The highest price is ₹1,00,000');
export const quantity = z.number().int().min(1).max(99);
export const businessDate = z.iso.date();
export const otpCode = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code');
export const MAX_LINK = 5000;
export const httpsUrl = z
  .string()
  .trim()
  .max(MAX_LINK, `Use a link of ${MAX_LINK} characters or fewer`)
  .pipe(z.url({ protocol: /^https$/, error: 'Use a link that starts with https://' }));
/**
 * The picture's own address, taken out of what people copy. "Copy link address" in Google and Bing image search
 * gives a page of the search engine that has the real address inside it.
 */
export function pictureAddress(text: string): string {
  const v = text.trim().replace(/^["'<]+|["'>]+$/g, '');
  const inner =
    /^https?:\/\/(?:www\.)?google\.[a-z.]+\/imgres\?(?:[^#]*&)?imgurl=(https[^&#]+)/i.exec(v) ??
    /^https?:\/\/(?:www\.)?bing\.com\/images\/[^?]*\?(?:[^#]*&)?mediaurl=(https[^&#]+)/i.exec(v);
  try {
    return inner ? decodeURIComponent(inner[1]!) : v;
  } catch {
    return v;
  }
}
/** GST state and territory codes: 01 to 38, 97 (other territory) and 99 (centre). */
const isGstState = (code: number) => (code >= 1 && code <= 38) || code === 97 || code === 99;
/** Numbers are often copied from a certificate with spaces or dashes in them. */
export const compact = (v: string): string => cleanText(v).replace(/[\s-]/g, '').toUpperCase();
/**
 * 15-character GSTIN: state code, PAN, entity number, Z and the published check character.
 * The fourth letter of a PAN names the kind of holder, and its number never is 0000.
 */
export function isGstin(v: string): boolean {
  if (!/^\d{2}[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v)) return false;
  if (!isGstState(Number(v.slice(0, 2))) || v.slice(7, 11) === '0000') return false;
  const set = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = set.indexOf(v[i]!) * (i % 2 ? 2 : 1);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return set[(36 - (sum % 36)) % 36] === v[14];
}
export const gstin = z
  .string()
  .overwrite(compact)
  .refine(isGstin, 'That is not a valid GSTIN. It looks like 37AAPFU0939F1ZU');
export const fssai = z
  .string()
  .overwrite(compact)
  .regex(/^\d{14}$/, 'An FSSAI licence number has 14 digits')
  .refine(
    (v) => /^[12]/.test(v) && !/^(\d)\1+$/.test(v) && !/^\d0+$/.test(v),
    'An FSSAI number starts with 1 (licence) or 2 (registration)',
  );
/** GST slabs that have been in force in India, in basis points. The accountant confirms which one applies. */
export const GST_RATES_BP = [0, 500, 1200, 1800, 2800, 4000] as const;
