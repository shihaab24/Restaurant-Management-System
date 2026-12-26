import {
  Archive,
  ArrowCounterClockwise,
  ArrowDown,
  ArrowUp,
  BowlFood,
  CopySimple,
  Eye,
  EyeSlash,
  FileArrowUp,
  PencilSimple,
  Plus,
  Stack,
  Tag,
  Trash,
  X,
} from '@phosphor-icons/react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, findPortionGroups, formatPaise, type Menu, type MenuItem } from '@ahvanam/shared';
import { Page } from '../../app/Page';
import { call, post } from '../../lib/api';
import { useAuth, useOutlet } from '../../lib/auth';
import { plural, useAction, useMenu, useOutletQuery } from '../../lib/hooks';
import {
  Badge,
  Btn,
  Confirm,
  Dialog,
  Diet,
  Empty,
  Failed,
  Field,
  I,
  IconBtn,
  Input,
  Loading,
  Photo,
  Seg,
  Skeleton,
  Switch,
} from '../../ui/kit';
import { SuggestBox } from '../../ui/suggest';
import { toast } from '../../ui/toast';
import { DishEditor } from './DishEditor';
import { isFoodType, lowestPrice, photoOf, priceText } from './price';

export function MenuPage() {
  const q = useMenu();
  const { me } = useAuth();
  const { path, organizationId, id } = useOutlet();
  const [params, setParams] = useSearchParams();
  const text = params.get('q') ?? '';
  const [diet, setDiet] = useState<'all' | MenuItem['diet']>('all');
  const [cat, setCat] = useState('all');
  const [state, setState] = useState<'live' | MenuItem['state']>('live');
  const [sort, setSort] = useState('menu');
  const [edit, setEdit] = useState<MenuItem | 'new' | null>(null);
  const [open, setOpen] = useState<'categories' | 'copy' | 'portions' | null>(null);
  const [archive, setArchive] = useState<MenuItem | null>(null);
  /** Kept here while typing, and in the address for links and refresh. */
  const [typed, setTyped] = useState(text);
  const [was, setWas] = useState(text);
  if (was !== text) {
    setWas(text);
    if (text !== typed.trim()) setTyped(text);
  }
  const setText = (v: string) => {
    setTyped(v);
    setParams(v.trim() ? { q: v.trim() } : {}, { replace: true });
  };
  const others = me!.outlets.filter(
    (o) => o.organizationId === organizationId && o.id !== id && o.role === 'admin',
  );

  const move = useAction(
    ({ item, to }: { item: MenuItem; to: MenuItem['state'] }) =>
      post(api.menuItem, `${path}/menu/items/${item.id}/state`, { state: to }),
    {
      refresh: ['menu'],
      done: (r) => {
        setArchive(null);
        toast(
          {
            visible: `${r.name.en} is on the menu`,
            hidden: `${r.name.en} is hidden from guests and new orders`,
            archived: `${r.name.en} was archived`,
          }[r.state],
        );
      },
    },
  );

  const menu = q.data;
  const find = typed.trim().toLowerCase();
  const inState = (i: MenuItem) => (state === 'live' ? i.state !== 'archived' : i.state === state);
  const matches = (i: MenuItem) =>
    !find || `${i.name.en} ${i.name.te} ${i.description.en}`.toLowerCase().includes(find);
  const byState = (menu?.items ?? []).filter(inState);
  const inDiet = byState.filter((i) => diet === 'all' || i.diet === diet);
  const list = inDiet.filter((i) => (cat === 'all' || i.categoryId === cat) && matches(i));
  const rank = new Map(menu?.categories.map((c, n) => [c.id, n]));
  list.sort((a, b) =>
    sort === 'menu'
      ? (rank.get(a.categoryId) ?? 0) - (rank.get(b.categoryId) ?? 0) ||
        a.displayOrder - b.displayOrder ||
        a.name.en.localeCompare(b.name.en)
      : (lowestPrice(a) - lowestPrice(b)) * (sort === 'low' ? 1 : -1),
  );
  const count = (d: MenuItem['diet']) => byState.filter((i) => i.diet === d).length;
  const places = (menu?.categories ?? [])
    .map((c) => ({ ...c, here: inDiet.filter((i) => i.categoryId === c.id).length }))
    .filter((c) => c.here || c.id === cat || (diet === 'all' && !c.archivedCount));
  const pickDiet = (d: typeof diet) => {
    setDiet(d);
    // Veg and Non-Veg have their own categories, so one that is empty here would show nothing.
    if (cat !== 'all' && !byState.some((i) => i.categoryId === cat && (d === 'all' || i.diet === d)))
      setCat('all');
  };
  const clear = () => {
    setText('');
    setDiet('all');
    setCat('all');
    setState('live');
    setSort('menu');
  };
  const filtered = !!find || diet !== 'all' || cat !== 'all' || state !== 'live' || sort !== 'menu';
  const suggestions = !find
    ? []
    : [
        ...(menu?.categories ?? [])
          .filter((c) => `${c.name.en} ${c.name.te}`.toLowerCase().includes(find))
          .slice(0, 2)
          .map((c) => ({
            id: c.id,
            label: c.name.en,
            note: `Category · ${plural(c.itemCount, 'dish', 'dishes')}`,
            pick: () => {
              setText('');
              setDiet('all');
              setCat(c.id);
            },
          })),
        ...inDiet
          .filter((i) => `${i.name.en} ${i.name.te}`.toLowerCase().includes(find))
          .sort(
            (a, b) =>
              Number(b.name.en.toLowerCase().startsWith(find)) -
              Number(a.name.en.toLowerCase().startsWith(find)),
          )
          .slice(0, 7)
          .map((i) => ({
            id: i.id,
            label: i.name.en,
            note: `${menu?.categories.find((c) => c.id === i.categoryId)?.name.en ?? ''} · ${priceText(i)}`,
            pick: () => {
              setCat('all');
              setText(i.name.en);
            },
          })),
      ];
  const groups = menu ? findPortionGroups(menu.items.filter((i) => i.state === 'visible')) : [];
  const sections = (
    sort === 'menu'
      ? [
          { key: 'veg', title: 'Veg', list: list.filter((i) => i.diet === 'veg') },
          { key: 'non_veg', title: 'Non-Veg', list: list.filter((i) => i.diet === 'non_veg') },
        ]
      : [{ key: 'price', title: '', list }]
  ).filter((x) => x.list.length);
  const add = () => (menu?.categories.length ? setEdit('new') : setOpen('categories'));

  return (
    <Page title="Menu Catalogue" sub="Dishes, prices and photos, for waiters and for the public menu.">
      <section className="toolbar" aria-label="Menu actions">
        <Seg
          label="Food type"
          value={diet}
          onChange={pickDiet}
          options={[
            { value: 'all', label: `All ${menu ? byState.length : ''}` },
            { value: 'veg', label: `Veg ${menu ? count('veg') : ''}` },
            { value: 'non_veg', label: `Non-Veg ${menu ? count('non_veg') : ''}` },
          ]}
        />
        <div className="acts">
          <Btn icon={Tag} onClick={() => setOpen('categories')} disabled={!menu}>
            Categories
          </Btn>
          <Link className="btn ghost" to="/menu/import">
            <I of={FileArrowUp} />
            Import
          </Link>
          {others.length > 0 && (
            <Btn icon={CopySimple} onClick={() => setOpen('copy')}>
              Copy menu
            </Btn>
          )}
          <Btn look="primary" icon={Plus} onClick={add} disabled={!menu}>
            Add dish
          </Btn>
        </div>
      </section>
      <section className="card filters">
        <SuggestBox
          label="Search dishes"
          placeholder="Search dishes in English or Telugu"
          value={typed}
          onChange={setText}
          suggestions={suggestions}
        />
        <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">All categories</option>
          {places.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name.en} ({c.here})
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by state"
          value={state}
          onChange={(e) => setState(e.target.value as typeof state)}
        >
          <option value="live">Visible and hidden</option>
          <option value="visible">Visible only</option>
          <option value="hidden">Hidden only</option>
          <option value="archived">Archived</option>
        </select>
        <select aria-label="Sort dishes" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="menu">Menu order</option>
          <option value="low">Price: low to high</option>
          <option value="high">Price: high to low</option>
        </select>
        {filtered && (
          <Btn look="quiet" icon={X} onClick={clear}>
            Clear all filters
          </Btn>
        )}
      </section>
      {groups.length > 0 && !filtered && (
        <section className="note" role="status">
          <I of={Stack} />
          <div>
            <b>
              {groups.length === 1 ? '1 dish is' : `${groups.length} dishes are`} listed once for every
              portion
            </b>
            , such as {groups[0]!.portions[0]!.dish.name.en}. Guests already see each as one dish. You can
            join them here too, so waiters choose the portion from one dish.
          </div>
          <Btn onClick={() => setOpen('portions')}>Look at them</Btn>
        </section>
      )}
      {q.isPending ? (
        <section className="grid dishes">
          <Loading label="Loading the menu" />
          <Skeleton count={6} height={340} />
        </section>
      ) : !menu ? (
        <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
      ) : (
        <>
          <p className="sr" role="status">
            {plural(list.length, 'dish', 'dishes')} shown
          </p>
          {sections.map((x) => (
            <section key={x.key} aria-label={x.title ? `${x.title} dishes` : 'Dishes by price'}>
              {x.title && (
                <h2 className="cat">
                  {x.title} <small className="muted">{plural(x.list.length, 'dish', 'dishes')}</small>
                </h2>
              )}
              <div className="grid dishes">
                {x.list.map((i) => (
                  <Card
                    key={i.id}
                    i={i}
                    category={menu.categories.find((c) => c.id === i.categoryId)?.name.en ?? ''}
                    busy={move.isPending}
                    onEdit={() => setEdit(i)}
                    onArchive={() => setArchive(i)}
                    onState={(to) => move.mutate({ item: i, to })}
                  />
                ))}
              </div>
            </section>
          ))}
          {list.length === 0 && (
            <section className="grid dishes">
              {menu.items.length === 0 ? (
                <Empty
                  icon={BowlFood}
                  title="The menu is empty"
                  action={
                    <Btn look="primary" icon={Plus} onClick={add}>
                      {menu.categories.length ? 'Add the first dish' : 'Add the first category'}
                    </Btn>
                  }
                >
                  Add categories and dishes here, or import them all from a file.
                </Empty>
              ) : (
                <Empty
                  icon={BowlFood}
                  title="No dishes match"
                  action={<Btn onClick={clear}>Clear all filters</Btn>}
                >
                  Try another category, food type or search word.
                </Empty>
              )}
            </section>
          )}
        </>
      )}
      {edit && menu && (
        <DishEditor
          item={edit === 'new' ? null : edit}
          categories={menu.categories}
          startIn={cat === 'all' ? undefined : cat}
          onClose={() => setEdit(null)}
        />
      )}
      {open === 'categories' && menu && <Categories menu={menu} onClose={() => setOpen(null)} />}
      {open === 'portions' && groups.length > 0 && <Portions onClose={() => setOpen(null)} />}
      {open === 'copy' && <CopyMenu others={others} onClose={() => setOpen(null)} />}
      {archive && (
        <Confirm
          title={`Archive ${archive.name.en}?`}
          action="Archive dish"
          look="danger"
          busy={move.isPending}
          onClose={() => setArchive(null)}
          onOk={() => move.mutate({ item: archive, to: 'archived' })}
        >
          <p>
            It leaves the menu, but stays on past orders, bills and statistics. You can bring it back from the
            Archived list.
          </p>
        </Confirm>
      )}
    </Page>
  );
}

function Card({
  i,
  category,
  busy,
  onEdit,
  onArchive,
  onState,
}: {
  i: MenuItem;
  category: string;
  busy: boolean;
  onEdit: () => void;
  onArchive: () => void;
  onState: (s: MenuItem['state']) => void;
}) {
  return (
    <article className={`card dish${i.state === 'visible' ? '' : ' off'}`}>
      <div className="photo">
        <Photo url={photoOf(i)} name={i.name.en} icon={BowlFood} />
        <span className="badge glass">{category}</span>
        <Badge tone={i.state === 'visible' ? 'available' : i.state === 'hidden' ? 'reserved' : 'idle'}>
          <I of={{ visible: Eye, hidden: EyeSlash, archived: Archive }[i.state]} />
          {{ visible: 'Visible', hidden: 'Hidden', archived: 'Archived' }[i.state]}
        </Badge>
      </div>
      <div className="body">
        <div className="row between top">
          <h3>
            <Diet of={i.diet} /> {i.name.en}
          </h3>
          <span className="mono price" style={{ whiteSpace: 'nowrap' }}>
            {priceText(i)}
          </span>
        </div>
        {i.name.te && (
          <p lang="te" style={{ WebkitLineClamp: 1 }}>
            {i.name.te}
          </p>
        )}
        {i.description.en && <p>{i.description.en}</p>}
        {(i.choiceLabel || i.addOns.length > 0) && (
          <p>
            <b>
              {[
                i.choiceLabel && `${i.options.length} choices of ${i.choiceLabel.en.toLowerCase()}`,
                i.addOns.length > 0 && plural(i.addOns.length, 'add-on'),
              ]
                .filter(Boolean)
                .join(' · ')}
            </b>
          </p>
        )}
      </div>
      <footer>
        {i.state === 'archived' ? (
          <Btn small icon={ArrowCounterClockwise} disabled={busy} onClick={() => onState('hidden')}>
            Bring back
          </Btn>
        ) : (
          <Switch
            name={`${i.name.en} is visible`}
            on={i.state === 'visible'}
            label={i.state === 'visible' ? 'On the menu' : 'Hidden'}
            busy={busy}
            onChange={(on) => onState(on ? 'visible' : 'hidden')}
          />
        )}
        <div className="acts">
          <IconBtn icon={PencilSimple} label={`Edit ${i.name.en}`} onClick={onEdit} />
          {i.state !== 'archived' && (
            <IconBtn icon={Archive} label={`Archive ${i.name.en}`} className="del" onClick={onArchive} />
          )}
        </div>
      </footer>
    </article>
  );
}

function Categories({ menu, onClose }: { menu: Menu; onClose: () => void }) {
  const { path } = useOutlet();
  const [en, setEn] = useState('');
  const [te, setTe] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const run = useAction(
    ({ to, body, method = 'POST' }: { to: string; body?: unknown; method?: 'POST' | 'PUT' | 'PATCH' }) =>
      call(api.menu, `${path}/menu/categories${to}`, { method, body }),
    {
      refresh: ['menu'],
      done: (_r, a) => {
        if (a.to.endsWith('/order')) return;
        setEn('');
        setTe('');
        setEditing(null);
      },
    },
  );
  const ids = menu.categories.map((c) => c.id);
  const shift = (n: number, by: number) => {
    const next = [...ids];
    [next[n], next[n + by]] = [next[n + by]!, next[n]!];
    run.mutate({ to: '/order', method: 'PUT', body: { ids: next } });
  };
  return (
    <Dialog title="Categories" sub="The order here is the order on every menu." onClose={onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const body = api.categoryInput.safeParse({ name: { en, te } });
          if (!body.success) return setError('Enter a name of up to 40 letters');
          if (isFoodType(body.data.name.en))
            return setError(
              'Veg and Non-Veg are food types. Each dish has its own, so name the category itself.',
            );
          setError('');
          run.mutate(
            editing ? { to: `/${editing}`, method: 'PATCH', body: body.data } : { to: '', body: body.data },
          );
        }}
      >
        <div className="d-body">
          <div className="lines" style={{ margin: 0 }}>
            {menu.categories.map((c, n) => (
              <div className="line" key={c.id}>
                <div>
                  <b>{c.name.en}</b>
                  <small>
                    {c.name.te && <span lang="te">{c.name.te} · </span>}
                    {plural(c.itemCount, 'dish', 'dishes')}
                    {c.archivedCount > 0 && `, ${c.archivedCount} archived`}
                    {c.itemCount + c.archivedCount > 0 && ''}
                  </small>
                  {isFoodType(c.name.en) && (
                    <small className="why">
                      This is a food type, not a category. Give its dishes a real category, such as Starters.
                    </small>
                  )}
                </div>
                <div className="qty">
                  <IconBtn
                    icon={ArrowUp}
                    label={`Move ${c.name.en} up`}
                    disabled={n === 0 || run.isPending}
                    onClick={() => shift(n, -1)}
                  />
                  <IconBtn
                    icon={ArrowDown}
                    label={`Move ${c.name.en} down`}
                    disabled={n === ids.length - 1 || run.isPending}
                    onClick={() => shift(n, 1)}
                  />
                  <IconBtn
                    icon={PencilSimple}
                    label={`Rename ${c.name.en}`}
                    onClick={() => {
                      setEditing(c.id);
                      setEn(c.name.en);
                      setTe(c.name.te);
                    }}
                  />
                  <IconBtn
                    icon={Trash}
                    className="del"
                    label={
                      c.itemCount
                        ? `${c.name.en} still has dishes, so it cannot be removed`
                        : c.archivedCount
                          ? `${c.name.en} still has archived dishes, so it cannot be removed`
                          : `Remove ${c.name.en}`
                    }
                    disabled={c.itemCount + c.archivedCount > 0 || run.isPending}
                    onClick={() => run.mutate({ to: `/${c.id}/remove` })}
                  />
                </div>
              </div>
            ))}
            {menu.categories.length === 0 && (
              <p className="none">No categories yet. Add the first one below.</p>
            )}
          </div>
          <div className="panel">
            <span className="label">{editing ? 'Rename category' : 'New category'}</span>
            <div className="two stack">
              <Input
                label="English name"
                maxLength={40}
                value={en}
                error={error}
                onChange={(e) => setEn(e.target.value)}
              />
              <Input
                label="Telugu name (optional)"
                lang="te"
                maxLength={40}
                value={te}
                onChange={(e) => setTe(e.target.value)}
              />
            </div>
          </div>
        </div>
        <footer className="d-foot">
          {editing ? (
            <Btn
              onClick={() => {
                setEditing(null);
                setEn('');
                setTe('');
              }}
            >
              Cancel rename
            </Btn>
          ) : (
            <Btn onClick={onClose}>Done</Btn>
          )}
          <Btn type="submit" look="primary" busy={run.isPending}>
            {editing ? 'Save name' : 'Add category'}
          </Btn>
        </footer>
      </form>
    </Dialog>
  );
}

function CopyMenu({ others, onClose }: { others: { id: string; name: string }[]; onClose: () => void }) {
  const { path, name } = useOutlet();
  const [from, setFrom] = useState(others[0]!.id);
  const run = useAction(() => post(api.copyResult, `${path}/menu/copy`, { fromOutletId: from }), {
    refresh: ['menu'],
    done: (r) => {
      onClose();
      toast(
        `${plural(r.items, 'dish', 'dishes')} copied${r.skipped ? `, ${r.skipped} already here` : ''}${r.archived ? `. ${r.archived} of those are archived here, so guests do not see them` : ''}`,
        { slow: r.archived > 0 },
      );
    },
  });
  return (
    <Confirm
      title="Copy a menu here"
      action="Copy menu"
      busy={run.isPending}
      onClose={onClose}
      onOk={() => run.mutate(undefined)}
    >
      <Field label="Copy from">
        {(p) => (
          <select {...p} value={from} onChange={(e) => setFrom(e.target.value)}>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <p>
        Dishes that {name} does not have yet are added. Dishes with the same name in the same category stay
        exactly as they are.
      </p>
      <p className="muted">After copying, each outlet changes its own prices and dishes.</p>
    </Confirm>
  );
}

/** Joins "Soup", "Soup (1/2)" and "Soup (2/4)" into one dish with portions. Past bills keep their names. */
function Portions({ onClose }: { onClose: () => void }) {
  const { path } = useOutlet();
  const q = useOutletQuery(api.portionGroups, ['menu', 'portions'], '/menu/portions');
  const [off, setOff] = useState<string[]>([]);
  const ids = (q.data?.groups ?? []).map((g) => g.itemId).filter((x) => !off.includes(x));
  const run = useAction(() => post(api.joinResult, `${path}/menu/portions`, { itemIds: ids }), {
    refresh: ['menu'],
    done: (r) => {
      onClose();
      toast(`${plural(r.dishes, 'dish', 'dishes')} now have portions`);
    },
  });
  return (
    <Dialog
      title="Join portions into one dish"
      sub="Prices do not change. The extra entries are archived, and past bills stay as they are."
      onClose={onClose}
    >
      <div className="d-body">
        {q.isError ? (
          <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
        ) : !q.data ? (
          <>
            <Loading />
            <Skeleton count={4} height={64} />
          </>
        ) : (
          q.data.groups.map((g) => (
            <label className="choice" key={g.itemId}>
              <input
                type="checkbox"
                checked={!off.includes(g.itemId)}
                onChange={(e) =>
                  setOff(e.target.checked ? off.filter((x) => x !== g.itemId) : [...off, g.itemId])
                }
              />
              <span>
                <b>{g.name}</b>
                <small>
                  {g.category} · {g.portions.map((p) => `${p.label} ${formatPaise(p.pricePaise)}`).join(', ')}
                </small>
              </span>
            </label>
          ))
        )}
      </div>
      <footer className="d-foot">
        <Btn onClick={onClose}>Not now</Btn>
        <Btn look="primary" busy={run.isPending} disabled={!ids.length} onClick={() => run.mutate(undefined)}>
          Join {plural(ids.length, 'dish', 'dishes')}
        </Btn>
      </footer>
    </Dialog>
  );
}
