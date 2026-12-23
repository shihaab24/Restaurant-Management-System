import { beforeEach, describe, expect, it } from 'vitest';
import type { Bill as BillDto, FloorTable, Report } from '@ahvanam/shared';
import { Bill } from '../src/modules/billing/bill.models.js';
import { deliverDue } from '../src/modules/notifications/notifications.js';
import {
  client,
  dish,
  http,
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
const voidBill = (who: 'cashier' | 'admin', id: string, body: object) =>
  r[who].post(`/bills/${id}/void`, body);

describe('generating a bill (§10)', () => {
  it('shows a preview, then issues the same figures with every legal detail', async () => {
    const { sessionId, ticket } = await r.order(0, null, [r.biryani(1), r.dal(1)]);
    const p = (await r.cashier.get(`/sessions/${sessionId}/bill-preview`).expect(200)).body;
    const b = await r.bill(sessionId);
    expect(p).toMatchObject({
      subtotalPaise: 49000,
      cgstPaise: 1225,
      sgstPaise: 1225,
      roundOffPaise: 50,
      totalPaise: 51500,
    });
    expect(b).toMatchObject({
      subtotalPaise: 49000,
      cgstPaise: 1225,
      sgstPaise: 1225,
      roundOffPaise: 50,
      totalPaise: 51500,
      sacCode: '996331',
      tokens: [ticket.token],
      waiters: ['Wasim'],
      tables: ['T01'],
      rateBp: 500,
    });
    expect(b.seller).toMatchObject({
      gstin: '27AAPFU0939F1ZV',
      fssai: '12345678901234',
      legalName: 'Test Foods',
    });
    expect(b.invoiceNumber).toMatch(new RegExp(`^${r.outlet.prefix}/\\d\\d-\\d\\d/000001$`));
    expect(b.invoiceNumber.length).toBeLessThanOrEqual(16);
    expect(((await r.floor()).tables[0] as FloorTable).state).toBe('available');
  });
  it('creates one bill for retries and double taps', async () => {
    const { sessionId } = await r.order(0);
    const { version } = await r.session(sessionId);
    const k = key();
    const send = (headers: Record<string, string>) =>
      r.cashier.post(`/sessions/${sessionId}/bills`, { expectedVersion: version }, headers);
    const same = await Promise.all([send(k), send(k), send(k)]);
    expect(same.map((x) => x.status)).toEqual([201, 201, 201]);
    expect(new Set(same.map((x) => x.body.invoiceNumber)).size).toBe(1);
    await send(key()).expect(409);
    expect(await Bill.countDocuments({ outletId: r.outlet.outletId })).toBe(1);
  });
  it('never loses an order that arrives while the bill is being made', async () => {
    for (let i = 0; i < 6; i++) {
      const { sessionId } = await r.order(0);
      const { version } = await r.session(sessionId);
      const [order, bill] = await Promise.all([
        r.waiter.post(
          `/tables/${r.tables[0]}/tickets`,
          { expectedSessionId: sessionId, lines: [r.dal(2)] },
          key(),
        ),
        r.cashier.post(`/sessions/${sessionId}/bills`, { expectedVersion: version }, key()),
      ]);
      // Exactly one wins. The other is told, and nothing is silently dropped.
      expect([order.status, bill.status].sort()).toEqual([201, 409]);
      if (order.status === 201) expect((await r.bill(sessionId)).totalPaise).toBe(31500);
    }
  });
  it('numbers bills without gaps when many are made at once', async () => {
    const open = await Promise.all([0, 1, 2, 3].map((i) => r.order(i)));
    const made = await Promise.all(open.map((o) => r.bill(o.sessionId)));
    expect(made.map((b) => Number(b.invoiceNumber.slice(-6))).sort()).toEqual([1, 2, 3, 4]);
  });
  it('restarts the number each financial year and keeps the rate of the day', async () => {
    const o = await makeOutlet();
    const admin = await client('admin', o);
    const cat = (await admin.post('/menu/categories', { name: { en: 'M' } })).body.categories[0].id;
    const item = (await admin.post('/menu/items', dish(cat, 'Tea', 10000))).body;
    const table = (await admin.post('/tables', { label: 'A1', seats: 2 })).body.id;
    await admin.post('/tax/rates', { rateBp: 1800, effectiveFrom: '2027-04-01' }).expect(200);
    await admin.post('/tax/rates', { rateBp: 501, effectiveFrom: '2027-04-01' }).expect(400);
    const day = async (iso: string) => {
      await travel(iso, o.id, [admin]);
      const d = (await admin.post('/days/open').expect(200)).body.day;
      const t = (
        await admin.post(
          `/tables/${table}/tickets`,
          {
            expectedSessionId: null,
            lines: [{ itemId: item.id, optionId: null, addOnIds: [], quantity: 1 }],
          },
          key(),
        )
      ).body;
      const b = (
        await admin.post(`/sessions/${t.sessionId}/bills`, { expectedVersion: 2 }, key()).expect(201)
      ).body as BillDto;
      await admin.post(`/days/${d.id}/close`).expect(200);
      return b;
    };
    const march = await day('2027-03-31T07:00:00Z');
    const april = await day('2027-04-01T07:00:00Z');
    expect(march.invoiceNumber).toBe(`${o.prefix}/26-27/000001`);
    expect(april.invoiceNumber).toBe(`${o.prefix}/27-28/000001`);
    expect([march.totalPaise, april.totalPaise]).toEqual([10500, 11800]);
    expect((await admin.get(`/bills/${march.id}`)).body.rateBp).toBe(500);
  });
  it('stays off until the tax settings are complete', async () => {
    const o = await makeOutlet({ tax: false });
    const admin = await client('admin', o);
    const cat = (await admin.post('/menu/categories', { name: { en: 'M' } })).body.categories[0].id;
    const item = (await admin.post('/menu/items', dish(cat, 'Tea', 1000))).body;
    const table = (await admin.post('/tables', { label: 'A1', seats: 2 })).body.id;
    await admin.post('/days/open').expect(200);
    const t = (
      await admin
        .post(
          `/tables/${table}/tickets`,
          {
            expectedSessionId: null,
            lines: [{ itemId: item.id, optionId: null, addOnIds: [], quantity: 1 }],
          },
          key(),
        )
        .expect(201)
    ).body;
    const res = await admin.post(`/sessions/${t.sessionId}/bills`, { expectedVersion: 2 }, key()).expect(422);
    expect(res.body.error).toMatchObject({ code: 'BILLING_NOT_READY' });
    expect(res.body.error.details.missing).toContain('GSTIN');
  });
  it('marks every print after the first as a duplicate', async () => {
    const b = await r.bill((await r.order(0)).sessionId);
    expect((await r.cashier.post(`/bills/${b.id}/print`).expect(200)).body).toEqual({
      duplicate: false,
      printCount: 1,
    });
    expect((await r.cashier.post(`/bills/${b.id}/print`).expect(200)).body).toEqual({
      duplicate: true,
      printCount: 2,
    });
  });
});

describe('void and correct', () => {
  it('has no way to edit or delete a bill', async () => {
    const b = await r.bill((await r.order(0)).sessionId);
    for (const m of ['put', 'patch', 'delete'] as const)
      await http[m](`/api/v1/outlets/${r.outlet.id}/bills/${b.id}`)
        .set('Authorization', `Bearer ${r.admin.token}`)
        .send({ totalPaise: 1 })
        .expect(404);
  });
  it('reopens the table, then the next bill replaces the voided one', async () => {
    const { sessionId } = await r.order(0);
    const b = await r.bill(sessionId);
    await voidBill('cashier', b.id, { action: 'reopen', reason: '' }).expect(400);
    const v = (await voidBill('cashier', b.id, { action: 'reopen', reason: 'Missed a dish' }).expect(200))
      .body;
    expect(v).toMatchObject({
      reopenedSessionId: sessionId,
      bill: { status: 'void', invoiceNumber: b.invoiceNumber },
    });
    await voidBill('cashier', b.id, { action: 'void_only', reason: 'again' }).expect(409);
    await r.order(0, sessionId);
    const again = await r.bill(sessionId);
    expect(again).toMatchObject({ totalPaise: 21000, replaces: { invoiceNumber: b.invoiceNumber } });
    expect((await r.cashier.get(`/bills/${b.id}`)).body.replacedBy.id).toBe(again.id);
  });
  it('does not reopen onto a table someone else is using', async () => {
    const b = await r.bill((await r.order(0)).sessionId);
    await r.order(0);
    const res = await voidBill('cashier', b.id, { action: 'reopen', reason: 'Missed a dish' }).expect(422);
    expect(res.body.error.code).toBe('TABLES_NOT_FREE');
    expect((await r.cashier.get(`/bills/${b.id}`)).body.status).toBe('issued'); // nothing half done
  });
  it('issues a corrected bill without touching the table', async () => {
    const b = await r.bill((await r.order(0, null, [r.dal(3), r.biryani(1)])).sessionId);
    await r.order(0);
    const dal = b.lines.find((l) => l.name === 'Dal')!;
    const all = b.lines.map((l) => ({ lineId: l.id, quantity: l.quantity }));
    await voidBill('cashier', b.id, { action: 'correct', reason: 'Not served', removals: all }).expect(422);
    await voidBill('cashier', b.id, {
      action: 'correct',
      reason: 'Not served',
      removals: [{ lineId: dal.id, quantity: 4 }],
    }).expect(422);
    const { corrected } = (
      await voidBill('cashier', b.id, {
        action: 'correct',
        reason: 'Not served',
        removals: [{ lineId: dal.id, quantity: 1 }],
      }).expect(200)
    ).body;
    expect(corrected).toMatchObject({
      subtotalPaise: 59000,
      status: 'issued',
      replaces: { id: b.id },
      removed: [{ name: 'Dal', quantity: 1 }],
    });
    await deliverDue();
    const mail = outbox.filter((m) => m.to === r.admin.email && m.mail.subject.includes(b.invoiceNumber));
    expect(mail).toHaveLength(1);
    expect(mail[0]!.mail.text).toContain('Not served');
  });
  it('lets only an admin void after the day is closed', async () => {
    const b = await r.bill((await r.order(0)).sessionId);
    const { day } = await r.floor();
    await r.cashier.post(`/days/${day.current.id}/close`).expect(200);
    await voidBill('cashier', b.id, { action: 'void_only', reason: 'No sale' }).expect(403);
    await voidBill('admin', b.id, { action: 'reopen', reason: 'No sale' }).expect(422);
    await voidBill('admin', b.id, { action: 'void_only', reason: 'No sale' }).expect(200);
  });
});

it('searches history by number, token, table, staff and amount, page by page', async () => {
  const made: BillDto[] = [];
  for (const i of [0, 1, 2]) made.push(await r.bill((await r.order(i, null, [r.dal(i + 1)])).sessionId));
  const find = async (q: string) => (await r.cashier.get(`/bills?${q}`).expect(200)).body;
  const ids = (l: { bills: { id: string }[] }) => l.bills.map((b) => b.id);
  expect(ids(await find('limit=10'))).toEqual([made[2]!.id, made[1]!.id, made[0]!.id]);
  const first = await find('limit=2');
  expect(ids(await find(`limit=2&cursor=${first.nextCursor}`))).toEqual([made[0]!.id]);
  expect(ids(await find(`q=${made[1]!.invoiceNumber}`))).toEqual([made[1]!.id]);
  expect(ids(await find(`q=${made[1]!.tokens[0]}`))).toEqual([made[1]!.id]);
  expect(ids(await find('q=t03'))).toEqual([made[2]!.id]);
  expect((await find('q=wasim')).bills).toHaveLength(3);
  expect(ids(await find('minPaise=20000&maxPaise=22000'))).toEqual([made[1]!.id]);
  expect((await find('q=.*')).bills).toHaveLength(0);
  await voidBill('cashier', made[0]!.id, { action: 'void_only', reason: 'No sale' });
  expect((await find('status=void')).counts).toEqual({ all: 3, issued: 2, void: 1, withCancelled: 0 });
});

describe('reports match the bills (§11)', () => {
  it('for the outlet, the combined view and the daily summary email', async () => {
    const a = await r.order(0, null, [r.dal(2), r.biryani(1)]);
    const line = a.ticket.lines[0]!.id;
    await r.cashier
      .post(`/sessions/${a.sessionId}/lines/${line}/cancel`, {
        quantity: 1,
        reason: 'Changed mind',
        expectedVersion: 2,
      })
      .expect(200);
    const bills = [await r.bill(a.sessionId), await r.bill((await r.order(1)).sessionId)];
    const dead = await r.bill((await r.order(2, null, [r.dal(5)])).sessionId);
    await voidBill('cashier', dead.id, { action: 'void_only', reason: 'No sale' }).expect(200);
    const { day } = await r.floor();
    const sum = (f: (b: BillDto) => number) => bills.reduce((n, b) => n + f(b), 0);
    const expected = {
      billedPaise: sum((b) => b.totalPaise),
      netPaise: sum((b) => b.taxablePaise),
      gstPaise: sum((b) => b.cgstPaise + b.sgstPaise),
      billCount: 2,
      averagePaise: Math.round(sum((b) => b.totalPaise) / 2),
      cancelledItems: 1,
      cancelledPaise: 10000,
      voidedBills: 1,
      voidedPaise: dead.totalPaise,
    };
    for (const period of ['day', 'week', 'month', 'quarter', 'year']) {
      const q = `period=${period}&date=${day.current.date}`;
      const rep = (await r.cashier.get(`/reports?${q}`).expect(200)).body as Report;
      expect(rep.metrics).toEqual(expected);
      expect(rep.trend.reduce((n, p) => n + p.billedPaise, 0)).toBe(expected.billedPaise);
      const all = await http
        .get(`/api/v1/organizations/${String(r.outlet.organizationId)}/reports?${q}`)
        .set('Authorization', `Bearer ${r.admin.token}`)
        .expect(200);
      expect(all.body.metrics).toEqual(expected);
      expect(rep.topItems[0]).toEqual({ name: 'Dal', quantity: 2 });
      expect(rep.categories).toEqual([{ name: 'Mains', amountPaise: sum((b) => b.subtotalPaise) }]);
    }
    await http
      .get(
        `/api/v1/organizations/${String(r.outlet.organizationId)}/reports?period=day&date=${day.current.date}`,
      )
      .set('Authorization', `Bearer ${r.cashier.token}`)
      .expect(404);
    await r.cashier.post(`/days/${day.current.id}/close`).expect(200);
    await deliverDue();
    const mail = outbox.filter((m) => m.to === r.admin.email && /summary/.test(m.mail.subject));
    expect(mail).toHaveLength(1);
    expect(mail[0]!.mail.text).toContain(
      `Billed sales: ₹${(expected.billedPaise / 100).toLocaleString('en-IN')}`,
    );
    expect(mail[0]!.mail.text).toContain('Bills: 2');
    expect(mail[0]!.mail.text).toContain('Closed:');
    expect(outbox.some((m) => m.to === r.cashier.email && /summary/.test(m.mail.subject))).toBe(false);
  });
});

it('describes every route in OpenAPI', async () => {
  const doc = (await http.get('/api/v1/openapi.json').expect(200)).body;
  expect(doc.openapi).toBe('3.1.0');
  expect(Object.keys(doc.paths).length).toBeGreaterThan(35);
  expect(doc.paths['/api/v1/outlets/{outletId}/sessions/{id}/bills'].post.requestBody).toBeDefined();
});
