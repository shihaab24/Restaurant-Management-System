import type { z } from 'zod';
import {
  addDays,
  eachDay,
  formatBusinessDate,
  hourName,
  periodRange,
  shiftPeriod,
  type Report,
  type api,
} from '@ahvanam/shared';
import { categorySales, reportFigures, salesBy, takeawayFigures, type Scope } from './report.repository.js';

type Point = Report['trend'][number];
type Sale = { key: string; billedPaise: number; billCount: number };
const point = (key: string, label: string, title: string, sales: Sale[]): Point => ({
  key,
  label,
  title,
  billedPaise: sales.reduce((n, s) => n + s.billedPaise, 0),
  billCount: sales.reduce((n, s) => n + s.billCount, 0),
});

/** A day is drawn by hour, a week or month by day, a quarter by week and a year by month. */
async function trend(
  s: Scope,
  period: z.output<typeof api.reportQuery>['period'],
  from: string,
  to: string,
  timezone: string,
): Promise<Point[]> {
  const sales = await salesBy(s, from, to, period === 'day' ? 'hour' : 'date', timezone);
  if (period === 'day') {
    // A business day can run past midnight, so hours count on from its date.
    const at = (k: string) => (k.slice(0, 10) > from ? 24 : 0) + Number(k.slice(11));
    const hours = sales.map((x) => at(x.key));
    const first = Math.min(11, ...hours);
    const last = Math.max(22, ...hours);
    return Array.from({ length: last - first + 1 }, (_, i) => first + i).map((h) =>
      point(
        String(h),
        hourName(h),
        `${hourName(h)} to ${hourName(h + 1)}`,
        sales.filter((x) => at(x.key) === h),
      ),
    );
  }
  if (period === 'week' || period === 'month')
    return eachDay(from, to).map((d) =>
      point(
        d,
        formatBusinessDate(d, period === 'week' ? { weekday: 'short' } : { day: 'numeric' }),
        formatBusinessDate(d, { weekday: 'long', day: 'numeric', month: 'short' }),
        sales.filter((x) => x.key === d),
      ),
    );
  const buckets: { from: string; to: string }[] = [];
  for (let d = from; d <= to;) {
    const end = periodRange(period === 'quarter' ? 'week' : 'month', d).to;
    buckets.push({ from: d, to: end < to ? end : to });
    d = addDays(end, 1);
  }
  const short: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
  return buckets.map((b) =>
    point(
      b.from,
      formatBusinessDate(b.from, period === 'quarter' ? short : { month: 'short' }),
      period === 'quarter'
        ? `${formatBusinessDate(b.from, short)} to ${formatBusinessDate(b.to, short)}`
        : formatBusinessDate(b.from, { month: 'long', year: 'numeric' }),
      sales.filter((x) => x.key >= b.from && x.key <= b.to),
    ),
  );
}

export async function buildReport(
  s: Scope,
  q: z.output<typeof api.reportQuery>,
  timezone: string,
): Promise<Report> {
  const { from, to } = periodRange(q.period, q.date);
  const before = periodRange(q.period, shiftPeriod(q.period, q.date, -1));
  const [now, previous, points, categories, takeaway] = await Promise.all([
    reportFigures(s, from, to),
    reportFigures(s, before.from, before.to),
    trend(s, q.period, from, to, timezone),
    categorySales(s, from, to),
    takeawayFigures(s, from, to, timezone),
  ]);
  return {
    from,
    to,
    metrics: now.metrics,
    byType: now.byType,
    takeaway,
    previous: { ...before, billedPaise: previous.metrics.billedPaise, billCount: previous.metrics.billCount },
    trend: points,
    topItems: now.topItems,
    categories: categories.map((c) => ({ ...c, name: c.name || 'Other' })),
  };
}
