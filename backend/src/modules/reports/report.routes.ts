import { api } from '@ahvanam/shared';
import { notFound } from '../../common/errors.js';
import { createRoutes } from '../../common/http.js';
import { oid } from '../../common/db.js';
import { memberships } from '../auth/auth.repository.js';
import { outlets } from '../outlets/outlet.repository.js';
import { outletService } from '../outlets/outlet.service.js';
import { buildReport } from './report.service.js';

const r = createRoutes('/api/v1/outlets/{outletId}/reports');
export const reportRoutes = r.router;
r.outlet(
  'report.view',
  {
    method: 'get',
    path: '/',
    summary: 'Sales figures for one outlet',
    query: api.reportQuery,
    response: api.report,
  },
  async (c) =>
    buildReport(
      { organizationId: c.staff.organizationId, outletId: c.staff.outletId },
      c.query,
      (await outletService.load(c.staff)).timezone,
    ),
);

const o = createRoutes('/api/v1/organizations/{organizationId}/reports');
export const organizationReportRoutes = o.router;
o.user(
  {
    method: 'get',
    path: '/',
    summary: 'Combined sales figures, for the owner',
    query: api.reportQuery,
    response: api.report,
  },
  async (c) => {
    const id = c.params.organizationId!;
    const m = /^[0-9a-f]{24}$/.test(id) ? await memberships.one(oid(id), c.user.actor.id) : null;
    if (m?.role !== 'admin' || m.status !== 'active') throw notFound('That business');
    const [first] = await outlets.inOrganization(m.organizationId);
    return buildReport({ organizationId: m.organizationId }, c.query, first?.timezone ?? 'Asia/Kolkata');
  },
);
