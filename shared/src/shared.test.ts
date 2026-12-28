import { describe, expect, it } from 'vitest';
import {
  ROLES,
  ROLE_PERMISSIONS,
  addDays,
  api,
  can,
  computeBill,
  divideRounded,
  financialYearLabel,
  formatPaise,
  isGstin,
  localDate,
  orderLabel,
  orderTypeOf,
  tableLabel,
  TAKEAWAY_MARK,
  gstStateMismatch,
  parseRupees,
  periodRange,
  shiftPeriod,
  pictureAddress,
} from './index.js';

const line = (unitPricePaise: number, quantity = 1, addOns: number[] = []) => ({
  unitPricePaise,
  quantity,
  addOns: addOns.map((pricePaise) => ({ pricePaise })),
});

describe('bill calculation (§10)', () => {
  it('adds GST on top and splits it equally', () => {
    const b = computeBill([line(68000, 2), line(32000, 2)], {
      rateBp: 500,
      priceMode: 'exclusive',
      roundToRupee: true,
    });
    expect(b).toEqual({
      subtotalPaise: 200000,
      taxablePaise: 200000,
      cgstPaise: 5000,
      sgstPaise: 5000,
      roundOffPaise: 0,
      totalPaise: 210000,
    });
  });
  it('takes GST out of inclusive prices and keeps the total', () => {
    const b = computeBill([line(10500)], { rateBp: 500, priceMode: 'inclusive', roundToRupee: false });
    expect(b).toMatchObject({ cgstPaise: 250, sgstPaise: 250, taxablePaise: 10000, totalPaise: 10500 });
  });
  it('charges add-ons for every unit', () => {
    expect(
      computeBill([line(10000, 3, [2000, 500])], { rateBp: 0, priceMode: 'exclusive', roundToRupee: false })
        .totalPaise,
    ).toBe(37500);
  });
  it('shows the round-off in both directions', () => {
    const up = computeBill([line(9950)], { rateBp: 500, priceMode: 'exclusive', roundToRupee: true });
    expect(up.totalPaise % 100).toBe(0);
    expect(up.taxablePaise + up.cgstPaise + up.sgstPaise + up.roundOffPaise).toBe(up.totalPaise);
    const down = computeBill([line(10010)], { rateBp: 0, priceMode: 'exclusive', roundToRupee: true });
    expect(down).toMatchObject({ totalPaise: 10000, roundOffPaise: -10 });
  });
  it('always adds up, for many amounts', () => {
    for (let p = 1; p < 40000; p += 137)
      for (const priceMode of ['inclusive', 'exclusive'] as const) {
        const b = computeBill([line(p, 3)], { rateBp: 1800, priceMode, roundToRupee: true });
        expect(b.taxablePaise + b.cgstPaise + b.sgstPaise + b.roundOffPaise).toBe(b.totalPaise);
        expect(Number.isInteger(b.totalPaise)).toBe(true);
      }
  });
  it('rounds halves up', () => {
    expect(divideRounded(5, 2)).toBe(3);
    expect(divideRounded(4, 3)).toBe(1);
  });
  it('reads and shows rupees', () => {
    expect(parseRupees('680.5')).toBe(68050);
    expect(['1,000', '₹1,25,000', 'Rs. 180', ' 1 000.5 '].map(parseRupees)).toEqual([
      100000, 12500000, 18000, 100050,
    ]);
    expect(parseRupees('-5')).toBeNull();
    expect(parseRupees('1e3')).toBeNull();
    expect(formatPaise(12345600)).toBe('₹1,23,456');
    expect(formatPaise(-50)).toBe('−₹0.50');
  });
});

describe('dates', () => {
  it('uses the outlet timezone', () => {
    expect(localDate(new Date('2026-12-23T19:00:00Z'), 'Asia/Kolkata')).toBe('2026-12-24');
  });
  it('follows the financial year', () => {
    expect(financialYearLabel('2026-12-23')).toBe('26-27');
    expect(financialYearLabel('2027-03-31')).toBe('26-27');
    expect(financialYearLabel('2027-04-01')).toBe('27-28');
    expect(periodRange('year', '2027-02-01')).toEqual({ from: '2026-04-01', to: '2027-03-31' });
    expect(periodRange('quarter', '2026-12-23')).toEqual({ from: '2026-10-01', to: '2026-12-31' });
  });
  it('starts weeks on Monday', () => {
    expect(periodRange('week', '2026-12-27')).toEqual({ from: '2026-12-21', to: '2026-12-27' });
  });
  it('moves between periods', () => {
    expect(shiftPeriod('month', '2026-03-31', -1)).toBe('2026-02-01');
    expect(shiftPeriod('year', '2026-12-23', -1)).toBe('2025-04-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('permissions (§4)', () => {
  it('denies what the table denies', () => {
    expect(can('waiter', 'bill.issue')).toBe(false);
    expect(can('waiter', 'order.cancel')).toBe(false);
    expect(can('waiter', 'history.view')).toBe(false);
    // Rows 56 and 57 of the bug sheet: a cashier may take orders too.
    expect(can('cashier', 'order.submit')).toBe(true);
    expect(can('cashier', 'day.reopen')).toBe(false);
    expect(can('cashier', 'menu.manage')).toBe(false);
    expect(can('cashier', 'staff.manage')).toBe(false);
    expect(ROLE_PERMISSIONS.waiter).toEqual(['floor.view', 'order.submit', 'table.merge', 'ticket.print']);
  });
});

describe('takeaway (§8)', () => {
  it('is for admins and cashiers only, and changes nothing else', () => {
    expect(ROLES.map((r) => can(r, 'takeaway.create'))).toEqual([true, true, false]);
    expect(can('waiter', 'order.submit')).toBe(true);
  });
  it('is named by its number, and older records are dine-in', () => {
    expect(orderLabel({ orderType: 'TAKEAWAY', takeawayNumber: 7, tables: [] })).toBe('Takeaway 7');
    expect(orderLabel({ orderType: 'DINE_IN', takeawayNumber: null, tables: ['T03', 'T04'] })).toBe(
      'T03+T04',
    );
    expect(orderLabel({ tables: ['T03'] })).toBe('T03');
    expect(orderTypeOf({})).toBe('DINE_IN');
  });
  it('has a mark that no table can be called', () => {
    expect(tableLabel.safeParse(TAKEAWAY_MARK).success).toBe(false);
  });
  it('refuses an empty cart and quantities that are not 1 to 99', () => {
    const line = (quantity: number) => ({ itemId: 'a'.repeat(24), optionId: null, addOnIds: [], quantity });
    const ok = (lines: object[]) => api.takeawayQuoteRequest.safeParse({ lines }).success;
    expect(ok([line(1)])).toBe(true);
    expect(ok([line(99)])).toBe(true);
    expect(ok([])).toBe(false);
    for (const q of [0, -1, 1.5, 100, NaN]) expect(ok([line(q)])).toBe(false);
    expect(ok(Array.from({ length: 61 }, () => line(1)))).toBe(false);
  });
});

it('checks the GSTIN check digit', () => {
  expect(isGstin('27AAPFU0939F1ZV')).toBe(true);
  expect(isGstin('27AAPFU0939F1ZA')).toBe(false);
});

describe('a GSTIN and the address on the bill (row 21)', () => {
  it('warns only when both are known and point to different states', () => {
    expect(gstStateMismatch('37AAPFU0939F1ZU', 'Main Road, Palakollu 534260')).toBeFalsy();
    expect(gstStateMismatch('27AAPFU0939F1ZV', 'Main Road, Palakollu 534260')).toBeTruthy();
    expect(gstStateMismatch('27AAPFU0939F1ZV', 'Main Road')).toBeFalsy();
    expect(gstStateMismatch('', 'Main Road, Palakollu 534260')).toBeFalsy();
  });
});

it('finds the picture inside a link copied from an image search', () => {
  const real = 'https://a.example/dal.jpg?w=9&h=2';
  const e = encodeURIComponent(real);
  for (const v of [
    real,
    ` "${real}" `,
    `https://www.google.com/imgres?q=dal&imgurl=${e}&docid=1`,
    `https://www.google.co.in/imgres?imgurl=${e}`,
    `https://www.bing.com/images/search?view=detailV2&mediaurl=${e}&expw=9`,
  ])
    expect(pictureAddress(v)).toBe(real);
  for (const v of [
    '',
    'dal.jpg',
    'https://www.google.com/imgres?imgurl=https%E0%A4%A',
    `https://x.example/?imgurl=${e}`,
  ])
    expect(pictureAddress(v)).toBe(v);
});
