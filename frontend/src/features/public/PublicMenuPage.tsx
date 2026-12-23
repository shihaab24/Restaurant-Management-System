import { BowlFood, ForkKnife, MagnifyingGlass, Moon, Storefront, Sun } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { api, formatPaise, type PublicMenu } from '@ahvanam/shared';
import { ApiError, call, photoUrl } from '../../lib/api';
import { isEvening, setLook, useLook } from '../../lib/look';
import { Btn, Diet, Empty, Failed, I, IconBtn, Loading, Photo, Seg, Skeleton } from '../../ui/kit';

const WORDS = {
  en: {
    search: 'Search the menu',
    food: 'Food type',
    all: 'All',
    veg: 'Veg',
    non_veg: 'Non-veg',
    egg: 'Egg',
    none: 'No dishes match',
    noneSub: 'Try another word or food type.',
    clear: 'Show everything',
    empty: 'The menu is on its way',
    emptySub: 'Please ask our staff for today’s dishes.',
    addOns: 'Add-ons',
    gst: 'Please ask our staff to place your order. GST is shown on the bill.',
    theme: 'Switch theme',
  },
  te: {
    search: 'మెనూలో వెతకండి',
    food: 'ఆహార రకం',
    all: 'అన్నీ',
    veg: 'శాకాహారం',
    non_veg: 'మాంసాహారం',
    egg: 'గుడ్డు',
    none: 'వంటకాలు దొరకలేదు',
    noneSub: 'మరో పదం లేదా ఆహార రకం ప్రయత్నించండి.',
    clear: 'అన్నీ చూపించు',
    empty: 'మెనూ త్వరలో వస్తుంది',
    emptySub: 'ఈ రోజు వంటకాల కోసం మా సిబ్బందిని అడగండి.',
    addOns: 'అదనంగా',
    gst: 'ఆర్డర్ ఇవ్వడానికి మా సిబ్బందిని అడగండి. జీఎస్టీ బిల్లులో చూపబడుతుంది.',
    theme: 'థీమ్ మార్చండి',
  },
};

/** What a guest sees after scanning the QR code. No sign-in, and nothing here can place an order (§7). */
export function PublicMenuPage() {
  const { slug = '' } = useParams();
  const look = useLook();
  const lang = look.lang;
  const w = WORDS[lang];
  const q = useQuery({
    queryKey: ['public', slug],
    queryFn: () => call(api.publicMenu, `/public/outlets/${encodeURIComponent(slug)}/menu`, { auth: false }),
  });
  const [find, setFind] = useState('');
  const [diet, setDiet] = useState<'all' | 'veg' | 'non_veg' | 'egg'>('all');
  const name = q.data?.outlet.name;
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = name ? `${name} menu` : 'Menu';
    return () => {
      document.documentElement.lang = 'en';
    };
  }, [lang, name]);

  if (q.isPending)
    return (
      <main className="pub">
        <Loading label="Loading the menu" />
        <div className="sk" style={{ height: 220, borderRadius: 0 }} />
        <div className="pub-main">
          <div className="pub-grid">
            <Skeleton count={6} height={132} />
          </div>
        </div>
      </main>
    );
  if (!q.data)
    return (
      <main className="gate-main" style={{ flex: 1 }}>
        {q.error instanceof ApiError && q.error.status === 404 ? (
          <section className="card">
            <Empty icon={Storefront} title="This menu was not found">
              Scan the code on your table again, or ask our staff.
            </Empty>
          </section>
        ) : (
          <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
        )}
      </main>
    );
  const { outlet, categories, items } = q.data;
  /** Telugu falls back to English where there is no translation (§7). */
  const say = (t: { en: string; te: string }) =>
    lang === 'te' && t.te ? <span lang="te">{t.te}</span> : <span lang="en">{t.en}</span>;
  const text = find.trim().toLowerCase();
  const shown = items.filter(
    (i) =>
      (diet === 'all' || i.diet === diet) &&
      (!text ||
        `${i.name.en} ${i.name.te} ${i.description.en} ${i.description.te}`.toLowerCase().includes(text)),
  );
  const groups = categories
    .map((c) => ({ ...c, items: shown.filter((i) => i.categoryId === c.id) }))
    .filter((c) => c.items.length);
  return (
    <div className="pub">
      <header className="pub-hero">
        {outlet.coverUrl && <img src={photoUrl(outlet.coverUrl)} alt="" />}
        <div className="in">
          <div className="row between">
            {outlet.logoUrl ? (
              <img className="logo" src={photoUrl(outlet.logoUrl)} alt="" />
            ) : (
              <span className="logo">
                <I of={ForkKnife} />
              </span>
            )}
            <Seg
              label="Language"
              value={lang}
              options={[
                { value: 'en', label: 'English' },
                { value: 'te', label: <span lang="te">తెలుగు</span> },
              ]}
              onChange={(v) => setLook({ lang: v })}
            />
          </div>
          <div>
            <h1>{outlet.name}</h1>
            <p>
              {outlet.address}
              {outlet.phone && (
                <>
                  {outlet.address && ' · '}
                  <a href={`tel:${outlet.phone.replace(/[^\d+]/g, '')}`}>{outlet.phone}</a>
                </>
              )}
            </p>
          </div>
        </div>
      </header>
      <div className="pub-bar">
        <div>
          <div className="inline">
            <label className="search" style={{ minWidth: 0, flex: 1 }}>
              <I of={MagnifyingGlass} />
              <input
                type="search"
                placeholder={w.search}
                aria-label={w.search}
                value={find}
                onChange={(e) => setFind(e.target.value)}
              />
            </label>
            <select
              aria-label={w.food}
              style={{ flex: 'none', width: 124 }}
              value={diet}
              onChange={(e) => setDiet(e.target.value as typeof diet)}
            >
              {(['all', 'veg', 'non_veg', 'egg'] as const).map((d) => (
                <option key={d} value={d}>
                  {w[d]}
                </option>
              ))}
            </select>
            <IconBtn
              icon={isEvening(look) ? Sun : Moon}
              label={w.theme}
              onClick={() => setLook({ theme: isEvening(look) ? 'day' : 'evening' })}
            />
          </div>
          {groups.length > 1 && (
            <nav
              className="pills jump"
              style={{ margin: 0, padding: 0, flexWrap: 'nowrap', overflowX: 'auto' }}
            >
              {groups.map((c) => (
                <a key={c.id} className="pill" href={`#${c.id}`}>
                  {say(c.name)}
                </a>
              ))}
            </nav>
          )}
        </div>
      </div>
      <main className="pub-main">
        {groups.map((c) => (
          <section key={c.id} id={c.id}>
            <h2>{say(c.name)}</h2>
            <div className="pub-grid">
              {c.items.map((i) => (
                <Dish key={i.id} i={i} say={say} addOns={w.addOns} />
              ))}
            </div>
          </section>
        ))}
        {groups.length === 0 && (
          <section className="card">
            <Empty
              icon={BowlFood}
              title={items.length ? w.none : w.empty}
              action={
                items.length ? (
                  <Btn
                    onClick={() => {
                      setFind('');
                      setDiet('all');
                    }}
                  >
                    {w.clear}
                  </Btn>
                ) : undefined
              }
            >
              {items.length ? w.noneSub : w.emptySub}
            </Empty>
          </section>
        )}
        {items.length > 0 && <p className="muted">{w.gst}</p>}
      </main>
    </div>
  );
}

function Dish({
  i,
  say,
  addOns,
}: {
  i: PublicMenu['items'][number];
  say: (t: { en: string; te: string }) => React.ReactNode;
  addOns: string;
}) {
  return (
    <article className="card pub-dish">
      <div className="thumb">
        <Photo url={i.imageUrl} name={i.name.en} icon={BowlFood} />
      </div>
      <div>
        <h3>
          <Diet of={i.diet} />
          {say(i.name)}
        </h3>
        {i.description.en && <p>{say(i.description)}</p>}
        {i.pricePaise !== null ? (
          <b className="mono">{formatPaise(i.pricePaise)}</b>
        ) : (
          <ul>
            {i.options.map((o) => (
              <li key={o.id}>
                {say(o.name)} <b className="mono">{formatPaise(o.pricePaise)}</b>
              </li>
            ))}
          </ul>
        )}
        {i.addOns.length > 0 && (
          <p>
            {addOns}:{' '}
            {i.addOns.map((a, n) => (
              <span key={a.id}>
                {n > 0 && ', '}
                {say(a.name)} +{formatPaise(a.pricePaise)}
              </span>
            ))}
          </p>
        )}
      </div>
    </article>
  );
}
