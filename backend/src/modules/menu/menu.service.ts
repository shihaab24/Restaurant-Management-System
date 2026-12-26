import type { z } from 'zod';
import { FULL, PORTION, dietOf, findPortionGroups, nameKey, type ItemInput, type api } from '@ahvanam/shared';
import { inTransaction, newId, oid, type Id, type Tenant, type Tx } from '../../common/db.js';
import { conflict, notFound, rule } from '../../common/errors.js';
import type { Staff } from '../../common/http.js';
import { assertStoredImage } from '../../integrations/images/images.js';
import { audit } from '../audit/audit.js';
import { categories, items, type CategoryDoc, type ItemDoc, type OptionDoc } from './menu.models.js';

const same = (a: string, b: string) => nameKey(a) === nameKey(b);
const option = (o: OptionDoc) => ({ id: String(o._id), name: o.name, pricePaise: o.pricePaise });
export const itemDto = (i: ItemDoc): z.input<typeof api.menuItem> => ({
  id: String(i._id),
  categoryId: String(i.categoryId),
  name: i.name,
  description: i.description,
  diet: dietOf(i.diet),
  imageUrl: i.imageUrl,
  imageLink: i.imageLink ?? null,
  displayOrder: i.displayOrder,
  version: i.version ?? 0,
  state: i.state,
  choiceLabel: i.choiceLabel,
  pricePaise: i.pricePaise,
  options: i.options.map(option),
  addOns: i.addOns.map(option),
});
type DishDto = ReturnType<typeof itemDto>;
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
  nameKey: existing?.state === 'archived' ? null : nameKey(input.name.en),
  description: input.description,
  categoryId: oid(input.categoryId),
  diet: input.diet,
  imageUrl: input.imageUrl,
  imageLink: input.imageLink,
  displayOrder: input.displayOrder,
  choiceLabel: input.choiceLabel,
  pricePaise: input.choiceLabel ? null : input.pricePaise,
  options: options(input.options, existing?.options),
  addOns: options(input.addOns, existing?.addOns),
});

async function checkName(tx: Tx, t: Tenant, categoryId: Id, name: string, id?: Id) {
  const clash = (await items.find(t, { categoryId, state: { $ne: 'archived' } }, tx)).find(
    (i) => same(i.name.en, name) && !(id && i._id.equals(id)),
  );
  if (clash) throw conflict('NAME_IN_USE', `${clash.name.en} is already in this category`);
}
async function checkItem(tx: Tx, t: Tenant, input: ItemInput, existing?: ItemDoc) {
  // A photo that is already on the dish may stay, also when it came from an older photo account.
  if (input.imageUrl !== existing?.imageUrl) assertStoredImage(input.imageUrl);
  if (!(await categories.findOne(t, { _id: oid(input.categoryId) }, tx))) throw notFound('That category');
  if (existing?.state !== 'archived')
    await checkName(tx, t, oid(input.categoryId), input.name.en, existing?._id);
}
const changedSince = (seen: number | undefined, doc: { version?: number }) =>
  seen !== undefined && seen !== (doc.version ?? 0);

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
        archivedCount: all.filter((i) => i.categoryId.equals(c._id) && i.state === 'archived').length,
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
        ? await categories.update(
            s,
            { _id: oid(id) },
            { $set: { name: input.name, nameKey: nameKey(input.name.en) } },
            tx,
          )
        : await categories.create(
            s,
            {
              name: input.name,
              nameKey: nameKey(input.name.en),
              order: Math.max(-1, ...all.map((c) => c.order)) + 1,
            },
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
      const [n, archived] = [
        await items.count(s, { categoryId: c._id }, tx),
        await items.count(s, { categoryId: c._id, state: 'archived' }, tx),
      ];
      if (n)
        throw rule(
          'CATEGORY_NOT_EMPTY',
          `Move the ${n === 1 ? '1 dish' : `${n} dishes`} in ${c.name.en} first${archived ? ` (${archived} archived)` : ''}.`,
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
      if (changedSince(input.expectedVersion, before))
        throw conflict(
          'DISH_CHANGED',
          `Someone else changed ${before.name.en}. Open it again to see their version.`,
        );
      await checkItem(tx, s, input, before);
      const after = await items.update(
        s,
        { _id: before._id },
        { $set: itemFields(input, before), $inc: { version: 1 } },
        tx,
      );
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
      if (before.state === 'archived' && state !== 'archived')
        await checkName(tx, s, before.categoryId, before.name.en, before._id);
      const after = await items.update(
        s,
        { _id: before._id },
        {
          $set: { state, nameKey: state === 'archived' ? null : nameKey(before.name.en) },
          $inc: { version: 1 },
        },
        tx,
      );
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
      const result = { categories: 0, items: 0, skipped: 0, archived: 0 };
      const fresh: Parameters<typeof items.createMany>[1] = [];
      let order = Math.max(-1, ...mine.map((c) => c.order)) + 1;
      for (const c of theirCats) {
        let target = mine.find((m) => same(m.name.en, c.name.en));
        if (!target) {
          target = await categories.create(
            s,
            { name: c.name, nameKey: nameKey(c.name.en), order: order++ },
            tx,
          );
          result.categories++;
        }
        for (const i of theirItems.filter((x) => x.categoryId.equals(c._id))) {
          const mineNow = myItems.filter(
            (m) => m.categoryId.equals(target._id) && same(m.name.en, i.name.en),
          );
          if (mineNow.length) {
            result.skipped++;
            if (mineNow.every((m) => m.state === 'archived')) result.archived++;
            continue;
          }
          const copy = (o: OptionDoc[]) =>
            o.map((x) => ({ name: x.name, pricePaise: x.pricePaise, _id: newId() }));
          fresh.push({
            categoryId: target._id,
            name: i.name,
            nameKey: nameKey(i.name.en),
            description: i.description,
            diet: dietOf(i.diet),
            imageUrl: i.imageUrl,
            imageLink: i.imageLink ?? null,
            displayOrder: i.displayOrder,
            state: i.state,
            choiceLabel: i.choiceLabel,
            pricePaise: i.pricePaise,
            options: copy(i.options),
            addOns: copy(i.addOns),
          });
          result.items++;
        }
      }
      await items.createMany(s, fresh, tx);
      await audit(tx, s, 'menu.copied', s.outletId, { after: { from: from.outletId, ...result } });
      tx.emit('menu.item.changed', s.outletId, s.outletId);
      return result;
    });
  },

  /** Dishes that were typed in once per portion, for the admin to look at before joining them. */
  async portions(s: Staff): Promise<z.input<typeof api.portionGroups>> {
    const [cats, all] = await Promise.all([
      categories.find(s),
      items.find(s, { state: { $ne: 'archived' } }, { sort: { displayOrder: 1, _id: 1 } }),
    ]);
    const priced = (i: DishDto, label: string) => ({
      itemId: i.id,
      name: i.name.en,
      label,
      pricePaise: i.pricePaise!,
    });
    return {
      groups: findPortionGroups(all.map(itemDto)).map((g) => ({
        itemId: g.main.id,
        name: g.main.name.en,
        category: cats.find((c) => String(c._id) === g.main.categoryId)?.name.en ?? '',
        portions: [priced(g.main, FULL.en), ...g.portions.map((p) => priced(p.dish, p.label.en))],
      })),
    };
  },
  /** Turns the portions into choices of the main dish. The separate dishes are archived, not deleted. */
  async joinPortions(s: Staff, itemIds: string[]): Promise<z.input<typeof api.joinResult>> {
    return inTransaction(async (tx) => {
      const all = await items.find(
        s,
        { state: { $ne: 'archived' } },
        { ...tx, sort: { displayOrder: 1, _id: 1 } },
      );
      const groups = findPortionGroups(all.map(itemDto)).filter((g) => itemIds.includes(g.main.id));
      if (groups.length !== new Set(itemIds).size)
        throw conflict('MENU_CHANGED', 'The menu has changed. Look at the portions again.');
      const archived = groups.flatMap((g) => g.portions.map((p) => oid(p.dish.id)));
      await items.updateEach(
        s,
        [
          ...groups.map((g) => ({
            id: oid(g.main.id),
            change: {
              $set: {
                choiceLabel: PORTION,
                pricePaise: null,
                options: [
                  { _id: newId(), name: FULL, pricePaise: g.main.pricePaise! },
                  ...g.portions.map((p) => ({ _id: newId(), name: p.label, pricePaise: p.dish.pricePaise! })),
                ],
              },
              $inc: { version: 1 },
            },
          })),
          ...archived.map((id) => ({
            id,
            change: { $set: { state: 'archived' as const, nameKey: null }, $inc: { version: 1 } },
          })),
        ],
        tx,
      );
      const result = { dishes: groups.length, archived: archived.length };
      await audit(tx, s, 'menu.portions.joined', s.outletId, {
        after: { ...result, dishIds: itemIds, archivedIds: archived.map(String) },
      });
      tx.emit('menu.item.changed', s.outletId, s.outletId);
      return result;
    });
  },
};
