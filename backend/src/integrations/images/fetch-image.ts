import { lookup } from 'node:dns';
import { request } from 'node:https';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import { AppError } from '../../common/errors.js';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const bad = (message: string) => new AppError(400, 'BAD_IMAGE_URL', message);

/** Only ordinary public internet addresses. Everything else (private, loopback, link-local…) is refused. */
export function isPublicAddress(address: string): boolean {
  try {
    return ipaddr.process(address).range() === 'unicast';
  } catch {
    return false;
  }
}

export interface Hop {
  status: number;
  location?: string;
  body: Buffer;
}
export type Get = (url: URL) => Promise<Hop>;

/** The address is checked at the moment of connecting, so a name cannot change its answer after the check. */
const httpsGet: Get = (url) =>
  new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { accept: 'image/webp,image/png,image/jpeg', 'user-agent': 'image-import/1.0' },
        lookup: (host, options, done) =>
          lookup(host, { ...options, all: true }, (err, found) => {
            if (err) return done(err, '', 4);
            if (found.length === 0 || found.some((a) => !isPublicAddress(a.address)))
              return done(bad('That address is not a public website'), '', 4);
            if (options.all) return (done as unknown as (e: null, a: typeof found) => void)(null, found);
            done(null, found[0]!.address, found[0]!.family);
          }),
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.destroy();
          return resolve({ status, location: res.headers.location, body: Buffer.alloc(0) });
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (c: Buffer) => {
          size += c.length;
          if (size > MAX_IMAGE_BYTES) {
            res.destroy();
            reject(new AppError(413, 'FILE_TOO_LARGE', 'Photos can be up to 5 MB'));
          } else chunks.push(c);
        });
        res.on('end', () => resolve({ status, body: Buffer.concat(chunks) }));
        res.on('error', reject);
      },
    );
    req.on('error', reject);
    req.end();
  });

function check(url: URL) {
  if (url.protocol !== 'https:') throw bad('Use a link that starts with https://');
  if (url.username || url.password || (url.port && url.port !== '443')) throw bad('That link is not allowed');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && !isPublicAddress(host)) throw bad('That address is not a public website');
}

export async function fetchImage(address: string, get: Get = httpsGet): Promise<Buffer> {
  let url = new URL(address);
  for (let hop = 0; hop <= 3; hop++) {
    check(url);
    let r: Hop;
    try {
      r = await get(url);
    } catch (e) {
      throw e instanceof AppError ? e : bad('The photo could not be downloaded from that link');
    }
    if (r.status >= 300 && r.status < 400 && r.location) {
      url = new URL(r.location, url);
      continue;
    }
    if (r.status !== 200) throw bad('The photo could not be downloaded from that link');
    return r.body;
  }
  throw bad('That link redirects too many times');
}
