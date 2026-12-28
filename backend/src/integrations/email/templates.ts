import {
  formatBusinessDate,
  formatDateTime,
  formatPaise,
  formatRate,
  hourName,
  type Metrics,
  type Report,
  type TypeFigures,
} from '@ahvanam/shared';

export interface TemplateData {
  'staff-invite': { name: string; role: string; organization: string; loginUrl: string };
  'role-changed': { name: string; role: string; organization: string };
  'access-revoked': { name: string; organization: string };
  'access-restored': { name: string; organization: string; loginUrl: string };
  'bill-voided': {
    invoiceNumber: string;
    outlet: string;
    /** Missing on emails that were waiting when this was added. */
    order?: string;
    total: string;
    by: string;
    reason: string;
    outcome: string;
  };
  'day-overdue': { outlet: string; date: string; openTables: number; floorUrl: string };
  'daily-summary': {
    outlet: string;
    timezone: string;
    date: string;
    metrics: Metrics;
    openedAt: string;
    openedBy: string;
    closedAt: string;
    closedBy: string;
    closedLate: boolean;
    topItems: { name: string; quantity: number }[];
    /** Missing on emails that were waiting when takeaway was added. */
    byType?: Report['byType'];
    takeaway?: Report['takeaway'];
  };
}
export type TemplateName = keyof TemplateData;
export interface Mail {
  subject: string;
  text: string;
  html: string;
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const typeRows = (name: string, f: TypeFigures): [string, string][] => [
  [`${name}: billed sales`, `${formatPaise(f.billedPaise)} (${formatRate(f.shareBp)} of sales)`],
  [`${name}: net sales`, formatPaise(f.netPaise)],
  [`${name}: GST`, formatPaise(f.gstPaise)],
  [`${name}: bills`, `${f.billCount}, average ${formatPaise(f.averagePaise)}`],
  [`${name}: voided bills`, `${f.voidedBills} (${formatPaise(f.voidedPaise)})`],
];
function takeawayRows({ topItems, hours }: Report['takeaway']): [string, string][] {
  const busiest = [...hours].sort((a, b) => b.billCount - a.billCount || a.hour - b.hour).slice(0, 3);
  return [
    ...topItems.map((t, i): [string, string] => [`Takeaway item ${i + 1}`, `${t.name} × ${t.quantity}`]),
    ...(busiest.length
      ? [
          [
            'Takeaway busy hours',
            busiest.map((h) => `${hourName(h.hour)} to ${hourName(h.hour + 1)} (${h.billCount})`).join(', '),
          ] as [string, string],
        ]
      : []),
  ];
}
interface Content {
  subject: string;
  heading: string;
  paragraphs: string[];
  code?: string;
  rows?: [string, string][];
  button?: { label: string; url: string };
}
/** The one shared layout. Every value is escaped here, so a template cannot forget to. */
function layout(c: Content): Mail {
  const p = c.paragraphs.map((x) => `<p style="margin:0 0 14px">${esc(x)}</p>`).join('');
  const code = c.code
    ? `<p style="margin:8px 0 22px;font:600 34px/44px Menlo,Consolas,monospace;letter-spacing:8px;color:#0C3C45">${esc(c.code)}</p>`
    : '';
  const rows = c.rows
    ? `<table role="presentation" width="100%" style="border-collapse:collapse;margin:6px 0 18px">${c.rows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:9px 0;border-bottom:1px solid #E1EBE9;color:#4B6165">${esc(k)}</td><td align="right" style="padding:9px 0;border-bottom:1px solid #E1EBE9;font-weight:600">${esc(v)}</td></tr>`,
        )
        .join('')}</table>`
    : '';
  const button = c.button
    ? `<p style="margin:20px 0 6px"><a href="${esc(c.button.url)}" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#0C3C45;color:#fff;text-decoration:none;font-weight:600">${esc(c.button.label)}</a></p>`
    : '';
  return {
    subject: c.subject,
    text: [
      c.heading,
      ...c.paragraphs,
      ...(c.code ? [c.code] : []),
      ...(c.rows ?? []).map(([k, v]) => `${k}: ${v}`),
      ...(c.button ? [`${c.button.label}: ${c.button.url}`] : []),
      'Ahvanam',
    ].join('\n\n'),
    html: `<!doctype html><html lang="en"><body style="margin:0;background:#EAF1F0;font:400 15px/23px Helvetica,Arial,sans-serif;color:#14262A"><table role="presentation" width="100%"><tr><td align="center" style="padding:28px 14px"><table role="presentation" width="100%" style="max-width:520px;background:#fff;border:1px solid #CFDEDC;border-radius:20px"><tr><td style="padding:22px 28px;background:#0C3C45;border-radius:20px 20px 0 0;color:#F6CD73;font-weight:600;font-size:18px">AHVANAM</td></tr><tr><td style="padding:28px"><h1 style="margin:0 0 14px;font-size:21px;line-height:28px;color:#0C3C45">${esc(c.heading)}</h1>${p}${code}${rows}${button}</td></tr></table></td></tr></table></body></html>`,
  };
}

const templates: { [K in TemplateName]: (d: TemplateData[K]) => Content } = {
  'staff-invite': (d) => ({
    subject: `You have been added to ${d.organization}`,
    heading: `Welcome, ${d.name}`,
    paragraphs: [
      `You have been added to ${d.organization} as ${d.role}.`,
      'Sign in with this email address. You will get a 6-digit code each time you use a new device, so there is no password to remember.',
    ],
    button: { label: 'Sign in', url: d.loginUrl },
  }),
  'role-changed': (d) => ({
    subject: `Your role at ${d.organization} has changed`,
    heading: `Hello, ${d.name}`,
    paragraphs: [`Your role at ${d.organization} is now ${d.role}. The change is already active.`],
  }),
  'access-revoked': (d) => ({
    subject: `Your access to ${d.organization} has ended`,
    heading: `Hello, ${d.name}`,
    paragraphs: [
      `Your access to ${d.organization} has been turned off. Speak to your manager if this is unexpected.`,
    ],
  }),
  'access-restored': (d) => ({
    subject: `Your access to ${d.organization} is back`,
    heading: `Welcome back, ${d.name}`,
    paragraphs: [`Your access to ${d.organization} has been restored.`],
    button: { label: 'Sign in', url: d.loginUrl },
  }),
  'bill-voided': (d) => ({
    subject: `Bill ${d.invoiceNumber} was voided`,
    heading: `Bill ${d.invoiceNumber} was voided`,
    paragraphs: ['The bill keeps its number and stays in the history.'],
    rows: [
      ['Outlet', d.outlet],
      ...(d.order ? [['Order', d.order] as [string, string]] : []),
      ['Bill total', d.total],
      ['Voided by', d.by],
      ['Reason', d.reason],
      ['What happened next', d.outcome],
    ],
  }),
  'day-overdue': (d) => ({
    subject: `${d.outlet}: ${formatBusinessDate(d.date)} was not closed`,
    heading: `${formatBusinessDate(d.date)} is still open`,
    paragraphs: [
      `The business day at ${d.outlet} was not closed. New parties cannot be seated until it is.`,
      d.openTables
        ? `${d.openTables === 1 ? '1 table still has' : `${d.openTables} tables or groups still have`} an open order. Bill or release ${d.openTables === 1 ? 'it' : 'them'}, then close the day.`
        : 'No table has an open order, so the day can be closed now.',
    ],
    button: { label: 'Open the tables screen', url: d.floorUrl },
  }),
  'daily-summary': (d) => ({
    subject: `${d.outlet}: summary for ${formatBusinessDate(d.date)}`,
    heading: `${d.outlet}, ${formatBusinessDate(d.date)}`,
    paragraphs: [
      'These are billed figures. The system does not track how or whether bills were paid.',
      ...(d.closedLate ? ['This day was closed late.'] : []),
    ],
    rows: [
      ['Billed sales', formatPaise(d.metrics.billedPaise)],
      ['Net sales', formatPaise(d.metrics.netPaise)],
      ['GST', formatPaise(d.metrics.gstPaise)],
      ['Bills', String(d.metrics.billCount)],
      ['Average bill', formatPaise(d.metrics.averagePaise)],
      ['Cancelled items', `${d.metrics.cancelledItems} (${formatPaise(d.metrics.cancelledPaise)})`],
      ['Voided bills', `${d.metrics.voidedBills} (${formatPaise(d.metrics.voidedPaise)})`],
      ['Opened', `${formatDateTime(d.openedAt, d.timezone)}, ${d.openedBy}`],
      ['Closed', `${formatDateTime(d.closedAt, d.timezone)}, ${d.closedBy}`],
      ...d.topItems.map((t, i): [string, string] => [`Top item ${i + 1}`, `${t.name} × ${t.quantity}`]),
      ...(d.byType
        ? [...typeRows('Dine-in', d.byType.dineIn), ...typeRows('Takeaway', d.byType.takeaway)]
        : []),
      ...(d.takeaway ? takeawayRows(d.takeaway) : []),
    ],
  }),
};

export const renderTemplate = <K extends TemplateName>(name: K, data: TemplateData[K]): Mail =>
  layout((templates[name] as (d: TemplateData[K]) => Content)(data));

export const renderOtp = (name: string, code: string): Mail =>
  layout({
    subject: 'Your Ahvanam sign-in code',
    heading: `Hello, ${name}`,
    paragraphs: [
      'Use this code to sign in. It works once and expires in 5 minutes.',
      'If you did not ask for it, you can ignore this email.',
    ],
    code,
  });
