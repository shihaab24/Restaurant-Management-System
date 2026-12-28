import { Schema, model } from 'mongoose';
import {
  actorSchema,
  tenantFields,
  tenantRepository,
  type Actor,
  type Id,
  type Tenant,
} from '../../common/db.js';

export interface DayDoc extends Tenant {
  _id: Id;
  date: string;
  status: 'open' | 'closed';
  openedAt: Date;
  openedBy: Actor;
  closedAt: Date | null;
  closedBy: Actor | null;
  closedLate: boolean;
  /** Gives each party its number for the day. */
  sessionCount: number;
  /** Gives each takeaway its number for the day. */
  takeawayCount?: number;
  /** Raised by anything that depends on the day being open, so it cannot be closed at the same moment. */
  version: number;
  /** Set once the people in charge were told that this day was forgotten. */
  reminded?: boolean;
}
const schema = new Schema<DayDoc>(
  {
    ...tenantFields,
    date: { type: String, required: true },
    status: { type: String, enum: ['open', 'closed'], required: true },
    openedAt: { type: Date, required: true },
    openedBy: actorSchema,
    closedAt: { type: Date, default: null },
    closedBy: { type: new Schema(actorSchema, { _id: false }), default: null },
    closedLate: { type: Boolean, default: false },
    sessionCount: { type: Number, default: 0 },
    takeawayCount: { type: Number, default: 0 },
    version: { type: Number, default: 0 },
    reminded: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'businessDays' },
);
schema.index({ outletId: 1, date: -1 }, { unique: true });
schema.index(
  { outletId: 1 },
  { unique: true, partialFilterExpression: { status: 'open' }, name: 'one_open_day' },
);
export const Day = model<DayDoc>('Day', schema);
export const days = tenantRepository(Day);
