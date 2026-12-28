import { CookingPot, FileText, Plus, Printer } from '@phosphor-icons/react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { formatPaise, orderTypeOf } from '@ahvanam/shared';
import { Page } from '../../app/Page';
import { useOutlet } from '../../lib/auth';
import { plural } from '../../lib/hooks';
import { Badge, Btn, Empty, Failed, Loading, Skeleton } from '../../ui/kit';
import { printTakeawaySlip } from '../floor/slip';
import { BillDialog, useBill, usePrintBill } from '../history/BillDialog';

/** The bill exists on the server when this is shown. It has its own address, so a refresh keeps it. */
export function Done({ id }: { id: string }) {
  const { timezone } = useOutlet();
  const go = useNavigate();
  const q = useBill(id);
  const run = usePrintBill();
  const [open, setOpen] = useState(false);
  const b = q.data;
  const next = (
    <Btn look="oat" icon={Plus} onClick={() => void go('/takeaway')}>
      New takeaway
    </Btn>
  );
  return (
    <Page title="Takeaway">
      {b && orderTypeOf(b) === 'TAKEAWAY' ? (
        <section className="card takeaway-done" aria-label="Takeaway bill">
          <div role="status">
            <p className="eyebrow">Takeaway</p>
            <strong className="takeaway-number mono">
              <span className="sr">Takeaway number </span>
              {b.takeawayNumber}
            </strong>
            {b.status === 'void' ? (
              <Badge tone="occupied">Void</Badge>
            ) : (
              <p>
                Billed for <b className="mono">{formatPaise(b.totalPaise)}</b>
              </p>
            )}
            <p className="muted">
              Bill <span className="mono">{b.invoiceNumber}</span> ·{' '}
              {plural(
                b.lines.reduce((n, l) => n + l.quantity, 0),
                'item',
              )}
            </p>
          </div>
          <div className="takeaway-acts">
            <Btn look="primary" icon={Printer} busy={run.isPending} onClick={() => run.mutate(b)}>
              {b.printCount ? 'Print a duplicate' : 'Print bill'}
            </Btn>
            {b.status === 'issued' && (
              <Btn look="primary" icon={CookingPot} onClick={() => printTakeawaySlip(b, timezone)}>
                Print kitchen slip
              </Btn>
            )}
            {next}
            <Btn look="quiet" icon={FileText} onClick={() => setOpen(true)}>
              View or void this bill
            </Btn>
          </div>
        </section>
      ) : q.isError ? (
        <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
      ) : b ? (
        <section className="card">
          <Empty icon={FileText} title="This is not a takeaway bill" action={next} />
        </section>
      ) : (
        <>
          <Loading label="Loading the bill" />
          <Skeleton count={1} height={320} />
        </>
      )}
      {open && b && (
        <BillDialog
          id={b.id}
          first={b}
          onCorrected={(to) => void go(`/takeaway?bill=${to}`, { replace: true })}
          onClose={() => setOpen(false)}
        />
      )}
    </Page>
  );
}
