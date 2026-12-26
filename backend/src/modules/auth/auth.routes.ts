import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { api, formatWait } from '@ahvanam/shared';
import { env } from '../../config/env.js';
import { AppError } from '../../common/errors.js';
import { createRoutes } from '../../common/http.js';
import { REFRESH_DAYS, authService, type Tokens } from './auth.service.js';

const COOKIE = 'ahv_refresh';
const PATH = '/api/v1/auth';
const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  // Browsers refuse Secure cookies on plain http, which is used only on a developer's own computer.
  secure: env().APP_ORIGIN.every((o) => o.startsWith('https://')),
  sameSite: 'strict',
  path: PATH,
});
const refreshCookie = (req: Request) => (req.cookies as Record<string, string> | undefined)?.[COOKIE];
function reply(res: Response, t: Tokens) {
  res.cookie(COOKIE, t.refreshToken, { ...cookieOptions(), maxAge: REFRESH_DAYS * 86_400_000 });
  return { accessToken: t.accessToken, expiresInSeconds: authService.accessSeconds };
}

const perIp = (limit: number): RequestHandler =>
  rateLimit({
    windowMs: 15 * 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => env().NODE_ENV === 'test' && !process.env.TEST_RATE_LIMITS,
    handler: (req) => {
      const reset = (req as Request & { rateLimit?: { resetTime?: Date } }).rateLimit?.resetTime;
      const seconds = Math.max(1, Math.ceil(((reset?.getTime() ?? Date.now()) - Date.now()) / 1000));
      throw new AppError(
        429,
        'TOO_MANY_REQUESTS',
        `Too many attempts from this network. Try again in ${formatWait(seconds)}.`,
        { resendInSeconds: seconds },
      );
    },
  });
/** The cookie is sent by the browser on its own, so only our own pages may use it (§12, CSRF). */
const sameOrigin: RequestHandler = (req, _res, next) => {
  if (!env().APP_ORIGIN.includes(req.headers.origin ?? ''))
    throw new AppError(403, 'BAD_ORIGIN', 'This request did not come from the application');
  next();
};

const r = createRoutes(PATH);
export const authRoutes = r.router;

r.open(
  {
    method: 'post',
    path: '/otp/request',
    summary: 'Email a sign-in code',
    body: api.otpRequest,
    response: api.otpRequested,
    before: [perIp(30)],
  },
  (c) => authService.requestOtp(c.body.email),
);
r.open(
  {
    method: 'get',
    path: '/email-status',
    summary: 'Are sign-in emails being sent?',
    response: api.emailStatus,
  },
  () => Promise.resolve(authService.emailStatus()),
);
r.open(
  {
    method: 'post',
    path: '/otp/verify',
    summary: 'Sign in with the code',
    body: api.otpVerify,
    response: api.accessToken,
    before: [perIp(60)],
  },
  async (c) =>
    reply(
      c.res,
      await authService.verifyOtp(
        c.body.email,
        c.body.code,
        (c.req.headers['user-agent'] ?? '').slice(0, 200),
      ),
    ),
);
r.open(
  {
    method: 'post',
    path: '/refresh',
    summary: 'Get a new access token',
    response: api.accessToken,
    before: [sameOrigin],
  },
  async (c) => {
    try {
      return reply(c.res, await authService.refresh(refreshCookie(c.req)));
    } catch (e) {
      if (e instanceof AppError && e.status === 401) c.res.clearCookie(COOKIE, cookieOptions());
      throw e;
    }
  },
);
r.open(
  {
    method: 'post',
    path: '/logout',
    summary: 'Sign out this device',
    response: api.ok,
    before: [sameOrigin],
  },
  async (c) => {
    await authService.signOut(refreshCookie(c.req));
    c.res.clearCookie(COOKIE, cookieOptions());
    return { ok: true as const };
  },
);
r.user(
  { method: 'post', path: '/logout-all', summary: 'Sign out every device', response: api.ok },
  async (c) => {
    await authService.signOutEverywhere(c.user);
    c.res.clearCookie(COOKIE, cookieOptions());
    return { ok: true as const };
  },
);
r.user(
  { method: 'get', path: '/me', summary: 'Who is signed in, and what they may do', response: api.me },
  (c) => authService.me(c.user),
);
