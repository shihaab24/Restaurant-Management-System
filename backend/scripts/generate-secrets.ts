import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = (name: string) => fileURLToPath(new URL(`../${name}`, import.meta.url));

/** Creates backend/.env and fills in any secret still set to a placeholder. Never prints or replaces a real one. */
export function ensureEnvFile(): string[] {
  let text = readFileSync(existsSync(file('.env')) ? file('.env') : file('.env.example'), 'utf8');
  const made: string[] = [];
  for (const name of ['JWT_SECRET', 'OTP_HMAC_SECRET'])
    text = text.replace(new RegExp(`^${name}=(replace-me)?$`, 'm'), () => {
      made.push(name);
      return `${name}=${randomBytes(32).toString('base64url')}`;
    });
  writeFileSync(file('.env'), text, { mode: 0o600 });
  return made;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const made = ensureEnvFile();
  console.log(
    made.length
      ? `backend/.env is ready. Generated: ${made.join(', ')}`
      : 'backend/.env already has its secrets. Nothing changed.',
  );
}
