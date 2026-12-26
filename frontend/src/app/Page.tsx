import {
  CaretDown,
  GearSix,
  List,
  MagnifyingGlass,
  Moon,
  SignOut,
  Sun,
  UserCircle,
} from '@phosphor-icons/react';
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useAuth, useOutlet } from '../lib/auth';
import { initials } from '../lib/hooks';
import { isEvening, setLook, useLook } from '../lib/look';
import { I, IconBtn } from '../ui/kit';
import { SignOutDialog } from '../features/auth/SignOut';

export const ShellControls = createContext({ openNav: () => {}, openSearch: () => {} });
export const ROLE_NAMES = { admin: 'Administrator', cashier: 'Cashier', waiter: 'Waiter' } as const;

/** The top bar and the content area. Every signed-in screen is one of these. */
export function Page({
  title,
  sub,
  badge,
  actions,
  children,
}: {
  title: string;
  sub?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { openNav, openSearch } = use(ShellControls);
  const { me, chooseOutlet, outlet } = useAuth();
  const look = useLook();
  const evening = isEvening(look);
  useEffect(() => {
    document.title = `${title} · Ahvanam`;
    window.scrollTo(0, 0);
  }, [title]);
  return (
    <div className="main">
      <header className="bar">
        <div className="bar-l">
          <IconBtn icon={List} label="Open navigation" className="burger" onClick={openNav} />
          <div className="ttl">
            <div className="row">
              <h1>{title}</h1>
              {badge}
            </div>
            {sub && <p>{sub}</p>}
          </div>
        </div>
        <div className="bar-r">
          {actions}
          {me && me.outlets.length > 1 && (
            <select aria-label="Outlet" value={outlet?.id} onChange={(e) => chooseOutlet(e.target.value)}>
              {me.outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          )}
          <IconBtn icon={MagnifyingGlass} label="Search" data-hide="phone" onClick={openSearch} />
          <IconBtn
            icon={evening ? Sun : Moon}
            label={`Switch to ${evening ? 'day' : 'evening'} theme`}
            data-hide="phone"
            onClick={() => setLook({ theme: evening ? 'day' : 'evening' })}
          />
          <Profile />
        </div>
      </header>
      <main id="view" className="enter" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}

function Profile() {
  const { me, role, can } = useOutlet();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', away);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', away);
    };
  }, [open]);
  return (
    <div className="pop-w me" ref={ref}>
      <button type="button" className="profile" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="avatar me-a" style={{ display: 'grid' }} aria-hidden>
          {initials(me.name)}
        </span>
        <span aria-hidden>
          <b>{me.name}</b> <small>{ROLE_NAMES[role]}</small>
        </span>
        {/* Kept apart, because the name itself is hidden on small screens. */}
        <span className="sr">{me.name}, account menu</span>
        <CaretDown className="i" />
      </button>
      {open && (
        <div className="pop menu" onClick={() => setOpen(false)}>
          <div className="who">
            <small className="muted">Signed in as</small>
            <b>{me.email}</b>
          </div>
          <Link to="/account">
            <I of={UserCircle} />
            Account
          </Link>
          {can('outlet.manage') && (
            <Link to="/settings">
              <I of={GearSix} />
              Settings
            </Link>
          )}
          <button type="button" onClick={() => setLeaving(true)}>
            <I of={SignOut} />
            Sign out
          </button>
        </div>
      )}
      {leaving && <SignOutDialog onClose={() => setLeaving(false)} />}
    </div>
  );
}
