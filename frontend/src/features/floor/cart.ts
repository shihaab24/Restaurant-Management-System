import { useEffect, useState } from 'react';
import { lineTotal, type MenuItem, type SubmitTicket } from '@ahvanam/shared';
import { newKey } from '../../lib/api';
import { load, save } from '../../lib/storage';

export type CartLine = SubmitTicket['lines'][number];
export interface Cart {
  lines: CartLine[];
  /** The party this cart was started for. */
  sessionId: string | null;
  savedAt: number;
  /** Belongs to this cart for its whole life, so one cart can be sent only once, from any tab (§8). */
  id?: string;
  /** Who started it. Phones are shared, so the next person must see whose it is. */
  by?: { id: string; name: string };
  /**
   * Set while an order is being sent, and kept if the answer never came back. The same key is sent again,
   * so the kitchen can never receive it twice (§8).
   */
  sending: { key: string; expectedSessionId: string | null; body?: unknown } | null;
  /** Takeaway only: the voided bill this cart was started from. */
  replaces?: { id: string; number: string };
  /** Takeaway only: the price of one plate when the cashier last saw it, for each line. */
  seen?: Record<string, number>;
}
const PREFIX = 'ahv.cart.';
const key = (outletId: string, tableId: string) => `cart.${outletId}.${tableId}`;

export function unsentCarts(outletId?: string): number {
  try {
    return Object.keys(localStorage).filter((k) => k.startsWith(outletId ? `${PREFIX}${outletId}.` : PREFIX))
      .length;
  } catch {
    return 0;
  }
}
export const hasCart = (outletId: string, tableId: string) =>
  (load<Cart>(key(outletId, tableId))?.lines.length ?? 0) > 0;

/** The same dish with the same choices has the same key, so it is one line. */
export const lineKey = (l: CartLine) => [l.itemId, l.optionId, ...[...l.addOnIds].sort()].join('.');
const same = (a: CartLine, b: CartLine) => lineKey(a) === lineKey(b);

/** For a table that cannot take orders any more. The person can still see the cart and throw it away. */
export const leftCart = (outletId: string, tableId: string) => load<Cart>(key(outletId, tableId));
export const dropCart = (outletId: string, tableId: string) => save(key(outletId, tableId), null);

export function useCart(
  outletId: string,
  tableId: string,
  sessionId: string | null,
  me: { id: string; name: string },
) {
  const name = key(outletId, tableId);
  const empty: Cart = { lines: [], sessionId, savedAt: 0, sending: null };
  const [cart, setCart] = useState<Cart>(() => load<Cart>(name) ?? empty);
  /** A cart found on the device must be looked at before it is sent (§19). */
  const [old, setOld] = useState(() => cart.lines.length > 0);
  // Another tab changed, sent or cleared this cart, so this tab shows the same thing.
  useEffect(() => {
    const changed = (e: StorageEvent) => {
      if (e.key !== null && e.key !== `ahv.${name}`) return;
      const next = load<Cart>(name);
      setCart(next ?? { lines: [], sessionId: null, savedAt: 0, sending: null });
      if (!next) setOld(false);
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [name]);
  const put = (next: Cart) => {
    save(name, next.lines.length ? next : null);
    setCart(next);
  };
  const edit = (lines: CartLine[], seen = cart.seen) =>
    put({
      lines,
      sessionId: cart.lines.length ? cart.sessionId : sessionId,
      savedAt: Date.now(),
      id: cart.lines.length && cart.id ? cart.id : newKey(),
      by: cart.lines.length && cart.by ? cart.by : me,
      sending: null,
      ...(cart.replaces && { replaces: cart.replaces }),
      ...(seen && { seen }),
    });
  return {
    ...cart,
    old,
    keep: () => setOld(false),
    has: (line: CartLine) => cart.lines.some((l) => same(l, line)),
    /** `price` is what the person sees for one plate now. */
    add: (line: CartLine, price?: number) => {
      const at = cart.lines.findIndex((l) => same(l, line));
      edit(
        at < 0
          ? [...cart.lines, line]
          : cart.lines.map((l, i) =>
              i === at ? { ...l, quantity: Math.min(99, l.quantity + line.quantity) } : l,
            ),
        price === undefined || at >= 0 ? cart.seen : { ...cart.seen, [lineKey(line)]: price },
      );
    },
    setQuantity: (i: number, quantity: number) =>
      edit(
        quantity < 1
          ? cart.lines.filter((_, n) => n !== i)
          : cart.lines.map((l, n) => (n === i ? { ...l, quantity: Math.min(99, quantity) } : l)),
      ),
    drop: (test: (l: CartLine) => boolean) => edit(cart.lines.filter((l) => !test(l))),
    clear: () => {
      setOld(false);
      put(empty);
    },
    /** Marks the cart as being sent, reusing the key of an attempt whose answer never came. */
    begin: (expectedSessionId: string | null, body?: unknown) => {
      const sending = cart.sending ?? {
        key: cart.id ?? newKey(),
        expectedSessionId,
        ...(body !== undefined && { body }),
      };
      put({ ...cart, sending });
      return sending;
    },
    /** The server answered and saved nothing, so the cart can be changed again. */
    refused: () => put({ ...cart, sending: null }),
    /** The person looked at these prices and accepted them. */
    accept: (seen: Record<string, number>) => put({ ...cart, seen }),
    /** Starts a new cart with the dishes of a voided takeaway. */
    fill: (lines: CartLine[], replaces: { id: string; number: string }) => {
      setOld(false);
      put({ lines, sessionId: null, savedAt: Date.now(), id: newKey(), by: me, sending: null, replaces });
    },
    unlink: () => put({ ...cart, replaces: undefined, sending: null }),
  };
}

/** What the cart costs at today's menu prices. The server prices it again when it is sent. */
export function priceLine(l: CartLine, item: MenuItem | undefined) {
  const option = item?.options.find((o) => o.id === l.optionId);
  const addOns = item?.addOns.filter((a) => l.addOnIds.includes(a.id)) ?? [];
  const ok =
    item?.state === 'visible' &&
    (item.choiceLabel ? !!option : l.optionId === null) &&
    addOns.length === l.addOnIds.length;
  return {
    ok,
    option,
    addOns,
    totalPaise: ok
      ? lineTotal({
          unitPricePaise: option?.pricePaise ?? item.pricePaise ?? 0,
          addOns,
          quantity: l.quantity,
        })
      : 0,
  };
}

export const priceCart = (lines: CartLine[], items: Map<string, MenuItem>) =>
  lines.map((l) => ({ l, item: items.get(l.itemId), ...priceLine(l, items.get(l.itemId)) }));
export type PricedLine = ReturnType<typeof priceCart>[number];
