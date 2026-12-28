import { ArrowLeft, BowlFood, MagnifyingGlass, Minus, Plus, Trash } from '@phosphor-icons/react';
import { useDeferredValue, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { formatPaise, type Menu, type MenuItem } from '@ahvanam/shared';
import { Btn, Dialog, Diet, Empty, I, IconBtn, Photo } from '../../ui/kit';
import { photoOf, priceText } from '../menu/price';
import { lineKey, priceLine, type CartLine, type PricedLine } from './cart';

/** The menu to order from: search, food type, categories and choices. Tables and takeaway both use it. */
export function DishPicker({
  menu,
  lines,
  locked,
  back,
  onAdd,
}: {
  menu: Menu;
  /** What is in the cart now, to show how many of each dish. */
  lines: CartLine[];
  locked: boolean;
  back: { to: string; label: string };
  onAdd: (l: CartLine) => void;
}) {
  const [q, setQ] = useState('');
  const [diet, setDiet] = useState<'all' | MenuItem['diet']>('all');
  const [choose, setChoose] = useState<MenuItem | null>(null);
  const find = useDeferredValue(q.trim().toLowerCase());
  const shown = menu.items.filter(
    (i) =>
      i.state === 'visible' &&
      (diet === 'all' || i.diet === diet) &&
      (!find || `${i.name.en} ${i.name.te}`.toLowerCase().includes(find)),
  );
  const groups = menu.categories
    .map((c) => ({
      ...c,
      items: shown
        .filter((i) => i.categoryId === c.id)
        .sort((a, b) => a.displayOrder - b.displayOrder || a.name.en.localeCompare(b.name.en)),
    }))
    .filter((c) => c.items.length);
  const tap = (i: MenuItem) =>
    i.choiceLabel || i.addOns.length
      ? setChoose(i)
      : onAdd({ itemId: i.id, optionId: null, addOnIds: [], quantity: 1 });

  return (
    <div>
      <div className="top">
        <div className="inline">
          <Link className="icon-btn" to={back.to} aria-label={back.label} title={back.label}>
            <I of={ArrowLeft} />
          </Link>
          <label className="search" style={{ minWidth: 0 }}>
            <I of={MagnifyingGlass} />
            <input
              type="search"
              placeholder="Search dishes"
              aria-label="Search dishes"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <select
            aria-label="Food type"
            style={{ flex: 'none', width: 116, backgroundColor: 'var(--card)' }}
            value={diet}
            onChange={(e) => setDiet(e.target.value as typeof diet)}
          >
            <option value="all">All food</option>
            <option value="veg">Veg</option>
            <option value="non_veg">Non-veg</option>
          </select>
        </div>
        <div className="pills jump" role="group" aria-label="Jump to a category">
          {groups.map((c) => (
            <button
              key={c.id}
              type="button"
              className="pill"
              onClick={() => document.getElementById(`cat-${c.id}`)?.scrollIntoView({ block: 'start' })}
            >
              {c.name.en}
            </button>
          ))}
        </div>
      </div>
      {groups.map((c) => (
        <section key={c.id} id={`cat-${c.id}`} style={{ scrollMarginTop: 190 }}>
          <h2 className="cat">{c.name.en}</h2>
          <div className="rows">
            {c.items.map((i) => {
              const n = lines.filter((l) => l.itemId === i.id).reduce((a, l) => a + l.quantity, 0);
              return (
                <article className="card row-dish" key={i.id}>
                  <div className="thumb">
                    <Photo url={photoOf(i)} name="" icon={BowlFood} />
                  </div>
                  <div>
                    <b title={i.name.en}>
                      <Diet of={i.diet} />
                      {i.name.en}
                    </b>
                    <span className="mono muted">{priceText(i)}</span>
                    {n > 0 && <span className="in"> · {n} in cart</span>}
                  </div>
                  <Btn
                    look={n ? 'oat' : 'ghost'}
                    icon={Plus}
                    disabled={locked}
                    aria-label={`Add ${i.name.en}`}
                    onClick={() => tap(i)}
                  >
                    Add
                  </Btn>
                </article>
              );
            })}
          </div>
        </section>
      ))}
      {groups.length === 0 && (
        <section className="card">
          <Empty
            icon={BowlFood}
            title={menu.items.length ? 'No dishes match' : 'The menu is empty'}
            action={
              menu.items.length ? (
                <Btn
                  onClick={() => {
                    setQ('');
                    setDiet('all');
                  }}
                >
                  Show every dish
                </Btn>
              ) : undefined
            }
          >
            {menu.items.length ? 'Try another word or food type.' : 'An admin needs to add dishes first.'}
          </Empty>
        </section>
      )}
      {choose && (
        <Choices
          item={choose}
          onClose={() => setChoose(null)}
          onAdd={(l) => {
            onAdd(l);
            setChoose(null);
          }}
        />
      )}
    </div>
  );
}

/** The dishes in the cart, with their quantities. */
export function CartLines({
  lines,
  locked,
  setQuantity,
  note,
}: {
  lines: PricedLine[];
  locked: boolean;
  setQuantity: (i: number, quantity: number) => void;
  /** Something to say about one dish, such as a new price. */
  note?: (x: PricedLine) => ReactNode;
}) {
  return (
    <>
      {lines.map((x, n) => {
        const { l, item, option, addOns, ok, totalPaise } = x;
        return (
          <div className="line" key={lineKey(l)}>
            <div>
              <b>{item?.name.en ?? 'A dish that was removed'}</b>
              <small>
                {[option?.name.en, ...addOns.map((a) => `+ ${a.name.en}`)].filter(Boolean).join(', ')}
              </small>
              {ok ? note?.(x) : <small className="why">Not on the menu any more. Remove it.</small>}
            </div>
            <div className="qty">
              <IconBtn
                icon={l.quantity === 1 ? Trash : Minus}
                label={
                  l.quantity === 1
                    ? `Remove ${item?.name.en ?? 'dish'}`
                    : `One less ${item?.name.en ?? 'dish'}`
                }
                disabled={locked}
                onClick={() => setQuantity(n, l.quantity - 1)}
              />
              <span className="mono" aria-label={`Quantity ${l.quantity}`}>
                {l.quantity}
              </span>
              <IconBtn
                icon={Plus}
                label={`One more ${item?.name.en ?? 'dish'}`}
                disabled={locked || !ok}
                onClick={() => setQuantity(n, l.quantity + 1)}
              />
              <span className="mono amt">{formatPaise(totalPaise)}</span>
            </div>
          </div>
        );
      })}
    </>
  );
}

/** On narrow screens the cart opens as a drawer. Wide screens already show it beside the menu. */
export function PhoneCart({
  title,
  sub,
  onClose,
  children,
}: {
  title: string;
  sub: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (window.matchMedia('(min-width: 961px)').matches) return null;
  return (
    <Dialog drawer title={title} sub={sub} onClose={onClose}>
      {children}
    </Dialog>
  );
}

function Choices({
  item,
  onAdd,
  onClose,
}: {
  item: MenuItem;
  onAdd: (l: CartLine) => void;
  onClose: () => void;
}) {
  const [optionId, setOption] = useState<string | null>(null);
  const [addOnIds, setAddOns] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState(false);
  const { totalPaise, ok } = priceLine({ itemId: item.id, optionId, addOnIds, quantity }, item);
  return (
    <Dialog title={item.name.en} sub={item.description.en} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (item.choiceLabel && !optionId) return setError(true);
          onAdd({ itemId: item.id, optionId, addOnIds, quantity });
        }}
      >
        <div className="d-body">
          {item.choiceLabel && (
            <fieldset className="plain">
              <legend>{item.choiceLabel.en}, choose one</legend>
              {item.options.map((o) => (
                <label className="choice" key={o.id}>
                  <input
                    type="radio"
                    name="option"
                    checked={optionId === o.id}
                    onChange={() => {
                      setOption(o.id);
                      setError(false);
                    }}
                  />
                  <b>{o.name.en}</b>
                  <span className="mono">{formatPaise(o.pricePaise)}</span>
                </label>
              ))}
              {error && (
                <em className="err" role="alert">
                  Choose a {item.choiceLabel.en.toLowerCase()} first
                </em>
              )}
            </fieldset>
          )}
          {item.addOns.length > 0 && (
            <fieldset className="plain">
              <legend>Add-ons, for each plate</legend>
              {item.addOns.map((a) => (
                <label className="choice" key={a.id}>
                  <input
                    type="checkbox"
                    checked={addOnIds.includes(a.id)}
                    onChange={(e) =>
                      setAddOns(e.target.checked ? [...addOnIds, a.id] : addOnIds.filter((x) => x !== a.id))
                    }
                  />
                  <b>{a.name.en}</b>
                  <span className="mono">+ {formatPaise(a.pricePaise)}</span>
                </label>
              ))}
            </fieldset>
          )}
          <div className="row between">
            <span className="label">How many</span>
            <div className="qty">
              <IconBtn
                icon={Minus}
                label="One less"
                disabled={quantity < 2}
                onClick={() => setQuantity(quantity - 1)}
              />
              <span className="mono">{quantity}</span>
              <IconBtn
                icon={Plus}
                label="One more"
                disabled={quantity > 98}
                onClick={() => setQuantity(quantity + 1)}
              />
            </div>
          </div>
        </div>
        <footer className="d-foot">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn type="submit" look="primary" icon={Plus}>
            Add to cart{ok && ` · ${formatPaise(totalPaise)}`}
          </Btn>
        </footer>
      </form>
    </Dialog>
  );
}
