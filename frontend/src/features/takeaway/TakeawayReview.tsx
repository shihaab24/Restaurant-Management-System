import { Receipt, Trash, WarningCircle } from '@phosphor-icons/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, formatPaise, type TakeawayRequest } from '@ahvanam/shared';
import { post } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { useLive } from '../../lib/live';
import { Btn, Dialog, Failed, I, Loading, Skeleton } from '../../ui/kit';
import { Totals } from '../floor/BillReview';
import { lineKey, type CartLine } from '../floor/cart';

/** The exact bill from the server. Anything that changed since the cashier last saw it must be accepted first. */
export function TakeawayReview({
  lines,
  seen,
  replaces,
  busy,
  onAccept,
  onRemove,
  onOk,
  onClose,
}: {
  lines: CartLine[];
  /** The price of one plate the cashier last saw, for each line. */
  seen: Record<string, number>;
  replaces: { id: string; number: string } | null;
  busy: boolean;
  onAccept: (seen: Record<string, number>) => void;
  onRemove: (keys: string[]) => void;
  onOk: (body: TakeawayRequest) => void;
  onClose: () => void;
}) {
  const { id, path } = useOutlet();
  const live = useLive();
  const q = useQuery({
    queryKey: [id, 'quote', lines],
    queryFn: () => post(api.takeawayQuote, `${path}/takeaway/quote`, { lines }),
    staleTime: 0,
    gcTime: 0,
    placeholderData: keepPreviousData,
  });
  // An answer for a longer or shorter cart must not be read as the answer for this one.
  const quote = q.data && !q.isPlaceholderData && q.data.lines.length === lines.length ? q.data : null;
  /** The total the cashier looked at. */
  const [total, setTotal] = useState<number | null>(null);
  if (quote?.bill && total === null) setTotal(quote.bill.totalPaise);

  const rows = (quote?.lines ?? []).map((l, i) => {
    const key = lineKey(lines[i]!);
    const now = l.amountPaise / l.quantity;
    const was = seen[key];
    return { ...l, key, now, was: was !== undefined && was !== now && !l.problem ? was : null };
  });
  const gone = rows.filter((r) => r.problem);
  const priced = rows.filter((r) => r.was !== null);
  const taxOnly = !priced.length && !!quote?.bill && total !== null && quote.bill.totalPaise !== total;
  const changed = priced.length > 0 || taxOnly;
  const ready = !!quote?.bill && !changed && !q.isFetching;
  return (
    <Dialog
      title="Bill for takeaway"
      sub="Check it with the customer. The numbers are given when you generate it."
      onClose={onClose}
    >
      <div className="d-body">
        {gone.length > 0 && (
          <div className="note bad" role="alert">
            <I of={WarningCircle} />
            <div>
              {gone.map((r) => (
                <p key={r.key}>{r.problem}</p>
              ))}
            </div>
            <Btn small icon={Trash} onClick={() => onRemove(gone.map((r) => r.key))}>
              {gone.length === 1 ? 'Remove it' : 'Remove them'}
            </Btn>
          </div>
        )}
        {changed && gone.length === 0 && (
          <div className="note" role="alert">
            <I of={WarningCircle} />
            <div>
              {taxOnly ? (
                <>
                  <b>The GST settings changed, so the total is different.</b> It was {formatPaise(total)} and
                  is now {formatPaise(quote.bill!.totalPaise)}.
                </>
              ) : (
                <>
                  <b>{priced.length === 1 ? 'A price changed' : `${priced.length} prices changed`}.</b> It is
                  marked below. Tell the customer the new total.
                </>
              )}
            </div>
            <Btn
              small
              onClick={() => {
                onAccept({ ...seen, ...Object.fromEntries(rows.map((r) => [r.key, r.now])) });
                setTotal(quote?.bill?.totalPaise ?? null);
              }}
            >
              I checked it
            </Btn>
          </div>
        )}
        {!quote ? (
          q.isError ? (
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
                {rows
                  .filter((r) => !r.problem)
                  .map((r) => (
                    <tr key={r.key}>
                      <td>
                        {r.name}{' '}
                        {r.was !== null && <span className="tag">was {formatPaise(r.was)} each</span>}
                        <small>
                          {[r.option, ...r.addOns.map((a) => `+ ${a.name}`)].filter(Boolean).join(', ')}
                        </small>
                      </td>
                      <td className="mono">{r.quantity}</td>
                      <td className="mono">{formatPaise(r.amountPaise, { always2: true })}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {quote.bill && <Totals b={quote.bill} />}
          </div>
        )}
        <p className="muted">
          {replaces && (
            <>
              This bill replaces void bill <span className="mono">{replaces.number}</span>.{' '}
            </>
          )}
          A bill cannot be edited afterwards, only voided with a reason.
        </p>
      </div>
      <footer className="d-foot">
        <Btn onClick={onClose}>Not yet</Btn>
        <Btn
          look="primary"
          icon={Receipt}
          busy={busy}
          disabled={!ready || live === 'offline'}
          onClick={() =>
            quote?.bill &&
            onOk({
              lines: lines.map((l, i) => ({ ...l, expectedAmountPaise: quote.lines[i]!.amountPaise })),
              expectedTotalPaise: quote.bill.totalPaise,
              replacesBillId: replaces?.id ?? null,
            })
          }
        >
          Generate bill
        </Btn>
      </footer>
    </Dialog>
  );
}
