import { Schema, model } from 'mongoose';
import type { Id } from '../../common/db.js';

export interface OrganizationDoc {
  _id: Id;
  name: string;
  slug: string;
  /** Increased by staff changes, so two admins cannot demote each other at the same moment. */
  version: number;
}
export const Organization = model<OrganizationDoc>(
  'Organization',
  new Schema<OrganizationDoc>(
    {
      name: { type: String, required: true },
      slug: { type: String, required: true, unique: true },
      version: { type: Number, default: 0 },
    },
    { timestamps: true, collection: 'organizations' },
  ),
);
