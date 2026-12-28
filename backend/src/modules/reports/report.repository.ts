import type { ClientSession, PipelineStage } from 'mongoose';
import { divideRounded, type Metrics, type Report, type TypeFigures } from '@ahvanam/shared';
import type { Id } from '../../common/db.js';
import { Bill } from '../billing/bill.models.js';
import { Ticket } from '../sessions/session.models.js';

export interface Scope {
  organizationId: Id;
  /** Left out for the owner's combined view. */
  outletId?: Id;
}
const match = (s: Scope, from: string, to: string) => ({
  organizationId: s.organizationId,
  ...(s.outletId && { outletId: s.outletId }),
  businessDate: { $gte: from, $lte: to },
});
interface Sums {
  count: number;
  total: number;
  taxable: number;
  gst: number;
}
const NOTHING: Sums = { count: 0, total: 0, taxable: 0, gst: 0 };
const add = (a: Sums, b: Sums): Sums => ({
  count: a.count + b.count,
  total: a.total + b.total,
  taxable: a.taxable + b.taxable,
  gst: a.gst + b.gst,
});
const average = (s: Sums) => (s.count ? divideRounded(s.total, s.count) : 0);
const TAKEAWAY = { orderType: 'TAKEAWAY' as const };

const hourOf = (format: string, timezone: string) => ({
  // A corrected bill belongs to the hour of the sale, not of the correction.
  $dateToString: { date: { $ifNull: ['$soldAt', '$issuedAt'] }, format, timezone },
});
/** Counted by dish, so a dish that was renamed in between is one line, under its newest name. */
const topDishes = (bills: PipelineStage.Match['$match']): PipelineStage[] => [
  { $match: { ...bills, status: 'issued' } },
  { $unwind: '$lines' },
  {
    $group: {
      _id: { $ifNull: ['$lines.itemId', '$lines.name'] },
      quantity: { $sum: '$lines.quantity' },
      latest: { $max: { at: '$issuedAt', name: '$lines.name' } },
    },
  },
  { $sort: { quantity: -1, 'latest.name': 1 } },
  { $limit: 5 },
  { $project: { _id: 0, id: { $toString: '$_id' }, name: '$latest.name', quantity: 1 } },
];

/** Computed from the bills themselves every time (§11), so the figures cannot drift. */
export async function reportFigures(s: Scope, from: string, to: string, session?: ClientSession) {
  const run = <T>(stages: PipelineStage[]) =>
    Bill.aggregate<T>(stages)
      .session(session ?? null)
      .exec();
  // One at a time: a transaction cannot run queries side by side.
  const rows = await run<Sums & { _id: { status: 'issued' | 'void'; takeaway: boolean } }>([
    { $match: match(s, from, to) },
    {
      $group: {
        // Older bills have no type, and they are all dine-in.
        _id: { status: '$status', takeaway: { $eq: ['$orderType', TAKEAWAY.orderType] } },
        count: { $sum: 1 },
        total: { $sum: '$totalPaise' },
        taxable: { $sum: '$taxablePaise' },
        gst: { $sum: { $add: ['$cgstPaise', '$sgstPaise'] } },
      },
    },
  ]);
  const topItems = await run<Report['topItems'][number]>(topDishes(match(s, from, to)));
  const [cancelled] = await Ticket.aggregate<{ count: number; value: number }>([
    { $match: { ...match(s, from, to), 'lines.cancelledQuantity': { $gt: 0 } } },
    { $unwind: '$lines' },
    { $match: { 'lines.cancelledQuantity': { $gt: 0 } } },
    {
      $group: {
        _id: null,
        count: { $sum: '$lines.cancelledQuantity' },
        value: {
          $sum: {
            $multiply: [
              '$lines.cancelledQuantity',
              { $add: ['$lines.unitPricePaise', { $sum: '$lines.addOns.pricePaise' }] },
            ],
          },
        },
      },
    },
  ]).session(session ?? null);
  const sums = (status: 'issued' | 'void', takeaway: boolean) =>
    rows.find((r) => r._id.status === status && r._id.takeaway === takeaway) ?? NOTHING;
  // The totals are the two types added up, so they can never disagree.
  const issued = add(sums('issued', false), sums('issued', true));
  const voided = add(sums('void', false), sums('void', true));
  const metrics: Metrics = {
    ...sales(issued),
    cancelledItems: cancelled?.count ?? 0,
    cancelledPaise: cancelled?.value ?? 0,
    voidedBills: voided.count,
    voidedPaise: voided.total,
  };
  const figures = (takeaway: boolean, shareBp: number): TypeFigures => ({
    ...sales(sums('issued', takeaway)),
    shareBp,
    voidedBills: sums('void', takeaway).count,
    voidedPaise: sums('void', takeaway).total,
  });
  const share = issued.total ? divideRounded(sums('issued', true).total * 10_000, issued.total) : 0;
  const byType: Report['byType'] = {
    dineIn: figures(false, issued.total ? 10_000 - share : 0),
    takeaway: figures(true, share),
  };
  return { metrics, byType, topItems };
}
const sales = (s: Sums) => ({
  billedPaise: s.total,
  netPaise: s.taxable,
  gstPaise: s.gst,
  billCount: s.count,
  averagePaise: average(s),
});

/** What is ordered for takeaway, and in which hours of the day. */
export async function takeawayFigures(
  s: Scope,
  from: string,
  to: string,
  timezone: string,
  session?: ClientSession,
): Promise<Report['takeaway']> {
  const bills = { ...match(s, from, to), ...TAKEAWAY };
  const topItems = await Bill.aggregate<Report['topItems'][number]>(topDishes(bills)).session(
    session ?? null,
  );
  const hours = await Bill.aggregate<Report['takeaway']['hours'][number]>([
    { $match: { ...bills, status: 'issued' } },
    {
      $group: {
        _id: hourOf('%H', timezone),
        billCount: { $sum: 1 },
        billedPaise: { $sum: '$totalPaise' },
      },
    },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, hour: { $toInt: '$_id' }, billCount: 1, billedPaise: 1 } },
  ]).session(session ?? null);
  return { topItems, hours };
}

/** Category sales before GST is added, as printed on the bill lines. */
export const categorySales = (s: Scope, from: string, to: string) =>
  Bill.aggregate<{ name: string; amountPaise: number }>([
    { $match: { ...match(s, from, to), status: 'issued' } },
    { $unwind: '$lines' },
    { $group: { _id: '$lines.category', amountPaise: { $sum: '$lines.amountPaise' } } },
    { $sort: { amountPaise: -1, _id: 1 } },
    { $project: { _id: 0, name: '$_id', amountPaise: 1 } },
  ]).exec();

export const salesBy = (s: Scope, from: string, to: string, unit: 'date' | 'hour', timezone: string) =>
  Bill.aggregate<{ key: string; billedPaise: number; billCount: number }>([
    { $match: { ...match(s, from, to), status: 'issued' } },
    {
      $group: {
        _id: unit === 'date' ? '$businessDate' : hourOf('%Y-%m-%dT%H', timezone),
        billedPaise: { $sum: '$totalPaise' },
        billCount: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, key: '$_id', billedPaise: 1, billCount: 1 } },
  ]).exec();
