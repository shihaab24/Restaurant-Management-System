import { describe, expect, it } from 'vitest';
import { isGstin } from '@ahvanam/shared';
import { seedDemo } from '../scripts/demo-data.js';
import { Bill } from '../src/modules/billing/bill.models.js';
import { Notification } from '../src/modules/notifications/notifications.js';
import { Outlet } from '../src/modules/outlets/outlet.model.js';
import { signIn, as, useDatabase } from './harness.js';

useDatabase();
describe('demo data', () => {
  it('refuses to run in production', async () => {
    const was = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    await expect(seedDemo({ history: false })).rejects.toThrow(/refused/);
    process.env.NODE_ENV = was;
    expect(await Outlet.countDocuments()).toBe(0);
  });
  it('makes a working outlet, labelled DEMO, once', async () => {
    expect(await seedDemo({ history: true })).toBe(true);
    expect(await seedDemo({ history: true })).toBe(false);
    const o = (await Outlet.findOne({ slug: 'demo-ahvanam' }))!;
    expect(isGstin(o.tax.gstin)).toBe(true);
    expect(o.tax.legalName).toMatch(/DEMO/);
    expect(await Bill.countDocuments()).toBeGreaterThan(80);
    expect(await Bill.countDocuments({ orderType: 'TAKEAWAY' })).toBeGreaterThan(20);
    expect(await Notification.countDocuments()).toBe(0);
    for (const role of ['admin', 'cashier', 'waiter']) {
      const { token } = await signIn(`${role}@demo.test`);
      const me = as(token, o.id);
      expect((await me.get('/tables').expect(200)).body.tables).toHaveLength(8);
    }
  });
});
