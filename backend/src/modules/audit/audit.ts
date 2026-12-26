import { Schema, model } from 'mongoose';
import type { Actor, Id, Tx } from '../../common/db.js';
import { now } from '../../common/clock.js';

/**
 * Only what no other record shows. Orders, cancelled items, bills, voids and the opening and closing of a day
 * already carry who, when and why, so a second copy here would only fill the database (constitution 1.7).
 */
export const AUDITED = [
  'outlet.provisioned',
  'outlet.details.updated',
  'outlet.branding.updated',
  'outlet.tax.updated',
  'outlet.tax_rate.updated',
  'outlet.tax_rate.removed',
  'staff.invited',
  'staff.updated',
  'staff.restored',
  'staff.deactivated',
  'staff.signed_out_everywhere',
  'staff.invite_email_changed',
  'staff.invite_cancelled',
  'day.reopened',
  'bill.print_failed',
  'auth.refresh_token_reused',
] as const;
export type AuditAction = (typeof AUDITED)[number];
const KEEP_SECONDS = 365 * 86_400;

interface AuditDoc {
  organizationId: Id | null;
  outletId: Id | null;
  actor: Actor;
  action: AuditAction;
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
// MongoDB removes an entry by itself after a year.
schema.index({ at: 1 }, { expireAfterSeconds: KEEP_SECONDS });
export const AuditLog = model<AuditDoc>('AuditLog', schema);

/** Append-only: nothing in the application changes an entry. */
export async function audit(
  tx: Tx | null,
  who: { organizationId?: Id; outletId?: Id; actor: Actor },
  action: AuditAction,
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

/** Entries written by earlier versions that only repeated another record, and the indexes made for them. */
export async function removeRepeatedAudit(): Promise<number> {
  const { deletedCount } = await AuditLog.deleteMany({ action: { $nin: [...AUDITED] } });
  if (deletedCount)
    for (const old of ['organizationId_1_outletId_1_at_-1', 'entityId_1_at_-1'])
      await AuditLog.collection.dropIndex(old).catch(() => undefined); // already gone
  return deletedCount;
}
