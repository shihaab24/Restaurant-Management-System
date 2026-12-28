import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MenuItem } from '@ahvanam/shared';
import { priceLine, unsentCarts, useCart } from '../src/features/floor/cart';

const line = { itemId: 'a'.repeat(24), optionId: null, addOnIds: [], quantity: 1 };
const asha = { id: 'u1', name: 'Asha' };
const start = (session: string | null = null, me = asha) =>
  renderHook(({ s }) => useCart('out', 'tab', s, me), { initialProps: { s: session } });

describe('the cart', () => {
  it('joins the same dish and keeps different choices apart', () => {
    const { result } = start();
    act(() => result.current.add(line));
    act(() => result.current.add(line));
    act(() => result.current.add({ ...line, optionId: 'b'.repeat(24) }));
    expect(result.current.lines.map((l) => l.quantity)).toEqual([2, 1]);
  });
  it('survives a reload and asks before an old cart is sent', () => {
    const first = start();
    act(() => first.result.current.add(line));
    expect(first.result.current.old).toBe(false);
    first.unmount();
    expect(unsentCarts()).toBe(1);
    const second = start('s2');
    expect(second.result.current.old).toBe(true);
    // Still aimed at the party it was started for, so the server can notice the change
    expect(second.result.current.sessionId).toBeNull();
    act(() => second.result.current.clear());
    expect(unsentCarts()).toBe(0);
  });
  it('sends again with the same key when the answer was lost, even after a reload', () => {
    const first = start();
    act(() => first.result.current.add(line));
    let sent!: { key: string };
    act(() => void (sent = first.result.current.begin(null)));
    first.unmount();
    const second = start();
    let again!: { key: string };
    act(() => void (again = second.result.current.begin('other')));
    expect(again).toEqual(sent);
  });
  // One cart has one key for its whole life. The server saves a key once and refuses it for a different
  // order, so no path (a refusal, a change, another tab) can save the same cart twice.
  it('keeps one key for one cart, and gives the next cart a new one', () => {
    const { result } = start();
    act(() => result.current.add(line));
    const keys: string[] = [];
    act(() => void keys.push(result.current.begin(null).key));
    act(() => result.current.refused());
    act(() => result.current.add(line));
    act(() => void keys.push(result.current.begin(null).key));
    expect(keys[0]).toBe(keys[1]);
    act(() => result.current.clear());
    act(() => result.current.add(line));
    act(() => void keys.push(result.current.begin(null).key));
    expect(keys[2]).not.toBe(keys[0]);
  });
  it('marks dishes that can no longer be ordered', () => {
    const item = {
      id: line.itemId,
      state: 'visible',
      choiceLabel: null,
      pricePaise: 5000,
      options: [],
      addOns: [],
    } as unknown as MenuItem;
    expect(priceLine({ ...line, quantity: 2 }, item)).toMatchObject({ ok: true, totalPaise: 10000 });
    expect(priceLine(line, { ...item, state: 'hidden' }).ok).toBe(false);
    expect(priceLine(line, undefined).ok).toBe(false);
    expect(priceLine({ ...line, addOnIds: ['c'.repeat(24)] }, item).ok).toBe(false);
  });
  it('is one cart in two tabs, so a sent order is not sent again from the other (row 94)', () => {
    const [one, two] = [start(), start()];
    act(() => one.result.current.add(line));
    // The browser tells the other tab about every change.
    const tell = (newValue: string | null) =>
      act(
        () => void window.dispatchEvent(new StorageEvent('storage', { key: 'ahv.cart.out.tab', newValue })),
      );
    tell(localStorage.getItem('ahv.cart.out.tab'));
    expect(two.result.current.lines).toHaveLength(1);
    let keys: string[] = [];
    act(() => {
      keys = [one.result.current.begin(null).key, two.result.current.begin(null).key];
    });
    expect(keys[0]).toBe(keys[1]);
    act(() => one.result.current.clear());
    tell(null);
    expect(two.result.current.lines).toHaveLength(0);
  });
  it('remembers who typed it on a shared phone (row 97)', () => {
    const first = start();
    act(() => first.result.current.add(line));
    first.unmount();
    const ravi = start(null, { id: 'u2', name: 'Ravi' });
    expect(ravi.result.current.by).toEqual(asha);
    act(() => ravi.result.current.clear());
  });
  it('keeps the price a takeaway dish had when it was chosen, until the cashier accepts another', () => {
    const { result } = start();
    act(() => result.current.add(line, 5000));
    act(() => result.current.add(line, 6000));
    const [seen] = Object.entries(result.current.seen!);
    expect(seen![1]).toBe(5000);
    act(() => result.current.accept({ [seen![0]]: 6000 }));
    expect(result.current.seen![seen![0]]).toBe(6000);
    act(() => result.current.clear());
    expect(result.current.seen).toBeUndefined();
  });
  it('sends exactly the same takeaway again, also after a reload', () => {
    const first = start();
    act(() => first.result.current.add(line));
    act(() => void first.result.current.begin(null, { total: 1 }));
    first.unmount();
    const second = start();
    let again!: { body?: unknown };
    act(() => void (again = second.result.current.begin(null, { total: 2 })));
    expect(again.body).toEqual({ total: 1 });
  });
  it('starts a voided takeaway again and remembers which bill it replaces', () => {
    const { result } = start();
    act(() => result.current.fill([line], { id: 'b1', number: 'AH1' }));
    act(() => result.current.add(line));
    expect(result.current.replaces).toEqual({ id: 'b1', number: 'AH1' });
    expect(result.current.old).toBe(false);
    act(() => result.current.unlink());
    expect(result.current.replaces).toBeUndefined();
    expect(result.current.lines).toHaveLength(1);
  });
});
