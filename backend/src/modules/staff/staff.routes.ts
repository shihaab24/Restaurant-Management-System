import { api } from '@ahvanam/shared';
import { createRoutes } from '../../common/http.js';
import { staffService } from './staff.service.js';

const r = createRoutes('/api/v1/outlets/{outletId}/staff');
export const staffRoutes = r.router;
const P = 'staff.manage';

r.outlet(P, { method: 'get', path: '/', summary: 'List staff', response: api.staffList }, (c) =>
  staffService.list(c.staff),
);
r.outlet(
  P,
  {
    method: 'post',
    path: '/',
    summary: 'Invite someone',
    body: api.inviteStaff,
    response: api.staffMember,
    status: 201,
  },
  (c) => staffService.invite(c.staff, c.body),
);
r.outlet(
  P,
  {
    method: 'patch',
    path: '/:id',
    summary: 'Change name, role or outlets',
    body: api.updateStaff,
    response: api.staffMember,
  },
  (c) => staffService.update(c.staff, c.params.id!, c.body),
);
r.outlet(
  P,
  { method: 'post', path: '/:id/deactivate', summary: 'Turn off access', response: api.staffMember },
  (c) => staffService.setActive(c.staff, c.params.id!, false),
);
r.outlet(
  P,
  { method: 'post', path: '/:id/restore', summary: 'Restore access', response: api.staffMember },
  (c) => staffService.setActive(c.staff, c.params.id!, true),
);
r.outlet(
  P,
  { method: 'post', path: '/:id/resend-invite', summary: 'Send the invite again', response: api.staffMember },
  (c) => staffService.resendInvite(c.staff, c.params.id!),
);
r.outlet(
  P,
  { method: 'post', path: '/:id/sign-out', summary: 'Sign out all their devices', response: api.ok },
  (c) => staffService.signOut(c.staff, c.params.id!),
);
