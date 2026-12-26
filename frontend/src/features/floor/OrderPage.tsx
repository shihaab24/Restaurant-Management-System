import {
  ArrowLeft,
  BowlFood,
  ClockCounterClockwise,
  MagnifyingGlass,
  Minus,
  PaperPlaneTilt,
  Plus,
  ShoppingBag,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  MAX_LINES,
  api,
  formatPaise,
  formatTime,
  type FloorTable,
  type Menu,
  type MenuItem,
} from '@ahvanam/shared';
import { Page } from '../../app/Page';
import { ApiError, isOffline, messageOf, post } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { plural, useFloor, useMenu } from '../../lib/hooks';
import { useLive } from '../../lib/live';
import {
  Btn,
  Confirm,
  Dialog,
  Diet,
  Empty,
  Failed,
  I,
  IconBtn,
  Loading,
  Photo,
  Skeleton,
} from '../../ui/kit';
import { toast } from '../../ui/toast';
import { photoOf, priceText } from '../menu/price';
import { dropCart, leftCart, priceLine, useCart, type CartLine } from './cart';
import { printSlip } from './slip';

export function OrderPage() {
  const { tableId = '' } = useParams();
  const { id } = useOutlet();
  const floor = useFloor();
  const menu = useMenu();
  const table = floor.data?.tables.find((t) => t.id === tableId);
  if (floor.data && menu.data && table)
    return (
      <Order
        key={`${id}.${tableId}`}
        table={table}
        menu={menu.data}
        dayOpen={!!floor.data.day.current && !floor.data.day.current.overdue}
      />
    );
  const failed = floor.isError ? floor : menu.isError ? menu : null;
  return (
    <Page title="New order">
      {failed ? (
        <Failed error={failed.error} retry={() => void failed.refetch()} busy={failed.isFetching} />
      ) : floor.data && !table ? (
        <NotInUse outletId={id} tableId={tableId} menu={menu.data} />
      ) : (
        <section className="rows">
          <Loading label="Loading the menu" />
          <Skeleton count={9} height={84} />
        </section>
      )}
    </Page>
  );
}

/** The table is gone, but an order that was never sent may still be on this device. */
function NotInUse({
  outletId,
  tableId,
  menu,
}: {
  outletId: string;
  tableId: string;
  menu: Menu | undefined;
}) {
  const [cart, setCart] = useState(() => leftCart(outletId, tableId));
  return (
    <section className="card">
      <Empty
        icon={BowlFood}
        title="That table is not in use"
        action={
          <div className="acts" style={{ justifyContent: 'center' }}>
            {!!cart?.lines.length && (
              <Btn
                look="danger"
                icon={Trash}
                onClick={() => {
                  dropCart(outletId, tableId);
                  setCart(null);
                  toast('The unsent order was discarded');
                }}
              >
                Discard the unsent order
              </Btn>
            )}
            <Link className="btn ghost" to="/">
              Go to tables
            </Link>
          </div>
        }
      >
        It may have been taken out of service.
        {!!cart?.lines.length && ' This order was never sent to the kitchen:'}
      </Empty>
      {!!cart?.lines.length && (
        <ul className="left-cart">
          {cart.lines.map((l, i) => (
            <li key={i}>
              {l.quantity} ×{' '}
              {menu?.items.find((x) => x.id === l.itemId)?.name.en ?? 'A dish that was removed'}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Order({ table, menu, dayOpen }: { table: FloorTable; menu: Menu; dayOpen: boolean }) {
  const { id, path, name, timezone, me } = useOutlet();
  const live = useLive();
  const go = useNavigate();
  const queries = useQueryClient();
  const cart = useCart(id, table.id, table.session?.id ?? null, me);
  const [q, setQ] = useState('');
  const [diet, setDiet] = useState<'all' | MenuItem['diet']>('all');
  const [choose, setChoose] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [party, setParty] = useState<{ sessionId: string | null } | null>(null);
  const [clearing, setClearing] = useState(false);
  const find = useDeferredValue(q.trim().toLowerCase());

  const items = useMemo(() => new Map(menu.items.map((i) => [i.id, i])), [menu]);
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
  const lines = cart.lines.map((l) => ({
    l,
    item: items.get(l.itemId),
    ...priceLine(l, items.get(l.itemId)),
  }));
  const count = cart.lines.reduce((n, l) => n + l.quantity, 0);
  const total = lines.reduce((n, l) => n + l.totalPaise, 0);
  const stale = lines.filter((x) => !x.ok);
  const label = table.group?.label ?? table.label;
  const locked = busy || !!cart.sending;

  async function send(expected: string | null) {
    if (busy) return;
    setBusy(true);
    setError('');
    const { key, expectedSessionId } = cart.begin(expected);
    try {
      const r = await post(
        api.ticketResult,
        `${path}/tables/${table.id}/tickets`,
        { expectedSessionId, lines: cart.lines },
        key,
      );
      cart.clear();
      for (const k of ['floor', 'session']) void queries.invalidateQueries({ queryKey: [id, k] });
      toast(`Order ${r.ticket.token} sent for ${table.label}`, {
        action: { label: 'Print slip', run: () => printSlip(r.ticket, name, timezone) },
      });
      void go(`/?table=${table.id}`);
    } catch (e) {
      setBusy(false);
      setCartOpen(true);
      if (isOffline(e) || (e instanceof ApiError && e.status >= 500)) {
        // It may or may not have arrived. The cart stays locked so the same order is sent with the same key.
        return setError(
          isOffline(e)
            ? 'The connection dropped, so we do not know if this order arrived.'
            : 'The server had a problem, so we do not know if this order arrived.',
        );
      }
      cart.refused();
      if (e instanceof ApiError && e.code === 'IDEMPOTENCY_KEY_REUSED') {
        void queries.invalidateQueries({ queryKey: [id] });
        return setError(
          'This cart was already sent from another tab or window. Look at the table before you send more, and clear this cart.',
        );
      }
      if (e instanceof ApiError && e.code === 'PARTY_CHANGED')
        return setParty({
          sessionId: (e.details as { sessionId: string | null } | undefined)?.sessionId ?? null,
        });
      if (e instanceof ApiError && e.code.match(/ITEM_|CHOICE_|ADD_ON_/))
        void queries.invalidateQueries({ queryKey: [id, 'menu'] });
      void queries.invalidateQueries({ queryKey: [id, 'floor'] });
      setError(messageOf(e));
    }
  }
  const add = (l: CartLine) => {
    if (cart.lines.length >= MAX_LINES && !cart.has(l))
      return toast(
        `An order can have up to ${MAX_LINES} different dishes. Send these first, then add the rest.`,
        { bad: true },
      );
    cart.add(l);
  };
  const tap = (i: MenuItem) =>
    i.choiceLabel || i.addOns.length
      ? setChoose(i)
      : add({ itemId: i.id, optionId: null, addOnIds: [], quantity: 1 });

  const cartBody = (
    <>
      <div className="d-body">
        {cart.old && (
          <div className="note" style={{ margin: '12px 0' }}>
            <I of={ClockCounterClockwise} />
            <div>
              <b>
                Unsent order{cart.by && cart.by.id !== me.id && ` by ${cart.by.name}`} from{' '}
                {formatTime(new Date(cart.savedAt), timezone)}.
              </b>{' '}
              {cart.sending
                ? 'It may already have arrived.'
                : cart.by && cart.by.id !== me.id
                  ? 'If you send it, it will be under your name. Is it still right?'
                  : 'Is it still right?'}
            </div>
            {!cart.sending && (
              <div className="acts" style={{ flex: 'none', minWidth: 0 }}>
                <Btn small onClick={cart.keep}>
                  Keep it
                </Btn>
                <Btn small onClick={() => setClearing(true)}>
                  Discard
                </Btn>
              </div>
            )}
          </div>
        )}
        {cart.sending && !busy && (
          <div className="note bad" role="alert" style={{ margin: '12px 0' }}>
            <I of={WarningCircle} />
            <div>
              <b>{error || 'We do not know if this order arrived.'}</b> Send it again. It is safe: the kitchen
              will never get it twice.
            </div>
          </div>
        )}
        {error && !cart.sending && (
          <div className="note bad" role="alert" style={{ margin: '12px 0' }}>
            <I of={WarningCircle} />
            <div>{error}</div>
          </div>
        )}
        {lines.map(({ l, item, option, addOns, ok, totalPaise }, n) => (
          <div className="line" key={`${l.itemId}.${l.optionId}.${l.addOnIds.join()}`}>
            <div>
              <b>{item?.name.en ?? 'A dish that was removed'}</b>
              <small>
                {[option?.name.en, ...addOns.map((a) => `+ ${a.name.en}`)].filter(Boolean).join(', ')}
              </small>
              {!ok && <small className="why">Not on the menu any more. Remove it.</small>}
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
                onClick={() => cart.setQuantity(n, l.quantity - 1)}
              />
              <span className="mono" aria-label={`Quantity ${l.quantity}`}>
                {l.quantity}
              </span>
              <IconBtn
                icon={Plus}
                label={`One more ${item?.name.en ?? 'dish'}`}
                disabled={locked || !ok}
                onClick={() => cart.setQuantity(n, l.quantity + 1)}
              />
              <span className="mono amt">{formatPaise(totalPaise)}</span>
            </div>
          </div>
        ))}
        {lines.length === 0 && (
          <Empty icon={ShoppingBag} title="The cart is empty">
            Tap dishes to add them. Nothing is sent until you press Send order.
          </Empty>
        )}
      </div>
      {lines.length > 0 && (
        <footer className="d-foot" style={{ display: 'grid', gap: 10 }}>
          <div className="row between">
            <span className="muted">{plural(count, 'item')}, before GST</span>
            <b className="mono money">{formatPaise(total)}</b>
          </div>
          {stale.length > 0 && !cart.sending && (
            <Btn icon={Trash} onClick={() => cart.drop((l) => !priceLine(l, items.get(l.itemId)).ok)}>
              Remove dishes that left the menu
            </Btn>
          )}
          <Btn
            look="primary"
            icon={PaperPlaneTilt}
            busy={busy}
            disabled={!dayOpen || (!cart.sending && (cart.old || stale.length > 0)) || live === 'offline'}
            onClick={() => void send(cart.sessionId)}
          >
            {cart.sending && !busy ? 'Send again' : `Send order to ${table.label}`}
          </Btn>
          {live === 'offline' && <p className="muted">No connection. This cart is saved on this device.</p>}
          {!dayOpen && <p className="muted">Orders cannot be sent until a cashier or admin opens today.</p>}
          {!cart.sending && (
            <Btn look="quiet" small disabled={busy} onClick={() => setClearing(true)}>
              Clear cart
            </Btn>
          )}
        </footer>
      )}
    </>
  );

  return (
    <Page
      title={`Order for ${table.label}`}
      sub={
        table.group
          ? `Part of ${label}. The bill is shared.`
          : table.session
            ? `Adding to an open order, ${plural(table.session.itemCount, 'item')} so far.`
            : 'A new party.'
      }
    >
      <section className="order">
        <div>
          <div className="top">
            <div className="inline">
              <Link
                className="icon-btn"
                to={`/?table=${table.id}`}
                aria-label="Back to tables"
                title="Back to tables"
              >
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
                  const n = cart.lines.filter((l) => l.itemId === i.id).reduce((a, l) => a + l.quantity, 0);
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
        </div>
        <aside className="card cart" aria-label="Cart">
          <header className="d-head">
            <div>
              <h2>Cart for {table.label}</h2>
              <p>Not sent yet</p>
            </div>
          </header>
          {cartBody}
        </aside>
        <div className="cart-bar">
          <span>
            <b>{count ? plural(count, 'item') : 'Cart is empty'}</b>
            <small className="muted" style={{ display: 'block' }}>
              {count ? `${formatPaise(total)} before GST` : `For ${table.label}`}
            </small>
          </span>
          <Btn look="primary" icon={ShoppingBag} disabled={!count} onClick={() => setCartOpen(true)}>
            {cart.sending || cart.old ? 'Check cart' : 'View cart'}
          </Btn>
        </div>
      </section>
      {cartOpen && count > 0 && (
        <PhoneCart label={table.label} onClose={() => setCartOpen(false)}>
          {cartBody}
        </PhoneCart>
      )}
      {choose && (
        <Choices
          item={choose}
          onClose={() => setChoose(null)}
          onAdd={(l) => {
            add(l);
            setChoose(null);
          }}
        />
      )}
      {clearing && (
        <Confirm
          title="Clear this cart?"
          action="Clear cart"
          look="danger"
          onClose={() => setClearing(false)}
          onOk={() => {
            cart.clear();
            setError('');
            setClearing(false);
            setCartOpen(false);
          }}
        >
          <p>{plural(count, 'item')} will be removed. The kitchen has not received them.</p>
        </Confirm>
      )}
      {party && (
        <Confirm
          title={party.sessionId ? `${table.label} has a different party now` : `${table.label} was cleared`}
          action={party.sessionId ? 'Add to the new party' : 'Start a new party'}
          onClose={() => setParty(null)}
          onOk={() => {
            setParty(null);
            void send(party.sessionId);
          }}
        >
          <p>
            {party.sessionId
              ? 'The table changed after you started this cart. If you continue, these dishes go on the order that is open now.'
              : 'The earlier order was billed or released after you started this cart. If you continue, these dishes start a new order.'}
          </p>
        </Confirm>
      )}
    </Page>
  );
}

/** On narrow screens the cart opens as a drawer. Wide screens already show it beside the menu. */
function PhoneCart({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (window.matchMedia('(min-width: 961px)').matches) return null;
  return (
    <Dialog drawer title={`Cart for ${label}`} sub="Not sent yet" onClose={onClose}>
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
