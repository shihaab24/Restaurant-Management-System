import { Schema, model, type PipelineStage } from 'mongoose';
import { ORDER_TYPES, type OrderType, type PriceMode } from '@ahvanam/shared';
import {
  actorSchema,
  tenantFields,
  tenantRepository,
  type Actor,
  type Id,
  type Tenant,
  type Tx,
} from '../../common/db.js';

export interface BillLineDoc {
  _id: Id;
  itemId: Id;
  token: string;
  /** Empty on a takeaway. */
  servingTable: string;
  name: string;
  category: string;
  option: string | null;
  addOns: { name: string; pricePaise: number }[];
  unitPricePaise: number;
  quantity: number;
  amountPaise: number;
}
export interface BillDoc extends Tenant {
  _id: Id;
  sessionId: Id;
  dayId: Id;
  businessDate: string;
  financialYear: string;
  sequence: number;
  invoiceNumber: string;
  /** Missing on records from before takeaway. Read it through orderTypeOf(). */
  orderType?: OrderType;
  takeawayNumber?: number | null;
  status: 'issued' | 'void';
  issuedAt: Date;
  issuedBy: Actor;
  /** When the first bill of this sale was issued. Set on corrected bills only. */
  soldAt?: Date | null;
  startedAt: Date;
  tables: string[];
  tokens: string[];
  waiters: string[];
  seller: { outletName: string; legalName: string; address: string; gstin: string; fssai: string };
  sacCode: string;
  rateBp: number;
  priceMode: PriceMode;
  roundToRupee: boolean;
  lines: BillLineDoc[];
  cancelled: { token: string; name: string; quantity: number; reason: string; by: string; at: Date }[];
  removed: { name: string; quantity: number }[];
  subtotalPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  roundOffPaise: number;
  totalPaise: number;
  printCount: number;
  void: {
    reason: string;
    by: Actor;
    at: Date;
    action: 'reopen' | 'restart' | 'correct' | 'void_only';
  } | null;
  replacesId: Id | null;
  replacedById: Id | null;
  idempotencyKey: string;
  requestHash: string;
}
const money = { type: Number, required: true, validate: Number.isInteger };
const text = { type: String, default: '' };
const schema = new Schema<BillDoc>(
  {
    ...tenantFields,
    sessionId: { type: Schema.Types.ObjectId, required: true },
    dayId: { type: Schema.Types.ObjectId, required: true },
    businessDate: { type: String, required: true },
    financialYear: { type: String, required: true },
    sequence: { type: Number, required: true },
    invoiceNumber: { type: String, required: true, maxlength: 16 },
    orderType: { type: String, enum: ORDER_TYPES, default: 'DINE_IN' },
    takeawayNumber: { type: Number, default: null },
    status: { type: String, enum: ['issued', 'void'], required: true },
    issuedAt: { type: Date, required: true },
    issuedBy: actorSchema,
    soldAt: { type: Date, default: null },
    startedAt: { type: Date, required: true },
    tables: [String],
    tokens: [String],
    waiters: [String],
    seller: { outletName: text, legalName: text, address: text, gstin: text, fssai: text },
    sacCode: { type: String, required: true },
    rateBp: { type: Number, required: true },
    priceMode: { type: String, enum: ['inclusive', 'exclusive'], required: true },
    roundToRupee: { type: Boolean, required: true },
    lines: [
      {
        itemId: Schema.Types.ObjectId,
        token: String,
        servingTable: String,
        name: String,
        category: String,
        option: { type: String, default: null },
        addOns: [{ _id: false, name: String, pricePaise: Number }],
        unitPricePaise: money,
        quantity: Number,
        amountPaise: money,
      },
    ],
    cancelled: [
      { _id: false, token: String, name: String, quantity: Number, reason: String, by: String, at: Date },
    ],
    removed: [{ _id: false, name: String, quantity: Number }],
    subtotalPaise: money,
    taxablePaise: money,
    cgstPaise: money,
    sgstPaise: money,
    roundOffPaise: money,
    totalPaise: money,
    printCount: { type: Number, default: 0 },
    void: {
      type: new Schema({ reason: String, by: actorSchema, at: Date, action: String }, { _id: false }),
      default: null,
    },
    replacesId: { type: Schema.Types.ObjectId, default: null },
    replacedById: { type: Schema.Types.ObjectId, default: null },
    idempotencyKey: { type: String, required: true },
    requestHash: { type: String, required: true },
  },
  { timestamps: true, collection: 'bills' },
);
schema.index({ outletId: 1, financialYear: 1, sequence: 1 }, { unique: true });
schema.index({ outletId: 1, invoiceNumber: 1 }, { unique: true });
schema.index({ outletId: 1, idempotencyKey: 1 }, { unique: true });
schema.index(
  { outletId: 1, sessionId: 1 },
  { unique: true, partialFilterExpression: { status: 'issued' }, name: 'one_live_bill' },
);
schema.index({ outletId: 1, issuedAt: -1, _id: -1 });
schema.index({ outletId: 1, status: 1, businessDate: 1, totalPaise: 1 });
schema.index({ outletId: 1, tables: 1, issuedAt: -1 });
schema.index({ organizationId: 1, businessDate: 1 });
export const Bill = model<BillDoc>('Bill', schema);
export const bills = {
  ...tenantRepository(Bill),
  aggregate: <T>(stages: PipelineStage[]) => Bill.aggregate<T>(stages).exec(),
};
/** True when this outlet ever issued a bill with this number prefix. */
export const usedPrefix = async (t: Tenant, prefix: string, tx: Tx): Promise<boolean> =>
  (await bills.findOne(t, { invoiceNumber: { $gte: `${prefix}/`, $lt: `${prefix}0` } }, tx)) !== null;

interface CounterDoc {
  outletId: Id;
  scope: string;
  key: string;
  value: number;
}
const counter = new Schema<CounterDoc>(
  {
    outletId: { type: Schema.Types.ObjectId, required: true },
    scope: { type: String, required: true },
    key: { type: String, required: true },
    value: { type: Number, default: 0 },
  },
  { collection: 'counters', versionKey: false },
);
counter.index({ outletId: 1, scope: 1, key: 1 }, { unique: true });
export const Counter = model<CounterDoc>('Counter', counter);
/** Inside the bill's transaction, so a failed bill leaves no gap in the numbers. */
export async function nextNumber(tx: Tx, outletId: Id, scope: string, key: string): Promise<number> {
  const c = await Counter.findOneAndUpdate(
    { outletId, scope, key },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: 'after', session: tx.session },
  )
    .lean<CounterDoc>()
    .exec();
  return c.value;
}
