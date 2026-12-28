import { useEffect } from 'react';
import { useBlocker } from 'react-router';
import { Confirm } from './kit';

/** Asks before Back, a link, a refresh or closing the tab throws away what was typed. */
export function LeaveGuard({
  when,
  title = 'Discard your changes?',
  text = 'What you typed here has not been saved.',
  action = 'Discard',
  look = 'danger',
}: {
  when: boolean;
  title?: string;
  text?: string;
  action?: string;
  look?: 'danger' | 'primary';
}) {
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
      title={title}
      action={action}
      look={look}
      onClose={() => blocker.reset()}
      onOk={() => blocker.proceed()}
    >
      <p>{text}</p>
    </Confirm>
  );
}
