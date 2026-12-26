import type { z } from 'zod';
import { addDays, localDate, type TaxConfig, type api } from '@ahvanam/shared';
import { env } from '../../config/env.js';
import { now } from '../../common/clock.js';
import { inTransaction, type Tenant, type Tx } from '../../common/db.js';
import type { Staff } from '../../common/http.js';
import { conflict, notFound, rule } from '../../common/errors.js';
import { assertStoredImage } from '../../integrations/images/images.js';
import { audit, type AuditAction } from '../audit/audit.js';
import { usedPrefix } from '../billing/bill.models.js';
import { organizations } from '../organizations/organization.repository.js';
import { socialPages, type OutletDoc, type TaxDoc } from './outlet.model.js';
import { outlets } from './outlet.repository.js';

/** The rate in force on a business date (§10: a rate change never alters issued bills). */
export function rateOn(tax: TaxDoc, date: string): number | null {
  const r = tax.rates
    .filter((x) => x.effectiveFrom <= date)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0];
  return r ? r.rateBp : null;
}
export function missingTaxDetails(tax: TaxDoc): string[] {
  const need: [unknown, string][] = [
    [tax.legalName, 'Legal name'],
    [tax.address, 'Registered address'],
    [tax.gstin, 'GSTIN'],
    [tax.fssai, 'FSSAI licence'],
    [tax.scheme, 'Tax scheme'],
    [tax.priceMode, 'Menu prices'],
    [tax.invoicePrefix, 'Bill number prefix'],
    [tax.rates.length, 'GST rate'],
  ];
  return need.filter(([v]) => !v).map(([, name]) => name);
}
/** Billing stays off until the tax details are complete (§23.3). */
export function taxConfig(o: OutletDoc, date: string): TaxConfig {
  const missing = missingTaxDetails(o.tax);
  const rateBp = rateOn(o.tax, date);
  if (missing.length || rateBp === null || !o.tax.priceMode)
    throw rule('BILLING_NOT_READY', 'Billing is off until an admin completes the tax settings', {
      missing: missing.length ? missing : ['A GST rate for this date'],
    });
  return { rateBp, priceMode: o.tax.priceMode, roundToRupee: o.tax.roundToRupee };
}

async function toDto(o: OutletDoc): Promise<z.input<typeof api.outlet>> {
  const [org] = await organizations.byIds([o.organizationId]);
  const missing = missingTaxDetails(o.tax);
  return {
    ...o,
    id: String(o._id),
    organizationId: String(o.organizationId),
    organizationName: org?.name ?? '',
    reviewUrl: o.reviewUrl ?? '',
    ...socialPages(o),
    version: o.version ?? 0,
    branding: {
      logoUrl: o.branding.logoUrl,
      coverUrl: o.branding.coverUrl,
      logoLink: o.branding.logoLink ?? null,
      coverLink: o.branding.coverLink ?? null,
    },
    billingReady: missing.length === 0,
    billingMissing: missing,
    publicMenuUrl: `${env().APP_ORIGIN[0]}/m/${o.slug}`,
  };
}
async function load(t: Tenant, tx?: Tx): Promise<OutletDoc> {
  const o = await outlets.byId(t.outletId, tx?.session);
  if (!o) throw notFound('That outlet');
  return o;
}

export const outletService = {
  load,
  get: async (t: Tenant) => toDto(await load(t)),
  async updateDetails(s: Staff, { expectedVersion, ...input }: z.output<typeof api.outletDetails>) {
    return toDto(await change(s, 'outlet.details.updated', input, expectedVersion, () => input));
  },
  async updateBranding(s: Staff, { expectedVersion, ...input }: z.output<typeof api.branding>) {
    return toDto(
      await change(s, 'outlet.branding.updated', input, expectedVersion, (o) => {
        if (input.logoUrl !== o.branding.logoUrl) assertStoredImage(input.logoUrl);
        if (input.coverUrl !== o.branding.coverUrl) assertStoredImage(input.coverUrl);
        return { branding: input };
      }),
    );
  },
  async updateTax(s: Staff, { expectedVersion, ...input }: z.output<typeof api.taxSettings>) {
    const set = Object.fromEntries(Object.entries(input).map(([k, v]) => [`tax.${k}`, v]));
    return toDto(
      await change(s, 'outlet.tax.updated', input, expectedVersion, async (o, tx) => {
        if (o.tax.invoicePrefix !== input.invoicePrefix) await checkPrefix(s, input.invoicePrefix, tx);
        return set;
      }),
    );
  },
  async addRate(s: Staff, { replace, ...input }: z.output<typeof api.taxRate>) {
    return toDto(
      await change(s, 'outlet.tax_rate.updated', input, undefined, (o) => {
        const today = localDate(now(), o.timezone);
        if (input.effectiveFrom < addDays(today, -366) || input.effectiveFrom > addDays(today, 366))
          throw rule('RATE_DATE_FAR', 'Choose a start date within one year of today');
        const same = o.tax.rates.find((r) => r.effectiveFrom === input.effectiveFrom);
        if (same && !replace)
          throw conflict('RATE_EXISTS', `A rate of ${same.rateBp / 100}% already starts on that date`);
        const rates = [...o.tax.rates.filter((r) => r !== same), input].sort((a, b) =>
          a.effectiveFrom < b.effectiveFrom ? -1 : 1,
        );
        if (rates.length > 40) throw rule('TOO_MANY_RATES', 'This outlet already has 40 rate changes');
        return { 'tax.rates': rates };
      }),
    );
  },
  /** A rate that has started may be on issued bills, so only a planned one can be taken back. */
  async removeRate(s: Staff, input: z.output<typeof api.taxRateRemoval>) {
    return toDto(
      await change(s, 'outlet.tax_rate.removed', input, undefined, (o) => {
        const rates = o.tax.rates.filter((r) => r.effectiveFrom !== input.effectiveFrom);
        if (rates.length === o.tax.rates.length) throw notFound('That GST rate');
        if (input.effectiveFrom <= localDate(now(), o.timezone))
          throw rule('RATE_STARTED', 'This rate has already started, so it stays in the list');
        return { 'tax.rates': rates };
      }),
    );
  },
};

/** Two outlets with one prefix would give two bills the same number, also when one of them used it before. */
async function checkPrefix(s: Staff, prefix: string, tx: Tx): Promise<void> {
  for (const o of await outlets.inOrganization(s.organizationId)) {
    if (o._id.equals(s.outletId)) continue;
    if (o.tax.invoicePrefix === prefix)
      throw conflict('PREFIX_IN_USE', `${o.name} already uses ${prefix}. Each outlet needs its own.`);
    if (await usedPrefix({ organizationId: o.organizationId, outletId: o._id }, prefix, tx))
      throw conflict(
        'PREFIX_IN_USE',
        `${o.name} has issued bills with ${prefix}. Choose one nobody has used.`,
      );
  }
}

const listeners: (() => void)[] = [];
/** The public menu shows outlet details, and has to know when they change. */
export const onOutletChange = (fn: () => void): void => void listeners.push(fn);

async function change(
  s: Staff,
  action: AuditAction,
  after: unknown,
  expectedVersion: number | undefined,
  update: (o: OutletDoc, tx: Tx) => object | Promise<object>,
): Promise<OutletDoc> {
  const saved = await inTransaction(async (tx) => {
    const before = await load(s, tx);
    if (expectedVersion !== undefined && expectedVersion !== (before.version ?? 0))
      throw conflict(
        'SETTINGS_CHANGED',
        'These settings were changed somewhere else. Reload the page to see them, then make your change again.',
      );
    const saved = await outlets.update(
      s,
      { $set: await update(before, tx), $inc: { version: 1 } },
      tx.session,
    );
    await audit(tx, s, action, s.outletId, {
      before: { tax: before.tax, name: before.name, address: before.address, branding: before.branding },
      after,
    });
    return saved!;
  });
  listeners.forEach((fn) => fn());
  return saved;
}
