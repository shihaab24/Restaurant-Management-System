import type { z } from 'zod';
import type { TaxConfig, api } from '@ahvanam/shared';
import { env } from '../../config/env.js';
import { inTransaction, type Tenant, type Tx } from '../../common/db.js';
import type { Staff } from '../../common/http.js';
import { conflict, notFound, rule } from '../../common/errors.js';
import { audit } from '../audit/audit.js';
import { organizations } from '../organizations/organization.repository.js';
import type { OutletDoc, TaxDoc } from './outlet.model.js';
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
    [tax.fssai, 'FSSAI licence number'],
    [tax.scheme, 'Tax scheme'],
    [tax.priceMode, 'Whether prices include GST'],
    [tax.invoicePrefix, 'Invoice prefix'],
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
  async updateDetails(s: Staff, input: z.output<typeof api.outletDetails>) {
    return toDto(await change(s, 'outlet.details.updated', input, { $set: input }));
  },
  async updateBranding(s: Staff, input: z.output<typeof api.branding>) {
    return toDto(await change(s, 'outlet.branding.updated', input, { $set: { branding: input } }));
  },
  async updateTax(s: Staff, input: z.output<typeof api.taxSettings>) {
    const clash = (await outlets.inOrganization(s.organizationId)).find(
      (o) => !o._id.equals(s.outletId) && o.tax.invoicePrefix === input.invoicePrefix,
    );
    if (clash)
      throw conflict(
        'PREFIX_IN_USE',
        `${clash.name} already uses ${input.invoicePrefix}. Each outlet needs its own.`,
      );
    const set = Object.fromEntries(Object.entries(input).map(([k, v]) => [`tax.${k}`, v]));
    return toDto(await change(s, 'outlet.tax.updated', input, { $set: set }));
  },
  async addRate(s: Staff, input: z.output<typeof api.taxRate>) {
    const o = await load(s);
    const rates = [...o.tax.rates.filter((r) => r.effectiveFrom !== input.effectiveFrom), input].sort(
      (a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1),
    );
    if (rates.length > 40) throw rule('TOO_MANY_RATES', 'This outlet already has 40 rate changes');
    return toDto(await change(s, 'outlet.tax_rate.updated', input, { $set: { 'tax.rates': rates } }));
  },
};

const change = (s: Staff, action: string, after: unknown, update: Parameters<typeof outlets.update>[1]) =>
  inTransaction(async (tx) => {
    const before = await load(s, tx);
    const saved = await outlets.update(s, update, tx.session);
    await audit(tx, s, action, s.outletId, {
      before: { tax: before.tax, name: before.name, address: before.address, branding: before.branding },
      after,
    });
    return saved!;
  });
