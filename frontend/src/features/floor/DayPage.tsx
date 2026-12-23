import { CalendarBlank } from '@phosphor-icons/react';
import { api, formatBusinessDate, formatDateTime } from '@ahvanam/shared';
import { Page } from '../../app/Page';
import { useOutlet } from '../../lib/auth';
import { plural, useFloor, useOutletQuery } from '../../lib/hooks';
import { Badge, Empty, Failed, Loading, Skeleton } from '../../ui/kit';
import { DayButton } from './DayActions';

export function DayPage() {
  const { can, timezone } = useOutlet();
  const floor = useFloor();
  const list = useOutletQuery(api.dayList, ['days'], '/days');
  const failed = floor.isError && !floor.data ? floor : list.isError && !list.data ? list : null;
  const day = floor.data?.day;
  const seated = floor.data?.tables.filter((t) => t.session).length ?? 0;
  return (
    <Page title="Business Day" sub="Open once before service, close once after the last bill.">
      {failed ? (
        <Failed error={failed.error} retry={() => void failed.refetch()} busy={failed.isFetching} />
      ) : !day || !list.data ? (
        <section className="settings">
          <Loading label="Loading the business day" />
          <Skeleton count={2} height={200} />
        </section>
      ) : (
        <>
          <section className="card sheet">
            <div className="row between">
              <h2>
                {formatBusinessDate(day.current?.date ?? day.today, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </h2>
              <Badge tone={day.current ? (day.current.overdue ? 'reserved' : 'available') : 'idle'} dot>
                {day.current ? (day.current.overdue ? 'Left open' : 'Open') : 'Closed'}
              </Badge>
            </div>
            <p className="muted">
              {day.current
                ? `Opened at ${formatDateTime(day.current.openedAt, timezone)} by ${day.current.openedBy.name}. ${seated ? `${plural(seated, 'table')} still seated.` : 'No tables are seated.'}`
                : day.latest?.date === day.today
                  ? `Closed at ${formatDateTime(day.latest.closedAt!, timezone)} by ${day.latest.closedBy?.name}.`
                  : 'Not opened yet. Waiters cannot send orders until it is.'}
            </p>
            {day.current?.overdue && (
              <p>This day was left open. Finish its tables and close it, then open today.</p>
            )}
            <div className="acts">
              {day.current && <DayButton what="close" day={day} />}
              {!day.current && day.latest?.date !== day.today && <DayButton what="open" day={day} />}
              {!day.current && day.latest && can('day.reopen') && <DayButton what="reopen" day={day} />}
            </div>
            {!day.current && day.latest?.date === day.today && !can('day.reopen') && (
              <p className="muted">Only an admin can reopen a closed day.</p>
            )}
          </section>
          <section className="card ledger" aria-label="Past days" style={{ overflowX: 'auto' }} tabIndex={0}>
            {list.data.days.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Opened</th>
                    <th>Closed</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.days.map((d) => (
                    <tr key={d.id} style={{ cursor: 'default' }}>
                      <td>
                        <b>
                          {formatBusinessDate(d.date, {
                            weekday: 'short',
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </b>
                      </td>
                      <td className="soft">
                        {formatDateTime(d.openedAt, timezone)}
                        <br />
                        {d.openedBy.name}
                      </td>
                      <td className="soft">
                        {d.closedAt ? (
                          <>
                            {formatDateTime(d.closedAt, timezone)}
                            <br />
                            {d.closedBy?.name}
                          </>
                        ) : (
                          '–'
                        )}
                      </td>
                      <td>
                        {d.status === 'open' ? (
                          <Badge tone="available">Open</Badge>
                        ) : d.closedLate ? (
                          <Badge tone="reserved">Closed late</Badge>
                        ) : (
                          <Badge tone="idle">Closed</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty icon={CalendarBlank} title="No days yet">
                Each day you open is listed here.
              </Empty>
            )}
          </section>
        </>
      )}
    </Page>
  );
}
