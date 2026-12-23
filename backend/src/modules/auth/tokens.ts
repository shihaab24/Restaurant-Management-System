import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { env } from '../../config/env.js';
import { now } from '../../common/clock.js';
import { AppError } from '../../common/errors.js';

export const ACCESS_SECONDS = 15 * 60;
const unauthorized = () => new AppError(401, 'UNAUTHENTICATED', 'Sign in to continue');
const key = (secret: string) => new Uint8Array(Buffer.from(secret, 'base64url'));

export function signAccessToken(userId: string, sessionId: string): Promise<string> {
  const e = env();
  const iat = Math.floor(now().getTime() / 1000);
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: 'HS256', kid: e.JWT_ACTIVE_KID })
    .setSubject(userId)
    .setIssuer(e.JWT_ISSUER)
    .setAudience(e.JWT_AUDIENCE)
    .setIssuedAt(iat)
    .setExpirationTime(iat + ACCESS_SECONDS)
    .sign(key(e.JWT_SECRET));
}

export async function verifyAccessToken(token: string): Promise<{ userId: string; sessionId: string }> {
  const e = env();
  try {
    const { payload } = await jwtVerify(
      token,
      (header) => {
        if (header.kid === e.JWT_ACTIVE_KID) return key(e.JWT_SECRET);
        if (e.JWT_PREVIOUS_KID && e.JWT_PREVIOUS_SECRET && header.kid === e.JWT_PREVIOUS_KID)
          return key(e.JWT_PREVIOUS_SECRET);
        throw unauthorized();
      },
      {
        algorithms: ['HS256'],
        issuer: e.JWT_ISSUER,
        audience: e.JWT_AUDIENCE,
        requiredClaims: ['sub', 'sid', 'iat', 'exp'],
        currentDate: now(),
      },
    );
    return { userId: String(payload.sub), sessionId: String(payload.sid) };
  } catch {
    throw unauthorized();
  }
}

/** "<device session>.<256 random bits>". The first part only finds the record; the random part is the secret. */
export const newRefreshToken = (sessionId: string): string =>
  `${sessionId}.${randomBytes(32).toString('base64url')}`;
export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

export const newOtp = (): string => String(randomInt(0, 1_000_000)).padStart(6, '0');
export const hashOtp = (email: string, code: string): string =>
  createHmac('sha256', key(env().OTP_HMAC_SECRET)).update(`${email}:${code}`).digest('hex');
export const sameHash = (a: string, b: string): boolean =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
