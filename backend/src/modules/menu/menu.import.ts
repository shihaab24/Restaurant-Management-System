import {
  api,
  cleanText,
  dietOf,
  nameKey,
  parseRupees,
  type ImportResult,
  type ItemInput,
} from '@ahvanam/shared';
import { inTransaction, newId } from '../../common/db.js';
import { rule } from '../../common/errors.js';
import type { Staff } from '../../common/http.js';
import { audit } from '../audit/audit.js';
import { categories, items, type CategoryDoc, type ItemDoc, type Words } from './menu.models.js';
import { itemFields } from './menu.service.js';

/** Reads CSV with quoted fields. Returns each row with the line it starts on. */
export function parseCsv(text: string): { line: number; cells: string[] }[] {
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let start = 1;
  const end = () => {
    cells.push(cell.trim());
    if (cells.some(Boolean)) rows.push({ line: start, cells });
    cells = [];
    cell = '';
  };
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
      if (c === '\n') line++;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      cells.push(cell.trim());
      cell = '';
    } else if (c === '\n') {
      end();
      start = ++line;
    } else if (c !== '\r') cell += c;
  }
  end();
  return rows;
}

const COLUMNS = [
  'category',
  'category_te',
  'name',
  'name_te',
  'description',
  'description_te',
  'diet',
  'choice',
  'choice_te',
  'option',
  'option_te',
  'price',
  'add_on',
  'add_on_te',
  'image_url',
] as const;
/** Other names people give the photo column. */
const PHOTO_COLUMN = /^(image|photo|picture)(_(url|link|address))?$/;
const REQUIRED = ['category', 'name', 'diet', 'price'] as const;
type Row = Record<(typeof COLUMNS)[number], string>;
const DIET: Record<string, ItemInput['diet']> = {
  veg: 'veg',
  'non-veg': 'non_veg',
  'non veg': 'non_veg',
  non_veg: 'non_veg',
  nonveg: 'non_veg',
  // Egg dishes count as non-veg.
  egg: 'non_veg',
};
const key = (...v: string[]) => v.map(nameKey).join('\u0000');

interface Draft {
  line: number;
  category: Words;
  input: ItemInput;
}
/** One row per dish, plus one row for each further portion and each add-on. */
export function readMenuFile(csv: string): {
  drafts: Draft[];
  problems: ImportResult['problems'];
  notes: string[];
} {
  const problems: ImportResult['problems'] = [];
  const notes: string[] = [];
  const [head, ...rows] = parseCsv(csv);
  const names = (head?.cells ?? []).map((h) => {
    const name = h.toLowerCase().replace(/[\s-]+/g, '_');
    return PHOTO_COLUMN.test(name) ? 'image_url' : name;
  });
  const missing = REQUIRED.filter((c) => !names.includes(c));
  if (missing.length)
    return {
      drafts: [],
      notes,
      problems: [{ line: 1, message: `The first row needs these columns: ${missing.join(', ')}` }],
    };
  const unused = names.flatMap((n, i) =>
    COLUMNS.some((c) => c === n) || rows.every((r) => !r.cells[i])
      ? []
      : [head!.cells[i] || `column ${i + 1}`],
  );
  if (unused.length)
    notes.push(
      `${unused.length === 1 ? 'This column is' : 'These columns are'} not used: ${unused.join(', ')}`,
    );
  const drafts = new Map<string, Draft>();
  const badPhotos = new Map<string, string>();
  for (const { line, cells } of rows) {
    const r = Object.fromEntries(COLUMNS.map((c) => [c, cleanText(cells[names.indexOf(c)] ?? '')])) as Row;
    const say = (message: string) => problems.push({ line, message });
    const pricePaise = parseRupees(r.price);
    if (!r.category || !r.name) {
      say('Category and name are needed on every row');
      continue;
    }
    if (pricePaise === null) {
      say(`${r.name}: "${r.price}" is not a price`);
      continue;
    }
    const k = key(r.category, r.name);
    let d = drafts.get(k);
    if (!d) {
      const diet = DIET[r.diet.toLowerCase()];
      if (!diet) {
        say(`${r.name}: diet must be veg, non-veg or egg`);
        continue;
      }
      d = {
        line,
        category: { en: r.category, te: r.category_te },
        input: {
          name: { en: r.name, te: r.name_te },
          description: { en: r.description, te: r.description_te },
          categoryId: '0'.repeat(24),
          diet,
          imageUrl: null,
          imageLink: null,
          displayOrder: drafts.size,
          choiceLabel: null,
          pricePaise: null,
          options: [],
          addOns: [],
        },
      };
      drafts.set(k, d);
    }
    const i = d.input;
    // One photo for the dish. It may stand on any of its rows.
    if (r.image_url && !i.imageLink) {
      const link = api.photoLink.safeParse(r.image_url);
      if (link.success) i.imageLink = link.data;
      else if (!badPhotos.has(k)) badPhotos.set(k, `${i.name.en} (line ${line})`);
    }
    if (r.add_on) i.addOns.push({ name: { en: r.add_on, te: r.add_on_te }, pricePaise });
    else if (r.option) {
      i.choiceLabel ??= { en: r.choice || 'Portion', te: r.choice_te };
      i.options.push({ name: { en: r.option, te: r.option_te }, pricePaise });
    } else if (i.pricePaise !== null || i.options.length) say(`${r.name} is listed twice in ${r.category}`);
    else i.pricePaise = pricePaise;
  }
  for (const [k, d] of drafts) if (d.input.imageLink) badPhotos.delete(k);
  if (badPhotos.size) {
    const named = [...badPhotos.values()].slice(0, 5);
    notes.push(
      `${badPhotos.size === 1 ? '1 photo link is' : `${badPhotos.size} photo links are`} not used, because a link must start with https://: ${named.join(', ')}${badPhotos.size > 5 ? ' and more' : ''}. The dishes are saved without it.`,
    );
  }
  const longCategories = new Set<string>();
  for (const d of drafts.values()) {
    if (d.input.choiceLabel && d.input.pricePaise !== null)
      problems.push({
        line: d.line,
        message: `${d.input.name.en}: it has a plain price and also portions. Give the plain price a portion name, such as Full.`,
      });
    const category = api.categoryInput.safeParse({ name: d.category });
    if (category.success) d.category = category.data.name;
    else if (!longCategories.has(key(d.category.en))) {
      longCategories.add(key(d.category.en));
      problems.push({
        line: d.line,
        message: `Category ${d.category.en.slice(0, 40)}: ${category.error.issues[0]!.message}`,
      });
    }
    const checked = api.itemInput.safeParse(d.input);
    if (checked.success) d.input = checked.data;
    else problems.push({ line: d.line, message: `${d.input.name.en}: ${checked.error.issues[0]!.message}` });
  }
  return { drafts: [...drafts.values()], problems, notes };
}

const comparable = (
  i: Pick<ItemDoc, 'name' | 'description' | 'diet' | 'imageLink' | 'choiceLabel' | 'pricePaise'> & {
    options: { name: Words; pricePaise: number }[];
    addOns: { name: Words; pricePaise: number }[];
  },
) => {
  const w = (x: Words | null) => x && [x.en, x.te];
  const o = (x: { name: Words; pricePaise: number }[]) => x.map((v) => [w(v.name), v.pricePaise]);
  return JSON.stringify([
    w(i.name),
    w(i.description),
    dietOf(i.diet),
    i.imageLink ?? null,
    w(i.choiceLabel),
    i.pricePaise,
    o(i.options),
    o(i.addOns),
  ]);
};

/**
 * A dry run shows every change and saves nothing. Dishes are matched by name, so running the same file twice
 * changes nothing the second time. That also makes it safe to try again when an answer never arrived.
 * Everything is saved in a few large steps, because one step per dish takes minutes on a distant database.
 */
export async function importMenu(s: Staff, csv: string, dryRun: boolean): Promise<ImportResult> {
  const { drafts, problems, notes } = readMenuFile(csv);
  if (!dryRun && problems.length)
    throw rule('IMPORT_HAS_PROBLEMS', 'Fix the problems in the file first', { problems });
  const loaded = [...notes];
  return inTransaction(async (tx) => {
    // The work may run again after a clash, so it starts from the same notes each time.
    const notes = [...loaded];
    const cats: CategoryDoc[] = await categories.find(s, {}, tx);
    const existing = await items.find(s, {}, tx);
    let order = Math.max(-1, ...cats.map((c) => c.order)) + 1;
    const rows: ImportResult['rows'] = [];
    let covered = 0;
    const newCategories: CategoryDoc[] = [];
    const newItems: Parameters<typeof items.createMany>[1] = [];
    const changes: Parameters<typeof items.updateEach>[1] = [];
    for (const { category, input } of drafts) {
      let cat = cats.find((c) => key(c.name.en) === key(category.en));
      const matches = cat
        ? existing.filter((i) => i.categoryId.equals(cat!._id) && key(i.name.en) === key(input.name.en))
        : [];
      // An archived dish is only a match when no dish on the menu has the name.
      const current = matches.find((i) => i.state !== 'archived') ?? matches[0];
      // A dish without a photo in the file keeps the one it has.
      const imageLink = input.imageLink ?? current?.imageLink ?? null;
      if (input.imageLink && current?.imageUrl) covered++;
      const action = !current
        ? 'create'
        : comparable(current) ===
            comparable({ ...input, imageLink, pricePaise: input.choiceLabel ? null : input.pricePaise })
          ? 'unchanged'
          : 'update';
      const priced = (o: ItemInput['options']) =>
        o.map((x) => ({ name: x.name.en, pricePaise: x.pricePaise }));
      rows.push({
        action,
        archived: current?.state === 'archived',
        category: category.en,
        name: input.name.en,
        telugu: input.name.te,
        diet: input.diet,
        photo: current?.imageUrl ?? imageLink,
        prices: input.choiceLabel ? priced(input.options) : [{ name: '', pricePaise: input.pricePaise ?? 0 }],
        addOns: priced(input.addOns),
      });
      if (dryRun || action === 'unchanged') continue;
      if (!cat) {
        cat = {
          _id: newId(),
          organizationId: s.organizationId,
          outletId: s.outletId,
          name: category,
          nameKey: nameKey(category.en),
          order: order++,
        };
        cats.push(cat);
        newCategories.push(cat);
      }
      const reuse = (o: ItemInput['options'], old: ItemDoc['options'] = []) =>
        o.map((x) => ({
          ...x,
          id: String(old.find((e) => key(e.name.en) === key(x.name.en))?._id ?? '') || undefined,
        }));
      const fields = itemFields(
        {
          ...input,
          categoryId: String(cat._id),
          imageUrl: current?.imageUrl ?? null,
          imageLink,
          displayOrder: current?.displayOrder ?? input.displayOrder,
          options: reuse(input.options, current?.options),
          addOns: reuse(input.addOns, current?.addOns),
        },
        current,
      );
      if (current) changes.push({ id: current._id, change: { $set: fields, $inc: { version: 1 } } });
      else newItems.push({ ...fields, state: 'visible' });
    }
    await categories.createMany(s, newCategories, tx);
    await items.createMany(s, newItems, tx);
    await items.updateEach(s, changes, tx);
    const archived = rows.filter((r) => r.archived).length;
    if (archived)
      notes.push(
        `${archived === 1 ? '1 dish in the file is' : `${archived} dishes in the file are`} archived here. They stay archived until you restore them.`,
      );
    if (covered)
      notes.push(
        `${covered === 1 ? '1 dish has' : `${covered} dishes have`} an uploaded photo. Guests keep seeing the upload, not the link from the file.`,
      );
    const counts = { create: 0, update: 0, unchanged: 0 };
    rows.forEach((r) => counts[r.action]++);
    if (!dryRun) {
      await audit(tx, s, 'menu.imported', s.outletId, { after: counts });
      tx.emit('menu.item.changed', s.outletId, s.outletId);
    }
    return { dryRun, rows, problems, notes, counts };
  });
}
