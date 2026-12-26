import { nameKey, type PublicMenu } from '@ahvanam/shared';

export type Item = PublicMenu['items'][number];
export type Words = Item['name'];
export type Food = 'veg' | 'non_veg' | 'all';
export interface Place {
  id: string;
  name: Words;
  items: Item[];
  kind: Kind;
  /** The first photo of a dish in it. Without one the page draws a picture for its kind. */
  photo: string | null;
}
export interface Group {
  key: string;
  name: Words;
  places: Place[];
}
export type Kind =
  | 'soup'
  | 'starter'
  | 'fish'
  | 'grill'
  | 'bread'
  | 'biryani'
  | 'rice'
  | 'curry'
  | 'meal'
  | 'dessert'
  | 'ice'
  | 'drink'
  | 'play'
  | 'other';

const GROUPS: [string, Words][] = [
  ['start', { en: 'Soups & Starters', te: 'సూప్స్, స్టార్టర్స్' }],
  ['grill', { en: 'Tandoori & Breads', te: 'తందూరి, బ్రెడ్స్' }],
  ['rice', { en: 'Biryani & Rice', te: 'బిర్యానీ, రైస్' }],
  ['curry', { en: 'Curries & Meals', te: 'కర్రీలు, మీల్స్' }],
  ['sweet', { en: 'Sweets & Drinks', te: 'స్వీట్లు, డ్రింక్స్' }],
  ['more', { en: 'More', te: 'మరిన్ని' }],
];
/**
 * Where a category stands on the page, read from its own name. The first match wins. It only decides the
 * order and the drawing: a name nobody thought of goes to "More" and is never lost.
 */
const RULES: [RegExp, Kind, string][] = [
  [/soup|rasam|shorba/, 'soup', 'start'],
  [/ice ?cream|kulfi|sundae|falooda/, 'ice', 'sweet'],
  [/shake|mo[ck]+tail|drink|beverage|juice|lassi|soda|cool|tea|coffee/, 'drink', 'sweet'],
  [/dessert|sweet|cake|pastr/, 'dessert', 'sweet'],
  [/tandoor|kebab|kabab|grill|barbe/, 'grill', 'grill'],
  [/bread|roti|naan|kulcha|paratha/, 'bread', 'grill'],
  [/bir[iy]+an|pula[vo]|pilaf/, 'biryani', 'rice'],
  [/rice|noo?d|pasta/, 'rice', 'rice'],
  [/sea ?food|fish|prawn/, 'fish', 'start'],
  [/starter|snack|appeti[sz]er|salad|chaat/, 'starter', 'start'],
  [/meal|thali|combo|platter/, 'meal', 'curry'],
  [/curr[yi]|gravy|dal|main course|special (item|tiem)|special$/, 'curry', 'curry'],
  [/cricket|game|play|sport/, 'play', 'more'],
];
export function placeOf(name: string): { kind: Kind; group: string } {
  const key = nameKey(name);
  const hit = RULES.find(([r]) => r.test(key));
  return hit ? { kind: hit[1], group: hit[2] } : { kind: 'other', group: 'more' };
}

/** Names typed in one case, such as "PANEER TIKKA" or "milk shakes", are easier to read as "Paneer Tikka". */
export function tidy(name: string): string {
  const s = name
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/(\S)\(/g, '$1 (');
  const letters = s.replace(/[^A-Za-z]/g, '');
  if (!letters || (letters !== letters.toUpperCase() && letters !== letters.toLowerCase())) return s;
  return s.toLowerCase().replace(/(^|[\s(\-+&/])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
}

const inFood = (i: Item, food: Food) => food === 'all' || i.diet === food;
/** Every dish once, in its category, in the order the restaurant chose. Empty categories are left out. */
export function arrange(menu: PublicMenu, food: Food): Group[] {
  const known = new Set(menu.categories.map((c) => c.id));
  const lost = menu.items.filter((i) => !known.has(i.categoryId));
  const all = [
    ...menu.categories.map((c) => ({ ...c, items: menu.items.filter((i) => i.categoryId === c.id) })),
    { id: 'other', name: { en: 'Other dishes', te: 'ఇతర వంటకాలు' }, items: lost },
  ];
  const places = all.map((c) => {
    const items = c.items.filter((i) => inFood(i, food));
    return {
      group: placeOf(c.name.en).group,
      place: {
        id: c.id,
        name: c.name,
        items,
        kind: placeOf(c.name.en).kind,
        photo: items.find((i) => i.photoUrl)?.photoUrl ?? null,
      },
    };
  });
  return GROUPS.map(([key, name]) => ({
    key,
    name,
    places: places.filter((p) => p.group === key && p.place.items.length).map((p) => p.place),
  })).filter((g) => g.places.length);
}

/** One word as it sounds, so "paneer" also finds "PANNER" and "biryani" finds "BIRIYANI". */
const sound = (word: string) =>
  word
    .replace(/ck|c|q/g, 'k')
    .replace(/ph/g, 'f')
    .replace(/(?<=.)[aeiouy]/g, '')
    .replace(/(.)\1+/g, '$1');
const latin = (s: string) => s.split(/[^a-z0-9]+/).filter(Boolean);

/** Dishes with every word, in either language. When nothing is spelled that way, dishes that sound like it. */
export function searchDishes(items: readonly Item[], text: string): { dishes: Item[]; close: boolean } {
  const words = nameKey(text).split(' ').filter(Boolean);
  if (!words.length) return { dishes: [...items], close: false };
  const body = (i: Item) => nameKey(`${i.name.en} ${i.name.te} ${i.description.en} ${i.description.te}`);
  const exact = items.filter((i) => {
    const b = body(i);
    return words.every((w) => b.includes(w));
  });
  if (exact.length) return { dishes: exact, close: false };
  const sounds = words.flatMap(latin).map(sound);
  if (!sounds.length || sounds.some((s) => s.length < 3)) return { dishes: [], close: false };
  const dishes = items.filter((i) => {
    const name = latin(nameKey(i.name.en)).map(sound);
    return sounds.every((s) => name.some((n) => n.startsWith(s)));
  });
  return { dishes, close: dishes.length > 0 };
}

/** ImageKit makes a picture of the right size. Photos from other sites are used as they are. */
export function sized(url: string, width: number): string {
  // Unsplash, a common source of photo links, takes the width in the address.
  if (/^https:\/\/images\.unsplash\.com\/.+[?&]w=\d+/.test(url))
    return url.replace(/([?&]w=)\d+/, `$1${width}`);
  if (!/^https:\/\/ik\.imagekit\.io\//.test(url) || /[?&/]tr[=:]/.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}tr=w-${width}`;
}
