import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

let busy = false;
/** Prints one piece of content through the browser's own print window (§10). */
export function print(content: ReactNode): void {
  const el = document.getElementById('print-root');
  if (!el || busy) return;
  busy = true;
  const root = createRoot(el);
  flushSync(() => root.render(content));
  const finish = () => {
    window.print();
    root.unmount();
    busy = false;
  };
  // Pictures need to be ready, or the paper has gaps.
  void Promise.allSettled([...el.querySelectorAll('img')].map((i) => i.decode())).then(finish);
}
