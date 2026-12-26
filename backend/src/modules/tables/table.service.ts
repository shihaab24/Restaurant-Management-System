import type { z } from 'zod';
import { type api } from '@ahvanam/shared';
import { inTransaction, oid, type Tenant, type Tx } from '../../common/db.js';
import { conflict, notFound, rule } from '../../common/errors.js';
import type { Staff } from '../../common/http.js';
import { audit } from '../audit/audit.js';
import { sessions } from '../sessions/session.models.js';
import { tables, type TableDoc } from './table.model.js';

type Shown = Exclude<TableDoc['status'], 'removed'>;
const dto = (t: TableDoc) => ({
  id: String(t._id),
  label: t.label,
  seats: t.seats,
  status: t.status as Shown,
});
async function load(tx: Tx, t: Tenant, id: string): Promise<TableDoc> {
  const x = await tables.findOne(t, { _id: oid(id), status: { $ne: 'removed' } }, tx);
  if (!x) throw notFound('That table');
  return x;
}
async function assertEmpty(tx: Tx, t: Tenant, table: TableDoc) {
  if (await sessions.findOne(t, { active: true, tableIds: table._id }, tx))
    throw rule('TABLE_OCCUPIED', `${table.label} is occupied. Bill or release it first.`);
}

async function checkLabel(tx: Tx, t: Tenant, label: string, id?: string) {
  const clash = await tables.findOne(t, { label, inUse: true }, tx);
  if (clash && String(clash._id) !== id) throw conflict('LABEL_IN_USE', `There is already a table ${label}`);
}
export async function leaveGroup(tx: Tx, t: Tenant, table: TableDoc) {
  if (!table.groupId) return;
  const rest = (await tables.find(t, { groupId: table.groupId }, tx)).filter((x) => !x._id.equals(table._id));
  const free = rest.length < 2 ? [table, ...rest] : [table];
  await tables.updateMany(
    t,
    { _id: { $in: free.map((x) => x._id) } },
    { $set: { groupId: null }, $inc: { version: 1 } },
    tx,
  );
}

export const tableService = {
  async create(s: Staff, input: z.output<typeof api.tableInput>) {
    return inTransaction(async (tx) => {
      await checkLabel(tx, s, input.label);
      const t = await tables.create(
        s,
        { ...input, status: 'active', inUse: true, groupId: null, version: 0 },
        tx,
      );
      await audit(tx, s, 'table.created', t._id, { after: input });
      tx.emit('table.session.updated', s.outletId, t._id, t.version);
      return dto(t);
    });
  },
  async update(s: Staff, id: string, input: z.output<typeof api.tableInput>) {
    return inTransaction(async (tx) => {
      const before = await load(tx, s, id);
      if (before.inUse) await checkLabel(tx, s, input.label, id);
      const t = (await tables.update(s, { _id: before._id }, { $set: input, $inc: { version: 1 } }, tx))!;
      await audit(tx, s, 'table.updated', t._id, { before: dto(before), after: dto(t) });
      tx.emit('table.session.updated', s.outletId, t._id, t.version);
      return dto(t);
    });
  },
  async setStatus(s: Staff, id: string, status: Shown) {
    return inTransaction(async (tx) => {
      const before = await load(tx, s, id);
      if (status !== 'active') await assertEmpty(tx, s, before);
      if (status !== 'inactive' && !before.inUse) await checkLabel(tx, s, before.label, id);
      if (status !== 'active') await leaveGroup(tx, s, before);
      const t = (await tables.update(
        s,
        { _id: before._id },
        { $set: { status, inUse: status !== 'inactive' }, $inc: { version: 1 } },
        tx,
      ))!;
      await audit(tx, s, 'table.status_changed', t._id, { before: before.status, after: status });
      tx.emit('table.session.updated', s.outletId, t._id, t.version);
      return dto(t);
    });
  },
  /** Takes an empty table off every screen and frees its name. Its past orders and bills stay as they are. */
  async remove(s: Staff, id: string) {
    return inTransaction(async (tx) => {
      const before = await load(tx, s, id);
      await assertEmpty(tx, s, before);
      await leaveGroup(tx, s, before);
      const t = (await tables.update(
        s,
        { _id: before._id },
        { $set: { status: 'removed', inUse: false }, $inc: { version: 1 } },
        tx,
      ))!;
      await audit(tx, s, 'table.removed', t._id, { before: dto(before) });
      tx.emit('table.session.updated', s.outletId, t._id, t.version);
      return { ok: true as const };
    });
  },
};
