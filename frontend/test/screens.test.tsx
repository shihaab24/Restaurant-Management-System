import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Bill, PublicMenu } from '@ahvanam/shared';
import { Receipt } from '../src/features/history/Receipt';
import { PublicMenuPage } from '../src/features/public/PublicMenuPage';
import { setLook } from '../src/lib/look';
import { Users } from '@phosphor-icons/react';
import { Confirm, Stat } from '../src/ui/kit';

afterEach(() => vi.unstubAllGlobals());

describe('confirming', () => {
  it('needs a reason before anything happens', async () => {
    const ok = vi.fn();
    render(
      <Confirm title="Reopen?" action="Reopen" reason="Reason" onOk={ok} onClose={() => {}}>
        <p>What will happen</p>
      </Confirm>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Reopen' }));
    expect(ok).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Reason')).toHaveAccessibleDescription('Say why, in a few words');
    await userEvent.type(screen.getByLabelText('Reason'), 'Closed too early');
    await userEvent.click(screen.getByRole('button', { name: 'Reopen' }));
    expect(ok).toHaveBeenCalledExactlyOnceWith('Closed too early');
  });
  it('cannot be pressed twice while it is working', () => {
    render(<Confirm title="Release?" action="Release" busy onOk={() => {}} onClose={() => {}} />);
    expect(screen.getByRole('button', { name: 'Release' })).toBeDisabled();
  });
});

const bill = {
  id: '1',
  invoiceNumber: 'AH/26-27/000007',
  status: 'issued',
  issuedAt: '2026-05-01T08:00:00.000Z',
  issuedBy: { id: '1', name: 'Asha' },
  tables: ['T05', 'T06'],
  seller: {
    outletName: 'Outlet',
    legalName: 'Legal',
    address: 'Street 533101',
    gstin: '37AAPFU0939F1ZU',
    fssai: '1',
  },
  sacCode: '996331',
  lines: [
    {
      id: 'l',
      token: 'K',
      servingTable: 'T05',
      name: 'Dal',
      option: null,
      addOns: [],
      unitPricePaise: 17000,
      quantity: 1,
      amountPaise: 17000,
    },
  ],
  rateBp: 500,
  priceMode: 'exclusive',
  subtotalPaise: 17000,
  taxablePaise: 17000,
  cgstPaise: 425,
  sgstPaise: 425,
  roundOffPaise: 50,
  totalPaise: 17900,
  replaces: null,
} as unknown as Bill;

it('never shows an unknown number as zero', () => {
  render(<Stat label="All bills" value={undefined} icon={Users} tone="oat" on={false} onClick={() => {}} />);
  expect(screen.getByRole('button', { name: /All bills/ })).toHaveTextContent('–');
});

describe('the printed bill', () => {
  it('shows CGST and SGST apart, the round off and the merged tables', () => {
    const { container } = render(<Receipt b={bill} timezone="Asia/Kolkata" />);
    expect(container).toHaveTextContent('CGST 2.5%₹4.25SGST 2.5%₹4.25Round off₹0.50Total₹179.00');
    expect(container).toHaveTextContent('T05+T06');
    expect(container).not.toHaveTextContent(/DUPLICATE|VOID/);
  });
  it('says TAKEAWAY with its number, and nothing about a table', () => {
    const { container } = render(
      <Receipt
        b={{ ...bill, orderType: 'TAKEAWAY', takeawayNumber: 7, tables: [] }}
        timezone="Asia/Kolkata"
      />,
    );
    expect(container).toHaveTextContent('TAKEAWAY 7');
    expect(container).not.toHaveTextContent('Table');
  });
  it('is marked when it is a reprint or void', () => {
    const { container } = render(
      <Receipt b={{ ...bill, status: 'void' }} duplicate timezone="Asia/Kolkata" />,
    );
    expect(container).toHaveTextContent('DUPLICATE');
    expect(container).toHaveTextContent('VOID');
  });
});

describe('the public menu', () => {
  const words = (en: string, te = '') => ({ en, te });
  const id = (n: number) => String(n).padStart(24, '0');
  const item = {
    categoryId: id(1),
    description: words(''),
    diet: 'veg' as const,
    photoUrl: null,
    choiceLabel: null,
    pricePaise: 17000,
    options: [],
    addOns: [],
  };
  const menu: PublicMenu = {
    outlet: {
      name: 'Outlet',
      address: '',
      phone: '',
      reviewUrl: '',
      instagramUrl: '',
      facebookUrl: '',
      logoUrl: null,
      coverUrl: null,
    },
    categories: [{ id: id(1), name: words('Curries', 'కూరలు') }],
    items: [
      { ...item, id: id(2), name: words('Dal', 'పప్పు') },
      { ...item, id: id(3), name: words('Palak') },
    ],
  };
  const open = () =>
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/m/demo?food=all&in=' + id(1)]}>
          <Routes>
            <Route path="/m/:slug" element={<PublicMenuPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  it('falls back to English where Telugu is missing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json(menu))),
    );
    setLook({ lang: 'te' });
    open();
    expect(await screen.findByRole('heading', { name: /పప్పు/ })).toBeVisible();
    expect(within(screen.getByRole('heading', { name: /Palak/ })).getByText('Palak')).toHaveAttribute(
      'lang',
      'en',
    );
    setLook({ lang: 'en' });
  });
  it('says so when there is no connection, and offers another try', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    );
    open();
    expect(await screen.findByRole('heading', { name: 'No connection' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
  });
});
