import { beforeAll, describe, expect, it } from 'vitest';
import { deliverDue } from '../src/modules/notifications/notifications.js';
import { setMailProvider } from '../src/integrations/email/mailer.js';
import { Notification } from '../src/modules/notifications/notifications.js';
import { setClock } from '../src/common/clock.js';
import {
  TAX,
  as,
  client,
  dish,
  http,
  key,
  makeOutlet,
  outbox,
  restaurant,
  signIn,
  useDatabase,
  type TestRestaurant,
} from './harness.js';

useDatabase();
let r: TestRestaurant;
beforeAll(async () => {
  r = await restaurant();
});
const id = '0'.repeat(24);

describe('permissions are enforced by the server (§4)', () => {
  it('refuses a waiter everything outside their role', async () => {
    const w = r.waiter;
    const { sessionId, ticket } = await r.order(0);
    await w.post(`/sessions/${sessionId}/bills`, { expectedVersion: 2 }, key()).expect(403);
    await w.get(`/sessions/${sessionId}/bill-preview`).expect(403);
    await w
      .post(`/sessions/${sessionId}/lines/${ticket.lines[0]!.id}/cancel`, {
        quantity: 1,
        reason: 'changed',
        expectedVersion: 2,
      })
      .expect(403);
    await w.post(`/sessions/${sessionId}/release`, { expectedVersion: 2 }).expect(403);
    await w.get('/bills').expect(403);
    await w.get('/reports?period=day&date=2026-01-01').expect(403);
    await w.post('/days/open').expect(403);
    await w.get('/staff').expect(403);
    await w.post('/menu/categories', { name: { en: 'X' } }).expect(403);
    await w.post('/tables', { label: 'Z1', seats: 2 }).expect(403);
    await w.put('/tax', { ...TAX, invoicePrefix: 'ZZ' }).expect(403);
  });
  it('lets a cashier take orders, and refuses menu, staff, settings and reopening', async () => {
    const c = r.cashier;
    await c
      .post(`/tables/${r.tables[1]}/tickets`, { expectedSessionId: null, lines: [r.dal()] }, key())
      .expect(201);
    await c.post('/menu/items', dish(r.cat, 'X', 1)).expect(403);
    await c.get('/staff').expect(403);
    await c.post(`/days/${id}/reopen`, { reason: 'mistake' }).expect(403);
    await c.patch('/', { name: 'X', address: 'Y' }).expect(403);
  });
  it('needs a sign-in', () => http.get(`/api/v1/outlets/${r.outlet.id}/tables`).expect(401));
});

describe('isolation (§6)', () => {
  it('hides other businesses and unassigned outlets behind 404', async () => {
    const other = await restaurant();
    const { sessionId } = await other.order(0);
    const bill = await other.bill(sessionId);
    const mine = r.admin;
    const there = as(mine.token, other.outlet.id);
    for (const p of ['', '/tables', '/menu', '/bills', '/staff', `/sessions/${sessionId}`])
      await there.get(p).expect(404);
    // The right outlet with someone else's record
    await mine.get(`/bills/${bill.id}`).expect(404);
    await mine.get(`/sessions/${sessionId}`).expect(404);
    await mine.patch(`/tables/${other.tables[0]}`, { label: 'X1', seats: 2 }).expect(404);
    await mine.put(`/menu/items/${other.plain.id}`, dish(r.cat, 'Stolen', 1)).expect(404);
    await mine.post(`/staff/${other.waiter.membershipId}/deactivate`).expect(404);
    await mine.post('/menu/copy', { fromOutletId: other.outlet.id }).expect(404);
    await r.waiter
      .post(`/tables/${r.tables[2]}/tickets`, { expectedSessionId: null, lines: [other.dal()] }, key())
      .expect(422);
    await http
      .get(`/api/v1/organizations/${String(other.outlet.organizationId)}/reports?period=day&date=2026-01-01`)
      .set('Authorization', `Bearer ${mine.token}`)
      .expect(404);

    const second = await makeOutlet({ organizationId: r.outlet.organizationId });
    await as(r.waiter.token, second.id).get('/tables').expect(404);
    await as(r.admin.token, second.id).get('/tables').expect(200);
    await as(r.admin.token, 'not-an-id').get('/tables').expect(404);
  });
  it('rejects unknown fields and query operators', async () => {
    await r.admin.post('/tables', { label: 'Q1', seats: 2, organizationId: id }).expect(400);
    await http
      .post('/api/v1/auth/otp/verify')
      .send({ email: { $ne: null }, code: '123456' })
      .expect(400);
    await r.admin.get('/bills?status[$ne]=void').expect(400);
  });
});

describe('staff', () => {
  it('invites, changes role, deactivates and restores, with an email each time', async () => {
    const mark = outbox.length;
    const made = (
      await r.admin
        .post('/staff', { name: 'Nina', email: 'Nina@Demo.Test', role: 'waiter', outletIds: [r.outlet.id] })
        .expect(201)
    ).body;
    expect(made).toMatchObject({ status: 'invited', email: 'nina@demo.test' });
    await r.admin
      .post('/staff', { name: 'Nina', email: 'nina@demo.test', role: 'waiter', outletIds: [r.outlet.id] })
      .expect(409);
    await r.admin
      .post('/staff', { name: 'No outlet', email: 'x@demo.test', role: 'waiter', outletIds: [] })
      .expect(400);
    await r.admin.post(`/staff/${made.id}/resend-invite`).expect(200);
    const nina = as((await signIn('nina@demo.test')).token, r.outlet.id);
    await nina.get('/bills').expect(403);
    await r.admin
      .patch(`/staff/${made.id}`, { name: 'Nina', role: 'cashier', outletIds: [r.outlet.id] })
      .expect(200);
    await nina.get('/bills').expect(200); // the change applies on the very next request
    await r.admin.post(`/staff/${made.id}/deactivate`).expect(200);
    await nina.get('/bills').expect(401);
    await r.admin.post(`/staff/${made.id}/restore`).expect(200);
    await deliverDue();
    const subjects = outbox
      .slice(mark)
      .filter((m) => m.to === 'nina@demo.test')
      .map((m) => m.mail.subject);
    expect(subjects.filter((s) => /added to/.test(s))).toHaveLength(2);
    for (const s of [/role at/, /has ended/, /is back/]) expect(subjects.some((x) => s.test(x))).toBe(true);
  });
  it('always keeps one active admin, even when two change each other at once', async () => {
    const o = await makeOutlet();
    const a = await client('admin', o);
    await a.post(`/staff/${a.membershipId}/deactivate`).expect(422);
    await a.patch(`/staff/${a.membershipId}`, { name: 'A', role: 'waiter', outletIds: [o.id] }).expect(422);
    const b = await client('admin', o);
    const both = await Promise.all([
      a.patch(`/staff/${b.membershipId}`, { name: 'B', role: 'waiter', outletIds: [o.id] }),
      b.patch(`/staff/${a.membershipId}`, { name: 'A', role: 'waiter', outletIds: [o.id] }),
    ]);
    expect(both.filter((x) => x.status === 200)).toHaveLength(1);
  });
  it('keeps trying a failed email for a day, then shows it to the admin, who can send it again', async () => {
    await deliverDue(); // clear what earlier tests queued
    let tries = 0;
    setMailProvider({ send: () => (tries++, Promise.reject(new Error('mail is down'))) });
    const made = (
      await r.admin
        .post('/staff', { name: 'Omar', email: 'omar@demo.test', role: 'waiter', outletIds: [r.outlet.id] })
        .expect(201)
    ).body;
    const half = 1_800_000;
    for (let i = 0; i < 47; i++) {
      setClock(() => new Date(Date.now() + i * half));
      await deliverDue();
    }
    expect(tries).toBeGreaterThan(20);
    setClock(null);
    expect((await r.admin.get('/staff/emails').expect(200)).body.emails).toEqual([]);
    setClock(() => new Date(Date.now() + 50 * half));
    await deliverDue();
    setMailProvider({ send: (to, mail) => (outbox.push({ to, mail }), Promise.resolve()) });
    setClock(null);
    const row = (await r.admin.get('/staff')).body.staff.find((s: { id: string }) => s.id === made.id);
    expect(row.inviteEmail).toBe('failed');
    const [failed] = (await r.admin.get('/staff/emails').expect(200)).body.emails;
    expect(failed).toMatchObject({ about: 'Staff invite', to: 'omar@demo.test' });
    await r.cashier.post(`/staff/emails/${failed.id}/send`).expect(403);
    expect((await r.admin.post(`/staff/emails/${failed.id}/send`).expect(200)).body.emails).toEqual([]);
    await deliverDue();
    expect(outbox.some((m) => m.to === 'omar@demo.test')).toBe(true);
  });
  it('emails only listed addresses outside production', async () => {
    await r.admin
      .post('/staff', {
        name: 'Real',
        email: 'real.person@example.com',
        role: 'waiter',
        outletIds: [r.outlet.id],
      })
      .expect(201);
    await deliverDue();
    expect(outbox.some((m) => m.to === 'real.person@example.com')).toBe(false);
    expect(await Notification.countDocuments({ to: 'real.person@example.com', status: 'blocked' })).toBe(1);
  });
});
