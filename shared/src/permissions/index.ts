/** Constitution §4. The only place where roles are mapped to permissions. */
export const ROLES = ['admin', 'cashier', 'waiter'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'menu.manage',
  'floor.view',
  'order.submit',
  'takeaway.create',
  'table.merge',
  'ticket.print',
  'order.cancel',
  'bill.issue',
  'bill.void',
  'table.release',
  'day.manage',
  'day.reopen',
  'history.view',
  'report.view',
  'report.receive',
  'staff.manage',
  'table.manage',
  'outlet.manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const WAITER: Permission[] = ['floor.view', 'order.submit', 'table.merge', 'ticket.print'];
const CASHIER: Permission[] = [
  'floor.view',
  'order.submit',
  'takeaway.create',
  'table.merge',
  'ticket.print',
  'order.cancel',
  'bill.issue',
  'bill.void',
  'table.release',
  'day.manage',
  'history.view',
  'report.view',
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: PERMISSIONS,
  cashier: CASHIER,
  waiter: WAITER,
};

export const can = (role: Role, permission: Permission): boolean =>
  ROLE_PERMISSIONS[role].includes(permission);
