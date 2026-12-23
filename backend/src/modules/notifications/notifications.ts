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
  status: 'pending' | 'sent' | 'failed' | 'blocked';
  attempts: number;
  nextAttemptAt: Date;
  dedupeKey: string;
  createdAt: Date;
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

export const latestInvites = async (organizationId: Id): Promise<Map<string, NotificationDoc['status']>> => {
  const list = await Notification.find({ organizationId, template: 'staff-invite' })
    .sort({ createdAt: 1 })
    .select({ to: 1, status: 1 })
    .lean<NotificationDoc[]>()
    .exec();
  return new Map(list.map((n) => [n.to, n.status]));
};

const MAX_ATTEMPTS = 4; // the first try and 3 retries
const RETRY_SECONDS = [10, 60, 300];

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
      await Notification.updateOne({ _id: n._id }, { status });
      done++;
    } catch (err) {
      const failed = n.attempts >= MAX_ATTEMPTS;
      logger.warn({ err, template: n.template, to: maskEmail(n.to), failed }, 'Email attempt failed');
      await Notification.updateOne(
        { _id: n._id },
        failed
          ? { status: 'failed' }
          : { nextAttemptAt: new Date(now().getTime() + RETRY_SECONDS[n.attempts - 1]! * 1000) },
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
