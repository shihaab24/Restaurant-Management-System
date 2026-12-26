import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFilters, writeFilters } from '../src/features/history/HistoryPage';
import { PhotoPicker } from '../src/features/menu/PhotoPicker';
import { isFoodType, photoOf } from '../src/features/menu/price';
import { SuggestBox } from '../src/ui/suggest';

/** Each number is a row of the team's bug sheet. See BUG_TRIAGE.md. */
vi.mock('../src/lib/auth', () => ({ useOutlet: () => ({ path: '/outlets/1' }) }));

describe('Order History filters in the address', () => {
  const back = (q: string) => writeFilters(readFilters(new URLSearchParams(q))).toString();
  it('41: stay after a refresh or Back', () => {
    const q = 'q=DM1&table=T1&from=2026-12-01&to=2026-12-24&status=void&min=1%2C000&max=2000';
    expect(back(q)).toBe(q);
    expect(back('dates=7d')).toBe('dates=7d');
  });
  it('32: ignore what cannot be read', () => {
    expect(back('from=2026-13-45&to=yesterday&status=paid&dates=soon')).toBe('');
  });
});

describe('menu', () => {
  it('61: knows food types from categories', () => {
    expect(['Veg', 'NON-VEG', 'non veg', 'Egg', 'Pure Veg'].every(isFoodType)).toBe(true);
    expect(['Veg Starters', 'Biryani', 'Eggs & More', 'Vegetable Curries'].some(isFoodType)).toBe(false);
  });
  it('110: shows an upload before a link', () => {
    expect(photoOf({ imageUrl: 'a', imageLink: 'b' })).toBe('a');
    expect(photoOf({ imageUrl: null, imageLink: 'b' })).toBe('b');
  });
});

describe('the photo picker', () => {
  afterEach(() => vi.unstubAllGlobals());
  function Form({ upload: first = null as string | null }) {
    const [upload, setUpload] = useState(first);
    const [link, setLink] = useState('');
    return <PhotoPicker upload={upload} link={link} name="Dal" onUpload={setUpload} onLink={setLink} />;
  }
  const picture = () => document.querySelector('img');
  it('2, 28: previews a link as it is, and says so when it cannot be loaded', async () => {
    render(<Form />);
    await userEvent.type(screen.getByRole('textbox'), 'https://photos.example/dal.jpg');
    expect(picture()).toHaveAttribute('src', 'https://photos.example/dal.jpg');
    fireEvent.error(picture()!);
    expect(screen.getByRole('status')).toHaveTextContent('No picture opens at this link');
  });
  it('2: sends a chosen file and shows the saved photo', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL() {} }));
    const fetch = vi.fn((_url: string) =>
      Promise.resolve(
        Response.json(
          String(_url).endsWith('/auth/refresh')
            ? { accessToken: 't', expiresInSeconds: 900 }
            : { url: 'https://ik.imagekit.io/a/dal.webp', width: 800, height: 600 },
        ),
      ),
    );
    vi.stubGlobal('fetch', fetch);
    render(<Form />);
    const file = new File(['x'], 'dal.jpg', { type: 'image/jpeg' });
    await userEvent.upload(document.querySelector<HTMLInputElement>('input[type=file]')!, file);
    await vi.waitFor(() => expect(picture()?.src).toContain('dal.webp'));
    expect(fetch.mock.calls.some(([u]) => String(u).endsWith('/menu/images'))).toBe(true);
  });
});

it('59, 62: suggestions can be used with the keyboard', async () => {
  const pick = vi.fn();
  function Box() {
    const [q, setQ] = useState('');
    const all = ['Dal', 'Dal Fry'].map((label) => ({ id: label, label, note: '', pick: () => pick(label) }));
    return <SuggestBox label="Search" placeholder="" value={q} onChange={setQ} suggestions={all} />;
  }
  render(<Box />);
  await userEvent.type(screen.getByRole('combobox'), 'da');
  expect(screen.getAllByRole('option')).toHaveLength(2);
  await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');
  expect(pick).toHaveBeenCalledWith('Dal Fry');
  expect(screen.queryByRole('option')).toBeNull();
});
