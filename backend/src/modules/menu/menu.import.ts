import { api, parseRupees, type ImportResult, type ItemInput } from '@ahvanam/shared';
import { inTransaction } from '../../common/db.js';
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
] as const;
const REQUIRED = ['category', 'name', 'diet', 'price'] as const;
type Row = Record<(typeof COLUMNS)[number], string>;
const DIET: Record<string, ItemInput['diet']> = {
  veg: 'veg',
  'non-veg': 'non_veg',
  'non veg': 'non_veg',
  non_veg: 'non_veg',
  nonveg: 'non_veg',
  egg: 'egg',
};
const key = (...v: string[]) => v.map((x) => x.trim().toLowerCase()).join('\u0000');

interface Draft {
  line: number;
  category: Words;
  input: ItemInput;
}
/** One row per dish, plus one row for each further portion and each add-on. */
export function readMenuFile(csv: string): { drafts: Draft[]; problems: ImportResult['problems'] } {
  const problems: ImportResult['problems'] = [];
  const [head, ...rows] = parseCsv(csv);
  const names = (head?.cells ?? []).map((h) => h.toLowerCase().replace(/[\s-]+/g, '_'));
  const missing = REQUIRED.filter((c) => !names.includes(c));
  if (missing.length)
    return {
      drafts: [],
      problems: [{ line: 1, message: `The first row needs these columns: ${missing.join(', ')}` }],
    };
  const drafts = new Map<string, Draft>();
  for (const { line, cells } of rows) {
    const r = Object.fromEntries(COLUMNS.map((c) => [c, cells[names.indexOf(c)] ?? ''])) as Row;
    const say = (message: string) => problems.push({ line, message });
    const pricePaise = parseRupees(r.price.replace(/[₹,\s]/g, ''));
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
    if (r.add_on) i.addOns.push({ name: { en: r.add_on, te: r.add_on_te }, pricePaise });
    else if (r.option) {
      i.choiceLabel ??= { en: r.choice || 'Portion', te: r.choice_te };
      i.options.push({ name: { en: r.option, te: r.option_te }, pricePaise });
    } else if (i.pricePaise !== null || i.options.length) say(`${r.name} is listed twice in ${r.category}`);
    else i.pricePaise = pricePaise;
  }
  for (const d of drafts.values()) {
    const checked = api.itemInput.safeParse(d.input);
    if (checked.success) d.input = checked.data;
    else problems.push({ line: d.line, message: `${d.input.name.en}: ${checked.error.issues[0]!.message}` });
  }
  return { drafts: [...drafts.values()], problems };
}

const comparable = (
  i: Pick<ItemDoc, 'name' | 'description' | 'diet' | 'choiceLabel' | 'pricePaise'> & {
    options: { name: Words; pricePaise: number }[];
    addOns: { name: Words; pricePaise: number }[];
  },
) => {
  const w = (x: Words | null) => x && [x.en, x.te];
  const o = (x: { name: Words; pricePaise: number }[]) => x.map((v) => [w(v.name), v.pricePaise]);
  return JSON.stringify([
    w(i.name),
    w(i.description),
    i.diet,
    w(i.choiceLabel),
    i.pricePaise,
    o(i.options),
    o(i.addOns),
  ]);
};

/** A dry run shows every change and saves nothing. Running the same file twice changes nothing the second time. */
export async function importMenu(s: Staff, csv: string, dryRun: boolean): Promise<ImportResult> {
  const { drafts, problems } = readMenuFile(csv);
  if (!dryRun && problems.length)
    throw rule('IMPORT_HAS_PROBLEMS', 'Fix the problems in the file first', { problems });
  return inTransaction(async (tx) => {
    const cats: CategoryDoc[] = await categories.find(s, {}, tx);
    const existing = await items.find(s, {}, tx);
    let order = Math.max(-1, ...cats.map((c) => c.order)) + 1;
    const rows: ImportResult['rows'] = [];
    for (const { category, input } of drafts) {
      let cat = cats.find((c) => key(c.name.en) === key(category.en));
      const current =
        cat && existing.find((i) => i.categoryId.equals(cat!._id) && key(i.name.en) === key(input.name.en));
      const action = !current
        ? 'create'
        : comparable(current) ===
            comparable({ ...input, pricePaise: input.choiceLabel ? null : input.pricePaise })
          ? 'unchanged'
          : 'update';
      const priced = (o: ItemInput['options']) =>
        o.map((x) => ({ name: x.name.en, pricePaise: x.pricePaise }));
      rows.push({
        action,
        category: category.en,
        name: input.name.en,
        telugu: input.name.te,
        diet: input.diet,
        prices: input.choiceLabel ? priced(input.options) : [{ name: '', pricePaise: input.pricePaise ?? 0 }],
        addOns: priced(input.addOns),
      });
      if (dryRun || action === 'unchanged') continue;
      if (!cat) {
        cat = await categories.create(s, { name: category, order: order++ }, tx);
        cats.push(cat);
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
          displayOrder: current?.displayOrder ?? input.displayOrder,
          options: reuse(input.options, current?.options),
          addOns: reuse(input.addOns, current?.addOns),
        },
        current,
      );
      if (current) await items.update(s, { _id: current._id }, { $set: fields }, tx);
      else existing.push(await items.create(s, { ...fields, state: 'visible' }, tx));
    }
    const counts = { create: 0, update: 0, unchanged: 0 };
    rows.forEach((r) => counts[r.action]++);
    if (!dryRun) {
      await audit(tx, s, 'menu.imported', s.outletId, { after: counts });
      tx.emit('menu.item.changed', s.outletId, s.outletId);
    }
    return { dryRun, rows, problems, counts };
  });
}
