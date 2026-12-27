/** Faults from the bug sheet about the menu, settings, staff and sign-in. The number is the row in the sheet. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { MenuItem, PortionGroups, PublicMenu, StaffMember } from '@ahvanam/shared';
import { setClock } from '../src/common/clock.js';
import { setMailProvider } from '../src/integrations/email/mailer.js';
import { Item } from '../src/modules/menu/menu.models.js';
import { deliverDue } from '../src/modules/notifications/notifications.js';
import { menuPage } from '../src/modules/public/share.js';
import { Outlet } from '../src/modules/outlets/outlet.model.js';
import {
  TAX,
  as,
  client,
  dish,
  emailedCode,
  http,
  makeOutlet,
  outbox,
  restaurant,
  signIn,
  until,
  useDatabase,
  type Client,
  type TestOutlet,
  type TestRestaurant,
} from './harness.js';

useDatabase();
let r: TestRestaurant;
beforeAll(async () => {
  r = await restaurant();
});
const code = (res: { body: { error: { code: string } } }) => res.body.error.code;

describe('menu', () => {
  let o: TestOutlet;
  let admin: Client;
  let cat: string;
  beforeAll(async () => {
    o = await makeOutlet();
    admin = await client('admin', o);
    cat = (await admin.post('/menu/categories', { name: { en: 'Curries' } }).expect(201)).body.categories[0]
      .id;
  });
  const items = async () => (await admin.get('/menu')).body.items as MenuItem[];
  const load = (csv: string, dryRun = false) => admin.post('/menu/import', { csv, dryRun });
  const HEAD = 'category,name,diet,price,choice,option\n';

  it('10: tells the second admin that a dish has changed', async () => {
    const made = (await admin.post('/menu/items', dish(cat, 'Kofta', 100)).expect(201)).body as MenuItem;
    const save = (price: number, expectedVersion: number) =>
      admin.put(`/menu/items/${made.id}`, dish(cat, 'Kofta', price, { expectedVersion }));
    expect((await save(200, made.version).expect(200)).body.version).toBe(made.version + 1);
    expect(code(await save(300, made.version).expect(409))).toBe('DISH_CHANGED');
    expect((await items()).find((i) => i.id === made.id)!.pricePaise).toBe(200);
  });
  it('12, 14: an archived dish neither comes back as a second copy nor catches the new price', async () => {
    const old = (await admin.post('/menu/items', dish(cat, 'Korma', 100))).body as MenuItem;
    const state = (id: string, to: string) => admin.post(`/menu/items/${id}/state`, { state: to });
    await state(old.id, 'archived').expect(200);
    const fresh = (await admin.post('/menu/items', dish(cat, 'Korma', 150)).expect(201)).body as MenuItem;
    expect(code(await state(old.id, 'visible').expect(409))).toBe('NAME_IN_USE');
    await load(`${HEAD}Curries,Korma,veg,180,,`).expect(200);
    const price = async (id: string) => (await items()).find((i) => i.id === id)!.pricePaise;
    expect([await price(old.id), await price(fresh.id)]).toEqual([100, 18000]);
    await state(fresh.id, 'archived').expect(200);
    const res = await load(`${HEAD}Curries,Korma,veg,190,,`, true).expect(200);
    expect(res.body.rows[0]).toMatchObject({ archived: true });
    expect(res.body.notes[0]).toMatch(/archived/);
  });
  it('44, 47: extra spaces and invisible letters do not make another name', async () => {
    await admin.post('/menu/items', dish(cat, 'Dum  Aloo', 100)).expect(201);
    for (const name of ['dum aloo', 'Dum\u200B Aloo', ' DUM   ALOO '])
      expect([name, (await admin.post('/menu/items', dish(cat, name, 100))).status]).toEqual([name, 409]);
    await admin.post('/menu/items', dish(cat, '\u200B\u2060', 100)).expect(400);
    await admin.post('/menu/categories', { name: { en: 'curries ' } }).expect(409);
  });
  it('48: saving the same thing at the same moment saves it once', async () => {
    const statuses = async (send: () => Promise<{ status: number }>) =>
      (await Promise.all(Array.from({ length: 6 }, send))).map((x) => x.status).sort();
    expect(await statuses(async () => admin.post('/menu/items', dish(cat, 'Twin', 100)))).toEqual([
      201, 409, 409, 409, 409, 409,
    ]);
    expect(await statuses(async () => admin.post('/menu/categories', { name: { en: 'Twins' } }))).toEqual([
      201, 409, 409, 409, 409, 409,
    ]);
  });
  it('69, 48: a menu file sent several times is loaded once', async () => {
    const o2 = await makeOutlet();
    const a2 = await client('admin', o2);
    const csv =
      HEAD +
      Array.from({ length: 653 }, (_, i) => `Category ${i % 27},Dish ${i},veg,${100 + i},,`).join('\n');
    const started = Date.now();
    const all = await Promise.all([1, 2, 3].map(() => a2.post('/menu/import', { csv, dryRun: false })));
    expect(all.map((x) => x.status)).toEqual([200, 200, 200]);
    expect(Date.now() - started).toBeLessThan(15_000);
    const menu = (await a2.get('/menu')).body;
    expect([menu.items.length, menu.categories.length]).toEqual([653, 27]);
    const again = (await a2.post('/menu/import', { csv, dryRun: false }).expect(200)).body.counts;
    expect(again).toEqual({ create: 0, update: 0, unchanged: 653 });
  });
  it('15, 39, 83: the import says what it cannot use before saving', async () => {
    const mixed = `${HEAD}Curries,Handi,veg,200,,\nCurries,Handi,veg,120,Portion,Half\nCurries,Handi,veg,220,,Full`;
    expect((await load(mixed, true)).body.problems[0].message).toMatch(/plain price and also portions/);
    await load(mixed).expect(422);
    const long = await load(`${HEAD}${'C'.repeat(41)},Handi,veg,200,,`, true);
    expect(long.body.problems[0]).toMatchObject({ line: 2 });
    const extra = await load('category,name,diet,price,spice,descripton\nCurries,Handi,veg,200,x,y', true);
    expect(extra.body.notes).toEqual(['These columns are not used: spice, descripton']);
    expect(extra.body.problems).toEqual([]);
  });
  it('brings in the photo links of a file, and never takes a photo away', async () => {
    const top = 'category,name,diet,price,option,Image URL\n';
    const [a, b] = ['https://pics.example/a.jpg', 'https://pics.example/b.jpg?w=10&h=2'];
    const google = `https://www.google.com/imgres?q=dal&imgurl=${encodeURIComponent(b)}&docid=1`;
    const csv = `${top}Photos,Plain,veg,100,,${a}\nPhotos,Sizes,veg,50,Half,\nPhotos,Sizes,veg,90,Full,${google}\nPhotos,Wrong,veg,70,,picture.jpg\nPhotos,None,veg,70,,`;
    const check = (await load(csv, true).expect(200)).body;
    expect(check.rows.map((x: { photo: string | null }) => x.photo)).toEqual([a, b, null, null]);
    expect(check.problems).toEqual([]);
    expect(check.notes[0]).toMatch(/1 photo link is not used.*Wrong \(line 5\)/);
    await load(csv).expect(200);
    const link = async (name: string) => (await items()).find((i) => i.name.en === name)!.imageLink;
    expect([await link('Plain'), await link('Sizes'), await link('Wrong')]).toEqual([a, b, null]);
    expect((await load(csv)).body.counts).toMatchObject({ create: 0, update: 0, unchanged: 4 });
    // A file without photos leaves them alone. A new link replaces the old one.
    await load(`${top}Photos,Plain,veg,120,,`).expect(200);
    expect(await link('Plain')).toBe(a);
    expect((await load(`${top}Photos,Plain,veg,120,,${b}`)).body.counts.update).toBe(1);
    expect(await link('Plain')).toBe(b);
    const shown = (await http.get(`/api/v1/public/outlets/${o.slug}/menu`)).body as PublicMenu;
    expect(shown.items.find((i) => i.name.en === 'Plain')!.photoUrl).toBe(b);
  });
  it('an uploaded photo stays in front of a link from a file', async () => {
    const up = 'https://ik.imagekit.io/a/up.webp';
    await load('category,name,diet,price\nPhotos,Front,veg,100').expect(200);
    await Item.collection.updateOne({ 'name.en': 'Front' }, { $set: { imageUrl: up } });
    const r = (
      await load('category,name,diet,price,photo\nPhotos,Front,veg,100,https://pics.example/x.jpg').expect(
        200,
      )
    ).body;
    expect(r.rows[0].photo).toBe(up);
    expect(r.notes[0]).toMatch(/1 dish has an uploaded photo/);
  });
  it('takes a file of more than 1 MB', async () => {
    const link = `https://pics.example/${'p'.repeat(1500)}.jpg`;
    const rows = Array.from({ length: 800 }, (_, i) => `Big,Dish ${i},veg,100,${link}`).join('\n');
    const r = await load(`category,name,diet,price,image_url\n${rows}`, true).expect(200);
    expect(r.body.counts.create).toBe(800);
  });
  it('63: egg is non-veg, for new files and for old records', async () => {
    await load(`${HEAD}Curries,Egg Curry,egg,150,,`).expect(200);
    const egg = (await items()).find((i) => i.name.en === 'Egg Curry')!;
    expect(egg.diet).toBe('non_veg');
    await Item.collection.updateOne({ 'name.en': 'Egg Curry' }, { $set: { diet: 'egg' } });
    expect((await items()).find((i) => i.id === egg.id)!.diet).toBe('non_veg');
    expect((await load(`${HEAD}Curries,Egg Curry,egg,150,,`)).body.counts.unchanged).toBe(1);
    const shown = (await http.get(`/api/v1/public/outlets/${o.slug}/menu`)).body as PublicMenu;
    expect(shown.items.find((i) => i.id === egg.id)!.diet).toBe('non_veg');
  });
  it('46: copying a menu says which dishes are archived here', async () => {
    const second = await makeOutlet({ organizationId: o.organizationId });
    const to = as(admin.token, second.id);
    await to.post('/menu/copy', { fromOutletId: o.id }).expect(200);
    const copy = ((await to.get('/menu')).body.items as MenuItem[]).find((i) => i.name.en === 'Kofta')!;
    await to.post(`/menu/items/${copy.id}/state`, { state: 'archived' }).expect(200);
    expect((await to.post('/menu/copy', { fromOutletId: o.id })).body).toMatchObject({
      items: 0,
      archived: 1,
    });
  });
  it('89: counts archived dishes of a category', async () => {
    const id = (await admin.post('/menu/categories', { name: { en: 'Old' } })).body.categories.at(-1).id;
    const one = (await admin.post('/menu/items', dish(id, 'Gone', 100))).body.id;
    await admin.post(`/menu/items/${one}/state`, { state: 'archived' });
    const c = (await admin.get('/menu')).body.categories.find((x: { id: string }) => x.id === id);
    expect(c).toMatchObject({ itemCount: 0, archivedCount: 1 });
    expect((await admin.post(`/menu/categories/${id}/remove`).expect(422)).body.error.message).toMatch(
      /^Move the 1 dish in Old first \(1 archived\)/,
    );
  });
  it('91: joins portions that were typed in as separate dishes', async () => {
    const soup = async (name: string, price: number, diet = 'veg') =>
      (await admin.post('/menu/items', dish(cat, name, price, { diet })).expect(201)).body.id as string;
    const main = await soup('Corn Soup', 13000);
    await soup('CORN SOUP(1/2)', 15000);
    await soup('Corn Soup (2/4)', 15000);
    await soup('Corn Soup (spl)', 19000);
    await soup('Corn Soup (3/6)', 20000, 'non_veg');
    await soup('Dum Biryani', 30000);
    await soup('Dum Biryani half', 18000);
    const shown = async () =>
      ((await http.get(`/api/v1/public/outlets/${o.slug}/menu`)).body as PublicMenu).items
        .filter((i) => /corn soup|dum biryani/i.test(i.name.en))
        .map((i) => [i.name.en, i.options.map((x) => `${x.name.en} ${x.pricePaise / 100}`).join(', ')]);
    const expected = [
      ['Corn Soup', 'Full 130, 1/2 150, 2/4 150'],
      ['Corn Soup (spl)', ''],
      ['Corn Soup (3/6)', ''],
      ['Dum Biryani', 'Full 300, Half 180'],
    ];
    expect((await shown()).sort()).toEqual([...expected].sort());
    const { groups } = (await admin.get('/menu/portions').expect(200)).body as PortionGroups;
    expect(groups.map((g) => [g.name, g.portions.length])).toEqual([
      ['Corn Soup', 3],
      ['Dum Biryani', 2],
    ]);
    const join = () => admin.post('/menu/portions', { itemIds: groups.map((g) => g.itemId) });
    expect((await join().expect(200)).body).toEqual({ dishes: 2, archived: 3 });
    await join().expect(409);
    expect((await shown()).sort()).toEqual([...expected].sort());
    const saved = (await items()).find((i) => i.id === main)!;
    expect(saved).toMatchObject({ pricePaise: null, choiceLabel: { en: 'Portion' } });
  });
  it('79: the public menu shows a change at once, although it is kept in memory', async () => {
    const seen = async () =>
      ((await http.get(`/api/v1/public/outlets/${o.slug}/menu`).expect(200)).body as PublicMenu).items.some(
        (i) => i.name.en === 'Kofta',
      );
    const kofta = (await items()).find((i) => i.name.en === 'Kofta')!;
    expect(await seen()).toBe(true);
    await admin.post(`/menu/items/${kofta.id}/state`, { state: 'hidden' }).expect(200);
    expect(await seen()).toBe(false);
  });
});

describe('settings', () => {
  const address = '12 Main Road, Guntur 522001';
  const tax = { ...TAX, address, invoicePrefix: 'QA1' };
  it('21, 22, 49, 50: refuses dummy numbers and text, and tidies pasted ones', async () => {
    const save = (change: object) => r.admin.put('/tax', { ...tax, ...change });
    const bad = [
      { gstin: '00AAPFU0939F1ZV' },
      { gstin: '29AAAAA0000A1ZY' },
      { gstin: '45AAPFU0939F1ZX' },
      { fssai: '00000000000000' },
      { fssai: '99999999999999' },
      { fssai: '11111111111111' },
      { legalName: '-----' },
      { address: '1' },
      { address: '12 Main Road, Guntur' },
    ];
    for (const change of bad) expect([change, (await save(change)).status]).toEqual([change, 400]);
    const saved = (await save({ gstin: '27 AAPFU0939F-1ZV', fssai: '1012 4001 0002 31' }).expect(200)).body;
    expect(saved.tax).toMatchObject({ gstin: '27AAPFU0939F1ZV', fssai: '10124001000231' });
  });
  it('11, 67: checks the phone number and the Google review link', async () => {
    const save = (change: object) => r.admin.patch('/', { name: 'Outlet A', address, ...change });
    for (const change of [
      { phone: 'call me' },
      { phone: '12' },
      { phone: '0000000000' },
      { reviewUrl: 'https://evil.example/review' },
      { reviewUrl: 'https://google.com.evil.example/x' },
    ])
      expect([change, (await save(change)).status]).toEqual([change, 400]);
    const reviewUrl = 'https://g.page/r/abc/review';
    await save({ phone: '+91 98480 12345', reviewUrl }).expect(200);
    const menu = (await http.get(`/api/v1/public/outlets/${r.outlet.slug}/menu`)).body as PublicMenu;
    expect(menu.outlet).toMatchObject({ phone: '+91 98480 12345', reviewUrl });
  });
  it('keeps the Instagram and Facebook pages, and starts Ahvanam with its own', async () => {
    const instagramUrl = 'https://www.instagram.com/ahvanamrestaurant';
    const facebookUrl = 'https://www.facebook.com/share/1EvCZP9RuK/';
    const save = (change: object) => r.admin.patch('/', { name: 'Outlet A', address, ...change });
    const shown = async (slug = r.outlet.slug) => {
      const { outlet } = (await http.get(`/api/v1/public/outlets/${slug}/menu`).expect(200))
        .body as PublicMenu;
      return [outlet.instagramUrl, outlet.facebookUrl];
    };
    expect(await shown()).toEqual(['', '']);
    for (const change of [
      { instagramUrl: 'https://instagram.com.evil.example/x' },
      { instagramUrl: 'http://www.instagram.com/ahvanamrestaurant' },
      { instagramUrl: 'https://www.instagram.com/' },
      { instagramUrl: facebookUrl },
      { facebookUrl: 'javascript:alert(1)' },
      { facebookUrl: 'https://evilfacebook.com/x' },
    ])
      expect([change, (await save(change)).status]).toEqual([change, 400]);
    await save({ instagramUrl, facebookUrl }).expect(200);
    expect(await shown()).toEqual([instagramUrl, facebookUrl]);
    // A page that was open since before the update does not know these fields, and must not clear them.
    await save({}).expect(200);
    expect(await shown()).toEqual([instagramUrl, facebookUrl]);
    expect((await save({ instagramUrl: '', facebookUrl: '' }).expect(200)).body).toMatchObject({
      instagramUrl: '',
      facebookUrl: '',
    });
    expect(await shown()).toEqual(['', '']);

    // The real outlet, saved before these fields existed.
    const setSlug = (to: string, change: object) =>
      Outlet.collection.updateOne({ _id: r.outlet.outletId }, { $set: { slug: to }, ...change });
    const old = r.outlet.slug;
    await setSlug('ahvanam-main', { $unset: { instagramUrl: '', facebookUrl: '' } });
    expect(await shown('ahvanam-main')).toEqual([instagramUrl, facebookUrl]);
    await save({ instagramUrl: '', facebookUrl }).expect(200);
    expect(await shown('ahvanam-main')).toEqual(['', facebookUrl]);
    await setSlug(old, {});
  });
  it('18: refuses a save from a page that is out of date', async () => {
    const { version } = (await r.admin.get('/')).body;
    const save = (name: string) => r.admin.patch('/', { name, address, expectedVersion: version });
    await save('First').expect(200);
    expect(code(await save('Second').expect(409))).toBe('SETTINGS_CHANGED');
    expect((await r.admin.get('/')).body.name).toBe('First');
  });
  it('17, 23, 24: GST rates are real, near today, never replaced silently, and can be taken back', async () => {
    const add = (rateBp: number, effectiveFrom: string, replace?: boolean) =>
      r.admin.post('/tax/rates', { rateBp, effectiveFrom, ...(replace && { replace }) });
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    await add(734, day(5)).expect(400);
    await add(500, '1900-01-01').expect(422);
    await add(500, '2099-01-01').expect(422);
    await add(1800, day(5)).expect(200);
    expect(code(await add(500, day(5)).expect(409))).toBe('RATE_EXISTS');
    await add(500, day(5), true).expect(200);
    const remove = (effectiveFrom: string) => r.admin.post('/tax/rates/remove', { effectiveFrom });
    const left = (await remove(day(5)).expect(200)).body.tax.rates;
    expect(left).toEqual([{ rateBp: 500, effectiveFrom: '2020-01-01' }]);
    expect(code(await remove('2020-01-01').expect(422))).toBe('RATE_STARTED');
  });
  it('110: logo and cover can be an upload or a link, and old records still work', async () => {
    const link = 'https://photos.example.com/logo.png';
    const save = (b: object) => r.admin.put('/branding', { logoUrl: null, coverUrl: null, ...b });
    await save({ logoUrl: 'https://elsewhere.example/x.png' }).expect(400);
    expect((await save({ logoLink: link }).expect(200)).body.branding.logoLink).toBe(link);
    const shown = async () =>
      ((await http.get(`/api/v1/public/outlets/${r.outlet.slug}/menu`)).body as PublicMenu).outlet.logoUrl;
    expect(await shown()).toBe(link);
    // A record from before links existed, with a photo from an older photo account.
    const old = 'https://ik.imagekit.io/older/logo.webp';
    await Outlet.collection.updateOne(
      { _id: r.outlet.outletId },
      { $set: { branding: { logoUrl: old, coverUrl: null } }, $unset: { version: '', reviewUrl: '' } },
    );
    expect((await r.admin.get('/').expect(200)).body).toMatchObject({
      version: 0,
      branding: { logoUrl: old, logoLink: null },
    });
    await save({ logoUrl: old, coverLink: link }).expect(200);
    expect(await shown()).toBe(old);
  });
  it('4, 34, 38: photos from other sites may load, and a missing file is not the home page', async () => {
    const res = await http.get('/health');
    expect(res.headers['content-security-policy']).toMatch(/img-src 'self' data: blob: https:/);
    await http.get('/assets/gone-123.js').expect(404);
  });
  it('36: a shared menu link carries the name, address and picture, safely', async () => {
    const o = await makeOutlet();
    const page = '<head>\n<meta name="description" content="Old." />\n<title>Ahvanam</title>\n</head>';
    await Outlet.updateOne(
      { _id: o.outletId },
      { $set: { name: 'A "$&" <b>Café</b>', 'branding.coverLink': 'https://photos.example/a.jpg' } },
    );
    const html = await menuPage(page, o.slug, 'https://eat.example');
    expect(html).toContain('<title>A &quot;$&amp;&quot; &lt;b&gt;Café&lt;/b&gt; · Menu</title>');
    expect(html).toContain('<meta property="og:image" content="https://photos.example/a.jpg" />');
    expect(html).toContain(`content="https://eat.example/m/${o.slug}"`);
    expect(html.match(/name="description"/g)).toHaveLength(1);
    expect(html).not.toContain('<b>');
    expect(await menuPage(page, 'no-such-menu', 'https://eat.example')).toBe(page);
  });
});

describe('staff', () => {
  const staff = async (id: string) =>
    ((await r.admin.get('/staff').expect(200)).body.staff as StaffMember[]).find((s) => s.id === id)!;
  const invite = async (email: string) =>
    (
      await r.admin
        .post('/staff', { name: 'New Person', email, role: 'waiter', outletIds: [r.outlet.id] })
        .expect(201)
    ).body as StaffMember;

  it('109: signing someone out answers with their new state', async () => {
    const one = await client('waiter', r.outlet, 'Sita');
    expect((await staff(one.membershipId)).signedIn).toBe(true);
    const res = await r.admin.post(`/staff/${one.membershipId}/sign-out`).expect(200);
    expect(res.body).toMatchObject({ id: one.membershipId, status: 'active', signedIn: false });
    await one.get('/tables').expect(401);
    await r.admin.post(`/staff/${one.membershipId}/sign-out`).expect(200);
  });
  it('26: someone who never signed in goes back to invited, not active', async () => {
    const made = await invite('never@demo.test');
    await r.admin.post(`/staff/${made.id}/deactivate`).expect(200);
    expect((await r.admin.post(`/staff/${made.id}/restore`).expect(200)).body.status).toBe('invited');
    const one = await client('waiter', r.outlet, 'Gita');
    await r.admin.post(`/staff/${one.membershipId}/deactivate`).expect(200);
    expect((await r.admin.post(`/staff/${one.membershipId}/restore`)).body.status).toBe('active');
  });
  it('101: a wrong invite can be corrected or cancelled until it is used', async () => {
    const made = await invite('wrnog@demo.test');
    const change = (id: string, email: string) => r.admin.post(`/staff/${id}/invite-email`, { email });
    await change(made.id, r.cashier.email).expect(409);
    expect((await change(made.id, 'right@demo.test').expect(200)).body).toMatchObject({
      email: 'right@demo.test',
      status: 'invited',
    });
    await deliverDue();
    expect(outbox.filter((m) => m.to === 'wrnog@demo.test')).toEqual([]);
    expect(outbox.some((m) => m.to === 'right@demo.test')).toBe(true);
    await signIn('right@demo.test');
    expect(code(await change(made.id, 'other@demo.test').expect(422))).toBe('ALREADY_JOINED');
    await r.admin.post(`/staff/${made.id}/cancel-invite`).expect(422);
    const second = await invite('second@demo.test');
    await r.admin.post(`/staff/${second.id}/cancel-invite`).expect(200);
    expect(await staff(second.id)).toBeUndefined();
    await invite('second@demo.test');
  });
});

describe('sign-in', () => {
  const ask = (email: string) => http.post('/api/v1/auth/otp/request').send({ email });
  it('16: says how long the wait really is', async () => {
    const start = Date.now();
    const at = (minutes: number) => setClock(() => new Date(start + minutes * 60_000));
    const email = 'nobody.here@demo.test';
    await ask(email).expect(200);
    expect((await ask(email).expect(429)).body.error.message).toMatch(/\d+ seconds$|1 minute$/);
    for (const m of [2, 4, 6, 8]) {
      at(m);
      await ask(email).expect(200);
    }
    at(10);
    const res = await ask(email).expect(429);
    expect(res.body.error.message).toMatch(/^You can ask for another code in 5[01] minutes$/);
    expect(res.body.error.details.resendInSeconds).toBeGreaterThan(2900);
  });
  it('73: does not count a code that could not be sent, and says that email is not working', async () => {
    const { email } = r.waiter2;
    const status = async () => (await http.get('/api/v1/auth/email-status').expect(200)).body.emailWorking;
    setMailProvider({ send: () => Promise.reject(new Error('down')) });
    setClock(() => new Date(Date.now() + 3 * 3_600_000));
    await ask(email).expect(200);
    await until(async () => !(await status()));
    expect((await http.get('/ready')).body).toEqual({ ok: true, email: 'failing' });
    const mark = outbox.length;
    // The code was never delivered, so the person may ask again as soon as the last try has failed.
    await until(async () => {
      await new Promise((done) => setTimeout(done, 200));
      return (await ask(email)).status === 200;
    });
    setMailProvider({ send: (to, mail) => (outbox.push({ to, mail }), Promise.resolve()) });
    await emailedCode(email, mark);
    expect(await status()).toBe(true);
  });
});
