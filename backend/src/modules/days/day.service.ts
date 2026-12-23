import type { z } from 'zod';
import { localDate, type Day, type api } from '@ahvanam/shared';
import { now } from '../../common/clock.js';
import { inTransaction, oid, type Tenant, type Tx } from '../../common/db.js';
import { conflict, notFound, rule } from '../../common/errors.js';
import type { Staff } from '../../common/http.js';
import { audit } from '../audit/audit.js';
import { memberships, users } from '../auth/auth.repository.js';
import { notify } from '../notifications/notifications.js';
import { outletService } from '../outlets/outlet.service.js';
import { reportFigures } from '../reports/report.repository.js';
import { sessions } from '../sessions/session.models.js';
import { days, type DayDoc } from './day.model.js';

/** Closing after midnight is normal, so a day counts as late only from this hour the next morning. */
export const LATE_FROM_HOUR = 6;
const isLate = (date: string, timezone: string) =>
  localDate(new Date(now().getTime() - LATE_FROM_HOUR * 3_600_000), timezone) > date;

const dto = (d: DayDoc, timezone: string): Day => ({
  id: String(d._id),
  date: d.date,
  status: d.status,
  openedAt: d.openedAt.toISOString(),
  openedBy: { id: String(d.openedBy.id), name: d.openedBy.name },
  closedAt: d.closedAt?.toISOString() ?? null,
  closedBy: d.closedBy && { id: String(d.closedBy.id), name: d.closedBy.name },
  closedLate: d.closedLate,
  overdue: d.status === 'open' && isLate(d.date, timezone),
});

/** The open day, locked for this transaction so nobody can close it underneath. */
export async function lockOpenDay(tx: Tx, t: Tenant, extra: { newSession?: boolean } = {}): Promise<DayDoc> {
  const d = await days.update(
    t,
    { status: 'open' },
    { $inc: { version: 1, sessionCount: extra.newSession ? 1 : 0 } },
    tx,
  );
  if (!d) throw rule('DAY_NOT_OPEN', 'Open the day first');
  return d;
}

export const dayService = {
  async state(t: Tenant): Promise<z.input<typeof api.dayState>> {
    const [o, current, latest] = await Promise.all([
      outletService.load(t),
      days.findOne(t, { status: 'open' }),
      days.findOne(t, {}, { sort: { date: -1 } }),
    ]);
    return {
      today: localDate(now(), o.timezone),
      current: current && dto(current, o.timezone),
      latest: latest && dto(latest, o.timezone),
    };
  },
  async list(t: Tenant) {
    const o = await outletService.load(t);
    return {
      days: (await days.find(t, {}, { sort: { date: -1 }, limit: 60 })).map((d) => dto(d, o.timezone)),
    };
  },

  /** The first tap wins. Anyone later gets the same day back, with who opened it. */
  async open(s: Staff) {
    const { timezone } = await outletService.load(s);
    return inTransaction(async (tx) => {
      const date = localDate(now(), timezone);
      const current = await days.findOne(s, { status: 'open' }, tx);
      if (current?.date === date) return { day: dto(current, timezone), alreadyDone: true };
      if (current)
        throw rule('PREVIOUS_DAY_OPEN', `Close ${current.date} before opening a new day`, {
          date: current.date,
        });
      if (await days.findOne(s, { date }, tx))
        throw rule('DAY_ALREADY_CLOSED', 'Today was already closed. An admin can reopen it.');
      const d = await days.create(
        s,
        {
          date,
          status: 'open',
          openedAt: now(),
          openedBy: s.actor,
          closedAt: null,
          closedBy: null,
          closedLate: false,
          sessionCount: 0,
          version: 0,
        },
        tx,
      );
      await audit(tx, s, 'day.opened', d._id, { after: { date } });
      tx.emit('day.outlet.opened', s.outletId, d._id, d.version);
      return { day: dto(d, timezone), alreadyDone: false };
    });
  },

  async close(s: Staff, id: string) {
    const o = await outletService.load(s);
    return inTransaction(async (tx) => {
      const d = await days.findOne(s, { _id: oid(id) }, tx);
      if (!d) throw notFound('That day');
      if (d.status === 'closed') return { day: dto(d, o.timezone), alreadyDone: true };
      const busy = await sessions.count(s, { active: true }, tx);
      if (busy)
        throw rule(
          'SESSIONS_OPEN',
          `${busy} ${busy === 1 ? 'table is' : 'tables or groups are'} still open. Bill or release them first.`,
          { open: busy },
        );
      const closed = (await days.update(
        s,
        { _id: d._id, status: 'open' },
        {
          $set: {
            status: 'closed',
            closedAt: now(),
            closedBy: s.actor,
            closedLate: isLate(d.date, o.timezone),
          },
          $inc: { version: 1 },
        },
        tx,
      ))!;
      await audit(tx, s, 'day.closed', d._id, { after: { date: d.date, late: closed.closedLate } });
      const { metrics, topItems } = await reportFigures(s, d.date, d.date, tx.session);
      const admins = (await memberships.inOrganization(s.organizationId, tx.session)).filter(
        (m) => m.role === 'admin' && m.status === 'active',
      );
      for (const u of await users.byIds(admins.map((m) => m.userId)))
        await notify(tx, s.organizationId, 'daily-summary', u.email, `${id}:${closed.closedAt!.getTime()}`, {
          outlet: o.name,
          timezone: o.timezone,
          date: d.date,
          metrics,
          openedAt: d.openedAt.toISOString(),
          openedBy: d.openedBy.name,
          closedAt: closed.closedAt!.toISOString(),
          closedBy: s.actor.name,
          closedLate: closed.closedLate,
          topItems,
        });
      tx.emit('day.outlet.closed', s.outletId, d._id, closed.version);
      return { day: dto(closed, o.timezone), alreadyDone: false };
    });
  },

  async reopen(s: Staff, id: string, reason: string) {
    const { timezone } = await outletService.load(s);
    return inTransaction(async (tx) => {
      const d = await days.findOne(s, { _id: oid(id) }, tx);
      if (!d) throw notFound('That day');
      if (d.status === 'open') return { day: dto(d, timezone), alreadyDone: true };
      const latest = await days.findOne(s, {}, { ...tx, sort: { date: -1 } });
      if (!latest!._id.equals(d._id))
        throw conflict('NOT_LATEST_DAY', 'Only the most recent day can be reopened');
      const opened = (await days.update(
        s,
        { _id: d._id, status: 'closed' },
        { $set: { status: 'open', closedAt: null, closedBy: null, closedLate: false }, $inc: { version: 1 } },
        tx,
      ))!;
      await audit(tx, s, 'day.reopened', d._id, {
        reason,
        before: {
          openedAt: d.openedAt,
          closedAt: d.closedAt,
          closedBy: d.closedBy,
          closedLate: d.closedLate,
        },
      });
      tx.emit('day.outlet.opened', s.outletId, d._id, opened.version);
      return { day: dto(opened, timezone), alreadyDone: false };
    });
  },
};
