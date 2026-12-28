import {
  CalendarCheck,
  CheckCircle,
  Clock,
  GitMerge,
  Plus,
  ProhibitInset,
  ShoppingBag,
  SquaresFour,
  Users,
  Wrench,
} from '@phosphor-icons/react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, formatBusinessDate, formatElapsed, formatPaise, type FloorTable } from '@ahvanam/shared';
import { Page } from '../../app/Page';
import { call, post } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { plural, useAction, useFloor, useNow } from '../../lib/hooks';
import { Badge, Btn, Dialog, Empty, Failed, I, Input, Loading, Skeleton, Stat } from '../../ui/kit';
import { toast } from '../../ui/toast';
import { hasCart } from './cart';
import { TAKEAWAY_CART } from '../takeaway/name';
import { DayButton } from './DayActions';
import { TablePanel } from './TablePanel';

export const STATE = {
  available: { label: 'Available', tone: 'available', icon: CheckCircle },
  occupied: { label: 'Occupied', tone: 'occupied', icon: Users },
  out_of_service: { label: 'Out of service', tone: 'reserved', icon: Wrench },
  inactive: { label: 'Inactive', tone: 'idle', icon: ProhibitInset },
} as const;
type State = keyof typeof STATE;

export function FloorPage() {
  const q = useFloor();
  const { can, id: outletId } = useOutlet();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<'all' | State>('all');
  const [open, setOpen] = useState<'add' | 'merge' | null>(null);
  const tables = q.data?.tables ?? [];
  const states: State[] = can('table.manage')
    ? ['available', 'occupied', 'out_of_service', 'inactive']
    : ['available', 'occupied'];
  const list = tables.filter((t) => filter === 'all' || t.state === filter);
  const picked = tables.find((t) => t.id === params.get('table'));
  const pick = (id: string | null) => setParams(id ? { table: id } : {}, { replace: !id });
  const day = q.data?.day;
  const toggle = (s: State) => setFilter(filter === s ? 'all' : s);

  const takeaway = can('takeaway.create') && (
    <Link className="btn primary" to="/takeaway">
      <I of={ShoppingBag} />
      {hasCart(outletId, TAKEAWAY_CART) ? 'Finish takeaway' : 'New takeaway'}
    </Link>
  );
  return (
    <Page
      title="Table Management"
      sub="See every table, take orders, merge parties and issue bills."
      actions={takeaway && <span className="counter-top">{takeaway}</span>}
    >
      {takeaway && <div className="counter-bar">{takeaway}</div>}
      {q.isPending ? (
        <>
          <Loading label="Loading tables" />
          <section className="stats">
            <Skeleton count={4} height={88} />
          </section>
          <section className="grid tables">
            <Skeleton count={8} height={244} />
          </section>
        </>
      ) : !q.data ? (
        <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
      ) : (
        <>
          {!day?.current ? (
            <section className="note">
              <I of={CalendarCheck} />
              <div>
                <b>The day is not open.</b>{' '}
                {can('day.manage')
                  ? 'Open it to start taking orders.'
                  : 'Ask a cashier or admin to open it. Orders cannot be sent until then.'}
              </div>
              {can('day.manage') && <DayButton what="open" day={day!} />}
            </section>
          ) : (
            day.current.overdue && (
              <section className="note" role="status">
                <I of={Clock} />
                <div>
                  <b>{formatBusinessDate(day.current.date)} was not closed.</b> Guests who are already seated
                  can be served and billed. New parties cannot start until the day is closed.{' '}
                  {!can('day.manage')
                    ? 'Ask a cashier or admin to close it.'
                    : tables.some((t) => t.session) && 'Bill or release the open tables first.'}
                </div>
                {can('day.manage') && <DayButton what="next" day={day} />}
              </section>
            )
          )}
          <section
            className="stats"
            aria-label="Tables by status"
            style={states.length < 4 ? { gridTemplateColumns: 'repeat(2, 1fr)' } : undefined}
          >
            {states.map((s) => (
              <Stat
                key={s}
                label={STATE[s].label}
                value={tables.filter((t) => t.state === s).length}
                icon={STATE[s].icon}
                tone={STATE[s].tone}
                on={filter === s}
                onClick={() => toggle(s)}
              />
            ))}
          </section>
          <section className="toolbar">
            <div className="pills" role="group" aria-label="Filter tables by status">
              {(['all', ...states] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  className="pill"
                  aria-pressed={filter === s}
                  onClick={() => setFilter(s)}
                >
                  {s === 'all' ? 'All tables' : STATE[s].label}
                </button>
              ))}
            </div>
            <div className="acts">
              {can('table.merge') && (
                <Btn look="oat" icon={GitMerge} disabled={tables.length < 2} onClick={() => setOpen('merge')}>
                  Merge tables
                </Btn>
              )}
              {can('table.manage') && (
                <Btn look="primary" icon={Plus} onClick={() => setOpen('add')}>
                  Add table
                </Btn>
              )}
            </div>
          </section>
          <section className="grid tables" aria-label="Tables">
            {list.map((t) => (
              <Card key={t.id} t={t} onOpen={() => pick(t.id)} />
            ))}
            {list.length === 0 && (
              <Empty
                icon={SquaresFour}
                title={tables.length ? 'No tables match' : 'No tables yet'}
                action={
                  tables.length ? (
                    <Btn onClick={() => setFilter('all')}>Show all tables</Btn>
                  ) : can('table.manage') ? (
                    <Btn look="primary" icon={Plus} onClick={() => setOpen('add')}>
                      Add the first table
                    </Btn>
                  ) : undefined
                }
              >
                {tables.length ? 'No table has this status right now.' : 'An admin sets up the tables once.'}
              </Empty>
            )}
          </section>
        </>
      )}
      {picked && <TablePanel key={picked.id} table={picked} day={day!} onClose={() => pick(null)} />}
      {open === 'add' && <TableForm existing={tables} onClose={() => setOpen(null)} />}
      {open === 'merge' && <Merge tables={tables} onClose={() => setOpen(null)} />}
    </Page>
  );
}

function Card({ t, onOpen }: { t: FloorTable; onOpen: () => void }) {
  const { id } = useOutlet();
  const now = useNow();
  const s = STATE[t.state];
  const unsent = hasCart(id, t.id);
  return (
    <button type="button" className={`card table-card tone-${t.state}`} onClick={onOpen}>
      <header>
        <div className="row">
          <h2>{t.label}</h2>
          <Badge tone={s.tone} dot>
            {s.label}
          </Badge>
        </div>
        <p>
          {plural(t.seats, 'seat')}
          {unsent && <b> · Unsent cart</b>}
        </p>
        {t.group && (
          <span className="tag" style={{ marginTop: 6 }}>
            <I of={GitMerge} />
            {t.group.label}
          </span>
        )}
      </header>
      <div className="stage" aria-hidden style={{ marginTop: 'auto' }}>
        <Plan seats={t.seats} />
      </div>
      <footer style={{ marginTop: 0 }}>
        <span className="meta">
          <I of={Clock} />
          {t.session ? formatElapsed(now - new Date(t.session.startedAt).getTime()) : '–'}
        </span>
        <span className="mono money">
          {t.session ? (
            <>
              <small className="muted">Est. </small>
              {formatPaise(t.session.estimatePaise)}
            </>
          ) : (
            '–'
          )}
        </span>
      </footer>
    </button>
  );
}

/** The table drawings from the approved design. */
function Plan({ seats }: { seats: number }) {
  const chair = (
    side: string,
    x: number,
    y: number,
    w: number,
    h: number,
    b?: [number, number, number, number],
  ) => (
    <g className={`ch ${side}`} key={`${side}${x}`}>
      <rect x={x} y={y} width={w} height={h} rx="3.5" />
      {b && <line x1={b[0]} y1={b[1]} x2={b[2]} y2={b[3]} />}
    </g>
  );
  if (seats <= 2)
    return (
      <svg viewBox="0 0 88 68" className="plan">
        {chair('l', 6, 24, 11, 20, [8.6, 28, 8.6, 40])}
        {chair('r', 71, 24, 11, 20, [79.4, 28, 79.4, 40])}
        <circle className="top" cx="44" cy="34" r="19" />
        <circle className="cloth" cx="44" cy="34" r="13" />
      </svg>
    );
  if (seats <= 4)
    return (
      <svg viewBox="0 0 92 70" className="plan">
        {chair('t', 35, 4, 22, 10, [39, 6.5, 53, 6.5])}
        {chair('b', 35, 56, 22, 10, [39, 63.5, 53, 63.5])}
        {chair('l', 10, 24, 10, 22, [12.5, 28, 12.5, 42])}
        {chair('r', 72, 24, 10, 22, [79.5, 28, 79.5, 42])}
        <rect className="top" x="25" y="18" width="42" height="34" rx="8" />
        <rect className="cloth" x="31" y="24" width="30" height="22" rx="4" />
      </svg>
    );
  return (
    <svg viewBox="0 0 116 70" className="plan">
      {[26, 49, 72].flatMap((x) => [chair('t', x, 4, 18, 10), chair('b', x, 56, 18, 10)])}
      {chair('l', 7, 24, 10, 22)}
      {chair('r', 99, 24, 10, 22)}
      <rect className="top" x="21" y="18" width="74" height="34" rx="8" />
      <rect className="cloth" x="27" y="24" width="62" height="22" rx="4" />
    </svg>
  );
}

export function TableForm({
  table,
  existing = [],
  onClose,
}: {
  table?: FloorTable;
  existing?: FloorTable[];
  onClose: () => void;
}) {
  const { path } = useOutlet();
  const next = Math.max(0, ...existing.map((t) => Number(/(\d+)$/.exec(t.label)?.[1] ?? 0))) + 1;
  const [label, setLabel] = useState(table?.label ?? `T${String(next).padStart(2, '0')}`);
  const [seats, setSeats] = useState(String(table?.seats ?? 4));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useAction(
    (body: unknown) =>
      call(api.table, `${path}/tables${table ? `/${table.id}` : ''}`, {
        method: table ? 'PATCH' : 'POST',
        body,
      }),
    {
      refresh: ['floor'],
      done: (r) => {
        onClose();
        toast(table ? `${r.label} was saved` : `${r.label} was added`);
      },
    },
  );
  return (
    <Dialog
      title={table ? `Edit ${table.label}` : 'Add a table'}
      sub={table ? 'Past bills keep the old name.' : 'It is ready for guests as soon as you save.'}
      size="sm"
      onClose={onClose}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const v = api.tableInput.safeParse({ label, seats: Number(seats) });
          if (v.success) return save.mutate(v.data);
          setErrors(
            Object.fromEntries<string>(
              v.error.issues.map((i) => [
                String(i.path[0]),
                i.path[0] === 'seats' ? 'Choose 1 to 50 seats' : i.message,
              ]),
            ),
          );
        }}
      >
        <div className="d-body">
          <Input
            label="Table name"
            maxLength={12}
            value={label}
            error={errors.label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <Input
            label="Seats"
            type="number"
            min={1}
            max={50}
            value={seats}
            error={errors.seats}
            onChange={(e) => setSeats(e.target.value)}
          />
        </div>
        <footer className="d-foot">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn type="submit" look="primary" busy={save.isPending}>
            {table ? 'Save table' : 'Add table'}
          </Btn>
        </footer>
      </form>
    </Dialog>
  );
}

function Merge({ tables, onClose }: { tables: FloorTable[]; onClose: () => void }) {
  const { path } = useOutlet();
  const [ids, setIds] = useState<string[]>([]);
  const usable = tables.filter((t) => t.state === 'available' || t.state === 'occupied');
  // Choosing one table of a group brings the rest of the group with it.
  const all = usable.filter((t) => ids.includes(t.id) || t.group?.tableIds.some((i) => ids.includes(i)));
  const parties = new Set(all.flatMap((t) => (t.session ? [t.session.id] : [])));
  const total = [...parties].reduce(
    (n, id) => n + (usable.find((t) => t.session?.id === id)?.session?.estimatePaise ?? 0),
    0,
  );
  const labels = all.map((t) => t.label).join('+');
  const run = useAction(() => post(api.ok, `${path}/tables/merge`, { tableIds: ids }), {
    refresh: ['floor', 'session', 'preview'],
    done: () => {
      onClose();
      toast(`${labels} are now one party`);
    },
  });
  return (
    <Dialog title="Merge tables" sub="The tables share one order and get one bill." onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run.mutate(undefined);
        }}
      >
        <div className="d-body">
          <div className="picks">
            {usable.map((t) => (
              <label className="pick" key={t.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(t.id)}
                  onChange={(e) => setIds(e.target.checked ? [...ids, t.id] : ids.filter((x) => x !== t.id))}
                />
                <span>
                  <b>{t.label}</b>
                  <small>
                    {plural(t.seats, 'seat')} · {t.group ? `in ${t.group.label}` : STATE[t.state].label}
                  </small>
                </span>
              </label>
            ))}
          </div>
          <p className="hint" aria-live="polite">
            {ids.length < 2
              ? 'Choose at least two tables.'
              : `${labels}: ${plural(
                  all.reduce((n, t) => n + t.seats, 0),
                  'seat',
                )}. ${parties.size > 1 ? `${parties.size} open orders become one, about ${formatPaise(total)} in all.` : parties.size ? `The open order of about ${formatPaise(total)} is shared.` : 'The first order starts one shared party.'}`}
          </p>
        </div>
        <footer className="d-foot">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn type="submit" look="primary" busy={run.isPending} disabled={ids.length < 2}>
            Merge tables
          </Btn>
        </footer>
      </form>
    </Dialog>
  );
}
