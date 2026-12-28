import { Compass } from '@phosphor-icons/react';
import { useEffect, useState, type ReactNode } from 'react';
import { createBrowserRouter, useRouteError } from 'react-router';
import type { Permission } from '@ahvanam/shared';
import { Empty } from '../ui/kit';
import { Splash } from './Splash';

/** After an update, a page that was left open asks for files that are gone. Loading it again fixes that. */
const isOldVersion = (e: unknown) =>
  e instanceof Error && /dynamically imported module|importing a module script|preload CSS/i.test(e.message);
function mayReload(): boolean {
  try {
    const last = Number(sessionStorage.getItem('ahv.reloaded'));
    if (Date.now() - last < 60_000) return false; // once, so a real fault never turns into a loop
    sessionStorage.setItem('ahv.reloaded', String(Date.now()));
    return true;
  } catch {
    return false;
  }
}
function Broken() {
  const error = useRouteError();
  const [reloading] = useState(() => isOldVersion(error) && mayReload());
  useEffect(() => {
    if (reloading) location.reload();
    else console.error(error);
  }, [reloading, error]);
  if (reloading) return <Splash />;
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
type Part = Exclude<keyof typeof import('./staff'), 'Allow'>;
const staff = (part: Part) => async () => ({ Component: (await import('./staff'))[part] });
const guarded = (to: Permission, load: () => Promise<() => ReactNode>) => async () => {
  const [Screen, { Allow }] = await Promise.all([load(), import('./staff')]);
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
    lazy: staff('Staff'),
    errorElement: <Broken />,
    children: [
      { path: '/login', lazy: staff('LoginPage') },
      {
        lazy: staff('Shell'),
        errorElement: <Broken />,
        children: [
          {
            path: '/',
            lazy: staff('Floor'),
          },
          {
            path: '/order/:tableId',
            lazy: staff('Order'),
          },
          {
            path: '/takeaway',
            lazy: guarded(
              'takeaway.create',
              async () => (await import('../features/takeaway/TakeawayPage')).TakeawayPage,
            ),
          },
          { path: '/account', lazy: staff('AccountPage') },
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
          { path: '*', lazy: staff('NotFound'), handle: 'unknown' },
        ],
      },
    ],
  },
]);
