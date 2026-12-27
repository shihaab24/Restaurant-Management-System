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
  /** Google review link. Empty or missing hides the button on the public menu. */
  reviewUrl?: string;
  /** Social pages. Missing means never saved, see `socialPages`. Empty hides the button. */
  instagramUrl?: string;
  facebookUrl?: string;
  /** Uploaded pictures, and links to pictures elsewhere. An upload is shown before a link. */
  branding: {
    logoUrl: string | null;
    coverUrl: string | null;
    logoLink?: string | null;
    coverLink?: string | null;
  };
  /** Goes up with each change. Older records have none, which counts as 0. */
  version?: number;
  tax: TaxDoc;
}
/** The pages an outlet starts with. What an admin saves in Settings always wins, also an empty field. */
const FIRST_PAGES: Record<string, { instagramUrl: string; facebookUrl: string }> = {
  'ahvanam-main': {
    instagramUrl: 'https://www.instagram.com/ahvanamrestaurant',
    facebookUrl: 'https://www.facebook.com/share/1EvCZP9RuK/',
  },
};
export const socialPages = (o: Pick<OutletDoc, 'slug' | 'instagramUrl' | 'facebookUrl'>) => ({
  instagramUrl: o.instagramUrl ?? FIRST_PAGES[o.slug]?.instagramUrl ?? '',
  facebookUrl: o.facebookUrl ?? FIRST_PAGES[o.slug]?.facebookUrl ?? '',
});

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
    reviewUrl: text,
    instagramUrl: String,
    facebookUrl: String,
    version: { type: Number, default: 0 },
    branding: {
      logoUrl: { type: String, default: null },
      coverUrl: { type: String, default: null },
      logoLink: { type: String, default: null },
      coverLink: { type: String, default: null },
    },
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
