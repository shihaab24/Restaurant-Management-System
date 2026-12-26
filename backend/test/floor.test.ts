import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as connect } from 'socket.io-client';
import { beforeEach, describe, expect, it } from 'vitest';
import type { FloorTable, LiveEvent } from '@ahvanam/shared';
import { AuditLog } from '../src/modules/audit/audit.js';
import { Day } from '../src/modules/days/day.model.js';
import { Session, Ticket } from '../src/modules/sessions/session.models.js';
import { attachSockets } from '../src/realtime/socket.js';
import { app, key, oid, restaurant, travel, until, useDatabase, type TestRestaurant } from './harness.js';

useDatabase();
let r: TestRestaurant;
beforeEach(async () => {
  r = await restaurant();
});
const at = (iso: string) => travel(iso, r.outlet.id, [r.admin, r.cashier, r.waiter]);
const row = async (i: number) => (await r.floor()).tables[i] as FloorTable;

describe('ordering (§8)', () => {
  it('starts one party when two waiters order on a free table at once', async () => {
    const send = (who: 'waiter' | 'waiter2', expectedSessionId: string | null = null) =>
      r[who].post(`/tables/${r.tables[0]}/tickets`, { expectedSessionId, lines: [r.dal()] }, key());
    const both = await Promise.all([send('waiter'), send('waiter2')]);
    expect(both.map((x) => x.status).sort()).toEqual([201, 409]);
    const lost = both.findIndex((x) => x.status === 409);
    expect(both[lost]!.body.error.code).toBe('PARTY_CHANGED');
    // Nothing is lost: the second waiter confirms and their order joins the same party.
    const sessionId = both[lost]!.body.error.details.sessionId;
    await send(lost ? 'waiter2' : 'waiter', sessionId).expect(201);
    expect(await Session.countDocuments({ outletId: r.outlet.outletId })).toBe(1);
    expect((await r.session(sessionId)).tickets).toHaveLength(2);
  });
  it('creates one ticket for a retried request, even at the same moment', async () => {
    const k = key();
    const body = { expectedSessionId: null, lines: [r.dal(2)] };
    const send = (b: object = body) => r.waiter.post(`/tables/${r.tables[0]}/tickets`, b, k);
    const all = await Promise.all([send(), send(), send()]);
    expect(all.map((x) => x.status)).toEqual([201, 201, 201]);
    expect(new Set(all.map((x) => x.body.ticket.token)).size).toBe(1);
    expect(await Ticket.countDocuments({ outletId: r.outlet.outletId })).toBe(1);
    await send({ ...body, lines: [r.dal(3)] }).expect(422);
    await r.waiter.post(`/tables/${r.tables[0]}/tickets`, body).expect(400);
  });
  it('makes tokens and prices on the server', async () => {
    const a = await r.order(2, null, [r.biryani(2)]);
    expect(a.ticket.token).toBe(`${r.outlet.code}-T03-S001-K01`);
    const b = await r.order(2, a.sessionId);
    expect(b.ticket.token).toBe(`${r.outlet.code}-T03-S001-K02`);
    const s = await r.session(a.sessionId);
    // (350 + 40) × 2 + 100 = 880, plus 5% GST
    expect(s.estimatePaise).toBe(92400);
    expect((await row(2)).session).toMatchObject({ estimatePaise: 92400, itemCount: 3, ticketCount: 2 });
    const line = { ...r.dal(), unitPricePaise: 1 };
    await r.waiter
      .post(`/tables/${r.tables[1]}/tickets`, { expectedSessionId: null, lines: [line] }, key())
      .expect(400);
  });
  it('has no way for a waiter to change a submitted line', async () => {
    const { sessionId, ticket } = await r.order(0);
    const l = ticket.lines[0]!.id;
    for (const p of [`/sessions/${sessionId}/lines/${l}`, `/sessions/${sessionId}`]) {
      await r.waiter.patch(p, { quantity: 9 }).expect(404);
      await r.waiter.put(p, { quantity: 9 }).expect(404);
    }
  });
  it('keeps old orders at the old price when the menu changes', async () => {
    const { sessionId } = await r.order(0);
    const { id, name, description, categoryId, diet } = r.plain;
    await r.admin
      .put(`/menu/items/${id}`, {
        name: { en: 'New name' },
        description,
        categoryId,
        diet,
        imageUrl: null,
        choiceLabel: null,
        pricePaise: 99900,
        options: [],
        addOns: [],
      })
      .expect(200);
    const line = (await r.session(sessionId)).tickets[0].lines[0];
    expect(line).toMatchObject({ unitPricePaise: 10000, name: name.en });
    const bill = await r.bill(sessionId);
    expect(bill.totalPaise).toBe(10500);
  });
  it('needs an open day and a table in service', async () => {
    await r.admin.post(`/tables/${r.tables[0]}/status`, { status: 'out_of_service' }).expect(200);
    const send = (i: number) =>
      r.waiter.post(`/tables/${r.tables[i]}/tickets`, { expectedSessionId: null, lines: [r.dal()] }, key());
    expect((await send(0).expect(422)).body.error.code).toBe('TABLE_NOT_IN_SERVICE');
    const { day } = await r.floor();
    await r.cashier.post(`/days/${day.current.id}/close`).expect(200);
    expect((await send(1).expect(422)).body.error.code).toBe('DAY_NOT_OPEN');
  });
});

describe('cancel and release', () => {
  it('cancels part of a line with a reason and keeps the original', async () => {
    const { sessionId, ticket } = await r.order(0, null, [r.dal(3)]);
    const v = (await r.session(sessionId)).version;
    const cancel = (quantity: number, expectedVersion: number, reason = 'Wrong dish') =>
      r.cashier.post(`/sessions/${sessionId}/lines/${ticket.lines[0]!.id}/cancel`, {
        quantity,
        reason,
        expectedVersion,
      });
    await cancel(1, v, '').expect(400);
    const taps = await Promise.all([cancel(2, v), cancel(2, v)]);
    expect(taps.map((x) => x.status).sort()).toEqual([200, 409]);
    const s = await r.session(sessionId);
    expect(s.tickets[0].lines[0]).toMatchObject({
      quantity: 3,
      cancelledQuantity: 2,
      cancellations: [{ quantity: 2, reason: 'Wrong dish', by: { name: 'Chetan' } }],
    });
    await cancel(2, s.version).expect(422);
    await r.cashier.post(`/sessions/${sessionId}/release`, { expectedVersion: s.version }).expect(422);
    await cancel(1, s.version).expect(200);
    const v2 = (await r.session(sessionId)).version;
    await r.cashier.post(`/sessions/${sessionId}/bills`, { expectedVersion: v2 }, key()).expect(422);
    expect((await row(0)).state).toBe('occupied');
    await r.cashier.post(`/sessions/${sessionId}/release`, { expectedVersion: v2 }).expect(200);
    expect((await row(0)).state).toBe('available');
  });
});

describe('merge and unmerge', () => {
  const merge = (...i: number[]) => r.waiter.post('/tables/merge', { tableIds: i.map((x) => r.tables[x]) });
  it('groups free tables, then one order covers the group', async () => {
    await merge(2, 3).expect(200);
    expect((await row(2)).group?.label).toBe('T03+T04');
    const { sessionId, ticket } = await r.order(3);
    expect(ticket.token).toContain('T04');
    expect((await row(2)).session?.id).toBe(sessionId);
    await r.waiter
      .post(`/tables/${r.tables[2]}/tickets`, { expectedSessionId: null, lines: [r.dal()] }, key())
      .expect(409);
  });
  it('joins two parties: tickets move, old tokens stay, one bill, all tables free after', async () => {
    const a = await r.order(0);
    const b = await r.order(1, null, [r.dal(2)]);
    await merge(0, 1).expect(200);
    const s = await r.session(a.sessionId);
    expect(s.tickets.map((t: { token: string }) => t.token)).toEqual([a.ticket.token, b.ticket.token]);
    expect(s.tickets[1].servingTable.label).toBe('T02');
    expect((await r.session(b.sessionId)).status).toBe('merged');
    await merge(0, 1).expect(422);
    const bill = await r.bill(a.sessionId);
    expect(bill).toMatchObject({ tables: ['T01', 'T02'], totalPaise: 31500 });
    const tables = (await r.floor()).tables as FloorTable[];
    expect(tables.every((t) => t.state === 'available' && !t.group)).toBe(true);
  });
  it('unmerges a table and leaves its food on the group bill', async () => {
    const a = await r.order(0);
    await merge(0, 1).expect(200);
    await r.order(1, a.sessionId, [r.dal(2)]);
    const v = (await r.session(a.sessionId)).version;
    await r.waiter
      .post(`/sessions/${a.sessionId}/tables/${r.tables[1]}/unmerge`, { expectedVersion: v - 1 })
      .expect(409);
    await r.waiter
      .post(`/sessions/${a.sessionId}/tables/${r.tables[1]}/unmerge`, { expectedVersion: v })
      .expect(200);
    expect((await row(1)).state).toBe('available');
    await r.order(1); // free for a new party
    expect((await r.bill(a.sessionId)).totalPaise).toBe(31500);
    await r.waiter
      .post(`/sessions/${a.sessionId}/tables/${r.tables[0]}/unmerge`, { expectedVersion: 1 })
      .expect(422);
  });
  it('splits up a group of free tables', async () => {
    await merge(0, 1, 2).expect(200);
    await r.waiter.post(`/tables/${r.tables[0]}/ungroup`).expect(200);
    expect((await row(1)).group?.label).toBe('T02+T03');
    await r.waiter.post(`/tables/${r.tables[1]}/ungroup`).expect(200);
    expect((await row(2)).group).toBeNull();
  });
  it('does not deactivate an occupied table, and lets the label be used again after', async () => {
    const { sessionId } = await r.order(0);
    const off = () => r.admin.post(`/tables/${r.tables[0]}/status`, { status: 'inactive' });
    expect((await off().expect(422)).body.error.code).toBe('TABLE_OCCUPIED');
    await r.bill(sessionId);
    await off().expect(200);
    await r.admin.post('/tables', { label: 'T01', seats: 2 }).expect(201);
    await r.admin.post(`/tables/${r.tables[0]}/status`, { status: 'active' }).expect(409);
    await r.admin.post('/tables', { label: 'T02', seats: 2 }).expect(409);
  });
});

describe('business day (§9)', () => {
  it('opens and closes once when two people tap together', async () => {
    const { day } = await r.floor();
    const closes = await Promise.all([
      r.cashier.post(`/days/${day.current.id}/close`),
      r.admin.post(`/days/${day.current.id}/close`),
    ]);
    expect(closes.map((x) => x.status)).toEqual([200, 200]);
    expect(closes.filter((x) => x.body.alreadyDone)).toHaveLength(1);
    expect(closes[0].body.day.closedBy).toEqual(closes[1].body.day.closedBy);
    await at(new Date(Date.now() + 86_400_000).toISOString());
    const opens = await Promise.all([r.cashier.post('/days/open'), r.admin.post('/days/open')]);
    expect(opens.map((x) => x.status)).toEqual([200, 200]);
    expect(opens.filter((x) => x.body.alreadyDone)).toHaveLength(1);
    expect(await Day.countDocuments({ outletId: r.outlet.outletId })).toBe(2);
  });
  it('cannot close over an open table, even when an order arrives at that moment', async () => {
    const { day } = await r.floor();
    const [ordered, closed] = await Promise.all([
      r.waiter.post(`/tables/${r.tables[0]}/tickets`, { expectedSessionId: null, lines: [r.dal()] }, key()),
      r.cashier.post(`/days/${day.current.id}/close`),
    ]);
    expect([ordered.status, closed.status].sort()).not.toEqual([200, 201]);
    if (ordered.status === 201) expect(closed.body.error.code).toBe('SESSIONS_OPEN');
  });
  it('keeps the opening date after midnight, blocks the next day, and marks a late close', async () => {
    const { day } = await r.floor();
    const next = (hour: string) => {
      const d = new Date(`${day.current.date}T${hour}:00+05:30`);
      return new Date(d.getTime() + 86_400_000).toISOString();
    };
    await at(next('00:30'));
    await r
      .order(0)
      .then(({ sessionId }) => r.bill(sessionId))
      .then((b) => expect(b.businessDate).toBe(day.current.date));
    expect((await r.floor()).day.current.overdue).toBe(false);
    await at(next('10:00'));
    expect((await r.cashier.post('/days/open').expect(422)).body.error.code).toBe('PREVIOUS_DAY_OPEN');
    const c = await r.cashier.post(`/days/${day.current.id}/close`).expect(200);
    expect(c.body.day.closedLate).toBe(true);
    await r.cashier.post('/days/open').expect(200);
  });
  it('is reopened only by an admin, with a reason, keeping the first times on record', async () => {
    const { day } = await r.floor();
    await r.cashier.post(`/days/${day.current.id}/close`).expect(200);
    await r.cashier.post('/days/open').expect(422);
    await r.admin.post(`/days/${day.current.id}/reopen`, {}).expect(400);
    const d = (
      await r.admin.post(`/days/${day.current.id}/reopen`, { reason: 'Closed by mistake' }).expect(200)
    ).body.day;
    expect(d).toMatchObject({ status: 'open', openedAt: day.current.openedAt, closedAt: null });
    const log = await AuditLog.findOne({ entityId: oid(d.id), action: 'day.reopened' }).lean();
    expect((log!.before as { closedAt: Date }).closedAt).toBeInstanceOf(Date);
  });
});

it('tells other screens about an order within 2 seconds, and only at that outlet', async () => {
  const other = await restaurant();
  const server = createServer(app);
  const io = attachSockets(server);
  await new Promise<void>((x) => server.listen(0, x));
  const open = (token: string) =>
    connect(`http://localhost:${(server.address() as AddressInfo).port}`, {
      path: '/api/v1/live',
      auth: { token },
      transports: ['websocket'],
    });
  const [mine, theirs] = [open(r.cashier.token), open(other.cashier.token)];
  try {
    const [got, wrong]: LiveEvent[][] = [[], []];
    mine.on('live', (e: LiveEvent) => got!.push(e));
    theirs.on('live', (e: LiveEvent) => wrong!.push(e));
    await until(() => mine.connected && theirs.connected);
    const start = Date.now();
    const { sessionId } = await r.order(0);
    const e = await until(() => got!.find((x) => x.type === 'order.ticket.submitted'));
    expect(Date.now() - start).toBeLessThan(2000);
    expect(e).toMatchObject({ outletId: r.outlet.id, entityId: sessionId, version: 2 });
    expect(Object.keys(e).sort()).toEqual(['at', 'entityId', 'id', 'outletId', 'type', 'version']);
    expect(wrong).toEqual([]);
  } finally {
    mine.close();
    theirs.close();
    await io.close();
  }
});
