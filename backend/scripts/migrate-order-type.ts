import { parseArgs } from 'node:util';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { markDineIn, refusal } from '../src/migrations/order-type.js';

// npm run migrate:order-type -w backend                 counts only, writes nothing
// npm run migrate:order-type -w backend -- --apply      writes
const { values } = parseArgs({
  options: { apply: { type: 'boolean', default: false }, confirm: { type: 'string' } },
  strict: true,
});

async function run() {
  // Not through connectDatabase(), because that builds indexes and a dry run must change nothing.
  await mongoose.connect(env().MONGODB_URI, { serverSelectionTimeoutMS: 8000, autoIndex: false });
  const db = mongoose.connection.db!;
  console.log(`Database: ${db.databaseName}`);
  const no = refusal({
    apply: values.apply,
    confirm: values.confirm,
    database: db.databaseName,
    production: env().NODE_ENV === 'production',
  });
  if (no) throw new Error(no);
  for (const [name, c] of Object.entries(await markDineIn(db, { apply: values.apply })))
    console.log(
      `${name}: ${c.all} records, ${c.withoutType} without an order type` +
        (values.apply ? `, ${c.changed} marked as dine-in` : ''),
    );
  console.log(values.apply ? 'Done.' : 'Dry run: nothing was changed. Add --apply to write.');
}
run()
  .catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
