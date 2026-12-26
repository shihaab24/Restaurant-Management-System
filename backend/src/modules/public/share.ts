import { AppError } from '../../common/errors.js';
import { logger } from '../../common/logger.js';
import { readMenu } from './public.routes.js';

const SAFE: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const safe = (s: string) => s.replace(/[&<>"']/g, (c) => SAFE[c]!);

/**
 * WhatsApp, Google and others read only the page itself, not what the app draws later. So the page of a menu
 * carries the restaurant's own name, address and picture. An address without a menu stays as it was.
 */
export async function menuPage(html: string, slug: string, origin: string): Promise<string> {
  const found = await readMenu(slug).catch((e: unknown) => {
    // The page itself must open even when the menu cannot be read. The app then says what is wrong.
    if (!(e instanceof AppError)) logger.warn({ err: e }, 'The share text of a menu could not be read');
    return null;
  });
  if (!found) return html;
  const { name, address, coverUrl, logoUrl } = found.outlet;
  const title = `${name} · Menu`;
  const about = [`See the full menu of ${name} with prices`, address].filter(Boolean).join('. ');
  const picture = coverUrl ?? logoUrl;
  const tags = [
    ['name', 'description', about],
    ['property', 'og:type', 'website'],
    ['property', 'og:title', title],
    ['property', 'og:description', about],
    ['property', 'og:url', `${origin}/m/${slug}`],
    ...(picture ? [['property', 'og:image', new URL(picture, origin).href]] : []),
    ['name', 'twitter:card', picture ? 'summary_large_image' : 'summary'],
  ].map(([kind, key, value]) => `<meta ${kind}="${key}" content="${safe(value!)}" />`);
  // Functions, because a "$" in a name means something in a plain replacement text.
  return html
    .replace(/<title>.*?<\/title>/s, () => `<title>${safe(title)}</title>`)
    .replace(/\s*<meta name="description"[^>]*>/, '')
    .replace('</head>', () => `  ${tags.join('\n    ')}\n  </head>`);
}
