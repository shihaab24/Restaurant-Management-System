import { api } from '@ahvanam/shared';
import { createRoutes } from '../../common/http.js';
import { idempotency } from '../../common/idempotency.js';
import { takeawayService } from './takeaway.service.js';

const r = createRoutes('/api/v1/outlets/{outletId}/takeaway');
export const takeawayRoutes = r.router;
r.outlet(
  'takeaway.create',
  {
    method: 'get',
    path: '/',
    summary: 'Whether a takeaway can be billed now',
    response: api.takeawayState,
  },
  (c) => takeawayService.state(c.staff),
);
r.outlet(
  'takeaway.create',
  {
    method: 'post',
    path: '/quote',
    summary: 'The exact bill for a takeaway cart, without saving',
    body: api.takeawayQuoteRequest,
    response: api.takeawayQuote,
  },
  (c) => takeawayService.quote(c.staff, c.body),
);
r.outlet(
  'takeaway.create',
  {
    method: 'post',
    path: '/bills',
    summary: 'Create a takeaway order, its ticket and its bill',
    body: api.takeawayRequest,
    response: api.bill,
    status: 201,
  },
  (c) => takeawayService.create(c.staff, c.body, idempotency(c.req, ['takeaway', c.body])),
);
r.outlet(
  'takeaway.create',
  {
    method: 'get',
    path: '/restart/:id',
    summary: 'The dishes of a voided takeaway, for a new cart',
    response: api.takeawayRestart,
  },
  (c) => takeawayService.restart(c.staff, c.params.id!),
);
