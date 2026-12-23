import { useSyncExternalStore } from 'react';
import { load, save } from './storage';

export type Theme = 'day' | 'evening' | 'auto';
interface Look {
  theme: Theme;
  motion: boolean;
  lang: 'en' | 'te';
}
let look: Look = { theme: 'day', motion: true, lang: 'en', ...load<Partial<Look>>('look') };
const listeners = new Set<() => void>();
const dark = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

export const isEvening = (l: Look) => l.theme === 'evening' || (l.theme === 'auto' && !!dark?.matches);
function apply() {
  document.documentElement.dataset.theme = isEvening(look) ? 'evening' : 'day';
  document.documentElement.dataset.motion = look.motion ? 'on' : 'off';
}
apply();
dark?.addEventListener('change', apply);
export function setLook(change: Partial<Look>) {
  look = { ...look, ...change };
  save('look', look);
  apply();
  listeners.forEach((f) => f());
}
export const useLook = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => look,
  );
