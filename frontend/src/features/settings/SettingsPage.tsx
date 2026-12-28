import { zodResolver } from '@hookform/resolvers/zod';
import {
  Copy,
  DownloadSimple,
  ForkKnife,
  Image as Picture,
  ImageSquare,
  LinkSimple,
  Plus,
  Printer,
  Trash,
} from '@phosphor-icons/react';
import { toDataURL } from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import {
  addDays,
  api,
  financialYearLabel,
  formatBusinessDate,
  formatRate,
  GST_RATES_BP,
  gstStateMismatch,
  httpsUrl,
  localDate,
  type Outlet,
} from '@ahvanam/shared';
import { Page } from '../../app/Page';
import { call, post } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { useAction, useOutletDetails, useOutletQuery } from '../../lib/hooks';
import { Badge, Btn, Confirm, Dialog, Failed, Field, Input, Loading, Photo, Skeleton } from '../../ui/kit';
import { LeaveGuard } from '../../ui/leave';
import { print } from '../../ui/print';
import { toast } from '../../ui/toast';
import { PhotoPicker } from '../menu/PhotoPicker';
import { Appearance } from './Appearance';

export function SettingsPage() {
  const q = useOutletDetails();
  return (
    <Page title="Settings" sub="Details printed on bills, GST, the public menu and how this device looks.">
      <section className="settings">
        {q.isPending ? (
          <>
            <Loading label="Loading settings" />
            <Skeleton count={3} height={240} />
          </>
        ) : !q.data ? (
          <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
        ) : (
          <>
            {!q.data.billingReady && (
              <div className="note" role="status">
                <div>
                  <b>Bills cannot be issued yet.</b> Still needed below: {needed(q.data)}. Then press Save GST
                  details.
                </div>
              </div>
            )}
            <Details key={`d${q.data.id}`} o={q.data} />
            <Tax key={`t${q.data.id}`} o={q.data} />
            <Rates o={q.data} />
            <Branding o={q.data} />
            <Emails />
            <PublicLink o={q.data} />
          </>
        )}
        <Appearance />
      </section>
    </Page>
  );
}

/** Every name here is the name of a box on this page. The tax scheme is set by saving. */
const needed = (o: Outlet) =>
  o.billingMissing.filter((x) => x !== 'Tax scheme').join(', ') || 'a check of GST and bills';

/**
 * The version these boxes were filled from. A change made elsewhere to the same boxes is shown at once,
 * or, when something is already typed here, refused by the server instead of overwritten.
 */
function useSeen(o: Outlet, values: object, dirty: boolean, reset: () => void): number {
  const now = JSON.stringify(values);
  const [seen, setSeen] = useState({ values: now, version: o.version });
  const same = seen.values === now;
  // Nothing is typed here, so the boxes can follow what was saved elsewhere.
  if (!same && !dirty) setSeen({ values: now, version: o.version });
  useEffect(() => {
    if (!dirty) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change from the server matters here
  }, [now]);
  return same ? o.version : seen.version;
}

function useSave<A>(run: (path: string, a: A) => Promise<unknown>, text: string, done?: () => void) {
  const { path } = useOutlet();
  return useAction((a: A) => run(path, a), {
    refresh: ['outlet', 'floor', 'takeaway'],
    done: () => {
      toast(text);
      done?.();
    },
  });
}

function Details({ o }: { o: Outlet }) {
  const resolver = useMemo(() => zodResolver(api.outletDetails), []);
  const values = {
    name: o.name,
    address: o.address,
    phone: o.phone,
    reviewUrl: o.reviewUrl,
    instagramUrl: o.instagramUrl,
    facebookUrl: o.facebookUrl,
  };
  const f = useForm<z.input<typeof api.outletDetails>, unknown, z.output<typeof api.outletDetails>>({
    resolver,
    defaultValues: values,
  });
  const { isDirty } = f.formState;
  const seen = useSeen(o, values, isDirty, () => f.reset(values));
  const save = useSave(
    (p, body: unknown) => call(api.outlet, p, { method: 'PATCH', body }),
    'Outlet details saved',
    () => f.reset(f.getValues()),
  );
  const e = f.formState.errors;
  return (
    <form
      className="card sheet"
      noValidate
      onSubmit={(ev) => void f.handleSubmit((v) => save.mutate({ ...v, expectedVersion: seen }))(ev)}
    >
      <LeaveGuard when={isDirty} />
      <h2>Outlet details</h2>
      <div className="two">
        <Input label="Outlet name" maxLength={60} error={e.name?.message} {...f.register('name')} />
        <Input
          label="Phone, shown on the public menu"
          type="tel"
          maxLength={20}
          error={e.phone?.message}
          {...f.register('phone')}
        />
      </div>
      <Field label="Address" hint="Street, city and 6-digit PIN code" error={e.address?.message}>
        {(p) => <textarea rows={2} maxLength={240} {...p} {...f.register('address')} />}
      </Field>
      <Input
        label="Google review link (optional)"
        type="url"
        inputMode="url"
        placeholder="https://g.page/r/…/review"
        hint="From Google Business Profile, Ask for reviews. Guests get a Review us button on the menu."
        error={e.reviewUrl?.message}
        {...f.register('reviewUrl')}
      />
      <div className="two">
        <Input
          label="Instagram page (optional)"
          type="url"
          inputMode="url"
          placeholder="https://www.instagram.com/…"
          hint="Shown on the menu beside the Google review button. Leave empty to hide it."
          error={e.instagramUrl?.message}
          {...f.register('instagramUrl')}
        />
        <Input
          label="Facebook page (optional)"
          type="url"
          inputMode="url"
          placeholder="https://www.facebook.com/…"
          hint="Shown on the menu beside the Google review button. Leave empty to hide it."
          error={e.facebookUrl?.message}
          {...f.register('facebookUrl')}
        />
      </div>
      <dl className="kv">
        <div>
          <dt>Outlet code</dt>
          <dd className="mono">{o.code}</dd>
        </div>
        <div>
          <dt>Time zone</dt>
          <dd>{o.timezone}</dd>
        </div>
      </dl>
      <div>
        <Btn type="submit" look="primary" busy={save.isPending} disabled={!isDirty}>
          Save details
        </Btn>
      </div>
    </form>
  );
}

function Tax({ o }: { o: Outlet }) {
  const resolver = useMemo(() => zodResolver(api.taxSettings), []);
  const values = {
    legalName: o.tax.legalName,
    address: o.tax.address,
    gstin: o.tax.gstin,
    fssai: o.tax.fssai,
    scheme: 'gst_regular' as const,
    priceMode: o.tax.priceMode ?? undefined,
    roundToRupee: o.tax.roundToRupee,
    invoicePrefix: o.tax.invoicePrefix || o.code.slice(0, 3),
  };
  const f = useForm<z.input<typeof api.taxSettings>, unknown, z.output<typeof api.taxSettings>>({
    resolver,
    defaultValues: values,
  });
  const { isDirty } = f.formState;
  const seen = useSeen(o, values, isDirty, () => f.reset(values));
  const save = useSave(
    (p, v: unknown) => call(api.outlet, `${p}/tax`, { method: 'PUT', body: v }),
    'GST details saved',
    () => f.reset(f.getValues()),
  );
  const e = f.formState.errors;
  const r = f.register;
  // eslint-disable-next-line react-hooks/incompatible-library -- react-hook-form's watch is meant for this
  const [gstin, address, prefix] = f.watch(['gstin', 'address', 'invoicePrefix']);
  const state = gstStateMismatch(gstin, address);
  const year = financialYearLabel(localDate(new Date(), o.timezone));
  return (
    <form
      className="card sheet"
      noValidate
      onSubmit={(ev) => void f.handleSubmit((v) => save.mutate({ ...v, expectedVersion: seen }))(ev)}
    >
      <LeaveGuard when={isDirty} />
      <h2>GST and bills</h2>
      <p className="muted">These are printed on every bill. Past bills never change when you edit this.</p>
      <div className="two">
        <Input label="Legal name" maxLength={100} error={e.legalName?.message} {...r('legalName')} />
        <Input
          label="GSTIN"
          className="mono"
          maxLength={30}
          autoCapitalize="characters"
          hint="15 characters, such as 37AAPFU0939F1ZU"
          error={e.gstin?.message}
          {...r('gstin')}
        />
      </div>
      <Field label="Registered address" hint="With the 6-digit PIN code" error={e.address?.message}>
        {(p) => <textarea rows={2} maxLength={240} {...p} {...r('address')} />}
      </Field>
      {state && (
        <p className="note" role="status">
          This GSTIN belongs to {state}, but the PIN code is in another state. Check both before saving.
        </p>
      )}
      <div className="two">
        <Input
          label="FSSAI licence"
          className="mono"
          inputMode="numeric"
          maxLength={30}
          hint="14 digits"
          error={e.fssai?.message}
          {...r('fssai')}
        />
        <Input
          label="Bill number prefix"
          className="mono"
          maxLength={3}
          error={e.invoicePrefix?.message}
          hint={`Bills look like ${prefix.trim().toUpperCase() || '…'}/${year}/000001`}
          {...r('invoicePrefix')}
        />
      </div>
      <fieldset className="plain">
        <legend>Menu prices</legend>
        <div className="two stack">
          <label className="choice">
            <input type="radio" value="exclusive" {...r('priceMode')} />
            <span>
              <b>Before GST</b>
              <small>GST is added on the bill</small>
            </span>
          </label>
          <label className="choice">
            <input type="radio" value="inclusive" {...r('priceMode')} />
            <span>
              <b>Including GST</b>
              <small>The bill shows the GST inside the price</small>
            </span>
          </label>
        </div>
        {e.priceMode && <em className="err">Choose one</em>}
      </fieldset>
      <label className="choice">
        <input type="checkbox" {...r('roundToRupee')} />
        <span>
          <b>Round the total to the nearest rupee</b>
          <small>The bill shows the round-off on its own line</small>
        </span>
      </label>
      <div>
        <Btn type="submit" look="primary" busy={save.isPending}>
          Save GST details
        </Btn>
      </div>
    </form>
  );
}

function Rates({ o }: { o: Outlet }) {
  const today = localDate(new Date(), o.timezone);
  const [open, setOpen] = useState(false);
  const [rate, setRate] = useState('');
  const [from, setFrom] = useState(today);
  const [errors, setErrors] = useState<{ rate?: string; from?: string }>({});
  /** Checked and waiting for a yes, because bills use it at once. */
  const [ask, setAsk] = useState<{ rateBp: number; effectiveFrom: string } | null>(null);
  const [remove, setRemove] = useState<string | null>(null);
  const start = () => {
    setRate('');
    setFrom(today);
    setErrors({});
    setOpen(true);
  };
  const save = useSave(
    (p, body: unknown) => post(api.outlet, `${p}/tax/rates`, body),
    'GST rate saved',
    () => {
      setAsk(null);
      setOpen(false);
    },
  );
  const takeBack = useSave(
    (p, effectiveFrom: string) => post(api.outlet, `${p}/tax/rates/remove`, { effectiveFrom }),
    'The planned rate was removed',
    () => setRemove(null),
  );
  const rates = [...o.tax.rates].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  const now = rates.find((r) => r.effectiveFrom <= today);
  const same = rates.find((r) => r.effectiveFrom === ask?.effectiveFrom);
  return (
    <div className="card sheet">
      <div className="row between">
        <h2>GST rate</h2>
        <Btn small icon={Plus} onClick={start}>
          Add a rate
        </Btn>
      </div>
      {rates.length === 0 && (
        <p className="muted">No rate yet. Confirm the right rate with your accountant.</p>
      )}
      {rates.map((r) => (
        <div className="opt" key={r.effectiveFrom}>
          <div>
            <b>{formatRate(r.rateBp)}</b>
            <p>
              CGST {formatRate(r.rateBp / 2)} and SGST {formatRate(r.rateBp / 2)}, from{' '}
              {formatBusinessDate(r.effectiveFrom)}
            </p>
          </div>
          {r === now ? (
            <Badge tone="available">In use</Badge>
          ) : r.effectiveFrom > today ? (
            <div className="acts">
              <Badge tone="reserved">Coming</Badge>
              <Btn small look="quiet" icon={Trash} onClick={() => setRemove(r.effectiveFrom)}>
                Remove
              </Btn>
            </div>
          ) : (
            <Badge tone="idle">Past</Badge>
          )}
        </div>
      ))}
      {open && (
        <Dialog
          title="Add a GST rate"
          sub="Bills use the rate that applies on their business day."
          size="sm"
          onClose={() => setOpen(false)}
        >
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              const wrong = {
                ...(rate === '' && { rate: 'Choose a rate' }),
                ...((!from || from < addDays(today, -365) || from > addDays(today, 365)) && {
                  from: 'Choose a date within one year of today',
                }),
              };
              setErrors(wrong);
              if (!Object.keys(wrong).length) setAsk({ rateBp: Number(rate), effectiveFrom: from });
            }}
          >
            <div className="d-body">
              <Field
                label="Total GST rate"
                hint="Your accountant knows which rate applies to this restaurant."
                error={errors.rate}
              >
                {(p) => (
                  <select {...p} value={rate} onChange={(e) => setRate(e.target.value)}>
                    <option value="">Choose a rate</option>
                    {GST_RATES_BP.map((bp) => (
                      <option key={bp} value={bp}>
                        {formatRate(bp)}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Input
                label="Starts on"
                type="date"
                min={addDays(today, -365)}
                max={addDays(today, 365)}
                error={errors.from}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <footer className="d-foot">
              <Btn onClick={() => setOpen(false)}>Cancel</Btn>
              <Btn type="submit" look="primary" busy={save.isPending}>
                Save rate
              </Btn>
            </footer>
          </form>
        </Dialog>
      )}
      {ask && (
        <Confirm
          title={same ? 'Replace the rate for this date?' : 'Use this rate?'}
          action={same ? 'Replace the rate' : 'Use this rate'}
          busy={save.isPending}
          onClose={() => setAsk(null)}
          onOk={() => save.mutate({ ...ask, replace: !!same })}
        >
          <p>
            Bills from {formatBusinessDate(ask.effectiveFrom)} will have <b>{formatRate(ask.rateBp)}</b> GST
            {same ? `, instead of ${formatRate(same.rateBp)}` : ''}. Bills already issued do not change.
          </p>
        </Confirm>
      )}
      {remove && (
        <Confirm
          title="Remove this planned rate?"
          action="Remove rate"
          look="danger"
          busy={takeBack.isPending}
          onClose={() => setRemove(null)}
          onOk={() => takeBack.mutate(remove)}
        >
          <p>It has not started yet, so no bill has used it.</p>
        </Confirm>
      )}
    </div>
  );
}

/** Emails that could not be sent, so nobody waits for one that never comes. */
function Emails() {
  const q = useOutletQuery(api.failedEmails, ['staff', 'emails'], '/staff/emails');
  const { path } = useOutlet();
  const send = useAction((id: string) => post(api.failedEmails, `${path}/staff/emails/${id}/send`), {
    refresh: ['staff'],
    done: () => toast('The email is on its way again'),
  });
  if (!q.data?.emails.length) return null;
  return (
    <div className="card sheet">
      <h2>Emails that were not sent</h2>
      <p className="muted">We tried for a day. Check the address, then send them again.</p>
      {q.data.emails.map((e) => (
        <div className="opt" key={e.id}>
          <div>
            <b>{e.about}</b>
            <p style={{ overflowWrap: 'anywhere' }}>To {e.to}</p>
          </div>
          <Btn small busy={send.isPending && send.variables === e.id} onClick={() => send.mutate(e.id)}>
            Send again
          </Btn>
        </div>
      ))}
    </div>
  );
}

function Branding({ o }: { o: Outlet }) {
  const [pick, setPick] = useState<'logoUrl' | 'coverUrl' | null>(null);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const LINK = { logoUrl: 'logoLink', coverUrl: 'coverLink' } as const;
  const put = (change: Partial<Outlet['branding']>) =>
    save.mutate({ ...o.branding, ...change, expectedVersion: o.version });
  const save = useSave(
    (p, body: unknown) => call(api.outlet, `${p}/branding`, { method: 'PUT', body }),
    'Picture saved',
    () => setPick(null),
  );
  const parts = [
    ['logoUrl', 'Logo', 'Shown in the side bar and on the public menu.', ImageSquare],
    ['coverUrl', 'Cover photo', 'Shown at the top of the public menu.', Picture],
  ] as const;
  return (
    <div className="card sheet">
      <h2>Pictures</h2>
      {parts.map(([key, name, about, icon]) => (
        <div className="opt" key={key}>
          <div className="row">
            <div className="thumb">
              <Photo url={o.branding[key] ?? o.branding[LINK[key]]} name={name} icon={icon} />
            </div>
            <div>
              <b>{name}</b>
              <p>{about}</p>
            </div>
          </div>
          <div className="acts">
            <Btn
              aria-label={`${o.branding[key] || o.branding[LINK[key]] ? 'Change' : 'Add'} the ${name.toLowerCase()}`}
              onClick={() => {
                setLink(o.branding[LINK[key]] ?? '');
                setError('');
                setPick(key);
              }}
            >
              {o.branding[key] || o.branding[LINK[key]] ? 'Change' : 'Add'}
            </Btn>
            {(o.branding[key] || o.branding[LINK[key]]) && (
              <Btn
                look="quiet"
                icon={Trash}
                disabled={save.isPending}
                aria-label={`Remove the ${name.toLowerCase()}`}
                onClick={() => put({ [key]: null, [LINK[key]]: null })}
              >
                Remove
              </Btn>
            )}
          </div>
        </div>
      ))}
      {pick && (
        <Dialog title={pick === 'logoUrl' ? 'Logo' : 'Cover photo'} onClose={() => setPick(null)}>
          <div className="d-body">
            <PhotoPicker
              upload={o.branding[pick]}
              link={link}
              linkError={error}
              name={pick === 'logoUrl' ? 'the logo' : 'the cover photo'}
              onUpload={(url) => put({ [pick]: url })}
              onLink={setLink}
            />
          </div>
          <footer className="d-foot">
            <Btn onClick={() => setPick(null)}>Close</Btn>
            <Btn
              look="primary"
              busy={save.isPending}
              disabled={link.trim() === (o.branding[LINK[pick]] ?? '')}
              onClick={() => {
                const v = link.trim() || null;
                const bad = v && httpsUrl.safeParse(v).error?.issues[0]?.message;
                if (bad) return setError(bad);
                put({ [LINK[pick]]: v });
              }}
            >
              Save the link
            </Btn>
          </footer>
        </Dialog>
      )}
    </div>
  );
}

function PublicLink({ o }: { o: Outlet }) {
  const [code, setCode] = useState('');
  useEffect(() => {
    void toDataURL(o.publicMenuUrl, {
      margin: 1,
      width: 640,
      color: { dark: '#0C3C45', light: '#FFFFFF' },
    }).then(setCode);
  }, [o.publicMenuUrl]);
  return (
    <div className="card sheet">
      <h2>Public menu</h2>
      <div className="upload" style={{ flexWrap: 'wrap' }}>
        {code ? (
          <img
            src={code}
            width={148}
            height={148}
            alt="QR code that opens the public menu"
            style={{ borderRadius: 12, border: '1px solid var(--line)' }}
          />
        ) : (
          <span className="sk" style={{ width: 148, height: 148 }} />
        )}
        <div style={{ flex: 1, minWidth: 220, display: 'grid', gap: 12 }}>
          <p className="muted">
            Guests scan this to read the menu. It never changes, so it is safe to print.
          </p>
          <a
            className="mono link"
            style={{ overflowWrap: 'anywhere' }}
            href={o.publicMenuUrl}
            target="_blank"
            rel="noreferrer"
          >
            {o.publicMenuUrl}
          </a>
          <div className="acts">
            <Btn
              small
              icon={Copy}
              onClick={() =>
                void navigator.clipboard.writeText(o.publicMenuUrl).then(
                  () => toast('Link copied'),
                  () => toast('Copy did not work. Select the link and copy it.', { bad: true }),
                )
              }
            >
              Copy link
            </Btn>
            <a className="btn small ghost" href={code} download={`${o.slug}-menu-qr.png`}>
              <DownloadSimple className="i" weight="duotone" />
              Save picture
            </a>
            <Btn
              small
              icon={Printer}
              onClick={() =>
                print(
                  <div className="invoice" style={{ textAlign: 'center' }}>
                    <div className="inv-brand">
                      <ForkKnife className="i" weight="duotone" />
                      <b>{o.name}</b>
                      <span>Scan for the menu</span>
                    </div>
                    <img src={code} style={{ width: '100%' }} alt="" />
                  </div>,
                )
              }
            >
              Print
            </Btn>
            <a className="btn small ghost" href={o.publicMenuUrl} target="_blank" rel="noreferrer">
              <LinkSimple className="i" weight="duotone" />
              Open
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
