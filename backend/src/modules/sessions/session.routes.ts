import { api } from '@ahvanam/shared';
import { createRoutes } from '../../common/http.js';
import { idempotency } from '../../common/idempotency.js';
import { billService } from '../billing/bill.service.js';
import { sessionService } from './session.service.js';

const r = createRoutes('/api/v1/outlets/{outletId}/sessions');
export const sessionRoutes = r.router;
r.outlet(
  'floor.view',
  { method: 'get', path: '/:id', summary: 'One party and its orders', response: api.session },
  (c) => sessionService.get(c.staff, c.params.id!),
);
r.outlet(
  'order.cancel',
  {
    method: 'post',
    path: '/:id/lines/:lineId/cancel',
    summary: 'Cancel a submitted item',
    body: api.cancelLine,
    response: api.session,
  },
  (c) => sessionService.cancelLine(c.staff, c.params.id!, c.params.lineId!, c.body),
);
r.outlet(
  'table.merge',
  {
    method: 'post',
    path: '/:id/tables/:tableId/unmerge',
    summary: 'Take a table out of the group',
    body: api.expectedVersion,
    response: api.session,
  },
  (c) => sessionService.unmerge(c.staff, c.params.id!, c.params.tableId!, c.body.expectedVersion),
);
r.outlet(
  'table.release',
  {
    method: 'post',
    path: '/:id/release',
    summary: 'Release a table with nothing to bill',
    body: api.expectedVersion,
    response: api.ok,
  },
  (c) => sessionService.release(c.staff, c.params.id!, c.body.expectedVersion),
);
r.outlet(
  'bill.issue',
  { method: 'get', path: '/:id/bill-preview', summary: 'What the bill will say', response: api.billPreview },
  (c) => billService.preview(c.staff, c.params.id!),
);
r.outlet(
  'bill.issue',
  {
    method: 'post',
    path: '/:id/bills',
    summary: 'Generate the bill',
    body: api.expectedVersion,
    response: api.bill,
    status: 201,
  },
  (c) => billService.create(c.staff, c.params.id!, c.body.expectedVersion, idempotency(c.req, [c.params.id])),
);
