import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { SignJWT, decodeJwt } from 'jose';
import { io as connect } from 'socket.io-client';
import { beforeAll, describe, expect, it } from 'vitest';
import { setClock } from '../src/common/clock.js';
import { env, loadEnv } from '../src/config/env.js';
import { AuditLog } from '../src/modules/audit/audit.js';
import { AuthSession, OtpChallenge } from '../src/modules/auth/auth.models.js';
import { attachSockets } from '../src/realtime/socket.js';
import {
  ORIGIN,
  app,
  client,
  cookieOf,
  emailedCode,
  http,
  makeOutlet,
  makeUser,
  outbox,
  signIn,
  until,
  useDatabase,
  type TestOutlet,
} from './harness.js';

useDatabase();
let outlet: TestOutlet;
beforeAll(async () => {
  outlet = await makeOutlet();
});
const verify = (email: string, code: string) => http.post('/api/v1/auth/otp/verify').send({ email, code });
const request = (email: string) => http.post('/api/v1/auth/otp/request').send({ email });
const refresh = (cookie: string, origin = ORIGIN) =>
  http.post('/api/v1/auth/refresh').set('Cookie', cookie).set('Origin', origin);
const me = (token: string) => http.get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);
const later = (ms: number) => setClock(() => new Date(Date.now() + ms));
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

describe('one-time codes (§12)', () => {
  it('answers the same for unknown emails and never stores the code', async () => {
    const u = await makeUser('waiter', outlet);
    const known = await request(u.email).expect(200);
    const unknown = await request('nobody@demo.test').expect(200);
    expect(known.body).toEqual(unknown.body);
    const code = await emailedCode(u.email);
    expect(JSON.stringify(await OtpChallenge.find().lean())).not.toContain(code);
    expect(outbox.some((m) => m.to === 'nobody@demo.test')).toBe(false);
  });
  it('works once', async () => {
    const u = await makeUser('waiter', outlet);
    await request(u.email);
    const code = await emailedCode(u.email);
    const both = await Promise.all([verify(u.email, code), verify(u.email, code)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 401]);
    await verify(u.email, code).expect(401);
  });
  it('expires after 5 minutes', async () => {
    const u = await makeUser('waiter', outlet);
    await request(u.email);
    const code = await emailedCode(u.email);
    later(5 * 60_000 + 1000);
    await verify(u.email, code).expect(401);
  });
  it('allows 5 attempts', async () => {
    const u = await makeUser('waiter', outlet);
    await request(u.email);
    const code = await emailedCode(u.email);
    for (let i = 0; i < 5; i++) await verify(u.email, wrong(code)).expect(401);
    await verify(u.email, code).expect(401);
  });
  it('waits 60 seconds, then a new code cancels the old one', async () => {
    const u = await makeUser('waiter', outlet);
    await request(u.email).expect(200);
    const old = await emailedCode(u.email);
    await request(u.email).expect(429);
    later(61_000);
    const mark = outbox.length;
    await request(u.email).expect(200);
    const fresh = await emailedCode(u.email, mark);
    if (fresh !== old) await verify(u.email, old).expect(401);
    await verify(u.email, fresh).expect(200);
  });
  it('allows 5 an hour and 10 a day, even in a burst', async () => {
    const email = 'limits@demo.test';
    const burst = await Promise.all(Array.from({ length: 6 }, () => request(email)));
    expect(burst.filter((r) => r.status === 200)).toHaveLength(1);
    let sent = 1;
    for (let minute = 2; minute <= 14; minute += 2) {
      later(minute * 60_000);
      if ((await request(email)).status === 200) sent++;
    }
    expect(sent).toBe(5);
    for (let hour = 2; hour < 12; hour++) {
      later(hour * 3_600_000);
      if ((await request(email)).status === 200) sent++;
    }
    expect(sent).toBe(10);
  });
});

describe('access tokens', () => {
  const sign = (
    claims: { sub: string; sid: string },
    change: { alg?: string; secret?: string; exp?: number; iss?: string; kid?: string } = {},
  ) =>
    new SignJWT({ sid: claims.sid })
      .setProtectedHeader({ alg: change.alg ?? 'HS256', kid: change.kid ?? env().JWT_ACTIVE_KID })
      .setSubject(claims.sub)
      .setIssuer(change.iss ?? env().JWT_ISSUER)
      .setAudience(env().JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(change.exp ?? Math.floor(Date.now() / 1000) + 600)
      .sign(Buffer.from(change.secret ?? env().JWT_SECRET, 'base64url'));

  it('holds only identity claims and is refused when expired, altered or wrongly signed', async () => {
    const u = await makeUser('waiter', outlet);
    const { token } = await signIn(u.email);
    await me(token).expect(200);
    const claims = decodeJwt(token) as { sub: string; sid: string };
    expect(Object.keys(claims).sort()).toEqual(['aud', 'exp', 'iat', 'iss', 'sid', 'sub']);
    await me(await sign(claims)).expect(200);
    const [h, , s] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...claims, sub: '0'.repeat(24) })).toString('base64url');
    const none = Buffer.from('{"alg":"none"}').toString('base64url');
    for (const t of [
      `${h}.${forged}.${s}`,
      `${none}.${token.split('.')[1]}.`,
      await sign(claims, { alg: 'HS512' }),
      await sign(claims, { secret: env().OTP_HMAC_SECRET }),
      await sign(claims, { exp: Math.floor(Date.now() / 1000) - 5 }),
      await sign(claims, { iss: 'someone-else' }),
      await sign(claims, { kid: 'unknown' }),
    ])
      await me(t).expect(401);
    later(16 * 60_000);
    await me(token).expect(401);
  });
});

describe('refresh tokens', () => {
  it('rotates, keeps only hashes, and sets a locked-down cookie', async () => {
    const u = await makeUser('waiter', outlet);
    const { cookie } = await signIn(u.email);
    const r = await refresh(cookie).expect(200);
    const header = (r.headers['set-cookie'] as unknown as string[])[0]!;
    expect(header).toMatch(/HttpOnly/);
    expect(header).toMatch(/SameSite=Strict/);
    expect(header).toMatch(/Path=\/api\/v1\/auth/);
    expect(cookieOf(r)).not.toBe(cookie);
    expect(JSON.stringify(await AuthSession.find().lean())).not.toContain(cookie.split('.')[1]);
  });
  it('lets a lost response be retried', async () => {
    const u = await makeUser('waiter', outlet);
    const { cookie } = await signIn(u.email);
    await refresh(cookie).expect(200); // the reply never arrives
    const again = await refresh(cookie).expect(200);
    await refresh(cookieOf(again)).expect(200);
  });
  it('treats a replaced token as stolen and ends the session', async () => {
    const u = await makeUser('waiter', outlet);
    const first = await signIn(u.email);
    const second = await refresh(first.cookie).expect(200);
    const third = await refresh(cookieOf(second)).expect(200);
    await refresh(first.cookie).expect(401);
    await refresh(cookieOf(third)).expect(401);
    await me(third.body.accessToken).expect(401);
    expect(await AuditLog.countDocuments({ action: 'auth.refresh_token_reused' })).toBe(1);
  });
  it('accepts only our own pages', async () => {
    const u = await makeUser('waiter', outlet);
    const { cookie } = await signIn(u.email);
    await refresh(cookie, 'https://evil.example').expect(403);
    await http.post('/api/v1/auth/refresh').set('Cookie', cookie).expect(403);
    await http
      .post('/api/v1/auth/logout')
      .set('Cookie', cookie)
      .set('Origin', 'https://evil.example')
      .expect(403);
    await refresh(cookie).expect(200);
  });
});

describe('ending access', () => {
  it('sign out stops this device only; sign out everywhere stops all', async () => {
    const u = await makeUser('waiter', outlet);
    const phone = await signIn(u.email);
    later(61_000);
    const tablet = await signIn(u.email);
    await http.post('/api/v1/auth/logout').set('Cookie', phone.cookie).set('Origin', ORIGIN).expect(200);
    await me(phone.token).expect(401);
    await me(tablet.token).expect(200);
    await http.post('/api/v1/auth/logout-all').set('Authorization', `Bearer ${tablet.token}`).expect(200);
    await me(tablet.token).expect(401);
    await refresh(tablet.cookie).expect(401);
  });
  it('deactivation works on the next request with a valid token, and closes live connections', async () => {
    const server = createServer(app);
    const io = attachSockets(server);
    await new Promise<void>((r) => server.listen(0, r));
    const url = `http://localhost:${(server.address() as AddressInfo).port}`;
    const open = (token: string) =>
      connect(url, { path: '/api/v1/live', auth: { token }, transports: ['websocket'], reconnection: false });
    try {
      const admin = await client('admin', outlet);
      const waiter = await client('waiter', outlet);
      const socket = open(waiter.token);
      await until(() => socket.connected);
      await admin.post(`/staff/${waiter.membershipId}/deactivate`).expect(200);
      await waiter.get('/tables').expect(401);
      await until(() => !socket.connected);
      await request(waiter.email); // same answer, no email
      const refused = open(waiter.token);
      await until(() => new Promise((r) => refused.once('connect_error', () => r(true))));

      const other = await client('cashier', outlet);
      const live = open(other.token);
      await until(() => live.connected);
      await http.post('/api/v1/auth/logout').set('Cookie', other.cookie).set('Origin', ORIGIN).expect(200);
      await until(() => !live.connected);
    } finally {
      await io.close();
    }
  });
});

describe('settings', () => {
  it('stops with a clear message that names what is missing', () => {
    expect(() => loadEnv({})).toThrow(/MONGODB_URI[\s\S]*JWT_SECRET[\s\S]*npm run secrets/);
  });
  it('refuses placeholders and http in production', () => {
    const s = Buffer.alloc(32, 1).toString('base64url');
    const t = Buffer.alloc(32, 2).toString('base64url');
    const base = {
      NODE_ENV: 'production',
      MONGODB_URI: 'mongodb://x',
      APP_ORIGIN: 'http://x',
      JWT_SECRET: s,
      OTP_HMAC_SECRET: t,
      GMAIL_SENDER_EMAIL: 'a@b.c',
    };
    expect(() => loadEnv(base)).toThrow(
      /IMAGEKIT_PRIVATE_KEY[\s\S]*GMAIL_CLIENT_ID[\s\S]*GMAIL_CLIENT_SECRET[\s\S]*GMAIL_REFRESH_TOKEN[\s\S]*https/,
    );
    expect(() =>
      loadEnv({
        ...base,
        APP_ORIGIN: 'https://x',
        IMAGEKIT_PRIVATE_KEY: 'ik-key',
        IMAGEKIT_URL_ENDPOINT: 'https://ik.imagekit.io/demo',
        GMAIL_CLIENT_ID: 'cid',
        GMAIL_CLIENT_SECRET: 'csec',
        GMAIL_REFRESH_TOKEN: 'rtok',
        LOCAL_MAIL_URL: 'http://127.0.0.1:8025/v3/smtp/email',
      }),
    ).toThrow(/LOCAL_MAIL_URL/);
    expect(() => loadEnv({ ...base, OTP_HMAC_SECRET: s })).toThrow(/different/);
  });
});

describe('Gmail API email delivery', () => {
  it('encodes an RFC 2822 message in Base64URL and sends it via the Gmail client', async () => {
    const { buildRawEmail, createGmailProvider } = await import('../src/integrations/email/mailer.js');
    const calls: {
      params: { userId?: string; requestBody?: { raw?: string } };
      opts?: { timeout?: number };
    }[] = [];
    const fakeGmail = {
      users: {
        messages: {
          send: (
            params: { userId?: string; requestBody?: { raw?: string } },
            opts?: { timeout?: number },
          ) => {
            calls.push({ params, opts });
            return Promise.resolve({ status: 200, data: { id: 'msg-123' } });
          },
        },
      },
    };
    const p = createGmailProvider(fakeGmail as never, {
      email: 'sender@gmail.com',
      name: 'Ahwanam Restaurant',
    });
    await p.send('guest@demo.test', {
      subject: 'Your Ahvanam sign-in code',
      text: 'Hello 123456',
      html: '<p>Hello 123456</p>',
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.params.userId).toBe('me');
    expect(calls[0]!.opts?.timeout).toBe(15_000);
    const decoded = Buffer.from(calls[0]!.params.requestBody!.raw!, 'base64url').toString('utf8');
    expect(decoded).toContain('<sender@gmail.com>');
    expect(decoded).toContain('To: guest@demo.test');
    expect(decoded).toContain('MIME-Version: 1.0');
    expect(decoded).toContain('Content-Type: multipart/alternative;');
    expect(decoded).toContain(Buffer.from('Hello 123456', 'utf8').toString('base64'));
    expect(decoded).toContain(Buffer.from('<p>Hello 123456</p>', 'utf8').toString('base64'));
    // Header helper itself produces valid Base64URL without +, /, or = padding.
    const raw = buildRawEmail('a@b.c', 'Test\r\nInjected', 'x@y.z', {
      subject: 'Subj\r\nInjected',
      text: 'hi',
      html: '<p>hi</p>',
    });
    expect(raw).not.toMatch(/[+/=]/);
    const sanitized = Buffer.from(raw, 'base64url').toString('utf8');
    expect(sanitized).not.toContain('\r\nInjected');
  });

  it('refreshes an expired access token automatically using the refresh token', async () => {
    const { google } = await import('googleapis');
    let refreshed = false;
    class TestOAuth2 extends google.auth.OAuth2 {
      protected override refreshTokenNoCache(refreshToken?: string | null) {
        refreshed = refreshToken === 'valid-refresh-token';
        return Promise.resolve({
          tokens: {
            access_token: 'fresh-access-token',
            refresh_token: 'valid-refresh-token',
            expiry_date: Date.now() + 3_600_000,
          },
          res: null,
        });
      }
    }
    const oauth2 = new TestOAuth2('cid', 'csec', 'http://localhost:3000/oauth2callback');
    oauth2.setCredentials({
      access_token: 'expired-token',
      refresh_token: 'valid-refresh-token',
      expiry_date: Date.now() - 60_000,
    });
    const headers = await oauth2.getRequestHeaders(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    );
    expect(refreshed).toBe(true);
    expect(headers.get('authorization')).toBe('Bearer fresh-access-token');
  });

  it('handles Gmail API errors safely without exposing credentials or OTPs', async () => {
    const { createGmailProvider } = await import('../src/integrations/email/mailer.js');
    const fakeGmail = {
      users: {
        messages: {
          send: () =>
            Promise.reject(
              Object.assign(new Error('Request had insufficient authentication scopes.'), {
                response: {
                  status: 403,
                  data: {
                    error: {
                      message: 'Request had insufficient authentication scopes.',
                      errors: [{ reason: 'insufficientPermissions' }],
                    },
                  },
                },
              }),
            ),
        },
      },
    };
    const p = createGmailProvider(fakeGmail as never, { email: 'sender@gmail.com', name: 'Ahwanam' });
    await expect(
      p.send('guest@demo.test', {
        subject: 'Your Ahvanam sign-in code',
        text: 'Code 654321',
        html: '<p>Code 654321</p>',
      }),
    ).rejects.toThrow(/\(HTTP 403\): insufficientPermissions/);
  });
});
