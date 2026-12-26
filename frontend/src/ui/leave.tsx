import { useEffect } from 'react';
import { useBlocker } from 'react-router';
import { Confirm } from './kit';

/** Asks before Back, a link, a refresh or closing the tab throws away what was typed. */
export function LeaveGuard({ when }: { when: boolean }) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => when && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!when) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [when]);
  if (blocker.state !== 'blocked') return null;
  return (
    <Confirm
      title="Discard your changes?"
      action="Discard"
      look="danger"
      onClose={() => blocker.reset()}
      onOk={() => blocker.proceed()}
    >
      <p>What you typed here has not been saved.</p>
    </Confirm>
  );
}
