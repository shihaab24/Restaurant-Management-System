import { dietOf, type SubmitTicket } from '@ahvanam/shared';
import { now } from '../../common/clock.js';
import { inTransaction, newId, oid, type Tenant, type Tx } from '../../common/db.js';
import { AppError, conflict, notFound, rule } from '../../common/errors.js';
import type { Staff } from '../../common/http.js';
import { checkSameRequest, type Idempotency } from '../../common/idempotency.js';
import { categories, items } from '../menu/menu.models.js';
import { outletService } from '../outlets/outlet.service.js';
import { sessions, tickets, type LineDoc } from '../sessions/session.models.js';
import { changeSession, sessionService, ticketDto } from '../sessions/session.service.js';
import { tables } from '../tables/table.model.js';

/**
 * Names and prices come from the menu in the database. The client sends only ids and quantities. A line that
 * cannot be ordered gives the reason in its place, so a screen can show all of them at once.
 */
export async function checkLines(
  t: Tenant,
  input: SubmitTicket['lines'],
  tx?: Tx,
): Promise<(LineDoc | AppError)[]> {
  const [found, cats] = [
    await items.find(t, { _id: { $in: input.map((l) => oid(l.itemId)) } }, tx),
    await categories.find(t, {}, tx),
  ];
  return input.map((l) => {
    const item = found.find((i) => String(i._id) === l.itemId);
    if (!item || item.state !== 'visible')
      return rule(
        'ITEM_UNAVAILABLE',
        `${item?.name.en ?? 'A dish'} is no longer on the menu. Remove it from the cart.`,
        { itemId: l.itemId },
      );
    const option = item.options.find((o) => String(o._id) === l.optionId);
    if (item.choiceLabel ? !option : l.optionId !== null)
      return rule(
        'CHOICE_CHANGED',
        `The choices for ${item.name.en} have changed. Add it to the cart again.`,
        { itemId: l.itemId },
      );
    const addOns = l.addOnIds.flatMap((id) => {
      const a = item.addOns.find((x) => String(x._id) === id);
      return a ? [{ addOnId: a._id, name: a.name.en, pricePaise: a.pricePaise }] : [];
    });
    if (addOns.length < l.addOnIds.length)
      return rule(
        'ADD_ON_CHANGED',
        `An add-on for ${item.name.en} is no longer offered. Add it to the cart again.`,
        { itemId: l.itemId },
      );
    return {
      _id: newId(),
      itemId: item._id,
      name: item.name.en,
      category: cats.find((c) => c._id.equals(item.categoryId))?.name.en ?? '',
      option: option?.name.en ?? null,
      optionId: option?._id ?? null,
      diet: dietOf(item.diet),
      unitPricePaise: option ? option.pricePaise : item.pricePaise!,
      addOns,
      quantity: l.quantity,
      cancelledQuantity: 0,
      cancellations: [],
    };
  });
}
/** The same, for saving: the first line that cannot be ordered stops everything. */
export async function priceLines(tx: Tx, t: Tenant, input: SubmitTicket['lines']): Promise<LineDoc[]> {
  return (await checkLines(t, input, tx)).map((l) => {
    if (l instanceof AppError) throw l;
    return l;
  });
}
export const pad = (n: number, w: number) => String(n).padStart(w, '0');

export const orderService = {
  async submit(s: Staff, tableId: string, input: SubmitTicket, key: Idempotency) {
    const outlet = await outletService.load(s);
    return inTransaction(async (tx) => {
      const before = await tickets.findOne(s, { idempotencyKey: key.key }, tx);
      if (before) {
        checkSameRequest(before, key);
        return { ticket: ticketDto(before), sessionId: String(before.sessionId), replayed: true };
      }
      const table = await tables.findOne(s, { _id: oid(tableId) }, tx);
      if (!table) throw notFound('That table');
      const current = await sessions.findOne(s, { active: true, tableIds: table._id }, tx);
      // An old cart must never land on a different party's bill without the waiter agreeing (§20).
      if (String(current?._id ?? '') !== (input.expectedSessionId ?? ''))
        throw conflict(
          'PARTY_CHANGED',
          current
            ? `${table.label} already has an order running. Check it before adding yours.`
            : `The last order on ${table.label} has ended. Confirm this is a new party.`,
          { sessionId: current ? String(current._id) : null },
        );
      const lines = await priceLines(tx, s, input.lines);
      const session = current
        ? await changeSession(tx, s, current._id, null, { $inc: { ticketCount: 1 } })
        : await sessionService.start(tx, s, table);
      const made = await tickets.create(
        s,
        {
          sessionId: session._id,
          dayId: session.dayId,
          businessDate: session.businessDate,
          orderType: 'DINE_IN',
          token: `${outlet.code}-${table.label}-S${pad(session.number, 3)}-K${pad(session.ticketCount, 2)}`,
          servingTable: { id: table._id, label: table.label },
          waiter: s.actor,
          submittedAt: now(),
          lines,
          idempotencyKey: key.key,
          requestHash: key.hash,
        },
        tx,
      );
      tx.emit('order.ticket.submitted', s.outletId, session._id, session.version);
      return { ticket: ticketDto(made), sessionId: String(session._id), replayed: false };
    });
  },
};
