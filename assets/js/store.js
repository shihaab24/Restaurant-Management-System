/* AHVANAM data layer: one shared source of truth for every screen, saved in the browser. */
(() => {
  const KEY = 'ahvanam_suite_v3';
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;

  const MENU = [
    { id: 'd1', name: 'Heirloom Burrata & Fig Salad', short: 'Heirloom Burrata', category: 'Starters', price: 540, available: true, img: 'burrata.jpg', desc: 'Creamy Pugliese burrata with caramelized black figs, micro basil, and aged balsamic.' },
    { id: 'd2', name: 'Truffle Wild Mushroom Risotto', short: 'Truffle Risotto', category: 'Main Course', price: 680, available: true, img: 'risotto.jpg', desc: 'Slow-simmered Carnaroli rice with porcini mushrooms, black truffle oil, and 24-month Parmigiano.' },
    { id: 'd3', name: 'Pan-Seared Atlantic Salmon', short: 'Atlantic Salmon', category: 'Main Course', price: 940, available: true, img: 'salmon.jpg', desc: 'Crispy-skin Atlantic salmon over saffron beurre blanc with charred asparagus.' },
    { id: 'd4', name: 'Herb-Crusted Rack of Lamb', short: 'Rack of Lamb', category: 'Main Course', price: 1280, available: true, img: 'lamb.jpg', desc: 'Roasted New Zealand lamb rack with rosemary jus and smoked potato purée.' },
    { id: 'd5', name: 'Artisanal Espresso Tiramisu', short: 'Espresso Tiramisu', category: 'Desserts', price: 420, available: true, img: 'tiramisu.jpg', desc: 'Velvety mascarpone zabaglione layered with espresso-soaked savoiardi and Valrhona cocoa.' },
    { id: 'd6', name: 'Smoked Rosemary Citrus Spritz', short: 'Citrus Spritz', category: 'Beverages', price: 320, available: false, img: 'spritz.jpg', desc: 'Botanical blood orange zero-proof elixir infused with charred rosemary and tonic.' }
  ];
  const line = (id, qty) => { const d = MENU.find(m => m.id === id); return { id, name: d.short, category: d.category, qty, price: d.price }; };

  const STAFF = [
    ['s1', 'Arjun Mehta', 'arjun.mehta', '44120', 'Waiter', true],
    ['s2', 'Priya Nair', 'priya.nair', '44121', 'Waiter', true],
    ['s3', 'Kabir Sharma', 'kabir.sharma', '44122', 'Cashier', true],
    ['s4', 'Riya Kapoor', 'riya.kapoor', '44123', 'Waiter', true],
    ['s5', 'Vikram Singh', 'vikram.singh', '44124', 'Cashier', false],
    // On the draft floor plan but missing from the draft staff list:
    ['s6', 'Kavya Nair', 'kavya.nair', '44125', 'Waiter', true],
    ['s7', 'Rohan Kapoor', 'rohan.kapoor', '44126', 'Waiter', true]
  ].map(([id, name, mail, ph, role, active]) => ({ id, name, email: mail + '@ahvanam.in', phone: '+91 98201 ' + ph, role, active }));

  function seedTables(now) {
    const t = (n, capacity, status, waiter, mins, items = [], extra = {}) => ({
      id: 't' + n, name: 'Table 0' + n, capacity, status, waiter,
      since: mins ? now - mins * MIN : null, reservedFor: '', items, merged: [], orderId: null, ...extra
    });
    return [
      t(1, 2, 'Available', 'Kavya Nair'),
      t(2, 4, 'Occupied', 'Arjun Mehta', 42, [line('d2', 2), line('d6', 2)], { ready: 'Truffle Wild Mushroom Risotto' }),
      t(3, 4, 'Occupied', 'Rohan Kapoor', 28, [line('d1', 1), line('d3', 2)]),
      t(4, 6, 'Billing', 'Arjun Mehta', 75, [line('d4', 2), line('d5', 2)]),
      t(5, 6, 'Reserved', 'Kavya Nair', 0, [], { reservedFor: '19:30' }),
      t(6, 2, 'Billing', 'Arjun Mehta', 55, [line('d3', 1), line('d6', 1)]),
      t(7, 4, 'Available', 'Unassigned'),
      t(8, 8, 'Occupied', 'Rohan Kapoor', 35, [line('d2', 3), line('d4', 2)])
    ];
  }

  function seedOrders(now) {
    const mk = (id, ago, table, items, status, method, covers, waiter) => ({
      id: 'ORD-' + id, createdAt: now - ago, table, items, covers, waiter, taxRate: 5,
      total: total(items, 5), status, method
    });
    // The seven orders from the draft, unchanged.
    const recent = [
      mk(10421, HOUR, 'T-02', [line('d1', 1), line('d2', 2)], 'Paid', 'Card', 3, 'Arjun Mehta'),
      mk(10422, 2 * HOUR, 'T-05', [line('d4', 1), line('d6', 2)], 'Pending', 'UPI', 2, 'Kavya Nair'),
      mk(10423, 5 * HOUR, 'T-07', [line('d2', 3), line('d3', 2)], 'Paid', 'Card', 5, 'Priya Nair'),
      mk(10424, DAY, 'T-04', [line('d3', 2), line('d5', 2)], 'Paid', 'UPI', 2, 'Arjun Mehta'),
      mk(10425, 2 * DAY, 'T-01', [line('d1', 2)], 'Cancelled', 'Cash', 2, 'Kavya Nair'),
      mk(10426, 4 * DAY, 'T-08', [line('d4', 4), line('d5', 4)], 'Paid', 'Card', 8, 'Rohan Kapoor'),
      mk(10427, 9 * DAY, 'T-03', [line('d2', 2), line('d6', 2)], 'Paid', 'Cash', 2, 'Rohan Kapoor')
    ];
    // Sample past service, so every chart is calculated from real rows. Repeatable: same numbers each reset.
    let s = 20261;
    const rnd = () => { s = (s + 0x6D2B79F5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    const pick = pairs => { let r = rnd() * pairs.reduce((a, p) => a + p[1], 0); for (const [v, w] of pairs) { if ((r -= w) < 0) return v; } return pairs[0][0]; };
    const perDay = [4, 2, 3, 3, 4, 5, 6];
    const waiters = ['Arjun Mehta', 'Priya Nair', 'Riya Kapoor', 'Kavya Nair', 'Rohan Kapoor'];
    const past = [];
    for (let d = 1; d <= 90; d++) {
      const day = new Date(now); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() - d);
      const n = perDay[day.getDay()] + (rnd() < .3 ? 1 : 0) - (rnd() < .3 ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const items = [], want = 1 + Math.floor(rnd() * 3);
        while (items.length < want) {
          const id = pick([['d2', 42], ['d4', 24], ['d3', 27], ['d1', 26], ['d5', 24], ['d6', 18]]);
          if (!items.some(i => i.id === id)) items.push(line(id, 1 + Math.floor(rnd() * 2)));
        }
        const at = day.getTime() + (rnd() < .3 ? 12.5 : 19) * HOUR + Math.floor(rnd() * 170) * MIN;
        past.push({ at, items, table: 'T-0' + (1 + Math.floor(rnd() * 8)), covers: 2 + Math.floor(rnd() * 5),
          method: pick([['Card', 50], ['UPI', 33], ['Cash', 17]]), status: rnd() < .04 ? 'Cancelled' : 'Paid', waiter: waiters[Math.floor(rnd() * 5)] });
      }
    }
    past.sort((a, b) => b.at - a.at);
    return recent.concat(past.map((o, i) => mk(10420 - i, now - o.at, o.table, o.items, o.status, o.method, o.covers, o.waiter)));
  }

  const SETTINGS = { taxRate: 5, receiptHeader: 'AHVANAM Fine Dining & Kitchen', service: 'Dinner Service', area: 'Main Dining & Private Suites', theme: 'day', motion: true };

  function total(items, rate) { return Math.round(subtotal(items) * (1 + rate / 100)); }
  function subtotal(items) { return items.reduce((a, i) => a + i.qty * i.price, 0); }
  const clone = o => JSON.parse(JSON.stringify(o));
  const fresh = () => { const now = Date.now(); return { tables: seedTables(now), menu: clone(MENU), orders: seedOrders(now), staff: clone(STAFF), settings: { ...SETTINGS }, read: [] }; };

  let state;
  const load = () => {
    try { const raw = JSON.parse(localStorage.getItem(KEY)); if (raw && raw.tables && raw.orders) { raw.settings = { ...SETTINGS, ...raw.settings }; return raw; } } catch (e) { /* storage unavailable: run in memory */ }
    return fresh();
  };
  state = load();

  const S = AHV.store = {
    get s() { return state; },
    save() { try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; } },
    reload() { state = load(); },
    reset() { const keep = state.settings; state = fresh(); state.settings = { ...state.settings, theme: keep.theme, motion: keep.motion }; S.save(); },
    snapshot() { const j = JSON.stringify(state); return () => { state = JSON.parse(j); S.save(); }; },
    KEY, total, subtotal,

    table: id => state.tables.find(t => t.id === id),
    order: id => state.orders.find(o => o.id === id),
    dish: id => state.menu.find(m => m.id === id),
    person: id => state.staff.find(p => p.id === id),
    code: name => { const m = /^Table (\d+)$/i.exec(name); return m ? 'T-' + m[1].padStart(2, '0') : name; },
    byCode: code => state.tables.find(t => S.code(t.name) === code),
    tableTotal: t => total(t.items, state.settings.taxRate),
    waiters: () => state.staff.filter(p => p.role === 'Waiter' && p.active).map(p => p.name),
    uid: p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),

    /* ---------- floor ---------- */
    touchOrder(t) { // keep an issued bill in step with its table
      const o = t.orderId && S.order(t.orderId);
      if (!o) return;
      if (!t.items.length) { o.status = 'Cancelled'; t.orderId = null; t.status = 'Occupied'; return; }
      Object.assign(o, { items: clone(t.items), waiter: t.waiter, covers: t.capacity, taxRate: state.settings.taxRate, total: S.tableTotal(t) });
    },
    addItem(t, dish) {
      const ex = t.items.find(i => i.id === dish.id && i.price === dish.price);
      if (ex) ex.qty++; else t.items.push({ id: dish.id, name: dish.short || dish.name, category: dish.category, qty: 1, price: dish.price });
      if (t.status === 'Available' || t.status === 'Reserved') { t.status = 'Occupied'; t.since = Date.now(); t.reservedFor = ''; }
      S.touchOrder(t); S.save();
    },
    adjust(t, idx, d) {
      const it = t.items[idx]; if (!it) return;
      it.qty += d; if (it.qty <= 0) t.items.splice(idx, 1);
      if (!t.items.length && t.status === 'Billing') t.status = 'Occupied';
      S.touchOrder(t); S.save();
    },
    setStatus(t, status) { // returns a reason when the change is not possible
      if (status === t.status) return '';
      if ((status === 'Available' || status === 'Reserved') && t.items.length) return `${t.name} still has an open order. Complete payment first.`;
      if (status === 'Billing') { if (!t.items.length) return `Add items to ${t.name} before billing.`; S.issueBill(t); return ''; }
      if (t.orderId) { const o = S.order(t.orderId); if (o && o.status === 'Pending') o.status = 'Cancelled'; t.orderId = null; }
      t.status = status;
      t.since = status === 'Occupied' ? (t.since || Date.now()) : null;
      t.reservedFor = status === 'Reserved' ? (t.reservedFor || '19:30') : '';
      S.save(); return '';
    },
    newOrder(t, status, method) {
      const id = 'ORD-' + (Math.max(10420, ...state.orders.map(o => +o.id.replace(/\D/g, '') || 0)) + 1);
      const o = { id, createdAt: Date.now(), table: S.code(t.name), items: clone(t.items), covers: t.capacity, waiter: t.waiter, taxRate: state.settings.taxRate, total: S.tableTotal(t), status, method };
      state.orders.unshift(o); return o;
    },
    issueBill(t) {
      let o = t.orderId && S.order(t.orderId);
      if (!o) { o = S.newOrder(t, 'Pending', 'Card'); t.orderId = o.id; }
      t.status = 'Billing'; if (!t.since) t.since = Date.now();
      S.save(); return o;
    },
    free(t) { Object.assign(t, { status: 'Available', items: [], since: null, orderId: null, reservedFor: '' }); delete t.ready; },
    settle(t, method) {
      const o = (t.orderId && S.order(t.orderId)) || S.newOrder(t, 'Paid', method);
      S.touchOrder(t); Object.assign(o, { status: 'Paid', method, createdAt: Date.now() });
      S.free(t); S.save(); return o;
    },
    payOrder(o, method) {
      const t = state.tables.find(x => x.orderId === o.id);
      if (t) return S.settle(t, method), t;
      Object.assign(o, { status: 'Paid', method }); S.save(); return null;
    },
    cancelOrder(o) {
      o.status = 'Cancelled';
      const t = state.tables.find(x => x.orderId === o.id);
      if (t) { t.orderId = null; t.status = 'Occupied'; }
      S.save(); return t;
    },
    removeTable(t) {
      const o = t.orderId && S.order(t.orderId); if (o) o.status = 'Cancelled';
      state.tables = state.tables.filter(x => x !== t); S.save();
    },
    merge(ids) {
      const [main, ...rest] = ids.map(S.table);
      rest.forEach(o => {
        const bill = o.orderId && S.order(o.orderId); if (bill) bill.status = 'Cancelled';
        main.merged.push({ name: o.name, capacity: o.capacity - o.merged.reduce((a, m) => a + m.capacity, 0), waiter: o.waiter }, ...o.merged);
        main.capacity += o.capacity;
        o.items.forEach(i => { const ex = main.items.find(p => p.id === i.id && p.price === i.price); if (ex) ex.qty += i.qty; else main.items.push({ ...i }); });
        if (o.since && (!main.since || o.since < main.since)) main.since = o.since;
      });
      if (main.status !== 'Billing') { main.status = 'Occupied'; main.reservedFor = ''; }
      if (!main.since) main.since = Date.now();
      state.tables = state.tables.filter(t => !ids.slice(1).includes(t.id));
      S.touchOrder(main); S.save(); return main;
    },
    unmerge(t) {
      const at = state.tables.indexOf(t);
      const made = t.merged.map(m => ({ id: S.uid('t'), name: m.name, capacity: m.capacity, status: 'Available', waiter: m.waiter, since: null, reservedFor: '', items: [], merged: [], orderId: null }));
      t.capacity -= t.merged.reduce((a, m) => a + m.capacity, 0); t.merged = [];
      state.tables.splice(at + 1, 0, ...made);
      state.tables.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
      S.touchOrder(t); S.save(); return made.length;
    },
    unassign(name) { let n = 0; state.tables.forEach(t => { if (t.waiter === name) { t.waiter = 'Unassigned'; n++; } }); return n; },

    /* ---------- alerts, built from live state ---------- */
    alerts() {
      const f = AHV.fmt, out = [];
      state.tables.forEach(t => {
        if (t.status === 'Billing') out.push({ id: `bill-${t.id}-${t.since}`, icon: 'receipt', tone: 'billing', title: `${t.name} requested bill`, sub: `Assigned to ${t.waiter} • ${f.elapsed(t)}`, route: 'home', params: { table: t.id } });
        if (t.status === 'Reserved') out.push({ id: `res-${t.id}-${t.reservedFor}`, icon: 'calendar-clock', tone: 'reserved', title: 'Reservation arriving soon', sub: `${t.name} (${t.capacity} seats) • ${f.clock(t.reservedFor)}`, route: 'home', params: { table: t.id } });
        if (t.ready && t.items.length) out.push({ id: `ready-${t.id}`, icon: 'concierge-bell', tone: 'available', title: 'Kitchen order ready', sub: `${t.name} • ${t.ready}`, route: 'home', params: { table: t.id } });
      });
      state.orders.filter(o => o.status === 'Pending' && !state.tables.some(t => t.orderId === o.id)).forEach(o =>
        out.push({ id: `pend-${o.id}`, icon: 'clock', tone: 'reserved', title: `Pending ${o.method} verification`, sub: `Order ${o.id} • Table ${o.table}`, route: 'orders', params: { order: o.id } }));
      state.menu.filter(m => !m.available).forEach(m =>
        out.push({ id: `sold-${m.id}`, icon: 'utensils-crossed', tone: 'occupied', title: `${m.short || m.name} is sold out`, sub: 'Hidden from table orders', route: 'menu', params: { q: m.name } }));
      return out.map(a => ({ ...a, unread: !state.read.includes(a.id) }));
    }
  };
})();
