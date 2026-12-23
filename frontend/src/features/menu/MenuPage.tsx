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
  MagnifyingGlass,
  PencilSimple,
  Plus,
  SquaresFour,
  Tag,
  Trash,
} from '@phosphor-icons/react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, type Menu, type MenuItem } from '@ahvanam/shared';
import { Page } from '../../app/Page';
import { call, post } from '../../lib/api';
import { useAuth, useOutlet } from '../../lib/auth';
import { plural, useAction, useMenu } from '../../lib/hooks';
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
  Skeleton,
  Switch,
} from '../../ui/kit';
import { toast } from '../../ui/toast';
import { DishEditor } from './DishEditor';
import { lowestPrice, priceText } from './price';

export function MenuPage() {
  const q = useMenu();
  const { me } = useAuth();
  const { path, organizationId, id } = useOutlet();
  const [params, setParams] = useSearchParams();
  const text = params.get('q') ?? '';
  const [cat, setCat] = useState('all');
  const [state, setState] = useState<'live' | MenuItem['state']>('live');
  const [sort, setSort] = useState('menu');
  const [edit, setEdit] = useState<MenuItem | 'new' | null>(null);
  const [open, setOpen] = useState<'categories' | 'copy' | null>(null);
  const [archive, setArchive] = useState<MenuItem | null>(null);
  const setText = (v: string) => setParams(v ? { q: v } : {}, { replace: true });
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
  const find = text.trim().toLowerCase();
  const list = (menu?.items ?? []).filter(
    (i) =>
      (cat === 'all' || i.categoryId === cat) &&
      (state === 'live' ? i.state !== 'archived' : i.state === state) &&
      (!find || `${i.name.en} ${i.name.te} ${i.description.en}`.toLowerCase().includes(find)),
  );
  const rank = new Map(menu?.categories.map((c, n) => [c.id, n]));
  list.sort((a, b) =>
    sort === 'menu'
      ? (rank.get(a.categoryId) ?? 0) - (rank.get(b.categoryId) ?? 0) ||
        a.displayOrder - b.displayOrder ||
        a.name.en.localeCompare(b.name.en)
      : (lowestPrice(a) - lowestPrice(b)) * (sort === 'low' ? 1 : -1),
  );
  const clear = () => {
    setText('');
    setCat('all');
    setState('live');
  };
  const add = () => (menu?.categories.length ? setEdit('new') : setOpen('categories'));

  return (
    <Page title="Menu Catalogue" sub="Dishes, prices and photos, for waiters and for the public menu.">
      <section className="toolbar" aria-label="Menu categories">
        <div className="pills" role="group" aria-label="Filter by category">
          <button type="button" className="pill" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>
            <I of={SquaresFour} />
            All dishes
          </button>
          {menu?.categories.map((c) => (
            <button
              key={c.id}
              type="button"
              className="pill"
              aria-pressed={cat === c.id}
              onClick={() => setCat(c.id)}
            >
              {c.name.en}
            </button>
          ))}
        </div>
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
        <label className="search">
          <I of={MagnifyingGlass} />
          <input
            type="search"
            placeholder="Search dishes in English or Telugu"
            aria-label="Search dishes"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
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
      </section>
      {q.isPending ? (
        <section className="grid dishes">
          <Loading label="Loading the menu" />
          <Skeleton count={6} height={340} />
        </section>
      ) : !menu ? (
        <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
      ) : (
        <section className="grid dishes" aria-label="Dishes">
          {list.map((i) => (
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
          {list.length === 0 &&
            (menu.items.length === 0 ? (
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
                action={<Btn onClick={clear}>Clear filters</Btn>}
              >
                Try another category or search word.
              </Empty>
            ))}
        </section>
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
        <Photo url={i.imageUrl} name={i.name.en} icon={BowlFood} />
        <span className="badge glass">{category}</span>
        <Badge tone={i.state === 'visible' ? 'available' : i.state === 'hidden' ? 'reserved' : 'idle'}>
          <I of={{ visible: Eye, hidden: EyeSlash, archived: Archive }[i.state]} />
          {{ visible: 'Visible', hidden: 'Hidden', archived: 'Archived' }[i.state]}
        </Badge>
      </div>
      <div className="body">
        <div className="row between top">
          <h2>
            <Diet of={i.diet} /> {i.name.en}
          </h2>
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
                  </small>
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
                        : `Remove ${c.name.en}`
                    }
                    disabled={c.itemCount > 0 || run.isPending}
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
      toast(`${plural(r.items, 'dish', 'dishes')} copied${r.skipped ? `, ${r.skipped} already here` : ''}`);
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
