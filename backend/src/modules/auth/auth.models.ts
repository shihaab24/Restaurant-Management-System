import { Schema, model } from 'mongoose';
import { ROLES, type Role } from '@ahvanam/shared';
import type { Id } from '../../common/db.js';

export interface UserDoc {
  _id: Id;
  email: string;
  name: string;
}
export const User = model<UserDoc>(
  'User',
  new Schema<UserDoc>(
    {
      email: { type: String, required: true, unique: true, lowercase: true },
      name: { type: String, required: true },
    },
    { timestamps: true, collection: 'users' },
  ),
);

export interface MembershipDoc {
  _id: Id;
  organizationId: Id;
  userId: Id;
  role: Role;
  outletIds: Id[];
  status: 'invited' | 'active' | 'deactivated';
}
const membership = new Schema<MembershipDoc>(
  {
    organizationId: { type: Schema.Types.ObjectId, required: true },
    userId: { type: Schema.Types.ObjectId, required: true, index: true },
    role: { type: String, enum: ROLES, required: true },
    outletIds: { type: [Schema.Types.ObjectId], default: [] },
    status: { type: String, enum: ['invited', 'active', 'deactivated'], required: true },
  },
  { timestamps: true, collection: 'memberships' },
);
membership.index({ organizationId: 1, userId: 1 }, { unique: true });
export const Membership = model<MembershipDoc>('Membership', membership);

/** One document per email. It holds only the latest code, so a new code cancels the old one. */
export interface OtpDoc {
  _id: Id;
  email: string;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  sentAt: Date[];
  purgeAt: Date;
}
export const OtpChallenge = model<OtpDoc>(
  'OtpChallenge',
  new Schema<OtpDoc>(
    {
      email: { type: String, required: true, unique: true },
      codeHash: { type: String, required: true },
      attempts: { type: Number, default: 0 },
      expiresAt: { type: Date, required: true },
      consumedAt: { type: Date, default: null },
      sentAt: { type: [Date], default: [] },
      purgeAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    },
    { collection: 'otpChallenges', versionKey: false },
  ),
);

export interface AuthSessionDoc {
  _id: Id;
  userId: Id;
  currentHash: string;
  previousHash: string | null;
  device: string;
  lastUsedAt: Date;
  revokedAt: Date | null;
  expiresAt: Date;
}
export const AuthSession = model<AuthSessionDoc>(
  'AuthSession',
  new Schema<AuthSessionDoc>(
    {
      userId: { type: Schema.Types.ObjectId, required: true, index: true },
      currentHash: { type: String, required: true, unique: true },
      previousHash: { type: String, default: null },
      device: { type: String, default: '' },
      lastUsedAt: { type: Date, required: true },
      revokedAt: { type: Date, default: null },
      expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    },
    { timestamps: true, collection: 'authSessions' },
  ),
);
