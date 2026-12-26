import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { api } from '@ahvanam/shared';
import { call, messageOf, serverNow } from './api';
import { useOutlet } from './auth';
import { toast } from '../ui/toast';

/** Reads something that belongs to the current outlet. The outlet id is always the first part of the cache key. */
export function useOutletQuery<S extends z.ZodType>(
  schema: S,
  name: (string | number | object | null)[],
  path: string,
  options: { enabled?: boolean; keep?: boolean } = {},
) {
  const o = useOutlet();
  return useQuery({
    queryKey: [o.id, ...name],
    queryFn: () => call(schema, `${o.path}${path}`),
    enabled: options.enabled ?? true,
    placeholderData: options.keep ? keepPreviousData : undefined,
  });
}
export const useFloor = () => useOutletQuery(api.floor, ['floor'], '/tables');
export const useMenu = (enabled = true) => useOutletQuery(api.menu, ['menu'], '/menu', { enabled });
export const useOutletDetails = () => useOutletQuery(api.outlet, ['outlet'], '');

/** Runs an action, then refreshes what it touched. Success is shown only after the server says so. */
export function useAction<A, R>(
  run: (a: A) => Promise<R>,
  options: { refresh?: string[]; done?: (r: R, a: A) => void; failed?: (e: unknown, a: A) => boolean } = {},
) {
  const queries = useQueryClient();
  const { id } = useOutlet();
  return useMutation({
    mutationFn: run,
    onSuccess: (r, a) => {
      for (const name of options.refresh ?? []) void queries.invalidateQueries({ queryKey: [id, name] });
      options.done?.(r, a);
    },
    onError: (e, a) => {
      if (!options.failed?.(e, a)) toast(messageOf(e), { bad: true });
    },
  });
}
/** The server's time, updated twice a minute, for "how long" labels. A wrong phone clock changes nothing. */
export function useNow(): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
