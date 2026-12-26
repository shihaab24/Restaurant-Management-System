import type { z } from 'zod';
import { api } from '@ahvanam/shared';

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
export const API_BASE = BASE;
/** Photos kept by the local API have a short address. ImageKit photos have a full one. */
export const photoUrl = (url: string) => (url.startsWith('/') ? BASE + url : url);

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}
export const isOffline = (e: unknown) => e instanceof ApiError && e.status === 0;
export const messageOf = (e: unknown) =>
  e instanceof ApiError ? e.message : 'Something went wrong. Please try again.';

/** The access token lives only in memory (§12). The refresh token is a cookie that scripts cannot read. */
let token: { value: string; until: number } | null = null;
let onSignedOut = () => {};
export const onSessionEnd = (f: () => void) => void (onSignedOut = f);
let onRefused = () => {};
/** Runs when the server says a role does not allow something, because the role may just have changed. */
export const onNotAllowed = (f: () => void) => void (onRefused = f);

/** How far this device's clock is from the server's. Small differences are only travel time. */
let clockGap = 0;
export const serverNow = () => Date.now() + clockGap;
function readClock(res: Response) {
  const at = Date.parse(res.headers.get('date') ?? '');
  if (!at) return;
  const gap = at - Date.now();
  clockGap = Math.abs(gap) > 20_000 ? gap : 0;
}
export function setToken(t: { accessToken: string; expiresInSeconds: number } | null) {
  token = t && { value: t.accessToken, until: Date.now() + (t.expiresInSeconds - 30) * 1000 };
}

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH';
  body?: unknown;
  key?: string;
  auth?: boolean;
  /** For work that takes the server longer than usual, such as a large menu file. */
  waitMs?: number;
}
async function send(path: string, o: Options): Promise<Response> {
  const headers: Record<string, string> = {};
  if (o.body !== undefined && !(o.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (o.key) headers['Idempotency-Key'] = o.key;
  if (o.auth !== false && token) headers.Authorization = `Bearer ${token.value}`;
  const wait = o.waitMs ?? (o.body instanceof FormData ? 60_000 : 20_000);
  try {
    const res = await fetch(`${BASE}/api/v1${path}`, {
      method: o.method ?? 'GET',
      headers,
      credentials: 'include',
      body: o.body instanceof FormData ? o.body : o.body === undefined ? undefined : JSON.stringify(o.body),
      signal: AbortSignal.timeout(wait),
    });
    readClock(res);
    return res;
  } catch (e) {
    // The internet can be fine while the server is slow. Saying "no connection" then sends people the wrong way.
    if (e instanceof DOMException && e.name === 'TimeoutError')
      throw new ApiError(0, 'SLOW', 'The server is taking too long to answer. Please try again in a moment.');
    throw new ApiError(0, 'OFFLINE', 'No connection. Check the internet and try again.');
  }
}
async function read<S extends z.ZodType>(res: Response, schema: S): Promise<z.output<S>> {
  const json: unknown = await res.json().catch(() => null);
  if (res.ok) return schema.parse(json);
  const e = api.errorBody.safeParse(json);
  if (!e.success)
    throw new ApiError(
      res.status >= 502 ? 0 : res.status,
      'UNAVAILABLE',
      'The server is not answering. Please try again.',
    );
  throw new ApiError(res.status, e.data.error.code, e.data.error.message, e.data.error.details);
}

let refreshing: Promise<void> | null = null;
/** One refresh at a time, across every open tab, because each refresh token works once. */
export function refresh(): Promise<void> {
  const run = async () =>
    setToken(await read(await send('/auth/refresh', { method: 'POST', auth: false }), api.accessToken));
  refreshing ??= (navigator.locks ? navigator.locks.request('ahv-refresh', run) : run()).finally(
    () => (refreshing = null),
  );
  return refreshing;
}
export async function freshToken(): Promise<string> {
  if (!token || token.until < Date.now()) await refresh();
  return token!.value;
}

export async function call<S extends z.ZodType>(
  schema: S,
  path: string,
  o: Options = {},
): Promise<z.output<S>> {
  if (o.auth === false) return read(await send(path, o), schema);
  try {
    if (!token || token.until < Date.now()) await refresh();
    let res = await send(path, o);
    if (res.status === 401) {
      await refresh();
      res = await send(path, o);
    }
    return await read(res, schema);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      setToken(null);
      onSignedOut();
    }
    if (e instanceof ApiError && e.status === 403) onRefused();
    throw e;
  }
}
export const post = <S extends z.ZodType>(schema: S, path: string, body?: unknown, key?: string) =>
  call(schema, path, { method: 'POST', body, key });
export const newKey = () =>
  globalThis.crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
