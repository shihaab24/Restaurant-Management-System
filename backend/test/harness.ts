import { randomBytes, randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import mongoose from 'mongoose';
import supertest from 'supertest';
import { afterAll, afterEach, beforeAll, expect, inject } from 'vitest';
import type { Bill, Role } from '@ahvanam/shared';
import { createApp } from '../src/app.js';
import { setClock } from '../src/common/clock.js';
import { oid, type Id } from '../src/common/db.js';
import { loadEnv, setEnvForTests } from '../src/config/env.js';
import { connectDatabase } from '../src/database.js';
import { setMailProvider } from '../src/integrations/email/mailer.js';
import type { Mail } from '../src/integrations/email/templates.js';
import { Membership, User } from '../src/modules/auth/auth.models.js';
import { Organization } from '../src/modules/organizations/organization.model.js';
import { Outlet } from '../src/modules/outlets/outlet.model.js';

export const ORIGIN = 'http://localhost:5173';
const secret = () => randomBytes(32).toString('base64url');
setEnvForTests(
  loadEnv({
    NODE_ENV: 'test',
    MONGODB_URI: 'unused',
    APP_ORIGIN: ORIGIN,
    JWT_SECRET: secret(),
    OTP_HMAC_SECRET: secret(),
    GMAIL_CLIENT_ID: 'test-client-id',
    GMAIL_CLIENT_SECRET: 'test-client-secret',
    GMAIL_REDIRECT_URI: 'http://localhost:3000/oauth2callback',
    GMAIL_REFRESH_TOKEN: 'test-refresh-token',
    GMAIL_SENDER_EMAIL: 'test@demo.test',
    GMAIL_SENDER_NAME: 'Ahvanam Test',
    MAIL_ALLOWLIST: '@demo.test',
  }),
);
process.env.MEDIA_DIR = `${tmpdir()}/ahv-media-test`;
export const outbox: { to: string; mail: Mail }[] = [];
export const app = createApp();
export const http = supertest(app);

export function useDatabase() {
  beforeAll(async () => {
    const base = new URL(inject('mongoUri'));
    base.pathname = `/t_${randomUUID().slice(0, 8)}`;
    await connectDatabase(base.toString());
    setMailProvider({ send: (to, mail) => (outbox.push({ to, mail }), Promise.resolve()) });
  });
  afterEach(() => setClock(null));
  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
}

export const TAX = {
  legalName: 'Test Foods',
  address: '1 Test Road',
  gstin: '27AAPFU0939F1ZV',
  fssai: '12345678901234',
  scheme: 'gst_regular' as const,
  priceMode: 'exclusive' as const,
  roundToRupee: true,
};
let n = 0;
export async function makeOutlet(options: { organizationId?: Id; tax?: boolean } = {}) {
  n++;
  const letters = String.fromCharCode(65 + (n % 26)) + String.fromCharCode(65 + (Math.floor(n / 26) % 26));
  const organizationId =
    options.organizationId ?? (await Organization.create({ name: `Org ${n}`, slug: `org-${n}` }))._id;
  const o = await Outlet.create({
    organizationId,
    name: `Outlet ${n}`,
    code: `T${letters}`,
    slug: `outlet-${n}`,
    tax:
      options.tax === false
        ? undefined
        : {
            ...TAX,
            invoicePrefix: `A${n}`.slice(0, 3),
            rates: [{ rateBp: 500, effectiveFrom: '2020-01-01' }],
          },
  });
  return {
    organizationId,
    outletId: o._id,
    id: String(o._id),
    code: o.code,
    slug: o.slug,
    prefix: `A${n}`.slice(0, 3),
  };
}
export type TestOutlet = Awaited<ReturnType<typeof makeOutlet>>;

export async function makeUser(role: Role, outlet: TestOutlet, name: string = role) {
  n++;
  const email = `${name.toLowerCase().replace(/\W/g, '')}${n}@demo.test`;
  const user = await User.create({ email, name });
  const m = await Membership.create({
    organizationId: outlet.organizationId,
    userId: user._id,
    role,
    outletIds: role === 'admin' ? [] : [outlet.outletId],
    status: 'active',
  });
  return { email, userId: user._id, membershipId: String(m._id) };
}
export async function until<T>(fn: () => T | Promise<T>): Promise<NonNullable<T>> {
  for (let i = 0; i < 200; i++) {
    const v = await fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error('Timed out waiting');
}
export async function emailedCode(email: string, after = 0): Promise<string> {
  const m = await until(() =>
    outbox.slice(after).find((x) => x.to === email && /sign-in code/.test(x.mail.subject)),
  );
  return /\b\d{6}\b/.exec(m.mail.text)![0];
}
export const cookieOf = (res: supertest.Response): string => {
  const c = (res.headers['set-cookie'] as unknown as string[] | undefined)?.find((x) =>
    x.startsWith('ahv_refresh='),
  );
  return c?.split(';')[0] ?? '';
};
export async function signIn(email: string) {
  const mark = outbox.length;
  await http.post('/api/v1/auth/otp/request').send({ email }).expect(200);
  const res = await http
    .post('/api/v1/auth/otp/verify')
    .send({ email, code: await emailedCode(email, mark) })
    .expect(200);
  return { token: res.body.accessToken as string, cookie: cookieOf(res) };
}
export async function client(role: Role, outlet: TestOutlet, name?: string) {
  const user = await makeUser(role, outlet, name);
  const auth = await signIn(user.email);
  return { ...user, ...auth, ...as(auth.token, outlet.id) };
}
export function as(token: string, outletId: string) {
  const call =
    (method: 'get' | 'post' | 'put' | 'patch') =>
    (path: string, body?: object, headers: Record<string, string> = {}) => {
      const r = http[method](`/api/v1/outlets/${outletId}${path}`)
        .set('Authorization', `Bearer ${token}`)
        .set(headers);
      return body ? r.send(body) : r;
    };
  return { get: call('get'), post: call('post'), put: call('put'), patch: call('patch') };
}
/** Moves the clock and signs people in again, because access tokens last 15 minutes. */
export async function travel(iso: string, outletId: string, people: { email: string }[]) {
  setClock(() => new Date(iso));
  for (const p of people) Object.assign(p, as((await signIn(p.email)).token, outletId));
}
export type Client = Awaited<ReturnType<typeof client>>;
export const key = () => ({ 'Idempotency-Key': randomUUID() });

export const dish = (categoryId: string, name: string, pricePaise: number, extra: object = {}) => ({
  name: { en: name },
  description: {},
  categoryId,
  diet: 'veg',
  imageUrl: null,
  choiceLabel: null,
  pricePaise,
  options: [],
  addOns: [],
  ...extra,
});

/** An outlet with staff, four tables, two dishes and an open day. */
export async function restaurant() {
  const outlet = await makeOutlet();
  const [admin, cashier, waiter, waiter2] = [
    await client('admin', outlet, 'Asha'),
    await client('cashier', outlet, 'Chetan'),
    await client('waiter', outlet, 'Wasim'),
    await client('waiter', outlet, 'Wendy'),
  ];
  const tables: string[] = [];
  for (const label of ['T01', 'T02', 'T03', 'T04'])
    tables.push((await admin.post('/tables', { label, seats: 4 }).expect(201)).body.id as string);
  const cat = (await admin.post('/menu/categories', { name: { en: 'Mains' } }).expect(201)).body.categories[0]
    .id as string;
  const plain = (await admin.post('/menu/items', dish(cat, 'Dal', 10000)).expect(201)).body;
  const sized = (
    await admin
      .post(
        '/menu/items',
        dish(cat, 'Biryani', 0, {
          choiceLabel: { en: 'Portion' },
          pricePaise: null,
          options: [
            { name: { en: 'Half' }, pricePaise: 20000 },
            { name: { en: 'Full' }, pricePaise: 35000 },
          ],
          addOns: [{ name: { en: 'Raita' }, pricePaise: 4000 }],
        }),
      )
      .expect(201)
  ).body;
  await cashier.post('/days/open').expect(200);
  const dal = (quantity = 1) => ({ itemId: plain.id, optionId: null, addOnIds: [], quantity });
  const biryani = (quantity = 1) => ({
    itemId: sized.id,
    optionId: sized.options[1].id,
    addOnIds: [sized.addOns[0].id],
    quantity,
  });
  const order = async (
    table: number,
    expectedSessionId: string | null = null,
    lines: object[] = [dal()],
    who: Client = waiter,
  ) =>
    (await who.post(`/tables/${tables[table]}/tickets`, { expectedSessionId, lines }, key()).expect(201))
      .body as { sessionId: string; ticket: { token: string; lines: { id: string }[] } };
  const session = async (id: string) => (await cashier.get(`/sessions/${id}`).expect(200)).body;
  const bill = async (id: string) =>
    (
      await cashier
        .post(`/sessions/${id}/bills`, { expectedVersion: (await session(id)).version }, key())
        .expect(201)
    ).body as Bill;
  const floor = async () => (await waiter.get('/tables').expect(200)).body;
  return {
    outlet,
    admin,
    cashier,
    waiter,
    waiter2,
    tables,
    cat,
    plain,
    sized,
    dal,
    biryani,
    order,
    session,
    bill,
    floor,
  };
}
export type TestRestaurant = Awaited<ReturnType<typeof restaurant>>;
export { oid, expect };
