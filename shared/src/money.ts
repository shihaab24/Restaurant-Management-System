/** Constitution §10. Money is integer paise and rates are basis points. No floating-point money. */
export type PriceMode = 'inclusive' | 'exclusive';
export interface TaxConfig {
  rateBp: number;
  priceMode: PriceMode;
  roundToRupee: boolean;
}
export interface PricedLine {
  unitPricePaise: number;
  addOns: readonly { pricePaise: number }[];
  quantity: number;
}
export interface BillTotals {
  subtotalPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  roundOffPaise: number;
  totalPaise: number;
}

/** Rounds n/d to the nearest integer, halves up. Exact for the sizes a bill can reach. */
export function divideRounded(n: number, d: number): number {
  const N = BigInt(n);
  const D = BigInt(d);
  return Number((2n * N + D) / (2n * D));
}

export const lineTotal = (l: PricedLine): number =>
  (l.unitPricePaise + l.addOns.reduce((s, a) => s + a.pricePaise, 0)) * l.quantity;

export function computeBill(lines: readonly PricedLine[], tax: TaxConfig): BillTotals {
  const subtotalPaise = lines.reduce((s, l) => s + lineTotal(l), 0);
  // rateBp is always even, so half of it is a whole number of basis points.
  const halfBp = tax.rateBp / 2;
  const half =
    tax.priceMode === 'exclusive'
      ? divideRounded(subtotalPaise * halfBp, 10_000)
      : divideRounded(subtotalPaise * halfBp, 10_000 + tax.rateBp);
  const taxablePaise = tax.priceMode === 'exclusive' ? subtotalPaise : subtotalPaise - 2 * half;
  const exact = taxablePaise + 2 * half;
  const totalPaise = tax.roundToRupee ? divideRounded(exact, 100) * 100 : exact;
  return {
    subtotalPaise,
    taxablePaise,
    cgstPaise: half,
    sgstPaise: half,
    roundOffPaise: totalPaise - exact,
    totalPaise,
  };
}

const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const exactFmt = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹1,323 for whole rupees, ₹1,322.50 otherwise. */
export function formatPaise(paise: number, options: { always2?: boolean } = {}): string {
  const sign = paise < 0 ? '−' : '';
  const abs = Math.abs(paise);
  const text = options.always2 || abs % 100 !== 0 ? exactFmt.format(abs / 100) : whole.format(abs / 100);
  return `${sign}₹${text}`;
}

export function formatPaiseShort(paise: number): string {
  const r = paise / 100;
  if (r >= 1e7) return `₹${+(r / 1e7).toFixed(1)}Cr`;
  if (r >= 1e5) return `₹${+(r / 1e5).toFixed(1)}L`;
  if (r >= 1000) return `₹${+(r / 1000).toFixed(1)}K`;
  return `₹${Math.round(r)}`;
}

/** Reads "680" or "680.50" typed by a person into paise. Returns null when it is not a price. */
export function parseRupees(text: string): number | null {
  // Written the way the app writes it: ₹1,250.50
  const plain = text.replace(/₹|rs\.?|[,\s]/gi, '');
  const m = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(plain);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

export const formatRate = (bp: number): string => `${+(bp / 100).toFixed(2)}%`;
