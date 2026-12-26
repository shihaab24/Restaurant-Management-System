import { expect, type Browser, type Page } from '@playwright/test';

const INBOX = 'http://127.0.0.1:8125/api/v1';
interface Mail {
  ID: string;
  Subject: string;
  To: { Address: string }[];
}
export async function mailTo(email: string): Promise<{ ID: string; Subject: string }[]> {
  const { messages } = (await (await fetch(`${INBOX}/messages`)).json()) as { messages: Mail[] };
  return messages.filter((m) => m.To.some((t) => t.Address === email));
}
export async function readMail(id: string): Promise<string> {
  return ((await (await fetch(`${INBOX}/message/${id}`)).json()) as { Text: string }).Text;
}
/** Signs in the way a person does: ask for a code, read it in the inbox, type it. */
export async function signIn(page: Page, email: string) {
  const before = new Set((await mailTo(email)).map((m) => m.ID));
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  // One person can ask for a code once a minute, so a second sign-in in the same run has to wait its turn.
  // The box for the code opens then too, for a code that was sent before, so the note tells which one it is.
  await expect(async () => {
    if (await page.getByLabel('Email').isHidden()) {
      await page.goto('/login');
      await page.getByLabel('Email').fill(email);
    }
    await page.getByRole('button', { name: 'Send code' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible({ timeout: 3000 });
    await expect(page.getByText('If you already have a code')).toHaveCount(0, { timeout: 500 });
  }).toPass({ timeout: 75_000, intervals: [5000] });
  let code = '';
  await expect
    .poll(
      async () => {
        const fresh = (await mailTo(email)).find((m) => !before.has(m.ID));
        code = fresh ? (/\b\d{6}\b/.exec(await readMail(fresh.ID))?.[0] ?? '') : '';
        return code;
      },
      { timeout: 20_000 },
    )
    .toMatch(/^\d{6}$/);
  await page.getByLabel(/code/i).fill(code);
  await page.waitForURL((u) => u.pathname !== '/login');
}
export async function person(
  browser: Browser,
  email: string,
  options: { width?: number; height?: number; calm?: boolean } = {},
): Promise<Page> {
  const context = await browser.newContext({
    reducedMotion: options.calm ? 'reduce' : 'no-preference',
    viewport: { width: options.width ?? 1440, height: options.height ?? 900 },
    ...((options.width ?? 1440) < 600 && { hasTouch: true, isMobile: true }),
  });
  const page = await context.newPage();
  // The print window would block the test. Count the calls and keep what would have been printed.
  await page.addInitScript(() => {
    const w = window as unknown as { printed: string[] };
    w.printed = [];
    window.print = () => void w.printed.push(document.getElementById('print-root')?.innerText ?? '');
  });
  await signIn(page, email);
  return page;
}
export const printed = (page: Page) =>
  page.evaluate(() => (window as unknown as { printed: string[] }).printed);
export const table = (page: Page, label: string) =>
  page.locator('.table-card').filter({ has: page.getByRole('heading', { name: label, exact: true }) });
export const noSideScroll = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBeLessThanOrEqual(0);
