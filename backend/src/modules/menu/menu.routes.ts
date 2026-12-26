import multer from 'multer';
import { api, can } from '@ahvanam/shared';
import { AppError, forbidden, rule } from '../../common/errors.js';
import { createRoutes } from '../../common/http.js';
import { MAX_IMAGE_BYTES, saveImage } from '../../integrations/images/images.js';
import { requireOutletAccess, requireUser } from '../auth/auth.guard.js';
import { importMenu } from './menu.import.js';
import { menuService } from './menu.service.js';

const r = createRoutes('/api/v1/outlets/{outletId}/menu');
export const menuRoutes = r.router;
const P = 'menu.manage';
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 0 },
});

r.outlet('floor.view', { method: 'get', path: '/', summary: 'The outlet menu', response: api.menu }, (c) =>
  menuService.get(c.staff),
);
r.outlet(
  P,
  {
    method: 'post',
    path: '/categories',
    summary: 'Add a category',
    body: api.categoryInput,
    response: api.menu,
    status: 201,
  },
  (c) => menuService.saveCategory(c.staff, null, c.body),
);
r.outlet(
  P,
  {
    method: 'put',
    path: '/categories/order',
    summary: 'Reorder categories',
    body: api.categoryOrder,
    response: api.menu,
  },
  (c) => menuService.orderCategories(c.staff, c.body.ids),
);
r.outlet(
  P,
  {
    method: 'patch',
    path: '/categories/:id',
    summary: 'Rename a category',
    body: api.categoryInput,
    response: api.menu,
  },
  (c) => menuService.saveCategory(c.staff, c.params.id!, c.body),
);
r.outlet(
  P,
  { method: 'post', path: '/categories/:id/remove', summary: 'Remove an empty category', response: api.menu },
  (c) => menuService.removeCategory(c.staff, c.params.id!),
);
r.outlet(
  P,
  {
    method: 'post',
    path: '/items',
    summary: 'Add a dish',
    body: api.itemInput,
    response: api.menuItem,
    status: 201,
  },
  (c) => menuService.createItem(c.staff, c.body),
);
r.outlet(
  P,
  { method: 'put', path: '/items/:id', summary: 'Edit a dish', body: api.itemInput, response: api.menuItem },
  (c) => menuService.updateItem(c.staff, c.params.id!, c.body),
);
r.outlet(
  P,
  {
    method: 'post',
    path: '/items/:id/state',
    summary: 'Show, hide or archive a dish',
    body: api.itemState,
    response: api.menuItem,
  },
  (c) => menuService.setState(c.staff, c.params.id!, c.body.state),
);
r.outlet(
  P,
  {
    method: 'post',
    path: '/images',
    summary: 'Upload a photo',
    response: api.image,
    status: 201,
    before: [upload.single('photo')],
  },
  (c) => {
    if (!c.req.file) throw new AppError(400, 'BAD_UPLOAD', 'Choose a photo');
    return saveImage(c.req.file.buffer);
  },
);
r.outlet(
  P,
  {
    method: 'get',
    path: '/portions',
    summary: 'Dishes that look like portions of one dish',
    response: api.portionGroups,
  },
  (c) => menuService.portions(c.staff),
);
r.outlet(
  P,
  {
    method: 'post',
    path: '/portions',
    summary: 'Join portions into one dish',
    body: api.joinPortions,
    response: api.joinResult,
  },
  (c) => menuService.joinPortions(c.staff, c.body.itemIds),
);
r.outlet(
  P,
  {
    method: 'post',
    path: '/import',
    summary: 'Check or load a menu file',
    body: api.importMenu,
    response: api.importResult,
  },
  (c) => importMenu(c.staff, c.body.csv, c.body.dryRun),
);
r.outlet(
  P,
  {
    method: 'post',
    path: '/copy',
    summary: 'Copy a menu from another outlet',
    body: api.copyMenu,
    response: api.copyResult,
  },
  async (c) => {
    const from = await requireOutletAccess(await requireUser(c.req), c.body.fromOutletId);
    if (!can(from.role, P)) throw forbidden();
    if (!from.organizationId.equals(c.staff.organizationId))
      throw rule('OTHER_ORGANIZATION', 'Copy from an outlet of the same business');
    return menuService.copyFrom(c.staff, from);
  },
);
