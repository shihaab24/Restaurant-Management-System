import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PublicMenu } from '@ahvanam/shared';
import { arrange, placeOf, searchDishes, sized, tidy } from '../src/features/public/menu';
import { PublicMenuPage } from '../src/features/public/PublicMenuPage';
import { setLook } from '../src/lib/look';

const id = (n: number) => String(n).padStart(24, '0');
const words = (en: string, te = '') => ({ en, te });
/** The 27 categories of the real menu, spelled the way the restaurant typed them. */
const REAL =
  "VEG SOUPS|Biriyani's|NON-VEG SOUPS|STARTERS - VEG|STARTERS - (NON - VEG)|SEA FOOD|VEG TANDOORI|BREADS|NON-VEG TANDOORI|CURRYS|FRIED RICE-VEG|FRIED RICE -NON VEG|SPECIAL TIEMS|DESSERTS|DRINKS|SPECIAL BIRIYANIS|MOCTAILS|ICE CREAMES|RICE ITEMS|SOUTH INDIAN CURRY'S|BOX CRICKET|SOUTH INDIAN STARTERS|milk shakes|noodels|SPECIAL PULAV'S|ahvanam veg meals|new year combo offers".split(
    '|',
  );
const dish = (n: number, category: number, more: Partial<PublicMenu['items'][number]> = {}) => ({
  id: id(10_000 + n),
  categoryId: id(category),
  name: words(`DISH NUMBER ${n}`, `వంటకం ${n}`),
  description: words('Cooked on a slow fire', 'నెమ్మదిగా వండినది'),
  diet: n % 3 ? ('non_veg' as const) : ('veg' as const),
  photoUrl: null,
  choiceLabel: null,
  pricePaise: 10_000 + n * 100,
  options: [],
  addOns: [],
  ...more,
});
const outlet = {
  name: 'Ahvanam Main Road',
  address: 'Main Road, Palakollu 534260',
  phone: '+91 79812 17129',
  reviewUrl: 'https://g.page/r/ahvanam/review',
  instagramUrl: 'https://www.instagram.com/ahvanamrestaurant',
  facebookUrl: 'https://www.facebook.com/share/1EvCZP9RuK/',
  logoUrl: null,
  coverUrl: null,
};
const full: PublicMenu = {
  outlet,
  categories: [
    ...REAL.map((name, i) => ({ id: id(i + 1), name: words(name) })),
    { id: id(99), name: words('Empty one') },
  ],
  items: Array.from({ length: 653 }, (_, n) => dish(n, (n % REAL.length) + 1)),
};
const small: PublicMenu = {
  outlet,
  categories: [
    { id: id(1), name: words('VEG SOUPS', 'వెజ్ సూప్స్') },
    { id: id(2), name: words('STARTERS', 'స్టార్టర్స్') },
  ],
  items: [
    dish(1, 1, { name: words('TOMATO SOUP', 'టమాటా సూప్'), diet: 'veg' }),
    dish(2, 2, { name: words('PANNER TIKKA'), diet: 'veg' }),
    dish(3, 2, {
      name: words('CHICKEN 65'),
      diet: 'non_veg',
      pricePaise: null,
      choiceLabel: words('Portion'),
      options: [
        { id: id(501), name: words('Half'), pricePaise: 15000 },
        { id: id(502), name: words('Full'), pricePaise: 28000 },
      ],
    }),
  ],
};

describe('arranging a menu', () => {
  it('shows every dish once, whatever its category is called', () => {
    const places = arrange(full, 'all').flatMap((g) => g.places);
    const shown = places.flatMap((p) => p.items.map((i) => i.id));
    expect(places).toHaveLength(27);
    expect(shown).toHaveLength(653);
    expect(new Set(shown).size).toBe(653);
    // Only the cricket ground is not food, so nothing else is under "More".
    expect(
      arrange(full, 'all')
        .at(-1)!
        .places.map((p) => p.name.en),
    ).toEqual(['BOX CRICKET']);
  });
  it('splits into Veg and Non-Veg with nothing lost and no empty card', () => {
    const n = (f: 'veg' | 'non_veg') => arrange(full, f).flatMap((g) => g.places);
    expect([...n('veg'), ...n('non_veg')].reduce((a, p) => a + p.items.length, 0)).toBe(653);
    expect(n('veg').every((p) => p.items.length && p.items.every((i) => i.diet === 'veg'))).toBe(true);
  });
  it('keeps a category nobody thought of, and dishes without one', () => {
    const odd = { ...small, categories: [{ id: id(1), name: words('Zebra') }] };
    const more = arrange(odd, 'all').find((g) => g.key === 'more')!;
    expect(more.places.map((p) => [p.name.en, p.items.length])).toEqual([
      ['Zebra', 1],
      ['Other dishes', 2],
    ]);
  });
  it('reads kinds from names and cleans names typed in one case', () => {
    expect(placeOf('Sea Food Biryani').kind).toBe('biryani');
    expect(tidy('FRIED RICE -NON VEG')).toBe('Fried Rice -Non Veg');
    expect(tidy('Chicken Dum BBQ')).toBe('Chicken Dum BBQ');
  });
  it('asks only ImageKit for a smaller picture', () => {
    expect(sized('https://ik.imagekit.io/a/b.jpg', 320)).toBe('https://ik.imagekit.io/a/b.jpg?tr=w-320');
    expect(sized('https://example.com/b.jpg?x=1', 320)).toBe('https://example.com/b.jpg?x=1');
  });
});

describe('searching a menu', () => {
  const find = (t: string) => searchDishes(small.items, t).dishes.map((i) => i.name.en);
  it('finds names in both languages, descriptions and several words', () => {
    expect(find('tomato')).toEqual(['TOMATO SOUP']);
    expect(find('టమాటా')).toEqual(['TOMATO SOUP']);
    expect(find('slow fire')).toHaveLength(3);
    expect(find('soup  tomato')).toEqual(['TOMATO SOUP']);
  });
  it('finds a dish that is spelled another way, and says it is only close', () => {
    expect(searchDishes(small.items, 'paneer')).toMatchObject({ close: true, dishes: [{ id: id(10_002) }] });
    expect(find('pizza')).toEqual([]);
  });
});

describe('the guest menu page', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setLook({ lang: 'en' });
    sessionStorage.clear();
  });
  const open = (at = '/m/demo', menu = small) => {
    vi.stubGlobal('scrollTo', () => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json(menu))),
    );
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    Element.prototype.scrollIntoView = () => {};
    const router = createMemoryRouter([{ path: '/m/:slug', element: <PublicMenuPage /> }], {
      initialEntries: [at],
    });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    return router;
  };
  const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }));

  it('goes from the chef to Veg, a category and back', async () => {
    const router = open();
    expect(await screen.findByRole('heading', { name: 'What would you like to explore?' })).toBeVisible();
    await press('Veg menu');
    expect(await screen.findByRole('heading', { name: 'Veg menu' })).toBeVisible();
    expect(await screen.findByText('2 categories · 2 dishes')).toBeVisible();
    await press(/^Veg Soups/);
    expect(screen.getByRole('heading', { name: 'Tomato Soup' })).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: 'Veg Soups' })).toHaveFocus();
    await press('Back to categories');
    expect(await screen.findByRole('heading', { name: 'Veg menu' })).toBeVisible();
    expect(router.state.location.search).toBe('?food=veg');
  });
  it('changes Veg, Non-Veg and All everywhere, with the counts', async () => {
    open('/m/demo?food=veg');
    await press('Non-Veg');
    expect(await screen.findByText('1 category · 1 dish')).toBeVisible();
    await press('All');
    expect(await screen.findByText('2 categories · 3 dishes')).toBeVisible();
  });
  it('shows the categories of the other food type when it is chosen inside a category', async () => {
    const router = open('/m/demo?food=veg');
    // Veg Soups has nothing for Non-Veg.
    await press(/^Veg Soups/);
    await press('Non-Veg');
    expect(await screen.findByRole('heading', { level: 1, name: 'Non-Veg menu' })).toHaveFocus();
    expect(router.state.location.search).toBe('?food=non_veg');
    // Starters has both, and does the same.
    await press(/^Starters/);
    expect(await screen.findByRole('heading', { name: 'Chicken 65' })).toBeVisible();
    await press('Veg');
    expect(await screen.findByRole('heading', { level: 1, name: 'Veg menu' })).toBeVisible();
    expect(screen.getByRole('button', { name: /^Veg Soups/ })).toBeVisible();
    await press(/^Veg Soups/);
    await press('All');
    expect(await screen.findByRole('heading', { level: 1, name: 'Full menu' })).toBeVisible();
    // The food type that is already chosen changes nothing.
    await press(/^Veg Soups/);
    await press('All');
    expect(screen.getByRole('heading', { level: 1, name: 'Veg Soups' })).toBeVisible();
    await press('Back to categories');
    expect(await screen.findByRole('heading', { level: 1, name: 'Full menu' })).toBeVisible();
  });
  it('keeps a search when the food type changes, and ends at the categories', async () => {
    open(`/m/demo?food=veg&in=${id(1)}`);
    await userEvent.type(await screen.findByRole('searchbox'), 'chicken');
    await press('Non-Veg');
    expect(await screen.findByRole('heading', { name: 'Chicken 65' })).toBeVisible();
    await press('Clear search');
    expect(await screen.findByRole('heading', { level: 1, name: 'Non-Veg menu' })).toBeVisible();
  });
  it('shows the categories when a link names a category without such dishes', async () => {
    open(`/m/demo?food=non_veg&in=${id(1)}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Non-Veg menu' })).toBeVisible();
    expect(screen.getByRole('button', { name: /^Starters/ })).toBeVisible();
  });
  it('searches inside the chosen food type and offers All when nothing is found', async () => {
    open('/m/demo?food=veg');
    await userEvent.type(await screen.findByRole('searchbox'), 'chicken');
    expect(await screen.findByRole('heading', { name: 'No dishes found' })).toBeVisible();
    await press('Search in All');
    expect(await screen.findByRole('heading', { name: 'Chicken 65' })).toBeVisible();
    expect(screen.getByText('From')).toBeVisible();
    expect(screen.getByText('₹280')).toBeVisible();
    await press('Clear search');
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByRole('searchbox')).toHaveFocus();
  });
  it('jumps to another category from the panel, and has no row of category pills', async () => {
    open(`/m/demo?food=all&in=${id(1)}`);
    await press('Categories');
    const panel = screen.getByRole('dialog', { name: 'Categories' });
    expect(within(panel).getByRole('button', { name: /Veg Soups/ })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(within(panel).getByRole('button', { name: /Starters/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Starters' })).toBeVisible();
    expect(screen.queryByRole('navigation')).toBeNull();
  });
  it('shows contact, address and the Google review button', async () => {
    open('/m/demo?food=all');
    await press(/Ahvanam Main Road/);
    const about = screen.getByRole('dialog');
    expect(within(about).getByRole('link', { name: /Call/ })).toHaveAttribute('href', 'tel:+917981217129');
    expect(within(about).getByRole('link', { name: 'Review us on Google' })).toHaveAttribute(
      'href',
      outlet.reviewUrl,
    );
  });
  it('shows Instagram and Facebook beside the Google review, and only the links that were filled in', async () => {
    open(`/m/demo?food=all&in=${id(1)}`);
    const group = await screen.findByRole('group', { name: 'Enjoyed your meal?' });
    expect(
      within(group)
        .getAllByRole('link')
        .map((a) => [a.getAttribute('aria-label'), a.getAttribute('href')]),
    ).toEqual([
      ['Review us on Google', outlet.reviewUrl],
      ['Follow us on Instagram', outlet.instagramUrl],
      ['Follow us on Facebook', outlet.facebookUrl],
    ]);
    for (const a of within(group).getAllByRole('link')) {
      expect(a).toHaveAttribute('target', '_blank');
      expect(a).toHaveAttribute('rel', 'noopener noreferrer');
    }
    cleanup();
    open('/m/demo?food=all', { ...small, outlet: { ...outlet, reviewUrl: '', facebookUrl: '' } });
    expect(await screen.findByRole('link', { name: 'Follow us on Instagram' })).toBeVisible();
    expect(screen.queryByRole('link', { name: /Google|Facebook/ })).toBeNull();
    cleanup();
    open('/m/demo?food=all', {
      ...small,
      outlet: { ...outlet, reviewUrl: '', instagramUrl: '', facebookUrl: '' },
    });
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('group', { name: 'Enjoyed your meal?' })).toBeNull();
  });
  it('speaks Telugu, and English where a name has no Telugu', async () => {
    setLook({ lang: 'te' });
    open('/m/demo?food=veg');
    await press(/స్టార్టర్స్/);
    expect(await screen.findByRole('heading', { name: 'Panner Tikka' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'వెజ్' })).toHaveAttribute('aria-pressed', 'true');
  });
  it('gives a wrong address a main heading', async () => {
    vi.stubGlobal('scrollTo', () => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(Response.json({ error: { code: 'NOT_FOUND', message: 'No' } }, { status: 404 })),
      ),
    );
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RouterProvider
          router={createMemoryRouter([{ path: '/m/:slug', element: <PublicMenuPage /> }], {
            initialEntries: ['/m/none'],
          })}
        />
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'This menu was not found' })).toBeVisible();
  });
});
