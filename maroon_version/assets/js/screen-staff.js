/* Staff Management */
(() => {
  const { store: S, icon, esc, fmt, badge } = AHV;
  const st = { q: '', role: 'all', status: 'all' };
  const card = p => {
    const mine = S.s.tables.filter(t => t.waiter === p.name);
    return `<article class="card person${p.active ? '' : ' off'}" data-key="${p.id}" data-flip><header><span class="avatar">${esc(fmt.initials(p.name))}</span><div><h2>${esc(p.name)}</h2>${badge(p.role, p.role === 'Cashier' ? 'oat' : 'pine')}</div>${badge(p.active ? 'Active' : 'Inactive', p.active ? 'available' : 'occupied')}</header>
      <div class="contact"><a href="mailto:${esc(p.email)}">${icon('mail')}<span>${esc(p.email)}</span></a><a class="mono" href="tel:${esc(p.phone.replace(/\s/g, ''))}">${icon('phone')}<span>${esc(p.phone)}</span></a></div>
      <div class="serving">${p.role === 'Cashier' ? '<span class="muted">Billing desk</span>' : mine.length ? `<span class="muted">Serving</span>${mine.map(t => `<button type="button" class="tag" data-act="table" data-id="${t.id}" aria-label="Open ${esc(t.name)}">${esc(S.code(t.name))}</button>`).join('')}` : '<span class="muted">No tables assigned</span>'}</div>
      <footer>${AHV.sw(p.active, 'toggle', p.id, p.active ? 'Active' : 'Suspended', `${p.name} active`)}<div class="acts"><button type="button" class="icon-btn" data-act="edit" data-id="${p.id}" aria-label="Edit ${esc(p.name)}">${icon('pencil')}</button><button type="button" class="icon-btn del" data-act="del" data-id="${p.id}" aria-label="Delete ${esc(p.name)}">${icon('trash-2')}</button></div></footer></article>`;
  };

  function edit(id, preset) {
    const p = id ? S.person(id) : null;
    const h = AHV.modal({
      label: p ? 'Edit staff member' : 'Add staff member',
      render: () => `<form data-submit="save" novalidate>${AHV.head(p ? 'Edit Staff Member' : `Add ${preset || 'Staff'}`)}<div class="d-body">
        <label class="field"><span>Full Name</span><input name="name" maxlength="50" value="${esc(p ? p.name : '')}" autocomplete="off"><em class="err"></em></label>
        <label class="field"><span>Email Address</span><input name="email" type="email" value="${esc(p ? p.email : '')}" autocomplete="off"><em class="err"></em></label>
        <div class="two"><label class="field"><span>Phone Number</span><input class="mono" name="phone" type="tel" value="${esc(p ? p.phone : '')}" placeholder="+91" autocomplete="off"><em class="err"></em></label><label class="field"><span>Role</span><select name="role">${AHV.opts(['Waiter', 'Cashier'], p ? p.role : preset || 'Waiter')}</select></label></div></div>
        <footer class="d-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary">Save Staff</button></footer></form>`,
      actions: {
        save(f) {
          const v = n => f.elements[n].value.trim(), d = { name: v('name'), email: v('email'), phone: v('phone'), role: v('role') };
          const other = S.s.staff.filter(x => x.id !== id);
          if (!AHV.app.check(f, {
            name: !d.name ? 'Enter a full name' : other.some(x => x.name.toLowerCase() === d.name.toLowerCase()) ? 'Someone with this name already exists' : '',
            email: /^\S+@\S+\.\S+$/.test(d.email) ? '' : 'Enter a valid email address', phone: d.phone.replace(/\D/g, '').length >= 10 ? '' : 'Enter at least 10 digits'
          })) return;
          if (p) { const cur = S.person(id); S.s.tables.forEach(t => { if (t.waiter === cur.name) t.waiter = d.role === 'Waiter' ? d.name : 'Unassigned'; }); Object.assign(cur, d); }
          else { S.s.staff.unshift({ id: S.uid('s'), ...d, active: true }); Object.assign(st, { q: '', role: 'all', status: 'all' }); }
          S.save(); h.close(); AHV.app.update(); AHV.toast(p ? `Updated ${d.name}` : `Added ${d.name} (${d.role})`);
        }
      }
    });
  }

  AHV.screens.staff = {
    title: 'Staff Management', sub: 'Manage floor waiters, billing cashiers, and active shift credentials.', st,
    badge: () => `<span class="badge oat">${icon('shield-check')}Admin Access Only</span>`,
    enter(p) { if (p.q != null) Object.assign(st, { q: p.q, role: 'all', status: 'all' }); if (p.do) edit(null, p.do); },
    render() {
      const q = st.q.trim().toLowerCase(), a = S.s.staff, n = f => a.filter(f).length;
      const list = a.filter(p => (st.role === 'all' || p.role === st.role) && (st.status === 'all' || p.active === (st.status === 'Active')) && (!q || `${p.name} ${p.email} ${p.phone}`.toLowerCase().includes(q)));
      const on = v => v === 'Active' ? st.status === 'Active' : st.role === v;
      return `<section class="stats four">${[['Total Staff', a.length, 'users', 'oat', 'all'], ['Active Staff', n(p => p.active), 'user-check', 'available', 'Active'], ['Cashiers', n(p => p.role === 'Cashier'), 'credit-card', 'oat', 'Cashier'], ['Waiters', n(p => p.role === 'Waiter'), 'concierge-bell', 'pine', 'Waiter']].map(([label, value, ic, tone, val]) => AHV.stat({ label, value, ic, tone, act: 'stat', val, on: val !== 'all' && on(val) })).join('')}</section>
        <section class="card filters"><label class="search">${icon('search')}<input type="search" data-input="q" value="${esc(st.q)}" placeholder="Search by name, email, or phone..." aria-label="Search staff"></label>
          <select data-change="role" aria-label="Filter by role">${AHV.opts([['all', 'All Roles'], ['Waiter', 'Waiters'], ['Cashier', 'Cashiers']], st.role)}</select><select data-change="status" aria-label="Filter by status">${AHV.opts([['all', 'All Statuses'], 'Active', 'Inactive'], st.status)}</select>
          <button type="button" class="btn oat" data-act="add" data-val="Cashier">${icon('user-plus')}Add Cashier</button><button type="button" class="btn primary" data-act="add" data-val="Waiter">${icon('user-plus')}Add Waiter</button></section>
        <section class="grid people">${list.length ? list.map(card).join('') : AHV.empty('users', 'No staff match your filters', 'Clear the search or add a new team member.', '<button type="button" class="btn ghost" data-act="stat" data-val="all">Clear Filters</button>')}</section>`;
    },
    actions: {
      add: el => edit(null, el.dataset.val), edit: el => edit(el.dataset.id), table: el => AHV.app.go('home', { filter: 'all', table: el.dataset.id }),
      stat(el) { const v = el.dataset.val; if (v === 'all') Object.assign(st, { q: '', role: 'all', status: 'all' }); else if (v === 'Active') st.status = st.status === v ? 'all' : v; else st.role = st.role === v ? 'all' : v; AHV.app.update(); },
      toggle(el) { const undo = S.snapshot(), p = S.person(el.dataset.id); p.active = !p.active; const n = p.active ? 0 : S.unassign(p.name); S.save(); AHV.app.update(); n ? AHV.undoable(`${p.name} suspended. ${fmt.plural(n, 'table')} now unassigned`, undo) : AHV.toast(`${p.name} ${p.active ? 'activated' : 'suspended'}`); },
      del(el) { const p = S.person(el.dataset.id); AHV.confirm({ title: 'Remove Staff Account?', body: `Remove <b>${esc(p.name)}</b> (${p.role}) from AHVANAM? Their tables become unassigned.`, cta: 'Delete', danger: true, onOk() { const undo = S.snapshot(); S.unassign(p.name); S.s.staff = S.s.staff.filter(x => x.id !== p.id); S.save(); AHV.app.update(); AHV.undoable(`Removed ${p.name}`, undo); } }); }
    }
  };
})();
