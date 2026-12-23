import type { ClientSession } from 'mongoose';
import type { Id } from '../../common/db.js';
import { Organization, type OrganizationDoc } from './organization.model.js';

export const organizations = {
  byIds: (ids: Id[]) =>
    Organization.find({ _id: { $in: ids } })
      .lean<OrganizationDoc[]>()
      .exec(),
  bySlug: (slug: string) => Organization.findOne({ slug }).lean<OrganizationDoc>().exec(),
  create: async (data: { name: string; slug: string }, session: ClientSession) =>
    (await Organization.create([data], { session }))[0]!.toObject() as OrganizationDoc,
  lock: (id: Id, session: ClientSession) =>
    Organization.updateOne({ _id: id }, { $inc: { version: 1 } }, { session }).exec(),
};
