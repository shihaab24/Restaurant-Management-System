import { z } from 'zod';

const PLACEHOLDER = /^(|replace[-_ ].*|your[-_ ].*|changeme)$/i;
export const isPlaceholder = (v: string | undefined): boolean => PLACEHOLDER.test(v?.trim() ?? '');

const required = (hint: string) =>
  z.string({ error: hint }).refine((v) => !isPlaceholder(v), { message: hint });
const secret = (what: string) =>
  required(`${what}. Run: npm run secrets -w backend`).refine(
    (v) => Buffer.from(v, 'base64url').length >= 32,
    { message: `${what} must be at least 256 random bits. Run: npm run secrets -w backend` },
  );

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
    PORT: z.coerce.number().int().default(4000),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
    MONGODB_URI: required('MONGODB_URI must point to a MongoDB replica set'),
    APP_ORIGIN: required('APP_ORIGIN must be the web address of the frontend').transform((v) =>
      v.split(',').map((o) => o.trim().replace(/\/$/, '')),
    ),
    JWT_ISSUER: z.string().min(1).default('ahvanam-api'),
    JWT_AUDIENCE: z.string().min(1).default('ahvanam-app'),
    JWT_ACTIVE_KID: z
      .string()
      .regex(/^[\w-]{1,32}$/)
      .default('k1'),
    JWT_SECRET: secret('JWT_SECRET is missing'),
    JWT_PREVIOUS_KID: z.string().optional(),
    JWT_PREVIOUS_SECRET: z.string().optional(),
    OTP_HMAC_SECRET: secret('OTP_HMAC_SECRET is missing'),
    BREVO_API_KEY: z.string().default(''),
    BREVO_SENDER_EMAIL: z
      .string({ error: 'BREVO_SENDER_EMAIL must be the verified sender email address' })
      .trim()
      .toLowerCase()
      .max(254)
      .refine((v) => !isPlaceholder(v), {
        message: 'BREVO_SENDER_EMAIL must be the verified sender email address',
      })
      .pipe(z.email('BREVO_SENDER_EMAIL must be a valid email address')),
    BREVO_SENDER_NAME: z.string().trim().min(1).default('Ahvanam'),
    // Optional override used only by local dev/tests to route to the local inbox.
    BREVO_API_URL: z.string().trim().optional(),
    MAIL_ALLOWLIST: z
      .string()
      .default('')
      .transform((v) =>
        v
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      ),
    IMAGEKIT_PRIVATE_KEY: z.string().default(''),
    IMAGEKIT_URL_ENDPOINT: z.string().default(''),
    IMAGEKIT_FOLDER: z.string().default('/ahvanam'),
  })
  .superRefine((v, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (v.JWT_SECRET === v.OTP_HMAC_SECRET)
      fail('OTP_HMAC_SECRET', 'OTP_HMAC_SECRET must be different from JWT_SECRET');
    if (v.NODE_ENV === 'production' || v.NODE_ENV === 'staging') {
      if (isPlaceholder(v.IMAGEKIT_PRIVATE_KEY))
        fail('IMAGEKIT_PRIVATE_KEY', 'IMAGEKIT_PRIVATE_KEY is required outside local development');
      if (isPlaceholder(v.IMAGEKIT_URL_ENDPOINT))
        fail('IMAGEKIT_URL_ENDPOINT', 'IMAGEKIT_URL_ENDPOINT is required outside local development');
      if (isPlaceholder(v.BREVO_API_KEY))
        fail('BREVO_API_KEY', 'BREVO_API_KEY is required outside local development');
      if (v.BREVO_API_URL && !v.BREVO_API_URL.startsWith('https://'))
        fail('BREVO_API_URL', 'BREVO_API_URL must use https outside local development');
      if (v.APP_ORIGIN.some((o) => !o.startsWith('https://')))
        fail('APP_ORIGIN', 'APP_ORIGIN must use https outside local development');
    }
    if (v.NODE_ENV !== 'production' && v.MAIL_ALLOWLIST.length === 0)
      fail(
        'MAIL_ALLOWLIST',
        'MAIL_ALLOWLIST is required outside production, so real people are never emailed',
      );
  });

export type Env = z.output<typeof schema>;

/** Throws one readable message that names every missing or wrong variable. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  const lines = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
  throw new Error(
    `The server cannot start. Fix these settings in backend/.env (see backend/.env.example):\n${lines.join('\n')}`,
  );
}

let cached: Env | undefined;
export const env = (): Env => (cached ??= loadEnv());
export const setEnvForTests = (e: Env): void => void (cached = e);
