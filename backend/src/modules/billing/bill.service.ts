import type { PipelineStage, QueryFilter } from 'mongoose';
import type { z } from 'zod';
import {
  computeBill,
  financialYearLabel,
  formatPaise,
  lineTotal,
  localDate,
  orderLabel,
  orderTypeOf,
  type Bill,
  type BillPreview,
  type TaxConfig,
  type VoidBill,
  type api,
} from '@ahvanam/shared';
import { now } from '../../common/clock.js';
import { inTransaction, newId, oid, type Tenant, type Tx } from '../../common/db.js';
import { AppError, conflict, forbidden, notFound, rule } from '../../common/errors.js';
import type { Staff } from '../../common/http.js';
import { checkSameRequest, type Idempotency } from '../../common/idempotency.js';
import { audit } from '../audit/audit.js';
import { memberships, users } from '../auth/auth.repository.js';
import { days } from '../days/day.model.js';
import { notify } from '../notifications/notifications.js';
import type { OutletDoc } from '../outlets/outlet.model.js';
import { outletService, taxConfig } from '../outlets/outlet.service.js';
import { billable, remaining, sessions, tickets, type TicketDoc } from '../sessions/session.models.js';
import { assertUsable, changeSession } from '../sessions/session.service.js';
import { tables } from '../tables/table.model.js';
import { bills, nextNumber, type BillDoc, type BillLineDoc } from './bill.models.js';

export const SAC_CODE = '996331';
const unique = (v: string[]) => [...new Set(v)];

export const linesOf = (list: TicketDoc[]): BillLineDoc[] =>
  billable(list).map(({ ticket, line, quantity }) => ({
    _id: line._id,
    itemId: line.itemId,
    token: ticket.token,
    servingTable: ticket.servingTable?.label ?? '',
    name: line.name,
    category: line.category,
    option: line.option,
    addOns: line.addOns,
    unitPricePaise: line.unitPricePaise,
    quantity,
    amountPaise: lineTotal({ ...line, quantity }),
  }));
const lineDto = ({ _id, itemId: _i, category: _c, ...l }: BillLineDoc) => ({ ...l, id: String(_id) });

export async function toDto(t: Tenant, b: BillDoc): Promise<Bill> {
  const [day, linked] = await Promise.all([
    days.findOne(t, { _id: b.dayId }),
    bills.find(t, { _id: { $in: [b.replacesId, b.replacedById].filter((x) => x !== null) } }),
  ]);
  const link = (id: BillDoc['replacesId']) => {
    const x = id && linked.find((l) => l._id.equals(id));
    return x ? { id: String(x._id), invoiceNumber: x.invoiceNumber } : null;
  };
  const who = (a: BillDoc['issuedBy']) => ({ id: String(a.id), name: a.name });
  return {
    ...b,
    id: String(b._id),
    orderType: orderTypeOf(b),
    takeawayNumber: b.takeawayNumber ?? null,
    issuedAt: b.issuedAt.toISOString(),
    issuedBy: who(b.issuedBy),
    startedAt: b.startedAt.toISOString(),
    dayOpen: day?.status === 'open',
    lines: b.lines.map(lineDto),
    cancelled: b.cancelled.map((c) => ({ ...c, at: c.at.toISOString() })),
    void: b.void && {
      reason: b.void.reason,
      action: b.void.action,
      by: who(b.void.by),
      at: b.void.at.toISOString(),
    },
    replaces: link(b.replacesId),
    replacedBy: link(b.replacedById),
  };
}
async function load(t: Tenant, id: string, tx?: Tx): Promise<BillDoc> {
  const b = await bills.findOne(t, { _id: oid(id) }, tx);
  if (!b) throw notFound('That bill');
  return b;
}

type NewBill = Pick<
  BillDoc,
  | 'sessionId'
  | 'dayId'
  | 'businessDate'
  | 'startedAt'
  | 'orderType'
  | 'takeawayNumber'
  | 'tables'
  | 'tokens'
  | 'waiters'
  | 'lines'
  | 'cancelled'
  | 'removed'
  | 'replacesId'
  | 'soldAt'
  | 'idempotencyKey'
  | 'requestHash'
>;
/** The number follows the financial year of the date printed on the bill. */
export async function issue(tx: Tx, s: Staff, o: OutletDoc, tax: TaxConfig, data: NewBill): Promise<BillDoc> {
  const financialYear = financialYearLabel(localDate(now(), o.timezone));
  const sequence = await nextNumber(tx, s.outletId, 'invoice', financialYear);
  return bills.create(
    s,
    {
      _id: newId(),
      ...data,
      ...computeBill(data.lines, tax),
      ...tax,
      financialYear,
      sequence,
      invoiceNumber: `${o.tax.invoicePrefix}/${financialYear}/${String(sequence).padStart(6, '0')}`,
      status: 'issued',
      issuedAt: now(),
      issuedBy: s.actor,
      seller: {
        outletName: o.name,
        legalName: o.tax.legalName,
        address: o.tax.address,
        gstin: o.tax.gstin,
        fssai: o.tax.fssai,
      },
      sacCode: SAC_CODE,
      printCount: 0,
      void: null,
      replacedById: null,
    },
    tx,
  );
}
/**
 * A corrected bill has fewer dishes than the orders behind it. When its table is reopened, the difference is
 * cancelled on the orders, so a dish that was taken off a bill cannot come back on the next one.
 */
async function cancelWhatWasRemoved(tx: Tx, s: Staff, b: BillDoc): Promise<void> {
  if (b.removed.length === 0) return;
  const first = b.replacesId && (await bills.findOne(s, { _id: b.replacesId }, tx));
  const why = {
    reason: (first?.void?.reason ?? 'Removed when the bill was corrected').slice(0, 200),
    by: first?.void?.by ?? s.actor,
    at: first?.void?.at ?? now(),
  };
  for (const t of await tickets.find(s, { sessionId: b.sessionId }, tx))
    for (const l of t.lines) {
      const billed = b.lines.find((x) => x._id.equals(l._id))?.quantity ?? 0;
      const quantity = remaining(l) - billed;
      if (quantity <= 0) continue;
      await tickets.update(
        s,
        { _id: t._id, 'lines._id': l._id },
        {
          $inc: { 'lines.$.cancelledQuantity': quantity },
          $push: { 'lines.$.cancellations': { quantity, ...why } },
        },
        tx,
      );
    }
}
const labels = async (t: Tenant, ids: BillDoc['_id'][], tx?: Tx) =>
  (await tables.find(t, { _id: { $in: ids } }, tx))
    .map((x) => x.label)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

export const billService = {
  async preview(s: Staff, sessionId: string): Promise<BillPreview> {
    const session = await sessions.findOne(s, { _id: oid(sessionId) });
    if (!session) throw notFound('That order');
    if (!session.active) throw conflict('SESSION_ENDED', 'This table was already billed, released or merged');
    const tax = taxConfig(await outletService.load(s), session.businessDate);
    const lines = linesOf(await tickets.find(s, { sessionId: session._id }, { sort: { submittedAt: 1 } }));
    return {
      version: session.version,
      tables: await labels(s, session.tableIds),
      lines: lines.map(lineDto),
      rateBp: tax.rateBp,
      priceMode: tax.priceMode,
      ...computeBill(lines, tax),
    };
  },

  /** Closes the session, frees its tables and creates the bill in one transaction (§8). */
  async create(
    s: Staff,
    sessionId: string,
    { expectedVersion, expectedTotalPaise }: z.output<typeof api.issueBill>,
    key: Idempotency,
  ): Promise<Bill> {
    const o = await outletService.load(s);
    const made = await inTransaction(async (tx) => {
      const before = await bills.findOne(s, { idempotencyKey: key.key }, tx);
      if (before) {
        checkSameRequest(before, key);
        return before;
      }
      const session = await changeSession(tx, s, sessionId, expectedVersion, {
        $set: { status: 'closed', active: false, endedAt: now() },
      });
      const orders = await tickets.find(s, { sessionId: session._id }, { ...tx, sort: { submittedAt: 1 } });
      const lines = linesOf(orders);
      if (lines.length === 0)
        throw rule('NOTHING_TO_BILL', 'There is nothing to bill. Release the table instead.');
      const tax = taxConfig(o, session.businessDate);
      if (expectedTotalPaise !== undefined && computeBill(lines, tax).totalPaise !== expectedTotalPaise)
        throw conflict(
          'TOTAL_CHANGED',
          'The total changed because the GST settings changed. Check the new total and try again.',
        );
      const bill = await issue(tx, s, o, tax, {
        sessionId: session._id,
        dayId: session.dayId,
        businessDate: session.businessDate,
        startedAt: session.startedAt,
        orderType: 'DINE_IN',
        takeawayNumber: null,
        tables: await labels(s, session.tableIds, tx),
        tokens: orders.map((t) => t.token),
        waiters: unique(orders.map((t) => t.waiter.name)),
        lines,
        cancelled: orders.flatMap((t) =>
          t.lines.flatMap((l) =>
            l.cancellations.map((c) => ({
              token: t.token,
              name: l.name,
              quantity: c.quantity,
              reason: c.reason,
              by: c.by.name,
              at: c.at,
            })),
          ),
        ),
        removed: [],
        replacesId: session.replacesBillId,
        idempotencyKey: key.key,
        requestHash: key.hash,
      });
      for (const old of [session.replacesBillId, ...(session.alsoReplaces ?? [])])
        if (old) await bills.update(s, { _id: old }, { $set: { replacedById: bill._id } }, tx);
      tx.emit('billing.bill.issued', s.outletId, bill._id, session.version);
      tx.emit('table.session.updated', s.outletId, session._id, session.version);
      return bill;
    });
    return toDto(s, made);
  },

  get: async (s: Staff, id: string) => toDto(s, await load(s, id)),

  async print(s: Staff, id: string) {
    return inTransaction(async (tx) => {
      const b = await bills.update(s, { _id: oid(id) }, { $inc: { printCount: 1 } }, tx);
      if (!b) throw notFound('That bill');
      return { duplicate: b.printCount > 1, printCount: b.printCount };
    });
  },

  /** The paper did not come out, so the next print is not a second copy. This stays in the audit log. */
  async printFailed(s: Staff, id: string) {
    return inTransaction(async (tx) => {
      const b = await bills.update(
        s,
        { _id: oid(id), printCount: { $gt: 0 } },
        { $inc: { printCount: -1 } },
        tx,
      );
      if (!b) throw notFound('A print of that bill');
      await audit(tx, s, 'bill.print_failed', b._id, {
        after: { invoiceNumber: b.invoiceNumber, copy: b.printCount + 1 },
      });
      return { duplicate: b.printCount > 0, printCount: b.printCount };
    });
  },

  async void(s: Staff, id: string, input: VoidBill) {
    const o = await outletService.load(s);
    const r = await inTransaction(async (tx) => {
      const b = await load(s, id, tx);
      if (b.status === 'void') throw conflict('ALREADY_VOID', `${b.invoiceNumber} was already voided`);
      // Raising the day's version stops it being closed while this is decided.
      const day = (await days.update(s, { _id: b.dayId }, { $inc: { version: 1 } }, tx))!;
      if (s.role !== 'admin' && day.status !== 'open')
        throw forbidden('That day is closed, so only an admin can void this bill');
      const takeaway = orderTypeOf(b) === 'TAKEAWAY';
      if (takeaway && input.action === 'reopen')
        throw rule('NO_TABLE', 'A takeaway has no table to reopen. Void it and start again instead.');
      if (!takeaway && input.action === 'restart')
        throw rule('NOT_TAKEAWAY', 'Only a takeaway can be started again. Reopen the table instead.');
      if (input.action === 'restart' && day.status !== 'open')
        throw rule('DAY_NOT_OPEN', 'A takeaway can be started again only while that day is open');
      await bills.update(
        s,
        { _id: b._id, status: 'issued' },
        {
          $set: {
            status: 'void',
            void: { reason: input.reason, by: s.actor, at: now(), action: input.action },
          },
        },
        tx,
      );
      let corrected: BillDoc | null = null;
      if (input.action === 'reopen') {
        if (day.status !== 'open')
          throw rule('DAY_NOT_OPEN', 'The table can be reopened only while that day is open');
        const session = (await sessions.findOne(s, { _id: b.sessionId }, tx))!;
        const members = await tables.find(s, { _id: { $in: session.tableIds } }, tx);
        const busy = await sessions.findOne(s, { active: true, tableIds: { $in: session.tableIds } }, tx);
        if (busy || members.some((m) => m.groupId))
          throw rule(
            'TABLES_NOT_FREE',
            `${b.tables.join('+')} is in use again. Issue a corrected bill instead.`,
          );
        assertUsable(members);
        await cancelWhatWasRemoved(tx, s, b);
        await tables.updateMany(s, { _id: { $in: session.tableIds } }, { $inc: { version: 1 } }, tx);
        const open = await sessions.update(
          s,
          { _id: session._id, active: false },
          {
            $set: { status: 'open', active: true, endedAt: null, replacesBillId: b._id, alsoReplaces: [] },
            $inc: { version: 1 },
          },
          tx,
        );
        tx.emit('table.session.updated', s.outletId, session._id, open!.version);
      }
      if (input.action === 'correct') {
        const lines = b.lines.map((l) => ({ ...l }));
        const removed: BillDoc['removed'] = [];
        for (const x of input.removals) {
          const l = lines.find((y) => String(y._id) === x.lineId);
          if (!l) throw notFound('That line');
          if (x.quantity > l.quantity) throw rule('TOO_MANY', `The bill has only ${l.quantity} of ${l.name}`);
          l.quantity -= x.quantity;
          l.amountPaise = lineTotal(l);
          removed.push({ name: l.name, quantity: x.quantity });
        }
        const left = lines.filter((l) => l.quantity > 0);
        if (left.length === 0)
          throw rule('NOTHING_LEFT', 'That removes everything. Use "Void only" if there was no sale.');
        // The same sale, so the same tax rate and price mode as the first bill.
        const tax = { rateBp: b.rateBp, priceMode: b.priceMode, roundToRupee: b.roundToRupee };
        corrected = await issue(tx, s, o, tax, {
          sessionId: b.sessionId,
          dayId: b.dayId,
          businessDate: b.businessDate,
          startedAt: b.startedAt,
          orderType: orderTypeOf(b),
          takeawayNumber: b.takeawayNumber ?? null,
          tables: b.tables,
          tokens: b.tokens,
          waiters: b.waiters,
          lines: left,
          cancelled: b.cancelled,
          removed,
          replacesId: b._id,
          soldAt: b.soldAt ?? b.issuedAt,
          idempotencyKey: `correct-${String(b._id)}`,
          requestHash: '-',
        });
        await bills.update(s, { _id: b._id }, { $set: { replacedById: corrected._id } }, tx);
        tx.emit('billing.bill.issued', s.outletId, corrected._id);
      }
      const outcome = corrected
        ? `Corrected bill ${corrected.invoiceNumber} was issued`
        : input.action === 'reopen'
          ? 'The table was reopened'
          : input.action === 'restart'
            ? 'To be entered again as a new takeaway'
            : 'Voided only, no sale';
      const admins = (await memberships.inOrganization(s.organizationId, tx.session)).filter(
        (m) => m.role === 'admin' && m.status === 'active',
      );
      for (const u of await users.byIds(admins.map((m) => m.userId)))
        await notify(tx, s.organizationId, 'bill-voided', u.email, id, {
          invoiceNumber: b.invoiceNumber,
          outlet: o.name,
          order: orderLabel(b),
          total: formatPaise(b.totalPaise),
          by: s.actor.name,
          reason: input.reason,
          outcome,
        });
      tx.emit('billing.bill.voided', s.outletId, b._id);
      return { corrected, sessionId: input.action === 'reopen' ? String(b.sessionId) : null };
    });
    return {
      bill: await toDto(s, await load(s, id)),
      corrected: r.corrected && (await toDto(s, r.corrected)),
      reopenedSessionId: r.sessionId,
    };
  },

  async list(s: Staff, q: z.output<typeof api.billQuery>): Promise<z.input<typeof api.billList>> {
    const base: QueryFilter<BillDoc> = {};
    if (q.from || q.to) base.businessDate = { ...(q.from && { $gte: q.from }), ...(q.to && { $lte: q.to }) };
    if (q.table) base.tables = q.table;
    // Older bills have no type, and they are all dine-in.
    if (q.orderType) base.orderType = q.orderType === 'TAKEAWAY' ? 'TAKEAWAY' : { $ne: 'TAKEAWAY' };
    if (q.minPaise !== undefined || q.maxPaise !== undefined)
      base.totalPaise = {
        ...(q.minPaise !== undefined && { $gte: q.minPaise }),
        ...(q.maxPaise !== undefined && { $lte: q.maxPaise }),
      };
    if (q.q) {
      const typed = q.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const contains = new RegExp(typed, 'i');
      const takeaway = /^takeaway\s*#?\s*0*(\d{1,6})$/i.exec(q.q)?.[1];
      base.$or = [
        { invoiceNumber: contains },
        // A token has the table in it, as in AHV-T1-S001-K01, and T1 must not find the tokens of T10.
        { tokens: new RegExp(`(^|-)${typed}${/^[a-z]+\d+$/i.test(q.q) ? '(?!\\d)' : ''}`, 'i') },
        {
          tables: {
            $in: q.q
              .toUpperCase()
              .split('+')
              .map((x) => x.trim()),
          },
        },
        { 'issuedBy.name': contains },
        { waiters: contains },
        ...(takeaway ? [{ orderType: 'TAKEAWAY' as const, takeawayNumber: Number(takeaway) }] : []),
      ];
    }
    const page: QueryFilter<BillDoc> = { ...base, ...(q.status && { status: q.status }) };
    if (q.cursor) {
      const m = /^(\d{10,16})_([0-9a-f]{24})$/.exec(q.cursor);
      if (!m) throw new AppError(400, 'BAD_CURSOR', 'That page does not exist');
      const at = new Date(Number(m[1]));
      page.$and = [{ $or: [{ issuedAt: { $lt: at } }, { issuedAt: at, _id: { $lt: oid(m[2]!) } }] }];
    }
    const count: PipelineStage[] = [
      { $match: { ...base, organizationId: s.organizationId, outletId: s.outletId } },
      { $group: { _id: '$status', n: { $sum: 1 } } },
    ];
    const [found, byStatus] = await Promise.all([
      bills.find(s, page, { sort: { issuedAt: -1, _id: -1 }, limit: q.limit + 1 }),
      bills.aggregate<{ _id: BillDoc['status']; n: number }>(count),
    ]);
    const n = (status: BillDoc['status']) => byStatus.find((x) => x._id === status)?.n ?? 0;
    const list = found.slice(0, q.limit);
    const last = list.at(-1);
    return {
      bills: list.map((b) => ({
        id: String(b._id),
        invoiceNumber: b.invoiceNumber,
        orderType: orderTypeOf(b),
        takeawayNumber: b.takeawayNumber ?? null,
        status: b.status,
        issuedAt: b.issuedAt.toISOString(),
        tables: b.tables,
        itemsText: b.lines.map((l) => `${l.quantity}x ${l.name}`).join(', '),
        hasCancelled: b.cancelled.length > 0,
        issuedBy: b.issuedBy.name,
        totalPaise: b.totalPaise,
      })),
      nextCursor: found.length > q.limit && last ? `${last.issuedAt.getTime()}_${String(last._id)}` : null,
      counts: { all: n('issued') + n('void'), issued: n('issued'), void: n('void') },
    };
  },
};
