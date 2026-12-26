import {
  ArrowLeft,
  DownloadSimple,
  FileArrowUp,
  FileCsv,
  ImageBroken,
  ImageSquare,
} from '@phosphor-icons/react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, formatPaise, type ImportResult } from '@ahvanam/shared';
import { Page } from '../../app/Page';
import { call, isOffline, photoUrl } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { plural, useAction } from '../../lib/hooks';
import { Badge, Btn, Empty, I } from '../../ui/kit';
import { sized } from '../public/menu';
import { toast } from '../../ui/toast';

const SAMPLE_PHOTO = {
  paneer: 'https://images.unsplash.com/photo-1666001120694-3ebe8fd207be?w=1080&q=80&fm=jpg',
  biryani: 'https://images.unsplash.com/photo-1631515243349-e0cb75fb8d3a?w=1080&q=80&fm=jpg',
};
/** Every column the import knows. The last row is an add-on. */
export const SAMPLE = `category,category_te,name,name_te,description,description_te,diet,choice,choice_te,option,option_te,price,add_on,add_on_te,image_url
Starters,స్టార్టర్స్,Paneer Tikka,పనీర్ టిక్కా,Grilled cottage cheese,కాల్చిన పనీర్,veg,,,,,280,,,${SAMPLE_PHOTO.paneer}
Biryani,బిర్యానీ,Chicken Biryani,చికెన్ బిర్యానీ,Cooked on slow fire,సన్నని మంటపై వండినది,non-veg,Portion,పరిమాణం,Half,హాఫ్,220,,,${SAMPLE_PHOTO.biryani}
Biryani,బిర్యానీ,Chicken Biryani,చికెన్ బిర్యానీ,Cooked on slow fire,సన్నని మంటపై వండినది,non-veg,Portion,పరిమాణం,Full,ఫుల్,360,,,${SAMPLE_PHOTO.biryani}
Biryani,బిర్యానీ,Chicken Biryani,చికెన్ బిర్యానీ,Cooked on slow fire,సన్నని మంటపై వండినది,non-veg,,,,,40,Extra raita,అదనపు రైతా,${SAMPLE_PHOTO.biryani}
`;
const ACTION = {
  create: ['New', 'available'],
  update: ['Changed', 'reserved'],
  unchanged: ['No change', 'idle'],
} as const;

function Photo({ url, name }: { url: string | null; name: string }) {
  const [broken, setBroken] = useState(false);
  if (url && !broken)
    return (
      <div className="thumb small">
        <img
          src={sized(photoUrl(url), 160)}
          alt={`Photo of ${name}`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
        />
      </div>
    );
  return (
    <div className={`thumb small none${url ? ' bad' : ''}`}>
      <I of={url ? ImageBroken : ImageSquare} />
      <small>{url ? 'Does not open' : 'No photo'}</small>
    </div>
  );
}

export function ImportPage() {
  const { path } = useOutlet();
  const go = useNavigate();
  const [file, setFile] = useState<{ name: string; csv: string } | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  /** Set when no answer came back, so nobody knows yet whether the dishes were saved. */
  const [unsure, setUnsure] = useState(false);
  const run = useAction(
    (body: { csv: string; dryRun: boolean }) =>
      call(api.importResult, `${path}/menu/import`, { method: 'POST', body, waitMs: 180_000 }),
    {
      failed: (e, a) => {
        if (a.dryRun || !isOffline(e)) return false;
        setUnsure(true);
        return true;
      },
      done: (r) => {
        setUnsure(false);
        if (r.dryRun) return setResult(r);
        toast(`${plural(r.counts.create, 'dish', 'dishes')} added, ${r.counts.update} changed`);
        void go('/menu');
      },
      refresh: ['menu'],
    },
  );
  const read = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > api.MAX_MENU_FILE) return toast('Choose a file smaller than 3 MB', { bad: true });
    const csv = await f.text();
    setFile({ name: f.name, csv });
    setResult(null);
    setUnsure(false);
    run.mutate({ csv, dryRun: true });
  };
  const changes = result ? result.counts.create + result.counts.update : 0;
  return (
    <Page title="Import Menu" sub="Check every dish from the file before anything is saved.">
      <section className="toolbar">
        <Link className="btn quiet" to="/menu">
          <I of={ArrowLeft} />
          Back to menu
        </Link>
        <div className="acts">
          <a
            className="btn ghost"
            download="menu-sample.csv"
            href={`data:text/csv;charset=utf-8,${encodeURIComponent('\uFEFF' + SAMPLE)}`}
          >
            <I of={DownloadSimple} />
            Sample file
          </a>
          <span className="btn primary file">
            <I of={FileArrowUp} />
            {file ? 'Choose another file' : 'Choose file'}
            <input
              type="file"
              accept=".csv,text/csv"
              aria-label="Choose a menu file"
              onChange={(e) => {
                void read(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </span>
        </div>
      </section>
      {!result ? (
        <section className="card">
          <Empty icon={FileCsv} title={run.isPending ? 'Reading the file' : 'No file chosen'}>
            {run.isPending
              ? file?.name
              : 'Use a CSV file, saved from Excel or Google Sheets. Start from the sample file: one row for each dish, and one more row for each extra portion or add-on. Put the link of a photo in image_url. In Excel, save as "CSV UTF-8", so that Telugu stays readable.'}
          </Empty>
        </section>
      ) : (
        <>
          {unsure && (
            <section className="note bad" role="alert">
              <div>
                <b>The answer from the server did not arrive, so we do not know if the dishes were saved.</b>{' '}
                Check it now. Nothing is ever added twice, so saving again is safe too.
              </div>
              <Btn busy={run.isPending} onClick={() => file && run.mutate({ csv: file.csv, dryRun: true })}>
                Check what was saved
              </Btn>
            </section>
          )}
          {result.notes.map((n) => (
            <section className="note" key={n} role="status">
              <div>{n}</div>
            </section>
          ))}
          {result.problems.length > 0 ? (
            <section className="note bad" role="alert">
              <div>
                <b>
                  Fix {plural(result.problems.length, 'problem')} in the file, then choose it again. Nothing
                  was saved.
                </b>
                <ul>
                  {result.problems.slice(0, 30).map((p) => (
                    <li key={`${p.line}-${p.message}`}>
                      Line {p.line}: {p.message}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ) : (
            <section className="note info">
              <div>
                <b>
                  {result.counts.create} new, {result.counts.update} changed, {result.counts.unchanged} the
                  same.
                </b>{' '}
                Dishes that are missing from the file stay on the menu. A dish without a photo link in the
                file keeps the photo it has.
                {run.isPending && ' Saving a long menu can take a minute. Keep this page open.'}
              </div>
              <Btn
                look="primary"
                busy={run.isPending}
                disabled={changes === 0}
                onClick={() => file && run.mutate({ csv: file.csv, dryRun: false })}
              >
                {changes ? `Save ${plural(changes, 'dish', 'dishes')}` : 'Nothing to save'}
              </Btn>
            </section>
          )}
          <section
            className="card ledger"
            style={{ overflowX: 'auto' }}
            tabIndex={0}
            aria-label="Dishes in the file"
          >
            <table>
              <thead>
                <tr>
                  <th>Change</th>
                  <th>Photo</th>
                  <th>Dish</th>
                  <th>Category</th>
                  <th>Food type</th>
                  <th className="r">Prices</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r) => (
                  <tr key={`${r.category}/${r.name}`} style={{ cursor: 'default' }}>
                    <td>
                      <Badge tone={ACTION[r.action][1]}>{ACTION[r.action][0]}</Badge>
                      {r.archived && <small style={{ display: 'block' }}>Archived here</small>}
                    </td>
                    <td>
                      <Photo url={r.photo} name={r.name} />
                    </td>
                    <td>
                      <b>{r.name}</b>
                      {r.telugu && (
                        <small className="soft" lang="te" style={{ display: 'block' }}>
                          {r.telugu}
                        </small>
                      )}
                    </td>
                    <td className="soft">{r.category}</td>
                    <td className="soft">{{ veg: 'Veg', non_veg: 'Non-veg' }[r.diet] ?? r.diet}</td>
                    <td className="r mono prices">
                      {r.prices.map((p) => (
                        <div key={p.name}>
                          {p.name && `${p.name} `}
                          {formatPaise(p.pricePaise)}
                        </div>
                      ))}
                      {r.addOns.map((p) => (
                        <div key={p.name} className="soft">
                          + {p.name} {formatPaise(p.pricePaise)}
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </Page>
  );
}
