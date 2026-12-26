import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { toast } from './toast';

let shown: Root | null = null;
const clear = () => {
  shown?.unmount();
  shown = null;
};
interface Options {
  /** The browser says the print window has closed. It never says whether paper came out. */
  after?: () => void;
  /** Nothing could be printed at all. */
  failed?: () => void;
}
/**
 * Prints one piece of content through the browser's own print window (§10).
 * Phones answer at once and read the page later, so the content stays until the next touch after printing.
 */
export function print(content: ReactNode, { after, failed }: Options = {}): void {
  const el = document.getElementById('print-root');
  if (!el) return;
  clear();
  const root = (shown = createRoot(el));
  flushSync(() => root.render(content));
  const run = () => {
    if (shown !== root) return;
    let started = false;
    const begin = () => (started = true);
    const end = () => {
      after?.();
      window.addEventListener('pointerdown', () => shown === root && clear(), { once: true });
    };
    window.addEventListener('beforeprint', begin, { once: true });
    window.addEventListener('afterprint', end, { once: true });
    try {
      window.print();
    } catch {
      // Handled below: no print window means that printing never began.
    }
    // A browser that can print says so before its window opens. One inside another app often does nothing.
    setTimeout(() => {
      if (started) return;
      window.removeEventListener('beforeprint', begin);
      window.removeEventListener('afterprint', end);
      if (shown === root) clear();
      toast('This browser cannot print. Open this page in Chrome or Safari to print.', { bad: true });
      failed?.();
    }, 1500);
  };
  // Pictures need to be ready, or the paper has gaps.
  void Promise.allSettled([...el.querySelectorAll('img')].map((i) => i.decode())).then(run);
}
