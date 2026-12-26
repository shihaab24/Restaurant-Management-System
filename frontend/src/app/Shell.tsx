import {
  CalendarCheck,
  ChartLineUp,
  ChefHat,
  Compass,
  ForkKnife,
  GearSix,
  Scroll,
  SquaresFour,
  UserCircle,
  UsersThree,
  WifiSlash,
  X,
  type Icon,
} from '@phosphor-icons/react';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useMatches } from 'react-router';
import { formatBusinessDate, type Permission } from '@ahvanam/shared';
import { useAuth, useOutlet } from '../lib/auth';
import { useFloor, useOutletDetails } from '../lib/hooks';
import { LiveProvider, useLive } from '../lib/live';
import { photoUrl } from '../lib/api';
import { Btn, Empty, I, IconBtn, Kolam, Loading } from '../ui/kit';
import { ShellControls } from './Page';
import { Search } from './Search';
import { Splash } from './Splash';

const LINKS: { to: string; label: string; icon: Icon; needs: Permission }[] = [
  { to: '/', label: 'Home', icon: SquaresFour, needs: 'floor.view' },
  { to: '/menu', label: 'Menu', icon: ChefHat, needs: 'menu.manage' },
  { to: '/orders', label: 'Order History', icon: Scroll, needs: 'history.view' },
  { to: '/statistics', label: 'Statistics', icon: ChartLineUp, needs: 'report.view' },
  { to: '/staff', label: 'Staff Management', icon: UsersThree, needs: 'staff.manage' },
  { to: '/day', label: 'Business Day', icon: CalendarCheck, needs: 'day.manage' },
];

export function Shell() {
  const { status, me, outlet, retry, signOut } = useAuth();
  const at = useLocation();
  const unknown = useMatches().at(-1)?.handle === 'unknown';
  if (status === 'loading') return <Splash />;
  if (status === 'offline')
    return (
      <div className="gate-main" style={{ flex: 1 }}>
        <div className="card" role="alert">
          <Empty
            icon={WifiSlash}
            title="No connection"
            action={
              <Btn look="primary" onClick={retry}>
                Try again
              </Btn>
            }
          >
            Ahvanam could not reach the server. It keeps trying by itself. Unsent orders are still saved on
            this device.
          </Empty>
        </div>
      </div>
    );
  // A guest who mistypes the menu link should not land on the staff sign-in page.
  if (status === 'out' && unknown)
    return (
      <main className="gate-main" style={{ flex: 1 }}>
        <title>Page not found · Ahvanam</title>
        <div className="card">
          <Empty
            icon={Compass}
            title="Page not found"
            top
            action={
              <Link className="btn quiet" to="/login">
                Staff sign in
              </Link>
            }
          >
            There is no page at this address. For the menu, scan the code on your table again.
          </Empty>
        </div>
      </main>
    );
  if (status === 'out' || !me)
    return <Navigate to="/login" replace state={{ from: at.pathname + at.search }} />;
  if (!outlet)
    return (
      <div className="gate-main" style={{ flex: 1 }}>
        <div className="card">
          <Empty
            icon={ForkKnife}
            title="No restaurant yet"
            action={<Btn onClick={() => void signOut(false)}>Sign out</Btn>}
          >
            {me.user.email} is not on the staff of any restaurant. Ask an admin to add you.
          </Empty>
        </div>
      </div>
    );
  return (
    <LiveProvider key={outlet.id}>
      <Frame />
    </LiveProvider>
  );
}
function Frame() {
  const { can, organizationName, name } = useOutlet();
  const [nav, setNav] = useState(false);
  const [search, setSearch] = useState(false);
  const at = useLocation();
  const [path, setPath] = useState(at.pathname);
  if (path !== at.pathname) {
    setPath(at.pathname);
    setNav(false);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNav(false);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearch(true);
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  const controls = useMemo(() => ({ openNav: () => setNav(true), openSearch: () => setSearch(true) }), []);
  const links = LINKS.filter((l) => can(l.needs));
  const active = links.findIndex(
    (l) => l.to === at.pathname || (l.to !== '/' && at.pathname.startsWith(l.to)),
  );
  const outlet = useOutletDetails();
  const logo = outlet.data?.branding.logoUrl;
  return (
    <ShellControls value={controls}>
      <a className="skip" href="#view">
        Skip to content
      </a>
      <div className={`scrim${nav ? ' on' : ''}`} onClick={() => setNav(false)} />
      <aside className={`side ready${nav ? ' open' : ''}`}>
        <Kolam />
        <div className="brand">
          <span>{logo ? <img src={photoUrl(logo)} alt="" /> : <I of={ForkKnife} />}</span>
          <div>
            <b>{name}</b>
            <small>{organizationName}</small>
          </div>
          <IconBtn icon={X} label="Close navigation" onClick={() => setNav(false)} />
        </div>
        <nav aria-label="Main">
          <i
            className="glide"
            style={{
              transform: `translateY(calc(${Math.max(active, 0)} * (100% + 6px)))`,
              opacity: active < 0 ? 0 : 1,
            }}
          />
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === '/'}>
              <I of={l.icon} />
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="side-foot">
          <Service />
          {can('outlet.manage') ? (
            <NavLink to="/settings">
              <I of={GearSix} />
              Settings
            </NavLink>
          ) : (
            <NavLink to="/account">
              <I of={UserCircle} />
              Account
            </NavLink>
          )}
        </div>
      </aside>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <Offline />
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </div>
      {search && <Search onClose={() => setSearch(false)} />}
    </ShellControls>
  );
}

function Offline() {
  const live = useLive();
  const [late, setLate] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLate(live !== 'live'), live === 'live' ? 0 : 3000);
    return () => clearTimeout(t);
  }, [live]);
  if (!late || live === 'live') return null;
  return (
    <div className="banner" role="status">
      <I of={WifiSlash} />
      Reconnecting. What you see may be out of date, and nothing is sent until the connection returns.
    </div>
  );
}

/** The service card from the design, showing the business day and how full the floor is. */
function Service() {
  const { can } = useOutlet();
  const live = useLive();
  const { data } = useFloor();
  const day = data?.day.current;
  const usable = data?.tables.filter((t) => t.state === 'available' || t.state === 'occupied') ?? [];
  const seated = usable.filter((t) => t.state === 'occupied').length;
  const body = (
    <>
      <span className="row between">
        <b>{!data ? 'Checking the day' : day ? 'Day is open' : 'Day is closed'}</b>
        <span className={`live${live === 'live' ? '' : ' off'}`}>
          <i />
          {live === 'live' ? 'Live' : live === 'offline' ? 'Offline' : 'Connecting'}
        </span>
      </span>
      <small>
        {day
          ? formatBusinessDate(day.date, { weekday: 'long', day: 'numeric', month: 'short' })
          : data
            ? 'Orders start once it is opened'
            : ' '}
      </small>
      <span className="meter">
        <i style={{ transform: `scaleX(${usable.length ? seated / usable.length : 0})` }} />
      </span>
      <small>
        {seated} of {usable.length} tables seated
      </small>
    </>
  );
  return can('day.manage') ? (
    <Link
      className="service"
      style={{ height: 'auto', display: 'grid', alignItems: 'stretch', fontWeight: 400, padding: 14 }}
      to="/day"
    >
      {body}
    </Link>
  ) : (
    <div className="service">{body}</div>
  );
}
