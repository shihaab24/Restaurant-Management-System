import { formatPaise, type MenuItem } from '@ahvanam/shared';

type Priced = Pick<MenuItem, 'pricePaise' | 'options'>;
export const lowestPrice = (i: Priced) => i.pricePaise ?? Math.min(...i.options.map((o) => o.pricePaise));
export const priceText = (i: Priced) =>
  i.pricePaise === null ? `from ${formatPaise(lowestPrice(i))}` : formatPaise(i.pricePaise);
