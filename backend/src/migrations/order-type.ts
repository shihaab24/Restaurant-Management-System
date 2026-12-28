import type { Db } from 'mongodb';

export const COLLECTIONS = ['orderTickets', 'bills'] as const;
type Counts = Record<(typeof COLLECTIONS)[number], { all: number; withoutType: number; changed: number }>;
const WITHOUT_TYPE = { orderType: { $exists: false } };

/**
 * Marks every order and bill from before takeaway as dine-in. Only this one field is written: no line, amount,
 * number or date. It can be stopped and run again, and it does nothing the second time. The app reads a record
 * without a type as dine-in, so it works before, during and after this.
 */
export async function markDineIn(db: Db, options: { apply: boolean; batch?: number }): Promise<Counts> {
  const result = {} as Counts;
  for (const name of COLLECTIONS) {
    const c = db.collection(name);
    const counts = {
      all: await c.countDocuments({}),
      withoutType: await c.countDocuments(WITHOUT_TYPE),
      changed: 0,
    };
    while (options.apply) {
      const ids = (
        await c
          .find(WITHOUT_TYPE, { projection: { _id: 1 } })
          .limit(options.batch ?? 500)
          .toArray()
      ).map((d) => d._id);
      if (!ids.length) break;
      const r = await c.updateMany(
        { _id: { $in: ids }, ...WITHOUT_TYPE },
        { $set: { orderType: 'DINE_IN' } },
        { writeConcern: { w: 'majority' } },
      );
      counts.changed += r.modifiedCount;
    }
    result[name] = counts;
  }
  return result;
}

/** Why the change may not be written, or null when it may. */
export function refusal(o: { apply: boolean; confirm?: string; database: string; production: boolean }) {
  if (!o.apply || !o.production || o.confirm === o.database) return null;
  return `This is a production database. Make a backup, then add --confirm=${o.database} to write to it.`;
}
