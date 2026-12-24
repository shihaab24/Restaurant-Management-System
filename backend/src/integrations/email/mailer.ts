import { env } from '../../config/env.js';
import { logger, maskEmail } from '../../common/logger.js';
import { renderOtp, type Mail } from './templates.js';

export interface MailProvider {
  send(to: string, mail: Mail): Promise<void>;
}
let provider: MailProvider | undefined;
export const setMailProvider = (p: MailProvider | undefined): void => void (provider = p);

const DEFAULT_BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

function brevo(): MailProvider {
  const e = env();
  return {
    async send(to, mail) {
      const url = e.BREVO_API_URL || DEFAULT_BREVO_API_URL;
      let res: Response;
      try {
        res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'api-key': e.BREVO_API_KEY,
          },
          body: JSON.stringify({
            sender: { email: e.BREVO_SENDER_EMAIL, name: e.BREVO_SENDER_NAME },
            to: [{ email: to }],
            subject: mail.subject,
            htmlContent: mail.html,
            textContent: mail.text,
          }),
          signal: AbortSignal.timeout(15_000),
        });
      } catch (err) {
        logger.error(
          { error: err instanceof Error ? err.message : 'network error', to: maskEmail(to) },
          'Brevo email request failed',
        );
        throw new Error('Failed to send email via Brevo', { cause: err });
      }
      if (!res.ok) {
        const raw = await res.text().catch(() => '');
        let detail = `HTTP ${res.status}`;
        try {
          const parsed = JSON.parse(raw) as { code?: unknown; message?: unknown };
          const parts = [parsed.code, parsed.message].filter(
            (v): v is string => typeof v === 'string' && v.length > 0,
          );
          if (parts.length) detail = `${detail}: ${parts.join(' - ')}`;
        } catch {
          if (raw) detail = `${detail}: ${raw.slice(0, 200)}`;
        }
        logger.error({ status: res.status, detail, to: maskEmail(to) }, 'Brevo email API rejected request');
        throw new Error(`Brevo email API error (${detail})`);
      }
    },
  };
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
  await (provider ??= brevo()).send(to, mail);
  return 'sent';
}
/** Codes are sent directly and never stored or logged (§13). */
export const sendOtp = (to: string, name: string, code: string) => sendMail(to, renderOtp(name, code));
