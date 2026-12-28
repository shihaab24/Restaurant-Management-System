import {
  CalendarCheck,
  ClockCounterClockwise,
  Percent,
  Receipt,
  ShoppingBag,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { z } from 'zod';
import { MAX_LINES, api, formatPaise, formatTime, type Menu, type TakeawayRequest } from '@ahvanam/shared';
import { Page } from '../../app/Page';
import { ApiError, isOffline, messageOf, post } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { plural, useFloor, useMenu, useOutletQuery } from '../../lib/hooks';
import { useLive } from '../../lib/live';
import { Btn, Confirm, Empty, Failed, I, Loading, Skeleton } from '../../ui/kit';
import { LeaveGuard } from '../../ui/leave';
import { toast } from '../../ui/toast';
import { DayButton } from '../floor/DayActions';
import { lineKey, priceCart, priceLine, useCart, type CartLine, type PricedLine } from '../floor/cart';
import { CartLines, DishPicker, PhoneCart } from '../floor/picker';
import { Done } from './Done';
import { TakeawayReview } from './TakeawayReview';
import { TAKEAWAY_CART } from './name';

type State = z.output<typeof api.takeawayState>;
type Restart = z.output<typeof api.takeawayRestart>;
const BACK = { to: '/', label: 'Back to tables' };

export function TakeawayPage() {
  const [params] = useSearchParams();
  const { id } = useOutlet();
  const bill = params.get('bill');
  if (bill) return <Done key={bill} id={bill} />;
  return <Start key={id} restart={params.get('restart')} />;
}

function Start({ restart }: { restart: string | null }) {
  const state = useOutletQuery(api.takeawayState, ['takeaway'], '/takeaway');
  const menu = useMenu();
  const old = useOutletQuery(api.takeawayRestart, ['restart', restart], `/takeaway/restart/${restart}`, {
    enabled: !!restart,
  });
  if (state.data && menu.data && (!restart || old.data || old.isError))
    return (
      <Counter
        state={state.data}
        menu={menu.data}
        old={old.data ?? null}
        oldError={restart && old.isError ? messageOf(old.error) : ''}
      />
    );
  const failed = state.isError ? state : menu.isError ? menu : null;
  return (
    <Page title="New takeaway">
      {failed ? (
        <Failed error={failed.error} retry={() => void failed.refetch()} busy={failed.isFetching} />
      ) : (
        <section className="rows">
          <Loading label="Loading the menu" />
          <Skeleton count={9} height={84} />
        </section>
      )}
    </Page>
  );
}

/** Why nothing can be billed now. It is shown before anyone fills a cart. */
function Blocked({ state, card }: { state: State; card?: boolean }) {
  const { can } = useOutlet();
  const floor = useFloor();
  const day = floor.data?.day;
  const settings = can('outlet.manage') && (
    <Link className="btn primary" to="/settings">
      Open Settings
    </Link>
  );
  const [title, text, action] =
    state.day === 'closed' && day?.latest?.date === day?.today
      ? [
          'Today was already closed',
          can('day.reopen')
            ? 'Reopen it to bill another takeaway.'
            : 'Only an admin can reopen it. Until then no takeaway can be billed.',
          can('day.reopen') && day && <DayButton what="reopen" day={day} />,
        ]
      : state.day === 'closed'
        ? [
            'The day is not open',
            'Open it first. Then takeaway orders can be billed.',
            day && !day.current && <DayButton what="open" day={day} />,
          ]
        : state.day === 'overdue'
          ? [
              'An earlier day was not closed',
              'Close it and open today. Then takeaway orders can be billed.',
              day?.current?.overdue && <DayButton what="next" day={day} />,
            ]
          : [
              'GST details are not complete, so no bill can be made',
              `Missing: ${state.missing.join(', ')}. ${can('outlet.manage') ? 'Add them in Settings.' : 'Ask an admin to add them in Settings.'}`,
              settings,
            ];
  if (card)
    return (
      <section className="card">
        <Empty
          icon={state.day === 'open' ? Percent : CalendarCheck}
          title={title}
          action={
            <div className="acts" style={{ justifyContent: 'center' }}>
              {action}
              <Link className="btn ghost" to="/">
                Go to tables
              </Link>
            </div>
          }
        >
          {text}
        </Empty>
      </section>
    );
  return (
    <section className="note bad" role="alert">
      <I of={WarningCircle} />
      <div>
        <b>{title}.</b> {text} This cart is kept.
      </div>
      {action}
    </section>
  );
}

function Counter({
  state,
  menu,
  old,
  oldError,
}: {
  state: State;
  menu: Menu;
  old: Restart | null;
  oldError: string;
}) {
  const { id, path, timezone, me } = useOutlet();
  const live = useLive();
  const go = useNavigate();
  const queries = useQueryClient();
  const cart = useCart(id, TAKEAWAY_CART, null, me);
  const [cartOpen, setCartOpen] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(oldError);

  const items = useMemo(() => new Map(menu.items.map((i) => [i.id, i])), [menu]);
  const lines = priceCart(cart.lines, items);
  const count = cart.lines.reduce((n, l) => n + l.quantity, 0);
  const total = lines.reduce((n, l) => n + l.totalPaise, 0);
  const gone = lines.some((x) => !x.ok);
  const blocked = state.day !== 'open' || state.missing.length > 0;
  const locked = busy || !!cart.sending;

  const load = (r: Restart) => {
    cart.fill(r.lines, { id: r.billId, number: r.invoiceNumber });
    setError('');
    void go('/takeaway', { replace: true });
  };
  // The voided dishes go into an empty cart by themselves. Another cart is never thrown away without asking.
  const waiting = old && cart.replaces?.id !== old.billId ? old : null;
  const free = !!waiting && !cart.lines.length;
  useEffect(() => {
    if (free) queueMicrotask(() => load(waiting));
    // Only once for each voided bill, when the cart is free for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [free]);

  const add = (l: CartLine) => {
    if (cart.lines.length >= MAX_LINES && !cart.has(l))
      return toast(`A takeaway can have up to ${MAX_LINES} different dishes. Bill these first.`, {
        bad: true,
      });
    setError('');
    cart.add(l, priceLine({ ...l, quantity: 1 }, items.get(l.itemId)).totalPaise);
  };

  /** Sends the cart, or sends the same request again when its answer never came. */
  async function send(body?: TakeawayRequest) {
    if (busy) return;
    setBusy(true);
    setError('');
    const sending = cart.begin(null, body);
    try {
      const b = await post(api.bill, `${path}/takeaway/bills`, sending.body, sending.key);
      queries.setQueryData([id, 'bill', b.id], b);
      cart.clear();
      for (const k of ['bills', 'bill', 'restart', 'report'])
        void queries.invalidateQueries({ queryKey: [id, k] });
      void go(`/takeaway?bill=${b.id}`, { replace: true });
    } catch (e) {
      setBusy(false);
      if (isOffline(e) || (e instanceof ApiError && e.status >= 500)) {
        setReviewing(false);
        setCartOpen(true);
        return setError(
          isOffline(e)
            ? 'The connection dropped, so we do not know if the bill was made.'
            : 'The server had a problem, so we do not know if the bill was made.',
        );
      }
      const code = e instanceof ApiError ? e.code : '';
      if (code === 'CANNOT_REPLACE') cart.unlink();
      else cart.refused();
      void queries.invalidateQueries({ queryKey: [id, 'menu'] });
      // The review asks for the new amounts, marks what changed, and waits for another look.
      void queries.invalidateQueries({ queryKey: [id, 'quote'] });
      if (/^(DAY_NOT_OPEN|PREVIOUS_DAY_OPEN|BILLING_NOT_READY)$/.test(code))
        for (const k of ['takeaway', 'floor']) void queries.invalidateQueries({ queryKey: [id, k] });
      if (code === 'ORDER_CHANGED' || /^(ITEM_|CHOICE_|ADD_ON_)/.test(code)) {
        setReviewing(true);
        return;
      }
      setReviewing(false);
      setCartOpen(true);
      setError(
        code === 'IDEMPOTENCY_KEY_REUSED'
          ? 'This cart was already billed from another tab or window. Look in Order History, then clear this cart.'
          : messageOf(e),
      );
    }
  }

  const priceNote = (x: PricedLine) => {
    const was = cart.seen?.[lineKey(x.l)];
    const now = x.totalPaise / x.l.quantity;
    return was !== undefined && was !== now ? (
      <small className="why">
        The price changed from {formatPaise(was)} to {formatPaise(now)}
      </small>
    ) : null;
  };

  const cartBody = (
    <>
      <div className="d-body">
        {cart.old && !cart.sending && (
          <div className="note" style={{ margin: '12px 0' }}>
            <I of={ClockCounterClockwise} />
            <div>
              <b>
                Unbilled takeaway{cart.by && cart.by.id !== me.id && ` by ${cart.by.name}`} from{' '}
                {formatTime(new Date(cart.savedAt), timezone)}.
              </b>{' '}
              Is it still right?
            </div>
            <div className="acts" style={{ flex: 'none', minWidth: 0 }}>
              <Btn small onClick={cart.keep}>
                Keep it
              </Btn>
              <Btn small onClick={() => setClearing(true)}>
                Discard
              </Btn>
            </div>
          </div>
        )}
        {cart.replaces && lines.length > 0 && (
          <p className="muted" style={{ margin: '12px 0' }}>
            Started again from void bill <span className="mono">{cart.replaces.number}</span>, at the prices
            of today.
          </p>
        )}
        {cart.sending && !busy && (
          <div className="note bad" role="alert" style={{ margin: '12px 0' }}>
            <I of={WarningCircle} />
            <div>
              <b>{error || 'We do not know if this bill was made.'}</b> Press Try again. It is safe: it will
              never be billed twice.
            </div>
          </div>
        )}
        {error && !cart.sending && (
          <div className="note bad" role="alert" style={{ margin: '12px 0' }}>
            <I of={WarningCircle} />
            <div>{error}</div>
          </div>
        )}
        <CartLines lines={lines} locked={locked} setQuantity={cart.setQuantity} note={priceNote} />
        {lines.length === 0 && (
          <Empty icon={ShoppingBag} title="The cart is empty">
            Tap dishes to add them. Nothing is billed until you press Generate bill and confirm.
          </Empty>
        )}
      </div>
      {lines.length > 0 && (
        <footer className="d-foot" style={{ display: 'grid', gap: 10 }}>
          <div className="row between">
            <span className="muted">{plural(count, 'item')}, before GST</span>
            <b className="mono money">{formatPaise(total)}</b>
          </div>
          {gone && !cart.sending && (
            <Btn icon={Trash} onClick={() => cart.drop((l) => !priceLine(l, items.get(l.itemId)).ok)}>
              Remove dishes that left the menu
            </Btn>
          )}
          <Btn
            look="primary"
            icon={Receipt}
            busy={busy}
            disabled={live === 'offline' || (!cart.sending && (blocked || cart.old || gone))}
            onClick={() => (cart.sending ? void send() : setReviewing(true))}
          >
            {cart.sending && !busy ? 'Try again' : 'Generate bill'}
          </Btn>
          {live === 'offline' && <p className="muted">No connection. This cart is saved on this device.</p>}
          {!cart.sending && (
            <Btn look="quiet" small disabled={busy} onClick={() => setClearing(true)}>
              Clear cart
            </Btn>
          )}
        </footer>
      )}
    </>
  );

  if (blocked && !cart.lines.length && !old)
    return (
      <Page title="New takeaway">
        <Blocked state={state} card />
      </Page>
    );
  return (
    <Page title="New takeaway" sub="Choose the dishes, make the bill, then tell the kitchen.">
      <LeaveGuard
        when={cart.lines.length > 0}
        title="Leave this takeaway?"
        action="Leave"
        look="primary"
        text="It has not been billed. The cart stays on this device, so you can come back to it."
      />
      {blocked && <Blocked state={state} />}
      {oldError && !cart.lines.length && (
        <section className="note bad" role="alert">
          <I of={WarningCircle} />
          <div>{oldError}</div>
        </section>
      )}
      <section className="order">
        <DishPicker menu={menu} lines={cart.lines} locked={locked} back={BACK} onAdd={add} />
        <aside className="card cart" aria-label="Cart">
          <header className="d-head">
            <div>
              <h2>Takeaway cart</h2>
              <p>Not billed yet</p>
            </div>
          </header>
          {cartBody}
        </aside>
        <div className="cart-bar">
          <span>
            <b>{count ? plural(count, 'item') : 'Cart is empty'}</b>
            <small className="muted" style={{ display: 'block' }}>
              {count ? `${formatPaise(total)} before GST` : 'Takeaway'}
            </small>
          </span>
          <Btn look="primary" icon={ShoppingBag} disabled={!count} onClick={() => setCartOpen(true)}>
            {cart.sending || cart.old ? 'Check cart' : 'View cart'}
          </Btn>
        </div>
      </section>
      {cartOpen && count > 0 && (
        <PhoneCart title="Takeaway cart" sub="Not billed yet" onClose={() => setCartOpen(false)}>
          {cartBody}
        </PhoneCart>
      )}
      {reviewing && cart.lines.length > 0 && (
        <TakeawayReview
          lines={cart.lines}
          seen={cart.seen ?? {}}
          replaces={cart.replaces ?? null}
          busy={busy}
          onAccept={cart.accept}
          onRemove={(keys) => cart.drop((l) => keys.includes(lineKey(l)))}
          onOk={(body) => void send(body)}
          onClose={() => setReviewing(false)}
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
          <p>{plural(count, 'item')} will be removed. No bill was made for them.</p>
        </Confirm>
      )}
      {waiting && cart.lines.length > 0 && !cart.sending && (
        <Confirm
          title="Replace the cart that is here?"
          action="Replace it"
          onClose={() => void go('/takeaway', { replace: true })}
          onOk={() => load(waiting)}
        >
          <p>
            Another takeaway with {plural(count, 'item')} is not billed yet. If you continue, its dishes are
            removed and the dishes of void bill {waiting.invoiceNumber} take their place. If you cancel, you
            can start {waiting.invoiceNumber} again later from Order History.
          </p>
        </Confirm>
      )}
    </Page>
  );
}
