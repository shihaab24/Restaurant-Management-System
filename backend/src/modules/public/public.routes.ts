import rateLimit from 'express-rate-limit';
import type { z } from 'zod';
import { FULL, PORTION, api, findPortionGroups } from '@ahvanam/shared';
import { AppError, notFound } from '../../common/errors.js';
import { createRoutes } from '../../common/http.js';
import { onLive } from '../../realtime/bus.js';
import { categories, items } from '../menu/menu.models.js';
import { itemDto } from '../menu/menu.service.js';
import { onOutletChange } from '../outlets/outlet.service.js';
import { socialPages } from '../outlets/outlet.model.js';
import { outlets } from '../outlets/outlet.repository.js';

const r = createRoutes('/api/v1/public/outlets');
export const publicRoutes = r.router;
type PublicMenu = z.input<typeof api.publicMenu>;

/**
 * Many guests ask for the same menu, so one answer is kept for a few seconds. Every change to a menu or an
 * outlet empties this at once. The short time limit is only for a change made by another server.
 */
const KEEP_MS = 10_000;
const kept = new Map<string, { at: number; menu: PublicMenu }>();
let changes = 0;
const forget = () => {
  changes++;
  kept.clear();
};
onLive((e) => {
  if (e.type === 'menu.item.changed') forget();
});
onOutletChange(forget);

/** One dish with portions reads better than the same dish listed again for each portion. */
function joined(all: ReturnType<typeof itemDto>[]) {
  const groups = new Map(findPortionGroups(all).map((g) => [g.main.id, g.portions]));
  const parts = new Set([...groups.values()].flat().map((p) => p.dish.id));
  return all
    .filter((i) => !parts.has(i.id))
    .map((i) => {
      const portions = groups.get(i.id);
      if (!portions) return i;
      return {
        ...i,
        choiceLabel: PORTION,
        pricePaise: null,
        options: [
          { id: i.id, name: FULL, pricePaise: i.pricePaise! },
          ...portions.map((p) => ({ id: p.dish.id, name: p.label, pricePaise: p.dish.pricePaise! })),
        ],
      };
    });
}

export async function readMenu(slug: string): Promise<PublicMenu> {
  const hit = kept.get(slug);
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.menu;
  const before = changes;
  const o = await outlets.bySlug(slug);
  if (!o) throw notFound('That menu');
  const t = { organizationId: o.organizationId, outletId: o._id };
  const [cats, visible] = await Promise.all([
    categories.find(t, {}, { sort: { order: 1, _id: 1 } }),
    items.find(t, { state: 'visible' }, { sort: { displayOrder: 1, _id: 1 } }),
  ]);
  const { logoUrl, coverUrl, logoLink, coverLink } = o.branding;
  const menu: PublicMenu = {
    outlet: {
      name: o.name,
      address: o.address,
      phone: o.phone,
      reviewUrl: o.reviewUrl ?? '',
      ...socialPages(o),
      logoUrl: logoUrl ?? logoLink ?? null,
      coverUrl: coverUrl ?? coverLink ?? null,
    },
    categories: cats
      .filter((x) => visible.some((i) => i.categoryId.equals(x._id)))
      .map((x) => ({ id: String(x._id), name: x.name })),
    items: joined(visible.map(itemDto)).map((i) => ({ ...i, photoUrl: i.imageUrl ?? i.imageLink })),
  };
  // A change that arrived while this was being read may be missing from it, so it is not kept.
  if (before === changes) kept.set(slug, { at: Date.now(), menu });
  return menu;
}

/** Far above what guests on one restaurant network need, and low enough to stop a flood. */
const perVisitor = rateLimit({
  windowMs: 60_000,
  limit: 600,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, _res, next) =>
    next(new AppError(429, 'TOO_MANY_REQUESTS', 'Too many requests. Please wait a minute.')),
});

r.open(
  {
    method: 'get',
    path: '/:slug/menu',
    summary: 'The public menu',
    response: api.publicMenu,
    before: [perVisitor],
  },
  async (c) => {
    const menu = await readMenu(c.params.slug!.toLowerCase());
    // Always checked with the server, so a hidden dish is gone on the next load. An unchanged menu answers 304.
    c.res.set('Cache-Control', 'public, no-cache');
    return menu;
  },
);
