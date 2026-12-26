import { Receipt, WarningCircle } from '@phosphor-icons/react';
import { useState } from 'react';
import { Link } from 'react-router';
import { api, formatPaise, formatRate, type Bill, type BillPreview, type Session } from '@ahvanam/shared';
import { ApiError, isOffline, messageOf, newKey, post } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { useAction, useOutletQuery } from '../../lib/hooks';
import { Btn, Dialog, Failed, I, Loading, Skeleton } from '../../ui/kit';

export function Totals({
  b,
}: {
  b: Pick<
    BillPreview,
    | 'subtotalPaise'
    | 'taxablePaise'
    | 'cgstPaise'
    | 'sgstPaise'
    | 'roundOffPaise'
    | 'totalPaise'
    | 'rateBp'
    | 'priceMode'
  >;
}) {
  const money = (p: number) => formatPaise(p, { always2: true });
  return (
    <div className="sum">
      <div>
        <span>Subtotal{b.priceMode === 'inclusive' && ', including GST'}</span>
        <span className="mono">{money(b.subtotalPaise)}</span>
      </div>
      {b.priceMode === 'inclusive' && (
        <div>
          <span>Value before GST</span>
          <span className="mono">{money(b.taxablePaise)}</span>
        </div>
      )}
      <div>
        <span>CGST {formatRate(b.rateBp / 2)}</span>
        <span className="mono">{money(b.cgstPaise)}</span>
      </div>
      <div>
        <span>SGST {formatRate(b.rateBp / 2)}</span>
        <span className="mono">{money(b.sgstPaise)}</span>
      </div>
      {b.roundOffPaise !== 0 && (
        <div>
          <span>Round off</span>
          <span className="mono">{money(b.roundOffPaise)}</span>
        </div>
      )}
      <div className="grand">
        <span>Total</span>
        <span className="mono">{money(b.totalPaise)}</span>
      </div>
    </div>
  );
}

/** What will be billed, checked against the exact version the cashier saw (§8). */
export function BillReview({
  session,
  label,
  onIssued,
  onClose,
}: {
  session: Session;
  label: string;
  onIssued: (b: Bill) => void;
  onClose: () => void;
}) {
  const { path, can } = useOutlet();
  const q = useOutletQuery(api.billPreview, ['preview', session.id], `/sessions/${session.id}/bill-preview`);
  const p = q.data;
  /** The version the cashier has looked at. A newer one has to be accepted first. */
  const [seen, setSeen] = useState<BillPreview | null>(null);
  const [key, setKey] = useState(newKey);
  const [error, setError] = useState('');
  if (p && !seen) setSeen(p);
  const changed = !!p && !!seen && (p.version !== seen.version || p.totalPaise !== seen.totalPaise);
  /** The dishes are the same, so the tax settings must have changed. */
  const taxOnly = changed && p.version === seen.version;
  const issue = useAction(
    (v: BillPreview) =>
      post(
        api.bill,
        `${path}/sessions/${session.id}/bills`,
        { expectedVersion: v.version, expectedTotalPaise: v.totalPaise },
        key,
      ),
    {
      refresh: ['floor', 'session', 'bills', 'report'],
      done: onIssued,
      failed: (e) => {
        if (e instanceof ApiError && (e.code === 'SESSION_CHANGED' || e.code === 'TOTAL_CHANGED')) {
          setKey(newKey()); // nothing was saved for the old version
          void q.refetch();
        }
        setError(
          isOffline(e)
            ? 'The connection dropped, so we do not know if the bill was made. Press Generate bill again. It will never be made twice.'
            : messageOf(e),
        );
        return true;
      },
    },
  );
  const before = new Map(seen?.lines.map((l) => [l.id, l.quantity]));
  const notReady = q.error instanceof ApiError && q.error.code === 'BILLING_NOT_READY';
  return (
    <Dialog
      title={`Bill for ${label}`}
      sub="Check it with the guest. The number is given when you generate it."
      onClose={onClose}
    >
      <div className="d-body">
        {changed && (
          <div className="note" role="alert">
            <I of={WarningCircle} />
            <div>
              {taxOnly ? (
                <>
                  <b>The GST settings changed, so the total is different.</b> It was{' '}
                  {formatPaise(seen.totalPaise)} and is now {formatPaise(p.totalPaise)}. Tell the guest before
                  you make the bill.
                </>
              ) : (
                <>
                  <b>The order changed while you were looking.</b> New or changed items are marked. Check the
                  new total.
                </>
              )}
            </div>
            <Btn
              small
              onClick={() => {
                setSeen(p);
                setError('');
              }}
            >
              I checked it
            </Btn>
          </div>
        )}
        {error && !changed && (
          <div className="note bad" role="alert">
            <I of={WarningCircle} />
            <div>{error}</div>
          </div>
        )}
        {!p ? (
          notReady ? (
            <div className="note bad" role="alert">
              <div>
                <b>GST details are not complete, so no bill can be made.</b>{' '}
                {can('outlet.manage') ? 'Add them in Settings.' : 'Ask an admin to add them in Settings.'}
              </div>
              {can('outlet.manage') && (
                <Link className="btn small ghost" to="/settings">
                  Open Settings
                </Link>
              )}
            </div>
          ) : q.isError ? (
            <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
          ) : (
            <>
              <Loading label="Working out the bill" />
              <Skeleton count={2} height={120} />
            </>
          )
        ) : (
          <div className="invoice bill">
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {p.lines.map((l) => (
                  <tr key={l.id}>
                    <td>
                      {l.name}{' '}
                      {changed && before.get(l.id) !== l.quantity && (
                        <span className="tag">{before.has(l.id) ? `was ${before.get(l.id)}` : 'New'}</span>
                      )}
                      <small>
                        {[l.option, ...l.addOns.map((a) => `+ ${a.name}`)].filter(Boolean).join(', ')}
                      </small>
                    </td>
                    <td className="mono">{l.quantity}</td>
                    <td className="mono">{formatPaise(l.amountPaise, { always2: true })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Totals b={p} />
          </div>
        )}
        <p className="muted">
          Generating the bill ends the order and frees {label}. A bill cannot be edited afterwards, only
          voided with a reason.
        </p>
      </div>
      <footer className="d-foot">
        <Btn onClick={onClose}>Not yet</Btn>
        <Btn
          look="primary"
          icon={Receipt}
          disabled={!seen || changed}
          busy={issue.isPending}
          onClick={() => seen && issue.mutate(seen)}
        >
          Generate bill
        </Btn>
      </footer>
    </Dialog>
  );
}
