import { Compass, LockKey } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { Link, Outlet } from 'react-router';
import type { Permission } from '@ahvanam/shared';
import { FloorPage } from '../features/floor/FloorPage';
import { OrderPage } from '../features/floor/OrderPage';
import { AuthProvider, useOutlet } from '../lib/auth';
import { Empty } from '../ui/kit';
import { Page } from './Page';

export { AccountPage } from '../features/auth/AccountPage';
export { LoginPage } from '../features/auth/LoginPage';
export { Shell } from './Shell';

/**
 * Everything staff need all the time, in one file that loads once. Guests who only read the menu never get it.
 * The order page is in here so that it opens at once, also when the signal is weak.
 */
export const Staff = () => (
  <AuthProvider>
    <Outlet />
  </AuthProvider>
);
export function Allow({ to, children }: { to: Permission; children: ReactNode }) {
  const { can, role } = useOutlet();
  if (can(to)) return children;
  return (
    <Page title="No access" sub="This page is for other roles.">
      <section className="card">
        <Empty
          icon={LockKey}
          title="You cannot open this page"
          action={
            <Link className="btn ghost" to="/">
              Go to tables
            </Link>
          }
        >
          Your role here is {role}. Ask an admin if you need more access.
        </Empty>
      </section>
    </Page>
  );
}
export const NotFound = () => (
  <Page title="Page not found">
    <section className="card">
      <Empty
        icon={Compass}
        title="There is no page here"
        action={
          <Link className="btn ghost" to="/">
            Go to tables
          </Link>
        }
      >
        The link may be old or mistyped.
      </Empty>
    </section>
  </Page>
);
export const Floor = () => (
  <Allow to="floor.view">
    <FloorPage />
  </Allow>
);
export const Order = () => (
  <Allow to="order.submit">
    <OrderPage />
  </Allow>
);
