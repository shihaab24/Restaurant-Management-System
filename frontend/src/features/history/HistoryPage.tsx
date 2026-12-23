import {
  CheckCircle,
  FileText,
  MagnifyingGlass,
  MinusCircle,
  Printer,
  ProhibitInset,
  ReceiptX,
  Receipt as Paper,
  SlidersHorizontal,
} from '@phosphor-icons/react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  addDays,
  api,
  formatBusinessDate,
  formatDateTime,
  formatPaise,
  localDate,
  parseRupees,
} from '@ahvanam/shared';
import { Page } from '../../app/Page';
import { useOutlet } from '../../lib/auth';
import { useDebounced, useOutletQuery } from '../../lib/hooks';
import { Badge, Btn, Empty, Failed, I, Input, Loading, Skeleton, Stat } from '../../ui/kit';
import { Totals } from '../floor/BillReview';
import { BillDialog, useBill, usePrintBill } from './BillDialog';
import { VoidDialog } from './VoidDialog';

const ACTIONS = {
  reopen: 'the table was reopened',
  correct: 'a corrected bill was issued',
  void_only: 'no sale',
};
/** Wide screens show the details beside the list. Narrower ones open the bill itself. */
const wide = () => window.matchMedia('(min-width: 1241px)').matches;

export function HistoryPage() {
  const { timezone } = useOutlet();
  const [params, setParams] = useSearchParams();
  const today = localDate(new Date(), timezone);
  const [text, setText] = useState(params.get('q') ?? '');
  const [dates, setDates] = useState(params.get('from') ? 'custom' : 'all');
  const [from, setFrom] = useState(params.get('from') ?? addDays(today, -6));
  const [to, setTo] = useState(params.get('to') ?? today);
  const [status, setStatus] = useState<'all' | 'issued' | 'void'>('all');
  const [more, setMore] = useState(false);
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [pages, setPages] = useState<string[]>([]);
  const [shown, setShown] = useState<string | null>(null);
  const picked = params.get('bill');

  const range =
    dates === 'today'
      ? [today, today]
      : dates === '7d'
        ? [addDays(today, -6), today]
        : dates === '30d'
          ? [addDays(today, -29), today]
          : dates === 'custom'
            ? [from, to]
            : ['', ''];
  const filter = new URLSearchParams();
  const put = (k: string, v: string | number | null | undefined) =>
    v !== null && v !== undefined && v !== '' && filter.set(k, String(v));
  put('q', text.trim());
  put('from', range[0]);
  put('to', range[1]);
  put('status', status === 'all' ? null : status);
  if (more) {
    put('minPaise', parseRupees(min));
    put('maxPaise', parseRupees(max));
  }
  const base = useDebounced(filter.toString());
  const cursor = pages.at(-1);
  const search = new URLSearchParams(base);
  if (cursor) search.set('cursor', cursor);
  const q = useOutletQuery(api.billList, ['bills', search.toString()], `/bills?${search}`, { keep: true });
  const [was, setWas] = useState(base);
  if (was !== base) {
    setWas(base);
    setPages([]);
  }
  const bills = q.data?.bills ?? [];
  const selected = picked ?? bills[0]?.id ?? null;
  const pick = (id: string) => {
    setParams({ bill: id }, { replace: true });
    if (!wide()) setShown(id);
  };
  const clear = () => {
    setText('');
    setDates('all');
    setStatus('all');
    setMin('');
    setMax('');
  };
  const c = q.data?.counts;
  return (
    <Page title="Order History" sub="Find any bill, see what was ordered, print it again or void it.">
      <section className="stats" aria-label="Bills in this search">
        <Stat
          label="All Bills"
          value={c?.all}
          icon={Paper}
          tone="oat"
          on={false}
          onClick={() => setStatus('all')}
        />
        <Stat
          label="Issued"
          value={c?.issued}
          icon={CheckCircle}
          tone="available"
          on={status === 'issued'}
          onClick={() => setStatus(status === 'issued' ? 'all' : 'issued')}
        />
        <Stat
          label="Void"
          value={c?.void}
          icon={ProhibitInset}
          tone="occupied"
          on={status === 'void'}
          onClick={() => setStatus(status === 'void' ? 'all' : 'void')}
        />
        <div className="card stat">
          <span>
            <span className="label">With Cancelled Items</span>
            <strong className="num t-reserved">{c?.withCancelled.toLocaleString('en-IN') ?? '–'}</strong>
          </span>
          <span className="chip reserved">
            <I of={MinusCircle} />
          </span>
        </div>
      </section>
      <section className="card filters">
        <label className="search">
          <I of={MagnifyingGlass} />
          <input
            type="search"
            placeholder="Bill number, order token, table or staff name"
            aria-label="Search bills"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <select aria-label="Dates" value={dates} onChange={(e) => setDates(e.target.value)}>
          <option value="all">All dates</option>
          <option value="today">Today</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="custom">Choose dates</option>
        </select>
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
        >
          <option value="all">All statuses</option>
          <option value="issued">Issued</option>
          <option value="void">Void</option>
        </select>
        <Btn icon={SlidersHorizontal} aria-pressed={more} onClick={() => setMore(!more)}>
          Amount
        </Btn>
        {(dates === 'custom' || more) && (
          <div
            className="two"
            style={{ flexBasis: '100%', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}
          >
            {dates === 'custom' && (
              <>
                <Input
                  label="From"
                  type="date"
                  max={to}
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
                <Input label="To" type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} />
              </>
            )}
            {more && (
              <>
                <Input
                  label="At least (₹)"
                  className="mono"
                  inputMode="decimal"
                  value={min}
                  onChange={(e) => setMin(e.target.value)}
                  error={min && parseRupees(min) === null ? 'Enter an amount' : undefined}
                />
                <Input
                  label="At most (₹)"
                  className="mono"
                  inputMode="decimal"
                  value={max}
                  onChange={(e) => setMax(e.target.value)}
                  error={max && parseRupees(max) === null ? 'Enter an amount' : undefined}
                />
              </>
            )}
          </div>
        )}
      </section>
      {q.isPending ? (
        <section className="split">
          <Loading label="Loading bills" />
          <Skeleton count={1} height={480} />
        </section>
      ) : !q.data ? (
        <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
      ) : (
        <section className="split">
          <div className="card ledger" aria-busy={q.isPlaceholderData}>
            {bills.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Bill</th>
                    <th className="c-date">Date and time</th>
                    <th>Table</th>
                    <th className="c-items">Items</th>
                    <th className="r">Total</th>
                    <th>Status</th>
                    <th className="r c-act">
                      <span className="sr">Open</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bills.map((b) => (
                    <tr key={b.id} className={b.id === selected ? 'on' : ''} onClick={() => pick(b.id)}>
                      <td>
                        <button
                          type="button"
                          className="mono"
                          aria-label={`Bill ${b.invoiceNumber}`}
                          aria-pressed={b.id === selected}
                        >
                          {b.invoiceNumber}
                        </button>
                        <small className="alt">{formatDateTime(b.issuedAt, timezone)}</small>
                      </td>
                      <td className="c-date soft">{formatDateTime(b.issuedAt, timezone)}</td>
                      <td>{b.tables.join('+')}</td>
                      <td className="c-items soft">
                        <span title={b.itemsText}>{b.itemsText}</span>
                      </td>
                      <td className="r mono">{formatPaise(b.totalPaise)}</td>
                      <td>
                        <Badge tone={b.status === 'void' ? 'occupied' : 'available'}>
                          {b.status === 'void' ? 'Void' : 'Issued'}
                        </Badge>
                      </td>
                      <td className="r c-act">
                        <Btn
                          small
                          aria-label={`View bill ${b.invoiceNumber}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setShown(b.id);
                          }}
                        >
                          View
                        </Btn>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty
                icon={ReceiptX}
                title={base ? 'No bills match' : 'No bills yet'}
                action={base ? <Btn onClick={clear}>Clear filters</Btn> : undefined}
              >
                {base
                  ? 'Try other dates or another search.'
                  : 'Bills appear here as soon as they are issued.'}
              </Empty>
            )}
            {bills.length > 0 && (
              <footer>
                <span>
                  Page {pages.length + 1} ·{' '}
                  {((status === 'all' ? c?.all : c?.[status]) ?? 0).toLocaleString('en-IN')} bills
                </span>
                <div>
                  <Btn
                    small
                    disabled={!pages.length || q.isFetching}
                    onClick={() => setPages(pages.slice(0, -1))}
                  >
                    Previous
                  </Btn>
                  <Btn
                    small
                    disabled={!q.data.nextCursor || q.isFetching}
                    onClick={() => setPages([...pages, q.data.nextCursor!])}
                  >
                    Next
                  </Btn>
                </div>
              </footer>
            )}
          </div>
          <Detail id={selected} onView={setShown} onPick={pick} />
        </section>
      )}
      {shown && <BillDialog id={shown} onClose={() => setShown(null)} />}
    </Page>
  );
}

function Detail({
  id,
  onView,
  onPick,
}: {
  id: string | null;
  onView: (id: string) => void;
  onPick: (id: string) => void;
}) {
  const { timezone, can } = useOutlet();
  const go = useNavigate();
  const q = useBill(id);
  const run = usePrintBill();
  const [voiding, setVoiding] = useState(false);
  const b = q.data;
  if (!id) return null;
  if (!b)
    return (
      <aside className="card detail">
        {q.isError ? (
          <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
        ) : (
          <>
            <Loading label="Loading the bill" />
            <Skeleton count={3} height={90} />
          </>
        )}
      </aside>
    );
  const mayVoid = can('bill.void') && b.status === 'issued' && (b.dayOpen || can('day.reopen'));
  return (
    <aside className="card detail" aria-label={`Bill ${b.invoiceNumber}`}>
      <header>
        <div>
          <h2 className="mono" style={{ fontSize: 16 }}>
            {b.invoiceNumber}
          </h2>
          <p>
            {b.tables.join('+')} · {formatDateTime(b.issuedAt, timezone)}
          </p>
        </div>
        <Badge tone={b.status === 'void' ? 'occupied' : 'available'}>
          {b.status === 'void' ? 'Void' : 'Issued'}
        </Badge>
      </header>
      {b.void && (
        <div className="note bad">
          <div>
            <b>Voided by {b.void.by.name}</b> at {formatDateTime(b.void.at, timezone)}: {b.void.reason}. Then{' '}
            {ACTIONS[b.void.action]}.
          </div>
        </div>
      )}
      {[
        b.replaces && { to: b.replaces, text: 'Replaces' },
        b.replacedBy && { to: b.replacedBy, text: 'Replaced by' },
      ].map(
        (x) =>
          x && (
            <button key={x.text} type="button" className="link" onClick={() => onPick(x.to.id)}>
              {x.text} {x.to.invoiceNumber}
            </button>
          ),
      )}
      <div>
        <h3 className="eyebrow">Items</h3>
        <div className="lines" style={{ margin: 0 }}>
          {b.lines.map((l) => (
            <div className="line" key={l.id} style={{ padding: '8px 0' }}>
              <div>
                <span>
                  {l.quantity} × {l.name}
                </span>
                <small>
                  {[l.option, ...l.addOns.map((a) => `+ ${a.name}`), l.token].filter(Boolean).join(' · ')}
                </small>
              </div>
              <span className="mono">{formatPaise(l.amountPaise)}</span>
            </div>
          ))}
        </div>
      </div>
      {(b.cancelled.length > 0 || b.removed.length > 0) && (
        <div>
          <h3 className="eyebrow">Cancelled, not billed</h3>
          {b.cancelled.map((x) => (
            <p className="muted" key={x.at + x.name}>
              {x.quantity} × {x.name}, {x.by}: {x.reason}
            </p>
          ))}
          {b.removed.map((x) => (
            <p className="muted" key={x.name}>
              {x.quantity} × {x.name}, taken off in the correction
            </p>
          ))}
        </div>
      )}
      <Totals b={b} />
      <dl className="kv">
        <div>
          <dt>Business day</dt>
          <dd>{formatBusinessDate(b.businessDate)}</dd>
        </div>
        <div>
          <dt>Waiter</dt>
          <dd>{b.waiters.join(', ')}</dd>
        </div>
        <div>
          <dt>Cashier</dt>
          <dd>{b.issuedBy.name}</dd>
        </div>
        <div>
          <dt>Printed</dt>
          <dd>{b.printCount === 0 ? 'Not yet' : b.printCount === 1 ? 'Once' : `${b.printCount} times`}</dd>
        </div>
      </dl>
      <div className="two">
        <Btn icon={Printer} busy={run.isPending} onClick={() => run.mutate(b)}>
          {b.printCount ? 'Duplicate' : 'Print bill'}
        </Btn>
        <Btn look="primary" icon={FileText} onClick={() => onView(b.id)}>
          View bill
        </Btn>
      </div>
      {mayVoid && (
        <Btn look="soft-danger" icon={ProhibitInset} onClick={() => setVoiding(true)}>
          Void bill
        </Btn>
      )}
      {can('bill.void') && b.status === 'issued' && !mayVoid && (
        <p className="muted">That day is closed, so only an admin can void this bill.</p>
      )}
      {voiding && (
        <VoidDialog
          bill={b}
          onClose={() => setVoiding(false)}
          onDone={(r) => {
            setVoiding(false);
            if (r.corrected) onPick(r.corrected.id);
            if (r.reopenedSessionId) void go('/');
          }}
        />
      )}
    </aside>
  );
}
