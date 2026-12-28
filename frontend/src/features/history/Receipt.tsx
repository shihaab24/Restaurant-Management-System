import { formatDateTime, formatPaise, orderLabel, orderTypeOf, type Bill } from '@ahvanam/shared';
import { Totals } from '../floor/BillReview';

/** The bill as printed at 80 mm. The same layout is shown on screen. Bills are always in English (§13). */
export function Receipt({ b, duplicate, timezone }: { b: Bill; duplicate?: boolean; timezone: string }) {
  const takeaway = orderTypeOf(b) === 'TAKEAWAY';
  return (
    <div className="invoice bill" lang="en">
      <div className="inv-brand">
        <b>{b.seller.outletName}</b>
        <span>{b.seller.legalName}</span>
        <span>{b.seller.address}</span>
        <span className="mono">GSTIN {b.seller.gstin}</span>
        <span className="mono">FSSAI {b.seller.fssai}</span>
        <b style={{ marginTop: 6 }}>Tax invoice</b>
        {takeaway && <b style={{ fontSize: 22, lineHeight: 1.3 }}>{orderLabel(b).toUpperCase()}</b>}
      </div>
      {duplicate && <strong className="dup">DUPLICATE</strong>}
      {b.status === 'void' && <strong className="void-mark">VOID</strong>}
      <dl>
        <div>
          <dt>Bill number</dt>
          <dd className="mono">{b.invoiceNumber}</dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>{formatDateTime(b.issuedAt, timezone)}</dd>
        </div>
        {!takeaway && (
          <div>
            <dt>Table</dt>
            <dd>{b.tables.join('+')}</dd>
          </div>
        )}
        <div>
          <dt>Cashier</dt>
          <dd>{b.issuedBy.name}</dd>
        </div>
        {b.replaces && (
          <div>
            <dt>Replaces bill</dt>
            <dd className="mono">{b.replaces.invoiceNumber}</dd>
          </div>
        )}
      </dl>
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th>Qty</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {b.lines.map((l) => (
            <tr key={l.id}>
              <td>
                {l.name}
                <small>
                  {[l.option, ...l.addOns.map((a) => `+ ${a.name}`)].filter(Boolean).join(', ')}
                  {(l.option || l.addOns.length > 0) && ' · '}
                  {formatPaise(l.amountPaise / l.quantity)} each
                </small>
              </td>
              <td className="mono">{l.quantity}</td>
              <td className="mono">{formatPaise(l.amountPaise, { always2: true })}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Totals b={b} />
      <p className="inv-foot">
        SAC {b.sacCode} · Restaurant service
        <br />
        Thank you. Please visit again.
      </p>
    </div>
  );
}
