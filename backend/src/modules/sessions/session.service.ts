import type { UpdateQuery } from 'mongoose';
import type { z } from 'zod';
import {
  computeBill,
  dietOf,
  type Floor,
  type Session,
  type TaxConfig,
  type Ticket,
  type api,
} from '@ahvanam/shared';
import { now } from '../../common/clock.js';
import { inTransaction, newId, oid, type Id, type Tenant, type Tx } from '../../common/db.js';
import { AppError, conflict, notFound, rule } from '../../common/errors.js';
import type { Staff } from '../../common/http.js';
import { audit } from '../audit/audit.js';
import { dayService, startOnOpenDay } from '../days/day.service.js';
import { outletService, taxConfig } from '../outlets/outlet.service.js';
import { tables, type TableDoc } from '../tables/table.model.js';
import { leaveGroup } from '../tables/table.service.js';
import { billable, remaining, sessions, tickets, type SessionDoc, type TicketDoc } from './session.models.js';

const byLabel = (a: TableDoc, b: TableDoc) => a.label.localeCompare(b.label, 'en', { numeric: true });
export const groupLabel = (list: TableDoc[]): string =>
  [...list]
    .sort(byLabel)
    .map((t) => t.label)
    .join('+');

export const ticketDto = (t: TicketDoc): Ticket => ({
  id: String(t._id),
  token: t.token,
  servingTable: { id: String(t.servingTable.id), label: t.servingTable.label },
  waiter: { id: String(t.waiter.id), name: t.waiter.name },
  submittedAt: t.submittedAt.toISOString(),
  lines: t.lines.map((l) => ({
    id: String(l._id),
    name: l.name,
    option: l.option,
    diet: dietOf(l.diet),
    unitPricePaise: l.unitPricePaise,
    addOns: l.addOns,
    quantity: l.quantity,
    cancelledQuantity: l.cancelledQuantity,
    cancellations: l.cancellations.map((c) => ({
      quantity: c.quantity,
      reason: c.reason,
      by: { id: String(c.by.id), name: c.by.name },
      at: c.at.toISOString(),
    })),
  })),
});

const priced = (list: TicketDoc[]) =>
  billable(list).map(({ line, quantity }) => ({
    unitPricePaise: line.unitPricePaise,
    addOns: line.addOns,
    quantity,
  }));
/** The running total includes GST once tax settings exist. It is always labelled an estimate. */
async function estimator(t: Tenant, date: string | undefined): Promise<(list: TicketDoc[]) => number> {
  let tax: TaxConfig = { rateBp: 0, priceMode: 'exclusive', roundToRupee: false };
  try {
    if (date) tax = taxConfig(await outletService.load(t), date);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
  }
  return (list) => computeBill(priced(list), tax).totalPaise;
}
const itemCount = (list: TicketDoc[]) => billable(list).reduce((n, b) => n + b.quantity, 0);

/**
 * Every change to a session goes through here. It raises the version inside the caller's transaction, so
 * two changes at once take turns and a bill can never miss an order.
 */
export async function changeSession(
  tx: Tx,
  t: Tenant,
  id: string | Id,
  expectedVersion: number | null,
  update: UpdateQuery<SessionDoc> = {},
): Promise<SessionDoc> {
  const filter = {
    _id: oid(id),
    active: true,
    ...(expectedVersion === null ? {} : { version: expectedVersion }),
  };
  const s = await sessions.update(t, filter, { ...update, $inc: { ...update.$inc, version: 1 } }, tx);
  if (s) return s;
  const current = await sessions.findOne(t, { _id: oid(id) }, tx);
  if (!current) throw notFound('That order');
  if (!current.active) throw conflict('SESSION_ENDED', 'This table was already billed, released or merged');
  throw conflict(
    'SESSION_CHANGED',
    'This order changed while you were looking at it. Check it and try again.',
    {
      version: current.version,
    },
  );
}
const announce = (tx: Tx, s: SessionDoc) => tx.emit('table.session.updated', s.outletId, s._id, s.version);

/** All tables that already belong together with these, through a session or a group of free tables. */
async function expand(tx: Tx, t: Tenant, ids: Id[]) {
  const picked = await tables.find(t, { _id: { $in: ids } }, tx);
  if (picked.length !== ids.length) throw notFound('That table');
  const live = await sessions.find(
    t,
    { active: true, tableIds: { $in: ids } },
    { ...tx, sort: { startedAt: 1 } },
  );
  const groups = picked.flatMap((p) => (p.groupId ? [p.groupId] : []));
  const all = await tables.find(
    t,
    {
      $or: [
        { _id: { $in: [...ids, ...live.flatMap((s) => s.tableIds)] } },
        ...(groups.length ? [{ groupId: { $in: groups } }] : []),
      ],
    },
    tx,
  );
  return { live, all };
}
export function assertUsable(list: TableDoc[]) {
  const off = list.find((x) => x.status !== 'active');
  if (!off) return;
  const why = { inactive: 'is inactive', out_of_service: 'is out of service', removed: 'was removed' };
  throw rule('TABLE_NOT_IN_SERVICE', `${off.label} ${why[off.status as keyof typeof why]}`);
}
const lockTables = (tx: Tx, t: Tenant, list: TableDoc[], groupId: Id | null) =>
  tables.updateMany(
    t,
    { _id: { $in: list.map((x) => x._id) } },
    { $set: { groupId }, $inc: { version: 1 } },
    tx,
  );

export const sessionService = {
  async floor(s: Staff): Promise<Floor> {
    const [day, all, live] = await Promise.all([
      dayService.state(s),
      tables.find(s, s.role === 'admin' ? { status: { $ne: 'removed' } } : { inUse: true }),
      sessions.find(s, { active: true }),
    ]);
    const orders = live.length ? await tickets.find(s, { sessionId: { $in: live.map((x) => x._id) } }) : [];
    const estimate = await estimator(s, day.current?.date);
    all.sort(byLabel);
    return {
      serverTime: now().toISOString(),
      day,
      tables: all.map((t) => {
        const session = live.find((x) => x.tableIds.some((i) => i.equals(t._id)));
        const members = session
          ? all.filter((x) => session.tableIds.some((i) => i.equals(x._id)))
          : t.groupId
            ? all.filter((x) => x.groupId?.equals(t.groupId))
            : [];
        const mine = session ? orders.filter((o) => o.sessionId.equals(session._id)) : [];
        return {
          id: String(t._id),
          label: t.label,
          seats: t.seats,
          state: session
            ? 'occupied'
            : t.status === 'active' || t.status === 'removed'
              ? 'available'
              : t.status,
          group:
            members.length > 1
              ? { label: groupLabel(members), tableIds: members.map((m) => String(m._id)) }
              : null,
          session: session
            ? {
                id: String(session._id),
                version: session.version,
                startedAt: session.startedAt.toISOString(),
                estimatePaise: estimate(mine),
                itemCount: itemCount(mine),
                ticketCount: mine.length,
              }
            : null,
        };
      }),
    };
  },

  async get(t: Tenant, id: string): Promise<Session> {
    const s = await sessions.findOne(t, { _id: oid(id) });
    if (!s) throw notFound('That order');
    const [members, orders, estimate] = await Promise.all([
      tables.find(t, { _id: { $in: s.tableIds } }),
      tickets.find(t, { sessionId: s._id }, { sort: { submittedAt: 1, _id: 1 } }),
      estimator(t, s.businessDate),
    ]);
    return {
      id: String(s._id),
      number: s.number,
      version: s.version,
      status: s.status,
      startedAt: s.startedAt.toISOString(),
      tables: members.sort(byLabel).map((x) => ({ id: String(x._id), label: x.label })),
      tickets: orders.map(ticketDto),
      estimatePaise: estimate(orders),
      itemCount: itemCount(orders),
    };
  },

  /** Starts a party on a table, together with any free tables grouped with it. */
  async start(tx: Tx, s: Staff, table: TableDoc): Promise<SessionDoc> {
    const members = table.groupId ? await tables.find(s, { groupId: table.groupId }, tx) : [table];
    assertUsable(members);
    await lockTables(tx, s, members, null);
    const day = await startOnOpenDay(tx, s);
    return sessions.create(
      s,
      {
        dayId: day._id,
        businessDate: day.date,
        number: day.sessionCount,
        tableIds: members.map((m) => m._id),
        status: 'open',
        active: true,
        startedAt: now(),
        endedAt: null,
        // The party starts with its first order, so that order is counted here and saves a second write.
        ticketCount: 1,
        mergedInto: null,
        replacesBillId: null,
        alsoReplaces: [],
        version: 2,
      },
      tx,
    );
  },

  async merge(s: Staff, tableIds: string[]) {
    await inTransaction(async (tx) => {
      const { live, all } = await expand(tx, s, tableIds.map(oid));
      assertUsable(all);
      const [target, ...others] = live;
      if (!target) {
        await lockTables(tx, s, all, newId());
        await audit(tx, s, 'table.merged', all[0]!._id, { after: { tables: groupLabel(all) } });
        tx.emit('table.session.updated', s.outletId, all[0]!._id);
        return;
      }
      if (all.length === target.tableIds.length)
        throw rule('ALREADY_MERGED', 'These tables are already one group');
      await lockTables(tx, s, all, null);
      for (const o of others) {
        const ended = await changeSession(tx, s, o._id, null, {
          $set: { status: 'merged', active: false, endedAt: now(), mergedInto: target._id },
        });
        await tickets.updateMany(s, { sessionId: o._id }, { $set: { sessionId: target._id } }, tx);
        announce(tx, ended);
      }
      // The next bill has to say which voided bills it replaces, whichever table they came from.
      const [first, ...more] = live.flatMap((x) => [
        ...(x.replacesBillId ? [x.replacesBillId] : []),
        ...(x.alsoReplaces ?? []),
      ]);
      const merged = await changeSession(tx, s, target._id, null, {
        $set: {
          tableIds: all.map((x) => x._id),
          ...(first && { replacesBillId: first, alsoReplaces: more }),
        },
      });
      await audit(tx, s, 'table.merged', target._id, {
        after: { tables: groupLabel(all), mergedSessions: others.map((o) => o._id) },
      });
      announce(tx, merged);
    });
  },

  /** What was already ordered stays on the group's bill (§8). */
  async unmerge(s: Staff, id: string, tableId: string, expectedVersion: number) {
    await inTransaction(async (tx) => {
      const current = await sessions.findOne(s, { _id: oid(id) }, tx);
      const table = await tables.findOne(s, { _id: oid(tableId) }, tx);
      if (!current) throw notFound('That order');
      if (!table || !current.tableIds.some((t) => t.equals(table._id)))
        throw notFound('That table in the group');
      if (current.tableIds.length < 2) throw rule('NOT_MERGED', 'This table is not merged');
      const after = await changeSession(tx, s, id, expectedVersion, { $pull: { tableIds: table._id } });
      await lockTables(tx, s, [table], null);
      await audit(tx, s, 'table.unmerged', after._id, { after: { removed: table.label } });
      announce(tx, after);
    });
    return sessionService.get(s, id);
  },
  async ungroup(s: Staff, tableId: string) {
    await inTransaction(async (tx) => {
      const table = await tables.findOne(s, { _id: oid(tableId) }, tx);
      if (!table) throw notFound('That table');
      if (!table.groupId) throw rule('NOT_MERGED', 'This table is not merged');
      await leaveGroup(tx, s, table);
      await audit(tx, s, 'table.unmerged', table._id, { after: { removed: table.label } });
      tx.emit('table.session.updated', s.outletId, table._id);
    });
  },

  async cancelLine(s: Staff, id: string, lineId: string, input: z.output<typeof api.cancelLine>) {
    await inTransaction(async (tx) => {
      const session = await changeSession(tx, s, id, input.expectedVersion);
      const ticket = await tickets.findOne(s, { sessionId: session._id, 'lines._id': oid(lineId) }, tx);
      const line = ticket?.lines.find((l) => String(l._id) === lineId);
      if (!ticket || !line) throw notFound('That item');
      if (input.quantity > remaining(line))
        throw rule('TOO_MANY', `Only ${remaining(line)} of ${line.name} can be cancelled`);
      await tickets.update(
        s,
        { _id: ticket._id, 'lines._id': line._id },
        {
          $inc: { 'lines.$.cancelledQuantity': input.quantity },
          $push: {
            'lines.$.cancellations': {
              quantity: input.quantity,
              reason: input.reason,
              by: s.actor,
              at: now(),
            },
          },
        },
        tx,
      );
      await audit(tx, s, 'order.item_cancelled', ticket._id, {
        reason: input.reason,
        after: { token: ticket.token, name: line.name, quantity: input.quantity },
      });
      tx.emit('order.item.cancelled', s.outletId, session._id, session.version);
    });
    return sessionService.get(s, id);
  },

  async release(s: Staff, id: string, expectedVersion: number) {
    await inTransaction(async (tx) => {
      const session = await changeSession(tx, s, id, expectedVersion, {
        $set: { status: 'cancelled', active: false, endedAt: now() },
      });
      if (billable(await tickets.find(s, { sessionId: session._id }, tx)).length)
        throw rule('HAS_BILLABLE_ITEMS', 'There are items to bill. Generate the bill, or cancel them first.');
      await audit(tx, s, 'table.released', session._id);
      announce(tx, session);
    });
    return { ok: true as const };
  },
};
