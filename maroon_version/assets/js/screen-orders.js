/* Order History */
(() => {
  const { store: S, icon, esc, fmt, badge } = AHV;
  const TONE = { Paid: 'available', Pending: 'reserved', Cancelled: 'occupied' }, SIZE = 8, DAY = 86400000;
  const st = { q: '', date: 'all', status: 'all', sort: 'newest', page: 1, sel: null };
  const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  AHV.dayKey = dayKey;

  function rows() {
    const q = st.q.trim().toLowerCase(), today = dayKey(Date.now());
    const start = n => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() - (n - 1) * DAY; };
    const ok = o => st.date === 'all' || (st.date === 'today' ? dayKey(o.createdAt) === today : st.date === '7d' ? o.createdAt >= start(7) : st.date === '30d' ? o.createdAt >= start(30) : dayKey(o.createdAt) === st.date);
    const list = S.s.orders.filter(o => (st.status === 'all' || o.status === st.status) && ok(o) && (!q || `${o.id} ${o.table} ${o.items.map(i => i.name).join(' ')} ${o.waiter} ${o.method}`.toLowerCase().includes(q)));
    const by = { newest: (a, b) => b.createdAt - a.createdAt, oldest: (a, b) => a.createdAt - b.createdAt, 'price-desc': (a, b) => b.total - a.total, 'price-asc': (a, b) => a.total - b.total };
    return list.sort(by[st.sort]);
  }

  function detail(o) {
    if (!o) return `<aside class="card detail">${AHV.empty('receipt-text', 'No order selected', 'Choose an order to see its items and invoice.')}</aside>`;
    const t = S.byCode(o.table);
    return `<aside class="card detail" id="order-detail" aria-label="Order details"><header><div><h2 class="mono-h">${esc(o.id)}</h2><p>Table ${esc(o.table)} • ${fmt.full(o.createdAt)}</p></div>${badge(o.status, TONE[o.status])}</header>
      <div><h3 class="eyebrow">Item Breakdown</h3><ul>${o.items.map(i => `<li><button type="button" data-act="go" data-val="menu" data-q="${esc(i.name)}"><span>${i.qty}x ${esc(i.name)}</span><span class="mono">${fmt.inr(i.qty * i.price)}</span></button></li>`).join('')}</ul></div>
      <div class="sum"><div><span>Served by</span><span>${esc(o.waiter || '—')}</span></div><div><span>Payment Method</span><span>${esc(o.method)}</span></div><div class="grand"><span>Total Amount</span><span class="mono">${fmt.inr(o.total)}</span></div></div>
      ${o.status === 'Pending' ? `<div class="two" data-key="pend"><button type="button" class="btn success" data-act="pay">${icon('check')}Mark Paid</button><button type="button" class="btn soft-danger" data-act="cancel">${icon('x-circle')}Cancel Order</button></div>` : ''}
      <div class="two" data-key="inv"><button type="button" class="btn ghost" data-act="print">${icon('printer')}Print Invoice</button><button type="button" class="btn primary" data-act="invoice">${icon('file-text')}View Invoice</button></div>
      ${t ? `<button type="button" class="link" data-act="goTable" data-id="${t.id}" data-key="tbl">Open ${esc(t.name)} on the floor${icon('arrow-right')}</button>` : ''}</aside>`;
  }

  AHV.exportCSV = () => {
    const cell = v => { let s = String(v); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const list = [['Order ID', 'Date', 'Table', 'Items', 'Waiter', 'Method', 'Status', 'Total (INR)'], ...(AHV.app.route === 'orders' ? rows() : S.s.orders).map(o => [o.id, new Date(o.createdAt).toLocaleString('en-IN'), o.table, o.items.map(i => `${i.qty}x ${i.name}`).join('; '), o.waiter, o.method, o.status, o.total])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + list.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `ahvanam-orders-${dayKey(Date.now())}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    AHV.toast(`Exported ${fmt.plural(list.length - 1, 'order')}`);
  };

  const sel = () => S.order(st.sel);
  AHV.screens.orders = {
    title: 'Order History', sub: 'Review completed bills, inspect item breakdowns, and manage guest invoices.', st,
    badge: () => badge('Synced With Floor Billing', 'available', true),
    enter(p) {
      if (p.order || p.q != null || p.date || p.status) Object.assign(st, { q: p.q || '', date: p.date || 'all', status: p.status || 'all', sort: 'newest', page: 1, sel: p.order || null });
      if (p.order) { const i = rows().findIndex(o => o.id === p.order); if (i >= 0) st.page = Math.floor(i / SIZE) + 1; }
    },
    render() {
      const list = rows(), pages = Math.max(1, Math.ceil(list.length / SIZE)); st.page = Math.max(1, Math.min(st.page, pages));
      const slice = list.slice((st.page - 1) * SIZE, st.page * SIZE), n = s => S.s.orders.filter(o => o.status === s).length;
      if (!slice.some(o => o.id === st.sel)) st.sel = slice.length ? slice[0].id : null;
      const dates = [['all', 'All Dates'], ['today', 'Today'], ['7d', 'Last 7 Days'], ['30d', 'Last 30 Days']];
      if (/^\d/.test(st.date) && st.date.includes('-')) dates.push([st.date, new Date(st.date + 'T12:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })]);
      return `<section class="stats four">${[['Total Orders', S.s.orders.length, 'receipt-text', 'oat', 'all'], ['Completed Orders', n('Paid'), 'check-circle-2', 'available', 'Paid'], ['Pending Payments', n('Pending'), 'clock', 'reserved', 'Pending'], ['Cancelled Orders', n('Cancelled'), 'x-circle', 'occupied', 'Cancelled']].map(([label, value, ic, tone, val]) => AHV.stat({ label, value, ic, tone, act: 'status', val, on: val !== 'all' && st.status === val })).join('')}</section>
        <section class="card filters"><label class="search">${icon('search')}<input type="search" data-input="q" value="${esc(st.q)}" placeholder="Search by Order ID, table, or dish name..." aria-label="Search orders"></label>
          <select data-change="date" aria-label="Date range">${AHV.opts(dates, st.date)}</select><select data-change="status" aria-label="Payment status">${AHV.opts([['all', 'All Statuses'], 'Paid', 'Pending', 'Cancelled'], st.status)}</select><select data-change="sort" aria-label="Sort orders">${AHV.opts([['newest', 'Sort: Newest First'], ['oldest', 'Sort: Oldest First'], ['price-desc', 'Amount: High to Low'], ['price-asc', 'Amount: Low to High']], st.sort)}</select></section>
        <section class="split"><div class="card ledger">${slice.length ? `<table data-key="t"><thead><tr><th>Order ID</th><th class="c-date">Date &amp; Time</th><th>Table</th><th class="c-items">Items</th><th class="r">Total</th><th class="c-method">Method</th><th>Status</th><th class="r c-act">Actions</th></tr></thead>
          <tbody>${slice.map(o => `<tr data-key="${o.id}" data-act="pick" data-id="${o.id}"${st.sel === o.id ? ' class="on"' : ''}><td><span class="mono">${esc(o.id)}</span><small class="alt">${fmt.when(o.createdAt)}</small></td><td class="c-date soft">${fmt.when(o.createdAt)}</td><td>${esc(o.table)}</td><td class="c-items soft"><span title="${esc(o.items.map(i => `${i.qty}x ${i.name}`).join(', '))}">${esc(o.items.map(i => `${i.qty}x ${i.name}`).join(', '))}</span></td><td class="r"><span class="mono">${fmt.inr(o.total)}</span><small class="alt">${esc(o.method)}</small></td><td class="c-method soft">${esc(o.method)}</td><td>${badge(o.status, TONE[o.status])}</td><td class="r c-act"><button type="button" class="btn small ghost" data-act="pick" data-id="${o.id}" aria-label="Details for ${esc(o.id)}">Details</button></td></tr>`).join('')}</tbody></table>`
          : AHV.empty('receipt-text', 'No orders match', 'Try a wider date range or clear the search.', '<button type="button" class="btn ghost" data-act="clear">Clear Filters</button>')}
          <footer data-key="f"><span>Showing ${slice.length} of ${list.length} orders (Page ${st.page}/${pages})</span><div><button type="button" class="btn small ghost" data-act="csv">${icon('download')}Export</button><button type="button" class="btn small ghost" data-act="page" data-val="-1"${st.page <= 1 ? ' disabled' : ''}>Previous</button><button type="button" class="btn small ghost" data-act="page" data-val="1"${st.page >= pages ? ' disabled' : ''}>Next</button></div></footer></div>${detail(sel())}</section>`;
    },
    changed() { st.page = 1; },
    actions: {
      pick(el) { st.sel = el.dataset.id; AHV.app.update(); const d = document.getElementById('order-detail'); if (d && d.getBoundingClientRect().top > innerHeight - 160) d.scrollIntoView({ behavior: AHV.still() ? 'auto' : 'smooth', block: 'start' }); },
      page(el) { st.page += +el.dataset.val; AHV.app.update(); }, status(el) { const v = el.dataset.val; if (v === 'all') Object.assign(st, { status: 'all', q: '', date: 'all' }); else st.status = st.status === v ? 'all' : v; st.page = 1; AHV.app.update(); },
      clear() { Object.assign(st, { q: '', date: 'all', status: 'all', page: 1 }); AHV.app.update(); },
      csv: AHV.exportCSV, print: () => AHV.print(sel()), invoice: () => AHV.invoice(sel()), goTable: el => AHV.app.go('home', { filter: 'all', table: el.dataset.id }),
      pay() {
        const o = sel(), m = AHV.modal({ label: 'Mark order paid', size: 'sm',
          render: () => `${AHV.head('Mark Paid', `${o.id} • Table ${esc(o.table)}`)}<div class="d-body"><div class="due"><span>Total due</span><strong>${fmt.inr(o.total)}</strong></div>${AHV.methods(o.method)}</div><footer class="d-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button type="button" class="btn success" data-act="ok">${icon('check')}Mark Paid</button></footer>`,
          actions: { ok() { const undo = S.snapshot(), t = S.payOrder(o, m.el.querySelector('[name=method]:checked').value); m.close(); AHV.app.update(); AHV.undoable(t ? `${o.id} paid. ${t.name} is now available` : `${o.id} marked paid`, undo); } } });
      },
      cancel() { const o = sel(); AHV.confirm({ title: `Cancel ${o.id}?`, body: 'The order stays in history as cancelled and leaves the revenue totals.', cta: 'Cancel Order', danger: true, onOk() { const undo = S.snapshot(); S.cancelOrder(o); AHV.app.update(); AHV.undoable(`${o.id} cancelled`, undo); } }); }
    }
  };
})();
