import type { z } from 'zod';
import {
  computeBill,
  lineTotal,
  orderTypeOf,
  TAKEAWAY_MARK,
  type Bill,
  type TakeawayRequest,
  type TaxConfig,
  type api,
} from '@ahvanam/shared';
import { now } from '../../common/clock.js';
import { inTransaction, newId, oid, type Tenant, type Tx } from '../../common/db.js';
import { AppError, conflict, notFound, rule } from '../../common/errors.js';
import type { Staff } from '../../common/http.js';
import { checkSameRequest, type Idempotency } from '../../common/idempotency.js';
import { bills, type BillDoc } from '../billing/bill.models.js';
import { issue, linesOf, toDto } from '../billing/bill.service.js';
import { days, type DayDoc } from '../days/day.model.js';
import { dayService, startOnOpenDay } from '../days/day.service.js';
import { checkLines, pad, priceLines } from '../orders/order.service.js';
import { outletService, taxConfig } from '../outlets/outlet.service.js';
import { tickets, type LineDoc } from '../sessions/session.models.js';

/** The tax settings that would be used now, or the names of the details that are missing. */
async function taxNow(t: Tenant, date: string): Promise<{ tax: TaxConfig | null; missing: string[] }> {
  const o = await outletService.load(t);
  try {
    return { tax: taxConfig(o, date), missing: [] };
  } catch (e) {
    if (!(e instanceof AppError) || e.code !== 'BILLING_NOT_READY') throw e;
    return { tax: null, missing: (e.details as { missing: string[] }).missing };
  }
}
const changed = () =>
  conflict('ORDER_CHANGED', 'A price or the GST settings changed. Check the new total, then confirm again.');

/** The voided takeaway a new one was started from, as long as it still waits for its replacement. */
async function voidedForRestart(tx: Tx, t: Tenant, id: string, day: DayDoc): Promise<BillDoc> {
  const b = await bills.findOne(t, { _id: oid(id) }, tx);
  if (!b) throw notFound('The voided bill');
  if (b.void?.action !== 'restart' || b.replacedById || !b.dayId.equals(day._id))
    throw conflict(
      'CANNOT_REPLACE',
      `${b.invoiceNumber} was already replaced, or its day has ended. Generate this bill as a new takeaway.`,
    );
  return b;
}

export const takeawayService = {
  async state(s: Staff): Promise<z.input<typeof api.takeawayState>> {
    const { today, current } = await dayService.state(s);
    return {
      day: !current ? 'closed' : current.overdue ? 'overdue' : 'open',
      missing: (await taxNow(s, current?.date ?? today)).missing,
    };
  },

  /** What the bill would be right now. Nothing is saved. */
  async quote(
    s: Staff,
    { lines }: z.output<typeof api.takeawayQuoteRequest>,
  ): Promise<z.input<typeof api.takeawayQuote>> {
    const day = await days.findOne(s, { status: 'open' });
    if (!day) throw rule('DAY_NOT_OPEN', 'Open the day first');
    const tax = taxConfig(await outletService.load(s), day.date);
    const checked = await checkLines(s, lines);
    const good = checked.filter((l): l is LineDoc => !(l instanceof AppError));
    return {
      lines: checked.map((l, i) =>
        l instanceof AppError
          ? {
              name: '',
              option: null,
              addOns: [],
              quantity: lines[i]!.quantity,
              unitPricePaise: 0,
              amountPaise: 0,
              problem: l.message,
            }
          : { ...l, amountPaise: lineTotal(l), problem: null },
      ),
      bill:
        good.length === lines.length
          ? { rateBp: tax.rateBp, priceMode: tax.priceMode, ...computeBill(good, tax) }
          : null,
    };
  },

  /**
   * The order, its ticket and its bill in one transaction, so they exist together or not at all. A takeaway
   * has no table session: nothing becomes occupied, and nothing has to be closed before the day is.
   */
  async create(s: Staff, input: TakeawayRequest, key: Idempotency): Promise<Bill> {
    const o = await outletService.load(s);
    const made = await inTransaction(async (tx) => {
      const before = await bills.findOne(s, { idempotencyKey: key.key }, tx);
      const used = before ?? (await tickets.findOne(s, { idempotencyKey: key.key }, tx));
      if (used) checkSameRequest(used, key);
      if (before) return before;

      const lines = await priceLines(
        tx,
        s,
        input.lines.map(({ expectedAmountPaise: _seen, ...l }) => l),
      );
      // Two changes can cancel out in the total, so every line is compared too.
      if (lines.some((l, i) => lineTotal(l) !== input.lines[i]!.expectedAmountPaise)) throw changed();
      const day = await startOnOpenDay(tx, s, 'takeawayCount');
      const tax = taxConfig(o, day.date);
      if (computeBill(lines, tax).totalPaise !== input.expectedTotalPaise) throw changed();
      const old = input.replacesBillId ? await voidedForRestart(tx, s, input.replacesBillId, day) : null;

      const number = day.takeawayCount!;
      const order = {
        sessionId: newId(), // shared by the ticket and the bill, and by nothing else
        dayId: day._id,
        businessDate: day.date,
        orderType: 'TAKEAWAY' as const,
        takeawayNumber: number,
        idempotencyKey: key.key,
        requestHash: key.hash,
      };
      const ticket = await tickets.create(
        s,
        {
          ...order,
          token: `${o.code}-${TAKEAWAY_MARK}-S${pad(number, 3)}-K01`,
          waiter: s.actor,
          submittedAt: now(),
          lines,
        },
        tx,
      );
      const bill = await issue(tx, s, o, tax, {
        ...order,
        startedAt: ticket.submittedAt,
        tables: [],
        tokens: [ticket.token],
        waiters: [s.actor.name],
        lines: linesOf([ticket]),
        cancelled: [],
        removed: [],
        replacesId: old?._id ?? null,
      });
      if (old) await bills.update(s, { _id: old._id }, { $set: { replacedById: bill._id } }, tx);
      tx.emit('billing.bill.issued', s.outletId, bill._id);
      return bill;
    });
    return toDto(s, made);
  },

  /** The dishes of a voided takeaway as a new cart. It can be asked again if the first answer was lost. */
  async restart(s: Staff, billId: string): Promise<z.input<typeof api.takeawayRestart>> {
    const b = await bills.findOne(s, { _id: oid(billId) });
    if (!b || orderTypeOf(b) !== 'TAKEAWAY') throw notFound('That takeaway');
    const day = await days.findOne(s, { _id: b.dayId });
    if (b.void?.action !== 'restart' || b.replacedById || day?.status !== 'open')
      throw conflict('CANNOT_RESTART', `${b.invoiceNumber} cannot be started again`);
    const ordered = (await tickets.find(s, { sessionId: b.sessionId })).flatMap((t) => t.lines);
    return {
      billId: String(b._id),
      invoiceNumber: b.invoiceNumber,
      // What was billed, because a corrected bill has fewer dishes than its order.
      lines: b.lines.flatMap((l) => {
        const from = ordered.find((x) => x._id.equals(l._id));
        return from
          ? [
              {
                itemId: String(from.itemId),
                optionId: from.optionId ? String(from.optionId) : null,
                addOnIds: from.addOns.map((a) => String(a.addOnId)),
                quantity: l.quantity,
              },
            ]
          : [];
      }),
    };
  },
};
