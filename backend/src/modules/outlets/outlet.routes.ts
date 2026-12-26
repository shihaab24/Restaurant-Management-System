import { api } from '@ahvanam/shared';
import { createRoutes } from '../../common/http.js';
import { outletService } from './outlet.service.js';

const r = createRoutes('/api/v1/outlets/{outletId}');
export const outletRoutes = r.router;

r.outlet('floor.view', { method: 'get', path: '/', summary: 'Outlet details', response: api.outlet }, (c) =>
  outletService.get(c.staff),
);
r.outlet(
  'outlet.manage',
  {
    method: 'patch',
    path: '/',
    summary: 'Update outlet details',
    body: api.outletDetails,
    response: api.outlet,
  },
  (c) => outletService.updateDetails(c.staff, c.body),
);
r.outlet(
  'outlet.manage',
  {
    method: 'put',
    path: '/branding',
    summary: 'Update logo and cover',
    body: api.branding,
    response: api.outlet,
  },
  (c) => outletService.updateBranding(c.staff, c.body),
);
r.outlet(
  'outlet.manage',
  {
    method: 'put',
    path: '/tax',
    summary: 'Update tax settings',
    body: api.taxSettings,
    response: api.outlet,
  },
  (c) => outletService.updateTax(c.staff, c.body),
);
r.outlet(
  'outlet.manage',
  { method: 'post', path: '/tax/rates', summary: 'Add a GST rate', body: api.taxRate, response: api.outlet },
  (c) => outletService.addRate(c.staff, c.body),
);
r.outlet(
  'outlet.manage',
  {
    method: 'post',
    path: '/tax/rates/remove',
    summary: 'Remove a GST rate that has not started',
    body: api.taxRateRemoval,
    response: api.outlet,
  },
  (c) => outletService.removeRate(c.staff, c.body),
);
