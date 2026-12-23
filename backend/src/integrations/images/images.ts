import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import ImageKit, { toFile } from '@imagekit/nodejs';
import sharp, { type OutputInfo } from 'sharp';
import { env, isPlaceholder } from '../../config/env.js';
import { AppError } from '../../common/errors.js';
import { logger } from '../../common/logger.js';
import { fetchImage } from './fetch-image.js';

export const MEDIA_PATH = '/api/v1/media';
export const mediaFolder = (): string => resolve(process.env.MEDIA_DIR ?? '.data/media');
/** ImageKit when it has real keys. Otherwise files go on this computer, which env.ts allows only in development. */
export const usesDisk = (): boolean => isPlaceholder(env().IMAGEKIT_PRIVATE_KEY);

async function store(name: string, data: Buffer): Promise<string> {
  const e = env();
  if (usesDisk()) {
    await mkdir(mediaFolder(), { recursive: true });
    await writeFile(join(mediaFolder(), name), data);
    return `${MEDIA_PATH}/${name}`;
  }
  try {
    const client = new ImageKit({ privateKey: e.IMAGEKIT_PRIVATE_KEY });
    const r = await client.files.upload({
      file: await toFile(data, name, { type: 'image/webp' }),
      fileName: name,
      folder: e.IMAGEKIT_FOLDER,
      useUniqueFileName: false,
    });
    if (!r.url) throw new Error('ImageKit returned no address');
    return r.url;
  } catch (err) {
    logger.error({ err }, 'ImageKit upload failed');
    throw new AppError(502, 'IMAGE_STORE_FAILED', 'The photo service did not respond. Please try again.');
  }
}

/** Uploads and links go through the same checks (§7). Re-encoding drops all metadata. */
export async function saveImage(input: Buffer): Promise<{ url: string; width: number; height: number }> {
  const notImage = () => new AppError(400, 'NOT_AN_IMAGE', 'Use a JPEG, PNG or WebP photo');
  let out: { data: Buffer; info: OutputInfo };
  try {
    const image = sharp(input, { limitInputPixels: 50_000_000, failOn: 'error' });
    const { format } = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(format ?? '')) throw notImage();
    out = await image
      .rotate()
      .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw notImage();
  }
  return {
    url: await store(`${randomUUID()}.webp`, out.data),
    width: out.info.width,
    height: out.info.height,
  };
}
export const importImage = async (url: string) => saveImage(await fetchImage(url));

/** Menus may only point at photos that came through saveImage. */
export function assertStoredImage(url: string | null): void {
  if (url === null || /^\/api\/v1\/media\/[\w-]+\.webp$/.test(url)) return;
  const base = env().IMAGEKIT_URL_ENDPOINT.replace(/\/$/, '');
  if (base && url.startsWith(`${base}/`)) return;
  throw new AppError(400, 'BAD_IMAGE', 'Upload the photo, or import it from a link, first');
}
