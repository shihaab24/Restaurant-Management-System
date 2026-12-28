import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Bill as BillDto, Report, TakeawayQuote } from '@ahvanam/shared';
import { Bill, bills, Counter } from '../src/modules/billing/bill.models.js';
import { deliverDue } from '../src/modules/notifications/notifications.js';
import { Outlet } from '../src/modules/outlets/outlet.model.js';
import { Session, Ticket, tickets } from '../src/modules/sessions/session.models.js';
import { renderTemplate } from '../src/integrations/email/templates.js';
import {
  as,
  client,
  http,
  key,
  makeOutlet,
  outbox,
  restaurant,
  travel,
  useDatabase,
  type Client,
  type TestRestaurant,
} from './harness.js';

useDatabase();
let r: TestRestaurant;
beforeEach(async () => {
  r = await restaurant();
});
afterEach(() => vi.restoreAllMocks());

type Line = { itemId: string; optionId: string | null; addOnIds: string[]; quantity: number };
const quote = async (lines: Line[], who: Client = r.cashier) =>
  (await who.post('/takeaway/quote', { lines }).expect(200)).body as TakeawayQuote;
/** What the screen sends: the cart and the amounts the cashier saw. */
const seen = async (lines: Line[], replacesBillId: string | null = null) => {
  const q = await quote(lines);
  return {
    lines: lines.map((l, i) => ({ ...l, expectedAmountPaise: q.lines[i]!.amountPaise })),
    expectedTotalPaise: q.bill!.totalPaise,
    replacesBillId,
  };
};
const send = (body: object, headers = key(), who: Client = r.cashier) =>
  who.post('/takeaway/bills', body, headers);
const sell = async (lines: Line[] = [r.dal()], replaces: string | null = null) =>
  (await send(await seen(lines, replaces)).expect(201)).body as BillDto;
const voidBill = (who: Client, id: string, action: string, extra: object = {}) =>
  who.post(`/bills/${id}/void`, { action, reason: 'Wrong dish', ...extra });
const stored = async () => ({
  bills: await Bill.countDocuments({ outletId: r.outlet.outletId }),
  tickets: await Ticket.countDocuments({ outletId: r.outlet.outletId }),
  sessions: await Session.countDocuments({ outletId: r.outlet.outletId }),
  numbers: (await Counter.find({ outletId: r.outlet.outletId }).lean()).map((c) => c.value),
});
const dayId = async () => (await r.floor()).day.current.id as string;

describe('a takeaway (§8)', () => {
  it('makes the order, its ticket and its bill together, with the same tax as dine-in', async () => {
    const b = await sell([r.biryani(1), r.dal(1)]);
    const table = await r.bill((await r.order(0, null, [r.biryani(1), r.dal(1)])).sessionId);
    expect(b).toMatchObject({
      orderType: 'TAKEAWAY',
      takeawayNumber: 1,
      tables: [],
      tokens: [`${r.outlet.code}-TAKEAWAY-S001-K01`],
      waiters: ['Chetan'],
      sacCode: '996331',
      subtotalPaise: 49000,
      cgstPaise: 1225,
      sgstPaise: 1225,
      roundOffPaise: 50,
      totalPaise: 51500,
      printCount: 0,
    });
    for (const k of [
      'subtotalPaise',
      'taxablePaise',
      'cgstPaise',
      'sgstPaise',
      'totalPaise',
      'rateBp',
    ] as const)
      expect(b[k]).toBe(table[k]);
    expect(table).toMatchObject({ orderType: 'DINE_IN', takeawayNumber: null });
    // One row of numbers for both.
    expect([b, table].map((x) => Number(x.invoiceNumber.slice(-6)))).toEqual([1, 2]);
    // No table was used, and no table order exists.
    expect(await stored()).toMatchObject({ bills: 2, tickets: 2, sessions: 1 });
    expect((await Ticket.findOne({ orderType: 'TAKEAWAY' }).lean())!.servingTable).toBeUndefined();
  });
  it('can be made many times in a row, and starts again at 1 the next day', async () => {
    const first = [await sell(), await sell(), await sell()];
    expect(first.map((b) => b.takeawayNumber)).toEqual([1, 2, 3]);
    await r.cashier.post(`/days/${await dayId()}/close`).expect(200);
    await travel(new Date(Date.now() + 86_400_000).toISOString(), r.outlet.id, [r.cashier, r.waiter]);
    await r.cashier.post('/days/open').expect(200);
    const next = await sell();
    expect(next.takeawayNumber).toBe(1);
    expect(next.invoiceNumber.slice(-6)).toBe('000004');
  });
  it('does not take a number from the parties at the tables', async () => {
    await sell();
    expect((await r.order(0)).ticket.token).toContain('-T01-S001-K01');
  });
  it('is only for admins and cashiers of this outlet', async () => {
    const body = await seen([r.dal()]);
    await send(body, key(), r.admin).expect(201);
    for (const call of [
      () => r.waiter.get('/takeaway'),
      () => r.waiter.post('/takeaway/quote', { lines: [r.dal()] }),
      () => send(body, key(), r.waiter),
      () => r.waiter.get(`/takeaway/restart/${r.plain.id}`),
    ])
      await call().expect(403);
    const other = await client('cashier', await makeOutlet());
    await as(other.token, r.outlet.id).post('/takeaway/bills', body, key()).expect(404);
    await http.post(`/api/v1/outlets/${r.outlet.id}/takeaway/bills`).send(body).expect(401);
    expect((await stored()).bills).toBe(1);
  });
  it('uses only the dishes of its own outlet', async () => {
    const other = await restaurant();
    const q = await quote([other.dal()]);
    expect(q.lines[0]!.problem).toBeTruthy();
    expect(q.bill).toBeNull();
  });
});

describe('what the server refuses', () => {
  it('an empty cart, wrong quantities and choices that do not exist', async () => {
    const ok = await seen([r.dal()]);
    const line = ok.lines[0]!;
    const bad = (l: object) => ({ ...ok, lines: [{ ...line, ...l }] });
    await send({ ...ok, lines: [] }).expect(400);
    for (const quantity of [0, -1, 1.5, 100, '2']) await send(bad({ quantity })).expect(400);
    await send(bad({ unitPricePaise: 1 })).expect(400);
    await send(bad({ optionId: r.sized.options[0].id })).expect(422);
    await send(bad({ addOnIds: [r.sized.addOns[0].id] })).expect(422);
    await send(bad({ itemId: r.sized.id })).expect(422); // a portion is needed
    await send(bad({ itemId: r.cat })).expect(422);
    await r.cashier.post('/takeaway/bills', ok).expect(400); // no key
    expect(await stored()).toMatchObject({ bills: 0, tickets: 0, numbers: [] });
  });
  it('a day that is not open, or was forgotten', async () => {
    const body = await seen([r.dal()]);
    expect((await r.cashier.get('/takeaway')).body).toEqual({ day: 'open', missing: [] });
    const id = await dayId();
    await travel(new Date(Date.now() + 2 * 86_400_000).toISOString(), r.outlet.id, [r.cashier, r.waiter]);
    expect((await r.cashier.get('/takeaway')).body.day).toBe('overdue');
    expect((await send(body).expect(422)).body.error.code).toBe('PREVIOUS_DAY_OPEN');
    await r.cashier.post(`/days/${id}/close`).expect(200);
    expect((await r.cashier.get('/takeaway')).body.day).toBe('closed');
    expect((await send(body).expect(422)).body.error.code).toBe('DAY_NOT_OPEN');
    await r.cashier.post('/takeaway/quote', { lines: [r.dal()] }).expect(422);
    expect(await stored()).toMatchObject({ bills: 0, numbers: [] });
  });
  it('tax settings that are not complete, before a cart is filled', async () => {
    const body = await seen([r.dal()]);
    await Outlet.updateOne({ _id: r.outlet.outletId }, { $set: { 'tax.gstin': '' } });
    expect((await r.cashier.get('/takeaway')).body.missing).toHaveLength(1);
    expect((await send(body).expect(422)).body.error.code).toBe('BILLING_NOT_READY');
    await Outlet.updateOne(
      { _id: r.outlet.outletId },
      { $set: { 'tax.gstin': '27AAPFU0939F1ZV', 'tax.rates': [] } },
    );
    expect((await r.cashier.get('/takeaway')).body.missing).toEqual(['GST rate']);
    expect(await stored()).toMatchObject({ bills: 0, tickets: 0 });
  });
});

describe('a menu that changes while the cart is open', () => {
  const setPrice = async (pricePaise: number) => {
    await r.admin
      .put(`/menu/items/${r.plain.id}`, {
        name: { en: 'Dal' },
        description: {},
        categoryId: r.cat,
        diet: 'veg',
        imageUrl: null,
        choiceLabel: null,
        pricePaise,
        options: [],
        addOns: [],
      })
      .expect(200);
  };
  it('refuses another price, up or down, and shows the new one', async () => {
    const body = await seen([r.dal(2)]);
    for (const price of [12000, 9000]) {
      await setPrice(price);
      expect((await send(body).expect(409)).body.error.code).toBe('ORDER_CHANGED');
      expect((await quote([r.dal(2)])).lines[0]!.amountPaise).toBe(price * 2);
    }
    expect(await stored()).toMatchObject({ bills: 0, tickets: 0, numbers: [] });
    expect((await sell([r.dal(2)])).takeawayNumber).toBe(1);
  });
  it('compares every dish, because two changes can give the same total', async () => {
    const body = await seen([r.dal(1), r.biryani(1)]);
    const [a, b] = body.lines;
    a!.expectedAmountPaise += 100;
    b!.expectedAmountPaise -= 100;
    await send(body).expect(409);
  });
  it("refuses a total that is not the server's", async () => {
    const body = await seen([r.dal(1)]);
    await send({ ...body, expectedTotalPaise: 100 }).expect(409);
    await Outlet.updateOne({ _id: r.outlet.outletId }, { $set: { 'tax.rates.0.rateBp': 1800 } });
    await send(body).expect(409);
  });
  it('lists every dish that left the menu at once', async () => {
    const lines = [r.dal(1), r.biryani(1)];
    const body = await seen(lines);
    const state = (id: string, s: string) => r.admin.post(`/menu/items/${id}/state`, { state: s });
    await state(r.plain.id, 'hidden').expect(200);
    await state(r.sized.id, 'archived').expect(200);
    const q = await quote(lines);
    expect(q.lines.map((l) => l.problem)).toEqual([
      expect.stringContaining('Dal'),
      expect.stringContaining('Biryani'),
    ]);
    await send(body).expect(422);
    expect(await stored()).toMatchObject({ bills: 0, tickets: 0, numbers: [] });
  });
});

describe('exactly one bill', () => {
  it('for a double tap, a retry and a lost answer', async () => {
    const body = await seen([r.dal()]);
    const k = key();
    const same = await Promise.all([send(body, k), send(body, k), send(body, k)]);
    expect(same.map((x) => x.status)).toEqual([201, 201, 201]);
    const later = await send(body, k).expect(201);
    expect(new Set([...same, later].map((x) => x.body.invoiceNumber)).size).toBe(1);
    expect(await stored()).toMatchObject({ bills: 1, tickets: 1, numbers: [1] });
    // The answer is repeated even after the day was closed.
    await r.cashier.post(`/days/${await dayId()}/close`).expect(200);
    await send(body, k).expect(201);
  });
  it('never answers one order with the bill of another', async () => {
    const k = key();
    await send(await seen([r.dal()]), k).expect(201);
    const other = await send(await seen([r.dal(2)]), k).expect(422);
    expect(other.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    const forTable = key();
    await r.waiter
      .post(`/tables/${r.tables[0]}/tickets`, { expectedSessionId: null, lines: [r.dal()] }, forTable)
      .expect(201);
    const table = await send(await seen([r.dal()]), forTable).expect(422);
    expect(table.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await stored()).toMatchObject({ bills: 1, numbers: [1] });
  });
  it('gives two counters different numbers without gaps', async () => {
    const body = await seen([r.dal()]);
    const made = await Promise.all(
      Array.from({ length: 6 }, (_, i) => send(body, key(), i % 2 ? r.admin : r.cashier).expect(201)),
    );
    const sorted = (f: (b: BillDto) => number) => made.map((x) => f(x.body)).sort((a, b) => a - b);
    expect(sorted((b) => b.takeawayNumber!)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(sorted((b) => Number(b.invoiceNumber.slice(-6)))).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('keeps nothing and uses no number when any step fails', async () => {
    const old = await sell();
    await voidBill(r.cashier, old.id, 'restart').expect(200);
    const before = await stored();
    const body = await seen([r.dal()], old.id);
    const steps = [
      () => vi.spyOn(tickets, 'create'),
      () => vi.spyOn(bills, 'create'),
      () => vi.spyOn(bills, 'update'), // the last one, after the number was taken
    ];
    for (const step of steps) {
      const spy = step().mockRejectedValueOnce(new Error('forced'));
      await send(body).expect(500);
      expect(spy).toHaveBeenCalled();
      spy.mockRestore();
      expect(await stored()).toEqual(before);
    }
    const b = (await send(body).expect(201)).body as BillDto;
    expect([b.takeawayNumber, Number(b.invoiceNumber.slice(-6))]).toEqual([2, 2]);
  });
  it('is in the day that is being closed, or is refused', async () => {
    const id = await dayId();
    const body = await seen([r.dal()]);
    const [bill, close] = await Promise.all([send(body), r.cashier.post(`/days/${id}/close`)]);
    expect(close.status).toBe(200); // a takeaway never blocks closing
    expect([201, 422]).toContain(bill.status);
    await deliverDue();
    const mail = outbox.filter((m) => m.to === r.admin.email && /summary/.test(m.mail.subject)).at(-1)!;
    expect(mail.mail.text).toContain(`Takeaway: bills: ${bill.status === 201 ? 1 : 0}`);
  });
  it('stays on the open day after midnight, at the hour it was sold', async () => {
    const { day } = await r.floor();
    const date = day.current.date as string;
    const past = new Date(new Date(`${date}T00:20:00+05:30`).getTime() + 86_400_000);
    await travel(past.toISOString(), r.outlet.id, [r.cashier, r.waiter]);
    expect((await sell()).businessDate).toBe(date);
    const rep = (await r.cashier.get(`/reports?period=day&date=${date}`).expect(200)).body as Report;
    expect(rep.takeaway.hours).toEqual([{ hour: 0, billCount: 1, billedPaise: 10500 }]);
  });
});

describe('printing', () => {
  it('marks every copy after the first, and keeps the bill when a print fails', async () => {
    const b = await sell();
    const print = async (path = '') => (await r.cashier.post(`/bills/${b.id}/print${path}`).expect(200)).body;
    expect((await print()).duplicate).toBe(false);
    await print('/failed');
    expect((await print()).duplicate).toBe(false);
    expect((await print()).duplicate).toBe(true);
    expect((await r.cashier.get(`/bills/${b.id}`)).body).toMatchObject({ status: 'issued', printCount: 2 });
  });
});

describe('voiding a takeaway (§10)', () => {
  it('never reopens a table, and never starts a table order again as a takeaway', async () => {
    const t = await sell();
    expect((await voidBill(r.cashier, t.id, 'reopen').expect(422)).body.error.code).toBe('NO_TABLE');
    const d = await r.bill((await r.order(0)).sessionId);
    expect((await voidBill(r.cashier, d.id, 'restart').expect(422)).body.error.code).toBe('NOT_TAKEAWAY');
    await r.cashier.post(`/bills/${t.id}/void`, { action: 'void_only', reason: ' ' }).expect(400);
    await voidBill(r.waiter, t.id, 'void_only').expect(403);
    expect((await r.cashier.get(`/bills/${t.id}`)).body.status).toBe('issued');
  });
  it('makes a corrected bill with the same takeaway number', async () => {
    const t = await sell([r.dal(2), r.biryani(1)]);
    const { corrected } = (
      await voidBill(r.cashier, t.id, 'correct', {
        removals: [{ lineId: t.lines[0]!.id, quantity: 1 }],
      }).expect(200)
    ).body as { corrected: BillDto };
    expect(corrected).toMatchObject({
      orderType: 'TAKEAWAY',
      takeawayNumber: 1,
      tokens: t.tokens,
      subtotalPaise: 49000,
      replaces: { invoiceNumber: t.invoiceNumber },
    });
    // Starting a corrected bill again brings what was on it, not what was first ordered.
    await voidBill(r.cashier, corrected.id, 'restart').expect(200);
    const again = (await r.cashier.get(`/takeaway/restart/${corrected.id}`).expect(200)).body;
    expect(again.lines).toEqual([r.dal(1), r.biryani(1)]);
  });
  it('can be started again once, at the prices of now, and tells the admins', async () => {
    const mark = outbox.length;
    const t = await sell([r.biryani(2)]);
    await r.cashier.get(`/takeaway/restart/${t.id}`).expect(409); // not voided yet
    const v = (await voidBill(r.cashier, t.id, 'restart').expect(200)).body;
    expect(v).toMatchObject({ corrected: null, reopenedSessionId: null, bill: { status: 'void' } });
    const { lines, billId } = (await r.cashier.get(`/takeaway/restart/${t.id}`).expect(200)).body;
    expect(lines).toEqual([r.biryani(2)]);
    const next = await sell([...lines, r.dal()], billId);
    expect(next).toMatchObject({ takeawayNumber: 2, replaces: { invoiceNumber: t.invoiceNumber } });
    expect((await r.cashier.get(`/bills/${t.id}`)).body.replacedBy.invoiceNumber).toBe(next.invoiceNumber);
    await r.cashier.get(`/takeaway/restart/${t.id}`).expect(409);
    expect((await send(await seen([r.dal()], t.id)).expect(409)).body.error.code).toBe('CANNOT_REPLACE');
    await deliverDue();
    const mail = outbox.slice(mark).filter((m) => m.to === r.admin.email && /void/i.test(m.mail.subject));
    expect(mail).toHaveLength(1);
    expect(mail[0]!.mail.text).toContain('Takeaway 1');
    expect(mail[0]!.mail.text).toContain('To be entered again as a new takeaway');
  });
  it('is for the cashier while the day is open, and for an admin afterwards', async () => {
    const [a, b, c] = [await sell(), await sell(), await sell()];
    await voidBill(r.cashier, a.id, 'restart').expect(200);
    const id = await dayId();
    await r.cashier.post(`/days/${id}/close`).expect(200);
    await voidBill(r.cashier, b.id, 'void_only').expect(403);
    await voidBill(r.admin, b.id, 'restart').expect(422);
    await voidBill(r.admin, b.id, 'void_only').expect(200);
    await voidBill(r.admin, c.id, 'correct', {
      removals: [{ lineId: c.lines[0]!.id, quantity: 1 }],
    }).expect(422); // nothing would be left
    await r.cashier.get(`/takeaway/restart/${a.id}`).expect(409);
  });
});

describe('history', () => {
  it('finds takeaways by type, token, number and invoice', async () => {
    const [one, two] = [await sell(), await sell([r.biryani(1)])];
    const table = await r.bill((await r.order(0)).sessionId);
    // As it was saved before takeaway existed.
    await Bill.collection.updateOne(
      { invoiceNumber: table.invoiceNumber },
      { $unset: { orderType: 1, takeawayNumber: 1 } },
    );
    const find = async (q: string) => {
      const { bills: list, counts } = (await r.cashier.get(`/bills?${q}`).expect(200)).body;
      expect(counts.all).toBe(list.length);
      return (list as BillDto[]).map((b) => b.invoiceNumber).sort();
    };
    const numbers = (...b: BillDto[]) => b.map((x) => x.invoiceNumber).sort();
    expect(await find('')).toEqual(numbers(one, two, table));
    expect(await find('orderType=TAKEAWAY')).toEqual(numbers(one, two));
    expect(await find('orderType=DINE_IN')).toEqual(numbers(table));
    expect(await find(`q=${two.tokens[0]}`)).toEqual(numbers(two));
    expect(await find('q=takeaway%202')).toEqual(numbers(two));
    expect(await find(`q=${encodeURIComponent(one.invoiceNumber)}`)).toEqual(numbers(one));
    await r.cashier.get('/bills?orderType=OTHER').expect(400);
    const list = (await r.cashier.get('/bills?orderType=TAKEAWAY').expect(200)).body.bills;
    expect(list[0]).toMatchObject({ orderType: 'TAKEAWAY', takeawayNumber: 2, tables: [] });
    expect((await r.cashier.get(`/bills/${table.id}`)).body).toMatchObject({
      orderType: 'DINE_IN',
      takeawayNumber: null,
    });
  });
});

describe('figures (§11)', () => {
  it('always add up to the totals, with voided bills apart', async () => {
    const away = [await sell([r.dal(3)]), await sell([r.biryani(1), r.dal(1)])];
    const gone = await sell([r.dal(9)]);
    await voidBill(r.cashier, gone.id, 'void_only').expect(200);
    const tables = [
      await r.bill((await r.order(0, null, [r.biryani(2)])).sessionId),
      await r.bill((await r.order(1)).sessionId),
    ];
    await Bill.collection.updateOne(
      { invoiceNumber: tables[1]!.invoiceNumber },
      { $unset: { orderType: 1 } },
    );
    const { day } = await r.floor();
    const sum = (list: BillDto[], f: (b: BillDto) => number) => list.reduce((n, b) => n + f(b), 0);
    const total = sum([...away, ...tables], (b) => b.totalPaise);
    const share = Math.round((sum(away, (b) => b.totalPaise) * 10_000) / total);
    const figures = (list: BillDto[], shareBp: number, voids: BillDto[]) => ({
      billCount: list.length,
      billedPaise: sum(list, (b) => b.totalPaise),
      netPaise: sum(list, (b) => b.taxablePaise),
      gstPaise: sum(list, (b) => b.cgstPaise + b.sgstPaise),
      averagePaise: Math.round(sum(list, (b) => b.totalPaise) / list.length),
      shareBp,
      voidedBills: voids.length,
      voidedPaise: sum(voids, (b) => b.totalPaise),
    });
    for (const period of ['day', 'week', 'month', 'quarter', 'year']) {
      const rep = (await r.cashier.get(`/reports?period=${period}&date=${day.current.date}`).expect(200))
        .body as Report;
      const { dineIn, takeaway } = rep.byType;
      expect(takeaway).toEqual(figures(away, share, [gone]));
      expect(dineIn).toEqual(figures(tables, 10_000 - share, []));
      for (const k of [
        'billCount',
        'billedPaise',
        'netPaise',
        'gstPaise',
        'voidedBills',
        'voidedPaise',
      ] as const)
        expect(dineIn[k] + takeaway[k]).toBe(rep.metrics[k]);
      expect(rep.takeaway.topItems.map((i) => [i.name, i.quantity])).toEqual([
        ['Dal', 4],
        ['Biryani', 1],
      ]);
      expect(sum(away, () => 1)).toBe(rep.takeaway.hours.reduce((n, h) => n + h.billCount, 0));
    }
    await r.cashier.post(`/days/${day.current.id}/close`).expect(200);
    await deliverDue();
    const text = outbox.filter((m) => m.to === r.admin.email && /summary/.test(m.mail.subject)).at(-1)!.mail
      .text;
    expect(text).toContain('Takeaway: bills: 2');
    expect(text).toContain('Dine-in: bills: 2');
    expect(text).toContain('Takeaway item 1: Dal × 4');
    expect(text).toContain('Takeaway busy hours: ');
  });
  it('are zero on a day without sales', async () => {
    const { day } = await r.floor();
    const rep = (await r.cashier.get(`/reports?period=day&date=${day.current.date}`)).body as Report;
    expect([rep.byType.dineIn.shareBp, rep.byType.takeaway.shareBp]).toEqual([0, 0]);
    expect(rep.takeaway).toEqual({ topItems: [], hours: [] });
  });
  it('can still write a summary that was waiting before takeaway was added', () => {
    const mail = renderTemplate('daily-summary', {
      outlet: 'X',
      timezone: 'Asia/Kolkata',
      date: '2026-12-01',
      metrics: {
        billedPaise: 100,
        netPaise: 100,
        gstPaise: 0,
        billCount: 1,
        averagePaise: 100,
        cancelledItems: 0,
        cancelledPaise: 0,
        voidedBills: 0,
        voidedPaise: 0,
      },
      openedAt: '2026-12-01T05:00:00Z',
      openedBy: 'A',
      closedAt: '2026-12-01T17:00:00Z',
      closedBy: 'A',
      closedLate: false,
      topItems: [],
    });
    expect(mail.text).toContain('Bills: 1');
    expect(mail.text).not.toContain('Takeaway');
  });
});
