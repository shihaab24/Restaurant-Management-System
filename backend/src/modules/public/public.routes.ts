import { api } from '@ahvanam/shared';
import { notFound } from '../../common/errors.js';
import { createRoutes } from '../../common/http.js';
import { categories, items } from '../menu/menu.models.js';
import { itemDto } from '../menu/menu.service.js';
import { outlets } from '../outlets/outlet.repository.js';

const r = createRoutes('/api/v1/public/outlets');
export const publicRoutes = r.router;

r.open(
  { method: 'get', path: '/:slug/menu', summary: 'The public menu', response: api.publicMenu },
  async (c) => {
    const o = await outlets.bySlug(c.params.slug!.toLowerCase());
    if (!o) throw notFound('That menu');
    const t = { organizationId: o.organizationId, outletId: o._id };
    const [cats, visible] = await Promise.all([
      categories.find(t, {}, { sort: { order: 1, _id: 1 } }),
      items.find(t, { state: 'visible' }, { sort: { displayOrder: 1, _id: 1 } }),
    ]);
    // Always checked with the server, so a hidden dish is gone on the next load. An unchanged menu answers 304.
    c.res.set('Cache-Control', 'public, no-cache');
    return {
      outlet: { name: o.name, address: o.address, phone: o.phone, ...o.branding },
      categories: cats
        .filter((x) => visible.some((i) => i.categoryId.equals(x._id)))
        .map((x) => ({ id: String(x._id), name: x.name })),
      items: visible.map(itemDto),
    };
  },
);
