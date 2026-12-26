import { Schema, model } from 'mongoose';
import { ITEM_STATES } from '@ahvanam/shared';
import { tenantFields, tenantRepository, type Id, type Tenant, type Tx } from '../../common/db.js';

export interface Words {
  en: string;
  te: string;
}
export interface OptionDoc {
  _id: Id;
  name: Words;
  pricePaise: number;
}
export interface CategoryDoc extends Tenant {
  _id: Id;
  name: Words;
  /** The name as people compare it. Unique in an outlet, so two saves at the same moment cannot both win. */
  nameKey?: string;
  order: number;
}
export interface ItemDoc extends Tenant {
  _id: Id;
  categoryId: Id;
  name: Words;
  /** Unique in a category. Archived dishes and dishes saved before this field existed have none. */
  nameKey?: string | null;
  description: Words;
  /** 'egg' only in older records. Read it through dietOf(). */
  diet: 'veg' | 'non_veg' | 'egg';
  /** An uploaded photo. It is shown before imageLink. */
  imageUrl: string | null;
  /** A photo on another website. Older records have no such field. */
  imageLink?: string | null;
  displayOrder: number;
  state: (typeof ITEM_STATES)[number];
  choiceLabel: Words | null;
  pricePaise: number | null;
  options: OptionDoc[];
  addOns: OptionDoc[];
  /** Goes up with each change. Older records have none, which counts as 0. */
  version?: number;
}
const words = { en: { type: String, default: '' }, te: { type: String, default: '' } };
const option = { name: words, pricePaise: { type: Number, required: true, min: 0 } };
const category = new Schema<CategoryDoc>(
  { ...tenantFields, name: words, nameKey: String, order: { type: Number, default: 0 } },
  { timestamps: true, collection: 'menuCategories' },
);
category.index({ outletId: 1, order: 1 });
// Partial, so records that were saved before nameKey existed can never stop the server from starting.
const onlyKeyed = { partialFilterExpression: { nameKey: { $type: 'string' } } };
category.index({ outletId: 1, nameKey: 1 }, { unique: true, ...onlyKeyed });
const item = new Schema<ItemDoc>(
  {
    ...tenantFields,
    categoryId: { type: Schema.Types.ObjectId, required: true },
    name: words,
    nameKey: { type: String, default: null },
    description: words,
    diet: { type: String, enum: ['veg', 'non_veg', 'egg'], required: true },
    imageUrl: { type: String, default: null },
    imageLink: { type: String, default: null },
    displayOrder: { type: Number, default: 0 },
    state: { type: String, enum: ITEM_STATES, default: 'visible' },
    choiceLabel: { type: new Schema(words, { _id: false }), default: null },
    pricePaise: { type: Number, default: null },
    options: { type: [option], default: [] },
    addOns: { type: [option], default: [] },
    version: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'menuItems' },
);
item.index({ outletId: 1, categoryId: 1, displayOrder: 1 });
item.index({ outletId: 1, categoryId: 1, nameKey: 1 }, { unique: true, ...onlyKeyed });
export const Category = model<CategoryDoc>('Category', category);
export const Item = model<ItemDoc>('Item', item);
export const categories = {
  ...tenantRepository(Category),
  remove: (t: Tenant, id: Id, tx: Tx) =>
    Category.deleteOne(
      { _id: id, organizationId: t.organizationId, outletId: t.outletId },
      { session: tx.session },
    ).exec(),
};
export const items = tenantRepository(Item);
