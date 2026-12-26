import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, type Me, type OutletAccess, type Permission } from '@ahvanam/shared';
import { ApiError, call, isOffline, onNotAllowed, onSessionEnd, refresh, setToken } from './api';
import { load, save } from './storage';

type Status = 'loading' | 'offline' | 'out' | 'in';
interface Auth {
  status: Status;
  me: Me | null;
  outlet: OutletAccess | null;
  /** Set when a session ended without the person asking for it. */
  ended: boolean;
  retry: () => void;
  signedIn: (t: { accessToken: string; expiresInSeconds: number }) => Promise<void>;
  signOut: (everywhere: boolean) => Promise<void>;
  chooseOutlet: (id: string) => void;
  reload: () => Promise<void>;
}
const Context = createContext<Auth | null>(null);
/** Tells the other open tabs when someone signs in or out here. */
const tabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('ahv.auth') : null;
export function useAuth(): Auth {
  const c = use(Context);
  if (!c) throw new Error('useAuth needs AuthProvider');
  return c;
}
/** The outlet being worked on, and what this person may do there. The server checks every action again. */
export function useOutlet() {
  const { outlet, me } = useAuth();
  if (!outlet || !me) throw new Error('No outlet');
  return {
    ...outlet,
    me: me.user,
    path: `/outlets/${outlet.id}`,
    can: (p: Permission) => outlet.permissions.includes(p),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queries = useQueryClient();
  const [status, setStatus] = useState<Status>('loading');
  const [me, setMe] = useState<Me | null>(null);
  const [ended, setEnded] = useState(false);
  const [outletId, setOutletId] = useState(() => load<string>('outlet'));

  const forget = useCallback(
    (unexpected: boolean) => {
      setToken(null);
      setMe(null);
      setEnded(unexpected);
      setStatus('out');
      queries.clear();
    },
    [queries],
  );
  const reload = useCallback(async () => {
    const next = await call(api.me, '/auth/me');
    // The outlet that is open is remembered from the first visit, so renaming one never opens another.
    const saved = load<string>('outlet');
    const [first] = next.outlets;
    if (first && !next.outlets.some((o) => o.id === saved)) {
      save('outlet', first.id);
      setOutletId(first.id);
    }
    setMe(next);
    setStatus('in');
  }, []);
  const start = useCallback(async () => {
    try {
      await refresh();
      await reload();
    } catch (e) {
      if (isOffline(e) || (e instanceof ApiError && e.status >= 500)) setStatus('offline');
      else forget(false);
    }
  }, [reload, forget]);

  useEffect(() => {
    onSessionEnd(() => forget(true));
    let asked = 0;
    onNotAllowed(() => {
      if (Date.now() - asked < 5000) return;
      asked = Date.now();
      void reload().catch(() => {});
    });
    const heard = (e: MessageEvent) => (e.data === 'out' ? forget(false) : void start());
    tabs?.addEventListener('message', heard);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the first sign-in check happens once, on load
    void start();
    return () => tabs?.removeEventListener('message', heard);
  }, [start, forget, reload]);

  // The first page keeps trying by itself until the internet is back.
  useEffect(() => {
    if (status !== 'offline') return;
    const again = () => void start();
    const timer = setInterval(again, 5000);
    window.addEventListener('online', again);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', again);
    };
  }, [status, start]);

  const value = useMemo<Auth>(
    () => ({
      status,
      me,
      ended,
      outlet: me?.outlets.find((o) => o.id === outletId) ?? me?.outlets[0] ?? null,
      retry: () => {
        setStatus('loading');
        void start();
      },
      signedIn: async (t) => {
        setToken(t);
        setEnded(false);
        await reload();
        tabs?.postMessage('in');
      },
      signOut: async (everywhere) => {
        await call(api.ok, everywhere ? '/auth/logout-all' : '/auth/logout', { method: 'POST' });
        forget(false);
        tabs?.postMessage('out');
      },
      chooseOutlet: (id) => {
        save('outlet', id);
        setOutletId(id);
      },
      reload,
    }),
    [status, me, ended, outletId, start, reload, forget],
  );
  return <Context value={value}>{children}</Context>;
}
