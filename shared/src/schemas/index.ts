/**
 * API contracts (§15). Requests are strict, so unknown fields are rejected. Responses are parsed too,
 * which makes every response an explicit field allow-list. OpenAPI is generated from these.
 */
import { z } from 'zod';
import { PERMISSIONS, ROLES } from '../permissions/index.js';
import {
  businessDate,
  email,
  fssai,
  gstin,
  httpsUrl,
  objectId,
  optionalText,
  otpCode,
  paise,
  quantity,
  reason,
  tableLabel,
  text,
} from '../validation/index.js';

const iso = z.string();
const id = z.string();
const actor = z.object({ id, name: z.string() });
export const roleSchema = z.enum(ROLES);

export const errorBody = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
    requestId: z.string(),
  }),
});
export const ok = z.object({ ok: z.literal(true) });

/* ---------- authentication ---------- */
export const otpRequest = z.strictObject({ email });
export const otpRequested = z.object({ resendInSeconds: z.number() });
export const otpVerify = z.strictObject({ email, code: otpCode });
export const accessToken = z.object({ accessToken: z.string(), expiresInSeconds: z.number() });
export const me = z.object({
  user: z.object({ id, email: z.string(), name: z.string() }),
  outlets: z.array(
    z.object({
      id,
      name: z.string(),
      code: z.string(),
      slug: z.string(),
      timezone: z.string(),
      organizationId: id,
      organizationName: z.string(),
      role: roleSchema,
      permissions: z.array(z.enum(PERMISSIONS)),
    }),
  ),
});
export type Me = z.infer<typeof me>;
export type OutletAccess = Me['outlets'][number];

/* ---------- outlets ---------- */
export const outletDetails = z.strictObject({
  name: text(60, 'Name'),
  address: text(240, 'Address'),
  phone: optionalText(20),
});
export const taxSettings = z.strictObject({
  legalName: text(100, 'Legal name'),
  address: text(240, 'Address'),
  gstin,
  fssai,
  scheme: z.literal('gst_regular'),
  priceMode: z.enum(['inclusive', 'exclusive']),
  roundToRupee: z.boolean(),
  invoicePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,3}$/, 'Use 1 to 3 letters or numbers'),
});
export const taxRate = z.strictObject({
  rateBp: z
    .number()
    .int()
    .min(0)
    .max(4000)
    .refine((v) => v % 2 === 0, 'The rate must split evenly into CGST and SGST'),
  effectiveFrom: businessDate,
});
export const branding = z.strictObject({
  logoUrl: z.string().max(2000).nullable(),
  coverUrl: z.string().max(2000).nullable(),
});
export const outlet = z.object({
  id,
  organizationId: id,
  organizationName: z.string(),
  name: z.string(),
  code: z.string(),
  slug: z.string(),
  timezone: z.string(),
  address: z.string(),
  phone: z.string(),
  branding: z.object({ logoUrl: z.string().nullable(), coverUrl: z.string().nullable() }),
  tax: z.object({
    legalName: z.string(),
    address: z.string(),
    gstin: z.string(),
    fssai: z.string(),
    scheme: z.literal('gst_regular').nullable(),
    priceMode: z.enum(['inclusive', 'exclusive']).nullable(),
    roundToRupee: z.boolean(),
    invoicePrefix: z.string(),
    rates: z.array(z.object({ rateBp: z.number(), effectiveFrom: z.string() })),
  }),
  billingReady: z.boolean(),
  billingMissing: z.array(z.string()),
  publicMenuUrl: z.string(),
});
export type Outlet = z.infer<typeof outlet>;

/* ---------- staff ---------- */
const outletIds = z.array(objectId).max(100);
const needsOutlet = (v: { role: string; outletIds: string[] }) =>
  v.role === 'admin' || v.outletIds.length > 0;
const outletMessage = { path: ['outletIds'], message: 'Choose at least one outlet' };
export const inviteStaff = z
  .strictObject({ name: text(50, 'Name'), email, role: roleSchema, outletIds })
  .refine(needsOutlet, outletMessage);
export const updateStaff = z
  .strictObject({ name: text(50, 'Name'), role: roleSchema, outletIds })
  .refine(needsOutlet, outletMessage);
export const staffMember = z.object({
  id,
  userId: id,
  name: z.string(),
  email: z.string(),
  role: roleSchema,
  status: z.enum(['invited', 'active', 'deactivated']),
  outletIds: z.array(id),
  inviteEmail: z.enum(['pending', 'sent', 'failed', 'blocked']).nullable(),
  isYou: z.boolean(),
});
export const staffList = z.object({ staff: z.array(staffMember) });
export type StaffMember = z.infer<typeof staffMember>;

/* ---------- menu ---------- */
export const DIETS = ['veg', 'non_veg', 'egg'] as const;
export const ITEM_STATES = ['visible', 'hidden', 'archived'] as const;
const names = (max: number) => z.strictObject({ en: text(max, 'Name'), te: optionalText(max) });
const words = z.object({ en: z.string(), te: z.string() });
export const categoryInput = z.strictObject({ name: names(40) });
export const categoryOrder = z.strictObject({ ids: z.array(objectId).max(200) });
const optionInput = z.strictObject({ id: objectId.optional(), name: names(40), pricePaise: paise });
export const itemInput = z
  .strictObject({
    name: names(80),
    description: z.strictObject({ en: optionalText(240), te: optionalText(240) }),
    categoryId: objectId,
    diet: z.enum(DIETS),
    imageUrl: z.string().max(2000).nullable(),
    displayOrder: z.number().int().min(0).max(9999).default(0),
    /** null: one price. Otherwise a required choice, such as a portion or a flavour. */
    choiceLabel: names(30).nullable(),
    pricePaise: paise.nullable(),
    options: z.array(optionInput).max(20),
    addOns: z.array(optionInput).max(30),
  })
  .superRefine((v, ctx) => {
    if (v.choiceLabel) {
      if (v.options.length < 2)
        ctx.addIssue({ code: 'custom', path: ['options'], message: 'Add at least two choices' });
    } else {
      if (v.pricePaise === null)
        ctx.addIssue({ code: 'custom', path: ['pricePaise'], message: 'Enter a price' });
      if (v.options.length)
        ctx.addIssue({ code: 'custom', path: ['options'], message: 'Name the choice, for example Portion' });
    }
    for (const key of ['options', 'addOns'] as const) {
      const seen = new Set<string>();
      v[key].forEach((o, i) => {
        const k = o.name.en.toLowerCase();
        if (seen.has(k))
          ctx.addIssue({ code: 'custom', path: [key, i, 'name', 'en'], message: 'Used twice' });
        seen.add(k);
      });
    }
  });
export type ItemInput = z.infer<typeof itemInput>;
export const itemState = z.strictObject({ state: z.enum(ITEM_STATES) });
export const category = z.object({ id, name: words, order: z.number(), itemCount: z.number() });
export const menuItem = z.object({
  id,
  categoryId: id,
  name: words,
  description: words,
  diet: z.enum(DIETS),
  imageUrl: z.string().nullable(),
  displayOrder: z.number(),
  state: z.enum(ITEM_STATES),
  choiceLabel: words.nullable(),
  pricePaise: z.number().nullable(),
  options: z.array(z.object({ id, name: words, pricePaise: z.number() })),
  addOns: z.array(z.object({ id, name: words, pricePaise: z.number() })),
});
export const menu = z.object({ categories: z.array(category), items: z.array(menuItem) });
export type Menu = z.infer<typeof menu>;
export type MenuItem = z.infer<typeof menuItem>;
export type Category = z.infer<typeof category>;
export const imageFromUrl = z.strictObject({ url: httpsUrl });
export const image = z.object({ url: z.string(), width: z.number(), height: z.number() });
export const copyMenu = z.strictObject({ fromOutletId: objectId });
export const copyResult = z.object({ categories: z.number(), items: z.number(), skipped: z.number() });
export const importMenu = z.strictObject({ csv: z.string().min(1).max(1_000_000), dryRun: z.boolean() });
export const importResult = z.object({
  dryRun: z.boolean(),
  rows: z.array(
    z.object({
      action: z.enum(['create', 'update', 'unchanged']),
      category: z.string(),
      name: z.string(),
      telugu: z.string(),
      diet: z.string(),
      prices: z.array(z.object({ name: z.string(), pricePaise: z.number() })),
      addOns: z.array(z.object({ name: z.string(), pricePaise: z.number() })),
    }),
  ),
  problems: z.array(z.object({ line: z.number(), message: z.string() })),
  counts: z.object({ create: z.number(), update: z.number(), unchanged: z.number() }),
});
export type ImportResult = z.infer<typeof importResult>;
export const publicMenu = z.object({
  outlet: z.object({
    name: z.string(),
    address: z.string(),
    phone: z.string(),
    logoUrl: z.string().nullable(),
    coverUrl: z.string().nullable(),
  }),
  categories: z.array(z.object({ id, name: words })),
  items: z.array(menuItem.omit({ state: true, displayOrder: true })),
});
export type PublicMenu = z.infer<typeof publicMenu>;

/* ---------- business day ---------- */
export const day = z.object({
  id,
  date: z.string(),
  status: z.enum(['open', 'closed']),
  openedAt: iso,
  openedBy: actor,
  closedAt: iso.nullable(),
  closedBy: actor.nullable(),
  closedLate: z.boolean(),
  overdue: z.boolean(),
});
export type Day = z.infer<typeof day>;
export const dayState = z.object({ today: z.string(), current: day.nullable(), latest: day.nullable() });
export const dayAction = z.object({ day, alreadyDone: z.boolean() });
export const dayList = z.object({ days: z.array(day) });
export const withReason = z.strictObject({ reason });

/* ---------- tables, sessions, orders ---------- */
export const tableInput = z.strictObject({ label: tableLabel, seats: z.number().int().min(1).max(50) });
export const TABLE_STATUSES = ['active', 'out_of_service', 'inactive'] as const;
export const tableStatus = z.strictObject({ status: z.enum(TABLE_STATUSES) });
export const table = z.object({ id, label: z.string(), seats: z.number(), status: z.enum(TABLE_STATUSES) });
export const mergeTables = z.strictObject({
  tableIds: z
    .array(objectId)
    .min(2, 'Select at least two tables')
    .max(30)
    .refine((v) => new Set(v).size === v.length, 'A table is listed twice'),
});
export const floorTable = z.object({
  id,
  label: z.string(),
  seats: z.number(),
  state: z.enum(['available', 'occupied', 'out_of_service', 'inactive']),
  group: z.object({ label: z.string(), tableIds: z.array(id) }).nullable(),
  session: z
    .object({
      id,
      version: z.number(),
      startedAt: iso,
      estimatePaise: z.number(),
      itemCount: z.number(),
      ticketCount: z.number(),
    })
    .nullable(),
});
export type FloorTable = z.infer<typeof floorTable>;
export const floor = z.object({ serverTime: iso, day: dayState, tables: z.array(floorTable) });
export type Floor = z.infer<typeof floor>;

export const cartLine = z.strictObject({
  itemId: objectId,
  optionId: objectId.nullable(),
  addOnIds: z
    .array(objectId)
    .max(30)
    .refine((v) => new Set(v).size === v.length, 'An add-on is listed twice'),
  quantity,
});
export const submitTicket = z.strictObject({
  /** The party the waiter was serving, or null for a new party. */
  expectedSessionId: objectId.nullable(),
  lines: z.array(cartLine).min(1, 'The cart is empty').max(60),
});
export type SubmitTicket = z.infer<typeof submitTicket>;
const pricedName = z.object({ name: z.string(), pricePaise: z.number() });
export const ticketLine = z.object({
  id,
  name: z.string(),
  option: z.string().nullable(),
  diet: z.enum(DIETS),
  unitPricePaise: z.number(),
  addOns: z.array(pricedName),
  quantity: z.number(),
  cancelledQuantity: z.number(),
  cancellations: z.array(z.object({ quantity: z.number(), reason: z.string(), by: actor, at: iso })),
});
export const ticket = z.object({
  id,
  token: z.string(),
  servingTable: z.object({ id, label: z.string() }),
  waiter: actor,
  submittedAt: iso,
  lines: z.array(ticketLine),
});
export type Ticket = z.infer<typeof ticket>;
export const session = z.object({
  id,
  number: z.number(),
  version: z.number(),
  status: z.enum(['open', 'closed', 'cancelled', 'merged']),
  startedAt: iso,
  tables: z.array(z.object({ id, label: z.string() })),
  tickets: z.array(ticket),
  estimatePaise: z.number(),
  itemCount: z.number(),
});
export type Session = z.infer<typeof session>;
export const ticketResult = z.object({ ticket, sessionId: id, replayed: z.boolean() });
export const cancelLine = z.strictObject({
  quantity,
  reason,
  expectedVersion: z.number().int(),
});
export const expectedVersion = z.strictObject({ expectedVersion: z.number().int() });

/* ---------- billing ---------- */
const totals = {
  subtotalPaise: z.number(),
  taxablePaise: z.number(),
  cgstPaise: z.number(),
  sgstPaise: z.number(),
  roundOffPaise: z.number(),
  totalPaise: z.number(),
};
const billLine = z.object({
  id,
  token: z.string(),
  servingTable: z.string(),
  name: z.string(),
  option: z.string().nullable(),
  addOns: z.array(pricedName),
  unitPricePaise: z.number(),
  quantity: z.number(),
  amountPaise: z.number(),
});
export const billPreview = z.object({
  version: z.number(),
  tables: z.array(z.string()),
  lines: z.array(billLine),
  rateBp: z.number(),
  priceMode: z.enum(['inclusive', 'exclusive']),
  ...totals,
});
export type BillPreview = z.infer<typeof billPreview>;
export const bill = z.object({
  id,
  invoiceNumber: z.string(),
  status: z.enum(['issued', 'void']),
  issuedAt: iso,
  issuedBy: actor,
  businessDate: z.string(),
  dayOpen: z.boolean(),
  tables: z.array(z.string()),
  tokens: z.array(z.string()),
  waiters: z.array(z.string()),
  startedAt: iso,
  seller: z.object({
    outletName: z.string(),
    legalName: z.string(),
    address: z.string(),
    gstin: z.string(),
    fssai: z.string(),
  }),
  sacCode: z.string(),
  rateBp: z.number(),
  priceMode: z.enum(['inclusive', 'exclusive']),
  lines: z.array(billLine),
  cancelled: z.array(
    z.object({
      token: z.string(),
      name: z.string(),
      quantity: z.number(),
      reason: z.string(),
      by: z.string(),
      at: iso,
    }),
  ),
  removed: z.array(z.object({ name: z.string(), quantity: z.number() })),
  ...totals,
  printCount: z.number(),
  void: z
    .object({
      reason: z.string(),
      by: actor,
      at: iso,
      action: z.enum(['reopen', 'correct', 'void_only']),
    })
    .nullable(),
  replaces: z.object({ id, invoiceNumber: z.string() }).nullable(),
  replacedBy: z.object({ id, invoiceNumber: z.string() }).nullable(),
});
export type Bill = z.infer<typeof bill>;
export const voidBill = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('reopen'), reason }),
  z.strictObject({ action: z.literal('void_only'), reason }),
  z.strictObject({
    action: z.literal('correct'),
    reason,
    removals: z
      .array(z.strictObject({ lineId: objectId, quantity }))
      .min(1, 'Choose what to remove')
      .max(500),
  }),
]);
export type VoidBill = z.infer<typeof voidBill>;
export const voidResult = z.object({
  bill,
  corrected: bill.nullable(),
  reopenedSessionId: id.nullable(),
});
export const printResult = z.object({ duplicate: z.boolean(), printCount: z.number() });
const moneyQuery = z.coerce.number().int().min(0).max(1e12);
export const billQuery = z.strictObject({
  q: z.string().trim().max(60).optional(),
  from: businessDate.optional(),
  to: businessDate.optional(),
  status: z.enum(['issued', 'void']).optional(),
  minPaise: moneyQuery.optional(),
  maxPaise: moneyQuery.optional(),
  cursor: z.string().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});
export const billSummary = z.object({
  id,
  invoiceNumber: z.string(),
  status: z.enum(['issued', 'void']),
  issuedAt: iso,
  tables: z.array(z.string()),
  itemsText: z.string(),
  hasCancelled: z.boolean(),
  issuedBy: z.string(),
  totalPaise: z.number(),
});
export type BillSummary = z.infer<typeof billSummary>;
export const billList = z.object({
  bills: z.array(billSummary),
  nextCursor: z.string().nullable(),
  counts: z.object({ all: z.number(), issued: z.number(), void: z.number(), withCancelled: z.number() }),
});

/* ---------- reports ---------- */
export const reportQuery = z.strictObject({
  period: z.enum(['day', 'week', 'month', 'quarter', 'year']),
  date: businessDate,
});
export const metrics = z.object({
  billedPaise: z.number(),
  netPaise: z.number(),
  gstPaise: z.number(),
  billCount: z.number(),
  averagePaise: z.number(),
  cancelledItems: z.number(),
  cancelledPaise: z.number(),
  voidedBills: z.number(),
  voidedPaise: z.number(),
});
export type Metrics = z.infer<typeof metrics>;
export const report = z.object({
  from: z.string(),
  to: z.string(),
  metrics,
  previous: z.object({ from: z.string(), to: z.string(), billedPaise: z.number(), billCount: z.number() }),
  trend: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      title: z.string(),
      billedPaise: z.number(),
      billCount: z.number(),
    }),
  ),
  topItems: z.array(z.object({ name: z.string(), quantity: z.number() })),
  categories: z.array(z.object({ name: z.string(), amountPaise: z.number() })),
});
export type Report = z.infer<typeof report>;

/* ---------- real time ---------- */
export const EVENT_TYPES = [
  'day.outlet.opened',
  'day.outlet.closed',
  'table.session.updated',
  'order.ticket.submitted',
  'order.item.cancelled',
  'billing.bill.issued',
  'billing.bill.voided',
  'menu.item.changed',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export interface LiveEvent {
  id: string;
  type: EventType;
  outletId: string;
  entityId: string;
  version: number;
  at: string;
}
