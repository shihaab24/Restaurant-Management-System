import type { ClientSession, UpdateQuery } from 'mongoose';
import type { Id, Tenant } from '../../common/db.js';
import { Outlet, type OutletDoc } from './outlet.model.js';

export const outlets = {
  byId: (id: Id | string, session?: ClientSession) =>
    Outlet.findById(id)
      .session(session ?? null)
      .lean<OutletDoc>()
      .exec(),
  bySlug: (slug: string) => Outlet.findOne({ slug }).lean<OutletDoc>().exec(),
  inOrganization: (organizationId: Id) =>
    Outlet.find({ organizationId }).sort({ name: 1 }).lean<OutletDoc[]>().exec(),
  /** Every outlet of every business. Only for background work that then handles one tenant at a time. */
  all: () => Outlet.find().lean<OutletDoc[]>().exec(),
  create: async (data: Partial<OutletDoc>, session: ClientSession) =>
    (await Outlet.create([data], { session }))[0]!.toObject() as OutletDoc,
  update: (t: Tenant, change: UpdateQuery<OutletDoc>, session: ClientSession) =>
    Outlet.findOneAndUpdate({ _id: t.outletId, organizationId: t.organizationId }, change, {
      returnDocument: 'after',
      session,
    })
      .lean<OutletDoc>()
      .exec(),
};
