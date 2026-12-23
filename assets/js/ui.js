/* AHVANAM UI kit: formatting, smooth DOM updates, dialogs, toasts, tooltips. */
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  AHV.esc = esc;
  const { icon } = AHV;

  AHV.fmt = {
    inr: v => '₹' + Math.round(v).toLocaleString('en-IN'),
    short: v => v >= 1e5 ? '₹' + +(v / 1e5).toFixed(1) + 'L' : v >= 1000 ? '₹' + +(v / 1000).toFixed(1) + 'K' : '₹' + v,
    elapsedMs(ms) { const m = Math.floor(ms / 60000); return m < 1 ? 'Just now' : m < 60 ? m + 'm' : m < 1440 ? `${Math.floor(m / 60)}h ${m % 60}m` : Math.floor(m / 1440) + 'd'; },
    elapsed(t) { return t.status === 'Reserved' ? AHV.fmt.clock(t.reservedFor) : t.since ? AHV.fmt.elapsedMs(Date.now() - t.since) : '—'; },
    clock(hm) { if (!hm) return '—'; const [h, m] = hm.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; },
    when: ts => new Date(ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    full: ts => new Date(ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }),
    initials: n => n.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase(),
    plural: (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
  };

  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
  AHV.still = still;
  const EASE = 'cubic-bezier(.2,0,0,1)';

  /* ---------- morph: update only what changed, so focus, photos and transitions survive ---------- */
  const sameNode = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && !(a.dataset && a.dataset.key);
  function kids(from, to) {
    const keyed = new Map();
    for (const c of from.children) if (c.dataset.key) keyed.set(c.dataset.key, c);
    let cur = from.firstChild;
    for (const n of [...to.childNodes]) {
      const k = n.nodeType === 1 && n.dataset.key;
      let m = null;
      if (k) { m = keyed.get(k) || null; keyed.delete(k); } else if (cur && sameNode(cur, n)) m = cur;
      if (m) {
        if (m === cur) cur = cur.nextSibling; else from.insertBefore(m, cur);
        if (m.nodeType === 1) node(m, n); else if (m.nodeValue !== n.nodeValue) m.nodeValue = n.nodeValue;
      } else from.insertBefore(n, cur);
    }
    while (cur) { const x = cur.nextSibling; cur.remove(); cur = x; }
  }
  function node(from, to) {
    for (const a of [...from.attributes]) if (!to.hasAttribute(a.name)) from.removeAttribute(a.name);
    for (const a of to.attributes) if (from.getAttribute(a.name) !== a.value) from.setAttribute(a.name, a.value);
    if (!to.hasAttribute('data-own')) kids(from, to);
    if (from.nodeName === 'SELECT') { const o = from.querySelector('option[selected]'); if (o && from.value !== o.value) from.value = o.value; }
    if (from.nodeName === 'INPUT' && to.hasAttribute('value') && from.value !== to.getAttribute('value') && document.activeElement !== from) from.value = to.getAttribute('value');
  }
  AHV.morph = (el, html) => {
    const t = document.createElement(el.nodeName); t.innerHTML = html;
    const before = new Map();
    if (!still()) el.querySelectorAll('[data-flip]').forEach(n => before.set(n.dataset.key, n.getBoundingClientRect()));
    kids(el, t);
    if (!still()) el.querySelectorAll('[data-flip]').forEach(n => {
      const a = before.get(n.dataset.key), b = n.getBoundingClientRect();
      if (!a) n.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE });
      else if (Math.abs(a.left - b.left) > 1 || Math.abs(a.top - b.top) > 1) n.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: 'none' }], { duration: 320, easing: EASE });
    });
  };

  /* ---------- counting numerals ---------- */
  AHV.counts = root => root.querySelectorAll('[data-count]').forEach(el => {
    const to = +el.dataset.count, from = el._n ?? 0; el._n = to;
    if (from === to || still() || document.hidden) return;
    const f = el.dataset.money != null ? AHV.fmt.inr : v => Math.round(v).toLocaleString('en-IN');
    const t0 = performance.now(), run = el._run = {};
    const step = t => { if (el._run !== run) return; const p = Math.max(0, Math.min(1, (t - t0) / 650)), e = 1 - Math.pow(1 - p, 4); el.textContent = f(from + (to - from) * e); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });

  /* ---------- dialogs and drawers ---------- */
  const open = AHV.open = [];
  AHV.modal = ({ render, kind = 'modal', size = '', label, actions = {}, onClose, alert }) => {
    const d = document.createElement('dialog');
    d.className = `${kind} ${size}`; d.setAttribute('aria-label', label);
    if (alert) d.setAttribute('role', 'alertdialog');
    d.innerHTML = render();
    const h = {
      el: d, actions,
      refresh() { AHV.morph(d, render()); },
      close() {
        if (h.done) return; h.done = true;
        open.splice(open.indexOf(h), 1); hostToTop(); onClose && onClose();
        const end = () => { d.close(); d.remove(); };
        if (still() || document.hidden) return end();
        d.classList.add('closing'); setTimeout(end, 150);
      }
    };
    actions.close = actions.close || (() => h.close());
    d.addEventListener('cancel', e => { if (e.target !== d) return; e.preventDefault(); h.close(); });
    d.addEventListener('pointerdown', e => { d._down = e.target === d; });
    d.addEventListener('click', e => { if (e.target === d && d._down) h.close(); });
    d._h = h;
    document.body.append(d); d.showModal(); open.push(h); hostToTop();
    return h;
  };
  AHV.closeAll = () => [...open].forEach(h => h.close());

  AHV.head = (title, sub, extra = '') => `<header class="d-head"><div><div class="d-title"><h2>${title}</h2>${extra}</div>${sub ? `<p>${sub}</p>` : ''}</div>
    <button type="button" class="icon-btn quiet" data-act="close" aria-label="Close">${icon('x')}</button></header>`;

  AHV.confirm = ({ title, body, cta, danger, onOk }) => {
    const h = AHV.modal({
      label: title, size: 'sm', alert: true,
      render: () => `${AHV.head(esc(title))}<div class="d-body"><p>${body}</p></div>
        <footer class="d-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-act="ok">${esc(cta)}</button></footer>`,
      actions: { ok() { h.close(); onOk(); } }
    });
    return h;
  };

  /* ---------- toast ---------- */
  const host = document.createElement('div');
  host.className = 'toasts'; host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite');
  function hostToTop() { const p = open.length ? open[open.length - 1].el : document.body; if (host.parentNode !== p) p.append(host); }
  AHV.toast = (msg, { action, onAction, bad } = {}) => {
    hostToTop(); host.replaceChildren();
    const el = document.createElement('div'); el.className = 'toast' + (bad ? ' bad' : '');
    el.innerHTML = `${icon(bad ? 'triangle-alert' : 'check-circle-2')}<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
    const go = () => { if (el._gone) return; el._gone = 1; clearTimeout(el._t); el.classList.add('out'); setTimeout(() => el.remove(), 180); };
    if (action) el.querySelector('button').onclick = e => { e.stopPropagation(); go(); onAction(); };
    const arm = () => { el._t = setTimeout(go, action ? 6000 : 3200); };
    el.onpointerenter = () => clearTimeout(el._t); el.onpointerleave = arm; arm();
    host.append(el);
  };
  AHV.undoable = (msg, restore) => AHV.toast(msg, { action: 'Undo', onAction() { restore(); AHV.app.update(); AHV.toast('Change undone'); } });

  /* ---------- tooltip for charts ---------- */
  const tip = document.createElement('div'); tip.className = 'tip'; tip.setAttribute('aria-hidden', 'true');
  const showTip = el => {
    const [a, b] = el.dataset.tip.split('|');
    tip.innerHTML = `<b>${esc(a)}</b><span>${esc(b || '')}</span>`;
    if (!tip.isConnected) document.body.append(tip);
    const r = (el.querySelector('.mark') || el).getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)), y = r.top - h - 10 < 8 ? r.bottom + 10 : r.top - h - 10;
    tip.style.transform = `translate(${x}px,${y}px)`; tip.classList.add('on');
  };
  const hideTip = AHV.hideTip = () => tip.classList.remove('on');
  document.addEventListener('pointerover', e => { const t = e.target.closest && e.target.closest('[data-tip]'); t ? showTip(t) : hideTip(); });
  document.addEventListener('focusin', e => { const t = e.target.closest('[data-tip]'); t && t.matches(':focus-visible') ? showTip(t) : hideTip(); });
  addEventListener('scroll', hideTip, { passive: true, capture: true });

  /* ---------- shared pieces ---------- */
  AHV.badge = (label, tone, dot) => `<span class="badge ${tone}">${dot ? '<i class="dot"></i>' : ''}${esc(label)}</span>`;
  AHV.sw = (on, act, id, label, a11y) => `<button type="button" class="switch" role="switch" aria-checked="${on}" data-act="${act}" data-id="${id}" aria-label="${esc(a11y)}"><span class="track"><span class="knob"></span></span><span>${label}</span></button>`;
  AHV.opts = (list, sel) => list.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
  AHV.empty = (ic, title, text, btn = '') => `<div class="empty" data-key="empty"><span>${icon(ic)}</span><h2>${title}</h2><p>${text}</p>${btn}</div>`;
  AHV.stat = ({ label, value, ic, tone, act, val, on }) => `<button type="button" class="card stat${on ? ' on' : ''}" data-act="${act}" data-val="${val}" aria-pressed="${!!on}"><span><span class="label">${label}</span><strong class="num t-${tone}" data-count="${value}">${value.toLocaleString('en-IN')}</strong></span><span class="chip ${tone}">${icon(ic)}</span></button>`;

  /* ---------- invoice, shared by floor and order history ---------- */
  AHV.invoiceHTML = o => {
    const { inr } = AHV.fmt, st = AHV.store, sub = st.subtotal(o.items), s = st.s.settings;
    return `<div class="invoice"><div class="inv-brand">${icon('utensils')}<b>${esc(s.receiptHeader)}</b><span>${o.status === 'Paid' ? 'Tax Invoice' : o.status === 'Cancelled' ? 'Cancelled Bill' : 'Bill'}</span></div>
      <dl><div><dt>Order</dt><dd class="mono">${esc(o.id)}</dd></div><div><dt>Table</dt><dd>${esc(o.table)}</dd></div><div><dt>Date</dt><dd>${AHV.fmt.full(o.createdAt)}</dd></div><div><dt>Served by</dt><dd>${esc(o.waiter || '—')}</dd></div></dl>
      <table><thead><tr><th>Item</th><th>Qty</th><th>Amount</th></tr></thead><tbody>${o.items.map(i => `<tr><td>${esc(i.name)}</td><td class="mono">${i.qty}</td><td class="mono">${inr(i.qty * i.price)}</td></tr>`).join('')}</tbody></table>
      <div class="sum"><div><span>Subtotal</span><span class="mono">${inr(sub)}</span></div><div><span>Tax (${o.taxRate}%)</span><span class="mono">${inr(o.total - sub)}</span></div>
      <div class="grand"><span>${o.status === 'Paid' ? 'Total Paid' : 'Total Due'}</span><span class="mono">${inr(o.total)}</span></div></div>
      <p class="inv-foot">${o.status === 'Paid' ? `Paid by ${esc(o.method)}. Thank you for dining with us.` : o.status === 'Cancelled' ? 'This order was cancelled.' : 'Payment pending.'}</p></div>`;
  };
  AHV.print = o => {
    let r = document.getElementById('print-root');
    if (!r) { r = document.createElement('div'); r.id = 'print-root'; document.body.append(r); }
    r.innerHTML = AHV.invoiceHTML(o); window.print();
  };
  AHV.invoice = (o, title = 'Invoice') => AHV.modal({
    label: `${title} ${o.id}`,
    render: () => `${AHV.head(`${title} <span class="mono">${esc(o.id)}</span>`)}<div class="d-body">${AHV.invoiceHTML(o)}</div>
      <footer class="d-foot"><button type="button" class="btn ghost" data-act="print">${icon('printer')}Print Invoice</button><button type="button" class="btn primary" data-act="close">Done</button></footer>`,
    actions: { print: () => AHV.print(o) }
  });
  AHV.methods = sel => `<fieldset class="methods"><legend>Payment Method</legend>${[['Card', 'Credit / Debit Card', 'credit-card'], ['UPI', 'UPI / Digital Wallet', 'phone'], ['Cash', 'Cash', 'receipt']].map(([v, l, ic]) =>
    `<label><input type="radio" name="method" value="${v}"${v === sel ? ' checked' : ''}><span>${icon(ic)}${l}</span></label>`).join('')}</fieldset>`;
})();
