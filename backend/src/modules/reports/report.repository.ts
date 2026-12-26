import type { ClientSession, PipelineStage } from 'mongoose';
import { divideRounded, type Metrics } from '@ahvanam/shared';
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
interface StatusRow {
  _id: 'issued' | 'void';
  count: number;
  total: number;
  taxable: number;
  gst: number;
}

/** Computed from the bills themselves every time (§11), so the figures cannot drift. */
export async function reportFigures(s: Scope, from: string, to: string, session?: ClientSession) {
  const run = <T>(stages: PipelineStage[]) =>
    Bill.aggregate<T>(stages)
      .session(session ?? null)
      .exec();
  // One at a time: a transaction cannot run queries side by side.
  const byStatus = await run<StatusRow>([
    { $match: match(s, from, to) },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        total: { $sum: '$totalPaise' },
        taxable: { $sum: '$taxablePaise' },
        gst: { $sum: { $add: ['$cgstPaise', '$sgstPaise'] } },
      },
    },
  ]);
  // Counted by dish, so a dish that was renamed in between is one line, under its newest name.
  const topItems = await run<{ id: string; name: string; quantity: number }>([
    { $match: { ...match(s, from, to), status: 'issued' } },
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
  ]);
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
  const issued = byStatus.find((r) => r._id === 'issued');
  const voided = byStatus.find((r) => r._id === 'void');
  const metrics: Metrics = {
    billedPaise: issued?.total ?? 0,
    netPaise: issued?.taxable ?? 0,
    gstPaise: issued?.gst ?? 0,
    billCount: issued?.count ?? 0,
    averagePaise: issued ? divideRounded(issued.total, issued.count) : 0,
    cancelledItems: cancelled?.count ?? 0,
    cancelledPaise: cancelled?.value ?? 0,
    voidedBills: voided?.count ?? 0,
    voidedPaise: voided?.total ?? 0,
  };
  return { metrics, topItems };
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
        _id:
          unit === 'date'
            ? '$businessDate'
            : {
                // A corrected bill belongs to the hour of the sale, not of the correction.
                $dateToString: {
                  date: { $ifNull: ['$soldAt', '$issuedAt'] },
                  format: '%Y-%m-%dT%H',
                  timezone,
                },
              },
        billedPaise: { $sum: '$totalPaise' },
        billCount: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, key: '$_id', billedPaise: 1, billCount: 1 } },
  ]).exec();
