import type { Diet } from './schemas/index.js';
import { nameKey } from './validation/index.js';

interface Words {
  en: string;
  te: string;
}
interface Dish {
  categoryId: string;
  name: Words;
  diet: Diet;
  pricePaise: number | null;
  choiceLabel: Words | null;
}
export interface PortionGroup<T> {
  main: T;
  portions: { dish: T; label: Words }[];
}

export const PORTION: Words = { en: 'Portion', te: 'పరిమాణం' };
export const FULL: Words = { en: 'Full', te: 'ఫుల్' };
const HALF: Words = { en: 'Half', te: 'హాఫ్' };
/** "Soup (1/2)", "Soup(2/4)", "Kabab (HALF)" and "Biryani half". Anything else in brackets is part of the name. */
const SUFFIX = /^(.+?)\s*(?:\(\s*(\d{1,2}\s*\/\s*\d{1,2}|half|quarter)\s*\)|\s(half|quarter))$/i;

function portionLabel(suffix: string, pricePaise: number, fullPaise: number): Words {
  const s = suffix.toLowerCase().replace(/\s/g, '');
  if (s === 'half') return HALF;
  if (s === 'quarter') return { en: 'Quarter', te: 'క్వార్టర్' };
  // "1/2" can also mean one plate shared by two, which costs more than a full plate. That is not a half.
  if (s === '1/2' && pricePaise < fullPaise) return HALF;
  return { en: s, te: '' };
}

/**
 * Finds dishes that were typed in once per portion. A group needs the plain dish itself, in the same
 * category, with the same veg or non-veg mark and one price each, so two different dishes never join.
 */
export function findPortionGroups<T extends Dish>(dishes: readonly T[]): PortionGroup<T>[] {
  const id = (d: Dish, name: string) => [d.categoryId, d.diet, nameKey(name)].join('|');
  const single = dishes.filter((d) => !d.choiceLabel && d.pricePaise !== null);
  const plain = new Map(single.map((d) => [id(d, d.name.en), d]));
  const groups = new Map<T, PortionGroup<T>>();
  for (const dish of single) {
    const m = SUFFIX.exec(dish.name.en);
    const main = m && plain.get(id(dish, m[1]!));
    if (!m || !main || main === dish) continue;
    const label = portionLabel((m[2] ?? m[3])!, dish.pricePaise!, main.pricePaise!);
    const g = groups.get(main) ?? { main, portions: [] };
    if (g.portions.some((p) => p.label.en === label.en)) continue;
    g.portions.push({ dish, label });
    groups.set(main, g);
  }
  return [...groups.values()];
}
