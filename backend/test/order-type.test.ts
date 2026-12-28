import mongoose from 'mongoose';
import { beforeEach, describe, expect, it } from 'vitest';
import { markDineIn, refusal } from '../src/migrations/order-type.js';
import { restaurant, useDatabase, type TestRestaurant } from './harness.js';

useDatabase();
let r: TestRestaurant;
const db = () => mongoose.connection.db!;
const everything = async () => ({
  tickets: await db().collection('orderTickets').find().sort({ _id: 1 }).toArray(),
  bills: await db().collection('bills').find().sort({ _id: 1 }).toArray(),
});
const withoutType = (x: Awaited<ReturnType<typeof everything>>) =>
  [...x.tickets, ...x.bills].map(({ orderType: _o, ...rest }) => rest);

describe('marking old records as dine-in', () => {
  beforeEach(async () => {
    r = await restaurant();
    for (const t of [0, 1, 2]) await r.bill((await r.order(t)).sessionId);
    for (const c of ['orderTickets', 'bills'])
      await db()
        .collection(c)
        .updateMany({}, { $unset: { orderType: 1, takeawayNumber: 1 } });
  });
  it('only counts in a dry run', async () => {
    const before = await everything();
    const n = before.bills.length;
    expect(await markDineIn(db(), { apply: false })).toEqual({
      orderTickets: { all: n, withoutType: n, changed: 0 },
      bills: { all: n, withoutType: n, changed: 0 },
    });
    expect(await everything()).toEqual(before);
  });
  it('writes only the type, in small batches, and does nothing the second time', async () => {
    const before = await everything();
    const n = before.bills.length;
    const first = await markDineIn(db(), { apply: true, batch: 2 });
    expect([first.orderTickets.changed, first.bills.changed]).toEqual([n, n]);
    const after = await everything();
    expect([...after.tickets, ...after.bills].every((d) => d.orderType === 'DINE_IN')).toBe(true);
    expect(withoutType(after)).toEqual(withoutType(before));
    const second = await markDineIn(db(), { apply: true });
    expect([second.bills.withoutType, second.bills.changed, second.orderTickets.changed]).toEqual([0, 0, 0]);
  });
  it('leaves a takeaway as it is', async () => {
    const q = (await r.cashier.post('/takeaway/quote', { lines: [r.dal()] }).expect(200)).body;
    await r.cashier
      .post(
        '/takeaway/bills',
        {
          lines: [{ ...r.dal(), expectedAmountPaise: q.lines[0].amountPaise }],
          expectedTotalPaise: q.bill.totalPaise,
          replacesBillId: null,
        },
        { 'Idempotency-Key': crypto.randomUUID() },
      )
      .expect(201);
    await markDineIn(db(), { apply: true });
    expect(await db().collection('bills').countDocuments({ orderType: 'TAKEAWAY' })).toBe(1);
  });
});

it('writes to a production database only when its name is typed', () => {
  const o = { apply: true, database: 'ahvanam', production: true };
  expect(refusal(o)).toContain('--confirm=ahvanam');
  expect(refusal({ ...o, confirm: 'other' })).toBeTruthy();
  expect(refusal({ ...o, confirm: 'ahvanam' })).toBeNull();
  expect(refusal({ ...o, apply: false })).toBeNull();
  expect(refusal({ ...o, production: false })).toBeNull();
});
