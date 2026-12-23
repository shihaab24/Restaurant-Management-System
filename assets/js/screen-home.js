/* Home: Table Management */
(() => {
  const { store: S, icon, esc, fmt, badge } = AHV;
  const TONE = { Available: 'available', Occupied: 'occupied', Reserved: 'reserved', Billing: 'billing' };
  const st = { filter: 'all', pick: '' };
  let drawer = null;

  // The draft's own table drawings, on theme colours, with chairs that pull out on hover.
  const chair = (side, x, y, w, h, bar) => `<g class="ch ${side}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3.5"/>${bar ? `<line x1="${bar[0]}" y1="${bar[1]}" x2="${bar[2]}" y2="${bar[3]}"/>` : ''}</g>`;
  function drawing(cap) {
    if (cap <= 2) return `<svg viewBox="0 0 88 68" class="plan">${chair('l', 6, 24, 11, 20, [8.6, 28, 8.6, 40])}${chair('r', 71, 24, 11, 20, [79.4, 28, 79.4, 40])}<circle class="top" cx="44" cy="34" r="19"/><circle class="cloth" cx="44" cy="34" r="13"/></svg>`;
    if (cap <= 4) return `<svg viewBox="0 0 92 70" class="plan">${chair('t', 35, 4, 22, 10, [39, 6.5, 53, 6.5])}${chair('b', 35, 56, 22, 10, [39, 63.5, 53, 63.5])}${chair('l', 10, 24, 10, 22, [12.5, 28, 12.5, 42])}${chair('r', 72, 24, 10, 22, [79.5, 28, 79.5, 42])}<rect class="top" x="25" y="18" width="42" height="34" rx="8"/><rect class="cloth" x="31" y="24" width="30" height="22" rx="4"/></svg>`;
    return `<svg viewBox="0 0 116 70" class="plan">${[26, 49, 72].map(x => chair('t', x, 4, 18, 10) + chair('b', x, 56, 18, 10)).join('')}${chair('l', 7, 24, 10, 22)}${chair('r', 99, 24, 10, 22)}<rect class="top" x="21" y="18" width="74" height="34" rx="8"/><rect class="cloth" x="27" y="24" width="62" height="22" rx="4"/></svg>`;
  }

  const card = t => `<div class="card table-card tone-${TONE[t.status]}" role="button" tabindex="0" data-act="openTable" data-id="${t.id}" data-key="${t.id}" data-flip>
    <header><div class="row"><h3>${esc(t.name)}</h3>${t.merged.length ? `<span class="tag" title="Merged tables">${icon('git-merge')}+${t.merged.length}</span>` : ''}${badge(t.status, TONE[t.status], true)}</div>
      <p>${t.capacity} Seats • ${esc(t.waiter)}</p></header>
    <div class="stage" aria-hidden="true">${drawing(t.capacity)}</div>
    <footer><span class="meta">${icon('clock')}${fmt.elapsed(t)}</span><span class="mono money">${fmt.inr(S.tableTotal(t))}</span></footer></div>`;

  function drawerHTML(t) {
    const s = S.s.settings, sub = S.subtotal(t.items), tot = S.tableTotal(t), qty = t.items.reduce((a, i) => a + i.qty, 0);
    const dishes = S.s.menu.filter(m => m.available), none = !t.items.length;
    const names = ['Unassigned', ...new Set([...S.waiters(), t.waiter])].filter((v, i, a) => a.indexOf(v) === i);
    return `${AHV.head(esc(t.name), `${t.capacity} Seats • ${t.status === 'Available' ? 'Ready for guests' : fmt.elapsed(t)}`, badge(t.status, TONE[t.status], true))}
      <div class="d-body">
        <div class="two"><label class="field"><span>Status</span><select data-change="status">${AHV.opts(Object.keys(TONE), t.status)}</select></label>
          <label class="field"><span>Assigned Waiter</span><select data-change="waiter">${AHV.opts([...names.slice(1), names[0]], t.waiter)}</select></label></div>
        ${t.status === 'Reserved' ? `<label class="field" data-key="res"><span>Reservation time</span><input type="time" value="${t.reservedFor}" data-change="time"></label>` : ''}
        ${t.merged.length ? `<div class="note" data-key="merged">${icon('git-merge')}<div><b>Combined Party Order</b><p>Joined with ${esc(t.merged.map(m => m.name).join(', '))}</p></div><button type="button" class="btn small ghost" data-act="unmerge">Unmerge</button></div>` : ''}
        <div class="panel" data-key="add"><span class="label">Add Item to Order</span>${dishes.length ? `<div class="inline"><select aria-label="Dish" data-change="pick">${AHV.opts(dishes.map(m => [m.id, `${m.name} (${fmt.inr(m.price)})`]), dishes.some(m => m.id === st.pick) ? st.pick : dishes[0].id)}</select><button type="button" class="btn primary" data-act="addItem">Add</button></div>` : '<p class="muted">Every dish is sold out.</p>'}
          <button type="button" class="link" data-act="go" data-val="menu">Manage dishes in Menu${icon('arrow-right')}</button></div>
        <section data-key="items"><div class="row between"><h3>Ordered Items</h3><span class="muted">${fmt.plural(qty, 'item')}</span></div>
          <div class="lines">${none ? '<p class="none">No active items on this table yet.</p>' : t.items.map((i, n) => `<div class="line" data-key="${i.id}-${i.price}"><div><b>${esc(i.name)}</b><span class="mono">${fmt.inr(i.price)} each</span></div>
            <div class="qty"><button type="button" class="icon-btn" data-act="qty" data-id="${n}" data-val="-1" aria-label="One less ${esc(i.name)}">${icon('minus')}</button><span class="mono">${i.qty}</span><button type="button" class="icon-btn" data-act="qty" data-id="${n}" data-val="1" aria-label="One more ${esc(i.name)}">${icon('plus')}</button><span class="mono amt">${fmt.inr(i.qty * i.price)}</span></div></div>`).join('')}</div></section>
        <div class="panel sum" data-key="sum"><div><span>Subtotal</span><span class="mono">${fmt.inr(sub)}</span></div><div><span>Tax (${s.taxRate}%)</span><span class="mono">${fmt.inr(tot - sub)}</span></div><div class="grand"><span>Order Total</span><span class="mono">${fmt.inr(tot)}</span></div></div>
        <button type="button" class="link" data-act="go" data-val="orders" data-q="${esc(S.code(t.name))}" data-key="past">Past orders for ${esc(t.name)}${icon('arrow-right')}</button>
      </div>
      <footer class="d-foot grid">
        <button type="button" class="btn primary" data-act="bill"${none ? ' disabled' : ''}>${icon('receipt')}${t.orderId ? 'View Bill' : 'Generate Bill'}</button>
        <button type="button" class="btn ghost" data-act="printBill"${none ? ' disabled' : ''}>${icon('printer')}Print Bill</button>
        <button type="button" class="btn success" data-act="pay"${none ? ' disabled' : ''}>${icon('credit-card')}Complete Payment</button>
        <button type="button" class="btn soft-danger" data-act="remove">${icon('trash-2')}Remove Table</button>
      </footer>`;
  }
  const preview = t => (t.orderId && S.order(t.orderId)) || { id: 'Draft', createdAt: Date.now(), table: S.code(t.name), items: t.items, waiter: t.waiter, taxRate: S.s.settings.taxRate, total: S.tableTotal(t), status: 'Pending', method: 'Card' };

  function openTable(id) {
    const cur = () => S.table(id);
    if (!cur()) return AHV.toast('That table is no longer on the floor', { bad: true });
    if (drawer) drawer.close();
    const up = () => AHV.app.update();
    const h = drawer = AHV.modal({
      kind: 'drawer', label: 'Table order details', render: () => cur() ? drawerHTML(cur()) : '',
      onClose() { if (drawer === h) drawer = null; },
      actions: {
        addItem() { const t = cur(), d = S.dish(h.el.querySelector('[data-change=pick]').value); if (!d) return; S.addItem(t, d); up(); AHV.toast(`Added ${d.short || d.name} to ${t.name}`); },
        qty(el) { S.adjust(cur(), +el.dataset.id, +el.dataset.val); up(); },
        unmerge() { const undo = S.snapshot(); S.unmerge(cur()); up(); AHV.undoable('Tables separated back to floor', undo); },
        bill() {
          const t = cur(); if (t.orderId) return AHV.invoice(S.order(t.orderId), 'Bill');
          AHV.confirm({ title: `Generate Bill for ${t.name}?`, body: `Total due including ${S.s.settings.taxRate}% tax: <b class="mono">${fmt.inr(S.tableTotal(t))}</b>. The bill appears in Order History as pending until it is paid.`, cta: 'Generate Bill',
            onOk() { const o = S.issueBill(cur()); up(); AHV.toast(`Bill ${o.id} is ready for ${t.name}`, { action: 'View', onAction: () => AHV.invoice(o, 'Bill') }); } });
        },
        printBill() { AHV.print(preview(cur())); },
        pay() {
          const t = cur();
          const m = AHV.modal({
            label: 'Complete payment', size: 'sm',
            render: () => `${AHV.head('Complete Payment', `${esc(t.name)} • ${fmt.plural(t.items.reduce((a, i) => a + i.qty, 0), 'item')}`)}<div class="d-body"><div class="due"><span>Total due</span><strong>${fmt.inr(S.tableTotal(t))}</strong></div>${AHV.methods('Card')}</div>
              <footer class="d-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button type="button" class="btn success" data-act="ok">${icon('check')}Complete Payment</button></footer>`,
            actions: { ok() { const o = S.settle(cur(), m.el.querySelector('[name=method]:checked').value); m.close(); h.close(); up(); AHV.toast(`${o.id} paid. ${t.name} is now available`, { action: 'View order', onAction: () => AHV.app.go('orders', { order: o.id }) }); } }
          });
        },
        remove() {
          const t = cur();
          AHV.confirm({ title: `Remove ${t.name}?`, body: `<b>${esc(t.name)}</b> will be taken off the floor plan.${t.items.length ? ' Its open order will be cleared.' : ''}`, cta: 'Remove Table', danger: true,
            onOk() { const undo = S.snapshot(); h.close(); S.removeTable(cur()); up(); AHV.undoable(`${t.name} removed`, undo); } });
        }
      }
    });
    h.changes = {
      status(el) { const why = S.setStatus(cur(), el.value); if (why) { el.value = cur().status; AHV.toast(why, { bad: true }); } up(); },
      waiter(el) { const t = cur(); t.waiter = el.value; S.touchOrder(t); S.save(); up(); AHV.toast(el.value === 'Unassigned' ? `${t.name} is unassigned` : `${el.value} now serves ${t.name}`); },
      time(el) { if (!el.value) return; cur().reservedFor = el.value; S.save(); up(); },
      pick(el) { st.pick = el.value; }
    };
  }

  function addTable() {
    const next = Math.max(0, ...S.s.tables.flatMap(t => [t.name, ...t.merged.map(m => m.name)]).map(n => +(/^Table (\d+)$/.exec(n) || [])[1] || 0)) + 1;
    const h = AHV.modal({
      label: 'Add new table',
      render: () => `<form data-submit="save" novalidate>${AHV.head('Add New Table', 'Add a dining table to the active floor layout.')}<div class="d-body">
        <label class="field"><span>Table Number</span><input name="name" required maxlength="24" value="Table ${String(next).padStart(2, '0')}" placeholder="e.g. Table 11"><em class="err"></em></label>
        <label class="field"><span>Seating Capacity</span><input name="cap" type="number" min="1" max="20" value="4" required><em class="err"></em></label>
        <label class="field"><span>Assigned Waiter</span><select name="waiter">${AHV.opts([...S.waiters(), 'Unassigned'], 'Unassigned')}</select></label></div>
        <footer class="d-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary">Create Table</button></footer></form>`,
      actions: {
        save(f) {
          let name = f.elements.name.value.trim(); if (/^\d+$/.test(name)) name = 'Table ' + name.padStart(2, '0');
          const cap = +f.elements.cap.value, all = S.s.tables.flatMap(t => [t.name, ...t.merged.map(m => m.name)]);
          if (!AHV.app.check(f, { name: !name ? 'Enter a table number' : all.some(n => n.toLowerCase() === name.toLowerCase()) ? `${name} is already on the floor` : '', cap: Number.isInteger(cap) && cap >= 1 && cap <= 20 ? '' : 'Choose 1 to 20 seats' })) return;
          S.s.tables.push({ id: S.uid('t'), name, capacity: cap, status: 'Available', waiter: f.elements.waiter.value, since: null, reservedFor: '', items: [], merged: [], orderId: null });
          S.save(); st.filter = 'all'; h.close(); AHV.app.update(); AHV.toast(`${name} added to floor`);
        }
      }
    });
  }

  function mergeTables() {
    if (S.s.tables.length < 2) return AHV.toast('Add another table before merging', { bad: true });
    const h = AHV.modal({
      label: 'Merge tables',
      render: () => `<form data-submit="save">${AHV.head('Merge Tables', 'Select two or more tables to combine into one shared order.')}<div class="d-body">
        <div class="picks">${S.s.tables.map(t => `<label class="pick"><input type="checkbox" name="t" value="${t.id}" data-change="count"><span><b>${esc(t.name)}</b><small>${t.capacity} Seats • ${t.status}</small></span></label>`).join('')}</div><p class="hint" aria-live="polite">The first table you select keeps the order.</p></div>
        <footer class="d-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary" disabled>Confirm Merge</button></footer></form>`,
      actions: { save() { if (sel.length < 2) return; const undo = S.snapshot(), m = S.merge(sel); st.filter = 'all'; h.close(); AHV.app.update(); AHV.undoable(`Merged ${sel.length} tables into ${m.name}`, undo); } }
    });
    let sel = [];
    h.changes = { count(el) {
      sel = el.checked ? [...sel, el.value] : sel.filter(v => v !== el.value);
      const seats = sel.reduce((a, id) => a + S.table(id).capacity, 0);
      h.el.querySelector('.hint').textContent = !sel.length ? 'The first table you select keeps the order.' : sel.length === 1 ? `${S.table(sel[0]).name} keeps the order. Select at least one more.` : `${sel.length} tables, ${seats} seats, combined into ${S.table(sel[0]).name}.`;
      h.el.querySelector('button.primary').disabled = sel.length < 2;
    } };
  }

  AHV.screens.home = {
    title: 'Table Management', sub: 'Monitor live floor occupancy, merge parties, and settle bills.', st,
    enter(p) { if (p.filter) st.filter = p.filter; if (p.table) openTable(p.table); if (p.do === 'add') addTable(); if (p.do === 'merge') mergeTables(); },
    render() {
      const n = s => S.s.tables.filter(t => t.status === s).length, list = S.s.tables.filter(t => st.filter === 'all' || t.status === st.filter);
      return `<section class="stats four" aria-label="Floor status summary">${[['Available', 'check-circle-2'], ['Occupied', 'users'], ['Reserved', 'calendar-clock'], ['Billing', 'receipt']].map(([s, ic]) => AHV.stat({ label: s, value: n(s), ic, tone: TONE[s], act: 'filter', val: s, on: st.filter === s })).join('')}</section>
        <section class="toolbar"><div class="pills" role="group" aria-label="Filter tables by status">${['all', ...Object.keys(TONE)].map(f => `<button type="button" class="pill" data-act="filter" data-val="${f}" aria-pressed="${st.filter === f}">${f === 'all' ? 'All Tables' : f}</button>`).join('')}</div>
          <div class="acts"><button type="button" class="btn oat" data-act="merge">${icon('git-merge')}Merge Tables</button><button type="button" class="btn primary" data-act="add">${icon('plus')}Add Table</button></div></section>
        <section class="grid tables" aria-label="Restaurant floor tables">${list.length ? list.map(card).join('') : AHV.empty('layout-grid', 'No tables match this filter', 'Try switching to All Tables or add a new table to the floor plan.', '<button type="button" class="btn ghost" data-act="filter" data-val="all">Show All Tables</button>')}</section>`;
    },
    actions: {
      filter(el) { const v = el.dataset.val; st.filter = el.classList.contains('stat') && st.filter === v ? 'all' : v; AHV.app.update(); },
      openTable: el => openTable(el.dataset.id), add: addTable, merge: mergeTables
    }
  };
})();
