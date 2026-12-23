import { useState } from 'react';
import { lineTotal, type MenuItem, type SubmitTicket } from '@ahvanam/shared';
import { newKey } from '../../lib/api';
import { load, save } from '../../lib/storage';

export type CartLine = SubmitTicket['lines'][number];
export interface Cart {
  lines: CartLine[];
  /** The party this cart was started for. */
  sessionId: string | null;
  savedAt: number;
  /**
   * Set while an order is being sent, and kept if the answer never came back. The same key is sent again,
   * so the kitchen can never receive it twice (§8).
   */
  sending: { key: string; expectedSessionId: string | null } | null;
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

const same = (a: CartLine, b: CartLine) =>
  a.itemId === b.itemId &&
  a.optionId === b.optionId &&
  [...a.addOnIds].sort().join() === [...b.addOnIds].sort().join();

export function useCart(outletId: string, tableId: string, sessionId: string | null) {
  const name = key(outletId, tableId);
  const [cart, setCart] = useState<Cart>(
    () => load<Cart>(name) ?? { lines: [], sessionId, savedAt: 0, sending: null },
  );
  /** A cart found on the device must be looked at before it is sent (§19). */
  const [old, setOld] = useState(() => cart.lines.length > 0);
  const put = (next: Cart) => {
    save(name, next.lines.length ? next : null);
    setCart(next);
  };
  const edit = (lines: CartLine[]) =>
    put({
      lines,
      sessionId: cart.lines.length ? cart.sessionId : sessionId,
      savedAt: Date.now(),
      sending: null,
    });
  return {
    ...cart,
    old,
    keep: () => setOld(false),
    add: (line: CartLine) => {
      const at = cart.lines.findIndex((l) => same(l, line));
      edit(
        at < 0
          ? [...cart.lines, line]
          : cart.lines.map((l, i) =>
              i === at ? { ...l, quantity: Math.min(99, l.quantity + line.quantity) } : l,
            ),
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
      put({ lines: [], sessionId, savedAt: 0, sending: null });
    },
    /** Marks the cart as being sent, reusing the key of an attempt whose answer never came. */
    begin: (expectedSessionId: string | null) => {
      const sending = cart.sending ?? { key: newKey(), expectedSessionId };
      put({ ...cart, sending });
      return sending;
    },
    /** The server answered and saved nothing, so the cart can be changed again. */
    refused: () => put({ ...cart, sending: null }),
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
