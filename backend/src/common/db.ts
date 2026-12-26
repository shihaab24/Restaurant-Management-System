import mongoose, {
  Schema,
  Types,
  type ClientSession,
  type Model,
  type QueryFilter,
  type SchemaDefinition,
  type UpdateQuery,
} from 'mongoose';
import { randomUUID } from 'node:crypto';
import type { EventType, LiveEvent } from '@ahvanam/shared';
import { publish } from '../realtime/bus.js';
import { now } from './clock.js';
import { isDuplicateKey } from './errors.js';

mongoose.set('strictQuery', 'throw');

export type Id = Types.ObjectId;
export const oid = (v: string | Id): Id => (typeof v === 'string' ? new Types.ObjectId(v) : v);
export const newId = (): Id => new Types.ObjectId();
export const actorSchema = {
  id: { type: Schema.Types.ObjectId, required: true },
  name: { type: String, required: true },
};
export interface Actor {
  id: Id;
  name: string;
}

export interface Tx {
  session: ClientSession;
  /** Queued events are announced only after the transaction commits (§18). */
  emit(type: EventType, outletId: Id, entityId: Id, version?: number): void;
}

/**
 * Runs fn in a transaction. MongoDB retries write conflicts itself. A duplicate key means another request
 * created the record first, so the work is run again and finds that record.
 */
export async function inTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    let events: LiveEvent[] = [];
    try {
      const result = await mongoose.connection.withSession((session) =>
        session.withTransaction(
          () => {
            events = [];
            return fn({
              session,
              emit: (type, outletId, entityId, version = 0) =>
                events.push({
                  id: randomUUID(),
                  type,
                  outletId: String(outletId),
                  entityId: String(entityId),
                  version,
                  at: now().toISOString(),
                }),
            });
          },
          { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
        ),
      );
      events.forEach(publish);
      return result;
    } catch (e) {
      if (isDuplicateKey(e) && attempt < 4) continue;
      throw e;
    }
  }
}

/* ---------- tenant isolation (§6) ---------- */
export interface Tenant {
  organizationId: Id;
  outletId: Id;
}
export const tenantFields = {
  organizationId: { type: Schema.Types.ObjectId, required: true },
  outletId: { type: Schema.Types.ObjectId, required: true },
} satisfies SchemaDefinition;

interface Options {
  session?: ClientSession;
  sort?: Record<string, 1 | -1>;
  limit?: number;
}

/**
 * Every read and write of outlet data goes through here. The tenant is applied last, so a caller cannot
 * leave it out or override it.
 */
export function tenantRepository<T extends Tenant & { _id: Id }>(model: Model<T>) {
  const scope = (t: Tenant, filter: QueryFilter<T> = {}) =>
    ({ ...filter, organizationId: t.organizationId, outletId: t.outletId }) as QueryFilter<T>;
  return {
    async find(t: Tenant, filter?: QueryFilter<T>, o: Options = {}): Promise<T[]> {
      const q = model.find(scope(t, filter)).session(o.session ?? null);
      if (o.sort) q.sort(o.sort);
      if (o.limit) q.limit(o.limit);
      return await q.lean().exec();
    },
    async findOne(t: Tenant, filter?: QueryFilter<T>, o: Options = {}): Promise<T | null> {
      const q = model.findOne(scope(t, filter)).session(o.session ?? null);
      if (o.sort) q.sort(o.sort);
      return await q.lean().exec();
    },
    count: (t: Tenant, filter?: QueryFilter<T>, o: Options = {}): Promise<number> =>
      model
        .countDocuments(scope(t, filter))
        .session(o.session ?? null)
        .exec(),
    async create(t: Tenant, data: Omit<T, '_id' | keyof Tenant> & { _id?: Id }, o: Options = {}): Promise<T> {
      const doc = { ...data, organizationId: t.organizationId, outletId: t.outletId };
      const [made] = await model.create([doc] as never, { session: o.session });
      return (made as unknown as { toObject(): T }).toObject();
    },
    /** Many new records in one trip to the database. */
    async createMany(
      t: Tenant,
      data: (Omit<T, '_id' | keyof Tenant> & { _id?: Id })[],
      o: Options = {},
    ): Promise<void> {
      if (!data.length) return;
      const docs = data.map((d) => ({ ...d, organizationId: t.organizationId, outletId: t.outletId }));
      await model.insertMany(docs as never, { session: o.session });
    },
    /** Different changes to many records in one trip. */
    async updateEach(
      t: Tenant,
      changes: { id: Id; change: UpdateQuery<T> }[],
      o: Options = {},
    ): Promise<void> {
      if (!changes.length) return;
      await model.bulkWrite(
        changes.map(({ id, change }) => ({
          updateOne: { filter: scope(t, { _id: id }), update: change },
        })) as never,
        { session: o.session },
      );
    },
    async update(
      t: Tenant,
      filter: QueryFilter<T>,
      change: UpdateQuery<T>,
      o: Options = {},
    ): Promise<T | null> {
      return await model
        .findOneAndUpdate(scope(t, filter), change, {
          returnDocument: 'after',
          session: o.session,
          runValidators: true,
        })
        .lean()
        .exec();
    },
    async updateMany(
      t: Tenant,
      filter: QueryFilter<T>,
      change: UpdateQuery<T>,
      o: Options = {},
    ): Promise<number> {
      return (await model.updateMany(scope(t, filter), change, { session: o.session })).modifiedCount;
    },
  };
}
