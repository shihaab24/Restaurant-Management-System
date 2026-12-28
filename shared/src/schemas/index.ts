/**
 * API contracts (§15). Requests are strict, so unknown fields are rejected. Responses are parsed too,
 * which makes every response an explicit field allow-list. OpenAPI is generated from these.
 */
import { z } from 'zod';
import { ORDER_TYPES } from '../orders.js';
import { PERMISSIONS, ROLES } from '../permissions/index.js';
import {
  businessDate,
  email,
  fssai,
  GST_RATES_BP,
  gstin,
  httpsUrl,
  pictureAddress,
  MAX_LINK,
  nameKey,
  objectId,
  optionalPhone,
  optionalText,
  otpCode,
  paise,
  postalAddress,
  properName,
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
export const emailStatus = z.object({ emailWorking: z.boolean() });
export const otpRequested = emailStatus.extend({ resendInSeconds: z.number() });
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
/** The version the screen was showing. A save is refused when someone else has saved since then. */
const seenVersion = z.number().int().min(0).optional();
const GOOGLE_LINK =
  /^https:\/\/(((www|maps|search|local)\.)?google\.(com|co\.in)|maps\.app\.goo\.gl|goo\.gl|g\.page|g\.co)([/?]|$)/i;
const googleLink = z.union([
  z.literal(''),
  httpsUrl.refine((v) => GOOGLE_LINK.test(v), 'Use the review link that Google gives you'),
]);
const pageOn = (site: RegExp, name: string) =>
  z.union([
    z.literal(''),
    httpsUrl.refine((v) => site.test(v), `Use the link of your ${name} page, starting with https://`),
  ]);
const instagramLink = pageOn(/^https:\/\/(www\.)?instagram\.com\/[\w.]/i, 'Instagram');
const facebookLink = pageOn(/^https:\/\/(((www|m|web)\.)?facebook\.com|fb\.com|fb\.me)\/[\w.]/i, 'Facebook');
/** A picture kept by this system, as the upload answered it. */
const storedPhoto = z.string().max(MAX_LINK).nullable();
/** A picture on another website, shown straight from there. */
export const photoLink = z.string().transform(pictureAddress).pipe(httpsUrl).nullable().default(null);
export const outletDetails = z.strictObject({
  name: properName(60, 'Name'),
  address: postalAddress,
  phone: optionalPhone,
  /** Where guests can leave a Google review (§9). Empty hides the button. */
  reviewUrl: googleLink.default(''),
  /** The restaurant's own pages. Empty hides the button, and a save without them leaves them as they are. */
  instagramUrl: instagramLink.optional(),
  facebookUrl: facebookLink.optional(),
  expectedVersion: seenVersion,
});
export const taxSettings = z.strictObject({
  legalName: properName(100, 'Legal name'),
  address: postalAddress,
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
  expectedVersion: seenVersion,
});
export const taxRate = z.strictObject({
  rateBp: z.number({ error: 'Enter a GST rate' }).refine((v) => GST_RATES_BP.some((x) => x === v), {
    message: `Choose a GST rate: ${GST_RATES_BP.map((x) => `${x / 100}%`).join(', ')}`,
  }),
  effectiveFrom: businessDate,
  /** Needed when a rate already starts on that date. */
  replace: z.boolean().default(false),
});
export const taxRateRemoval = z.strictObject({ effectiveFrom: businessDate });
export const branding = z.strictObject({
  logoUrl: storedPhoto,
  coverUrl: storedPhoto,
  logoLink: photoLink,
  coverLink: photoLink,
  expectedVersion: seenVersion,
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
  reviewUrl: z.string(),
  instagramUrl: z.string(),
  facebookUrl: z.string(),
  version: z.number(),
  branding: z.object({
    logoUrl: z.string().nullable(),
    coverUrl: z.string().nullable(),
    logoLink: z.string().nullable(),
    coverLink: z.string().nullable(),
  }),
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
/** Only for someone who has not signed in yet. */
export const inviteEmail = z.strictObject({ email });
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
  /** Signed in on at least one device right now. */
  signedIn: z.boolean(),
  /** Has signed in at least once, so the email address is settled. */
  joined: z.boolean(),
});
export const staffList = z.object({ staff: z.array(staffMember) });
export type StaffMember = z.infer<typeof staffMember>;

/* ---------- emails that did not arrive ---------- */
export const failedEmails = z.object({
  emails: z.array(z.object({ id, about: z.string(), to: z.string(), at: iso })),
});
export type FailedEmail = z.infer<typeof failedEmails>['emails'][number];

/* ---------- menu ---------- */
/** Egg counts as non-veg. Dishes saved as 'egg' before that decision are read as non-veg. */
export const DIETS = ['veg', 'non_veg'] as const;
export type Diet = (typeof DIETS)[number];
export const dietOf = (stored: string): Diet => (stored === 'veg' ? 'veg' : 'non_veg');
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
    imageUrl: storedPhoto,
    imageLink: photoLink,
    displayOrder: z.number().int().min(0).max(9999).default(0),
    /** null: one price. Otherwise a required choice, such as a portion or a flavour. */
    choiceLabel: names(30).nullable(),
    pricePaise: paise.nullable(),
    options: z.array(optionInput).max(20),
    addOns: z.array(optionInput).max(30),
    expectedVersion: seenVersion,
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
        const k = nameKey(o.name.en);
        if (seen.has(k))
          ctx.addIssue({ code: 'custom', path: [key, i, 'name', 'en'], message: 'Used twice' });
        seen.add(k);
      });
    }
  });
export type ItemInput = z.infer<typeof itemInput>;
export const itemState = z.strictObject({ state: z.enum(ITEM_STATES) });
export const category = z.object({
  id,
  name: words,
  order: z.number(),
  itemCount: z.number(),
  archivedCount: z.number(),
});
export const menuItem = z.object({
  id,
  categoryId: id,
  name: words,
  description: words,
  diet: z.enum(DIETS),
  imageUrl: z.string().nullable(),
  imageLink: z.string().nullable(),
  displayOrder: z.number(),
  version: z.number(),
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
export const image = z.object({ url: z.string(), width: z.number(), height: z.number() });
export const copyMenu = z.strictObject({ fromOutletId: objectId });
export const copyResult = z.object({
  categories: z.number(),
  items: z.number(),
  skipped: z.number(),
  archived: z.number(),
});
/** Room for several hundred dishes with long photo links and Telugu text. */
export const MAX_MENU_FILE = 3_000_000;
export const importMenu = z.strictObject({ csv: z.string().min(1).max(MAX_MENU_FILE), dryRun: z.boolean() });
export const importResult = z.object({
  dryRun: z.boolean(),
  rows: z.array(
    z.object({
      action: z.enum(['create', 'update', 'unchanged']),
      /** The dish it matches is archived, and stays archived. */
      archived: z.boolean(),
      category: z.string(),
      name: z.string(),
      telugu: z.string(),
      diet: z.string(),
      /** What the dish will show after the import: an upload first, then a link. */
      photo: z.string().nullable(),
      prices: z.array(z.object({ name: z.string(), pricePaise: z.number() })),
      addOns: z.array(z.object({ name: z.string(), pricePaise: z.number() })),
    }),
  ),
  problems: z.array(z.object({ line: z.number(), message: z.string() })),
  /** Worth knowing before saving, but no reason to refuse the file. */
  notes: z.array(z.string()),
  counts: z.object({ create: z.number(), update: z.number(), unchanged: z.number() }),
});
export type ImportResult = z.infer<typeof importResult>;
/** Dishes such as "Soup", "Soup (1/2)" and "Soup (2/4)" that are really portions of one dish. */
export const portionGroups = z.object({
  groups: z.array(
    z.object({
      itemId: id,
      name: z.string(),
      category: z.string(),
      portions: z.array(
        z.object({ itemId: id, name: z.string(), label: z.string(), pricePaise: z.number() }),
      ),
    }),
  ),
});
export type PortionGroups = z.infer<typeof portionGroups>;
export const joinPortions = z.strictObject({ itemIds: z.array(objectId).min(1, 'Choose a dish').max(300) });
export const joinResult = z.object({ dishes: z.number(), archived: z.number() });
export const publicMenu = z.object({
  outlet: z.object({
    reviewUrl: z.string(),
    instagramUrl: z.string(),
    facebookUrl: z.string(),
    name: z.string(),
    address: z.string(),
    phone: z.string(),
    logoUrl: z.string().nullable(),
    coverUrl: z.string().nullable(),
  }),
  categories: z.array(z.object({ id, name: words })),
  items: z.array(
    menuItem
      .omit({ state: true, displayOrder: true, version: true, imageUrl: true, imageLink: true })
      .extend({ photoUrl: z.string().nullable() }),
  ),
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
export const dayQuery = z.strictObject({ before: businessDate.optional() });
export const dayList = z.object({ days: z.array(day), older: z.boolean() });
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
export const MAX_LINES = 60;
const cartLines = <L extends z.ZodType>(line: L) =>
  z
    .array(line)
    .min(1, 'The cart is empty')
    .max(MAX_LINES, `Send at most ${MAX_LINES} different dishes at once. Send this order in two parts.`);
export const submitTicket = z.strictObject({
  /** The party the waiter was serving, or null for a new party. */
  expectedSessionId: objectId.nullable(),
  lines: cartLines(cartLine),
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
export const issueBill = z.strictObject({
  expectedVersion: z.number().int(),
  /** The total on the cashier's screen. A bill is never issued for another amount. */
  expectedTotalPaise: z.number().int().optional(),
});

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
const orderKind = { orderType: z.enum(ORDER_TYPES), takeawayNumber: z.number().nullable() };
export const bill = z.object({
  id,
  invoiceNumber: z.string(),
  ...orderKind,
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
      action: z.enum(['reopen', 'restart', 'correct', 'void_only']),
    })
    .nullable(),
  replaces: z.object({ id, invoiceNumber: z.string() }).nullable(),
  replacedBy: z.object({ id, invoiceNumber: z.string() }).nullable(),
});
export type Bill = z.infer<typeof bill>;
export const voidBill = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('reopen'), reason }),
  /** Takeaway only: the same dishes go into a new cart. */
  z.strictObject({ action: z.literal('restart'), reason }),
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
  /** One table, exactly. */
  table: tableLabel.optional(),
  from: businessDate.optional(),
  to: businessDate.optional(),
  status: z.enum(['issued', 'void']).optional(),
  orderType: z.enum(ORDER_TYPES).optional(),
  minPaise: moneyQuery.optional(),
  maxPaise: moneyQuery.optional(),
  cursor: z.string().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});
export const billSummary = z.object({
  id,
  invoiceNumber: z.string(),
  ...orderKind,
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
  counts: z.object({ all: z.number(), issued: z.number(), void: z.number() }),
});

/* ---------- takeaway ---------- */
/** Whether a takeaway can be billed now, so nobody fills a cart for nothing. */
export const takeawayState = z.object({
  day: z.enum(['open', 'closed', 'overdue']),
  /** Tax details that are still missing. */
  missing: z.array(z.string()),
});
export const takeawayQuoteRequest = z.strictObject({ lines: cartLines(cartLine) });
export const takeawayQuote = z.object({
  /** In the order they were sent. */
  lines: z.array(
    z.object({
      name: z.string(),
      option: z.string().nullable(),
      addOns: z.array(pricedName),
      quantity: z.number(),
      unitPricePaise: z.number(),
      amountPaise: z.number(),
      /** Why this dish cannot be billed, for example because it left the menu. */
      problem: z.string().nullable(),
    }),
  ),
  /** Missing while a line has a problem. */
  bill: z.object({ rateBp: z.number(), priceMode: z.enum(['inclusive', 'exclusive']), ...totals }).nullable(),
});
export type TakeawayQuote = z.infer<typeof takeawayQuote>;
const seenPaise = z.number().int().min(0).max(1e12);
export const takeawayRequest = z.strictObject({
  /** The amounts are only what the cashier saw. The server uses its own and refuses when they differ. */
  lines: cartLines(z.strictObject({ ...cartLine.shape, expectedAmountPaise: seenPaise })),
  expectedTotalPaise: seenPaise,
  /** The voided takeaway that this one was started from. */
  replacesBillId: objectId.nullable(),
});
export type TakeawayRequest = z.infer<typeof takeawayRequest>;
export const takeawayRestart = z.object({
  billId: id,
  invoiceNumber: z.string(),
  lines: z.array(cartLine),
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
/** Voided bills are counted apart, never inside the other figures. */
export const typeFigures = z.object({
  billCount: z.number(),
  billedPaise: z.number(),
  netPaise: z.number(),
  gstPaise: z.number(),
  averagePaise: z.number(),
  /** Share of billed sales in basis points. Both together are 10,000, or 0 when nothing was sold. */
  shareBp: z.number(),
  voidedBills: z.number(),
  voidedPaise: z.number(),
});
export type TypeFigures = z.infer<typeof typeFigures>;
const topItem = z.object({ id, name: z.string(), quantity: z.number() });
export const report = z.object({
  from: z.string(),
  to: z.string(),
  metrics,
  byType: z.object({ dineIn: typeFigures, takeaway: typeFigures }),
  takeaway: z.object({
    topItems: z.array(topItem),
    /** Every hour of the day that had a takeaway, 0 to 23, in the outlet's time. */
    hours: z.array(z.object({ hour: z.number(), billCount: z.number(), billedPaise: z.number() })),
  }),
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
  topItems: z.array(topItem),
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
