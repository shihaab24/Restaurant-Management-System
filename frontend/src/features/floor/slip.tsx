import { formatDateTime, type Ticket } from '@ahvanam/shared';
import { print } from '../../ui/print';

/** The order slip for the kitchen. It has no prices, because it is not a bill (§19.1). */
export const printSlip = (t: Ticket, outlet: string, timezone: string) =>
  print(
    <div className="invoice bill">
      <div className="inv-brand">
        <b>{outlet}</b>
        <span>Order slip, not a bill</span>
        <b style={{ fontSize: 22 }}>{t.token}</b>
        <b>Table {t.servingTable.label}</b>
      </div>
      <dl>
        <div>
          <dt>Waiter</dt>
          <dd>{t.waiter.name}</dd>
        </div>
        <div>
          <dt>Sent</dt>
          <dd>{formatDateTime(t.submittedAt, timezone)}</dd>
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
          {t.lines
            .filter((l) => l.quantity > l.cancelledQuantity)
            .map((l) => (
              <tr key={l.id}>
                <td>
                  <b>{l.name}</b>
                  <small>
                    {[l.option, ...l.addOns.map((a) => `+ ${a.name}`)].filter(Boolean).join(', ')}
                  </small>
                </td>
                <td className="mono">
                  <b>{l.quantity - l.cancelledQuantity}</b>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>,
  );
