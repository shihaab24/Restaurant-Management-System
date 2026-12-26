import {
  ArrowRight,
  BookOpenText,
  BowlFood,
  BowlSteam,
  Bread,
  Cake,
  CaretLeft,
  CaretRight,
  CheckCircle,
  CookingPot,
  Cricket,
  Fire,
  Fish,
  ForkKnife,
  GoogleLogo,
  IceCream,
  MagnifyingGlass,
  MapPin,
  Moon,
  Pepper,
  Phone,
  PintGlass,
  SquaresFour,
  Storefront,
  Sun,
  X,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import {
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  NavigationType,
  useNavigate,
  useNavigationType,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router';
import { api, formatPaise, type PublicMenu } from '@ahvanam/shared';
import { ApiError, call, photoUrl } from '../../lib/api';
import { isEvening, setLook, useLook } from '../../lib/look';
import { Diet, Empty, Failed } from '../../ui/kit';
import { ChefArt, Garnish } from './ChefArt';
import { Curtain } from './Curtain';
import {
  arrange,
  searchDishes,
  sized,
  tidy,
  type Food,
  type Item,
  type Kind,
  type Place,
  type Words,
} from './menu';
import { WORDS, type MenuWords } from './words';
import './menu.css';

const PICTURE: Record<Kind, PhosphorIcon> = {
  soup: BowlSteam,
  starter: Pepper,
  fish: Fish,
  grill: Fire,
  bread: Bread,
  biryani: CookingPot,
  rice: BowlFood,
  curry: CookingPot,
  meal: ForkKnife,
  dessert: Cake,
  ice: IceCream,
  drink: PintGlass,
  play: Cricket,
  other: ForkKnife,
};
const FOODS = ['veg', 'non_veg', 'all'] as const;
type Lang = 'en' | 'te';
type Say = (t: Words) => ReactNode;

/** What a guest sees after scanning the QR code. No sign-in, and nothing here can place an order (§7). */
export function PublicMenuPage() {
  const { slug = '' } = useParams();
  const { lang } = useLook();
  const w = WORDS[lang];
  const q = useQuery({
    queryKey: ['public', slug],
    queryFn: () => call(api.publicMenu, `/public/outlets/${encodeURIComponent(slug)}/menu`, { auth: false }),
  });
  const name = q.data?.outlet.name;
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = name ? `${name} menu` : 'Menu';
    return () => {
      document.documentElement.lang = 'en';
    };
  }, [lang, name]);

  if (q.isError && !q.data)
    return (
      <main className="gate-main" style={{ flex: 1 }}>
        {q.error instanceof ApiError && q.error.status === 404 ? (
          <section className="card">
            <Empty top icon={Storefront} title="This menu was not found">
              Scan the code on your table again, or ask our staff.
            </Empty>
          </section>
        ) : (
          <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
        )}
      </main>
    );
  return (
    <div className="qm">
      <Menu data={q.data} w={w} lang={lang} />
      <Curtain name={name ?? 'Ahvanam'} skip={w.skip} />
    </div>
  );
}

/** Where a person was on each page of the menu, so Back returns to the same place. */
const spots = new Map<string, number>();

function Menu({ data, w, lang }: { data: PublicMenu | undefined; w: MenuWords; lang: Lang }) {
  const [params, setParams] = useSearchParams();
  const go = useNavigate();
  const at = useLocation();
  const how = useNavigationType();
  const food = FOODS.find((f) => f === params.get('food')) ?? null;
  const picked = params.get('in');
  const [text, setText] = useState(params.get('q') ?? '');
  const [sheet, setSheet] = useState<'jump' | 'about' | null>(null);
  const top = useRef<HTMLHeadingElement>(null);
  const box = useRef<HTMLInputElement>(null);

  const scope: Food = food ?? 'all';
  const groups = useMemo(() => (data ? arrange(data, scope) : []), [data, scope]);
  const everywhere = useMemo(() => (data ? arrange(data, 'all').flatMap((g) => g.places) : []), [data]);
  const count = groups.reduce((n, g) => n + g.places.reduce((m, p) => m + p.items.length, 0), 0);

  // The welcome page, the categories and one category are three pages, so the phone's Back button works.
  const page = food === null ? 'start' : picked ? `in-${picked}` : 'all';
  useLayoutEffect(() => {
    const key = page;
    window.scrollTo(0, how === NavigationType.Pop ? (spots.get(key) ?? 0) : 0);
    const keep = () => spots.set(key, window.scrollY);
    window.addEventListener('scroll', keep, { passive: true });
    return () => window.removeEventListener('scroll', keep);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new filter must not move the page
  }, [page]);
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) top.current?.focus({ preventScroll: true });
    first.current = false;
  }, [page]);

  const open = (next: { food?: Food; in?: string | null }) => {
    const p = new URLSearchParams();
    p.set('food', next.food ?? scope);
    if (next.in) p.set('in', next.in);
    setText('');
    setSheet(null);
    void setParams(p, { state: { inside: true } });
  };
  const back = () => {
    setText('');
    // From inside the menu, Back is the real Back and keeps the place on the page. A shared link has none.
    if (picked && (at.state as { inside?: boolean } | null)?.inside) void go(-1);
    else if (picked) void setParams({ food: scope });
  };
  const change = (f: Food) =>
    void setParams(
      (now) => {
        const p = new URLSearchParams(now);
        p.set('food', f);
        return p;
      },
      { replace: true, state: at.state as unknown },
    );
  const search = (v: string) => {
    setText(v);
    void setParams(
      (now) => {
        const p = new URLSearchParams(now);
        if (v.trim()) p.set('q', v.trim().slice(0, 60));
        else p.delete('q');
        return p;
      },
      { replace: true, state: at.state as unknown },
    );
  };
  const clear = () => {
    search('');
    box.current?.focus({ preventScroll: true });
  };

  /** Telugu falls back to English where there is no translation (§7). */
  const say: Say = (t) =>
    lang === 'te' && t.te ? <span lang="te">{t.te}</span> : <span lang="en">{tidy(t.en)}</span>;
  const say2: Say = (t) =>
    lang === 'te' && t.te ? <span lang="te">{t.te}</span> : <span lang="en">{t.en}</span>;

  if (food === null)
    return <Welcome data={data} w={w} lang={lang} heading={top} onPick={(f) => open({ food: f })} />;

  const place = groups.flatMap((g) => g.places).find((p) => p.id === picked);
  const empty = picked && !place ? everywhere.find((p) => p.id === picked) : undefined;
  const finding = !!text.trim();
  const inside = !!(place ?? empty) && !finding;
  return (
    <>
      <header className="hd">
        <div className="wrap">
          {inside ? (
            <button type="button" className="ib" aria-label={w.back} onClick={back}>
              <CaretLeft size={20} weight="bold" aria-hidden />
            </button>
          ) : (
            <button type="button" className="logo" aria-label={w.start} onClick={() => void setParams({})}>
              <Logo url={data?.outlet.logoUrl ?? null} />
            </button>
          )}
          <button
            type="button"
            className="nm"
            aria-haspopup="dialog"
            onClick={() => setSheet('about')}
            disabled={!data}
          >
            <b>{data?.outlet.name ?? 'Ahvanam'}</b>
            <small>
              <MapPin size={13} weight="fill" aria-hidden />
              <span>{data?.outlet.address || w.about}</span>
            </small>
          </button>
          <Language lang={lang} w={w} />
          <ThemeButton w={w} />
        </div>
      </header>
      <div className="tools" role="search">
        <div className="wrap">
          <label className="find">
            <MagnifyingGlass size={19} weight="bold" aria-hidden />
            <input
              ref={box}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              maxLength={60}
              placeholder={w.search}
              aria-label={w.search}
              value={text}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            {text && (
              <button type="button" className="x" aria-label={w.clear} onClick={clear}>
                <X size={14} weight="bold" aria-hidden />
              </button>
            )}
          </label>
          <div className={`food ${scope}`} role="group" aria-label={w.food}>
            <i aria-hidden="true" />
            {FOODS.map((f) => (
              <button key={f} type="button" aria-pressed={scope === f} onClick={() => change(f)}>
                {f !== 'all' && <span className={`diet ${f}`} aria-hidden="true" />}
                {w[f]}
              </button>
            ))}
          </div>
        </div>
      </div>
      <main className="wrap" key={`${page}-${finding ? 'find' : ''}`}>
        {!data ? (
          <Waiting label={w.loading} />
        ) : finding ? (
          <Results
            text={text}
            places={groups.flatMap((g) => g.places)}
            scope={scope}
            w={w}
            say={say}
            say2={say2}
            onAll={() => change('all')}
            onClear={clear}
          />
        ) : place ? (
          <>
            <div className="ttl">
              <h1 ref={top} tabIndex={-1}>
                {say(place.name)}
              </h1>
              <p role="status">{w.dishes(place.items.length)}</p>
            </div>
            <div className="list">
              {place.items.map((i) => (
                <Dish key={i.id} i={i} kind={place.kind} w={w} say={say} say2={say2} />
              ))}
            </div>
          </>
        ) : empty && scope !== 'all' ? (
          <Nothing title={w.noFood[scope]} heading={top}>
            <button type="button" className="pri" onClick={() => change('all')}>
              {w.showAll}
            </button>
            <button type="button" className="sec" onClick={back}>
              {w.back}
            </button>
          </Nothing>
        ) : count === 0 ? (
          <Nothing
            title={data.items.length && scope !== 'all' ? w.noFood[scope] : w.empty}
            text={data.items.length ? undefined : w.emptySub}
            heading={top}
          >
            {data.items.length > 0 && (
              <button type="button" className="pri" onClick={() => change('all')}>
                {w.full}
              </button>
            )}
          </Nothing>
        ) : (
          <>
            <div className="ttl">
              <h1 ref={top} tabIndex={-1}>
                {w.menu[scope]}
              </h1>
              <p role="status">
                {w.categories(groups.reduce((n, g) => n + g.places.length, 0))} · {w.dishes(count)}
              </p>
            </div>
            {groups.map((g) => (
              <section key={g.key} aria-labelledby={`g-${g.key}`}>
                <h2 id={`g-${g.key}`}>{say2(g.name)}</h2>
                <div className="cats">
                  {g.places.map((p) => (
                    <button key={p.id} type="button" className="cat" onClick={() => open({ in: p.id })}>
                      <span className="pic">
                        <Picture url={p.photo} kind={p.kind} size={44} width={520} />
                      </span>
                      <span className="tx">
                        <b>{say(p.name)}</b>
                        <small>{w.dishes(p.items.length)}</small>
                      </span>
                      <ArrowRight className="go" size={14} weight="bold" aria-hidden />
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </>
        )}
        {data && data.items.length > 0 && !finding && <p className="hint">{w.note}</p>}
        {data?.outlet.reviewUrl && !finding && <Review url={data.outlet.reviewUrl} label={w.review} />}
      </main>
      {data && count > 0 && (picked || finding) && (
        <button type="button" className="fab" aria-haspopup="dialog" onClick={() => setSheet('jump')}>
          <SquaresFour size={19} weight="fill" aria-hidden />
          {w.jump}
        </button>
      )}
      {sheet === 'jump' && (
        <Sheet
          title={w.jump}
          sub={`${w[scope]} · ${w.dishes(count)}`}
          shut={w.shut}
          onClose={() => setSheet(null)}
        >
          {groups.map((g) => (
            <section key={g.key}>
              <h3>{say2(g.name)}</h3>
              {g.places.map((p) => {
                const here = p.id === picked && !finding;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className="go-to"
                    aria-current={here ? 'page' : undefined}
                    onClick={() => (here ? setSheet(null) : open({ in: p.id }))}
                  >
                    <span className="pic">
                      <Picture url={p.photo} kind={p.kind} size={22} width={120} />
                    </span>
                    <b>{say(p.name)}</b>
                    <small aria-label={w.dishes(p.items.length)}>{p.items.length}</small>
                    {here ? (
                      <CheckCircle size={20} weight="fill" aria-hidden />
                    ) : (
                      <CaretRight size={14} weight="bold" aria-hidden />
                    )}
                  </button>
                );
              })}
            </section>
          ))}
        </Sheet>
      )}
      {sheet === 'about' && data && (
        <Sheet title={data.outlet.name} sub={w.about} shut={w.shut} small onClose={() => setSheet(null)}>
          <About outlet={data.outlet} w={w} />
        </Sheet>
      )}
    </>
  );
}

function Welcome({
  data,
  w,
  lang,
  heading,
  onPick,
}: {
  data: PublicMenu | undefined;
  w: MenuWords;
  lang: Lang;
  heading: RefObject<HTMLHeadingElement | null>;
  onPick: (f: Food) => void;
}) {
  const [lifting, setLifting] = useState<Food | null>(null);
  const pick = (f: Food) => {
    if (lifting) return;
    const calm =
      document.documentElement.dataset.motion === 'off' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm || f === 'all') return onPick(f);
    setLifting(f);
  };
  // The lid of the chosen platter lifts, and then the menu opens.
  useEffect(() => {
    if (!lifting) return;
    const t = setTimeout(() => onPick(lifting), 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each choice
  }, [lifting]);
  return (
    <main className={`welcome${lifting ? ` open ${lifting}` : ''}`}>
      {data?.outlet.coverUrl && (
        <img className="cover" src={sized(photoUrl(data.outlet.coverUrl), 900)} alt="" aria-hidden="true" />
      )}
      <Garnish />
      <div className="top-row">
        <span className="logo">
          <Logo url={data?.outlet.logoUrl ?? null} />
        </span>
        <Language lang={lang} w={w} />
        <ThemeButton w={w} />
      </div>
      <div className="ask">
        <p>
          {lang === 'te' ? (
            <>
              <span lang="en">{data?.outlet.name ?? 'Ahvanam'}</span> · {w.hello}
            </>
          ) : (
            `${w.hello} ${data?.outlet.name ?? 'Ahvanam'}`
          )}
        </p>
        <h1 ref={heading} tabIndex={-1}>
          {w.ask}
        </h1>
      </div>
      <div className="chef">
        <div className="art">
          <ChefArt
            veg={lang === 'te' ? w.veg : w.veg.toUpperCase()}
            nonVeg={lang === 'te' ? w.non_veg : w.non_veg.toUpperCase()}
          />
          <button type="button" className="plate veg" aria-label={w.menu.veg} onClick={() => pick('veg')} />
          <button
            type="button"
            className="plate non_veg"
            aria-label={w.menu.non_veg}
            onClick={() => pick('non_veg')}
          />
        </div>
      </div>
      <div className="low">
        <button type="button" className="full" onClick={() => pick('all')}>
          <BookOpenText size={21} weight="duotone" aria-hidden />
          {w.full}
          {data && <small>{w.dishes(data.items.length)}</small>}
        </button>
        <p>{w.change}</p>
      </div>
    </main>
  );
}

function Results({
  text,
  places,
  scope,
  w,
  say,
  say2,
  onAll,
  onClear,
}: {
  text: string;
  places: Place[];
  scope: Food;
  w: MenuWords;
  say: Say;
  say2: Say;
  onAll: () => void;
  onClear: () => void;
}) {
  // Typing stays quick on an old phone: the list may be one letter behind.
  const slow = useDeferredValue(text);
  const { dishes, close } = useMemo(
    () =>
      searchDishes(
        places.flatMap((p) => p.items),
        slow,
      ),
    [places, slow],
  );
  if (!dishes.length)
    return (
      <Nothing title={w.none} text={scope === 'all' ? w.noneAll : w.noneFood[scope]} live>
        {scope !== 'all' && (
          <button type="button" className="pri" onClick={onAll}>
            {w.searchAll}
          </button>
        )}
        <button type="button" className="sec" onClick={onClear}>
          {w.clear}
        </button>
      </Nothing>
    );
  const found = new Set(dishes);
  return (
    <>
      <h1 className="sr">{w.search}</h1>
      <p className="res" role="status">
        <b>{w.dishes(dishes.length)}</b> {w.found[scope]}
        {close && <span>{w.close}</span>}
      </p>
      {places.map((p) => {
        const here = p.items.filter((i) => found.has(i));
        return (
          here.length > 0 && (
            <section key={p.id}>
              <h2>{say(p.name)}</h2>
              <div className="list">
                {here.map((i) => (
                  <Dish key={i.id} i={i} kind={p.kind} w={w} say={say} say2={say2} under="h2" />
                ))}
              </div>
            </section>
          )
        );
      })}
    </>
  );
}

type DishProps = { i: Item; kind: Kind; w: MenuWords; say: Say; say2: Say; under?: 'h1' | 'h2' };
/** `under` is the heading above the dish, so that a screen reader finds no gap in the levels. */
function Dish({ i, kind, w, say, say2, under = 'h1' }: DishProps) {
  const Name = under === 'h1' ? 'h2' : 'h3';
  const prices = i.options.map((o) => o.pricePaise);
  const low = i.pricePaise ?? (prices.length ? Math.min(...prices) : 0);
  return (
    <article className="dish-row">
      <span className="pic">
        <Picture url={i.photoUrl} kind={kind} size={34} width={320} />
      </span>
      <div>
        <Name>{say(i.name)}</Name>
        {i.description.en && <p>{say2(i.description)}</p>}
        {i.options.length > 0 && (
          <ul>
            {i.options.map((o) => (
              <li key={o.id}>
                {say(o.name)} <b>{formatPaise(o.pricePaise)}</b>
              </li>
            ))}
          </ul>
        )}
        {i.addOns.length > 0 && (
          <p className="more">
            {w.addOns}:{' '}
            {i.addOns.map((a, n) => (
              <span key={a.id}>
                {n > 0 && ', '}
                {say(a.name)} +{formatPaise(a.pricePaise)}
              </span>
            ))}
          </p>
        )}
        <footer>
          <b className={low ? 'pr' : 'pr note-price'}>
            {low ? (
              <>
                {i.pricePaise === null && <small>{w.from} </small>}
                {formatPaise(low)}
              </>
            ) : (
              w.askPrice
            )}
          </b>
          <Diet of={i.diet} />
        </footer>
      </div>
    </article>
  );
}

/** A photo, or a drawing that says what kind of food it is. Never a broken picture. */
function Picture({
  url,
  kind,
  size,
  width,
}: {
  url: string | null;
  kind: Kind;
  size: number;
  width: number;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const Drawing = PICTURE[kind];
  if (!url || url === broken) return <Drawing size={size} weight="duotone" aria-hidden />;
  return (
    <img
      className={ready ? 'in' : undefined}
      src={sized(photoUrl(url), width)}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={() => setReady(true)}
      onError={() => setBroken(url)}
    />
  );
}
function Logo({ url }: { url: string | null }) {
  const [broken, setBroken] = useState(false);
  return url && !broken ? (
    <img
      src={sized(photoUrl(url), 120)}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
    />
  ) : (
    <ForkKnife size={23} weight="duotone" aria-hidden />
  );
}
const Language = ({ lang, w }: { lang: Lang; w: MenuWords }) => (
  <div className="lang" role="group" aria-label={w.lang}>
    <button
      type="button"
      aria-label="EN, English"
      aria-pressed={lang === 'en'}
      onClick={() => setLook({ lang: 'en' })}
    >
      EN
    </button>
    <button
      type="button"
      lang="te"
      aria-label="తెలుగు"
      aria-pressed={lang === 'te'}
      onClick={() => setLook({ lang: 'te' })}
    >
      తె
    </button>
  </div>
);
function ThemeButton({ w }: { w: MenuWords }) {
  const dark = isEvening(useLook());
  return (
    <button
      type="button"
      className="ib plain"
      aria-label={dark ? w.light : w.dark}
      onClick={() => setLook({ theme: dark ? 'day' : 'evening' })}
    >
      {dark ? <Sun size={20} weight="fill" aria-hidden /> : <Moon size={20} weight="fill" aria-hidden />}
    </button>
  );
}
const Review = ({ url, label }: { url: string; label: string }) => (
  <a className="review" href={url} target="_blank" rel="noopener noreferrer">
    <GoogleLogo size={20} weight="bold" aria-hidden />
    {label}
  </a>
);
const About = ({ outlet, w }: { outlet: PublicMenu['outlet']; w: MenuWords }) => (
  <div className="about">
    {outlet.address && (
      <p>
        <MapPin size={20} weight="duotone" aria-hidden />
        {outlet.address}
      </p>
    )}
    {outlet.phone && (
      <a className="pri" href={`tel:${outlet.phone.replace(/[^\d+]/g, '')}`}>
        <Phone size={19} weight="fill" aria-hidden />
        {w.call} {outlet.phone}
      </a>
    )}
    {outlet.reviewUrl && <Review url={outlet.reviewUrl} label={w.review} />}
  </div>
);
const Nothing = ({
  title,
  text,
  live,
  heading,
  children,
}: {
  title: string;
  text?: string;
  live?: boolean;
  heading?: RefObject<HTMLHeadingElement | null>;
  children?: ReactNode;
}) => (
  <div className="emp" role={live ? 'status' : undefined}>
    <span className="cir">
      <BowlFood size={62} weight="duotone" aria-hidden />
    </span>
    <h1 ref={heading} tabIndex={-1}>
      {title}
    </h1>
    {text && <p>{text}</p>}
    {children}
  </div>
);
const Waiting = ({ label }: { label: string }) => (
  <div className="cats" role="status" aria-label={label}>
    {Array.from({ length: 6 }, (_, i) => (
      <span key={i} className="sk" style={{ height: 172, borderRadius: 20 }} />
    ))}
  </div>
);

/** A panel from the bottom of the screen. The browser keeps the focus inside it and Escape closes it. */
function Sheet({
  title,
  sub,
  shut,
  small,
  onClose,
  children,
}: {
  title: string;
  sub: string;
  shut: string;
  small?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const d = ref.current!;
    const from = document.activeElement as HTMLElement | null;
    d.showModal();
    d.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
    document.documentElement.classList.add('still');
    return () => {
      document.documentElement.classList.remove('still');
      if (from?.isConnected) from.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(onClose, 220);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- closing starts once
  }, [leaving]);
  return (
    <dialog
      ref={ref}
      className={`sheet-up${small ? ' small' : ''}${leaving ? ' out' : ''}`}
      aria-labelledby="sheet-title"
      onCancel={(e) => {
        e.preventDefault();
        setLeaving(true);
      }}
      onClick={(e) => e.target === e.currentTarget && setLeaving(true)}
    >
      <div className="sheet-in">
        <i className="grab" aria-hidden="true" />
        <div className="sh">
          <div>
            <h2 id="sheet-title">{title}</h2>
            <p>{sub}</p>
          </div>
          <button type="button" className="ib" aria-label={shut} onClick={() => setLeaving(true)}>
            <X size={16} weight="bold" aria-hidden />
          </button>
        </div>
        <div className="sl">{children}</div>
      </div>
    </dialog>
  );
}
