import { beforeEach, describe, expect, it } from 'vitest';
import { tidy } from '../src/housekeeping.js';
import { setClock } from '../src/common/clock.js';
import { newId } from '../src/common/db.js';
import { setMailProvider } from '../src/integrations/email/mailer.js';
import { AuditLog } from '../src/modules/audit/audit.js';
import { deliverDue, Notification } from '../src/modules/notifications/notifications.js';
import { Session } from '../src/modules/sessions/session.models.js';
import { outbox, restaurant, travel, useDatabase, type TestRestaurant } from './harness.js';

useDatabase();
let r: TestRestaurant;
beforeEach(async () => {
  r = await restaurant();
});
const parties = () => Session.countDocuments({ outletId: r.outlet.outletId });
const closeDay = async () => {
  const { day } = await r.floor();
  await r.cashier.post(`/days/${day.current.id}/close`).expect(200);
  return day.current as { id: string; date: string };
};
const tomorrow = () =>
  travel(new Date(Date.now() + 86_400_000).toISOString(), r.outlet.id, [r.admin, r.cashier, r.waiter]);
const voidBill = (id: string, action: string, extra = {}) =>
  r.admin.post(`/bills/${id}/void`, { reason: 'Wrong table', action, ...extra });

describe('parties that ended', () => {
  it('leaves running tables and everything of the current day alone', async () => {
    const billed = await r.order(0);
    const bill = await r.bill(billed.sessionId);
    const running = await r.order(1);
    const before = await r.floor();
    await tidy();
    expect(await parties()).toBe(2);
    expect((await r.floor()).tables).toEqual(before.tables);
    // A bill of today can still be voided, reopened and billed again.
    const again = (await voidBill(bill.id, 'reopen').expect(200)).body.reopenedSessionId;
    await tidy();
    expect((await r.bill(again)).replaces?.invoiceNumber).toBe(bill.invoiceNumber);
    await r.bill(running.sessionId);
  });
  it('keeps the last closed day, which an admin can still reopen together with its tables', async () => {
    const bill = await r.bill((await r.order(0)).sessionId);
    const day = await closeDay();
    await tidy();
    await r.admin.post(`/days/${day.id}/reopen`, { reason: 'Closed too early' }).expect(200);
    const again = (await voidBill(bill.id, 'reopen').expect(200)).body.reopenedSessionId;
    expect((await r.bill(again)).totalPaise).toBe(bill.totalPaise);
  });
  it('removes them once a new day is open, and history, bills and statistics stay the same', async () => {
    const first = await r.order(0, null, [r.biryani(2), r.dal(3)]);
    await r.cashier
      .post(`/sessions/${first.sessionId}/lines/${first.ticket.lines[1]!.id}/cancel`, {
        quantity: 1,
        reason: 'Changed their mind',
        expectedVersion: 2,
      })
      .expect(200);
    const bill = await r.bill(first.sessionId);
    const wrong = await r.bill((await r.order(1)).sessionId);
    await voidBill(wrong.id, 'void_only').expect(200);
    const { date } = await closeDay();
    await tomorrow();
    await r.cashier.post('/days/open').expect(200);
    const running = await r.order(2);

    const look = async () =>
      Promise.all(
        [
          '/bills',
          '/bills?q=T01',
          `/bills/${bill.id}`,
          `/bills/${wrong.id}`,
          `/reports?period=day&date=${date}`,
          '/days',
          '/tables',
        ].map(async (p) => {
          const { serverTime: _now, ...body } = (await r.admin.get(p).expect(200)).body;
          return body as object;
        }),
      );
    const before = await look();
    expect(await parties()).toBe(3);
    await tidy();
    expect(await parties()).toBe(1);
    expect(await look()).toEqual(before);

    // An old bill can still be corrected, and its table cannot come back, just as before.
    expect((await voidBill(bill.id, 'reopen').expect(422)).body.error.code).toBe('DAY_NOT_OPEN');
    const fixed = await voidBill(bill.id, 'correct', {
      removals: [{ lineId: bill.lines[0]!.id, quantity: 1 }],
    }).expect(200);
    expect(fixed.body.corrected.replaces.invoiceNumber).toBe(bill.invoiceNumber);
    await r.bill(running.sessionId);
  });
  it('never touches another outlet', async () => {
    const other = await restaurant();
    await other.bill((await other.order(0)).sessionId);
    await r.bill((await r.order(0)).sessionId);
    await closeDay();
    await tomorrow();
    await r.cashier.post('/days/open').expect(200);
    await tidy();
    expect(await parties()).toBe(0);
    expect(await Session.countDocuments({ outletId: other.outlet.outletId })).toBe(1);
  });
});

describe('emails', () => {
  const invite = async (email: string) =>
    (
      await r.admin
        .post('/staff', { name: 'Nina', email, role: 'waiter', outletIds: [r.outlet.id] })
        .expect(201)
    ).body as { id: string; inviteEmail: string };
  const status = async (id: string) =>
    (await r.admin.get('/staff')).body.staff.find((s: { id: string }) => s.id === id).inviteEmail;

  it('are removed after sending, and the staff page still says that the invite was sent', async () => {
    const nina = await invite('nina.sent@demo.test');
    expect(nina.inviteEmail).toBe('pending');
    await deliverDue();
    expect(outbox.filter((m) => m.to === 'nina.sent@demo.test')).toHaveLength(1);
    expect(await Notification.countDocuments({ to: 'nina.sent@demo.test' })).toBe(0);
    expect(await status(nina.id)).toBe('sent');
    await deliverDue();
    expect(outbox.filter((m) => m.to === 'nina.sent@demo.test')).toHaveLength(1);
  });
  it('that wait are never removed, and an invite that failed is settled by the next one', async () => {
    const omar = await invite('omar.late@demo.test');
    await Notification.updateOne({ to: 'omar.late@demo.test' }, { status: 'failed' });
    setClock(() => new Date(Date.now() + 40 * 86_400_000));
    await tidy();
    setClock(null);
    expect(await status(omar.id)).toBe('failed');
    await r.admin.post(`/staff/${omar.id}/resend-invite`).expect(200);
    await tidy();
    expect(await status(omar.id)).toBe('pending');
    await deliverDue();
    expect(await status(omar.id)).toBe('sent');
    expect(await Notification.countDocuments({ to: 'omar.late@demo.test' })).toBe(0);
  });
  it('kept by earlier versions are removed, and old summaries that failed too', async () => {
    const old = (template: string, state: string, days: number) => ({
      organizationId: r.outlet.organizationId,
      template,
      to: 'old@demo.test',
      data: {},
      status: state,
      nextAttemptAt: new Date(),
      dedupeKey: String(newId()),
      createdAt: new Date(Date.now() - days * 86_400_000),
    });
    await Notification.insertMany([
      old('daily-summary', 'sent', 1),
      old('staff-invite', 'failed', 3),
      old('staff-invite', 'sent', 2),
      old('daily-summary', 'failed', 31),
      old('daily-summary', 'failed', 2),
    ]);
    await tidy();
    const left = await Notification.find({ to: 'old@demo.test' }).lean();
    expect(left.map((n) => [n.template, n.status])).toEqual([['daily-summary', 'failed']]);
  });
  it('are kept when they could not be sent', async () => {
    await deliverDue();
    setMailProvider({ send: () => Promise.reject(new Error('mail is down')) });
    await invite('waits@demo.test');
    await deliverDue();
    await tidy();
    expect(await Notification.countDocuments({ to: 'waits@demo.test', status: 'pending' })).toBe(1);
    setMailProvider({ send: (to, mail) => (outbox.push({ to, mail }), Promise.resolve()) });
  });
});

describe('the audit log', () => {
  it('holds only what no other record shows', async () => {
    const mine = { outletId: r.outlet.outletId };
    await r.bill((await r.order(0)).sessionId);
    expect(await AuditLog.countDocuments(mine)).toBe(0);
    await r.admin
      .post('/tax/rates', { rateBp: 1800, effectiveFrom: new Date().toISOString().slice(0, 10) })
      .expect(200);
    await AuditLog.collection.insertOne({ ...mine, action: 'order.submitted', at: new Date() });
    await AuditLog.collection.createIndex({ entityId: 1, at: -1 });
    await tidy();
    expect((await AuditLog.collection.indexes()).map((i) => i.name).sort()).toEqual(['_id_', 'at_1']);
    const left = await AuditLog.find(mine).lean();
    expect(left.map((a) => [a.action, a.actor.name])).toEqual([['outlet.tax_rate.updated', 'Asha']]);
  });
});
