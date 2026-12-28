import {
  CheckCircle,
  FileText,
  Printer,
  ProhibitInset,
  ReceiptX,
  Receipt as Paper,
  SlidersHorizontal,
  X,
} from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import {
  addDays,
  api,
  businessDate,
  formatBusinessDate,
  formatDateTime,
  formatPaise,
  localDate,
  orderLabel,
  orderTypeOf,
  parseRupees,
  type OrderType,
} from '@ahvanam/shared';
import { Page } from '../../app/Page';
import { useOutlet } from '../../lib/auth';
import { useDebounced, useFloor, useOutletQuery } from '../../lib/hooks';
import { SuggestBox } from '../../ui/suggest';
import { Badge, Btn, Empty, Failed, I, Input, Loading, Skeleton, Stat } from '../../ui/kit';
import { Totals } from '../floor/BillReview';
import { BillDialog, StartAgain, useBill, usePrintBill } from './BillDialog';
import { VoidDialog } from './VoidDialog';

const ACTIONS = {
  reopen: 'the table was reopened',
  restart: 'the order was started again',
  correct: 'a corrected bill was issued',
  void_only: 'no sale',
};
interface Filters {
  q: string;
  /** One table, exactly. The link in a table's window sets it. */
  table: string;
  dates: string;
  from: string;
  to: string;
  status: 'all' | 'issued' | 'void';
  type: 'all' | OrderType;
  min: string;
  max: string;
}
const NO_FILTERS: Filters = {
  q: '',
  table: '',
  dates: 'all',
  from: '',
  to: '',
  status: 'all',
  type: 'all',
  min: '',
  max: '',
};
/** Reads the page address. Anything that cannot be understood is left out. */
export function readFilters(p: URLSearchParams): Filters {
  const day = (k: string) => (businessDate.safeParse(p.get(k)).success ? p.get(k)! : '');
  const [from, to] = [day('from'), day('to')];
  const status = p.get('status');
  const type = p.get('type');
  const dates = p.get('dates') ?? '';
  return {
    q: p.get('q')?.slice(0, 60) ?? '',
    table: p.get('table')?.slice(0, 12) ?? '',
    dates: from || to ? 'custom' : ['today', '7d', '30d'].includes(dates) ? dates : 'all',
    from,
    to,
    status: status === 'issued' || status === 'void' ? status : 'all',
    type: type === 'takeaway' ? 'TAKEAWAY' : type === 'dine-in' ? 'DINE_IN' : 'all',
    min: p.get('min') ?? '',
    max: p.get('max') ?? '',
  };
}
export function writeFilters(f: Filters): URLSearchParams {
  const p = new URLSearchParams();
  const put = (k: string, v: string) => v && p.set(k, v);
  put('q', f.q.trim());
  put('table', f.table);
  if (f.dates === 'custom') {
    put('from', f.from);
    put('to', f.to);
  } else if (f.dates !== 'all') p.set('dates', f.dates);
  if (f.status !== 'all') p.set('status', f.status);
  if (f.type !== 'all') p.set('type', f.type === 'TAKEAWAY' ? 'takeaway' : 'dine-in');
  put('min', f.min.trim());
  put('max', f.max.trim());
  return p;
}
/** Wide screens show the details beside the list. Narrower ones open the bill itself. */
const wide = () => window.matchMedia('(min-width: 1241px)').matches;

export function HistoryPage() {
  const { timezone } = useOutlet();
  const [params, setParams] = useSearchParams();
  const at = useLocation();
  const today = localDate(new Date(), timezone);
  /** The filters live in the page address, so a refresh, Back and a shared link all keep them. */
  const floor = useFloor();
  const [f, setF] = useState(() => readFilters(params));
  const change = (x: Partial<Filters>) => setF({ ...f, ...x });
  const [more, setMore] = useState(!!(f.min || f.max));
  const [pages, setPages] = useState<string[]>([]);
  const [shown, setShown] = useState<string | null>(null);
  const picked = params.get('bill');

  const inAddress = writeFilters(readFilters(params)).toString();
  const [last, setLast] = useState(inAddress);
  if (last !== inAddress) {
    setLast(inAddress);
    // A link or Back brought new filters. What this page wrote itself is already on the screen.
    if (!(at.state as { own?: boolean } | null)?.own) setF(readFilters(params));
  }
  const text = useDebounced(f.q);
  const settled = writeFilters({ ...f, q: text }).toString();
  useEffect(() => {
    setParams(
      (now) => {
        const next = new URLSearchParams(settled);
        const bill = now.get('bill');
        if (bill) next.set('bill', bill);
        return next;
      },
      { replace: true, state: { own: true } },
    );
    // Only a change of the filters may rewrite the address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);

  const wrongWay = f.dates === 'custom' && !!f.from && !!f.to && f.from > f.to;
  const range =
    f.dates === 'today'
      ? [today, today]
      : f.dates === '7d'
        ? [addDays(today, -6), today]
        : f.dates === '30d'
          ? [addDays(today, -29), today]
          : f.dates === 'custom' && !wrongWay
            ? [f.from, f.to]
            : ['', ''];
  const filter = new URLSearchParams();
  const put = (k: string, v: string | number | null | undefined) =>
    v !== null && v !== undefined && v !== '' && filter.set(k, String(v));
  put('q', f.q.trim());
  put('table', f.table);
  put('from', range[0]);
  put('to', range[1]);
  put('status', f.status === 'all' ? null : f.status);
  put('orderType', f.type === 'all' ? null : f.type);
  put('minPaise', parseRupees(f.min));
  put('maxPaise', parseRupees(f.max));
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
  const bills = wrongWay ? [] : (q.data?.bills ?? []);
  const selected = picked ?? bills[0]?.id ?? null;
  const pick = (id: string) => {
    setParams(
      (now) => {
        const next = new URLSearchParams(now);
        next.set('bill', id);
        return next;
      },
      { replace: true, state: { own: true } },
    );
    if (!wide()) setShown(id);
  };
  const filtered = writeFilters(f).size > 0;
  const clear = () => {
    setF(NO_FILTERS);
    setMore(false);
  };
  const status = f.status;
  const setStatus = (status: Filters['status']) => change({ status });
  const word = f.q.trim().toLowerCase();
  const suggestions = [
    ...(floor.data?.tables ?? [])
      .filter((t) => t.label.toLowerCase().includes(word))
      .slice(0, 4)
      .map((t) => ({
        id: t.id,
        label: `Table ${t.label}`,
        note: 'Only its bills',
        pick: () => change({ q: '', table: t.label }),
      })),
    ...(settled.includes('q=') ? bills : [])
      .filter((b) => b.invoiceNumber.toLowerCase().includes(word))
      .slice(0, 4)
      .map((b) => ({
        id: b.id,
        label: b.invoiceNumber,
        note: `${orderLabel(b)} · ${formatPaise(b.totalPaise)}`,
        pick: () => pick(b.id),
      })),
  ];
  const c = q.data?.counts;
  return (
    <Page title="Order History" sub="Find any bill, see what was ordered, print it again or void it.">
      <section className="stats three" aria-label="Bills in this search">
        <Stat
          label="All Bills"
          value={c?.all}
          icon={Paper}
          tone="oat"
          on={status === 'all'}
          onClick={() => setStatus('all')}
        />
        <Stat
          label="Issued"
          value={c?.issued}
          icon={CheckCircle}
          tone="available"
          on={status === 'issued'}
          onClick={() => setStatus('issued')}
        />
        <Stat
          label="Void"
          value={c?.void}
          icon={ProhibitInset}
          tone="occupied"
          on={status === 'void'}
          onClick={() => setStatus('void')}
        />
      </section>
      <section className="card filters">
        <SuggestBox
          label="Search bills"
          placeholder="Bill number, order token, table, takeaway or staff name"
          value={f.q}
          onChange={(q) => change({ q })}
          suggestions={suggestions}
        />
        <select
          aria-label="Dates"
          value={f.dates}
          onChange={(e) =>
            change(
              e.target.value === 'custom'
                ? { dates: 'custom', from: addDays(today, -6), to: today }
                : { dates: e.target.value, from: '', to: '' },
            )
          }
        >
          <option value="all">All dates</option>
          <option value="today">Today</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="custom">Choose dates</option>
        </select>
        <select
          aria-label="Order type"
          value={f.type}
          onChange={(e) => change({ type: e.target.value as Filters['type'] })}
        >
          <option value="all">All orders</option>
          <option value="DINE_IN">Dine-in</option>
          <option value="TAKEAWAY">Takeaway</option>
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
        {filtered && (
          <Btn look="quiet" icon={X} onClick={clear}>
            Clear all filters
          </Btn>
        )}
        {f.table && (
          <p className="tag" style={{ flexBasis: '100%', justifySelf: 'start' }}>
            Only bills of table {f.table}
            <button
              type="button"
              className="x"
              aria-label="Show every table"
              onClick={() => change({ table: '' })}
            >
              <I of={X} />
            </button>
          </p>
        )}
        {(f.dates === 'custom' || more) && (
          <div
            className="two"
            style={{ flexBasis: '100%', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}
          >
            {f.dates === 'custom' && (
              <>
                <Input
                  label="From"
                  type="date"
                  value={f.from}
                  onChange={(e) => change({ from: e.target.value })}
                  error={wrongWay ? 'The From date is after the To date' : undefined}
                />
                <Input label="To" type="date" value={f.to} onChange={(e) => change({ to: e.target.value })} />
              </>
            )}
            {more && (
              <>
                <Input
                  label="At least (₹)"
                  className="mono"
                  inputMode="decimal"
                  value={f.min}
                  onChange={(e) => change({ min: e.target.value })}
                  error={f.min && parseRupees(f.min) === null ? 'Enter an amount' : undefined}
                />
                <Input
                  label="At most (₹)"
                  className="mono"
                  inputMode="decimal"
                  value={f.max}
                  onChange={(e) => change({ max: e.target.value })}
                  error={f.max && parseRupees(f.max) === null ? 'Enter an amount' : undefined}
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
                    <th className="c-state">Status</th>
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
                      <td>
                        {orderTypeOf(b) === 'TAKEAWAY' ? (
                          <Badge tone="oat">{orderLabel(b)}</Badge>
                        ) : (
                          b.tables.join('+')
                        )}
                      </td>
                      <td className="c-items soft">
                        <span title={b.itemsText}>{b.itemsText}</span>
                      </td>
                      <td className="r mono">
                        {formatPaise(b.totalPaise)}
                        {/* A phone has no room for the Status column, but a void bill must stand out. */}
                        {b.status === 'void' && (
                          <span className="void-narrow">
                            <Badge tone="occupied">Void</Badge>
                          </span>
                        )}
                      </td>
                      <td className="c-state">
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
                title={wrongWay ? 'Check the dates' : base ? 'No bills match' : 'No bills yet'}
                action={filtered ? <Btn onClick={clear}>Clear all filters</Btn> : undefined}
              >
                {wrongWay
                  ? 'The From date is after the To date. Swap them to see bills.'
                  : base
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
            {orderLabel(b)} · {formatDateTime(b.issuedAt, timezone)}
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
          <dt>{orderTypeOf(b) === 'TAKEAWAY' ? 'Taken by' : 'Waiter'}</dt>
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
      <StartAgain b={b} />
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
