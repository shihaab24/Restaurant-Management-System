import { api } from '@ahvanam/shared';
import { createRoutes } from '../../common/http.js';
import { sessionService } from '../sessions/session.service.js';
import { tableService } from './table.service.js';

const r = createRoutes('/api/v1/outlets/{outletId}/tables');
export const tableRoutes = r.router;
r.outlet('floor.view', { method: 'get', path: '/', summary: 'The live floor', response: api.floor }, (c) =>
  sessionService.floor(c.staff),
);
r.outlet(
  'table.manage',
  {
    method: 'post',
    path: '/',
    summary: 'Add a table',
    body: api.tableInput,
    response: api.table,
    status: 201,
  },
  (c) => tableService.create(c.staff, c.body),
);
r.outlet(
  'table.merge',
  { method: 'post', path: '/merge', summary: 'Merge tables', body: api.mergeTables, response: api.ok },
  async (c) => {
    await sessionService.merge(c.staff, c.body.tableIds);
    return { ok: true as const };
  },
);
r.outlet(
  'table.manage',
  { method: 'patch', path: '/:id', summary: 'Edit a table', body: api.tableInput, response: api.table },
  (c) => tableService.update(c.staff, c.params.id!, c.body),
);
r.outlet(
  'table.manage',
  {
    method: 'post',
    path: '/:id/status',
    summary: 'Put in or out of service, or deactivate',
    body: api.tableStatus,
    response: api.table,
  },
  (c) => tableService.setStatus(c.staff, c.params.id!, c.body.status),
);
r.outlet(
  'table.merge',
  { method: 'post', path: '/:id/ungroup', summary: 'Take a free table out of its group', response: api.ok },
  async (c) => {
    await sessionService.ungroup(c.staff, c.params.id!);
    return { ok: true as const };
  },
);
r.outlet(
  'table.manage',
  { method: 'post', path: '/:id/remove', summary: 'Remove an empty table', response: api.ok },
  (c) => tableService.remove(c.staff, c.params.id!),
);
