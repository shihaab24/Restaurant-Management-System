import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { io } from 'socket.io-client';
import type { EventType, LiveEvent } from '@ahvanam/shared';
import { API_BASE, freshToken } from './api';
import { useAuth, useOutlet } from './auth';

type Status = 'connecting' | 'live' | 'offline';
const Context = createContext<Status>('connecting');
export const useLive = () => use(Context);

/** What each saved change may have altered. Screens fetch it again, so they never trust the message itself. */
const AFFECTS: Record<EventType, string[]> = {
  'day.outlet.opened': ['floor', 'days', 'takeaway'],
  'day.outlet.closed': ['floor', 'days', 'report', 'takeaway'],
  'table.session.updated': ['floor', 'session', 'preview'],
  'order.ticket.submitted': ['floor', 'session', 'preview'],
  'order.item.cancelled': ['floor', 'session', 'preview'],
  'billing.bill.issued': ['floor', 'session', 'bills', 'bill', 'report'],
  'billing.bill.voided': ['floor', 'session', 'bills', 'bill', 'report'],
  'menu.item.changed': ['menu'],
};

export function LiveProvider({ children }: { children: ReactNode }) {
  const { id } = useOutlet();
  const { reload } = useAuth();
  const queries = useQueryClient();
  const [status, setStatus] = useState<Status>('connecting');
  useEffect(() => {
    const socket = io(API_BASE || window.location.origin, {
      path: '/api/v1/live',
      transports: ['websocket'],
      auth: (cb) =>
        void freshToken().then(
          (token) => cb({ token }),
          () => cb({}),
        ),
      reconnectionDelayMax: 5000,
    });
    const seen = new Map<string, number>();
    const everything = () => queries.invalidateQueries({ queryKey: [id] });
    let first = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    /** Finds out whether this person still has access, and with which role. */
    const check = () => void reload().catch(() => {});
    socket.on('connect', () => {
      setStatus('live');
      if (!first) void everything(); // anything could have happened while disconnected
      first = false;
    });
    socket.on('disconnect', (reason) => {
      setStatus('offline');
      // The server hung up on purpose. Asking for a token again shows whether access has ended.
      if (reason !== 'io server disconnect') return;
      check();
      retry = setTimeout(() => socket.connect(), 1000);
    });
    socket.on('connect_error', () => {
      setStatus('offline');
      if (socket.active) return; // only the network failed, and it tries again by itself
      check();
      retry = setTimeout(() => socket.connect(), 5000);
    });
    socket.on('live', (e: LiveEvent) => {
      if (e.outletId !== id) return;
      const key = `${e.type}:${e.entityId}`;
      if (e.version && e.version < (seen.get(key) ?? 0)) return;
      seen.set(key, e.version);
      for (const name of AFFECTS[e.type]) void queries.invalidateQueries({ queryKey: [id, name] });
    });
    // An open connection takes most of a minute to notice lost Wi-Fi. The device knows at once.
    const lost = () => socket.disconnect();
    const back = () => socket.connect();
    window.addEventListener('offline', lost);
    window.addEventListener('online', back);
    return () => {
      window.removeEventListener('offline', lost);
      window.removeEventListener('online', back);
      clearTimeout(retry);
      socket.disconnect();
    };
  }, [id, queries, reload]);
  return <Context value={status}>{children}</Context>;
}
