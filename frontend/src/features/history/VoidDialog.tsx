import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { z } from 'zod';
import { api, formatPaise, orderLabel, orderTypeOf, type Bill, type VoidBill } from '@ahvanam/shared';
import { ApiError, post } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { plural, useAction } from '../../lib/hooks';
import { Btn, Dialog, Input } from '../../ui/kit';
import { toast } from '../../ui/toast';

type Result = z.output<typeof api.voidResult>;
/** Voids a bill with a reason, then reopens the table, issues a corrected bill, or stops there (§10). */
export function VoidDialog({
  bill: b,
  onDone,
  onClose,
}: {
  bill: Bill;
  onDone: (r: Result) => void;
  onClose: () => void;
}) {
  const { path } = useOutlet();
  const go = useNavigate();
  const takeaway = orderTypeOf(b) === 'TAKEAWAY';
  /** What lets the staff change the order. A takeaway has no table to reopen, so its dishes go into a new cart. */
  const again = takeaway ? 'restart' : 'reopen';
  const [action, setAction] = useState<VoidBill['action']>(b.dayOpen ? again : 'correct');
  const [reason, setReason] = useState('');
  const [remove, setRemove] = useState<Record<string, number>>({});
  const [tried, setTried] = useState(false);
  const removals = Object.entries(remove).flatMap(([lineId, quantity]) =>
    quantity ? [{ lineId, quantity }] : [],
  );
  const units = removals.reduce((n, r) => n + r.quantity, 0);
  const all = b.lines.reduce((n, l) => n + l.quantity, 0);
  const problem =
    reason.trim().length < 3
      ? 'reason'
      : action === 'correct' && (!units || units === all)
        ? 'removals'
        : null;
  const run = useAction((body: unknown) => post(api.voidResult, `${path}/bills/${b.id}/void`, body), {
    refresh: ['bills', 'bill', 'floor', 'session', 'report'],
    done: (r) => {
      toast(
        r.corrected
          ? `${b.invoiceNumber} is void. Corrected bill ${r.corrected.invoiceNumber} was issued.`
          : r.reopenedSessionId
            ? `${b.invoiceNumber} is void. ${b.tables.join('+')} is open again.`
            : `${b.invoiceNumber} is void`,
      );
      onDone(r);
      if (action === 'restart') void go(`/takeaway?restart=${b.id}`);
    },
    failed: (e) => {
      if (e instanceof ApiError && e.code === 'ALREADY_VOID') onClose();
      return false;
    },
  });
  return (
    <Dialog
      title={`Void ${b.invoiceNumber}?`}
      sub={`${orderLabel(b)} · ${formatPaise(b.totalPaise)}`}
      alert
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!problem)
            run.mutate({ action, reason: reason.trim(), ...(action === 'correct' && { removals }) });
        }}
      >
        <div className="d-body">
          <p>
            The bill stays in history marked Void and leaves the sales figures. Its number is never used
            again. The admins are told by email. This cannot be undone.
          </p>
          <fieldset className="plain">
            <legend>What happens next</legend>
            <label className="choice">
              <input
                type="radio"
                name="action"
                checked={action === again}
                disabled={!b.dayOpen}
                onChange={() => setAction(again)}
              />
              <span>
                <b>{takeaway ? 'Start again' : 'Reopen the table'}</b>
                <small>
                  {!b.dayOpen
                    ? 'Only possible while that day is open.'
                    : takeaway
                      ? 'The same dishes go into a new cart. Change them, then bill again.'
                      : 'Guests are still here. Change the order, then bill again.'}
                </small>
              </span>
            </label>
            <label className="choice">
              <input
                type="radio"
                name="action"
                checked={action === 'correct'}
                onChange={() => setAction('correct')}
              />
              <span>
                <b>Issue a corrected bill</b>
                <small>Take wrong items off. A new bill with a new number is made at once.</small>
              </span>
            </label>
            <label className="choice">
              <input
                type="radio"
                name="action"
                checked={action === 'void_only'}
                onChange={() => setAction('void_only')}
              />
              <span>
                <b>Void only</b>
                <small>There was no sale. No other bill is made.</small>
              </span>
            </label>
          </fieldset>
          {action === 'correct' && (
            <fieldset className="plain">
              <legend>Items to take off</legend>
              <div className="lines" style={{ margin: 0 }}>
                {b.lines.map((l) => (
                  <div className="line" key={l.id}>
                    <div>
                      <b>
                        {l.quantity} × {l.name}
                      </b>
                      <small>{l.option}</small>
                    </div>
                    <select
                      aria-label={`Take off ${l.name}`}
                      value={remove[l.id] ?? 0}
                      onChange={(e) => setRemove({ ...remove, [l.id]: Number(e.target.value) })}
                    >
                      {Array.from({ length: l.quantity + 1 }, (_, n) => (
                        <option key={n} value={n}>
                          {n ? `Take off ${n}` : 'Keep'}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              {tried && problem === 'removals' && (
                <em className="err" role="alert">
                  {units
                    ? 'Something has to stay on the bill. Choose Void only if there was no sale.'
                    : 'Choose what to take off'}
                </em>
              )}
              {units > 0 && units < all && (
                <p className="muted">{plural(units, 'item')} will be left off the new bill.</p>
              )}
            </fieldset>
          )}
          <Input
            label="Reason"
            maxLength={200}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            error={tried && reason.trim().length < 3 ? 'Say why, in a few words' : undefined}
          />
        </div>
        <footer className="d-foot">
          <Btn onClick={onClose}>Keep the bill</Btn>
          <Btn type="submit" look="danger" busy={run.isPending}>
            Void bill
          </Btn>
        </footer>
      </form>
    </Dialog>
  );
}
