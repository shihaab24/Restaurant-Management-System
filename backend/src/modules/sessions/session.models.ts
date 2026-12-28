import { Schema, model } from 'mongoose';
import { ORDER_TYPES, type OrderType } from '@ahvanam/shared';
import {
  actorSchema,
  tenantFields,
  tenantRepository,
  type Actor,
  type Id,
  type Tenant,
} from '../../common/db.js';

export interface SessionDoc extends Tenant {
  _id: Id;
  dayId: Id;
  businessDate: string;
  number: number;
  tableIds: Id[];
  status: 'open' | 'closed' | 'cancelled' | 'merged';
  active: boolean;
  startedAt: Date;
  endedAt: Date | null;
  ticketCount: number;
  mergedInto: Id | null;
  /** Set when a voided bill reopened this session; the next bill replaces that one. */
  replacesBillId: Id | null;
  /** More voided bills, when several reopened parties were merged into this one. */
  alsoReplaces?: Id[];
  version: number;
}
const session = new Schema<SessionDoc>(
  {
    ...tenantFields,
    dayId: { type: Schema.Types.ObjectId, required: true },
    businessDate: { type: String, required: true },
    number: { type: Number, required: true },
    tableIds: { type: [Schema.Types.ObjectId], required: true },
    status: { type: String, enum: ['open', 'closed', 'cancelled', 'merged'], required: true },
    active: { type: Boolean, required: true },
    startedAt: { type: Date, required: true },
    endedAt: { type: Date, default: null },
    ticketCount: { type: Number, default: 0 },
    mergedInto: { type: Schema.Types.ObjectId, default: null },
    replacesBillId: { type: Schema.Types.ObjectId, default: null },
    alsoReplaces: { type: [Schema.Types.ObjectId], default: [] },
    version: { type: Number, default: 1 },
  },
  { timestamps: true, collection: 'tableSessions' },
);
// The database itself refuses a second active session on any table (§8).
session.index({ outletId: 1, tableIds: 1 }, { unique: true, partialFilterExpression: { active: true } });
export const Session = model<SessionDoc>('Session', session);
export const sessions = {
  ...tenantRepository(Session),
  /**
   * Parties that ended, except those of one day. The bill and the orders hold everything that history and
   * reports show. Only reopening a voided bill needs the party itself.
   */
  removeEnded: async (t: Tenant, exceptDayId: Id): Promise<number> =>
    (
      await Session.deleteMany({
        organizationId: t.organizationId,
        outletId: t.outletId,
        active: false,
        dayId: { $ne: exceptDayId },
      })
    ).deletedCount,
};

export interface CancellationDoc {
  quantity: number;
  reason: string;
  by: Actor;
  at: Date;
}
export interface LineDoc {
  _id: Id;
  itemId: Id;
  name: string;
  category: string;
  option: string | null;
  /** Which portion or variant it was. Older lines have only its name. */
  optionId?: Id | null;
  /** 'egg' only in older records. Read it through dietOf(). */
  diet: 'veg' | 'non_veg' | 'egg';
  unitPricePaise: number;
  addOns: { addOnId?: Id; name: string; pricePaise: number }[];
  quantity: number;
  cancelledQuantity: number;
  cancellations: CancellationDoc[];
}
export interface TicketDoc extends Tenant {
  _id: Id;
  sessionId: Id;
  dayId: Id;
  businessDate: string;
  /** Missing on records from before takeaway. Read it through orderTypeOf(). */
  orderType?: OrderType;
  takeawayNumber?: number | null;
  token: string;
  /** A takeaway has none, and its sessionId belongs to no table session. */
  servingTable?: { id: Id; label: string };
  waiter: Actor;
  submittedAt: Date;
  lines: LineDoc[];
  idempotencyKey: string;
  requestHash: string;
}
const ticket = new Schema<TicketDoc>(
  {
    ...tenantFields,
    sessionId: { type: Schema.Types.ObjectId, required: true },
    dayId: { type: Schema.Types.ObjectId, required: true },
    businessDate: { type: String, required: true },
    orderType: { type: String, enum: ORDER_TYPES, default: 'DINE_IN' },
    takeawayNumber: { type: Number, default: null },
    token: { type: String, required: true },
    servingTable: { id: Schema.Types.ObjectId, label: String },
    waiter: actorSchema,
    submittedAt: { type: Date, required: true },
    lines: [
      {
        itemId: Schema.Types.ObjectId,
        name: String,
        category: String,
        option: { type: String, default: null },
        optionId: { type: Schema.Types.ObjectId, default: null },
        diet: { type: String, enum: ['veg', 'non_veg', 'egg'] },
        unitPricePaise: Number,
        addOns: [{ _id: false, addOnId: Schema.Types.ObjectId, name: String, pricePaise: Number }],
        quantity: Number,
        cancelledQuantity: { type: Number, default: 0 },
        cancellations: [{ _id: false, quantity: Number, reason: String, by: actorSchema, at: Date }],
      },
    ],
    idempotencyKey: { type: String, required: true },
    requestHash: { type: String, required: true },
  },
  { timestamps: true, collection: 'orderTickets' },
);
ticket.index({ outletId: 1, idempotencyKey: 1 }, { unique: true });
// Session numbers restart every day (§8), so a token is unique within its business day.
ticket.index({ outletId: 1, dayId: 1, token: 1 }, { unique: true });
ticket.index({ outletId: 1, sessionId: 1, submittedAt: 1 });
ticket.index({ outletId: 1, businessDate: 1 });
export const Ticket = model<TicketDoc>('Ticket', ticket);
export const tickets = tenantRepository(Ticket);

export const remaining = (l: LineDoc): number => l.quantity - l.cancelledQuantity;
export const billable = (list: TicketDoc[]) =>
  list.flatMap((t) =>
    t.lines.filter((l) => remaining(l) > 0).map((l) => ({ ticket: t, line: l, quantity: remaining(l) })),
  );
