import type { Request } from 'express';
import type { Actor, Id } from '../../common/db.js';
import { AppError, notFound } from '../../common/errors.js';
import type { Staff } from '../../common/http.js';
import { outlets } from '../outlets/outlet.repository.js';
import type { MembershipDoc } from './auth.models.js';
import { authSessions, memberships, users } from './auth.repository.js';
import { verifyAccessToken } from './tokens.js';

export interface UserContext {
  actor: Actor;
  email: string;
  sessionId: string;
}

/** Checks the token, then the device session and user in MongoDB, on every request (§12). */
export async function authenticate(token: string): Promise<UserContext> {
  const { userId, sessionId } = await verifyAccessToken(token);
  const [session, user] = await Promise.all([authSessions.active(sessionId, userId), users.byId(userId)]);
  if (!session || !user) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in to continue');
  return { actor: { id: user._id, name: user.name }, email: user.email, sessionId };
}

export function requireUser(req: Request): Promise<UserContext> {
  const m = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '');
  if (!m) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in to continue');
  return authenticate(m[1]!);
}

/** An admin membership covers every outlet of the organization; others only the outlets they are given. */
export const coversOutlet = (m: MembershipDoc, outletId: Id): boolean =>
  m.status === 'active' && (m.role === 'admin' || m.outletIds.some((o) => o.equals(outletId)));

/** Another organization's outlet and an outlet that does not exist look the same: 404 (§6). */
export async function requireOutletAccess(user: UserContext, outletId: string): Promise<Staff> {
  if (!/^[0-9a-f]{24}$/.test(outletId)) throw notFound('That outlet');
  const outlet = await outlets.byId(outletId);
  const m = outlet && (await memberships.one(outlet.organizationId, user.actor.id));
  if (!outlet || !m || !coversOutlet(m, outlet._id)) throw notFound('That outlet');
  return {
    organizationId: outlet.organizationId,
    outletId: outlet._id,
    actor: user.actor,
    role: m.role,
    membershipId: m._id,
  };
}
