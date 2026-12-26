import type { ClientSession, UpdateQuery } from 'mongoose';
import { now } from '../../common/clock.js';
import type { Id } from '../../common/db.js';
import { isDuplicateKey } from '../../common/errors.js';
import {
  AuthSession,
  Membership,
  OtpChallenge,
  User,
  type AuthSessionDoc,
  type MembershipDoc,
  type OtpDoc,
  type UserDoc,
} from './auth.models.js';

export const users = {
  byId: (id: Id | string) => User.findById(id).lean<UserDoc>().exec(),
  byIds: (ids: Id[]) =>
    User.find({ _id: { $in: ids } })
      .lean<UserDoc[]>()
      .exec(),
  byEmail: (email: string, session?: ClientSession) =>
    User.findOne({ email })
      .session(session ?? null)
      .lean<UserDoc>()
      .exec(),
  create: async (data: { email: string; name: string }, session: ClientSession) =>
    (await User.create([data], { session }))[0]!.toObject() as UserDoc,
  setEmail: (id: Id, email: string, session: ClientSession) =>
    User.updateOne({ _id: id }, { email }, { session }).exec(),
  rename: (id: Id, name: string, session: ClientSession) =>
    User.updateOne({ _id: id }, { name }, { session }).exec(),
};

export const memberships = {
  ofUser: (userId: Id | string) => Membership.find({ userId }).lean<MembershipDoc[]>().exec(),
  one: (organizationId: Id, userId: Id | string, session?: ClientSession) =>
    Membership.findOne({ organizationId, userId })
      .session(session ?? null)
      .lean<MembershipDoc>()
      .exec(),
  byId: (organizationId: Id, id: Id | string, session?: ClientSession) =>
    Membership.findOne({ organizationId, _id: id })
      .session(session ?? null)
      .lean<MembershipDoc>()
      .exec(),
  inOrganization: (organizationId: Id, session?: ClientSession) =>
    Membership.find({ organizationId })
      .session(session ?? null)
      .lean<MembershipDoc[]>()
      .exec(),
  create: async (data: Omit<MembershipDoc, '_id'>, session: ClientSession) =>
    (await Membership.create([data], { session }))[0]!.toObject() as MembershipDoc,
  update: (organizationId: Id, id: Id, change: UpdateQuery<MembershipDoc>, session: ClientSession) =>
    Membership.findOneAndUpdate({ organizationId, _id: id }, change, { returnDocument: 'after', session })
      .lean<MembershipDoc>()
      .exec(),
  /** Only for an invite that was never used. Anyone who has signed in is deactivated instead. */
  remove: (organizationId: Id, id: Id, session: ClientSession) =>
    Membership.deleteOne({ organizationId, _id: id }, { session }).exec(),
  activate: (userId: Id) => Membership.updateMany({ userId, status: 'invited' }, { status: 'active' }).exec(),
};

const MINUTE = 60_000;
export const otps = {
  /**
   * Stores a new code only when the send limits allow it, in one atomic step, so a burst of requests cannot
   * get past them. Limits: 60 seconds between sends, 5 an hour, 10 a day (§12).
   */
  async issue(email: string, codeHash: string, t = now()): Promise<boolean> {
    const since = (ms: number) => ({
      $size: { $filter: { input: '$sentAt', cond: { $gt: ['$$this', new Date(t.getTime() - ms)] } } },
    });
    // The record is made first, because MongoDB cannot check limits and create in one step.
    await OtpChallenge.updateOne(
      { email },
      {
        $setOnInsert: {
          codeHash: '',
          attempts: 5,
          consumedAt: t,
          sentAt: [],
          expiresAt: t,
          purgeAt: new Date(t.getTime() + 25 * 60 * MINUTE),
        },
      },
      { upsert: true },
    ).catch((e: unknown) => {
      if (!isDuplicateKey(e)) throw e;
    });
    const saved = await OtpChallenge.findOneAndUpdate(
      {
        email,
        $expr: {
          $and: [
            { $eq: [since(MINUTE), 0] },
            { $lt: [since(60 * MINUTE), 5] },
            { $lt: [since(24 * 60 * MINUTE), 10] },
          ],
        },
      },
      [
        {
          $set: {
            codeHash,
            attempts: 0,
            consumedAt: null,
            expiresAt: new Date(t.getTime() + 5 * MINUTE),
            purgeAt: new Date(t.getTime() + 25 * 60 * MINUTE),
            sentAt: {
              $concatArrays: [
                {
                  $filter: {
                    input: '$sentAt',
                    cond: { $gt: ['$$this', new Date(t.getTime() - 24 * 60 * MINUTE)] },
                  },
                },
                [t],
              ],
            },
          },
        },
      ],
      { returnDocument: 'after', updatePipeline: true },
    );
    return saved !== null;
  },
  /** Seconds until the limits allow another code. The same for every address, known or not. */
  async waitSeconds(email: string): Promise<number> {
    const t = now().getTime();
    const doc = await OtpChallenge.findOne({ email }).lean<OtpDoc>().exec();
    const sent = (doc?.sentAt ?? []).map((d) => d.getTime()).sort((a, b) => b - a);
    const waits = [
      [1, MINUTE],
      [5, 60 * MINUTE],
      [10, 24 * 60 * MINUTE],
    ].map(([n, ms]) => {
      const nth = sent[n! - 1];
      return nth === undefined ? 0 : nth + ms! - t;
    });
    return Math.max(1, Math.ceil(Math.max(...waits) / 1000));
  },
  /** Takes back a code that could not be emailed, so it does not count towards the limits. */
  takeBack: (email: string, codeHash: string, at: Date) =>
    OtpChallenge.updateOne({ email, codeHash }, { $pull: { sentAt: at }, $set: { consumedAt: at } }).exec(),
  /** Counts the attempt before the code is compared. Null when there is nothing left to try. */
  attempt: (email: string) =>
    OtpChallenge.findOneAndUpdate(
      { email, consumedAt: null, expiresAt: { $gt: now() }, attempts: { $lt: 5 } },
      { $inc: { attempts: 1 } },
      { returnDocument: 'after' },
    )
      .lean<OtpDoc>()
      .exec(),
  consume: async (id: Id, codeHash: string) =>
    (await OtpChallenge.updateOne({ _id: id, codeHash, consumedAt: null }, { consumedAt: now() }))
      .modifiedCount === 1,
  clear: (email: string) => OtpChallenge.deleteOne({ email }).exec(),
};

export const authSessions = {
  create: (data: Omit<AuthSessionDoc, 'revokedAt' | 'previousHash'>) => AuthSession.create(data),
  active: (id: string, userId: string) =>
    AuthSession.findOne({ _id: id, userId, revokedAt: null }).lean<AuthSessionDoc>().exec(),
  byId: (id: string) => AuthSession.findById(id).lean<AuthSessionDoc>().exec(),
  /** Succeeds only if nobody else has rotated since the caller read currentHash. */
  rotate: async (id: Id, expectedCurrent: string, change: Partial<AuthSessionDoc>) =>
    (await AuthSession.updateOne({ _id: id, currentHash: expectedCurrent, revokedAt: null }, change))
      .modifiedCount === 1,
  /** Which of these people are signed in on some device now, and which ever were. */
  presence: async (userIds: Id[]) => {
    const [now_, ever] = await Promise.all([
      AuthSession.distinct('userId', {
        userId: { $in: userIds },
        revokedAt: null,
        expiresAt: { $gt: now() },
      }).exec(),
      AuthSession.distinct('userId', { userId: { $in: userIds } }).exec(),
    ]);
    return { signedIn: new Set(now_.map(String)), ever: new Set(ever.map(String)) };
  },
  revoke: async (id: Id | string) =>
    (await AuthSession.updateOne({ _id: id, revokedAt: null }, { revokedAt: now() })).modifiedCount === 1,
  revokeUser: (userId: Id, session?: ClientSession) =>
    AuthSession.updateMany({ userId, revokedAt: null }, { revokedAt: now() }, { session }).exec(),
};
