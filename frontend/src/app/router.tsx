import { Compass, LockKey } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { Link, Outlet, createBrowserRouter, useRouteError } from 'react-router';
import type { Permission } from '@ahvanam/shared';
import { AccountPage } from '../features/auth/AccountPage';
import { LoginPage } from '../features/auth/LoginPage';
import { FloorPage } from '../features/floor/FloorPage';
import { OrderPage } from '../features/floor/OrderPage';
import { AuthProvider, useOutlet } from '../lib/auth';
import { Empty } from '../ui/kit';
import { Page } from './Page';
import { Shell } from './Shell';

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
const NotFound = () => (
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
function Broken() {
  const error = useRouteError();
  console.error(error);
  return (
    <div className="gate-main" style={{ flex: 1 }}>
      <section className="card">
        <Empty
          icon={Compass}
          title="Something went wrong"
          action={
            <button type="button" className="btn primary" onClick={() => location.reload()}>
              Reload the page
            </button>
          }
        >
          Your saved orders are safe. Reload to carry on.
        </Empty>
      </section>
    </div>
  );
}
const guarded = (to: Permission, load: () => Promise<() => ReactNode>) => async () => {
  const Screen = await load();
  return {
    Component: () => (
      <Allow to={to}>
        <Screen />
      </Allow>
    ),
  };
};

export const router = createBrowserRouter([
  {
    path: '/m/:slug',
    errorElement: <Broken />,
    lazy: async () => ({ Component: (await import('../features/public/PublicMenuPage')).PublicMenuPage }),
  },
  {
    element: (
      <AuthProvider>
        <Outlet />
      </AuthProvider>
    ),
    errorElement: <Broken />,
    children: [
      { path: '/login', element: <LoginPage /> },
      {
        element: <Shell />,
        errorElement: <Broken />,
        children: [
          {
            path: '/',
            element: (
              <Allow to="floor.view">
                <FloorPage />
              </Allow>
            ),
          },
          {
            path: '/order/:tableId',
            element: (
              <Allow to="order.submit">
                <OrderPage />
              </Allow>
            ),
          },
          { path: '/account', element: <AccountPage /> },
          {
            path: '/day',
            lazy: guarded('day.manage', async () => (await import('../features/floor/DayPage')).DayPage),
          },
          {
            path: '/menu',
            lazy: guarded('menu.manage', async () => (await import('../features/menu/MenuPage')).MenuPage),
          },
          {
            path: '/menu/import',
            lazy: guarded(
              'menu.manage',
              async () => (await import('../features/menu/ImportPage')).ImportPage,
            ),
          },
          {
            path: '/orders',
            lazy: guarded(
              'history.view',
              async () => (await import('../features/history/HistoryPage')).HistoryPage,
            ),
          },
          {
            path: '/statistics',
            lazy: guarded(
              'report.view',
              async () => (await import('../features/reports/ReportsPage')).ReportsPage,
            ),
          },
          {
            path: '/staff',
            lazy: guarded(
              'staff.manage',
              async () => (await import('../features/staff/StaffPage')).StaffPage,
            ),
          },
          {
            path: '/settings',
            lazy: guarded(
              'outlet.manage',
              async () => (await import('../features/settings/SettingsPage')).SettingsPage,
            ),
          },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
]);
