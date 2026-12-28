import { ArrowCounterClockwise, LockKey, SunHorizon } from '@phosphor-icons/react';
import { useState } from 'react';
import type { z } from 'zod';
import { api, formatBusinessDate, formatTime, type Day } from '@ahvanam/shared';
import { ApiError, post } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { useAction, useFloor } from '../../lib/hooks';
import { Btn, Confirm } from '../../ui/kit';
import { toast } from '../../ui/toast';

type State = z.output<typeof api.dayState>;
const NAMES = { open: 'Open today', close: 'Close the day', reopen: 'Reopen the day' };
const shortDate = (d: string) => formatBusinessDate(d, { day: 'numeric', month: 'short' });

/** "next" is for a forgotten day: it closes that day and opens today in one go. */
export function DayButton({ what: asked, day }: { what: 'open' | 'close' | 'reopen' | 'next'; day: State }) {
  const next = asked === 'next';
  const what = next ? 'close' : asked;
  const { path, timezone } = useOutlet();
  const [asking, setAsking] = useState(false);
  const floor = useFloor();
  const target = what === 'open' ? day.today : (what === 'close' ? day.current : day.latest)!.date;
  const id = (what === 'close' ? day.current : day.latest)?.id;
  const busyTables = floor.data?.tables.filter((t) => t.session).length ?? 0;
  const run = useAction(
    async (reason: string) => {
      const r = await post(
        api.dayAction,
        `${path}/days${what === 'open' ? '/open' : `/${id}/${what}`}`,
        what === 'reopen' ? { reason } : undefined,
      );
      return next ? post(api.dayAction, `${path}/days/open`) : r;
    },
    {
      refresh: ['floor', 'days', 'report', 'takeaway'],
      done: ({ day: d, alreadyDone }) => {
        setAsking(false);
        toast(describe(d, alreadyDone, timezone));
      },
      failed: (e) => {
        if (e instanceof ApiError && e.status) setAsking(false);
        return false;
      },
    },
  );
  const date = formatBusinessDate(target, { weekday: 'long', day: 'numeric', month: 'long' });
  const name = next ? `Close ${shortDate(target)} and open today` : NAMES[what];
  return (
    <>
      <Btn
        look={what === 'reopen' ? 'ghost' : 'primary'}
        icon={{ open: SunHorizon, close: LockKey, reopen: ArrowCounterClockwise }[what]}
        onClick={() => setAsking(true)}
      >
        {name}
      </Btn>
      {asking && (
        <Confirm
          title={`${name}?`}
          action={next ? 'Close and open today' : name}
          busy={run.isPending}
          reason={what === 'reopen' ? 'Reason for reopening' : undefined}
          onClose={() => setAsking(false)}
          onOk={(r) => run.mutate(r)}
        >
          {what === 'open' && (
            <p>
              Orders and bills will be counted under <b>{date}</b>. If someone else opens it first, you will
              both be in the same day.
            </p>
          )}
          {what === 'close' && (
            <>
              <p>
                <b>{date}</b> ends for everyone. No orders or bills can be added after this, and the admins
                get the daily summary by email.{next && ' Then today opens, so new guests can be seated.'}
              </p>
              {busyTables > 0 && (
                <div className="note bad">
                  <div>
                    <b>{busyTables === 1 ? 'One table is' : `${busyTables} tables are`} still open.</b> Bill
                    or release them first, or the day cannot close.
                  </div>
                </div>
              )}
            </>
          )}
          {what === 'reopen' && (
            <p>
              <b>{date}</b> will accept orders and bills again. Closing it later sends the summary again. Your
              reason is recorded.
            </p>
          )}
        </Confirm>
      )}
    </>
  );
}
/** Everyone after the first sees who did it and when (§9). */
function describe(d: Day, already: boolean, tz: string) {
  if (d.status === 'closed')
    return already
      ? `Already closed at ${formatTime(d.closedAt!, tz)} by ${d.closedBy?.name}`
      : 'The day is closed. The summary is on its way to the admins.';
  return already ? `Opened at ${formatTime(d.openedAt, tz)} by ${d.openedBy.name}` : 'The day is open';
}
