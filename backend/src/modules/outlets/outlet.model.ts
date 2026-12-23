import { Schema, model } from 'mongoose';
import type { PriceMode } from '@ahvanam/shared';
import type { Id } from '../../common/db.js';

export interface TaxDoc {
  legalName: string;
  address: string;
  gstin: string;
  fssai: string;
  scheme: 'gst_regular' | null;
  priceMode: PriceMode | null;
  roundToRupee: boolean;
  invoicePrefix: string;
  rates: { rateBp: number; effectiveFrom: string }[];
}
export interface OutletDoc {
  _id: Id;
  organizationId: Id;
  name: string;
  code: string;
  slug: string;
  timezone: string;
  address: string;
  phone: string;
  branding: { logoUrl: string | null; coverUrl: string | null };
  tax: TaxDoc;
}
const text = { type: String, default: '' };
const schema = new Schema<OutletDoc>(
  {
    organizationId: { type: Schema.Types.ObjectId, required: true, index: true },
    name: { type: String, required: true },
    code: { type: String, required: true, unique: true, match: /^[A-Z]{2,5}$/ },
    slug: { type: String, required: true, unique: true, match: /^[a-z0-9-]{2,60}$/ },
    timezone: { type: String, default: 'Asia/Kolkata' },
    address: text,
    phone: text,
    branding: { logoUrl: { type: String, default: null }, coverUrl: { type: String, default: null } },
    tax: {
      legalName: text,
      address: text,
      gstin: text,
      fssai: text,
      scheme: { type: String, default: null },
      priceMode: { type: String, default: null },
      roundToRupee: { type: Boolean, default: false },
      invoicePrefix: text,
      rates: { type: [{ _id: false, rateBp: Number, effectiveFrom: String }], default: [] },
    },
  },
  { timestamps: true, collection: 'outlets' },
);
export const Outlet = model<OutletDoc>('Outlet', schema);
