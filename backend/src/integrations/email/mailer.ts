import { randomBytes } from 'node:crypto';
import { google, type gmail_v1 } from 'googleapis';
import { env } from '../../config/env.js';
import { logger, maskEmail } from '../../common/logger.js';
import { renderOtp, type Mail } from './templates.js';

export interface MailProvider {
  send(to: string, mail: Mail): Promise<void>;
}
let provider: MailProvider | undefined;
export const setMailProvider = (p: MailProvider | undefined): void => void (provider = p);

const cleanHeader = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();
const encodeWord = (s: string) => `=?UTF-8?B?${Buffer.from(cleanHeader(s), 'utf8').toString('base64')}?=`;
const wrapBase64 = (s: string) =>
  Buffer.from(s, 'utf8')
    .toString('base64')
    .replace(/.{1,76}/g, '$&\r\n')
    .trimEnd();

/** Builds a Base64URL-encoded RFC 2822 multipart/alternative email for the Gmail API. */
export function buildRawEmail(fromEmail: string, fromName: string, to: string, mail: Mail): string {
  const boundary = `ahv_${randomBytes(12).toString('hex')}`;
  const sender = cleanHeader(fromName)
    ? `${encodeWord(fromName)} <${cleanHeader(fromEmail)}>`
    : cleanHeader(fromEmail);
  const message = [
    `From: ${sender}`,
    `To: ${cleanHeader(to)}`,
    `Subject: ${encodeWord(mail.subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(mail.text),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(mail.html),
    '',
    `--${boundary}--`,
    '',
  ].join('\r\n');
  return Buffer.from(message, 'utf8').toString('base64url');
}

function safeGmailError(err: unknown): { status?: number; reason?: string; message: string } {
  const e = err as {
    status?: number;
    code?: number | string;
    message?: string;
    response?: {
      status?: number;
      data?: { error?: string | { message?: string; errors?: { reason?: string }[] } };
    };
  };
  const status = typeof e.status === 'number' ? e.status : e.response?.status;
  const apiError = e.response?.data?.error;
  const reason =
    typeof apiError === 'string'
      ? apiError
      : (apiError?.errors?.[0]?.reason ?? (typeof e.code === 'string' ? e.code : undefined));
  const rawMessage =
    typeof apiError === 'object' && apiError?.message
      ? apiError.message
      : err instanceof Error
        ? err.message
        : 'Unknown Gmail API error';
  return { status, reason, message: rawMessage.slice(0, 200) };
}

export function createGmailProvider(
  gmailClient: Pick<gmail_v1.Gmail, 'users'>,
  sender: { email: string; name: string },
): MailProvider {
  return {
    async send(to, mail) {
      const masked = maskEmail(to);
      logger.info({ to: masked, provider: 'gmail-api' }, 'Gmail API send started');
      const raw = buildRawEmail(sender.email, sender.name, to, mail);
      try {
        const res = await gmailClient.users.messages.send(
          { userId: 'me', requestBody: { raw } },
          { timeout: 15_000 },
        );
        logger.info(
          { to: masked, status: res.status, messageId: res.data.id ?? undefined },
          'Gmail API accepted email',
        );
      } catch (err) {
        const info = safeGmailError(err);
        logger.error(
          { to: masked, status: info.status, reason: info.reason, detail: info.message },
          'Gmail API send failed',
        );
        throw new Error(
          `Gmail API send failed${info.status ? ` (HTTP ${info.status})` : ''}${info.reason ? `: ${info.reason}` : ''}`,
          { cause: err },
        );
      }
    },
  };
}

function localInbox(url: string): MailProvider {
  return {
    async send(to, mail) {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: [{ email: to }],
          subject: mail.subject,
          htmlContent: mail.html,
          textContent: mail.text,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Local dev inbox rejected email (HTTP ${res.status})`);
    },
  };
}

function defaultProvider(): MailProvider {
  const e = env();
  if (e.LOCAL_MAIL_URL && (e.NODE_ENV === 'development' || e.NODE_ENV === 'test')) {
    return localInbox(e.LOCAL_MAIL_URL);
  }
  const oauth2 = new google.auth.OAuth2(e.GMAIL_CLIENT_ID, e.GMAIL_CLIENT_SECRET, e.GMAIL_REDIRECT_URI);
  // Access tokens are fetched and refreshed automatically from the stored offline refresh token.
  oauth2.setCredentials({ refresh_token: e.GMAIL_REFRESH_TOKEN });
  const gmailClient = google.gmail({ version: 'v1', auth: oauth2 });
  return createGmailProvider(gmailClient, { email: e.GMAIL_SENDER_EMAIL, name: e.GMAIL_SENDER_NAME });
}

/** Outside production only listed addresses, or whole domains such as "@demo.test", get email (§13). */
export function mayEmail(to: string): boolean {
  const e = env();
  if (e.NODE_ENV === 'production') return true;
  const address = to.toLowerCase();
  return e.MAIL_ALLOWLIST.some((a) => (a.startsWith('@') ? address.endsWith(a) : address === a));
}

let troubleSince: Date | null = null;
/** True from the first email that could not be sent until one gets through again. */
export const mailTrouble = (): boolean => troubleSince !== null;

export async function sendMail(to: string, mail: Mail): Promise<'sent' | 'blocked'> {
  if (!mayEmail(to)) {
    logger.warn({ to: maskEmail(to) }, 'Email not sent: the address is not in MAIL_ALLOWLIST');
    return 'blocked';
  }
  try {
    await (provider ??= defaultProvider()).send(to, mail);
  } catch (err) {
    // One clear line for whoever watches the logs, and not one for every email that waits.
    if (!troubleSince)
      logger.fatal({ err }, 'EMAIL IS DOWN: sign-in codes and other emails are not being sent');
    troubleSince ??= new Date();
    throw err;
  }
  if (troubleSince) logger.warn({ since: troubleSince }, 'Emails are being sent again');
  troubleSince = null;
  return 'sent';
}
/** Codes are sent directly and never stored or logged (§13). A short fault gets two more tries. */
export async function sendOtp(to: string, name: string, code: string, waitMs = [1000, 3000]) {
  const mail = renderOtp(name, code);
  for (const wait of waitMs) {
    try {
      return await sendMail(to, mail);
    } catch {
      await new Promise((done) => setTimeout(done, wait));
    }
  }
  return sendMail(to, mail);
}
