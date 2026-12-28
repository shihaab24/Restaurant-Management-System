import { ArrowCounterClockwise, CheckCircle, Printer, ProhibitInset } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api, formatPaise, type Bill } from '@ahvanam/shared';
import { post } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { useAction, useOutletQuery } from '../../lib/hooks';
import { Badge, Btn, Dialog, Failed, I, Loading, Skeleton } from '../../ui/kit';
import { print } from '../../ui/print';
import { toast } from '../../ui/toast';
import { Receipt } from './Receipt';
import { VoidDialog } from './VoidDialog';

export const useBill = (id: string | null) =>
  useOutletQuery(api.bill, ['bill', id], `/bills/${id}`, { enabled: !!id });

/** Counts the print on the server first, so every later copy says DUPLICATE (§10). */
export function usePrintBill() {
  const { path, timezone } = useOutlet();
  // A cancelled or failed print is taken back, so the first paper copy never says DUPLICATE.
  const undo = useAction((b: Bill) => post(api.printResult, `${path}/bills/${b.id}/print/failed`), {
    refresh: ['bill'],
    done: () => toast('Noted. You can print it again.'),
  });
  return useAction((b: Bill) => post(api.printResult, `${path}/bills/${b.id}/print`), {
    refresh: ['bill'],
    done: (r, b) =>
      print(<Receipt b={b} duplicate={r.duplicate} timezone={timezone} />, {
        after: () =>
          toast('Did the bill print?', {
            slow: true,
            action: { label: 'No, it did not', run: () => undo.mutate(b) },
          }),
        failed: () => undo.mutate(b),
      }),
  });
}

/** For a takeaway that was voided to be started again, until its new bill exists. */
export function StartAgain({ b }: { b: Bill }) {
  const { can } = useOutlet();
  if (b.void?.action !== 'restart' || b.replacedBy || !b.dayOpen || !can('takeaway.create')) return null;
  return (
    <Link className="btn oat" to={`/takeaway?restart=${b.id}`}>
      <I of={ArrowCounterClockwise} />
      Start again
    </Link>
  );
}

export function BillDialog({
  id,
  first,
  fresh,
  onCorrected,
  onClose,
}: {
  id: string;
  first?: Bill;
  fresh?: boolean;
  /** Told the new bill when a corrected one takes this one's place. */
  onCorrected?: (id: string) => void;
  onClose: () => void;
}) {
  const { timezone, can, id: outletId } = useOutlet();
  const queries = useQueryClient();
  const q = useBill(id);
  const b = q.data ?? first;
  const run = usePrintBill();
  const [voiding, setVoiding] = useState(false);
  return (
    <Dialog
      title={b ? `Bill ${b.invoiceNumber}` : 'Bill'}
      extra={
        b && (
          <Badge tone={b.status === 'void' ? 'occupied' : 'available'}>
            {b.status === 'void' ? 'Void' : 'Issued'}
          </Badge>
        )
      }
      onClose={onClose}
    >
      <div className="d-body">
        {fresh && b?.status === 'issued' && (
          <div className="note info" role="status">
            <I of={CheckCircle} />
            <div>
              <b>
                {b.tables.join('+')} is billed for {formatPaise(b.totalPaise)}.
              </b>{' '}
              The table is free again.
            </div>
          </div>
        )}
        {b ? (
          <Receipt b={b} timezone={timezone} />
        ) : q.isError ? (
          <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
        ) : (
          <>
            <Loading label="Loading the bill" />
            <Skeleton count={2} height={180} />
          </>
        )}
      </div>
      {b && (
        <footer className="d-foot">
          {can('bill.void') && b.status === 'issued' && (b.dayOpen || can('day.reopen')) && (
            <Btn look="quiet" icon={ProhibitInset} onClick={() => setVoiding(true)}>
              Void
            </Btn>
          )}
          <StartAgain b={b} />
          <Btn onClick={onClose}>Done</Btn>
          <Btn look="primary" icon={Printer} busy={run.isPending} onClick={() => run.mutate(b)}>
            {b.printCount ? 'Print a duplicate' : 'Print bill'}
          </Btn>
        </footer>
      )}
      {voiding && b && (
        <VoidDialog
          bill={b}
          onClose={() => setVoiding(false)}
          onDone={(r) => {
            setVoiding(false);
            if (r.corrected) onCorrected?.(r.corrected.id);
            void queries.invalidateQueries({ queryKey: [outletId, 'bill', id] });
          }}
        />
      )}
    </Dialog>
  );
}
