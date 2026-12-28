/** Dates are stored in UTC and shown in the outlet's timezone (§16). A business date is 'YYYY-MM-DD'. */
export type BusinessDate = string;
export type Period = 'day' | 'week' | 'month' | 'quarter' | 'year';

export function localDate(at: Date, timeZone: string): BusinessDate {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const parts = (d: BusinessDate) => d.split('-').map(Number) as [number, number, number];
const toUtc = (d: BusinessDate) => {
  const [y, m, day] = parts(d);
  return new Date(Date.UTC(y, m - 1, day));
};
const fromUtc = (d: Date): BusinessDate =>
  `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

export function addDays(d: BusinessDate, n: number): BusinessDate {
  const u = toUtc(d);
  u.setUTCDate(u.getUTCDate() + n);
  return fromUtc(u);
}
function monthStart(d: BusinessDate, addMonths = 0): BusinessDate {
  const [y, m] = parts(d);
  return fromUtc(new Date(Date.UTC(y, m - 1 + addMonths, 1)));
}

/** First year of the Indian financial year (April to March) that contains the date. */
export function financialYearStart(d: BusinessDate): number {
  const [y, m] = parts(d);
  return m >= 4 ? y : y - 1;
}
/** 2026-12-23 gives "26-27". */
export function financialYearLabel(d: BusinessDate): string {
  const y = financialYearStart(d);
  return `${pad(y % 100)}-${pad((y + 1) % 100)}`;
}

/** Inclusive range. Weeks start on Monday; quarters and years follow the financial year (§11). */
export function periodRange(period: Period, d: BusinessDate): { from: BusinessDate; to: BusinessDate } {
  switch (period) {
    case 'day':
      return { from: d, to: d };
    case 'week': {
      const from = addDays(d, -((toUtc(d).getUTCDay() + 6) % 7));
      return { from, to: addDays(from, 6) };
    }
    case 'month':
      return { from: monthStart(d), to: addDays(monthStart(d, 1), -1) };
    case 'quarter': {
      const [y, m] = parts(d);
      const from = fromUtc(new Date(Date.UTC(y, Math.floor((m - 1) / 3) * 3, 1)));
      return { from, to: addDays(monthStart(from, 3), -1) };
    }
    case 'year': {
      const y = financialYearStart(d);
      return { from: `${y}-04-01`, to: `${y + 1}-03-31` };
    }
  }
}

export function shiftPeriod(period: Period, d: BusinessDate, by: number): BusinessDate {
  const { from } = periodRange(period, d);
  if (period === 'day') return addDays(d, by);
  if (period === 'week') return addDays(from, 7 * by);
  return monthStart(from, by * { month: 1, quarter: 3, year: 12 }[period]);
}

export function eachDay(from: BusinessDate, to: BusinessDate): BusinessDate[] {
  const out: BusinessDate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export const formatDateTime = (iso: string | Date, timeZone: string): string =>
  new Date(iso).toLocaleString('en-IN', {
    timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
export const formatTime = (iso: string | Date, timeZone: string): string =>
  new Date(iso).toLocaleTimeString('en-IN', { timeZone, hour: 'numeric', minute: '2-digit' });
export const formatBusinessDate = (
  d: BusinessDate,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' },
): string => toUtc(d).toLocaleDateString('en-IN', { timeZone: 'UTC', ...options });
export function formatElapsed(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60_000));
  if (m < 1) return 'Just now';
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
}
/** A wait in words: "40 seconds", "12 minutes", "3 hours". Rounded up, so it is never too early. */
export function formatWait(seconds: number): string {
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  if (seconds < 60) return say(Math.ceil(seconds), 'second');
  if (seconds < 3600) return say(Math.ceil(seconds / 60), 'minute');
  return say(Math.ceil(seconds / 3600), 'hour');
}

/** 13 is "1 pm", and hours past midnight go on counting: 25 is "1 am". */
export const hourName = (hour: number): string => {
  const h = hour % 24;
  return `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
};
