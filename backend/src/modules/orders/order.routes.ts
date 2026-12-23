import { api } from '@ahvanam/shared';
import { createRoutes } from '../../common/http.js';
import { idempotency } from '../../common/idempotency.js';
import { orderService } from './order.service.js';

const r = createRoutes('/api/v1/outlets/{outletId}/tables/{tableId}/tickets');
export const orderRoutes = r.router;
r.outlet(
  'order.submit',
  {
    method: 'post',
    path: '/',
    summary: 'Submit an order ticket',
    body: api.submitTicket,
    response: api.ticketResult,
    status: 201,
  },
  (c) =>
    orderService.submit(c.staff, c.params.tableId!, c.body, idempotency(c.req, [c.params.tableId, c.body])),
);
