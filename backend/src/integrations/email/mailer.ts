import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import { logger, maskEmail } from '../../common/logger.js';
import { renderOtp, type Mail } from './templates.js';

export interface MailProvider {
  send(to: string, mail: Mail): Promise<void>;
}
let provider: MailProvider | undefined;
export const setMailProvider = (p: MailProvider): void => void (provider = p);

function smtp(): MailProvider {
  const e = env();
  const transport = nodemailer.createTransport({
    host: e.SMTP_HOST,
    port: e.SMTP_PORT,
    secure: e.SMTP_SECURE,
    auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASS } : undefined,
    connectionTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return { send: async (to, mail) => void (await transport.sendMail({ from: e.MAIL_FROM, to, ...mail })) };
}

/** Outside production only listed addresses, or whole domains such as "@demo.test", get email (§13). */
export function mayEmail(to: string): boolean {
  const e = env();
  if (e.NODE_ENV === 'production') return true;
  const address = to.toLowerCase();
  return e.MAIL_ALLOWLIST.some((a) => (a.startsWith('@') ? address.endsWith(a) : address === a));
}

export async function sendMail(to: string, mail: Mail): Promise<'sent' | 'blocked'> {
  if (!mayEmail(to)) {
    logger.warn({ to: maskEmail(to) }, 'Email not sent: the address is not in MAIL_ALLOWLIST');
    return 'blocked';
  }
  await (provider ??= smtp()).send(to, mail);
  return 'sent';
}
/** Codes are sent directly and never stored or logged (§13). */
export const sendOtp = (to: string, name: string, code: string) => sendMail(to, renderOtp(name, code));
