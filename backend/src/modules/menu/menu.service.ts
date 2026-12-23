import type { z } from 'zod';
import type { ItemInput, api } from '@ahvanam/shared';
import { inTransaction, newId, oid, type Id, type Tenant, type Tx } from '../../common/db.js';
import { conflict, notFound, rule } from '../../common/errors.js';
import type { Staff } from '../../common/http.js';
import { assertStoredImage } from '../../integrations/images/images.js';
import { audit } from '../audit/audit.js';
import { categories, items, type CategoryDoc, type ItemDoc, type OptionDoc } from './menu.models.js';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const option = (o: OptionDoc) => ({ id: String(o._id), name: o.name, pricePaise: o.pricePaise });
export const itemDto = (i: ItemDoc): z.input<typeof api.menuItem> => ({
  id: String(i._id),
  categoryId: String(i.categoryId),
  name: i.name,
  description: i.description,
  diet: i.diet,
  imageUrl: i.imageUrl,
  displayOrder: i.displayOrder,
  state: i.state,
  choiceLabel: i.choiceLabel,
  pricePaise: i.pricePaise,
  options: i.options.map(option),
  addOns: i.addOns.map(option),
});
const byOrder = (a: ItemDoc, b: ItemDoc) =>
  a.displayOrder - b.displayOrder || a.name.en.localeCompare(b.name.en);

/** Keeps the id of an option that still exists, so carts holding it stay valid. */
const options = (input: ItemInput['options'], existing: OptionDoc[] = []): OptionDoc[] =>
  input.map((o) => ({
    _id: existing.find((e) => String(e._id) === o.id)?._id ?? newId(),
    name: o.name,
    pricePaise: o.pricePaise,
  }));
export const itemFields = (input: ItemInput, existing?: ItemDoc) => ({
  name: input.name,
  description: input.description,
  categoryId: oid(input.categoryId),
  diet: input.diet,
  imageUrl: input.imageUrl,
  displayOrder: input.displayOrder,
  choiceLabel: input.choiceLabel,
  pricePaise: input.choiceLabel ? null : input.pricePaise,
  options: options(input.options, existing?.options),
  addOns: options(input.addOns, existing?.addOns),
});

async function checkItem(tx: Tx, t: Tenant, input: ItemInput, id?: Id) {
  assertStoredImage(input.imageUrl);
  if (!(await categories.findOne(t, { _id: oid(input.categoryId) }, tx))) throw notFound('That category');
  const clash = (
    await items.find(t, { categoryId: oid(input.categoryId), state: { $ne: 'archived' } }, tx)
  ).find((i) => same(i.name.en, input.name.en) && !(id && i._id.equals(id)));
  if (clash) throw conflict('NAME_IN_USE', `${clash.name.en} is already in this category`);
}

export const menuService = {
  async get(s: Staff): Promise<z.input<typeof api.menu>> {
    // Only people who manage the menu see hidden and archived items.
    const filter = s.role === 'admin' ? {} : { state: 'visible' as const };
    const [cats, all] = await Promise.all([
      categories.find(s, {}, { sort: { order: 1, _id: 1 } }),
      items.find(s, filter),
    ]);
    return {
      categories: cats.map((c) => ({
        id: String(c._id),
        name: c.name,
        order: c.order,
        itemCount: all.filter((i) => i.categoryId.equals(c._id) && i.state !== 'archived').length,
      })),
      items: all.sort(byOrder).map(itemDto),
    };
  },

  async saveCategory(s: Staff, id: string | null, input: z.output<typeof api.categoryInput>) {
    await inTransaction(async (tx) => {
      const all = await categories.find(s, {}, tx);
      if (all.some((c) => same(c.name.en, input.name.en) && String(c._id) !== id))
        throw conflict('NAME_IN_USE', `There is already a category called ${input.name.en}`);
      const saved: CategoryDoc | null = id
        ? await categories.update(s, { _id: oid(id) }, { $set: { name: input.name } }, tx)
        : await categories.create(
            s,
            { name: input.name, order: Math.max(-1, ...all.map((c) => c.order)) + 1 },
            tx,
          );
      if (!saved) throw notFound('That category');
      await audit(tx, s, id ? 'menu.category.updated' : 'menu.category.created', saved._id, { after: input });
      tx.emit('menu.item.changed', s.outletId, saved._id);
    });
    return menuService.get(s);
  },
  async orderCategories(s: Staff, ids: string[]) {
    await inTransaction(async (tx) => {
      for (const [order, id] of ids.entries())
        if (!(await categories.update(s, { _id: oid(id) }, { $set: { order } }, tx)))
          throw notFound('That category');
      await audit(tx, s, 'menu.categories.reordered', s.outletId, { after: ids });
      tx.emit('menu.item.changed', s.outletId, s.outletId);
    });
    return menuService.get(s);
  },
  async removeCategory(s: Staff, id: string) {
    await inTransaction(async (tx) => {
      const c = await categories.findOne(s, { _id: oid(id) }, tx);
      if (!c) throw notFound('That category');
      const n = await items.count(s, { categoryId: c._id }, tx);
      if (n)
        throw rule(
          'CATEGORY_NOT_EMPTY',
          `Move the ${n} dishes in ${c.name.en} first. Archived dishes count too.`,
        );
      await categories.remove(s, c._id, tx);
      await audit(tx, s, 'menu.category.removed', c._id, { before: c.name });
      tx.emit('menu.item.changed', s.outletId, c._id);
    });
    return menuService.get(s);
  },

  async createItem(s: Staff, input: ItemInput) {
    return inTransaction(async (tx) => {
      await checkItem(tx, s, input);
      const made = await items.create(s, { ...itemFields(input), state: 'visible' }, tx);
      await audit(tx, s, 'menu.item.created', made._id, { after: itemDto(made) });
      tx.emit('menu.item.changed', s.outletId, made._id);
      return itemDto(made);
    });
  },
  async updateItem(s: Staff, id: string, input: ItemInput) {
    return inTransaction(async (tx) => {
      const before = await items.findOne(s, { _id: oid(id) }, tx);
      if (!before) throw notFound('That dish');
      await checkItem(tx, s, input, before._id);
      const after = await items.update(s, { _id: before._id }, { $set: itemFields(input, before) }, tx);
      await audit(tx, s, 'menu.item.updated', before._id, {
        before: itemDto(before),
        after: itemDto(after!),
      });
      tx.emit('menu.item.changed', s.outletId, before._id);
      return itemDto(after!);
    });
  },
  async setState(s: Staff, id: string, state: ItemDoc['state']) {
    return inTransaction(async (tx) => {
      const before = await items.findOne(s, { _id: oid(id) }, tx);
      if (!before) throw notFound('That dish');
      const after = await items.update(s, { _id: before._id }, { $set: { state } }, tx);
      await audit(tx, s, 'menu.item.state_changed', before._id, { before: before.state, after: state });
      tx.emit('menu.item.changed', s.outletId, before._id);
      return itemDto(after!);
    });
  },

  /** Adds what is missing. A dish already here keeps this outlet's own version. */
  async copyFrom(s: Staff, from: Tenant): Promise<z.input<typeof api.copyResult>> {
    if (from.outletId.equals(s.outletId)) throw rule('SAME_OUTLET', 'Choose a different outlet to copy from');
    return inTransaction(async (tx) => {
      const [theirCats, theirItems, mine, myItems] = [
        await categories.find(from, {}, { ...tx, sort: { order: 1 } }),
        await items.find(from, { state: { $ne: 'archived' } }, tx),
        await categories.find(s, {}, tx),
        await items.find(s, {}, tx),
      ];
      const result = { categories: 0, items: 0, skipped: 0 };
      let order = Math.max(-1, ...mine.map((c) => c.order)) + 1;
      for (const c of theirCats) {
        let target = mine.find((m) => same(m.name.en, c.name.en));
        if (!target) {
          target = await categories.create(s, { name: c.name, order: order++ }, tx);
          result.categories++;
        }
        for (const i of theirItems.filter((x) => x.categoryId.equals(c._id))) {
          if (myItems.some((m) => m.categoryId.equals(target._id) && same(m.name.en, i.name.en))) {
            result.skipped++;
            continue;
          }
          const fresh = (o: OptionDoc[]) =>
            o.map((x) => ({ name: x.name, pricePaise: x.pricePaise, _id: newId() }));
          await items.create(
            s,
            {
              categoryId: target._id,
              name: i.name,
              description: i.description,
              diet: i.diet,
              imageUrl: i.imageUrl,
              displayOrder: i.displayOrder,
              state: i.state,
              choiceLabel: i.choiceLabel,
              pricePaise: i.pricePaise,
              options: fresh(i.options),
              addOns: fresh(i.addOns),
            },
            tx,
          );
          result.items++;
        }
      }
      await audit(tx, s, 'menu.copied', s.outletId, { after: { from: from.outletId, ...result } });
      tx.emit('menu.item.changed', s.outletId, s.outletId);
      return result;
    });
  },
};
