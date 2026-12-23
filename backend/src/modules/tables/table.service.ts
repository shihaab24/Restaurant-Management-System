import type { z } from 'zod';
import { type api } from '@ahvanam/shared';
import { inTransaction, oid, type Tenant, type Tx } from '../../common/db.js';
import { conflict, notFound, rule } from '../../common/errors.js';
import type { Staff } from '../../common/http.js';
import { audit } from '../audit/audit.js';
import { sessions } from '../sessions/session.models.js';
import { tables, type TableDoc } from './table.model.js';

const dto = (t: TableDoc) => ({ id: String(t._id), label: t.label, seats: t.seats, status: t.status });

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
      const before = await tables.findOne(s, { _id: oid(id) }, tx);
      if (!before) throw notFound('That table');
      if (before.inUse) await checkLabel(tx, s, input.label, id);
      const t = (await tables.update(s, { _id: before._id }, { $set: input, $inc: { version: 1 } }, tx))!;
      await audit(tx, s, 'table.updated', t._id, { before: dto(before), after: dto(t) });
      tx.emit('table.session.updated', s.outletId, t._id, t.version);
      return dto(t);
    });
  },
  async setStatus(s: Staff, id: string, status: TableDoc['status']) {
    return inTransaction(async (tx) => {
      const before = await tables.findOne(s, { _id: oid(id) }, tx);
      if (!before) throw notFound('That table');
      if (status !== 'active' && (await sessions.findOne(s, { active: true, tableIds: before._id }, tx)))
        throw rule('TABLE_OCCUPIED', `${before.label} is occupied. Bill or release it first.`);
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
};
