import { Plus, Trash } from '@phosphor-icons/react';
import { useState, type FormEvent } from 'react';
import { api, parseRupees, type Category, type ItemInput, type MenuItem } from '@ahvanam/shared';
import { call } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { useAction } from '../../lib/hooks';
import { Btn, Confirm, Dialog, Field, IconBtn, Input } from '../../ui/kit';
import { toast } from '../../ui/toast';
import { LeaveGuard } from '../../ui/leave';
import { PhotoPicker } from './PhotoPicker';
import { isFoodType } from './price';

interface Row {
  id?: string;
  en: string;
  te: string;
  price: string;
}
const rupees = (p: number | null) => (p === null ? '' : p % 100 ? (p / 100).toFixed(2) : String(p / 100));
const rows = (list: MenuItem['options']): Row[] =>
  list.map((o) => ({ id: o.id, en: o.name.en, te: o.name.te, price: rupees(o.pricePaise) }));
const blank = (): Row => ({ en: '', te: '', price: '' });

export function DishEditor({
  item,
  categories,
  startIn,
  onClose,
}: {
  item: MenuItem | null;
  categories: Category[];
  startIn?: string;
  onClose: () => void;
}) {
  const { path } = useOutlet();
  const [v, setV] = useState({
    en: item?.name.en ?? '',
    te: item?.name.te ?? '',
    den: item?.description.en ?? '',
    dte: item?.description.te ?? '',
    categoryId:
      item?.categoryId ?? startIn ?? (categories.find((c) => !isFoodType(c.name.en)) ?? categories[0]!).id,
    diet: item?.diet ?? 'veg',
    imageUrl: item?.imageUrl ?? null,
    imageLink: item?.imageLink ?? '',
    order: String(item?.displayOrder ?? 0),
    many: !!item?.choiceLabel,
    cen: item?.choiceLabel?.en ?? 'Portion',
    cte: item?.choiceLabel?.te ?? '',
    price: rupees(item?.pricePaise ?? null),
  });
  const [options, setOptions] = useState<Row[]>(
    item?.options.length ? rows(item.options) : [blank(), blank()],
  );
  const [addOns, setAddOns] = useState<Row[]>(rows(item?.addOns ?? []));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [sending, setSending] = useState(false);
  /** Waiting for a yes, because something in it costs nothing. */
  const [free, setFree] = useState<ItemInput | null>(null);
  const places = categories.filter((c) => !isFoodType(c.name.en) || c.id === item?.categoryId);
  const set = (change: Partial<typeof v>) => {
    setDirty(true);
    // A photo can finish uploading while other fields are typed in.
    setV((now) => ({ ...now, ...change }));
  };
  const save = useAction(
    (body: ItemInput) =>
      call(api.menuItem, `${path}/menu/items${item ? `/${item.id}` : ''}`, {
        method: item ? 'PUT' : 'POST',
        body,
      }),
    {
      refresh: ['menu'],
      failed: () => {
        setFree(null);
        return false;
      },
      done: (r) => {
        onClose();
        toast(item ? `${r.name.en} was saved` : `${r.name.en} was added to the menu`);
      },
    },
  );
  const close = () => (dirty ? setLeaving(true) : onClose());

  function submit(e: FormEvent) {
    e.preventDefault();
    const bad: Record<string, string> = {};
    const price = (key: string, text: string) => {
      const p = parseRupees(text);
      if (p === null) bad[key] = 'Enter a price, such as 180';
      return p ?? 0;
    };
    const list = (key: string, r: Row[]) =>
      r.map((o, n) => ({
        ...(o.id && { id: o.id }),
        name: { en: o.en, te: o.te },
        pricePaise: price(`${key}.${n}.pricePaise`, o.price),
      }));
    const body = {
      name: { en: v.en, te: v.te },
      description: { en: v.den, te: v.dte },
      categoryId: v.categoryId,
      diet: v.diet,
      imageUrl: v.imageUrl,
      imageLink: v.imageLink.trim() || null,
      displayOrder: Number(v.order) || 0,
      choiceLabel: v.many ? { en: v.cen, te: v.cte } : null,
      pricePaise: v.many ? null : price('pricePaise', v.price),
      options: v.many ? list('options', options) : [],
      addOns: list('addOns', addOns),
      ...(item && { expectedVersion: item.version }),
    };
    const r = api.itemInput.safeParse(body);
    if (!r.success) for (const i of r.error.issues) bad[i.path.join('.')] ??= i.message;
    setErrors(bad);
    if (r.success && !Object.keys(bad).length) {
      const prices = r.data.choiceLabel ? r.data.options.map((o) => o.pricePaise) : [r.data.pricePaise];
      return prices.includes(0) ? setFree(r.data) : save.mutate(r.data);
    }
    requestAnimationFrame(() => document.querySelector<HTMLElement>('dialog [aria-invalid=true]')?.focus());
  }

  const table = (key: 'options' | 'addOns', list: Row[], change: (r: Row[]) => void, word: string) => (
    <>
      {list.map((o, n) => {
        const edit = (c: Partial<Row>) => {
          setDirty(true);
          change(list.map((x, i) => (i === n ? { ...x, ...c } : x)));
        };
        return (
          <div className="panel" key={o.id ?? `new-${n}`}>
            <div className="row between">
              <span className="label">
                {word} {n + 1}
              </span>
              <IconBtn
                icon={Trash}
                className="quiet del"
                label={`Remove ${o.en || `${word.toLowerCase()} ${n + 1}`}`}
                onClick={() => {
                  setDirty(true);
                  change(list.filter((_, i) => i !== n));
                }}
              />
            </div>
            <div className="three">
              <Input
                label="Name"
                maxLength={40}
                value={o.en}
                error={errors[`${key}.${n}.name.en`]}
                onChange={(e) => edit({ en: e.target.value })}
              />
              <Input
                label="Telugu"
                lang="te"
                maxLength={40}
                value={o.te}
                onChange={(e) => edit({ te: e.target.value })}
              />
              <Input
                label="Price (₹)"
                className="mono"
                inputMode="decimal"
                value={o.price}
                error={errors[`${key}.${n}.pricePaise`]}
                onChange={(e) => edit({ price: e.target.value })}
              />
            </div>
          </div>
        );
      })}
      <div>
        <Btn
          small
          icon={Plus}
          onClick={() => {
            setDirty(true);
            change([...list, blank()]);
          }}
        >
          Add {word.toLowerCase()}
        </Btn>
      </div>
    </>
  );

  return (
    <Dialog
      title={item ? 'Edit dish' : 'Add a dish'}
      sub={
        item
          ? 'New prices apply to new orders only. Open orders and past bills keep theirs.'
          : 'Name, category, price and photo.'
      }
      size="wide"
      onClose={close}
    >
      <form onSubmit={submit} noValidate>
        <div className="d-body">
          <PhotoPicker
            upload={v.imageUrl}
            link={v.imageLink}
            name={v.en || 'the dish'}
            linkError={errors.imageLink}
            onUpload={(imageUrl) => set({ imageUrl })}
            onLink={(imageLink) => set({ imageLink })}
            onBusy={setSending}
          />
          <div className="two stack">
            <Input
              label="Dish name"
              maxLength={80}
              value={v.en}
              error={errors['name.en']}
              onChange={(e) => set({ en: e.target.value })}
            />
            <Input
              label="Telugu name (optional)"
              lang="te"
              maxLength={80}
              value={v.te}
              onChange={(e) => set({ te: e.target.value })}
            />
          </div>
          <div className="two stack">
            <Field label="Description (optional)" error={errors['description.en']}>
              {(p) => (
                <textarea
                  {...p}
                  rows={2}
                  maxLength={240}
                  value={v.den}
                  onChange={(e) => set({ den: e.target.value })}
                />
              )}
            </Field>
            <Field label="Telugu description (optional)">
              {(p) => (
                <textarea
                  {...p}
                  lang="te"
                  rows={2}
                  maxLength={240}
                  value={v.dte}
                  onChange={(e) => set({ dte: e.target.value })}
                />
              )}
            </Field>
          </div>
          <div className="three">
            <Field label="Category">
              {(p) => (
                <select {...p} value={v.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
                  {(places.length ? places : categories).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name.en}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Food type" hint="Dishes with egg are non-vegetarian">
              {(p) => (
                <select
                  {...p}
                  value={v.diet}
                  onChange={(e) => set({ diet: e.target.value as MenuItem['diet'] })}
                >
                  <option value="veg">Vegetarian</option>
                  <option value="non_veg">Non-vegetarian</option>
                </select>
              )}
            </Field>
            <Input
              label="Position in category"
              className="mono"
              inputMode="numeric"
              value={v.order}
              hint="Smaller comes first"
              onChange={(e) => set({ order: e.target.value.replace(/\D/g, '').slice(0, 4) })}
            />
          </div>
          <fieldset className="plain">
            <legend>Price</legend>
            <div className="two stack">
              <label className="choice">
                <input type="radio" name="many" checked={!v.many} onChange={() => set({ many: false })} />
                <span>
                  <b>One price</b>
                  <small>The same for everyone</small>
                </span>
              </label>
              <label className="choice">
                <input type="radio" name="many" checked={v.many} onChange={() => set({ many: true })} />
                <span>
                  <b>Portions or variants</b>
                  <small>Such as Half and Full, each with its price</small>
                </span>
              </label>
            </div>
            {v.many ? (
              <>
                <div className="two stack">
                  <Input
                    label="What is chosen"
                    maxLength={30}
                    placeholder="Portion"
                    value={v.cen}
                    error={errors['choiceLabel.en']}
                    onChange={(e) => set({ cen: e.target.value })}
                  />
                  <Input
                    label="In Telugu (optional)"
                    lang="te"
                    maxLength={30}
                    value={v.cte}
                    onChange={(e) => set({ cte: e.target.value })}
                  />
                </div>
                {errors.options && <em className="err">{errors.options}</em>}
                {table('options', options, setOptions, 'Choice')}
              </>
            ) : (
              <Input
                label="Price (₹)"
                className="mono"
                inputMode="decimal"
                placeholder="180"
                value={v.price}
                error={errors.pricePaise}
                onChange={(e) => set({ price: e.target.value })}
              />
            )}
          </fieldset>
          <fieldset className="plain">
            <legend>Add-ons (optional)</legend>
            {table('addOns', addOns, setAddOns, 'Add-on')}
          </fieldset>
        </div>
        <footer className="d-foot">
          <Btn onClick={close}>Cancel</Btn>
          <Btn type="submit" look="primary" busy={save.isPending} disabled={sending}>
            {sending ? 'Waiting for the photo' : 'Save dish'}
          </Btn>
        </footer>
      </form>
      <LeaveGuard when={dirty} />
      {free && (
        <Confirm
          title="Is this meant to be free?"
          action="Yes, it is free"
          busy={save.isPending}
          onClose={() => setFree(null)}
          onOk={() => save.mutate(free)}
        >
          <p>
            {free.choiceLabel ? 'One of the choices costs ₹0.' : `The price of ${free.name.en} is ₹0.`} Guests
            will not be charged for it.
          </p>
        </Confirm>
      )}
      {leaving && (
        <Confirm
          title="Discard your changes?"
          action="Discard"
          look="danger"
          onClose={() => setLeaving(false)}
          onOk={onClose}
        >
          <p>What you typed here has not been saved.</p>
        </Confirm>
      )}
    </Dialog>
  );
}
