import { logger } from './common/logger.js';
import { removeRepeatedAudit } from './modules/audit/audit.js';
import { days } from './modules/days/day.model.js';
import { removeFinishedEmails } from './modules/notifications/notifications.js';
import { outlets } from './modules/outlets/outlet.repository.js';
import { sessions } from './modules/sessions/session.models.js';

/**
 * Removes records that nothing reads any more, so that the database keeps room for orders and bills.
 * Orders, bills and business days are never touched.
 */
export async function tidy() {
  let parties = 0;
  for (const o of await outlets.all()) {
    const t = { organizationId: o.organizationId, outletId: o._id };
    // Only the latest day can be open or reopened, so only its parties can come back to a table.
    const latest = await days.findOne(t, {}, { sort: { date: -1 } });
    if (latest) parties += await sessions.removeEnded(t, latest._id);
  }
  return { parties, emails: await removeFinishedEmails(), audit: await removeRepeatedAudit() };
}

/** Once at the start and then every hour. A problem here is logged and never stops the restaurant. */
export function startHousekeeping(everyMs = 3_600_000): () => void {
  const run = () =>
    void tidy()
      .then((removed) => {
        if (removed.parties || removed.emails || removed.audit)
          logger.info({ removed }, 'Finished records were removed');
      })
      .catch((err: unknown) => logger.error({ err }, 'The housekeeping had a problem'));
  run();
  const timer = setInterval(run, everyMs);
  return () => clearInterval(timer);
}
