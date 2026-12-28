import { expect, test, type Page } from '@playwright/test';
import { mailTo, noSideScroll, person, printed } from './helpers';

/** §8: a customer orders at the counter, and one step makes the order, the kitchen ticket and the bill. */
test.describe.configure({ mode: 'serial' });
let admin: Page;
let cashier: Page;
let waiter: Page;
/** The phone the cashier uses, 360 px wide. */
const phone = { width: 360, height: 760 };
test.beforeAll(async ({ browser }) => {
  test.setTimeout(150_000);
  [admin, cashier, waiter] = await Promise.all([
    person(browser, 'admin@demo.test'),
    person(browser, 'cashier@demo.test', phone),
    person(browser, 'waiter@demo.test', phone),
  ]);
});

const add = (page: Page, dish: string) =>
  page.getByRole('button', { name: `Add ${dish}`, exact: true }).click();
const cart = (page: Page) => page.getByRole('dialog', { name: 'Takeaway cart' });
const review = (page: Page) => page.getByRole('dialog', { name: 'Bill for takeaway' });
const viewCart = (page: Page) => page.getByRole('button', { name: /^(View|Check) cart$/ }).click();
async function toReview(page: Page) {
  await viewCart(page);
  await cart(page).getByRole('button', { name: 'Generate bill' }).click();
  await expect(review(page).getByText('CGST')).toBeVisible();
}
const confirm = (page: Page) => review(page).getByRole('button', { name: 'Generate bill' }).click();
const number = (page: Page) => page.locator('.takeaway-number');
const taken = async (page: Page) => Number(/\d+/.exec((await number(page).textContent()) ?? '')?.[0]);
let first = 0;

test('nothing can be billed while the day is closed, and the cashier learns it before choosing dishes', async () => {
  await cashier.goto('/takeaway');
  await expect(cashier.getByRole('heading', { name: /day is not open|already closed/ })).toBeVisible();
  await expect(cashier.getByRole('button', { name: /^Add / })).toHaveCount(0);
  await admin.goto('/day');
  const start = admin.getByRole('button', { name: /^(Open today|Reopen the day)$/ }).first();
  // After the table orders of today the day was closed. On its own, this file starts with a new day.
  const reopen = (await start.textContent()) === 'Reopen the day';
  await start.click();
  const box = admin.getByRole('alertdialog');
  if (reopen) await box.getByLabel('Reason for reopening').fill('Takeaway check');
  await box.getByRole('button', { name: /^(Open today|Reopen the day)$/ }).click();
  await expect(admin.getByRole('button', { name: 'Close the day' })).toBeVisible();
  await expect(cashier.getByRole('button', { name: 'Add Demo Palak Dal', exact: true })).toBeVisible();
});

test('a waiter has no takeaway button and cannot open the page', async () => {
  await waiter.goto('/');
  await expect(waiter.locator('.table-card').first()).toBeVisible();
  await expect(waiter.getByRole('link', { name: 'New takeaway' })).toHaveCount(0);
  await waiter.goto('/takeaway');
  await expect(waiter.getByRole('heading', { name: 'You cannot open this page' })).toBeVisible();
});

test('a cashier bills a takeaway on a phone and prints both papers', async () => {
  await cashier.goto('/');
  const start = cashier.getByRole('link', { name: 'New takeaway' });
  // Within reach of the thumb: at the bottom of the screen.
  expect((await start.boundingBox())!.y).toBeGreaterThan(phone.height * 0.8);
  await start.click();
  await add(cashier, 'Demo Chicken Dum Biryani');
  const box = cashier.getByRole('dialog', { name: 'Demo Chicken Dum Biryani' });
  await box.getByText('Full', { exact: true }).click();
  await box.getByText('Raita', { exact: true }).click();
  await box.getByRole('button', { name: /Add to cart/ }).click();
  await add(cashier, 'Demo Butter Naan');
  await add(cashier, 'Demo Butter Naan');
  await toReview(cashier);
  await expect(review(cashier).getByText('₹599.00')).toBeVisible(); // 420 + 30 + 2 x 60, and 5% GST, rounded
  await confirm(cashier);
  await expect(number(cashier)).toBeVisible();
  first = await taken(cashier);
  await noSideScroll(cashier);

  await cashier.getByRole('button', { name: 'Print bill' }).click();
  await expect.poll(async () => (await printed(cashier)).at(-1)).toContain('GSTIN');
  const bill = (await printed(cashier)).at(-1)!;
  expect(bill).toContain(`TAKEAWAY ${first}`);
  expect(bill).not.toContain('DUPLICATE');
  expect(bill).not.toMatch(/^Table/m);
  await cashier.getByRole('button', { name: 'Print kitchen slip' }).click();
  await expect.poll(async () => (await printed(cashier)).at(-1)).toContain('Order slip, not a bill');
  const slip = (await printed(cashier)).at(-1)!;
  expect(slip).toContain(`TAKEAWAY ${first}`);
  expect(slip).toMatch(/AHW-TAKEAWAY-S\d{3}-K01/);
  expect(slip).not.toContain('₹');
  await cashier.getByRole('button', { name: 'Print a duplicate' }).click();
  await expect.poll(async () => (await printed(cashier)).at(-1)).toContain('DUPLICATE');

  // The screen has its own address, so a refresh keeps the number.
  await cashier.reload();
  expect(await taken(cashier)).toBe(first);
});

test('a bill whose answer was lost is asked for again and exists once', async () => {
  await cashier.getByRole('button', { name: 'New takeaway' }).click();
  await add(cashier, 'Demo Palak Dal');
  await toReview(cashier);
  let lost = false;
  await cashier.route('**/takeaway/bills', async (route) => {
    if (lost) return route.continue();
    lost = true;
    await route.fetch(); // the server makes the bill
    await route.abort(); // the phone never hears back
  });
  await confirm(cashier);
  await expect(cart(cashier).getByText('we do not know if the bill was made')).toBeVisible();
  await expect(number(cashier)).toHaveCount(0);
  await cart(cashier).getByRole('button', { name: 'Try again' }).click();
  await expect(number(cashier)).toBeVisible();
  expect(await taken(cashier)).toBe(first + 1);
  await cashier.unroute('**/takeaway/bills');
  await admin.goto(`/orders?type=takeaway&dates=today&q=takeaway+${first + 1}`);
  await expect(admin.locator('tbody tr')).toHaveCount(1);
});

test('leaving with an unbilled cart asks first, and the cart is still there afterwards', async () => {
  await cashier.getByRole('button', { name: 'New takeaway' }).click();
  await add(cashier, 'Demo Curd Rice');
  await cashier.getByRole('link', { name: 'Back to tables' }).click();
  const ask = cashier.getByRole('alertdialog', { name: 'Leave this takeaway?' });
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(cashier).toHaveURL(/\/takeaway/);
  await cashier.getByRole('link', { name: 'Back to tables' }).click();
  await ask.getByRole('button', { name: 'Leave' }).click();
  await cashier.getByRole('link', { name: 'Finish takeaway' }).click();
  await viewCart(cashier);
  await expect(cart(cashier).getByText(/Unbilled takeaway from/)).toBeVisible();
  await expect(cart(cashier).getByRole('button', { name: 'Generate bill' })).toBeDisabled();
  await cart(cashier).getByRole('button', { name: 'Keep it' }).click();
  await expect(cart(cashier).getByRole('button', { name: 'Generate bill' })).toBeEnabled();
});

test('without a connection no bill can be made, and none is shown', async () => {
  await cashier.context().setOffline(true);
  await expect(cart(cashier).getByText(/No connection\. This cart is saved/)).toBeVisible({
    timeout: 30_000,
  });
  await expect(cart(cashier).getByRole('button', { name: 'Generate bill' })).toBeDisabled();
  await cashier.context().setOffline(false);
  await expect(cart(cashier).getByRole('button', { name: 'Generate bill' })).toBeEnabled({ timeout: 30_000 });
});

test('a price that changed is shown and must be accepted, and a hidden dish must be taken off', async () => {
  const price = async (rupees: string) => {
    await admin.goto('/menu?q=Curd');
    await admin.getByRole('button', { name: 'Edit Demo Curd Rice' }).click();
    const editor = admin.getByRole('dialog');
    await editor.getByLabel(/^Price/).fill(rupees);
    await editor.getByRole('button', { name: /^Save/ }).click();
    await expect(editor).toHaveCount(0);
  };
  await cart(cashier).getByRole('button', { name: 'Generate bill' }).click();
  await expect(review(cashier).getByText('CGST')).toBeVisible();
  await price('150');
  await confirm(cashier);
  await expect(review(cashier).getByText('A price changed')).toBeVisible();
  await expect(review(cashier).getByText(/^was ₹/)).toBeVisible();
  await expect(review(cashier).getByRole('button', { name: 'Generate bill' })).toBeDisabled();
  await expect(number(cashier)).toHaveCount(0);
  await review(cashier).getByRole('button', { name: 'I checked it' }).click();
  await expect(review(cashier).getByRole('button', { name: 'Generate bill' })).toBeEnabled();
  await review(cashier).getByRole('button', { name: 'Not yet' }).click();

  await admin.goto('/menu?q=Curd');
  await admin.getByRole('switch', { name: 'Demo Curd Rice is visible' }).click();
  await expect(cart(cashier).getByText('Not on the menu any more. Remove it.')).toBeVisible();
  await expect(cart(cashier).getByRole('button', { name: 'Generate bill' })).toBeDisabled();
  await cart(cashier).getByRole('button', { name: 'Remove dishes that left the menu' }).click();
  await expect(cart(cashier)).toHaveCount(0);
  await admin.getByRole('switch', { name: 'Demo Curd Rice is visible' }).click();
  await price('130');
});

test('history finds the takeaway, and voiding it can start it again with the same dishes', async () => {
  await admin.goto('/orders?dates=today');
  await admin.getByRole('combobox', { name: 'Order type' }).selectOption('Takeaway');
  await expect(admin.locator('tbody tr').first()).toContainText('Takeaway');
  await admin
    .getByRole('combobox', { name: 'Search bills' })
    .fill(`AHW-TAKEAWAY-S${String(first).padStart(3, '0')}`);
  await expect(admin.locator('tbody tr')).toHaveCount(1);
  const detail = admin.locator('.detail');
  await expect(detail.getByText(`Takeaway ${first}`)).toBeVisible();
  await expect(detail.getByText('Demo Cashier').first()).toBeVisible();
  const old = (await detail.getByRole('heading', { level: 2 }).textContent())!.trim();

  await detail.getByRole('button', { name: 'Void bill' }).click();
  const box = admin.getByRole('alertdialog');
  await expect(box.getByText('Reopen the table')).toHaveCount(0);
  await expect(box.getByRole('radio', { name: /Start again/ })).toBeChecked();
  await box.getByLabel('Reason').fill('The customer wanted one naan');
  await box.getByRole('button', { name: 'Void bill' }).click();
  const aside = admin.getByRole('complementary', { name: 'Cart' });
  await expect(aside.getByText(`Started again from void bill ${old}`)).toBeVisible();
  await expect(aside.getByText('Demo Chicken Dum Biryani')).toBeVisible();
  await aside.getByRole('button', { name: 'One less Demo Butter Naan' }).click();
  await aside.getByRole('button', { name: 'Generate bill' }).click();
  await expect(review(admin).getByText(`This bill replaces void bill ${old}`)).toBeVisible();
  await expect(review(admin).getByText('₹536.00')).toBeVisible(); // 510 and 5% GST = 535.50, rounded
  await confirm(admin);
  await expect(number(admin)).toBeVisible();
  await admin.getByRole('button', { name: 'View or void this bill' }).click();
  await expect(admin.getByRole('dialog').getByText('Replaces bill')).toBeVisible();
  await expect
    .poll(async () => (await mailTo('admin@demo.test')).some((m) => /void/i.test(m.Subject)))
    .toBe(true);
});

test('statistics show dine-in and takeaway apart, and both together are the total', async () => {
  await admin.goto('/statistics');
  await admin.getByRole('button', { name: 'Day', exact: true }).click();
  const rows = admin.locator('.by-type tbody tr');
  const cells = async (name: string) =>
    (
      await rows
        .filter({ has: admin.getByRole('cell', { name, exact: true }) })
        .locator('td')
        .allTextContents()
    )
      .slice(1)
      .map((x) => Number(x.replace(/[^\d.]/g, '')));
  await expect(rows.filter({ hasText: 'Billed sales' })).toBeVisible();
  // Two that were kept: the dal of the lost answer and the one that was started again.
  await expect.poll(async () => (await cells('Bills'))[1]).toBe(2);
  for (const name of ['Bills', 'Billed sales', 'Before GST', 'GST', 'Share of sales']) {
    const [dineIn, takeaway, total] = await cells(name);
    expect(dineIn! + takeaway!, name).toBeCloseTo(total!, 2);
  }
  await expect(admin.getByRole('heading', { name: 'Busy Takeaway Hours' })).toBeVisible();
  expect((await cells('Void bills'))[1]).toBe(1);
});
