import { CaretLeft, CaretRight, ChartLineUp, Table as TableIcon, ChartBar } from '@phosphor-icons/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  api,
  financialYearLabel,
  formatBusinessDate,
  formatPaise,
  formatPaiseShort,
  hourName,
  localDate,
  periodRange,
  shiftPeriod,
  type Report,
  type TypeFigures,
} from '@ahvanam/shared';
import { Page } from '../../app/Page';
import { call } from '../../lib/api';
import { useAuth, useOutlet } from '../../lib/auth';
import { plural, useOutletQuery } from '../../lib/hooks';
import { useLook } from '../../lib/look';
import { Badge, Btn, Empty, Failed, IconBtn, Loading, Seg, Skeleton } from '../../ui/kit';

type Period = 'day' | 'week' | 'month' | 'quarter' | 'year';
const PERIODS: { value: Period; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'quarter', label: 'Quarter' },
  { value: 'year', label: 'Financial year' },
];
const BEFORE: Record<Period, string> = {
  day: 'the day before',
  week: 'the week before',
  month: 'the month before',
  quarter: 'the quarter before',
  year: 'the year before',
};
const short = { day: 'numeric', month: 'short' } as const;

function name(period: Period, date: string) {
  const { from, to } = periodRange(period, date);
  if (period === 'day')
    return formatBusinessDate(from, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  if (period === 'month') return formatBusinessDate(from, { month: 'long', year: 'numeric' });
  if (period === 'year') return `FY ${financialYearLabel(from)}`;
  return `${formatBusinessDate(from, short)} to ${formatBusinessDate(to, { ...short, year: 'numeric' })}`;
}

export function ReportsPage() {
  const { timezone, id, organizationId, organizationName, role } = useOutlet();
  const { me } = useAuth();
  const today = localDate(new Date(), timezone);
  const [period, setPeriod] = useState<Period>('week');
  const [date, setDate] = useState(today);
  const several =
    role === 'admin' && me!.outlets.filter((o) => o.organizationId === organizationId).length > 1;
  const [all, setAll] = useState(false);
  const combined = several && all;
  const query = `?period=${period}&date=${date}`;
  const one = useOutletQuery(api.report, ['report', period, date], `/reports${query}`, {
    enabled: !combined,
    keep: true,
  });
  const both = useQuery({
    queryKey: [id, 'report', 'all', period, date],
    queryFn: () => call(api.report, `/organizations/${organizationId}/reports${query}`),
    enabled: combined,
    placeholderData: keepPreviousData,
  });
  const q = combined ? both : one;
  const r = q.data;
  const { to } = periodRange(period, date);
  return (
    <Page
      title="Statistics & Analytics"
      sub="Billed sales, bills and dishes, counted from issued bills only."
      badge={combined && <Badge tone="oat">All outlets</Badge>}
    >
      <section className="toolbar" aria-label="Period">
        <div className="row" style={{ flexWrap: 'wrap', gap: 10, minWidth: 0 }}>
          <Seg label="Period" value={period} options={PERIODS} onChange={setPeriod} />
          <div className="row" style={{ gap: 4 }}>
            <IconBtn
              icon={CaretLeft}
              label="Earlier"
              onClick={() => setDate(shiftPeriod(period, date, -1))}
            />
            <b style={{ minWidth: 128, textAlign: 'center' }} aria-live="polite">
              {name(period, date)}
            </b>
            <IconBtn
              icon={CaretRight}
              label="Later"
              disabled={to >= today}
              onClick={() => setDate(shiftPeriod(period, date, 1))}
            />
          </div>
          {date !== today && (
            <Btn small look="quiet" onClick={() => setDate(today)}>
              Back to now
            </Btn>
          )}
        </div>
        {several && (
          <Seg
            label="Outlets"
            value={all ? 'all' : 'one'}
            options={[
              { value: 'one', label: 'This outlet' },
              { value: 'all', label: `All of ${organizationName}` },
            ]}
            onChange={(v) => setAll(v === 'all')}
          />
        )}
      </section>
      {r ? (
        <div
          style={{ display: 'grid', gap: 24, opacity: q.isPlaceholderData ? 0.5 : 1 }}
          aria-busy={q.isPlaceholderData}
        >
          <Figures r={r} vs={BEFORE[period]} current={to >= today} />
          <Charts r={r} period={period} today={today} linked={!combined} />
        </div>
      ) : q.isError ? (
        <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
      ) : (
        <>
          <Loading label="Loading the figures" />
          <section className="kpis">
            <Skeleton count={6} height={112} />
          </section>
          <section className="charts">
            <div className="sk chart revenue" style={{ height: 340 }} />
            <div className="sk chart volume" style={{ height: 340 }} />
          </section>
        </>
      )}
    </Page>
  );
}

function Figures({ r, vs, current }: { r: Report; vs: string; current: boolean }) {
  const m = r.metrics;
  const change = (now: number, before: number) => {
    if (!before || current) return null; // half a week against a whole one would mislead
    const p = ((now - before) / before) * 100;
    return (
      <span title={`Compared with ${vs}`}>
        <Badge tone={p >= 0 ? 'available' : 'occupied'}>
          {p >= 0 ? '+' : '−'}
          {Math.abs(p).toFixed(1)}%
        </Badge>
      </span>
    );
  };
  const cards: [string, string, string, ReactNode?][] = [
    [
      'Billed sales',
      formatPaise(m.billedPaise),
      `${formatPaise(r.previous.billedPaise)} ${vs}`,
      change(m.billedPaise, r.previous.billedPaise),
    ],
    ['Before GST', formatPaise(m.netPaise), 'Value of what was sold'],
    ['GST collected', formatPaise(m.gstPaise), 'CGST and SGST'],
    [
      'Bills',
      m.billCount.toLocaleString('en-IN'),
      `${r.previous.billCount.toLocaleString('en-IN')} ${vs}`,
      change(m.billCount, r.previous.billCount),
    ],
    ['Average bill', formatPaise(m.averagePaise), 'Including GST'],
    [
      'Cancelled and void',
      formatPaise(m.cancelledPaise + m.voidedPaise),
      `${plural(m.cancelledItems, 'item')} · ${plural(m.voidedBills, 'void bill')}`,
    ],
  ];
  return (
    <section className="kpis" aria-label="Main figures">
      {cards.map(([label, value, note, badge]) => (
        <article key={label} className="card kpi">
          <div className="row between">
            <span className="label">{label}</span>
            {badge}
          </div>
          <strong className="num mono">{value}</strong>
          <small className="muted">{note}</small>
        </article>
      ))}
    </section>
  );
}

function Panel({
  id,
  title,
  sub,
  head,
  rows,
  empty,
  nothing = 'No bills in this period',
  children,
}: {
  id: string;
  title: string;
  sub: string;
  head: [string, string];
  rows: [ReactNode, string][];
  empty: boolean;
  nothing?: string;
  children: ReactNode;
}) {
  const [table, setTable] = useState(false);
  return (
    <article className={`card chart ${id}`}>
      <header>
        <div>
          <h2>{title}</h2>
          <p>{sub}</p>
        </div>
        {!empty && (
          <Btn
            small
            look="quiet"
            icon={table ? ChartBar : TableIcon}
            aria-label={`Show ${title} as a ${table ? 'chart' : 'table'}`}
            onClick={() => setTable(!table)}
          >
            {table ? 'Chart' : 'Table'}
          </Btn>
        )}
      </header>
      <div className="plot">
        {empty ? (
          <Empty icon={ChartLineUp} title={nothing} />
        ) : table ? (
          <div className="t-wrap" tabIndex={0} role="region" aria-label={`${title}, table`}>
            <table className="mini">
              <thead>
                <tr>
                  <th scope="col">{head[0]}</th>
                  <th scope="col">{head[1]}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([a, b], i) => (
                  <tr key={i}>
                    <td>{a}</td>
                    <td className="mono">{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          children
        )}
      </div>
    </article>
  );
}

interface TipProps {
  active?: boolean;
  payload?: readonly { payload?: unknown }[];
  text: (d: never) => [string, string];
}
function Tip({ active, payload, text }: TipProps) {
  const d = payload?.[0]?.payload;
  if (!active || !d) return null;
  const [value, label] = text(d as never);
  return (
    <div className="tip on" style={{ position: 'static' }}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

type Hour = Report['takeaway']['hours'][number];
const hourSpan = (h: number) => `${hourName(h)} to ${hourName(h + 1)}`;

function Dishes({ items }: { items: Report['topItems'] }) {
  const most = Math.max(1, ...items.map((i) => i.quantity));
  return (
    <div className="hbars">
      {items.slice(0, 5).map((i) => (
        <div className="hbar" key={i.id} title={`${i.name}: ${plural(i.quantity, 'plate')}`}>
          <span className="hname" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {i.name}
          </span>
          <span className="htrack">
            <span className="mark hfill" style={{ width: `${(i.quantity / most) * 100}%` }} />
          </span>
          <b>{i.quantity}</b>
        </div>
      ))}
    </div>
  );
}

/** Dine-in and takeaway side by side. Together they are always the figures at the top of the page. */
function ByType({ r }: { r: Report }) {
  const { dineIn, takeaway } = r.byType;
  const m = r.metrics;
  const share = (bp: number) => `${(bp / 100).toFixed(1)}%`;
  const rows: [string, (f: TypeFigures) => string, string][] = [
    ['Bills', (f) => f.billCount.toLocaleString('en-IN'), m.billCount.toLocaleString('en-IN')],
    ['Billed sales', (f) => formatPaise(f.billedPaise), formatPaise(m.billedPaise)],
    ['Before GST', (f) => formatPaise(f.netPaise), formatPaise(m.netPaise)],
    ['GST', (f) => formatPaise(f.gstPaise), formatPaise(m.gstPaise)],
    ['Average bill', (f) => formatPaise(f.averagePaise), formatPaise(m.averagePaise)],
    ['Share of sales', (f) => share(f.shareBp), share(dineIn.shareBp + takeaway.shareBp)],
    [
      'Void, not counted',
      (f) => `${f.voidedBills.toLocaleString('en-IN')} · ${formatPaise(f.voidedPaise)}`,
      `${m.voidedBills.toLocaleString('en-IN')} · ${formatPaise(m.voidedPaise)}`,
    ],
  ];
  return (
    <article className="card chart whole">
      <header>
        <div>
          <h2>Dine-in and Takeaway</h2>
          <p>Sales include GST. Void bills are shown apart and are in no other figure.</p>
        </div>
      </header>
      <div className="t-wrap" tabIndex={0} role="region" aria-label="Dine-in and takeaway, table">
        <table className="mini by-type">
          <thead>
            <tr>
              <th scope="col">
                <span className="sr">Figure</span>
              </th>
              <th scope="col">Dine-in</th>
              <th scope="col">Takeaway</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, of, total]) => (
              <tr key={label}>
                <td>{label}</td>
                <td className="mono">{of(dineIn)}</td>
                <td className="mono">{of(takeaway)}</td>
                <td className="mono">
                  <b>{total}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}

function Charts({ r, period, today, linked }: { r: Report; period: Period; today: string; linked: boolean }) {
  const { motion } = useLook();
  const calm = !motion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const none = r.metrics.billCount === 0;
  const by = { day: 'by hour', week: 'by day', month: 'by day', quarter: 'by week', year: 'by month' }[
    period
  ];
  type Point = Report['trend'][number];
  // Days still to come are left empty. A line at zero would look like no sales.
  const past = r.trend.filter((t) => period === 'day' || t.key <= today);
  const line = r.trend.map((t) => (past.includes(t) ? t : { ...t, billedPaise: null }));
  const axis = { tickLine: false, axisLine: false, tick: { className: 'tick' } } as const;
  // Quiet hours between busy ones are shown as empty, so the gaps are real.
  const used = r.takeaway.hours.map((h) => h.hour);
  const first = Math.min(...used);
  const hours: Hour[] = used.length
    ? Array.from(
        { length: Math.max(...used) - first + 1 },
        (_, i) =>
          r.takeaway.hours.find((h) => h.hour === first + i) ?? {
            hour: first + i,
            billCount: 0,
            billedPaise: 0,
          },
      )
    : [];
  // Four colours are proven easy to tell apart. More categories are folded into the last one.
  const cats =
    r.categories.length > 4
      ? [
          ...r.categories.slice(0, 3),
          { name: 'All others', amountPaise: r.categories.slice(3).reduce((n, c) => n + c.amountPaise, 0) },
        ]
      : r.categories;
  const total = r.categories.reduce((n, c) => n + c.amountPaise, 0);
  return (
    <section className="charts">
      <Panel
        id="revenue"
        title="Billed Sales"
        sub={`Including GST, ${by}`}
        head={['When', 'Billed']}
        empty={none}
        rows={past.map((t) => [t.title, formatPaise(t.billedPaise)])}
      >
        <ResponsiveContainer width="100%" height={250}>
          <AreaChart data={line} margin={{ top: 16, right: 16, bottom: 0, left: 0 }} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis dataKey="label" {...axis} minTickGap={16} />
            <YAxis {...axis} width={56} tickFormatter={(v: number) => formatPaiseShort(v)} />
            <Tooltip
              cursor={{ stroke: 'var(--soft)', strokeOpacity: 0.45 }}
              content={<Tip text={(d: Point) => [formatPaise(d.billedPaise), d.title]} />}
            />
            <Area
              type="monotone"
              dataKey="billedPaise"
              stroke="var(--c1)"
              strokeWidth={2}
              fill="var(--c1)"
              fillOpacity={0.1}
              dot={
                r.trend.length < 14
                  ? { r: 4, fill: 'var(--c1)', stroke: 'var(--card)', strokeWidth: 2, fillOpacity: 1 }
                  : false
              }
              activeDot={{ r: 6, fill: 'var(--c1)', stroke: 'var(--card)', strokeWidth: 2 }}
              isAnimationActive={!calm}
            />
          </AreaChart>
        </ResponsiveContainer>
      </Panel>
      <Panel
        id="volume"
        title="Number of Bills"
        sub={`Issued bills, ${by}`}
        head={['When', 'Bills']}
        empty={none}
        rows={past.map((t) => [t.title, String(t.billCount)])}
      >
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={r.trend} margin={{ top: 16, right: 4, bottom: 0, left: 0 }} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis dataKey="label" {...axis} minTickGap={12} />
            <YAxis {...axis} width={36} allowDecimals={false} />
            <Tooltip
              cursor={{ fill: 'var(--tint)' }}
              content={<Tip text={(d: Point) => [plural(d.billCount, 'bill'), d.title]} />}
            />
            <Bar
              dataKey="billCount"
              fill="var(--c1)"
              maxBarSize={24}
              radius={[4, 4, 0, 0]}
              isAnimationActive={!calm}
            />
          </BarChart>
        </ResponsiveContainer>
      </Panel>
      <Panel
        id="top"
        title="Top-Selling Dishes"
        sub="Plates billed"
        head={['Dish', 'Plates']}
        empty={none}
        rows={r.topItems.map((i) => [i.name, String(i.quantity)])}
      >
        <Dishes items={r.topItems} />
      </Panel>
      <Panel
        id="cats"
        title="Category Sales"
        sub="Before GST"
        head={['Category', 'Sales']}
        empty={none}
        rows={r.categories.map((c) => [c.name, formatPaise(c.amountPaise)])}
      >
        <div className="donut">
          <div className="ring" style={{ height: 176 }}>
            <PieChart width={176} height={176} accessibilityLayer>
              <Tooltip
                content={
                  <Tip text={(d: Report['categories'][number]) => [formatPaise(d.amountPaise), d.name]} />
                }
              />
              <Pie
                data={cats}
                dataKey="amountPaise"
                nameKey="name"
                innerRadius={56}
                outerRadius={84}
                startAngle={90}
                endAngle={-270}
                stroke="var(--card)"
                strokeWidth={2}
                isAnimationActive={!calm}
              >
                {cats.map((c, i) => (
                  <Cell key={c.name} fill={`var(--c${i + 1})`} />
                ))}
              </Pie>
            </PieChart>
            <div>
              <b>{formatPaiseShort(total)}</b>
              <span>before GST</span>
            </div>
          </div>
          <ul>
            {cats.map((c, i) => (
              <li key={c.name}>
                <i className={`s${i + 1}`} />
                {c.name} <b>{total ? Math.round((c.amountPaise / total) * 100) : 0}%</b>
              </li>
            ))}
          </ul>
        </div>
      </Panel>
      {linked && (
        <article className="card chart">
          <header>
            <div>
              <h2>Check the Bills</h2>
              <p>Every figure here comes from issued bills</p>
            </div>
          </header>
          <p>
            {plural(r.metrics.billCount, 'bill')} from {formatBusinessDate(r.from, short)} to{' '}
            {formatBusinessDate(r.to, short)}. Void bills stay in history but are left out of sales. Past
            bills keep the names and prices they were issued with.
          </p>
          <div>
            <Link className="btn ghost" to={`/orders?from=${r.from}&to=${r.to}`}>
              See these bills
            </Link>
          </div>
        </article>
      )}
      <ByType r={r} />
      <Panel
        id="half away-top"
        title="Top Takeaway Dishes"
        sub="Plates billed as takeaway"
        head={['Dish', 'Plates']}
        empty={!r.byType.takeaway.billCount}
        nothing="No takeaway bills in this period"
        rows={r.takeaway.topItems.map((i) => [i.name, String(i.quantity)])}
      >
        <Dishes items={r.takeaway.topItems} />
      </Panel>
      <Panel
        id="half away-hours"
        title="Busy Takeaway Hours"
        sub="Takeaway bills by the hour they were made"
        head={['Hour', 'Bills']}
        empty={!r.byType.takeaway.billCount}
        nothing="No takeaway bills in this period"
        rows={r.takeaway.hours.map((h) => [hourSpan(h.hour), String(h.billCount)])}
      >
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={hours} margin={{ top: 16, right: 4, bottom: 0, left: 0 }} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis dataKey="hour" tickFormatter={hourName} {...axis} minTickGap={12} />
            <YAxis {...axis} width={36} allowDecimals={false} />
            <Tooltip
              cursor={{ fill: 'var(--tint)' }}
              content={
                <Tip
                  text={(d: Hour) => [
                    plural(d.billCount, 'bill'),
                    `${hourSpan(d.hour)}, ${formatPaise(d.billedPaise)}`,
                  ]}
                />
              }
            />
            <Bar
              dataKey="billCount"
              fill="var(--c1)"
              maxBarSize={24}
              radius={[4, 4, 0, 0]}
              isAnimationActive={!calm}
            />
          </BarChart>
        </ResponsiveContainer>
      </Panel>
    </section>
  );
}
