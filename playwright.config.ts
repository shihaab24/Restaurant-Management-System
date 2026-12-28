import { defineConfig } from '@playwright/test';

/**
 * Runs against its own temporary copy of the whole system, on its own ports, so it never touches the data you
 * test with by hand. It uses the Google Chrome that is already on the computer; CI installs its own.
 */
const web = 'http://localhost:5273';
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: web,
    channel: process.env.CI ? undefined : 'chrome',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    timezoneId: 'Asia/Kolkata',
    locale: 'en-IN',
    actionTimeout: 10_000,
  },
  projects: [
    { name: 'flow', testMatch: /flow\.spec\.ts/ },
    { name: 'takeaway', testMatch: /takeaway\.spec\.ts/ },
    { name: 'screens', testMatch: /screens\.spec\.ts/ },
  ],
  webServer: {
    command: 'npm run local -w backend -- --temporary',
    url: `${web}/api/v1/openapi.json`,
    timeout: 240_000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    env: {
      LOCAL_MONGO_PORT: '27118',
      LOCAL_SMTP_PORT: '1125',
      LOCAL_INBOX_PORT: '8125',
      LOCAL_API_PORT: '4100',
      LOCAL_WEB_PORT: '5273',
    },
  },
});
