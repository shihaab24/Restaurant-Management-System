import { ChefHat, MagnifyingGlass, SquaresFour, Compass, Scroll, type Icon } from '@phosphor-icons/react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useOutlet } from '../lib/auth';
import { useFloor, useMenu } from '../lib/hooks';
import { Dialog, I } from '../ui/kit';

interface Hit {
  icon: Icon;
  label: string;
  note: string;
  to: string;
}
export function Search({ onClose }: { onClose: () => void }) {
  const { can } = useOutlet();
  const go = useNavigate();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const floor = useFloor();
  const menu = useMenu();
  const text = q.trim().toLowerCase();
  const pages: Hit[] = (
    [
      ['Tables', '/', true],
      ['New takeaway', '/takeaway', can('takeaway.create')],
      ['Menu', '/menu', can('menu.manage')],
      ['Order History', '/orders', can('history.view')],
      ['Statistics', '/statistics', can('report.view')],
      ['Staff Management', '/staff', can('staff.manage')],
      ['Business Day', '/day', can('day.manage')],
      ['Settings', '/settings', can('outlet.manage')],
      ['Account', '/account', true],
    ] as const
  ).flatMap(([label, to, ok]) => (ok ? [{ icon: Compass, label, note: 'Page', to }] : []));
  const all: Hit[] = [
    ...(floor.data?.tables ?? []).map((t) => ({
      icon: SquaresFour,
      label: t.label,
      note: t.group?.label ?? `${t.seats} seats`,
      to: `/?table=${t.id}`,
    })),
    ...pages,
    ...(can('menu.manage')
      ? (menu.data?.items ?? [])
          .filter((i) => i.state !== 'archived')
          .map((i) => ({
            icon: ChefHat,
            label: i.name.en,
            note: 'Dish',
            to: `/menu?q=${encodeURIComponent(i.name.en)}`,
          }))
      : []),
  ];
  const found = text ? all.filter((h) => h.label.toLowerCase().includes(text)) : pages;
  const hits = found.slice(0, 12);
  const dishes = found.filter((h) => h.icon === ChefHat).length;
  if (found.length > hits.length && dishes)
    hits.push({
      icon: ChefHat,
      label: `Show all ${dishes} dishes`,
      note: 'Menu',
      to: `/menu?q=${encodeURIComponent(q.trim())}`,
    });
  if (text && can('history.view'))
    hits.push({
      icon: Scroll,
      label: `Find bills for “${q.trim()}”`,
      note: 'Bills',
      to: `/orders?q=${encodeURIComponent(q.trim())}`,
    });
  const open = (h: Hit | undefined) => {
    if (!h) return;
    onClose();
    void go(h.to);
  };
  return (
    <Dialog title="Search" onClose={onClose}>
      <div
        className="palette"
        style={{ marginTop: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}
      >
        <label className="search">
          <I of={MagnifyingGlass} />
          <input
            type="search"
            role="combobox"
            aria-expanded
            aria-controls="hits"
            aria-activedescendant={hits.length ? `hit-${at}` : undefined}
            aria-label="Search tables, pages and dishes"
            placeholder="Search tables, pages and dishes"
            autoFocus
            autoComplete="off"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setAt(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                if (hits.length) setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length);
              }
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) open(hits[at]);
            }}
          />
        </label>
        <ul id="hits" role="listbox" aria-label="Results">
          {hits.map((h, i) => (
            <li
              key={h.to + h.label}
              id={`hit-${i}`}
              role="option"
              aria-selected={i === at}
              onClick={() => open(h)}
            >
              <I of={h.icon} />
              <b>{h.label}</b>
              <small>{h.note}</small>
            </li>
          ))}
          {hits.length === 0 && <li className="none">Nothing matches.</li>}
        </ul>
      </div>
    </Dialog>
  );
}
