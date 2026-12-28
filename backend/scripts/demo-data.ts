import sharp from 'sharp';
import { addDays, localDate, type ItemInput } from '@ahvanam/shared';
import { setClock } from '../src/common/clock.js';
import { newId, type Actor } from '../src/common/db.js';
import type { Staff } from '../src/common/http.js';
import { saveImage } from '../src/integrations/images/images.js';
import { memberships, users } from '../src/modules/auth/auth.repository.js';
import { User } from '../src/modules/auth/auth.models.js';
import { billService } from '../src/modules/billing/bill.service.js';
import { dayService } from '../src/modules/days/day.service.js';
import { menuService } from '../src/modules/menu/menu.service.js';
import { Notification } from '../src/modules/notifications/notifications.js';
import { orderService } from '../src/modules/orders/order.service.js';
import { Organization } from '../src/modules/organizations/organization.model.js';
import { provision } from '../src/modules/organizations/provision.service.js';
import { outletService } from '../src/modules/outlets/outlet.service.js';
import { sessionService } from '../src/modules/sessions/session.service.js';
import { takeawayService } from '../src/modules/takeaway/takeaway.service.js';
import { tableService } from '../src/modules/tables/table.service.js';
import { inTransaction } from '../src/common/db.js';

export const DEMO_SLUG = 'demo-restaurant';
type Dish = [
  name: string,
  te: string,
  diet: ItemInput['diet'],
  rupees: number | [string, number][],
  description: string,
  color: string,
  extra?: { choice?: string; addOns?: [string, number][] },
];
/** Made-up dishes and prices for testing only. Nothing here comes from the restaurant. */
const MENU: [string, string, Dish[]][] = [
  [
    'Starters',
    'స్టార్టర్స్',
    [
      [
        'Demo Corn Pepper Fry',
        'డెమో కార్న్ పెప్పర్ ఫ్రై',
        'veg',
        190,
        'Sweet corn tossed with crushed pepper and curry leaves.',
        '#E0A92E',
      ],
      [
        'Demo Chilli Paneer',
        'డెమో చిల్లీ పనీర్',
        'veg',
        240,
        'Paneer in a hot and sweet chilli sauce.',
        '#C4512D',
        { choice: 'Style', addOns: [['Extra sauce', 20]] },
      ],
      [
        'Demo Chicken 65',
        'డెమో చికెన్ 65',
        'non_veg',
        280,
        'Crisp fried chicken with red chilli and curry leaves.',
        '#B63A25',
      ],
      ['Demo Egg Bonda', 'డెమో ఎగ్ బోండా', 'non_veg', 140, 'Boiled egg in a spiced gram flour batter.', '#D08C2C'],
    ],
  ],
  [
    'Biryani',
    'బిర్యానీ',
    [
      [
        'Demo Chicken Dum Biryani',
        'డెమో చికెన్ దమ్ బిర్యానీ',
        'non_veg',
        [
          ['Mini', 180],
          ['Half', 260],
          ['Full', 420],
        ],
        'Slow-cooked rice layered with spiced chicken.',
        '#C98A2B',
        {
          choice: 'Portion',
          addOns: [
            ['Raita', 30],
            ['Extra gravy', 40],
            ['Boiled egg', 25],
          ],
        },
      ],
      [
        'Demo Vegetable Biryani',
        'డెమో వెజిటబుల్ బిర్యానీ',
        'veg',
        [
          ['Half', 200],
          ['Full', 320],
        ],
        'Fragrant rice with garden vegetables.',
        '#7E9A3C',
        { choice: 'Portion', addOns: [['Raita', 30]] },
      ],
    ],
  ],
  [
    'Curries',
    'కూరలు',
    [
      [
        'Demo Gutti Vankaya',
        'డెమో గుత్తి వంకాయ',
        'veg',
        230,
        'Small brinjals stuffed with peanut and sesame.',
        '#6B4A6E',
      ],
      [
        'Demo Andhra Chicken Curry',
        'డెమో ఆంధ్ర చికెన్ కర్రీ',
        'non_veg',
        310,
        'Chicken in a hot, dark onion gravy.',
        '#8E3B22',
      ],
      [
        'Demo Palak Dal',
        '',
        'veg',
        170,
        'Yellow lentils with spinach. No Telugu name, to show the English fallback.',
        '#8FA33A',
      ],
    ],
  ],
  [
    'Breads and Rice',
    'రొట్టెలు, అన్నం',
    [
      ['Demo Butter Naan', 'డెమో బటర్ నాన్', 'veg', 60, 'Soft bread from the tandoor.', '#E2B873'],
      ['Demo Curd Rice', 'డెమో పెరుగు అన్నం', 'veg', 130, 'Cool curd rice with a mustard tempering.', '#DAD7C4'],
    ],
  ],
  [
    'Drinks and Desserts',
    'పానీయాలు, స్వీట్లు',
    [
      [
        'Demo Fresh Lime Soda',
        'డెమో లైమ్ సోడా',
        'veg',
        80,
        'Sweet, salted or plain.',
        '#A9C46C',
        { choice: 'Flavour' },
      ],
      ['Demo Double Ka Meetha', 'డెమో డబుల్ కా మీఠా', 'veg', 150, 'Fried bread soaked in saffron milk.', '#D7932F'],
    ],
  ],
];
const CHOICES: Record<string, [string, number][]> = {
  Style: [
    ['Dry', 240],
    ['Gravy', 260],
  ],
  Flavour: [
    ['Sweet', 80],
    ['Salted', 80],
    ['Plain', 80],
  ],
};

/** A drawn plate, clearly marked, so no one mistakes it for the restaurant's food. */
const plate = (color: string) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600"><defs><radialGradient id="g"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity=".72"/></radialGradient></defs><rect width="900" height="600" fill="#DCE8E6"/><circle cx="450" cy="315" r="238" fill="#0C3C45" opacity=".1"/><circle cx="450" cy="300" r="232" fill="#fff"/><circle cx="450" cy="300" r="186" fill="#F4F7F6" stroke="#D5E2E0" stroke-width="3"/><circle cx="450" cy="300" r="150" fill="url(#g)"/>${Array.from({ length: 16 }, (_, i) => `<ellipse cx="${450 + Math.cos(i * 2.4) * (28 + i * 6.4)}" cy="${300 + Math.sin(i * 2.4) * (28 + i * 6.4)}" rx="17" ry="9" transform="rotate(${i * 47} ${450 + Math.cos(i * 2.4) * (28 + i * 6.4)} ${300 + Math.sin(i * 2.4) * (28 + i * 6.4)})" fill="${i % 3 ? '#fff' : '#3F7D4E'}" opacity="${i % 3 ? 0.28 : 0.8}"/>`).join('')}<text x="872" y="572" text-anchor="end" font-family="Helvetica,Arial" font-size="24" font-weight="700" letter-spacing="3" fill="#0C3C45" opacity=".55">DEMO</text></svg>`,
    ),
  )
    .png()
    .toBuffer();

const ids = new Map<string, Actor>();
export async function seedDemo(options: { history: boolean }): Promise<boolean> {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo data is refused in production.');
  if (await Organization.exists({ slug: DEMO_SLUG })) return false;
  if (await Organization.exists({}))
    throw new Error('This database already holds a real business. Demo data goes only into an empty one.');

  const organization = { name: 'DEMO Restaurant Group', slug: DEMO_SLUG };
  const admin = { email: 'admin@demo.test', name: 'Demo Admin' };
  const main = await provision({
    organization,
    admin,
    outlet: {
      name: 'DEMO Ahvanam',
      code: 'AHW',
      slug: 'demo-ahvanam',
      address: '12 Demo Street, Bangalore 560001',
      phone: '+91 00000 00000',
    },
  });
  const second = await provision({
    organization,
    admin,
    outlet: {
      name: 'DEMO Second Outlet',
      code: 'AHB',
      slug: 'demo-second',
      address: '34 Sample Road, Bangalore 560002',
    },
  });
  await inTransaction(async (tx) => {
    for (const [role, name, email] of [
      ['cashier', 'Demo Cashier', 'cashier@demo.test'],
      ['waiter', 'Demo Waiter', 'waiter@demo.test'],
      ['waiter', 'Demo Waiter Two', 'waiter2@demo.test'],
    ] as const) {
      const u = await users.create({ email, name }, tx.session);
      await memberships.create(
        { organizationId: main.organizationId, userId: u._id, role, outletIds: [main._id], status: 'active' },
        tx.session,
      );
    }
  });
  for (const u of await User.find().lean()) {
    await memberships.activate(u._id);
    ids.set(u.email, { id: u._id, name: u.name });
  }
  const as = (role: Staff['role'], outlet = main): Staff => ({
    organizationId: main.organizationId,
    outletId: outlet._id,
    actor: ids.get(`${role}@demo.test`)!,
    role,
    membershipId: newId(),
  });

  const tax = {
    legalName: 'DEMO Foods (not a real company)',
    address: '12 Demo Street, Bangalore 560001',
    gstin: '29AAPFU0939F1ZR',
    fssai: '11226333000001',
    scheme: 'gst_regular' as const,
    priceMode: 'exclusive' as const,
    roundToRupee: true,
  };
  await outletService.updateDetails(as('admin'), {
    name: 'DEMO Ahvanam',
    address: '12 Demo Street, Bangalore 560001',
    phone: '+91 00000 00000',
    reviewUrl: 'https://www.google.com/maps',
    instagramUrl: 'https://www.instagram.com/instagram',
    facebookUrl: 'https://www.facebook.com/facebook',
  });
  await outletService.updateTax(as('admin'), { ...tax, invoicePrefix: 'DM1' });
  await outletService.addRate(as('admin'), {
    rateBp: 500,
    effectiveFrom: addDays(localDate(new Date(), 'Asia/Kolkata'), -300),
    replace: false,
  });

  const tables: string[] = [];
  for (const [i, seats] of [2, 2, 4, 4, 4, 6, 6, 8].entries())
    tables.push((await tableService.create(as('admin'), { label: `T0${i + 1}`, seats })).id);
  for (const label of ['B01', 'B02']) await tableService.create(as('admin', second), { label, seats: 4 });

  const lines: Parameters<typeof orderService.submit>[2]['lines'] = [];
  for (const [en, te, dishes] of MENU) {
    const { categories } = await menuService.saveCategory(as('admin'), null, { name: { en, te } });
    const categoryId = categories.at(-1)!.id;
    for (const [i, [name, telugu, diet, price, description, color, extra = {}]] of dishes.entries()) {
      const list = Array.isArray(price) ? price : extra.choice ? CHOICES[extra.choice]! : null;
      const priced = (p: [string, number]) => ({ name: { en: p[0], te: '' }, pricePaise: p[1] * 100 });
      const item = await menuService.createItem(as('admin'), {
        name: { en: name, te: telugu },
        description: { en: description, te: '' },
        categoryId,
        diet,
        imageUrl: (await saveImage(await plate(color))).url,
        imageLink: null,
        displayOrder: i,
        choiceLabel: list ? { en: extra.choice!, te: '' } : null,
        pricePaise: list ? null : (price as number) * 100,
        options: (list ?? []).map(priced),
        addOns: (extra.addOns ?? []).map(priced),
      });
      lines.push({
        itemId: item.id,
        optionId: item.options.at(-1)?.id ?? null,
        addOnIds: i % 2 ? [] : item.addOns.slice(0, 1).map((a) => a.id),
        quantity: 1,
      });
    }
  }
  if (options.history) await seedHistory(as, tables, lines);
  // The seed's own emails are about things that never happened.
  await Notification.deleteMany({});
  return true;
}

/** Past days made through the same services as real ones, so every figure on the statistics screen adds up. */
async function seedHistory(
  as: (role: Staff['role']) => Staff,
  tables: string[],
  menu: Parameters<typeof orderService.submit>[2]['lines'],
) {
  let n = 7;
  const next = (max: number) => (n = (n * 48271) % 2147483647) % max;
  const today = localDate(new Date(), 'Asia/Kolkata');
  try {
    for (let back = 24; back >= 1; back--) {
      const date = addDays(today, -back);
      const at = (minutes: number) =>
        setClock(() => new Date(new Date(`${date}T00:00:00+05:30`).getTime() + minutes * 60_000));
      at(9 * 60 + next(20));
      const { day } = await dayService.open(as('cashier'));
      const parties = 3 + next(4) + ([0, 6].includes(new Date(date).getUTCDay()) ? 3 : 0);
      for (let p = 0; p < parties; p++) {
        const start = 12 * 60 + Math.floor((p * 600) / parties) + next(20);
        at(start);
        const picked = [...new Set(Array.from({ length: 2 + next(4) }, () => next(menu.length)))].map(
          (i) => ({ ...menu[i]!, quantity: 1 + next(2) }),
        );
        const key = { key: `demo-${date}-${p}`, hash: 'demo' };
        // Every third order is a takeaway, so both kinds have something to show.
        if (p % 3 === 2) {
          const quote = await takeawayService.quote(as('cashier'), { lines: picked });
          const sold = await takeawayService.create(
            as('cashier'),
            {
              lines: picked.map((l, i) => ({ ...l, expectedAmountPaise: quote.lines[i]!.amountPaise })),
              expectedTotalPaise: quote.bill!.totalPaise,
              replacesBillId: null,
            },
            key,
          );
          if (next(12) === 0)
            await billService.void(as('cashier'), sold.id, {
              action: 'void_only',
              reason: 'DEMO: the customer left before paying',
            });
          continue;
        }
        const { sessionId, ticket } = await orderService.submit(
          as('waiter'),
          tables[next(tables.length)]!,
          { expectedSessionId: null, lines: picked },
          key,
        );
        let version = (await sessionService.get(as('cashier'), sessionId)).version;
        if (next(9) === 0) {
          version = (
            await sessionService.cancelLine(as('cashier'), sessionId, ticket.lines[0]!.id, {
              quantity: 1,
              reason: 'DEMO: guest changed their mind',
              expectedVersion: version,
            })
          ).version;
          if ((await sessionService.get(as('cashier'), sessionId)).itemCount === 0) {
            await sessionService.release(as('cashier'), sessionId, version);
            continue;
          }
        }
        at(start + 40 + next(40));
        const bill = await billService.create(as('cashier'), sessionId, { expectedVersion: version }, key);
        if (next(24) === 0)
          await billService.void(as('cashier'), bill.id, {
            action: 'void_only',
            reason: 'DEMO: billed the wrong table',
          });
      }
      at(23 * 60 + 20 + next(30));
      await dayService.close(as('cashier'), day.id);
    }
  } finally {
    setClock(null);
  }
}
