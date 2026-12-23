import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MenuItem } from '@ahvanam/shared';
import { priceLine, unsentCarts, useCart } from '../src/features/floor/cart';

const line = { itemId: 'a'.repeat(24), optionId: null, addOnIds: [], quantity: 1 };
const start = (session: string | null = null) =>
  renderHook(({ s }) => useCart('out', 'tab', s), { initialProps: { s: session } });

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
  it('uses a new key once the server has refused, or the cart has changed', () => {
    const { result } = start();
    act(() => result.current.add(line));
    const keys: string[] = [];
    act(() => void keys.push(result.current.begin(null).key));
    act(() => result.current.refused());
    act(() => void keys.push(result.current.begin(null).key));
    act(() => result.current.add(line));
    act(() => void keys.push(result.current.begin(null).key));
    expect(new Set(keys).size).toBe(3);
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
});
