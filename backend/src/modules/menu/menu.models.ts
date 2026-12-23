import { Schema, model } from 'mongoose';
import { DIETS, ITEM_STATES } from '@ahvanam/shared';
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
  order: number;
}
export interface ItemDoc extends Tenant {
  _id: Id;
  categoryId: Id;
  name: Words;
  description: Words;
  diet: (typeof DIETS)[number];
  imageUrl: string | null;
  displayOrder: number;
  state: (typeof ITEM_STATES)[number];
  choiceLabel: Words | null;
  pricePaise: number | null;
  options: OptionDoc[];
  addOns: OptionDoc[];
}
const words = { en: { type: String, default: '' }, te: { type: String, default: '' } };
const option = { name: words, pricePaise: { type: Number, required: true, min: 0 } };
const category = new Schema<CategoryDoc>(
  { ...tenantFields, name: words, order: { type: Number, default: 0 } },
  { timestamps: true, collection: 'menuCategories' },
);
category.index({ outletId: 1, order: 1 });
const item = new Schema<ItemDoc>(
  {
    ...tenantFields,
    categoryId: { type: Schema.Types.ObjectId, required: true },
    name: words,
    description: words,
    diet: { type: String, enum: DIETS, required: true },
    imageUrl: { type: String, default: null },
    displayOrder: { type: Number, default: 0 },
    state: { type: String, enum: ITEM_STATES, default: 'visible' },
    choiceLabel: { type: new Schema(words, { _id: false }), default: null },
    pricePaise: { type: Number, default: null },
    options: { type: [option], default: [] },
    addOns: { type: [option], default: [] },
  },
  { timestamps: true, collection: 'menuItems' },
);
item.index({ outletId: 1, categoryId: 1, displayOrder: 1 });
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
