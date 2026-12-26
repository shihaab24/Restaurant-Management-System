import { api } from '@ahvanam/shared';
import { createRoutes } from '../../common/http.js';
import { billService } from './bill.service.js';

const r = createRoutes('/api/v1/outlets/{outletId}/bills');
export const billRoutes = r.router;
r.outlet(
  'history.view',
  { method: 'get', path: '/', summary: 'Search bills', query: api.billQuery, response: api.billList },
  (c) => billService.list(c.staff, c.query),
);
r.outlet('history.view', { method: 'get', path: '/:id', summary: 'One bill', response: api.bill }, (c) =>
  billService.get(c.staff, c.params.id!),
);
r.outlet(
  'bill.issue',
  { method: 'post', path: '/:id/print', summary: 'Record a print', response: api.printResult },
  (c) => billService.print(c.staff, c.params.id!),
);
r.outlet(
  'bill.issue',
  { method: 'post', path: '/:id/print/failed', summary: 'Take back a print', response: api.printResult },
  (c) => billService.printFailed(c.staff, c.params.id!),
);
r.outlet(
  'bill.void',
  {
    method: 'post',
    path: '/:id/void',
    summary: 'Void, reopen or correct',
    body: api.voidBill,
    response: api.voidResult,
  },
  (c) => billService.void(c.staff, c.params.id!, c.body),
);
