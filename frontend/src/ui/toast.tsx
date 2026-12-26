import { CheckCircle, Warning } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';

interface Toast {
  id: number;
  text: string;
  bad?: boolean;
  action?: { label: string; run: () => void };
  /** For a question, which needs time to answer. */
  slow?: boolean;
}
let show: (t: Toast | null) => void = () => {};
let n = 0;
export const toast = (text: string, options: Omit<Toast, 'id' | 'text'> = {}) =>
  show({ id: ++n, text, ...options });

/** A popover, so messages stay above any open dialog. */
export function Toasts() {
  const [t, setT] = useState<Toast | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    show = setT;
    return () => void (show = () => {});
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!t || !el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    el.showPopover();
    const timer = setTimeout(() => setT(null), t.slow ? 20_000 : t.action || t.bad ? 7000 : 3500);
    return () => {
      clearTimeout(timer);
      if (el.matches(':popover-open')) el.hidePopover();
    };
  }, [t]);
  return (
    <div ref={ref} popover="manual" className="toasts toast-host" role="status" aria-live="polite">
      {t && (
        <div key={t.id} className={`toast${t.bad ? ' bad' : ''}`}>
          {t.bad ? (
            <Warning className="i" weight="duotone" />
          ) : (
            <CheckCircle className="i" weight="duotone" />
          )}
          <span>{t.text}</span>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                t.action!.run();
                setT(null);
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
