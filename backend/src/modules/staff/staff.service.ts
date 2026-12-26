import type { z } from 'zod';
import type { Role, api } from '@ahvanam/shared';
import { env } from '../../config/env.js';
import { inTransaction, newId, oid, type Id, type Tx } from '../../common/db.js';
import { conflict, notFound, rule } from '../../common/errors.js';
import type { Staff } from '../../common/http.js';
import { disconnectSockets } from '../../realtime/bus.js';
import { audit } from '../audit/audit.js';
import type { MembershipDoc } from '../auth/auth.models.js';
import { authSessions, memberships, otps, users } from '../auth/auth.repository.js';
import { failedEmails, latestInvites, notify } from '../notifications/notifications.js';
import { organizations } from '../organizations/organization.repository.js';
import { outlets } from '../outlets/outlet.repository.js';

const ROLE_NAME: Record<Role, string> = { admin: 'an admin', cashier: 'a cashier', waiter: 'a waiter' };
const loginUrl = () => `${env().APP_ORIGIN[0]}/login`;
const orgName = async (id: Id) => (await organizations.byIds([id]))[0]?.name ?? 'the restaurant';

async function checkOutlets(organizationId: Id, role: Role, ids: string[]): Promise<Id[]> {
  if (role === 'admin') return [];
  const mine = new Set((await outlets.inOrganization(organizationId)).map((o) => String(o._id)));
  if (ids.some((i) => !mine.has(i))) throw notFound('That outlet');
  return [...new Set(ids)].map(oid);
}
/** §4: the last active admin cannot be removed or demoted. The lock makes simultaneous changes take turns. */
async function keepAnAdmin(tx: Tx, organizationId: Id, changing: MembershipDoc) {
  await organizations.lock(organizationId, tx.session);
  const others = (await memberships.inOrganization(organizationId, tx.session)).filter(
    (m) => m.role === 'admin' && m.status === 'active' && !m._id.equals(changing._id),
  );
  if (changing.role === 'admin' && others.length === 0)
    throw rule('LAST_ADMIN', 'This is the only active admin. Make someone else an admin first.');
}
async function load(s: Staff, id: string, tx: Tx) {
  const m = await memberships.byId(s.organizationId, id, tx.session);
  const u = m && (await users.byId(m.userId));
  if (!m || !u) throw notFound('That staff member');
  return { m, u };
}
const hasJoined = async (m: MembershipDoc) =>
  m.status === 'active' || (await authSessions.presence([m.userId])).ever.has(String(m.userId));
async function loadUnusedInvite(s: Staff, id: string, tx: Tx) {
  const found = await load(s, id, tx);
  if (await hasJoined(found.m))
    throw rule('ALREADY_JOINED', `${found.u.name} has already signed in. Deactivate them instead.`);
  return found;
}
const one = async (s: Staff, id: Id) => {
  const found = (await staffService.list(s)).staff.find((x) => x.id === String(id));
  if (!found) throw notFound('That staff member');
  return found;
};

export const staffService = {
  async list(s: Staff): Promise<z.input<typeof api.staffList>> {
    const all = await memberships.inOrganization(s.organizationId);
    const ids = all.map((m) => m.userId);
    const [people, invites, presence] = await Promise.all([
      users.byIds(ids),
      latestInvites(s.organizationId),
      authSessions.presence(ids),
    ]);
    const staff = all.flatMap((m) => {
      const u = people.find((p) => p._id.equals(m.userId));
      if (!u) return [];
      return [
        {
          id: String(m._id),
          userId: String(u._id),
          name: u.name,
          email: u.email,
          role: m.role,
          status: m.status,
          outletIds: m.outletIds.map(String),
          inviteEmail: m.status === 'invited' ? (invites.get(u.email) ?? null) : null,
          isYou: u._id.equals(s.actor.id),
          signedIn: presence.signedIn.has(String(u._id)),
          joined: m.status === 'active' || presence.ever.has(String(u._id)),
        },
      ];
    });
    return { staff: staff.sort((a, b) => a.name.localeCompare(b.name)) };
  },

  async invite(s: Staff, input: z.output<typeof api.inviteStaff>) {
    const outletIds = await checkOutlets(s.organizationId, input.role, input.outletIds);
    const organization = await orgName(s.organizationId);
    const m = await inTransaction(async (tx) => {
      const user =
        (await users.byEmail(input.email, tx.session)) ??
        (await users.create({ email: input.email, name: input.name }, tx.session));
      if (await memberships.one(s.organizationId, user._id, tx.session))
        throw conflict('ALREADY_STAFF', 'Someone with this email is already on the staff list');
      const made = await memberships.create(
        {
          organizationId: s.organizationId,
          userId: user._id,
          role: input.role,
          outletIds,
          status: 'invited',
        },
        tx.session,
      );
      await notify(tx, s.organizationId, 'staff-invite', user.email, String(made._id), {
        name: user.name,
        role: ROLE_NAME[input.role],
        organization,
        loginUrl: loginUrl(),
      });
      await audit(tx, s, 'staff.invited', made._id, {
        after: { email: user.email, role: input.role, outletIds },
      });
      return made;
    });
    return one(s, m._id);
  },

  async resendInvite(s: Staff, id: string) {
    const organization = await orgName(s.organizationId);
    await inTransaction(async (tx) => {
      const { m, u } = await load(s, id, tx);
      if (m.status !== 'invited') throw rule('NOT_INVITED', `${u.name} has already signed in`);
      await notify(tx, s.organizationId, 'staff-invite', u.email, `${id}:${String(newId())}`, {
        name: u.name,
        role: ROLE_NAME[m.role],
        organization,
        loginUrl: loginUrl(),
      });
      await audit(tx, s, 'staff.invite_resent', m._id);
    });
    return one(s, oid(id));
  },

  async update(s: Staff, id: string, input: z.output<typeof api.updateStaff>) {
    const outletIds = await checkOutlets(s.organizationId, input.role, input.outletIds);
    const organization = await orgName(s.organizationId);
    const userId = await inTransaction(async (tx) => {
      const { m, u } = await load(s, id, tx);
      if (m.role === 'admin' && input.role !== 'admin') await keepAnAdmin(tx, s.organizationId, m);
      await memberships.update(s.organizationId, m._id, { role: input.role, outletIds }, tx.session);
      if (u.name !== input.name) await users.rename(u._id, input.name, tx.session);
      if (m.role !== input.role && m.status !== 'deactivated')
        await notify(tx, s.organizationId, 'role-changed', u.email, `${id}:${String(newId())}`, {
          name: input.name,
          role: ROLE_NAME[input.role],
          organization,
        });
      await audit(tx, s, 'staff.updated', m._id, {
        before: { name: u.name, role: m.role, outletIds: m.outletIds },
        after: { name: input.name, role: input.role, outletIds },
      });
      return u._id;
    });
    disconnectSockets({ userId: String(userId) }); // they reconnect with their new access
    return one(s, oid(id));
  },

  async setActive(s: Staff, id: string, active: boolean) {
    const organization = await orgName(s.organizationId);
    const userId = await inTransaction(async (tx) => {
      const { m, u } = await load(s, id, tx);
      if ((m.status !== 'deactivated') === active) return u._id;
      if (!active) {
        await keepAnAdmin(tx, s.organizationId, m);
        await authSessions.revokeUser(u._id, tx.session);
      }
      await memberships.update(
        s.organizationId,
        m._id,
        // Someone who never signed in goes back to being invited, not active.
        { status: !active ? 'deactivated' : (await hasJoined(m)) ? 'active' : 'invited' },
        tx.session,
      );
      const key = `${id}:${String(newId())}`;
      if (active)
        await notify(tx, s.organizationId, 'access-restored', u.email, key, {
          name: u.name,
          organization,
          loginUrl: loginUrl(),
        });
      else await notify(tx, s.organizationId, 'access-revoked', u.email, key, { name: u.name, organization });
      await audit(tx, s, active ? 'staff.restored' : 'staff.deactivated', m._id);
      return u._id;
    });
    if (!active) disconnectSockets({ userId: String(userId) });
    return one(s, oid(id));
  },

  async signOut(s: Staff, id: string) {
    const userId = await inTransaction(async (tx) => {
      const { m, u } = await load(s, id, tx);
      await authSessions.revokeUser(u._id, tx.session);
      await audit(tx, s, 'staff.signed_out_everywhere', m._id);
      return u._id;
    });
    disconnectSockets({ userId: String(userId) });
    return one(s, oid(id));
  },

  /** For a typing mistake. Allowed only until the person signs in for the first time. */
  async changeInviteEmail(s: Staff, id: string, email: string) {
    const organization = await orgName(s.organizationId);
    await inTransaction(async (tx) => {
      const { m, u } = await loadUnusedInvite(s, id, tx);
      if (u.email === email) throw rule('SAME_EMAIL', 'The invite already goes to that address');
      const known = await users.byEmail(email, tx.session);
      if (known && (await memberships.one(s.organizationId, known._id, tx.session)))
        throw conflict('ALREADY_STAFF', 'Someone with this email is already on the staff list');
      const elsewhere = (await memberships.ofUser(u._id)).some((x) => !x._id.equals(m._id));
      if (!known && !elsewhere) await users.setEmail(u._id, email, tx.session);
      else {
        const next = known ?? (await users.create({ email, name: u.name }, tx.session));
        await memberships.update(s.organizationId, m._id, { userId: next._id }, tx.session);
      }
      if (m.status === 'deactivated')
        await memberships.update(s.organizationId, m._id, { status: 'invited' }, tx.session);
      await failedEmails.dropInvites(s.organizationId, u.email, tx);
      await notify(tx, s.organizationId, 'staff-invite', email, `${id}:${String(newId())}`, {
        name: known?.name ?? u.name,
        role: ROLE_NAME[m.role],
        organization,
        loginUrl: loginUrl(),
      });
      await audit(tx, s, 'staff.invite_email_changed', m._id, { before: u.email, after: email });
      await otps.clear(u.email);
    });
    return one(s, oid(id));
  },
  async cancelInvite(s: Staff, id: string) {
    await inTransaction(async (tx) => {
      const { m, u } = await loadUnusedInvite(s, id, tx);
      await memberships.remove(s.organizationId, m._id, tx.session);
      await failedEmails.dropInvites(s.organizationId, u.email, tx);
      await audit(tx, s, 'staff.invite_cancelled', m._id, { before: { email: u.email, role: m.role } });
    });
    return { ok: true as const };
  },

  failedEmails: (s: Staff) => failedEmails.list(s.organizationId),
  async sendEmailAgain(s: Staff, id: string) {
    await inTransaction(async (tx) => {
      if (!(await failedEmails.sendAgain(s.organizationId, id, tx))) throw notFound('That email');
      await audit(tx, s, 'email.sent_again', oid(id));
    });
    return failedEmails.list(s.organizationId);
  },
};
