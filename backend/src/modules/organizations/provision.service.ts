import { inTransaction, newId, oid, type Actor } from '../../common/db.js';
import { conflict } from '../../common/errors.js';
import { env } from '../../config/env.js';
import { audit } from '../audit/audit.js';
import { memberships, users } from '../auth/auth.repository.js';
import { notify } from '../notifications/notifications.js';
import type { OutletDoc } from '../outlets/outlet.model.js';
import { outlets } from '../outlets/outlet.repository.js';
import { organizations } from './organization.repository.js';

/** Platform work is done from a terminal, not through the restaurant's own screens (§4). */
export const PLATFORM: Actor = { id: oid('0'.repeat(24)), name: 'Platform Admin' };
export interface Provision {
  organization: { name: string; slug: string };
  outlet: { name: string; code: string; slug: string; address?: string; phone?: string };
  admin: { email: string; name: string };
}
/** Creates the business if it is new, then the outlet, then invites the first admin. */
export async function provision(p: Provision): Promise<OutletDoc> {
  return inTransaction(async (tx) => {
    const org =
      (await organizations.bySlug(p.organization.slug)) ??
      (await organizations.create(p.organization, tx.session));
    if (await outlets.bySlug(p.outlet.slug))
      throw conflict('SLUG_IN_USE', `The outlet ${p.outlet.slug} already exists`);
    const outlet = await outlets.create({ ...p.outlet, organizationId: org._id }, tx.session);
    const user =
      (await users.byEmail(p.admin.email, tx.session)) ?? (await users.create(p.admin, tx.session));
    if (!(await memberships.one(org._id, user._id, tx.session))) {
      const m = await memberships.create(
        { organizationId: org._id, userId: user._id, role: 'admin', outletIds: [], status: 'invited' },
        tx.session,
      );
      await notify(tx, org._id, 'staff-invite', user.email, `${String(m._id)}:${String(newId())}`, {
        name: user.name,
        role: 'an admin',
        organization: org.name,
        loginUrl: `${env().APP_ORIGIN[0]}/login`,
      });
    }
    await audit(
      tx,
      { organizationId: org._id, outletId: outlet._id, actor: PLATFORM },
      'outlet.provisioned',
      outlet._id,
      { after: p.outlet },
    );
    return outlet;
  });
}
