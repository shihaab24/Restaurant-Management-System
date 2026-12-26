import { api } from '@ahvanam/shared';
import { createRoutes } from '../../common/http.js';
import { dayService } from './day.service.js';

const r = createRoutes('/api/v1/outlets/{outletId}/days');
export const dayRoutes = r.router;
r.outlet(
  'day.manage',
  { method: 'get', path: '/', summary: 'Business days', query: api.dayQuery, response: api.dayList },
  (c) => dayService.list(c.staff, c.query.before),
);
r.outlet(
  'floor.view',
  { method: 'get', path: '/current', summary: 'Is the day open?', response: api.dayState },
  (c) => dayService.state(c.staff),
);
r.outlet(
  'day.manage',
  { method: 'post', path: '/open', summary: 'Open the day', response: api.dayAction },
  (c) => dayService.open(c.staff),
);
r.outlet(
  'day.manage',
  { method: 'post', path: '/:id/close', summary: 'Close the day', response: api.dayAction },
  (c) => dayService.close(c.staff, c.params.id!),
);
r.outlet(
  'day.reopen',
  {
    method: 'post',
    path: '/:id/reopen',
    summary: 'Reopen a closed day',
    body: api.withReason,
    response: api.dayAction,
  },
  (c) => dayService.reopen(c.staff, c.params.id!, c.body.reason),
);
