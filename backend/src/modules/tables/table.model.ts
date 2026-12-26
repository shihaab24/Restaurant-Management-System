import { Schema, model } from 'mongoose';
import { TABLE_STATUSES } from '@ahvanam/shared';
import { tenantFields, tenantRepository, type Id, type Tenant } from '../../common/db.js';

export interface TableDoc extends Tenant {
  _id: Id;
  label: string;
  seats: number;
  /** 'removed' tables are never shown again. They stay stored because past orders point at them. */
  status: (typeof TABLE_STATUSES)[number] | 'removed';
  /** False once deactivated, which frees the label for a new table. */
  inUse: boolean;
  /** Joins free tables before their first order. A dining session holds the group after that. */
  groupId: Id | null;
  version: number;
}
const schema = new Schema<TableDoc>(
  {
    ...tenantFields,
    label: { type: String, required: true },
    seats: { type: Number, required: true },
    status: { type: String, enum: [...TABLE_STATUSES, 'removed'], default: 'active' },
    inUse: { type: Boolean, default: true },
    groupId: { type: Schema.Types.ObjectId, default: null },
    version: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'diningTables' },
);
schema.index({ outletId: 1, label: 1 }, { unique: true, partialFilterExpression: { inUse: true } });
export const Table = model<TableDoc>('Table', schema);
export const tables = tenantRepository(Table);
