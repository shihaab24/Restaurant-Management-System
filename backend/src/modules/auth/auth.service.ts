import { ROLE_PERMISSIONS, formatWait, type api } from '@ahvanam/shared';
import type { z } from 'zod';
import { now } from '../../common/clock.js';
import { newId } from '../../common/db.js';
import { AppError } from '../../common/errors.js';
import { logger, maskEmail } from '../../common/logger.js';
import { mailTrouble, sendOtp } from '../../integrations/email/mailer.js';
import { disconnectSockets } from '../../realtime/bus.js';
import { audit } from '../audit/audit.js';
import { organizations } from '../organizations/organization.repository.js';
import { outlets } from '../outlets/outlet.repository.js';
import { coversOutlet, type UserContext } from './auth.guard.js';
import { authSessions, memberships, otps, users } from './auth.repository.js';
import {
  ACCESS_SECONDS,
  hashOtp,
  hashToken,
  newOtp,
  newRefreshToken,
  sameHash,
  signAccessToken,
} from './tokens.js';

export const REFRESH_DAYS = 400;
const invalidCode = () =>
  new AppError(
    401,
    'OTP_INVALID',
    'That code is wrong or has expired. Check the email or ask for a new code.',
  );
const signedOut = () => new AppError(401, 'SESSION_ENDED', 'You have been signed out. Sign in again.');
const refreshExpiry = () => new Date(now().getTime() + REFRESH_DAYS * 86_400_000);

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export const authService = {
  /** The answer is the same whether or not the email belongs to someone, including the limits (§12). */
  async requestOtp(email: string) {
    logger.info({ to: maskEmail(email) }, 'OTP email request received');
    const code = newOtp();
    const codeHash = hashOtp(email, code);
    const at = now();
    if (!(await otps.issue(email, codeHash, at))) {
      const resendInSeconds = await otps.waitSeconds(email);
      throw new AppError(429, 'OTP_LIMIT', `You can ask for another code in ${formatWait(resendInSeconds)}`, {
        resendInSeconds,
      });
    }
    // Not awaited: the time taken would reveal whether the email exists.
    void (async () => {
      const user = await users.byEmail(email);
      const eligible = user && (await memberships.ofUser(user._id)).some((m) => m.status !== 'deactivated');
      if (!eligible) return;
      try {
        await sendOtp(email, user.name, code);
      } catch (err) {
        logger.error({ err, to: maskEmail(email) }, 'The sign-in email was not sent');
        await otps.takeBack(email, codeHash, at);
      }
    })().catch((err: unknown) => logger.error({ err }, 'A sign-in code could not be handled'));
    return { resendInSeconds: 60, emailWorking: !mailTrouble() };
  },
  /** About the email service as a whole, so it says nothing about any one address. */
  emailStatus: () => ({ emailWorking: !mailTrouble() }),

  async verifyOtp(email: string, code: string, device: string): Promise<Tokens> {
    const challenge = await otps.attempt(email);
    if (!challenge || !sameHash(challenge.codeHash, hashOtp(email, code))) throw invalidCode();
    const user = await users.byEmail(email);
    const mine = user ? (await memberships.ofUser(user._id)).filter((m) => m.status !== 'deactivated') : [];
    if (!user || mine.length === 0) throw invalidCode();
    if (!(await otps.consume(challenge._id, challenge.codeHash))) throw invalidCode();
    await memberships.activate(user._id);
    const _id = newId();
    const refreshToken = newRefreshToken(String(_id));
    await authSessions.create({
      _id,
      userId: user._id,
      currentHash: hashToken(refreshToken),
      device,
      lastUsedAt: now(),
      expiresAt: refreshExpiry(),
    });
    await audit(
      null,
      { organizationId: mine[0]!.organizationId, actor: { id: user._id, name: user.name } },
      'auth.signed_in',
      user._id,
      { after: { device } },
    );
    return { accessToken: await signAccessToken(String(user._id), String(_id)), refreshToken };
  },

  /**
   * Rotation (§12). The old token keeps working until its replacement is used, so a lost response does not
   * sign anyone out. Any other token for this session has been replaced already, and is treated as stolen.
   */
  async refresh(token: string | undefined): Promise<Tokens> {
    const sessionId = /^([0-9a-f]{24})\.[\w-]{43}$/.exec(token ?? '')?.[1];
    if (!token || !sessionId) throw signedOut();
    const hash = hashToken(token);
    for (let i = 0; i < 3; i++) {
      const s = await authSessions.byId(sessionId);
      if (!s || s.revokedAt) throw signedOut();
      const isCurrent = sameHash(s.currentHash, hash);
      if (!isCurrent && !(s.previousHash && sameHash(s.previousHash, hash))) {
        await authSessions.revoke(s._id);
        disconnectSockets({ sessionId });
        const user = await users.byId(s.userId);
        await audit(
          null,
          { actor: { id: s.userId, name: user?.name ?? 'Unknown' } },
          'auth.refresh_token_reused',
          s._id,
        );
        logger.warn({ sessionId }, 'A replaced refresh token was used again; the device session is revoked');
        throw signedOut();
      }
      const refreshToken = newRefreshToken(sessionId);
      const rotated = await authSessions.rotate(s._id, s.currentHash, {
        currentHash: hashToken(refreshToken),
        previousHash: hash,
        lastUsedAt: now(),
        expiresAt: refreshExpiry(),
      });
      if (rotated) return { accessToken: await signAccessToken(String(s.userId), sessionId), refreshToken };
    }
    throw signedOut();
  },

  async signOut(token: string | undefined): Promise<void> {
    const sessionId = /^([0-9a-f]{24})\./.exec(token ?? '')?.[1];
    if (!token || !sessionId) return;
    const s = await authSessions.byId(sessionId);
    const h = hashToken(token);
    if (!s || (s.currentHash !== h && s.previousHash !== h)) return;
    await authSessions.revoke(s._id);
    disconnectSockets({ sessionId });
  },

  async signOutEverywhere(user: UserContext): Promise<void> {
    await authSessions.revokeUser(user.actor.id);
    disconnectSockets({ userId: String(user.actor.id) });
    await audit(null, { actor: user.actor }, 'auth.signed_out_everywhere', user.actor.id);
  },

  async me(user: UserContext): Promise<z.input<typeof api.me>> {
    const active = (await memberships.ofUser(user.actor.id)).filter((m) => m.status === 'active');
    const orgs = await organizations.byIds(active.map((m) => m.organizationId));
    const access = await Promise.all(
      active.map(async (m) =>
        (await outlets.inOrganization(m.organizationId))
          .filter((o) => coversOutlet(m, o._id))
          .map((o) => ({
            id: String(o._id),
            name: o.name,
            code: o.code,
            slug: o.slug,
            timezone: o.timezone,
            organizationId: String(o.organizationId),
            organizationName: orgs.find((x) => x._id.equals(m.organizationId))?.name ?? '',
            role: m.role,
            permissions: [...ROLE_PERMISSIONS[m.role]],
          })),
      ),
    );
    return {
      user: { id: String(user.actor.id), email: user.email, name: user.actor.name },
      outlets: access.flat(),
    };
  },
  accessSeconds: ACCESS_SECONDS,
};
