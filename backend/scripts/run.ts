import { parseArgs } from 'node:util';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { connectDatabase } from '../src/database.js';

/** Connects, runs the work, and exits with a readable message. */
export function script(work: () => Promise<void>): void {
  (async () => {
    await connectDatabase(env().MONGODB_URI);
    await work();
    await mongoose.disconnect();
  })().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
export function options<K extends string>(
  required: K[],
  optional: string[] = [],
): Record<K, string> & Record<string, string | undefined> {
  const { values } = parseArgs({
    options: Object.fromEntries([...required, ...optional].map((k) => [k, { type: 'string' as const }])),
    strict: true,
  });
  const missing = required.filter((k) => !values[k]);
  if (missing.length) {
    console.error(`Missing: ${missing.map((k) => `--${k}`).join(' ')}`);
    process.exit(1);
  }
  return values as Record<K, string> & Record<string, string | undefined>;
}
