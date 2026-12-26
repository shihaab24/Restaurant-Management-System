import { formatPaise, type MenuItem } from '@ahvanam/shared';

type Priced = Pick<MenuItem, 'pricePaise' | 'options'>;
export const lowestPrice = (i: Priced) => i.pricePaise ?? Math.min(...i.options.map((o) => o.pricePaise));
export const priceText = (i: Priced) =>
  i.pricePaise === null ? `from ${formatPaise(lowestPrice(i))}` : formatPaise(i.pricePaise);

/** The photo to show: an upload always comes before a link (§7). */
export const photoOf = (i: Pick<MenuItem, 'imageUrl' | 'imageLink'>) => i.imageUrl ?? i.imageLink;
/** "Veg" says what kind of food it is. It is not a place on the menu, such as Starters. */
export const isFoodType = (name: string) =>
  /^(pure )?(veg|non ?veg|vegetarian|non ?vegetarian|egg)$/i.test(name.replace(/[-_\s]+/g, ' ').trim());
