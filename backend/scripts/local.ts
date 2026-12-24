import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { startDevMail } from './dev-mail.js';
import { ensureEnvFile } from './generate-secrets.js';

/**
 * Everything on one computer without Docker: a real MongoDB replica set whose data stays in backend/.data,
 * a local inbox, the API and the website. --empty skips the demo data; --temporary keeps nothing.
 */
const root = fileURLToPath(new URL('../..', import.meta.url));
const has = (flag: string) => process.argv.includes(flag);
const port = (name: string, fallback: number) => Number(process.env[name] ?? fallback);
const ports = {
  mongo: port('LOCAL_MONGO_PORT', 27018),
  smtp: port('LOCAL_SMTP_PORT', 1025),
  inbox: port('LOCAL_INBOX_PORT', 8025),
  api: port('LOCAL_API_PORT', 4000),
  web: port('LOCAL_WEB_PORT', 5173),
};
const children: ChildProcess[] = [];
let stopping = false;

const node = (args: string[], cwd: string, env: NodeJS.ProcessEnv) => {
  const child = spawn(process.execPath, args, { cwd, env, stdio: 'inherit' });
  children.push(child);
  return child;
};
const finished = (c: ChildProcess) =>
  new Promise<void>((ok, bad) =>
    c.on('exit', (code) => (code ? bad(new Error('A setup step failed')) : ok())),
  );

async function main() {
  ensureEnvFile();
  const dbPath = `${root}backend/.data/mongo`;
  if (!has('--temporary')) mkdirSync(dbPath, { recursive: true });
  console.log('Starting the database. The first run downloads MongoDB, which can take a few minutes.');
  const mongo = await MongoMemoryReplSet.create({
    replSet: { name: 'rs0', count: 1, storageEngine: 'wiredTiger' },
    instanceOpts: [{ port: ports.mongo, ...(has('--temporary') ? {} : { dbPath }) }],
  });
  const stopMail = await startDevMail(ports.smtp, ports.inbox);
  const stop = async (code = 0) => {
    if (stopping) return;
    stopping = true;
    children.forEach((c) => c.kill('SIGTERM'));
    stopMail();
    await mongo.stop({ doCleanup: has('--temporary') });
    process.exit(code);
  };
  process.on('SIGINT', () => void stop());
  process.on('SIGTERM', () => void stop());

  const env = {
    ...process.env,
    MONGODB_URI: `mongodb://127.0.0.1:${ports.mongo}/ahvanam?replicaSet=rs0`,
    PORT: String(ports.api),
    APP_ORIGIN: `http://localhost:${ports.web}`,
    BREVO_API_URL: `http://127.0.0.1:${ports.inbox}/v3/smtp/email`,
    BREVO_API_KEY: 'local-dev',
    BREVO_SENDER_EMAIL: 'no-reply@demo.test',
    BREVO_SENDER_NAME: 'Ahvanam',
    LOG_LEVEL: process.env.LOG_LEVEL ?? 'warn',
    VITE_DEV_API: `http://localhost:${ports.api}`,
  };
  const tsx = ['--import', 'tsx', '--env-file=.env'];
  const vite = [`${root}node_modules/vite/bin/vite.js`];
  // The tests use the real production build, in its own folder, so they can run beside a normal local copy.
  const out = ['--outDir', 'dist-e2e'];
  await Promise.all([
    has('--empty') || finished(node([...tsx, 'scripts/seed-demo.ts', '--history'], `${root}backend`, env)),
    has('--temporary') &&
      finished(node([...vite, 'build', ...out, '--logLevel', 'warn'], `${root}frontend`, env)),
  ]);
  // tsx watches only the files the server imports, so saving the database never restarts it.
  const server = has('--temporary')
    ? [...tsx]
    : [`${root}node_modules/tsx/dist/cli.mjs`, 'watch', '--clear-screen=false', '--env-file=.env'];
  node([...server, 'src/server.ts'], `${root}backend`, env);
  const at = ['--port', String(ports.web), '--strictPort'];
  node([...vite, ...(has('--temporary') ? ['preview', ...out] : []), ...at], `${root}frontend`, env);
  for (const c of children)
    c.on(
      'exit',
      (code) =>
        void (
          code &&
          !stopping &&
          (console.error('A part of the app stopped, so everything is stopping.'), stop(1))
        ),
    );
  console.log(
    `\n  Restaurant app   http://localhost:${ports.web}\n  Local inbox      http://localhost:${ports.inbox}   (sign-in codes arrive here)\n  Stop with Ctrl+C\n`,
  );
}
main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  children.forEach((c) => c.kill());
  process.exit(1);
});
