/** Faults from the bug sheet about tables, orders, days and bills. The number is the row in the sheet. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Bill, FloorTable, Report } from '@ahvanam/shared';
import { dayService } from '../src/modules/days/day.service.js';
import { deliverDue } from '../src/modules/notifications/notifications.js';
import {
  TAX,
  as,
  dish,
  key,
  makeOutlet,
  outbox,
  restaurant,
  travel,
  useDatabase,
  type TestRestaurant,
} from './harness.js';

useDatabase();
let r: TestRestaurant;
beforeEach(async () => {
  r = await restaurant();
});
const voidBill = async (id: string, body: object) =>
  (await r.cashier.post(`/bills/${id}/void`, body).expect(200)).body as {
    bill: Bill;
    corrected: Bill | null;
    reopenedSessionId: string | null;
  };
const reopen = { action: 'reopen', reason: 'guest ordered more' };

describe('bills', () => {
  it('3: keeps removed dishes away when a corrected bill is reopened', async () => {
    const { sessionId } = await r.order(0, null, [r.dal(3), r.biryani(1)]);
    const first = await r.bill(sessionId);
    const dal = first.lines.find((l) => l.name === 'Dal')!;
    const biryani = first.lines.find((l) => l.name === 'Biryani')!;
    const { corrected } = await voidBill(first.id, {
      action: 'correct',
      reason: 'never served',
      removals: [
        { lineId: dal.id, quantity: 2 },
        { lineId: biryani.id, quantity: 1 },
      ],
    });
    expect(corrected!.subtotalPaise).toBe(10000);
    const again = await voidBill(corrected!.id, reopen);
    const session = await r.session(again.reopenedSessionId!);
    expect(session.itemCount).toBe(1);
    const lines = session.tickets[0].lines as { cancelledQuantity: number; cancellations: object[] }[];
    expect(lines.map((l) => l.cancelledQuantity)).toEqual([2, 1]);
    expect(lines[0]!.cancellations[0]).toMatchObject({ quantity: 2, reason: 'never served' });
    const next = await r.bill(sessionId);
    expect(next.totalPaise).toBe(corrected!.totalPaise);
    expect(next.lines).toHaveLength(1);
    expect(next.cancelled.map((c) => [c.name, c.quantity])).toEqual([
      ['Dal', 2],
      ['Biryani', 1],
    ]);
  });
  it('9: links a voided bill to the bill that replaces it after a merge', async () => {
    const [a, b] = [await r.order(0), await r.order(1)];
    const [one, two] = [await r.bill(a.sessionId), await r.bill(b.sessionId)];
    await voidBill(one.id, reopen);
    await voidBill(two.id, reopen);
    await r.order(2);
    await r.cashier.post('/tables/merge', { tableIds: [r.tables[0], r.tables[1], r.tables[2]] }).expect(200);
    const table = ((await r.floor()).tables as FloorTable[]).find((t) => t.id === r.tables[0])!;
    const joined = await r.bill(table.session!.id);
    for (const old of [one, two])
      expect((await r.cashier.get(`/bills/${old.id}`)).body.replacedBy?.invoiceNumber).toBe(
        joined.invoiceNumber,
      );
  });
  it('19: refuses to bill another total than the one on the screen', async () => {
    const { sessionId } = await r.order(0);
    const { version, totalPaise } = (await r.cashier.get(`/sessions/${sessionId}/bill-preview`)).body;
    const today = (await r.cashier.get('/days/current')).body.today as string;
    await r.admin.post('/tax/rates', { rateBp: 1800, effectiveFrom: today }).expect(200);
    const send = (expectedTotalPaise: number) =>
      r.cashier.post(`/sessions/${sessionId}/bills`, { expectedVersion: version, expectedTotalPaise }, key());
    expect((await send(totalPaise).expect(409)).body.error.code).toBe('TOTAL_CHANGED');
    const now = (await r.cashier.get(`/sessions/${sessionId}/bill-preview`)).body.totalPaise;
    expect((await send(now).expect(201)).body.totalPaise).toBe(now);
  });
  it('81: a print that failed is not a copy', async () => {
    const bill = await r.bill((await r.order(0)).sessionId);
    const print = (path = '') => r.cashier.post(`/bills/${bill.id}/print${path}`);
    expect((await print().expect(200)).body).toEqual({ duplicate: false, printCount: 1 });
    expect((await print('/failed').expect(200)).body.printCount).toBe(0);
    await print('/failed').expect(404);
    expect((await print()).body.duplicate).toBe(false);
    expect((await print()).body.duplicate).toBe(true);
  });
  it('98: finds one table exactly, not every table that starts the same', async () => {
    const more = (await r.admin.post('/tables', { label: 'T010', seats: 2 }).expect(201)).body.id;
    const other = (
      await r.waiter
        .post(`/tables/${more}/tickets`, { expectedSessionId: null, lines: [r.dal()] }, key())
        .expect(201)
    ).body.sessionId;
    await r.bill(other);
    await r.bill((await r.order(0)).sessionId);
    for (const q of ['table=T01', 'q=T01', 'q=t01'])
      expect((await r.cashier.get(`/bills?${q}`).expect(200)).body.bills.map((b: Bill) => b.tables)).toEqual([
        ['T01'],
      ]);
    expect((await r.cashier.get('/bills?q=S001')).body.bills).toHaveLength(1);
  });
  it('99: keeps a corrected bill at the hour of the sale', async () => {
    await travel('2027-10-05T07:30:00Z', r.outlet.id, [r.cashier, r.waiter, r.admin]); // 1 pm in India
    const day = (await r.cashier.get('/days/current')).body.current;
    await r.cashier.post(`/days/${day.id}/close`).expect(200);
    await r.cashier.post('/days/open').expect(200);
    const bill = await r.bill((await r.order(0, null, [r.dal(2)])).sessionId);
    await travel('2027-10-05T12:30:00Z', r.outlet.id, [r.cashier]); // 6 pm
    await voidBill(bill.id, {
      action: 'correct',
      reason: 'one was not served',
      removals: [{ lineId: bill.lines[0]!.id, quantity: 1 }],
    });
    const report = (await r.cashier.get('/reports?period=day&date=2027-10-05').expect(200)).body as Report;
    expect(report.trend.filter((t) => t.billCount).map((t) => t.label)).toEqual(['1 pm']);
  });
  it('103: counts a renamed dish once, under its new name', async () => {
    await r.bill((await r.order(0)).sessionId);
    await r.admin.put(`/menu/items/${r.plain.id}`, dish(r.cat, 'Dal Fry', 10000)).expect(200);
    await r.bill((await r.order(0)).sessionId);
    const date = (await r.cashier.get('/days/current')).body.today;
    const report = (await r.cashier.get(`/reports?period=day&date=${date}`)).body as Report;
    expect(report.topItems).toEqual([{ id: r.plain.id, name: 'Dal Fry', quantity: 2 }]);
  });
  it('6: refuses a bill prefix that another outlet has used before', async () => {
    const second = await makeOutlet({ organizationId: r.outlet.organizationId });
    const admin2 = as(r.admin.token, second.id);
    await r.bill((await r.order(0)).sessionId);
    await r.admin
      .put('/tax', { ...TAX, address: '1 Test Road, Guntur 522001', invoicePrefix: 'NEW' })
      .expect(200);
    const take = (invoicePrefix: string) =>
      admin2.put('/tax', { ...TAX, address: '1 Test Road, Guntur 522001', invoicePrefix });
    expect((await take(r.outlet.prefix).expect(409)).body.error.code).toBe('PREFIX_IN_USE');
    await take('NEW').expect(409);
    await take('OK2').expect(200);
  });
});

describe('orders and tables', () => {
  it('55: removes an empty table for good and keeps its history', async () => {
    const { sessionId } = await r.order(0);
    await r.admin.post(`/tables/${r.tables[0]}/remove`).expect(422);
    const bill = await r.bill(sessionId);
    await r.cashier.post(`/tables/${r.tables[0]}/remove`).expect(403);
    await r.admin.post(`/tables/${r.tables[0]}/remove`).expect(200);
    const labels = (await r.admin.get('/tables')).body.tables.map((t: FloorTable) => t.label);
    expect(labels).toEqual(['T02', 'T03', 'T04']);
    expect((await r.cashier.get(`/bills/${bill.id}`).expect(200)).body.tables).toEqual(['T01']);
    await r.admin.post(`/tables/${r.tables[0]}/status`, { status: 'active' }).expect(404);
    await r.admin.post('/tables', { label: 'T01', seats: 6 }).expect(201);
  });
  it('56, 57: a cashier takes an order from start to bill', async () => {
    const { sessionId } = await r.order(0, null, [r.dal(2)], r.cashier);
    const bill = await r.bill(sessionId);
    expect(bill.waiters).toEqual(['Chetan']);
  });
  it('85: explains the limit when an order is too long', async () => {
    const lines = Array.from({ length: 61 }, () => r.dal());
    const res = await r.waiter
      .post(`/tables/${r.tables[0]}/tickets`, { expectedSessionId: null, lines }, key())
      .expect(400);
    expect(JSON.stringify(res.body)).toMatch(/at most 60 different dishes/);
  });
  it('71: seats several parties at the same moment, each with its own number', async () => {
    const all = await Promise.all([0, 1, 2, 3].map((t) => r.order(t)));
    const numbers = await Promise.all(all.map(async (x) => (await r.session(x.sessionId)).number));
    expect(numbers.sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('a day that was not closed', () => {
  it('75, 58: takes no new party, lets running tables finish, and reminds the people in charge once', async () => {
    const { sessionId } = await r.order(0);
    const { today } = (await r.cashier.get('/days/current')).body;
    const next = new Date(new Date(`${today}T00:00:00+05:30`).getTime() + 34 * 3_600_000);
    await travel(next.toISOString(), r.outlet.id, [r.cashier, r.waiter]);
    const res = await r.waiter
      .post(`/tables/${r.tables[1]}/tickets`, { expectedSessionId: null, lines: [r.dal()] }, key())
      .expect(422);
    expect(res.body.error.code).toBe('PREVIOUS_DAY_OPEN');
    await r.order(0, sessionId);
    const mark = outbox.length;
    await dayService.remindOverdue();
    await dayService.remindOverdue();
    await deliverDue();
    const mine = [r.admin.email, r.cashier.email, r.waiter.email];
    const sent = outbox
      .slice(mark)
      .filter((m) => /was not closed/.test(m.mail.subject) && mine.includes(m.to));
    expect(sent.map((m) => m.to).sort()).toEqual([r.admin.email, r.cashier.email].sort());
    await r.bill(sessionId);
    const { current } = (await r.cashier.get('/days/current')).body;
    await r.cashier.post(`/days/${current.id}/close`).expect(200);
    await r.cashier.post('/days/open').expect(200);
    await r.order(1);
  });
  it('102: lists older days a page at a time', async () => {
    const first = (await r.cashier.get('/days').expect(200)).body;
    expect(first.older).toBe(false);
    expect((await r.cashier.get(`/days?before=${first.days[0].date}`)).body.days).toEqual([]);
  });
});
