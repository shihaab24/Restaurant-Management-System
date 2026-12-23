import { seedDemo } from './demo-data.js';
import { script } from './run.js';

// npm run seed:demo             outlet, people, tables, menu and DEMO tax settings
// npm run seed:demo -- --history  also about three weeks of past DEMO bills, for the statistics screen
script(async () => {
  const made = await seedDemo({ history: process.argv.includes('--history') });
  console.log(
    made
      ? 'Demo data is ready. Sign in as admin@demo.test, cashier@demo.test or waiter@demo.test.'
      : 'The demo data is already there. Nothing changed.',
  );
});
