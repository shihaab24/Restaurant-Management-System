import { Schema, model } from 'mongoose';
import { now } from '../../common/clock.js';
import type { Id, Tx } from '../../common/db.js';
import { logger, maskEmail } from '../../common/logger.js';
import { sendMail } from '../../integrations/email/mailer.js';
import { renderTemplate, type TemplateData, type TemplateName } from '../../integrations/email/templates.js';

export interface NotificationDoc {
  _id: Id;
  organizationId: Id;
  template: TemplateName;
  to: string;
  data: unknown;
  /** 'sent' only in records of earlier versions. An email that was sent is removed. */
  status: 'pending' | 'sent' | 'failed' | 'blocked';
  attempts: number;
  nextAttemptAt: Date;
  dedupeKey: string;
  createdAt: Date;
  /** Set when an admin asked for it to be sent again. */
  retryFrom?: Date | null;
}
const schema = new Schema<NotificationDoc>(
  {
    organizationId: { type: Schema.Types.ObjectId, required: true },
    template: { type: String, required: true },
    to: { type: String, required: true },
    data: { type: Schema.Types.Mixed, required: true },
    status: { type: String, default: 'pending' },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, required: true },
    dedupeKey: { type: String, required: true, unique: true },
    retryFrom: { type: Date, default: null },
  },
  { timestamps: true, collection: 'notifications', versionKey: false },
);
schema.index({ status: 1, nextAttemptAt: 1 });
schema.index({ organizationId: 1, template: 1, to: 1, createdAt: -1 });
export const Notification = model<NotificationDoc>('Notification', schema);

/** Saved in the same transaction as the action, so an email is never lost or sent for undone work. */
export async function notify<K extends TemplateName>(
  tx: Tx,
  organizationId: Id,
  template: K,
  to: string,
  dedupeKey: string,
  data: TemplateData[K],
): Promise<void> {
  await Notification.create(
    [
      {
        organizationId,
        template,
        to,
        data,
        dedupeKey: `${template}:${dedupeKey}:${to}`,
        nextAttemptAt: now(),
      },
    ],
    { session: tx.session },
  );
}

/** Invites that did not go out yet, or could not. No entry means that the invite was sent. */
export const latestInvites = async (organizationId: Id): Promise<Map<string, NotificationDoc['status']>> => {
  const list = await Notification.find({ organizationId, template: 'staff-invite' })
    .sort({ createdAt: 1 })
    .select({ to: 1, status: 1 })
    .lean<NotificationDoc[]>()
    .exec();
  return new Map(list.map((n) => [n.to, n.status]));
};

/** Longer and longer gaps, then every hour. After a day the email counts as failed, and an admin sees it. */
const RETRY_SECONDS = [10, 60, 300, 900, 3600];
const GIVE_UP_MS = 24 * 3_600_000;

const ABOUT: Record<TemplateName, string> = {
  'staff-invite': 'Staff invite',
  'role-changed': 'Role changed',
  'access-revoked': 'Access turned off',
  'access-restored': 'Access restored',
  'bill-voided': 'Bill voided',
  'day-overdue': 'Day not closed',
  'daily-summary': 'Daily summary',
};
export const failedEmails = {
  async list(organizationId: Id) {
    const list = await Notification.find({ organizationId, status: 'failed' })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean<NotificationDoc[]>()
      .exec();
    return {
      emails: list.map((n) => ({
        id: String(n._id),
        about: ABOUT[n.template],
        to: n.to,
        at: n.createdAt.toISOString(),
      })),
    };
  },
  async sendAgain(organizationId: Id, id: string, tx: Tx): Promise<boolean> {
    const r = await Notification.updateOne(
      { _id: id, organizationId, status: 'failed' },
      { status: 'pending', attempts: 0, nextAttemptAt: now(), retryFrom: now() },
      { session: tx.session },
    );
    return r.modifiedCount === 1;
  },
  /** An invite that was corrected or cancelled must not go to the old address any more. */
  dropInvites: (organizationId: Id, to: string, tx: Tx) =>
    Notification.deleteMany({ organizationId, to, template: 'staff-invite' }, { session: tx.session }).exec(),
};

/** An email that was sent has no more use here. An older invite to that person that failed is settled too. */
async function removeSent(n: NotificationDoc): Promise<void> {
  if (n.template === 'staff-invite')
    await Notification.deleteMany({
      organizationId: n.organizationId,
      template: n.template,
      to: n.to,
      status: { $in: ['failed', 'blocked'] },
      createdAt: { $lte: n.createdAt },
    });
  await Notification.deleteOne({ _id: n._id });
}

const KEEP_UNSENT_MS = 30 * 24 * 3_600_000;
/**
 * Emails that earlier versions kept after sending, and old ones that could not be sent. An invite that could
 * not be sent stays, because the staff page has to say so until the person is invited again.
 */
export async function removeFinishedEmails(): Promise<number> {
  let removed = 0;
  for await (const n of Notification.find({ status: 'sent', template: 'staff-invite' })
    .lean<NotificationDoc[]>()
    .cursor()) {
    await removeSent(n);
    removed++;
  }
  const others = await Notification.deleteMany({
    $or: [
      { status: 'sent' },
      {
        status: { $in: ['failed', 'blocked'] },
        template: { $ne: 'staff-invite' },
        createdAt: { $lt: new Date(now().getTime() - KEEP_UNSENT_MS) },
      },
    ],
  });
  return removed + others.deletedCount;
}

export async function deliverDue(): Promise<number> {
  let done = 0;
  for (;;) {
    // Claiming moves the next attempt forward, so a crash mid-send leads to a retry and not a lost email.
    const n = await Notification.findOneAndUpdate(
      { status: 'pending', nextAttemptAt: { $lte: now() } },
      { $inc: { attempts: 1 }, nextAttemptAt: new Date(now().getTime() + 120_000) },
      { sort: { nextAttemptAt: 1 }, returnDocument: 'after' },
    )
      .lean<NotificationDoc>()
      .exec();
    if (!n) return done;
    try {
      const status = await sendMail(n.to, renderTemplate(n.template, n.data as never));
      if (status === 'sent') await removeSent(n);
      else await Notification.updateOne({ _id: n._id }, { status });
      done++;
    } catch (err) {
      const failed = now().getTime() - (n.retryFrom ?? n.createdAt).getTime() >= GIVE_UP_MS;
      const wait = RETRY_SECONDS[Math.min(n.attempts, RETRY_SECONDS.length) - 1]!;
      logger.warn({ err, template: n.template, to: maskEmail(n.to), failed }, 'Email attempt failed');
      await Notification.updateOne(
        { _id: n._id },
        failed ? { status: 'failed' } : { nextAttemptAt: new Date(now().getTime() + wait * 1000) },
      );
    }
  }
}

export function startNotificationWorker(everyMs = 2000): () => void {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    deliverDue()
      .catch((err: unknown) => logger.error({ err }, 'The email worker had a problem'))
      .finally(() => (running = false));
  }, everyMs);
  return () => clearInterval(timer);
}
