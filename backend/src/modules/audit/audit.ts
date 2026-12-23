import { Schema, model } from 'mongoose';
import type { Actor, Id, Tx } from '../../common/db.js';
import { now } from '../../common/clock.js';

interface AuditDoc {
  organizationId: Id | null;
  outletId: Id | null;
  actor: Actor;
  action: string;
  entityId: Id;
  before?: unknown;
  after?: unknown;
  reason?: string;
  at: Date;
}
const schema = new Schema<AuditDoc>(
  {
    organizationId: { type: Schema.Types.ObjectId, default: null },
    outletId: { type: Schema.Types.ObjectId, default: null },
    actor: { id: Schema.Types.ObjectId, name: String },
    action: { type: String, required: true },
    entityId: { type: Schema.Types.ObjectId, required: true },
    before: Schema.Types.Mixed,
    after: Schema.Types.Mixed,
    reason: String,
    at: { type: Date, required: true },
  },
  { collection: 'auditLogs', versionKey: false },
);
schema.index({ organizationId: 1, outletId: 1, at: -1 });
schema.index({ entityId: 1, at: -1 });
export const AuditLog = model<AuditDoc>('AuditLog', schema);

/** Append-only: nothing in the application updates or deletes these. */
export async function audit(
  tx: Tx | null,
  who: { organizationId?: Id; outletId?: Id; actor: Actor },
  action: string,
  entityId: Id,
  data: { before?: unknown; after?: unknown; reason?: string } = {},
): Promise<void> {
  await AuditLog.create(
    [
      {
        organizationId: who.organizationId ?? null,
        outletId: who.outletId ?? null,
        actor: who.actor,
        action,
        entityId,
        ...data,
        at: now(),
      },
    ],
    { session: tx?.session },
  );
}
