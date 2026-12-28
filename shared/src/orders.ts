/** Constitution §8. Dine-in belongs to a table. Takeaway is ordered and billed at the counter in one step. */
export const ORDER_TYPES = ['DINE_IN', 'TAKEAWAY'] as const;
export type OrderType = (typeof ORDER_TYPES)[number];

/** Records made before takeaway existed have no type. They are all dine-in. */
export const orderTypeOf = (x: { orderType?: OrderType | null }): OrderType => x.orderType ?? 'DINE_IN';

/** The place of a table in a takeaway token. Table names have at most 6 characters, so none can be the same. */
export const TAKEAWAY_MARK = 'TAKEAWAY';

/** What staff call an order: "T03+T04" or "Takeaway 7". */
export const orderLabel = (x: {
  orderType?: OrderType | null;
  takeawayNumber?: number | null;
  tables: readonly string[];
}): string =>
  orderTypeOf(x) === 'TAKEAWAY' ? `Takeaway ${x.takeawayNumber ?? ''}`.trim() : x.tables.join('+');
