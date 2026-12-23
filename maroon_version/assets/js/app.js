/* AHVANAM shell: navigation, header, alerts, quick search. One shell, so moving between screens never reloads the page. */
(() => {
  const { store: S, icon, esc, fmt } = AHV;
  const base = AHV.base, SC = AHV.screens;
  const ROUTES = {
    home: ['Home', 'layout-grid', 'home_table_management/code.html'], menu: ['Menu', 'utensils-crossed', 'menu_management/code.html'], orders: ['Order History', 'receipt-text', 'order_history/code.html'],
    stats: ['Statistics', 'bar-chart-3', 'statistics_analytics/code.html'], staff: ['Staff Management', 'users', 'staff_management/code.html'], settings: ['Settings', 'settings', 'settings/code.html']
  };
  const web = location.protocol.startsWith('http');
  const href = r => base + ROUTES[r][2];
  const fromURL = () => { const h = location.hash.slice(1); if (ROUTES[h]) return h; const p = location.pathname; return Object.keys(ROUTES).find(r => p.includes('/' + ROUTES[r][2].split('/')[0] + '/')) || 'home'; };
  const $ = id => document.getElementById(id);
  const link = r => `<a href="${href(r)}" data-nav="${r}">${icon(ROUTES[r][1])}<span>${ROUTES[r][0]}</span></a>`;

  // Kolam: the threshold drawing that welcomes guests. "Ahvanam" means invitation.
  const petals = (n, r, w) => Array.from({ length: n }, (_, i) => `<path transform="rotate(${360 / n * i} 150 150)" d="M150 150C${150 - w} ${150 - r * .55} ${150 - w * .6} ${150 - r * .85} 150 ${150 - r}C${150 + w * .6} ${150 - r * .85} ${150 + w} ${150 - r * .55} 150 150Z"/>`).join('');
  const dots = (n, r) => Array.from({ length: n }, (_, i) => { const a = Math.PI * 2 * (i + .5) / n; return `<circle class="d" cx="${(150 + r * Math.sin(a)).toFixed(1)}" cy="${(150 - r * Math.cos(a)).toFixed(1)}" r="2"/>`; }).join('');
  const kolam = `<svg class="kolam" viewBox="0 0 300 300" aria-hidden="true">${petals(16, 142, 30)}${petals(8, 96, 34)}${petals(8, 52, 18)}${dots(16, 118)}${dots(8, 78)}<circle cx="150" cy="150" r="10"/></svg>`;

  $('app').innerHTML = `<a class="skip" href="#view">Skip to content</a><div class="scrim" id="scrim"></div>
    <aside class="side" id="side">${kolam}<div class="brand"><span>${icon('utensils')}</span><div><b>AHVANAM</b><small>Hospitality Suite</small></div><button type="button" class="icon-btn" data-act="nav" data-val="0" aria-label="Close navigation">${icon('x')}</button></div>
      <nav aria-label="Primary" id="nav"><i class="glide" id="glide"></i>${['home', 'menu', 'orders', 'stats', 'staff'].map(link).join('')}</nav>
      <div class="side-foot"><button type="button" class="service" id="service" data-act="service"></button>${link('settings')}</div></aside>
    <div class="main"><header class="bar" id="bar"></header><main id="view" tabindex="-1"></main></div>`;
  const view = $('view'), bar = $('bar'), side = $('side');
  let pop = '';

  function header() {
    const s = SC[app.route], al = S.alerts(), n = al.filter(a => a.unread).length, eve = document.documentElement.dataset.theme === 'evening';
    return `<div class="bar-l"><button type="button" class="icon-btn burger" data-act="nav" data-val="1" aria-label="Open navigation">${icon('menu')}</button><div data-key="t-${app.route}" class="ttl"><div class="row"><h1>${esc(s.title)}</h1>${s.badge ? s.badge() : ''}</div><p>${s.sub}</p></div></div>
      <div class="bar-r">${s.header ? s.header() : ''}<button type="button" class="icon-btn" data-key="s" data-act="search" aria-label="Search everything" title="Search (⌘K or Ctrl K)">${icon('search')}</button><button type="button" class="icon-btn" data-key="th" data-act="flip" aria-label="Switch to ${eve ? 'Day' : 'Evening'} theme" title="${eve ? 'Day' : 'Evening'} theme">${icon(eve ? 'sun' : 'moon')}</button>
      <div class="pop-w" data-key="n"><button type="button" class="icon-btn" data-act="pop" data-val="alerts" aria-expanded="${pop === 'alerts'}" aria-label="Notifications${n ? `, ${n} new` : ''}">${icon('bell')}${n ? '<i class="ping"></i>' : ''}</button>
        ${pop === 'alerts' ? `<div class="pop alerts"><header><b>Alerts</b>${n ? `<button type="button" class="link" data-act="readAll">Mark ${n} as read</button>` : '<span class="muted">All read</span>'}</header>${al.length ? `<ul>${al.map(a => `<li data-key="${a.id}"><button type="button" data-act="alert" data-id="${a.id}"${a.unread ? ' class="new"' : ''}><span class="chip ${a.tone}">${icon(a.icon)}</span><span><b>${esc(a.title)}</b><small>${esc(a.sub)}</small></span></button></li>`).join('')}</ul>` : '<p class="none">Nothing needs your attention.</p>'}</div>` : ''}</div>
      ${app.route === 'home' ? `<button type="button" class="icon-btn gear" data-key="g" data-act="go" data-val="settings" aria-label="Settings">${icon('settings')}</button>` : ''}
      <div class="pop-w me" data-key="p"><button type="button" class="profile" data-act="pop" data-val="me" aria-expanded="${pop === 'me'}" aria-label="Vikramaditya Rao, Administrator"><img src="${base}assets/img/admin.jpg" alt="" width="36" height="36"><span><b>Vikramaditya Rao</b><small>Administrator</small></span>${icon('chevron-down')}</button>
        ${pop === 'me' ? `<div class="pop menu">${[['home', 'layout-grid', 'Floor Plan'], ['staff', 'users', 'Staff Accounts'], ['stats', 'bar-chart-3', 'Revenue Analytics'], ['orders', 'receipt-text', 'Order Ledger'], ['settings', 'settings', 'Settings']].map(([r, ic, l]) => `<a href="${href(r)}" data-nav="${r}">${icon(ic)}${l}</a>`).join('')}</div>` : ''}</div></div>`;
  }
  function service() {
    const t = S.s.tables, busy = t.filter(x => x.status === 'Occupied' || x.status === 'Billing').length, s = S.s.settings;
    return `<span class="row between"><b>${esc(s.service)}</b><span class="live"><i></i>Live</span></span><small>${esc(s.area)}</small><span class="meter"><i style="transform:scaleX(${t.length ? busy / t.length : 0})"></i></span><small>${busy} of ${fmt.plural(t.length, 'table')} seated</small>`;
  }
  function glide() {
    const a = side.querySelector(`a[data-nav="${app.route}"]`), g = $('glide'), inNav = $('nav').contains(a);
    side.querySelectorAll('a[data-nav]').forEach(x => x === a ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
    g.style.opacity = inNav ? 1 : 0; if (inNav) g.style.transform = `translateY(${a.offsetTop}px)`;
  }

  const app = AHV.app = {
    route: null,
    update() { AHV.morph(view, SC[app.route].render()); AHV.open.forEach(h => h.refreshable !== false && h.el.classList.contains('drawer') && h.refresh()); app.chrome(); done(); },
    chrome() { AHV.morph(bar, header()); AHV.morph($('service'), service()); },
    go(r, params = {}, how = 'push') {
      if (!SC[r]) r = 'home';
      const swap = r !== app.route; AHV.closeAll(); AHV.hideTip(); pop = ''; app.nav(false);
      if (how === 'push' && swap) { if (web) history.pushState({ r }, '', href(r)); else history.pushState({ r }, '', '#' + r); }
      app.route = r;
      document.title = `${r === 'home' ? 'Home: ' : ''}${SC[r].title} | AHVANAM`;
      const s = SC[r], openers = {}; // filters first, then draw, then any panel the link asked for
      const { table, do: act, ...rest } = params; if (table) openers.table = table; if (act) openers.do = act;
      if (s.enter) s.enter(rest);
      if (swap) { view.classList.remove('enter'); view.innerHTML = s.render(); void view.offsetWidth; view.classList.add('enter'); scrollTo(0, 0); clearTimeout(app._e); app._e = setTimeout(() => view.classList.remove('enter'), 900); if (how !== 'init') view.focus({ preventScroll: true }); }
      else AHV.morph(view, s.render());
      app.chrome(); glide(); done();
      if (s.enter && (openers.table || openers.do)) s.enter(openers);
    },
    nav(on) { side.classList.toggle('open', on); $('scrim').classList.toggle('on', on); },
    look() {
      const s = S.s.settings, eve = s.theme === 'evening' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme = eve ? 'evening' : 'day'; document.documentElement.dataset.motion = s.motion ? 'on' : 'off';
    },
    theme(v) {
      S.s.settings.theme = v; S.save(); const run = () => { app.look(); app.update(); };
      if (document.startViewTransition && !AHV.still() && !document.hidden && !AHV.open.length) { const t = document.startViewTransition(run); t.ready.catch(() => {}); t.finished.catch(() => {}); let on = false; t.updateCallbackDone.then(() => { on = true; }, () => {}); setTimeout(() => { if (!on) { app.look(); t.skipTransition(); } }, 200); } else run();
    },
    check(f, errs) { // inline messages beside each field; true when everything is fine
      let first;
      for (const [n, msg] of Object.entries(errs)) { const i = f.elements[n], e = i.closest('.field').querySelector('.err'); e.textContent = msg; i.toggleAttribute('aria-invalid', !!msg); if (msg) i.setAttribute('aria-invalid', 'true'); if (msg && !first) first = i; }
      if (first) first.focus(); return !first;
    }
  };
  function done() { AHV.counts(view); const s = SC[app.route]; s.after && s.after(view); }

  /* ---------- quick search ---------- */
  function search() {
    let q = '', at = 0, hits = [];
    const find = () => {
      const k = q.trim().toLowerCase(), has = s => s.toLowerCase().includes(k), out = [];
      const add = (group, list) => list.forEach(x => out.push({ group, ...x }));
      add('Screens', Object.keys(ROUTES).filter(r => !k || has(ROUTES[r][0] + ' ' + SC[r].title)).map(r => ({ ic: ROUTES[r][1], t: ROUTES[r][0], go: () => app.go(r) })));
      add('Actions', [['plus', 'Add Table', 'home', { do: 'add' }], ['git-merge', 'Merge Tables', 'home', { do: 'merge' }], ['utensils', 'Add New Dish', 'menu', { do: 'add' }], ['user-plus', 'Add Waiter', 'staff', { do: 'Waiter' }], ['user-plus', 'Add Cashier', 'staff', { do: 'Cashier' }]].filter(a => !k || has(a[1])).map(([ic, t, r, p]) => ({ ic, t, go: () => app.go(r, p) })));
      if (k) {
        add('Tables', S.s.tables.filter(t => has(`${t.name} ${S.code(t.name)} ${t.waiter} ${t.status}`)).slice(0, 4).map(t => ({ ic: 'layout-grid', t: t.name, s: `${t.status} • ${t.waiter}`, go: () => app.go('home', { filter: 'all', table: t.id }) })));
        add('Dishes', S.s.menu.filter(d => has(d.name + ' ' + d.category)).slice(0, 4).map(d => ({ ic: 'utensils-crossed', t: d.name, s: fmt.inr(d.price), go: () => app.go('menu', { q: d.name }) })));
        add('Orders', S.s.orders.filter(o => has(o.id)).slice(0, 4).map(o => ({ ic: 'receipt-text', t: o.id, s: `${o.table} • ${fmt.inr(o.total)} • ${o.status}`, go: () => app.go('orders', { order: o.id }) })));
        add('Staff', S.s.staff.filter(p => has(p.name + ' ' + p.role)).slice(0, 4).map(p => ({ ic: 'users', t: p.name, s: p.role, go: () => app.go('staff', { q: p.name }) })));
      }
      return out;
    };
    const list = () => { hits = find(); at = Math.max(0, Math.min(at, hits.length - 1)); let g = ''; return hits.length ? hits.map((h, i) => `${h.group !== g ? `<li class="eyebrow" role="presentation">${g = h.group}</li>` : ''}<li role="option" id="hit${i}" aria-selected="${i === at}" data-act="hit" data-val="${i}">${icon(h.ic)}<b>${esc(h.t)}</b><small>${esc(h.s || '')}</small></li>`).join('') : `<li class="none">Nothing found for “${esc(q)}”.</li>`; };
    const h = AHV.modal({ kind: 'modal palette', label: 'Search everything', render: () => `<label class="search">${icon('search')}<input type="text" role="combobox" aria-expanded="true" aria-controls="hits" aria-label="Search everything" placeholder="Search tables, dishes, orders, staff..." autocomplete="off" spellcheck="false"></label><ul id="hits" role="listbox"></ul>`, actions: { hit(el) { hits[+el.dataset.val].go(); } } });
    const inp = h.el.querySelector('input'), ul = h.el.querySelector('ul');
    const paint = () => { ul.innerHTML = list(); inp.setAttribute('aria-activedescendant', 'hit' + at); const on = ul.querySelector('[aria-selected=true]'); on && on.scrollIntoView({ block: 'nearest' }); };
    inp.oninput = () => { q = inp.value; at = 0; paint(); };
    inp.onkeydown = e => { if (e.isComposing) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) at = (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; paint(); } if (e.key === 'Enter') { e.preventDefault(); hits[at] && hits[at].go(); } };
    paint(); inp.focus();
  }

  /* ---------- events ---------- */
  const globals = {
    nav: el => app.nav(el.dataset.val === '1'), search, flip: () => app.theme(document.documentElement.dataset.theme === 'evening' ? 'day' : 'evening'),
    pop(el) { pop = pop === el.dataset.val ? '' : el.dataset.val; app.chrome(); },
    readAll() { S.s.read = S.alerts().map(a => a.id); S.save(); app.chrome(); },
    alert(el) { const a = S.alerts().find(x => x.id === el.dataset.id); if (!a) return app.chrome(); if (a.unread) { S.s.read.push(a.id); S.s.read = S.s.read.slice(-200); S.save(); } app.go(a.route, { filter: 'all', ...a.params }); },
    service: () => app.go('home', { filter: 'Occupied' }),
    go: el => app.go(el.dataset.val, el.dataset.q ? { q: el.dataset.q } : {})
  };
  const handler = (el, name, kind = 'actions') => { const d = el.closest('dialog'); return (d && d._h && d._h[kind] && d._h[kind][name]) || (kind === 'actions' && ((!d && SC[app.route].actions[name]) || globals[name])); };
  const fire = (el, e) => { if (el.disabled) return; const f = handler(el, el.dataset.act); if (f) f(el, e); };

  document.addEventListener('click', e => {
    const n = e.target.closest('[data-nav]');
    if (n) { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); return app.go(n.dataset.nav); }
    const el = e.target.closest('[data-act]');
    if (pop && !e.target.closest('.pop-w')) { pop = ''; app.chrome(); }
    if (el) fire(el, e);
  });
  $('scrim').onclick = () => app.nav(false);
  document.addEventListener('submit', e => { const f = e.target.closest('[data-submit]'); if (!f) return; e.preventDefault(); const h = handler(f, f.dataset.submit); h && h(f); });
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-change]'); if (!el) return; const k = el.dataset.change, d = handler(el, k, 'changes');
    if (d) return d(el); if (el.closest('dialog')) return;
    const s = SC[app.route]; s.st[k] = el.value; s.changed && s.changed(); app.update();
  });
  document.addEventListener('input', e => { const el = e.target.closest('[data-input]'); if (el) { const s = SC[app.route]; s.st[el.dataset.input] = el.value; s.changed && s.changed(); app.update(); } else if (e.target.getAttribute('aria-invalid')) { e.target.removeAttribute('aria-invalid'); const x = e.target.closest('.field'); if (x) x.querySelector('.err').textContent = ''; } });
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!AHV.open.length) search(); return; }
    if (e.key === 'Escape') { AHV.hideTip(); if (pop) { const b = bar.querySelector('[aria-expanded=true]'); pop = ''; app.chrome(); b && b.focus(); } app.nav(false); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-act]:not(button)')) { e.preventDefault(); fire(e.target, e); }
  });
  addEventListener('popstate', () => { const r = fromURL(); if (r !== app.route) app.go(r, {}, 'pop'); });
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (ROUTES[h] && h !== app.route) app.go(h, {}, 'pop'); });
  addEventListener('storage', e => { if (e.key === S.KEY && !AHV.open.length) { S.reload(); app.look(); app.update(); } });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S.s.settings.theme === 'auto') app.theme('auto'); });
  setInterval(() => { if (app.route === 'home' && !document.hidden) app.update(); }, 60000);

  app.look(); S.save(); app.go(fromURL(), {}, 'init');
  requestAnimationFrame(() => document.documentElement.classList.add('ready'));
})();
