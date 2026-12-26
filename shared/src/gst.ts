import { compact } from './validation/index.js';

/** GST state code: the state, and how the PIN codes there begin. */
const STATES: Record<string, [string, RegExp]> = {
  '01': ['Jammu and Kashmir', /^1[89]/],
  '02': ['Himachal Pradesh', /^17/],
  '03': ['Punjab', /^1[4-6]/],
  '04': ['Chandigarh', /^16/],
  '05': ['Uttarakhand', /^2[46]/],
  '06': ['Haryana', /^1[23]/],
  '07': ['Delhi', /^11/],
  '08': ['Rajasthan', /^3[0-4]/],
  '09': ['Uttar Pradesh', /^2[0-8]/],
  '10': ['Bihar', /^8[0-5]/],
  '11': ['Sikkim', /^73/],
  '12': ['Arunachal Pradesh', /^79/],
  '13': ['Nagaland', /^79/],
  '14': ['Manipur', /^79/],
  '15': ['Mizoram', /^79/],
  '16': ['Tripura', /^79/],
  '17': ['Meghalaya', /^79/],
  '18': ['Assam', /^78/],
  '19': ['West Bengal', /^7[0-4]/],
  '20': ['Jharkhand', /^8[1-3]/],
  '21': ['Odisha', /^7[5-7]/],
  '22': ['Chhattisgarh', /^49/],
  '23': ['Madhya Pradesh', /^4[5-8]/],
  '24': ['Gujarat', /^3[6-9]/],
  '26': ['Dadra and Nagar Haveli and Daman and Diu', /^3[69]/],
  '27': ['Maharashtra', /^4[0-4]/],
  '29': ['Karnataka', /^5[6-9]/],
  '30': ['Goa', /^40/],
  '31': ['Lakshadweep', /^68/],
  '32': ['Kerala', /^6[7-9]/],
  '33': ['Tamil Nadu', /^6[0-4]/],
  '34': ['Puducherry', /^(53|60|67)/],
  '35': ['Andaman and Nicobar Islands', /^74/],
  '36': ['Telangana', /^50/],
  '37': ['Andhra Pradesh', /^5[0-3]/],
  '38': ['Ladakh', /^19/],
};
/** The state a GSTIN belongs to, when the PIN code in the address is not in it. A warning, never a refusal. */
export function gstStateMismatch(gstin: string, address: string): string | null {
  const state = STATES[compact(gstin).slice(0, 2)];
  const pin = /(?:^|\D)([1-9]\d{2})\s?(\d{3})(?!\d)/.exec(address);
  return state && pin && !state[1].test(pin[1]!) ? state[0] : null;
}
