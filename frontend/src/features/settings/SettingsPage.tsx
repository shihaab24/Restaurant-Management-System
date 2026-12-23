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
import { api, addDays, formatBusinessDate, formatRate, localDate, type Outlet } from '@ahvanam/shared';
import { Page } from '../../app/Page';
import { call, post } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { useAction, useOutletDetails } from '../../lib/hooks';
import { Badge, Btn, Dialog, Failed, Field, Input, Loading, Photo, Skeleton } from '../../ui/kit';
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
                  <b>Bills cannot be issued yet.</b> Still needed: {q.data.billingMissing.join(', ')}.
                </div>
              </div>
            )}
            <Details key={`d${q.data.id}`} o={q.data} />
            <Tax key={`t${q.data.id}`} o={q.data} />
            <Rates o={q.data} />
            <Branding o={q.data} />
            <PublicLink o={q.data} />
          </>
        )}
        <Appearance />
      </section>
    </Page>
  );
}

function useSave<A>(run: (path: string, a: A) => Promise<unknown>, text: string, done?: () => void) {
  const { path } = useOutlet();
  return useAction((a: A) => run(path, a), {
    refresh: ['outlet', 'floor'],
    done: () => {
      toast(text);
      done?.();
    },
  });
}

function Details({ o }: { o: Outlet }) {
  const resolver = useMemo(() => zodResolver(api.outletDetails), []);
  const f = useForm({ resolver, defaultValues: { name: o.name, address: o.address, phone: o.phone } });
  const save = useSave(
    (p, body: unknown) => call(api.outlet, p, { method: 'PATCH', body }),
    'Outlet details saved',
    () => f.reset(f.getValues()),
  );
  const e = f.formState.errors;
  return (
    <form className="card sheet" noValidate onSubmit={(ev) => void f.handleSubmit((v) => save.mutate(v))(ev)}>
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
      <Field label="Address" error={e.address?.message}>
        {(p) => <textarea rows={2} maxLength={240} {...p} {...f.register('address')} />}
      </Field>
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
        <Btn type="submit" look="primary" busy={save.isPending} disabled={!f.formState.isDirty}>
          Save details
        </Btn>
      </div>
    </form>
  );
}

function Tax({ o }: { o: Outlet }) {
  const resolver = useMemo(() => zodResolver(api.taxSettings), []);
  const f = useForm<z.input<typeof api.taxSettings>, unknown, z.output<typeof api.taxSettings>>({
    resolver,
    defaultValues: {
      legalName: o.tax.legalName,
      address: o.tax.address,
      gstin: o.tax.gstin,
      fssai: o.tax.fssai,
      scheme: 'gst_regular',
      priceMode: o.tax.priceMode ?? undefined,
      roundToRupee: o.tax.roundToRupee,
      invoicePrefix: o.tax.invoicePrefix || o.code.slice(0, 3),
    },
  });
  const save = useSave(
    (p, v: unknown) => call(api.outlet, `${p}/tax`, { method: 'PUT', body: v }),
    'GST details saved',
    () => f.reset(f.getValues()),
  );
  const e = f.formState.errors;
  const r = f.register;
  return (
    <form className="card sheet" noValidate onSubmit={(ev) => void f.handleSubmit((v) => save.mutate(v))(ev)}>
      <h2>GST and bills</h2>
      <p className="muted">These are printed on every bill. Past bills never change when you edit this.</p>
      <div className="two">
        <Input label="Legal name" maxLength={100} error={e.legalName?.message} {...r('legalName')} />
        <Input
          label="GSTIN"
          className="mono"
          maxLength={15}
          autoCapitalize="characters"
          error={e.gstin?.message}
          {...r('gstin')}
        />
      </div>
      <Field label="Registered address" error={e.address?.message}>
        {(p) => <textarea rows={2} maxLength={240} {...p} {...r('address')} />}
      </Field>
      <div className="two">
        <Input
          label="FSSAI licence"
          className="mono"
          inputMode="numeric"
          maxLength={14}
          error={e.fssai?.message}
          {...r('fssai')}
        />
        <Input
          label="Bill number prefix"
          className="mono"
          maxLength={3}
          error={e.invoicePrefix?.message}
          hint={`Bills look like ${o.tax.invoicePrefix || o.code}/26-27/000001`}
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
  const [rate, setRate] = useState('5');
  const [from, setFrom] = useState(today);
  const [error, setError] = useState('');
  const save = useSave(
    (p, body: unknown) => post(api.outlet, `${p}/tax/rates`, body),
    'GST rate saved',
    () => setOpen(false),
  );
  const rates = [...o.tax.rates].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  const now = rates.find((r) => r.effectiveFrom <= today);
  return (
    <div className="card sheet">
      <div className="row between">
        <h2>GST rate</h2>
        <Btn small icon={Plus} onClick={() => setOpen(true)}>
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
            <Badge tone="reserved">Coming</Badge>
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
              const v = api.taxRate.safeParse({
                rateBp: rate.trim() === '' ? NaN : Math.round(Number(rate) * 100),
                effectiveFrom: from,
              });
              if (!v.success) return setError(v.error.issues[0]?.message ?? 'Check the rate');
              save.mutate(v.data);
            }}
          >
            <div className="d-body">
              <Input
                label="Total GST rate (%)"
                className="mono"
                inputMode="decimal"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                error={error}
              />
              <Input
                label="Starts on"
                type="date"
                min={addDays(today, -365)}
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
    </div>
  );
}

function Branding({ o }: { o: Outlet }) {
  const [pick, setPick] = useState<'logoUrl' | 'coverUrl' | null>(null);
  const save = useSave(
    (p, body: unknown) => call(api.outlet, `${p}/branding`, { method: 'PUT', body }),
    'Pictures saved',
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
              <Photo url={o.branding[key]} name={name} icon={icon} />
            </div>
            <div>
              <b>{name}</b>
              <p>{about}</p>
            </div>
          </div>
          <div className="acts">
            <Btn onClick={() => setPick(key)}>{o.branding[key] ? 'Change' : 'Add'}</Btn>
            {o.branding[key] && (
              <Btn
                look="quiet"
                icon={Trash}
                disabled={save.isPending}
                onClick={() => save.mutate({ ...o.branding, [key]: null })}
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
              value={o.branding[pick]}
              name="Preview"
              onChange={(url) => save.mutate({ ...o.branding, [pick]: url })}
            />
          </div>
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
