import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { noSideScroll, person, table } from './helpers';

/** Every screen at desktop size and at 360 px: no sideways scrolling, targets big enough, and a picture kept. */
const OUT = 'docs/screens';
mkdirSync(OUT, { recursive: true });
const SIZES = { desktop: { width: 1440, height: 900 }, phone: { width: 360, height: 760 } };

async function shot(page: Page, name: string, setup?: () => Promise<void>, both = true) {
  for (const [size, viewport] of Object.entries(SIZES)) {
    if (!both && size === 'phone') continue;
    await page.setViewportSize(viewport);
    if (setup) await setup();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.sk')).toHaveCount(0);
    await page.waitForTimeout(150); // animations are off, but charts still measure themselves
    await page.screenshot({
      path: `${OUT}/${name}-${size}.png`,
      fullPage: !(await page.locator('dialog[open]').count()),
    });
    await test.step(`${name} at ${size}`, async () => {
      await noSideScroll(page);
      if (size === 'phone') expect.soft(await small(page), `${name}: targets under 44 px`).toEqual([]);
    });
  }
}
/** Visible controls smaller than 44 px. A control inside a larger label counts as the label. */
const small = (page: Page) =>
  page.evaluate(() => {
    const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
    return [...top.querySelectorAll<HTMLElement>('button, a[href], select, input, textarea')]
      .filter((e) => {
        if (
          !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ||
          e.closest('.side:not(.open), .skip')
        )
          return false;
        const box = (e.closest('label') ?? e).getBoundingClientRect();
        const inText = e.tagName === 'A' && getComputedStyle(e).display === 'inline';
        return !inText && box.width > 0 && box.right > 0 && (box.height < 43.5 || box.width < 43.5);
      })
      .map(
        (e) =>
          `${e.tagName} "${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 40)}" ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`,
      );
  });
const go = (page: Page, path: string) => () => page.goto(path).then(() => undefined);

test('sign-in and public menu', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await shot(page, 'login', go(page, '/login'));
  await shot(page, 'login-error', async () => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Send code' }).click();
  });
  await shot(page, 'public-menu', go(page, '/m/demo-ahvanam'));
  await shot(page, 'public-menu-categories', go(page, '/m/demo-ahvanam?food=all'));
  await shot(page, 'public-menu-dishes', async () => {
    await page.goto('/m/demo-ahvanam?food=all');
    await page.locator('.cat').first().click();
  });
  await shot(page, 'public-menu-jump', async () => {
    await page.goto('/m/demo-ahvanam?food=non_veg');
    await page.locator('.cat').first().click();
    await page.getByRole('button', { name: 'Categories', exact: true }).click();
  });
  await shot(page, 'public-menu-search', go(page, '/m/demo-ahvanam?food=all&q=biryani'));
  await page.getByRole('button', { name: 'తెలుగు' }).click();
  await shot(page, 'public-menu-telugu', go(page, '/m/demo-ahvanam?food=all'));
  await shot(page, 'public-menu-missing', go(page, '/m/nothing-here'));
});

test('admin screens', async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await person(browser, 'admin@demo.test', { calm: true });
  await page.goto('/day');
  const start = page.getByRole('button', { name: /^(Open today|Reopen the day|Close the day)$/ }).first();
  await expect(start).toBeVisible();
  if ((await start.textContent()) !== 'Close the day') {
    await start.click();
    const box = page.getByRole('alertdialog');
    if (await box.getByLabel('Reason for reopening').count())
      await box.getByLabel('Reason for reopening').fill('Screens check');
    await box.getByRole('button', { name: /^(Open today|Reopen the day)$/ }).click();
    await expect(page.getByRole('button', { name: 'Close the day' })).toBeVisible();
  }
  // Something on the tables to look at
  for (const [label, dish] of [
    ['T01', 'Demo Chicken 65'],
    ['T04', 'Demo Gutti Vankaya'],
  ] as const) {
    await page.goto('/');
    await table(page, label).click();
    const link = page.getByRole('link', { name: /Take an order|Add items/ });
    if ((await link.textContent())?.includes('Take')) {
      await link.click();
      await page.getByRole('button', { name: `Add ${dish}`, exact: true }).click();
      await page.getByRole('button', { name: 'Add Demo Palak Dal', exact: true }).click();
      if (label === 'T01')
        await page.getByRole('button', { name: 'Add Demo Curd Rice', exact: true }).click();
      await page.getByRole('button', { name: `Send order to ${label}` }).click();
      await expect(page.getByText(/^Order AHW/)).toBeVisible();
    }
  }
  const click =
    (path: string, name: string | RegExp, role: 'button' | 'link' = 'button') =>
    async () => {
      await page.goto(path);
      await page.getByRole(role, { name }).first().click();
    };
  const open = (label: string) => async () => {
    await page.goto('/');
    await table(page, label).click();
  };
  await shot(page, 'tables', go(page, '/'));
  await shot(page, 'table-free', open('T02'));
  await shot(page, 'table-occupied', open('T01'));
  await shot(page, 'table-add', click('/', 'Add table'));
  await shot(page, 'tables-merge', click('/', 'Merge tables'));
  await shot(page, 'cancel-item', async () => {
    await open('T01')();
    await page.getByRole('button', { name: 'Cancel Demo Chicken 65' }).click();
  });
  await shot(page, 'bill-review', async () => {
    await open('T01')();
    await page.getByRole('button', { name: 'Generate bill' }).click();
    await expect(page.getByRole('dialog', { name: /^Bill for/ }).getByText('CGST')).toBeVisible();
  });
  await shot(page, 'order', async () => {
    await open('T04')();
    await page.getByRole('link', { name: 'Add items' }).click();
  });
  // Row 100 of the bug sheet: a phone held sideways still shows dishes, not only bars
  await page.setViewportSize({ width: 740, height: 360 });
  await open('T04')();
  await page.getByRole('link', { name: 'Add items' }).click();
  await page.getByRole('button', { name: 'Add Demo Curd Rice', exact: true }).click();
  await page.evaluate(() => window.scrollTo(0, 420));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/order-sideways.png` });
  const free = await page.evaluate(() => {
    const seen = [...document.querySelectorAll('.row-dish')].filter((d) => {
      const { left, top, bottom, width, height } = d.getBoundingClientRect();
      if (top < 0 || bottom > innerHeight) return false;
      return d.contains(document.elementFromPoint(left + width / 3, top + height / 2));
    });
    return new Set(seen.map((d) => Math.round(d.getBoundingClientRect().top))).size;
  });
  expect(free).toBeGreaterThanOrEqual(2);
  await page.getByRole('button', { name: 'View cart' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove Demo Curd Rice' }).click();
  await shot(page, 'order-choices', async () => {
    await open('T04')();
    await page.getByRole('link', { name: 'Add items' }).click();
    await page.getByRole('button', { name: 'Add Demo Chicken Dum Biryani' }).click();
  });
  const phoneCart = async () => {
    const view = page.getByRole('button', { name: /^(View|Check) cart$/ });
    if (await view.isVisible()) await view.click();
  };
  const fresh = async () => {
    await page.goto('/takeaway');
    await expect(page.getByRole('button', { name: 'Add Demo Palak Dal', exact: true })).toBeVisible();
    // The cart stays on the device, so the second size finds the dishes of the first.
    if (await page.getByText('Cart is empty').or(page.getByText('The cart is empty')).first().isVisible()) {
      await page.getByRole('button', { name: 'Add Demo Palak Dal', exact: true }).click();
      await page.getByRole('button', { name: 'Add Demo Butter Naan', exact: true }).click();
      await phoneCart();
    } else {
      await phoneCart();
      const keep = page.getByRole('button', { name: 'Keep it' });
      if (await keep.isVisible()) await keep.click();
    }
  };
  const review = async () => {
    await fresh();
    await page.getByRole('button', { name: 'Generate bill' }).last().click();
    await expect(page.getByRole('dialog', { name: 'Bill for takeaway' }).getByText('CGST')).toBeVisible();
  };
  await shot(page, 'takeaway', go(page, '/takeaway'));
  await shot(page, 'takeaway-cart', fresh);
  await shot(page, 'takeaway-review', review);
  await page.setViewportSize(SIZES.desktop);
  await review();
  await page
    .getByRole('dialog', { name: 'Bill for takeaway' })
    .getByRole('button', { name: 'Generate bill' })
    .click();
  await expect(page.getByRole('button', { name: 'Print kitchen slip' })).toBeVisible();
  const sold = page.url();
  await shot(page, 'takeaway-done', go(page, sold));
  const openBill = async () => {
    await page.goto(sold);
    await page.getByRole('button', { name: 'View or void this bill' }).click();
  };
  await shot(page, 'takeaway-bill', openBill);
  await shot(page, 'takeaway-void', async () => {
    await openBill();
    await page.getByRole('button', { name: 'Void', exact: true }).click();
  });
  await shot(page, 'menu', go(page, '/menu'));
  await shot(page, 'menu-dish', click('/menu', 'Edit Demo Chicken Dum Biryani'));
  await shot(page, 'menu-categories', click('/menu', 'Categories'));
  await shot(page, 'menu-copy', click('/menu', 'Copy menu'));
  await shot(page, 'menu-archive', click('/menu', 'Archive Demo Curd Rice'));
  await shot(page, 'menu-import', async () => {
    await page.goto('/menu/import');
    await page.getByLabel('Choose a menu file').setInputFiles({
      name: 'menu.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'category,name,diet,price,image_url\nStarters,Paneer Tikka,veg,280,\nBiryani,Chicken Biryani,non-veg,,\n',
      ),
    });
    await expect(page.getByText(/Fix \d+ problem/)).toBeVisible();
  });
  await shot(page, 'orders', go(page, '/orders'));
  await shot(page, 'orders-takeaway', go(page, '/orders?type=takeaway'));
  await shot(page, 'order-bill', async () => {
    await page.goto('/orders');
    await page.locator('tbody tr').first().click();
    if ((page.viewportSize()?.width ?? 0) > 1240)
      await page.getByRole('button', { name: 'View bill', exact: true }).click();
  });
  await shot(page, 'order-void', async () => {
    await page.goto('/orders?q=');
    await page.getByRole('combobox', { name: 'Status' }).selectOption('issued');
    await page.locator('.detail').getByRole('button', { name: 'Void bill' }).click();
  });
  await shot(page, 'statistics', go(page, '/statistics'));
  await shot(page, 'statistics-quarter', click('/statistics', 'Quarter'));
  await shot(page, 'statistics-year', click('/statistics', 'Financial year'));
  await shot(page, 'staff', go(page, '/staff'));
  await shot(page, 'staff-invite', click('/staff', 'Add Waiter'));
  await shot(page, 'day', go(page, '/day'));
  await shot(page, 'day-close', click('/day', 'Close the day'));
  await shot(page, 'settings', go(page, '/settings'));
  await shot(page, 'account', go(page, '/account'));
  await page.setViewportSize(SIZES.desktop);
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch to evening theme' }).click();
  for (const [name, path] of [
    ['tables', '/'],
    ['menu', '/menu'],
    ['orders', '/orders'],
    ['takeaway', '/takeaway'],
    ['takeaway-done', sold],
    ['statistics', '/statistics'],
    ['staff', '/staff'],
    ['settings', '/settings'],
  ] as const)
    await shot(page, `${name}-evening`, go(page, path), name.startsWith('takeaway'));
  await page.setViewportSize(SIZES.phone);
  await page.goto('/');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/navigation-phone.png` });
  // Losing the connection is said plainly, and the screen stays usable
  await page.goto('/orders');
  await page.waitForLoadState('networkidle');
  await page.context().setOffline(true);
  await page.getByRole('combobox', { name: 'Search bills' }).fill('T01');
  await expect(page.getByText(/connection/i).first()).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByText(/^Reconnecting/)).toBeVisible();
  await page.screenshot({ path: `${OUT}/offline-phone.png` });
  await page.context().setOffline(false);
  await expect(page.getByText(/^Reconnecting/)).toHaveCount(0);
});
