import { expect, test, type Page } from '@playwright/test';
import { mailTo, person, printed, readMail, table } from './helpers';

test.describe.configure({ mode: 'serial' });
let admin: Page;
let cashier: Page;
let waiter: Page;

test.beforeAll(async ({ browser }) => {
  [admin, cashier, waiter] = await Promise.all([
    person(browser, 'admin@demo.test'),
    person(browser, 'cashier@demo.test'),
    person(browser, 'waiter@demo.test', { width: 360, height: 760 }),
  ]);
});

async function order(page: Page, label: string, dishes: { name: string; choice?: string; addOn?: string }[]) {
  await page.goto('/');
  await table(page, label).click();
  await page.getByRole('link', { name: /Take an order|Add items/ }).click();
  for (const d of dishes) {
    await page.getByRole('button', { name: `Add ${d.name}`, exact: true }).click();
    if (!d.choice) continue;
    const box = page.getByRole('dialog', { name: d.name });
    await box.getByText(d.choice, { exact: true }).click();
    if (d.addOn) await box.getByText(d.addOn, { exact: true }).click();
    await box.getByRole('button', { name: /Add to cart/ }).click();
  }
  await page.getByRole('button', { name: 'View cart' }).click();
}
const send = (page: Page, label: string) =>
  page
    .getByRole('dialog')
    .getByRole('button', { name: `Send order to ${label}` })
    .click();

test('each role sees only its own pages', async () => {
  await expect(admin.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText([
    'Home',
    'Menu',
    'Order History',
    'Statistics',
    'Staff Management',
    'Business Day',
  ]);
  await expect(cashier.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText([
    'Home',
    'Order History',
    'Statistics',
    'Business Day',
  ]);
  await waiter.goto('/statistics');
  await expect(waiter.getByRole('heading', { name: 'You cannot open this page' })).toBeVisible();
  await cashier.goto('/staff');
  await expect(cashier.getByRole('heading', { name: 'You cannot open this page' })).toBeVisible();
});

test('nobody can order until a cashier opens the day, and everyone sees it open', async () => {
  await waiter.goto('/');
  await expect(waiter.getByText('The day is not open.')).toBeVisible();
  await expect(waiter.getByRole('button', { name: 'Open today' })).toHaveCount(0);
  await cashier.goto('/');
  await cashier.getByRole('button', { name: 'Open today' }).click();
  await cashier.getByRole('alertdialog').getByRole('button', { name: 'Open today' }).click();
  await expect(cashier.getByText('The day is open')).toBeVisible();
  await expect(waiter.getByText('The day is not open.')).toHaveCount(0);
});

test('a waiter orders on a phone and the cashier sees it without reloading', async () => {
  await cashier.goto('/');
  await expect(table(cashier, 'T03')).toContainText('Available');
  await order(waiter, 'T03', [
    { name: 'Demo Chicken Dum Biryani', choice: 'Full', addOn: 'Raita' },
    { name: 'Demo Butter Naan' },
    { name: 'Demo Butter Naan' },
  ]);
  await expect(waiter.getByRole('dialog').getByText('₹570')).toBeVisible(); // 420 + 30 + 2 x 60
  await send(waiter, 'T03');
  await expect(waiter.getByText(/^Order AHW-T03-S\d+-K01 sent/)).toBeVisible();
  await expect(table(cashier, 'T03')).toContainText('Occupied');
  await expect(table(cashier, 'T03')).toContainText('₹599'); // the running total includes GST
  await waiter.getByRole('button', { name: /^Print slip AHW/ }).click();
  await expect.poll(async () => (await printed(waiter)).join()).toContain('Order slip, not a bill');
  await expect(waiter.getByRole('button', { name: 'Generate bill' })).toHaveCount(0);
});

test('items added while the bill is on screen must be checked before it is made', async () => {
  await table(cashier, 'T03').click();
  await cashier.getByRole('button', { name: 'Generate bill' }).click();
  const bill = cashier.getByRole('dialog', { name: 'Bill for T03' });
  await expect(bill.getByText('Demo Butter Naan')).toBeVisible();
  await order(waiter, 'T03', [{ name: 'Demo Curd Rice' }]);
  await send(waiter, 'T03');
  await expect(bill.getByText('The order changed while you were looking.')).toBeVisible();
  await expect(bill.getByRole('button', { name: 'Generate bill' })).toBeDisabled();
  await bill.getByRole('button', { name: 'I checked it' }).click();
  await bill.getByRole('button', { name: 'Generate bill' }).click();
  // 700 before GST, 5% GST: 17.50 + 17.50
  const made = cashier.getByRole('dialog', { name: /^Bill DM1/ });
  await expect(made.getByText('₹735.00').first()).toBeVisible();
  await expect(made.getByText('₹17.50')).toHaveCount(2);
  await made.getByRole('button', { name: 'Print bill' }).click();
  await expect.poll(async () => (await printed(cashier)).at(-1)).toContain('GSTIN');
  expect((await printed(cashier)).at(-1)).not.toContain('DUPLICATE');
  await made.getByRole('button', { name: 'Print a duplicate' }).click();
  await expect.poll(async () => (await printed(cashier)).at(-1)).toContain('DUPLICATE');
  await made.getByRole('button', { name: 'Done' }).click();
  await expect(table(cashier, 'T03')).toContainText('Available');
});

test('an order whose answer was lost is sent again and arrives once', async () => {
  await order(waiter, 'T05', [{ name: 'Demo Palak Dal' }]);
  let first = true;
  await waiter.route('**/tickets', async (route) => {
    if (!first) return route.continue();
    first = false;
    await route.fetch(); // the server saves it
    await route.abort(); // the phone never hears back
  });
  await send(waiter, 'T05');
  await expect(waiter.getByRole('dialog').getByText('we do not know if this order arrived')).toBeVisible();
  await waiter.getByRole('dialog').getByRole('button', { name: 'Send again' }).click();
  await expect(waiter.getByText(/^Order AHW-T05-S\d+-K01 sent/)).toBeVisible();
  await waiter.unroute('**/tickets');
  await expect(waiter.locator('.ticket')).toHaveCount(1);
});

test('a cart left on the phone is kept, and confirmed before it is sent', async () => {
  await order(waiter, 'T05', [{ name: 'Demo Curd Rice' }]);
  await waiter.reload();
  await waiter.getByRole('button', { name: 'Check cart' }).click();
  const cart = waiter.getByRole('dialog');
  await expect(cart.getByText(/Unsent order from/)).toBeVisible();
  await expect(cart.getByRole('button', { name: 'Send order to T05' })).toBeDisabled();
  await cart.getByRole('button', { name: 'Keep it' }).click();
  await send(waiter, 'T05');
  await expect(waiter.getByText(/K02 sent/)).toBeVisible();
});

test('tables are merged, an item is cancelled with a reason, and one bill is made', async () => {
  await cashier.goto('/');
  await cashier.getByRole('button', { name: 'Merge tables' }).click();
  const box = cashier.getByRole('dialog', { name: 'Merge tables' });
  await box.getByText('T05', { exact: true }).click();
  await box.getByText('T06', { exact: true }).click();
  await box.getByRole('button', { name: 'Merge tables' }).click();
  await expect(table(cashier, 'T06')).toContainText('T05+T06');
  await table(cashier, 'T06').click();
  await cashier.getByRole('button', { name: 'Cancel Demo Curd Rice' }).click();
  const cancel = cashier.getByRole('alertdialog', { name: 'Cancel Demo Curd Rice?' });
  await cancel.getByRole('button', { name: 'Cancel item' }).click();
  await expect(cancel.getByText('Say why, in a few words')).toBeVisible();
  await cancel.getByRole('button', { name: 'Guest changed their mind' }).click();
  await cancel.getByRole('button', { name: 'Cancel item' }).click();
  await expect(cashier.getByText(/1 cancelled by Demo Cashier: Guest changed their mind/)).toBeVisible();
  await cashier.getByRole('button', { name: 'Generate bill' }).click();
  await cashier
    .getByRole('dialog', { name: /^Bill for T05\+T06/ })
    .getByRole('button', { name: 'Generate bill' })
    .click();
  await expect(cashier.getByRole('dialog', { name: /^Bill DM1/ }).getByText('₹179.00')).toBeVisible(); // 170 + 5% = 178.50, rounded
  await cashier
    .getByRole('dialog', { name: /^Bill DM1/ })
    .getByRole('button', { name: 'Done' })
    .click();
});

test('a wrong bill is voided and replaced by a corrected one', async () => {
  await cashier.goto('/orders?q=T03');
  const detail = cashier.locator('.detail');
  await expect(detail.getByText('₹735.00')).toBeVisible();
  await detail.getByRole('button', { name: 'Void bill' }).click();
  const box = cashier.getByRole('alertdialog');
  await box.getByText('Issue a corrected bill').click();
  await box.getByLabel('Take off Demo Curd Rice').selectOption('1');
  await box.getByLabel('Reason').fill('Curd rice was not ordered');
  await box.getByRole('button', { name: 'Void bill' }).click();
  await expect(cashier.getByText(/is void\. Corrected bill/)).toBeVisible();
  await expect(detail.getByText(/^Replaces/)).toBeVisible();
  await expect(detail.getByText('₹599.00')).toBeVisible(); // 570 + 5% = 598.50, rounded
  await expect
    .poll(async () => (await mailTo('admin@demo.test')).some((m) => /void/i.test(m.Subject)))
    .toBe(true);
});

test('a guest goes from the chef to a dish without signing in, in Telugu too', async ({ browser }) => {
  const guest = await (await browser.newContext({ viewport: { width: 360, height: 760 } })).newPage();
  await guest.goto('/m/demo-ahvanam');
  await expect(guest).toHaveTitle(/Demo|DEMO/);
  await expect(guest.getByRole('heading', { name: 'What would you like to explore?' })).toBeVisible();
  await guest.getByRole('button', { name: 'Veg menu', exact: true }).click();
  await expect(guest.getByRole('heading', { name: 'Veg menu' })).toBeVisible();
  await guest.getByRole('button', { name: /^Breads/ }).click();
  await expect(guest.getByRole('heading', { name: 'Demo Butter Naan' })).toBeVisible();
  await guest.getByRole('button', { name: 'తెలుగు' }).click();
  await expect(guest.getByRole('heading', { name: 'డెమో బటర్ నాన్' })).toBeVisible();
  // No Telugu name was typed for this one, so it stays in English. A Telugu search still works.
  await guest.getByRole('searchbox').fill('palak');
  await expect(guest.getByRole('heading', { name: 'Demo Palak Dal' })).toBeVisible();
  await guest.getByRole('searchbox').fill('నాన్');
  await expect(guest.getByRole('heading', { name: 'డెమో బటర్ నాన్' })).toBeVisible();

  await admin.goto('/menu?q=Butter');
  await admin.getByRole('switch', { name: 'Demo Butter Naan is visible' }).click();
  await expect(admin.getByText('Demo Butter Naan is hidden from guests and new orders')).toBeVisible();
  await guest.reload();
  await expect(guest.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(guest.getByRole('heading', { name: 'డెమో బటర్ నాన్' })).toHaveCount(0);
  await admin.getByRole('switch', { name: 'Demo Butter Naan is visible' }).click();
  await guest.context().close();
});

test('the day closes once, and the summary matches the bills', async () => {
  await cashier.goto('/day');
  await cashier.getByRole('button', { name: 'Close the day' }).click();
  await cashier.getByRole('alertdialog').getByRole('button', { name: 'Close the day' }).click();
  await expect(cashier.getByText('Only an admin can reopen a closed day.')).toBeVisible();
  await admin.goto('/statistics');
  await admin.getByRole('button', { name: 'Day', exact: true }).click();
  await expect(
    admin.locator('.kpi').filter({ hasText: 'Billed sales' }).getByText('₹778', { exact: true }),
  ).toBeVisible(); // 599 + 179
  await expect
    .poll(async () => (await mailTo('admin@demo.test')).some((m) => /summary/i.test(m.Subject)), {
      timeout: 20_000,
    })
    .toBe(true);
  const mail = (await mailTo('admin@demo.test')).find((m) => /summary/i.test(m.Subject))!;
  expect(await readMail(mail.ID)).toContain('778');
});

test('signing out ends the session', async () => {
  await cashier.getByRole('button', { name: /account menu$/ }).click();
  await cashier.getByRole('button', { name: 'Sign out' }).click();
  const box = cashier.getByRole('dialog').or(cashier.getByRole('alertdialog'));
  await box
    .getByRole('button', { name: /Sign out/ })
    .first()
    .click();
  await expect(cashier).toHaveURL(/\/login/);
  await cashier.goto('/orders');
  await expect(cashier).toHaveURL(/\/login/);
});
