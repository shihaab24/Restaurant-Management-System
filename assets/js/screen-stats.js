/* Statistics & Analytics: every figure is calculated from settled orders. */
(() => {
  const { store: S, fmt, charts: C } = AHV, DAY = 86400000;
  const st = { range: 'all', trend: 'daily', table: {} };
  const midnight = (back = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - back); return d.getTime(); };
  const paid = () => S.s.orders.filter(o => o.status === 'Paid');
  const between = (list, a, b = Infinity) => list.filter(o => o.createdAt >= a && o.createdAt < b);
  const sum = list => list.reduce((a, o) => a + o.total, 0);
  const NAMES = { all: 'All time', '7d': 'Last 7 days', '30d': 'Last 30 days' };
  const inRange = list => st.range === 'all' ? list : between(list, midnight(st.range === '7d' ? 6 : 29));

  function delta(now, before, vs) {
    if (!before) return '';
    const p = (now - before) / before * 100;
    return `<span class="badge ${p >= 0 ? 'available' : 'occupied'}" title="Compared with ${vs}">${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(1)}%</span>`;
  }

  function data() {
    const all = paid(), list = inRange(all);
    const days = Array.from({ length: 7 }, (_, i) => { const a = midnight(6 - i), d = new Date(a); return { a, b: midnight(5 - i), label: d.toLocaleDateString('en-IN', { weekday: 'short' }), long: d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' }) }; });
    let trend;
    if (st.trend === 'daily') trend = days.map(d => ({ label: d.label, long: d.long, v: sum(between(all, d.a, d.b)), act: 'day', val: AHV.dayKey(d.a) }));
    else if (st.trend === 'weekly') trend = Array.from({ length: 8 }, (_, i) => { const a = midnight(7 * (8 - i) - 1), b = midnight(7 * (7 - i) - 1), f = t => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); return { label: f(a), long: `${f(a)} – ${f(b - DAY / 2)}`, v: sum(between(all, a, b)) }; });
    else trend = [2, 1, 0].map(k => { const n = new Date(), a = new Date(n.getFullYear(), n.getMonth() - k, 1), b = new Date(n.getFullYear(), n.getMonth() - k + 1, 1); return { label: a.toLocaleDateString('en-IN', { month: 'short' }), long: a.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) + (k ? '' : ' so far'), v: sum(between(all, a.getTime(), b.getTime())) }; });
    trend.forEach(d => d.tip = `${d.long}|${fmt.inr(d.v)}${d.act ? ' • open orders' : ''}`);

    let volume;
    const covers = l => l.reduce((a, o) => a + (o.covers || 1), 0);
    if (st.range === '7d') volume = days.map(d => { const v = covers(between(all, d.a, d.b)); return { label: d.label, long: d.long, v, tip: `${d.long}|${fmt.plural(v, 'cover')}` }; });
    else {
      const first = Math.min(...list.map(o => o.createdAt), Date.now()), span = Math.max(1, Math.round((midnight(-1) - first) / DAY));
      volume = [1, 2, 3, 4, 5, 6, 0].map(w => { const name = new Date(2024, 0, 7 + w), v = Math.round(covers(list.filter(o => new Date(o.createdAt).getDay() === w)) / Math.max(1, span / 7)); return { label: name.toLocaleDateString('en-IN', { weekday: 'short' }), long: name.toLocaleDateString('en-IN', { weekday: 'long' }), v, tip: `${name.toLocaleDateString('en-IN', { weekday: 'long' })}|${fmt.plural(v, 'cover')} on average` }; });
    }
    const group = (key, val) => { const m = {}; list.forEach(o => o.items.forEach(i => { const k = key(i); m[k] = (m[k] || 0) + val(i); })); return m; };
    const cats = { 'Main Course': 0, Starters: 0, Desserts: 0, Beverages: 0, ...group(i => i.category || 'Main Course', i => i.qty * i.price) };
    const pay = { Card: 0, UPI: 0, Cash: 0 }; list.forEach(o => { pay[o.method] = (pay[o.method] || 0) + 1; });
    return {
      all, list, trend, volume,
      top: Object.entries(group(i => i.name, i => i.qty)).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([label, v]) => ({ label, v, tip: `${label}|${fmt.plural(v, 'plate')} • open in Menu`, act: 'dish', val: label })),
      cats: Object.entries(cats).map(([label, v]) => ({ label, v, tip: `${label}|${fmt.inr(v)} before tax`, act: 'cat', val: label })),
      pay: Object.entries(pay).map(([label, v]) => ({ label, v, tip: `${label}|${fmt.plural(v, 'order')}`, act: 'method', val: label }))
    };
  }

  const kpi = (label, v, badge, date, money = true) => `<button type="button" class="card kpi" data-act="kpi" data-val="${date}" title="Open these orders"><span class="row between"><span class="label">${label}</span>${badge}</span><strong class="num" data-count="${v}"${money ? ' data-money' : ''}>${money ? fmt.inr(v) : v.toLocaleString('en-IN')}</strong></button>`;
  const panel = (id, title, sub, extra = '') => `<article class="card chart ${id}"><header><div><h2>${title}</h2><p>${sub}</p></div><div class="row">${extra}<button type="button" class="btn small quiet" data-act="view" data-val="${id}" aria-label="Show ${title} as ${st.table[id] ? 'a chart' : 'a table'}">${st.table[id] ? 'Chart' : 'Table'}</button></div></header><div class="plot" data-own data-plot="${id}"></div></article>`;

  let drawn = {};
  function draw(root, force) {
    const d = data();
    const put = (id, make, cols, rows, f) => {
      const el = root.querySelector(`[data-plot="${id}"]`); if (!el) return;
      const w = Math.floor(el.clientWidth), h = 250, key = JSON.stringify([w, st.table[id], rows.map(r => [r.label, r.v])]);
      if (!force && drawn[id] === key && el.firstChild) return;
      const same = drawn[id] && el.firstChild && JSON.parse(drawn[id]).slice(1).join() === JSON.parse(key).slice(1).join();
      drawn[id] = key; el.classList.toggle('calm', !!same);
      el.innerHTML = st.table[id] ? C.table(cols, rows, f) : make(w, h);
    };
    put('revenue', (w, h) => C.line(w, h, d.trend), ['Period', 'Revenue'], d.trend, fmt.inr);
    put('volume', (w, h) => C.columns(w, h, d.volume), ['Day', 'Covers'], d.volume, v => v);
    put('top', () => d.top.length ? C.rows(d.top) : '<p class="none">No settled orders in this period.</p>', ['Dish', 'Plates'], d.top, v => v);
    put('cats', () => C.donut(d.cats, fmt.short(d.cats.reduce((a, c) => a + c.v, 0)), 'before tax'), ['Course', 'Revenue'], d.cats, fmt.inr);
    put('pay', () => C.donut(d.pay, d.list.length.toLocaleString('en-IN'), 'orders'), ['Method', 'Orders'], d.pay, v => v);
  }
  let ro;
  AHV.screens.stats = {
    title: 'Statistics & Analytics', sub: 'Revenue performance, dish velocity, and payment distribution calculated from settled orders.', st,
    badge: () => '<span class="badge oat">Live Order Ledger</span>',
    header: () => `<select data-change="range" aria-label="Date range">${AHV.opts([['all', 'All Time'], ['7d', 'Last 7 Days'], ['30d', 'Last 30 Days']], st.range)}</select>`,
    enter() { drawn = {}; },
    render() {
      const all = paid(), list = inRange(all), t0 = midnight(), n = st.range === '7d' ? 7 : 30;
      const prev = st.range === 'all' ? [] : between(all, midnight(2 * n - 1), midnight(n - 1));
      const today = sum(between(all, t0)), wk = sum(between(all, midnight(6))), mo = sum(between(all, midnight(29))), yr = sum(between(all, new Date(new Date().getFullYear(), 0, 1).getTime()));
      const tag = st.range === 'all' ? '<span class="badge oat">All time</span>' : delta(sum(list), sum(prev), `the ${n} days before`);
      return `<section class="kpis">${kpi('Total Revenue', sum(list), tag, st.range)}${kpi("Today's Revenue", today, delta(today, sum(between(all, midnight(1), t0)), 'all of yesterday'), 'today')}${kpi('Weekly Revenue', wk, delta(wk, sum(between(all, midnight(13), midnight(6))), 'the 7 days before'), '7d')}${kpi('Monthly Revenue', mo, delta(mo, sum(between(all, midnight(59), midnight(29))), 'the 30 days before'), '30d')}${kpi('Yearly Revenue', yr, `<span class="badge oat">${new Date().getFullYear()}</span>`, 'all')}${kpi('Total Orders', list.length, '<span class="badge available">Live</span>', st.range, false)}</section>
        <section class="charts">${panel('revenue', 'Revenue Trend', st.trend === 'daily' ? 'Last 7 days' : st.trend === 'weekly' ? 'Last 8 weeks' : 'Last 3 months', `<div class="seg" role="group" aria-label="Trend period">${['daily', 'weekly', 'monthly'].map(m => `<button type="button" data-act="trend" data-val="${m}" aria-pressed="${st.trend === m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>`)}
        ${panel('volume', 'Order Volume', st.range === '7d' ? 'Completed covers per day' : 'Average covers per day')}${panel('top', 'Top-Selling Dishes', `Units ordered • ${NAMES[st.range].toLowerCase()}`)}${panel('cats', 'Category Revenue', 'Share by culinary course')}${panel('pay', 'Payment Methods', 'Card, UPI & Cash split')}</section>`;
    },
    after(root) {
      draw(root);
      if (!ro) ro = new ResizeObserver(() => { if (AHV.app.route === 'stats') draw(document.getElementById('view')); });
      ro.disconnect(); root.querySelectorAll('[data-plot]').forEach(e => ro.observe(e));
    },
    actions: {
      trend(el) { st.trend = el.dataset.val; AHV.app.update(); }, view(el) { const k = el.dataset.val; st.table[k] = !st.table[k]; AHV.app.update(); },
      kpi: el => AHV.app.go('orders', { date: el.dataset.val, status: 'Paid' }), day: el => AHV.app.go('orders', { date: el.dataset.val, status: 'Paid' }),
      dish: el => AHV.app.go('menu', { q: el.dataset.val }), cat: el => AHV.app.go('menu', { cat: el.dataset.val }), method: el => AHV.app.go('orders', { q: el.dataset.val, status: 'Paid', date: st.range })
    }
  };
})();
