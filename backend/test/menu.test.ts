import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { AppError } from '../src/common/errors.js';
import { fetchImage, isPublicAddress, type Get } from '../src/integrations/images/fetch-image.js';
import {
  client,
  dish,
  http,
  key,
  makeOutlet,
  restaurant,
  useDatabase,
  type TestRestaurant,
} from './harness.js';

useDatabase();
let r: TestRestaurant;
beforeAll(async () => {
  r = await restaurant();
});
const png = () =>
  sharp({ create: { width: 1600, height: 900, channels: 3, background: '#0C3C45' } })
    .png()
    .toBuffer();

describe('dishes', () => {
  it('needs a price, or at least two choices', async () => {
    await r.admin.post('/menu/items', dish(r.cat, 'A', 0, { pricePaise: null })).expect(400);
    await r.admin
      .post(
        '/menu/items',
        dish(r.cat, 'A', 0, { choiceLabel: { en: 'Size' }, options: [{ name: { en: 'S' }, pricePaise: 1 }] }),
      )
      .expect(400);
    await r.admin.post('/menu/items', dish(r.cat, 'dal', 100)).expect(409);
    await r.admin.post('/menu/items', dish(r.cat, 'A', 10.5)).expect(400);
  });
  it('shows hidden and archived dishes to the admin only, and never lets them be ordered', async () => {
    const x = (await r.admin.post('/menu/items', dish(r.cat, 'Secret', 100)).expect(201)).body;
    const names = async (who: 'admin' | 'waiter') =>
      (await r[who].get('/menu')).body.items.map((i: { name: { en: string } }) => i.name.en);
    const shown = async () =>
      JSON.stringify((await http.get(`/api/v1/public/outlets/${r.outlet.slug}/menu`).expect(200)).body);
    expect(await shown()).toContain('Secret');
    for (const state of ['hidden', 'archived']) {
      await r.admin.post(`/menu/items/${x.id}/state`, { state }).expect(200);
      expect(await names('admin')).toContain('Secret');
      expect(await names('waiter')).not.toContain('Secret');
      expect(await shown()).not.toContain('Secret');
      const line = { itemId: x.id, optionId: null, addOnIds: [], quantity: 1 };
      const res = await r.waiter
        .post(`/tables/${r.tables[3]}/tickets`, { expectedSessionId: null, lines: [line] }, key())
        .expect(422);
      expect(res.body.error.code).toBe('ITEM_UNAVAILABLE');
    }
  });
  it('keeps option ids when a price changes', async () => {
    const i = r.sized;
    const body = {
      name: i.name,
      description: i.description,
      categoryId: i.categoryId,
      diet: i.diet,
      imageUrl: null,
      choiceLabel: i.choiceLabel,
      pricePaise: null,
      options: i.options,
      addOns: i.addOns,
    };
    const after = (
      await r.admin
        .put(`/menu/items/${i.id}`, {
          ...body,
          options: [i.options[0], { ...i.options[1], pricePaise: 35000 }],
        })
        .expect(200)
    ).body;
    expect(after.options.map((o: { id: string }) => o.id)).toEqual(
      i.options.map((o: { id: string }) => o.id),
    );
  });
  it('removes only empty categories', async () => {
    await r.admin.post(`/menu/categories/${r.cat}/remove`).expect(422);
    const m = (await r.admin.post('/menu/categories', { name: { en: 'Empty' } })).body;
    await r.admin.post(`/menu/categories/${m.categories.at(-1).id}/remove`).expect(200);
  });
  it('gives the public only listed fields', async () => {
    const res = await http.get(`/api/v1/public/outlets/${r.outlet.slug}/menu`).expect(200);
    expect(Object.keys(res.body.outlet).sort()).toEqual(['address', 'coverUrl', 'logoUrl', 'name', 'phone']);
    expect(res.body.items[0].state).toBeUndefined();
    expect(res.headers['cache-control']).toMatch(/public/);
    await http.get('/api/v1/public/outlets/nope/menu').expect(404);
  });
});

describe('photos (§7)', () => {
  it('stores an upload as a smaller WebP and serves it', async () => {
    const res = await r.admin
      .post('/menu/images')
      .attach('photo', await png(), 'p.png')
      .expect(201);
    expect(res.body).toMatchObject({ width: 1200, height: 675 });
    const file = await http.get(res.body.url).expect(200);
    expect(file.headers['content-type']).toBe('image/webp');
  });
  it('checks the content, not the name', async () => {
    await r.admin.post('/menu/images').attach('photo', Buffer.from('<svg onload="x"/>'), 'p.png').expect(400);
    await r.admin
      .post('/menu/images')
      .attach('photo', Buffer.alloc(5 * 1024 * 1024 + 10), 'p.png')
      .expect(413);
    await r.admin
      .post('/menu/items', dish(r.cat, 'Hot link', 1, { imageUrl: 'https://elsewhere.example/x.png' }))
      .expect(400);
  });
  it('refuses links to internal addresses', async () => {
    for (const url of [
      'http://example.com/a.png',
      'https://127.0.0.1/a',
      'https://localhost/a',
      'https://[::1]/a',
      'https://10.0.0.8/a',
      'https://192.168.1.1/a',
      'https://169.254.169.254/latest',
      'https://[::ffff:127.0.0.1]/a',
      'https://0x7f000001/a',
      'https://user:pw@example.com/a',
    ])
      expect([url, (await r.admin.post('/menu/images/from-url', { url })).status]).toEqual([url, 400]);
    expect(['8.8.8.8', '2606:4700::1111'].map(isPublicAddress)).toEqual([true, true]);
    expect(['100.64.0.1', 'fd00::1', '0.0.0.0', '224.0.0.1'].map(isPublicAddress)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
  it('checks every redirect, and stops after a few', async () => {
    const to =
      (location: string): Get =>
      () =>
        Promise.resolve({ status: 302, location, body: Buffer.alloc(0) });
    await expect(fetchImage('https://example.com/a', to('https://169.254.169.254/'))).rejects.toThrow(
      /public/,
    );
    await expect(fetchImage('https://example.com/a', to('http://example.com/b'))).rejects.toThrow(/https/);
    await expect(fetchImage('https://example.com/a', to('/a'))).rejects.toThrow(/too many/);
    await expect(
      fetchImage('https://example.com/a', () => Promise.reject(new Error('x'))),
    ).rejects.toBeInstanceOf(AppError);
    const image = await png();
    expect(
      await fetchImage('https://example.com/a', () => Promise.resolve({ status: 200, body: image })),
    ).toBe(image);
  });
});

describe('import and copy', () => {
  const csv = `category,name,name_te,diet,choice,option,price,add_on
Starters,"Paneer, grilled",పనీర్,veg,,,240,
Biryani,Chicken Biryani,,non-veg,Portion,Mini,150,
Biryani,Chicken Biryani,,,,Full,"₹1,250.50",
Biryani,Chicken Biryani,,,,,30,Raita`;
  it('shows a dry run, loads, and changes nothing the second time', async () => {
    const o = await makeOutlet();
    const admin = await client('admin', o);
    const run = (dryRun: boolean, text = csv) => admin.post('/menu/import', { csv: text, dryRun });
    expect((await run(true).expect(200)).body.counts).toEqual({ create: 2, update: 0, unchanged: 0 });
    expect((await admin.get('/menu')).body.items).toHaveLength(0);
    await run(false).expect(200);
    const items = (await admin.get('/menu')).body.items;
    expect(items).toHaveLength(2);
    const biryani = items.find((i: { diet: string }) => i.diet === 'non_veg');
    expect(biryani.options.map((x: { pricePaise: number }) => x.pricePaise)).toEqual([15000, 125050]);
    expect(biryani.addOns[0].name.en).toBe('Raita');
    expect((await run(false).expect(200)).body.counts).toEqual({ create: 0, update: 0, unchanged: 2 });
    expect((await run(true, csv.replace('240', '260'))).body.counts).toEqual({
      create: 0,
      update: 1,
      unchanged: 1,
    });
    const broken = await run(true, csv.replace('240', 'free'));
    expect(broken.body.problems[0]).toMatchObject({ line: 2 });
    await run(false, csv.replace('240', 'free')).expect(422);
  });
  it('copies between outlets of one business and skips what is there', async () => {
    const second = await makeOutlet({ organizationId: r.outlet.organizationId });
    const to = (await import('./harness.js')).as(r.admin.token, second.id);
    const first = (await to.post('/menu/copy', { fromOutletId: r.outlet.id }).expect(200)).body;
    expect(first.items).toBeGreaterThan(1);
    expect((await to.post('/menu/copy', { fromOutletId: r.outlet.id }).expect(200)).body).toMatchObject({
      items: 0,
      categories: 0,
    });
  });
});
