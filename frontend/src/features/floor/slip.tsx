import { formatDateTime, orderLabel, type Bill, type Ticket } from '@ahvanam/shared';
import { print } from '../../ui/print';

interface Slip {
  outlet: string;
  token: string;
  /** Printed large, so the kitchen sees at once where the food goes. */
  place: string;
  person: [string, string];
  at: string;
  lines: { id: string; name: string; option: string | null; addOns: { name: string }[]; quantity: number }[];
}
/** The order slip for the kitchen. It has no prices, because it is not a bill (§19.1). */
const printOrder = (s: Slip, timezone: string) =>
  print(
    <div className="invoice bill">
      <div className="inv-brand">
        <b>{s.outlet}</b>
        <span>Order slip, not a bill</span>
        <b style={{ fontSize: 22 }}>{s.token}</b>
        <b style={s.place.startsWith('TAKEAWAY') ? { fontSize: 22 } : undefined}>{s.place}</b>
      </div>
      <dl>
        <div>
          <dt>{s.person[0]}</dt>
          <dd>{s.person[1]}</dd>
        </div>
        <div>
          <dt>Sent</dt>
          <dd>{formatDateTime(s.at, timezone)}</dd>
        </div>
      </dl>
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th>Qty</th>
          </tr>
        </thead>
        <tbody>
          {s.lines.map((l) => (
            <tr key={l.id}>
              <td>
                <b>{l.name}</b>
                <small>{[l.option, ...l.addOns.map((a) => `+ ${a.name}`)].filter(Boolean).join(', ')}</small>
              </td>
              <td className="mono">
                <b>{l.quantity}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>,
  );

export const printSlip = (t: Ticket, outlet: string, timezone: string) =>
  printOrder(
    {
      outlet,
      token: t.token,
      place: `Table ${t.servingTable.label}`,
      person: ['Waiter', t.waiter.name],
      at: t.submittedAt,
      lines: t.lines
        .filter((l) => l.quantity > l.cancelledQuantity)
        .map((l) => ({ ...l, quantity: l.quantity - l.cancelledQuantity })),
    },
    timezone,
  );

/** From the bill, because a takeaway's order and bill are made together. */
export const printTakeawaySlip = (b: Bill, timezone: string) =>
  printOrder(
    {
      outlet: b.seller.outletName,
      token: b.tokens.join(', '),
      place: orderLabel(b).toUpperCase(),
      person: ['Taken by', b.waiters.join(', ')],
      at: b.startedAt,
      lines: b.lines,
    },
    timezone,
  );
