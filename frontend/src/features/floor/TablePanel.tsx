import {
  ArrowRight,
  BowlFood,
  CalendarX,
  DoorOpen,
  GitMerge,
  PencilSimple,
  Plus,
  Printer,
  Receipt,
  Trash,
  XCircle,
} from '@phosphor-icons/react';
import { useState } from 'react';
import { Link } from 'react-router';
import type { z } from 'zod';
import {
  api,
  formatElapsed,
  formatPaise,
  formatTime,
  lineTotal,
  type Bill,
  type FloorTable,
  type Session,
  type Ticket,
} from '@ahvanam/shared';
import { ApiError, post } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { plural, useAction, useNow, useOutletQuery } from '../../lib/hooks';
import {
  Badge,
  Btn,
  Confirm,
  Dialog,
  Diet,
  Empty,
  Failed,
  Field,
  I,
  IconBtn,
  Input,
  Loading,
  Skeleton,
} from '../../ui/kit';
import { toast } from '../../ui/toast';
import { BillDialog } from '../history/BillDialog';
import { BillReview } from './BillReview';
import { STATE, TableForm } from './FloorPage';
import { printSlip } from './slip';

type Line = Ticket['lines'][number];
type Ask =
  | 'bill'
  | 'release'
  | 'edit'
  | 'inactive'
  | 'remove'
  | { unmerge: { id: string; label: string } }
  | { cancel: { ticket: Ticket; line: Line } };

export function TablePanel({
  table: t,
  day,
  onClose,
}: {
  table: FloorTable;
  day: z.output<typeof api.dayState>;
  onClose: () => void;
}) {
  const { path, can, name, timezone } = useOutlet();
  const now = useNow();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [issued, setIssued] = useState<Bill | null>(null);
  const q = useOutletQuery(api.session, ['session', t.session?.id ?? null], `/sessions/${t.session?.id}`, {
    enabled: !!t.session,
  });
  const s = t.session ? q.data : undefined;
  const refresh = ['floor', 'session', 'preview'];
  const failed = (e: unknown) => {
    // Someone else changed this order. Show the new state before anything is tried again.
    if (e instanceof ApiError && e.status) setAsk(null);
    if (e instanceof ApiError && e.status === 409) void q.refetch();
    return false;
  };
  const done = (text: string) => () => {
    setAsk(null);
    toast(text);
  };
  const status = useAction((to: string) => post(api.table, `${path}/tables/${t.id}/status`, { status: to }), {
    refresh,
    failed,
    done: (r) =>
      done(
        `${t.label} is ${r.status === 'active' ? 'available' : r.status === 'inactive' ? 'inactive' : 'out of service'}`,
      )(),
  });
  const remove = useAction(() => post(api.ok, `${path}/tables/${t.id}/remove`), {
    refresh,
    failed,
    done: () => {
      toast(`${t.label} was removed`);
      onClose();
    },
  });
  const ungroup = useAction((id: string) => post(api.ok, `${path}/tables/${id}/ungroup`), {
    refresh,
    failed,
    done: done('The table is on its own again'),
  });
  const unmerge = useAction(
    (id: string) =>
      post(api.session, `${path}/sessions/${s!.id}/tables/${id}/unmerge`, { expectedVersion: s!.version }),
    { refresh, failed, done: done('The table is on its own again') },
  );
  const release = useAction(
    () => post(api.ok, `${path}/sessions/${s!.id}/release`, { expectedVersion: s!.version }),
    { refresh, failed, done: done(`${t.group?.label ?? t.label} is free`) },
  );
  const cancel = useAction(
    (a: { line: Line; quantity: number; reason: string }) =>
      post(api.session, `${path}/sessions/${s!.id}/lines/${a.line.id}/cancel`, {
        quantity: a.quantity,
        reason: a.reason,
        expectedVersion: s!.version,
      }),
    {
      refresh,
      failed,
      done: (_r, a) => done(`${a.quantity} ${a.line.name} cancelled`)(),
    },
  );
  const state = STATE[t.state];
  const dayOpen = !!day.current && !(day.current.overdue && !t.session);
  const label = t.group?.label ?? t.label;

  if (issued) return <BillDialog id={issued.id} first={issued} fresh onClose={onClose} />;
  return (
    <Dialog
      drawer
      title={t.label}
      sub={`${plural(t.seats, 'seat')} · ${t.session ? `seated ${formatElapsed(now - new Date(t.session.startedAt).getTime())}` : t.state === 'available' ? 'ready for guests' : 'not taking guests'}`}
      extra={
        <Badge tone={state.tone} dot>
          {state.label}
        </Badge>
      }
      onClose={onClose}
    >
      <div className="d-body">
        {can('table.manage') && !t.session && (
          <div className="inline" style={{ alignItems: 'end' }}>
            <div style={{ flex: 1 }}>
              <Field label="Status">
                {(p) => (
                  <select
                    {...p}
                    value={t.state === 'available' ? 'active' : t.state}
                    disabled={status.isPending}
                    onChange={(e) =>
                      e.target.value === 'inactive' ? setAsk('inactive') : status.mutate(e.target.value)
                    }
                  >
                    <option value="active">Available</option>
                    <option value="out_of_service">Out of service</option>
                    <option value="inactive">Inactive</option>
                  </select>
                )}
              </Field>
            </div>
            <Btn icon={PencilSimple} onClick={() => setAsk('edit')}>
              Edit
            </Btn>
            <IconBtn
              icon={Trash}
              label={`Remove ${t.label}`}
              className="del"
              onClick={() => setAsk('remove')}
            />
          </div>
        )}
        {t.group && (
          <div className="note">
            <I of={GitMerge} />
            <div>
              <b>One party on {t.group.label}</b>
              <p>
                {t.session ? 'One shared order and one bill.' : 'The first order starts one shared party.'}
              </p>
            </div>
            {can('table.merge') && (
              <Btn
                small
                onClick={() => setAsk({ unmerge: { id: t.id, label: t.label } })}
                disabled={!!t.session && !s}
              >
                Unmerge {t.label}
              </Btn>
            )}
          </div>
        )}
        {!t.session &&
          (t.state === 'available' ? (
            dayOpen ? (
              <Empty
                icon={BowlFood}
                title="No order yet"
                action={
                  can('order.submit') ? (
                    <Link className="btn primary" to={`/order/${t.id}`}>
                      <I of={Plus} />
                      Take an order
                    </Link>
                  ) : undefined
                }
              >
                {can('order.submit')
                  ? 'The table becomes occupied when the first order is sent.'
                  : 'The first order seats the party.'}
              </Empty>
            ) : (
              <Empty icon={CalendarX} title="The day is not open">
                Orders start after a cashier or admin opens today.
              </Empty>
            )
          ) : (
            <Empty icon={state.icon} title={state.label}>
              {t.state === 'inactive'
                ? 'Waiters do not see this table. Past bills still show it.'
                : 'Guests cannot be seated here until it is available again.'}
            </Empty>
          ))}
        {t.session &&
          !s &&
          (q.isError ? (
            <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
          ) : (
            <>
              <Loading label="Loading the order" />
              <Skeleton count={3} height={110} />
            </>
          ))}
        {s && (
          <>
            <section>
              <div className="row between">
                <h3>Orders sent</h3>
                <span className="muted">{plural(s.itemCount, 'item')}</span>
              </div>
              <div style={{ marginTop: 10 }}>
                {s.tickets.map((k) => (
                  <TicketCard
                    key={k.id}
                    k={k}
                    shared={s.tables.length > 1}
                    canCancel={can('order.cancel')}
                    onPrint={can('ticket.print') ? () => printSlip(k, name, timezone) : undefined}
                    onCancel={(line) => setAsk({ cancel: { ticket: k, line } })}
                    timezone={timezone}
                  />
                ))}
                {s.tickets.length === 0 && <p className="none">Nothing has been ordered.</p>}
              </div>
            </section>
            <div className="panel sum">
              <div className="grand">
                <span>Running total</span>
                <span className="mono">{formatPaise(s.estimatePaise)}</span>
              </div>
              <div>
                <span>An estimate, including GST. The bill has the final amount.</span>
              </div>
            </div>
          </>
        )}
        {can('history.view') && (
          <Link className="link" to={`/orders?table=${encodeURIComponent(t.label)}`}>
            Past bills for {t.label}
            <I of={ArrowRight} />
          </Link>
        )}
      </div>
      {s && (can('order.submit') || can('bill.issue')) && (
        <footer
          className="d-foot grid"
          style={can('order.submit') !== can('bill.issue') ? { gridTemplateColumns: '1fr' } : undefined}
        >
          {can('order.submit') && (
            <Link className={`btn ${can('bill.issue') ? 'ghost' : 'primary'}`} to={`/order/${t.id}`}>
              <I of={Plus} />
              Add items
            </Link>
          )}
          {can('bill.issue') &&
            (s.itemCount ? (
              <Btn look="primary" icon={Receipt} onClick={() => setAsk('bill')}>
                Generate bill
              </Btn>
            ) : (
              <Btn look="primary" icon={DoorOpen} onClick={() => setAsk('release')}>
                Release table
              </Btn>
            ))}
        </footer>
      )}
      {ask === 'edit' && <TableForm table={t} onClose={() => setAsk(null)} />}
      {ask === 'inactive' && (
        <Confirm
          title={`Deactivate ${t.label}?`}
          action="Deactivate table"
          look="danger"
          busy={status.isPending}
          onClose={() => setAsk(null)}
          onOk={() => status.mutate('inactive')}
        >
          <p>
            Waiters and cashiers stop seeing it. Its past orders and bills stay, and you can make it available
            again at any time.
          </p>
        </Confirm>
      )}
      {ask === 'remove' && (
        <Confirm
          title={`Remove ${t.label}?`}
          action="Remove table"
          look="danger"
          busy={remove.isPending}
          onClose={() => setAsk(null)}
          onOk={() => remove.mutate(undefined)}
        >
          <p>
            {t.label} disappears from every screen and cannot be brought back. Its past orders and bills stay
            in Order History. If the table may return, make it inactive instead.
          </p>
        </Confirm>
      )}
      {ask === 'release' && (
        <Confirm
          title={`Release ${label}?`}
          action="Release"
          busy={release.isPending}
          onClose={() => setAsk(null)}
          onOk={() => release.mutate(undefined)}
        >
          <p>
            There is nothing to bill, so the order ends without a bill and the table is free for new guests.
          </p>
        </Confirm>
      )}
      {ask === 'bill' && s && (
        <BillReview session={s} label={label} onClose={() => setAsk(null)} onIssued={setIssued} />
      )}
      {ask && typeof ask === 'object' && 'unmerge' in ask && (
        <Confirm
          title={`Take ${ask.unmerge.label} out of ${label}?`}
          action="Unmerge"
          busy={unmerge.isPending || ungroup.isPending}
          onClose={() => setAsk(null)}
          onOk={() => (s ? unmerge.mutate(ask.unmerge.id) : ungroup.mutate(ask.unmerge.id))}
        >
          <p>
            {s
              ? `${ask.unmerge.label} becomes free for new guests. Everything ordered so far, about ${formatPaise(s.estimatePaise)}, stays on the bill for the other tables.`
              : `${ask.unmerge.label} goes back to being on its own.`}
          </p>
        </Confirm>
      )}
      {ask && typeof ask === 'object' && 'cancel' in ask && (
        <CancelLine
          {...ask.cancel}
          busy={cancel.isPending}
          onClose={() => setAsk(null)}
          onOk={(quantity, reason) => cancel.mutate({ line: ask.cancel.line, quantity, reason })}
        />
      )}
    </Dialog>
  );
}

function TicketCard({
  k,
  shared,
  canCancel,
  timezone,
  onPrint,
  onCancel,
}: {
  k: Session['tickets'][number];
  shared: boolean;
  canCancel: boolean;
  timezone: string;
  onPrint?: () => void;
  onCancel: (l: Line) => void;
}) {
  return (
    <article className="ticket">
      <header>
        <div>
          <b className="mono">{k.token}</b>
          <small>
            {formatTime(k.submittedAt, timezone)} · {k.waiter.name}
            {shared && ` · serve at ${k.servingTable.label}`}
          </small>
        </div>
        {onPrint && (
          <IconBtn icon={Printer} label={`Print slip ${k.token}`} className="quiet" onClick={onPrint} />
        )}
      </header>
      {k.lines.map((l) => {
        const left = l.quantity - l.cancelledQuantity;
        return (
          <div className="line" key={l.id}>
            <div>
              <b className={left ? '' : 'gone'}>
                <Diet of={l.diet} /> {left || l.quantity} × {l.name}
              </b>
              <small>{[l.option, ...l.addOns.map((a) => `+ ${a.name}`)].filter(Boolean).join(', ')}</small>
              {l.cancellations.map((c) => (
                <small className="why" key={c.at}>
                  {c.quantity} cancelled by {c.by.name}: {c.reason}
                </small>
              ))}
            </div>
            <span className="mono amt">{formatPaise(lineTotal({ ...l, quantity: left }))}</span>
            {canCancel && left > 0 && (
              <IconBtn
                icon={XCircle}
                label={`Cancel ${l.name}`}
                className="quiet del"
                onClick={() => onCancel(l)}
              />
            )}
          </div>
        );
      })}
    </article>
  );
}

const REASONS = [
  'Guest changed their mind',
  'Not available in the kitchen',
  'Ordered by mistake',
  'Problem with the food',
];
function CancelLine({
  ticket,
  line,
  busy,
  onOk,
  onClose,
}: {
  ticket: Ticket;
  line: Line;
  busy: boolean;
  onOk: (quantity: number, reason: string) => void;
  onClose: () => void;
}) {
  const left = line.quantity - line.cancelledQuantity;
  const [quantity, setQuantity] = useState(left);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const bad = reason.trim().length < 3;
  return (
    <Dialog title={`Cancel ${line.name}?`} sub={ticket.token} size="sm" alert onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!bad) onOk(quantity, reason.trim());
        }}
      >
        <div className="d-body">
          <p>
            It comes off the bill, about {formatPaise(lineTotal({ ...line, quantity }))} before GST, and stays
            on record with your name and reason. <b>Tell the kitchen yourself.</b>
          </p>
          {left > 1 && (
            <Field label={`How many of the ${left}`}>
              {(p) => (
                <select {...p} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>
                  {Array.from({ length: left }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1 === left ? `All ${left}` : i + 1}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          <div
            className="pills"
            role="group"
            aria-label="Common reasons"
            style={{ flexWrap: 'wrap', margin: 0, padding: 0 }}
          >
            {REASONS.map((r) => (
              <button
                key={r}
                type="button"
                className="pill"
                aria-pressed={reason === r}
                onClick={() => setReason(r)}
              >
                {r}
              </button>
            ))}
          </div>
          <Input
            label="Reason"
            maxLength={200}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            error={tried && bad ? 'Say why, in a few words' : undefined}
          />
        </div>
        <footer className="d-foot">
          <Btn onClick={onClose}>Keep item</Btn>
          <Btn type="submit" look="danger" busy={busy}>
            Cancel item
          </Btn>
        </footer>
      </form>
    </Dialog>
  );
}
