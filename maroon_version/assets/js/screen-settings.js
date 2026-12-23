/* Settings */
(() => {
  const { store: S, icon, esc } = AHV;
  AHV.screens.settings = {
    title: 'Settings', sub: 'Restaurant preferences used across billing, invoices, and the floor.', st: {},
    render() {
      const s = S.s.settings;
      return `<section class="settings"><form class="card sheet" data-submit="save" novalidate data-key="form"><h2>Restaurant Preferences</h2>
          <div class="two"><label class="field"><span>Receipt Header</span><input name="receiptHeader" maxlength="60" value="${esc(s.receiptHeader)}"><em class="err"></em></label><label class="field"><span>Tax Rate (%)</span><input class="mono" name="taxRate" type="number" min="0" max="50" step="0.1" value="${s.taxRate}"><em class="err"></em></label></div>
          <div class="two"><label class="field"><span>Service name</span><input name="service" maxlength="24" value="${esc(s.service)}"><em class="err"></em></label><label class="field"><span>Dining areas</span><input name="area" maxlength="40" value="${esc(s.area)}"><em class="err"></em></label></div>
          <div><button class="btn primary">Save Preferences</button></div></form>
        <div class="card sheet" data-key="look"><h2>Appearance</h2>
          <div class="opt"><div><b>Theme</b><p>Day for bright rooms, Evening for low light, or follow this device.</p></div><div class="seg" role="group" aria-label="Theme">${[['day', 'Day', 'sun'], ['evening', 'Evening', 'moon'], ['auto', 'Auto', 'settings']].map(([v, l, ic]) => `<button type="button" data-act="setTheme" data-val="${v}" aria-pressed="${s.theme === v}">${icon(ic)}${l}</button>`).join('')}</div></div>
          <div class="opt"><div><b>Motion</b><p>Smooth transitions between screens and cards.</p></div>${AHV.sw(s.motion, 'motion', 'm', s.motion ? 'On' : 'Off', 'Motion')}</div></div>
        <div class="card sheet" data-key="data"><h2>Data</h2>
          <div class="opt"><div><b>Export orders</b><p>Download the full order history as a spreadsheet file.</p></div><button type="button" class="btn ghost" data-act="csv">${icon('download')}Export CSV</button></div>
          <div class="opt"><div><b>Reset sample data</b><p>Put tables, menu, orders and staff back to the starting sample.</p></div><button type="button" class="btn soft-danger" data-act="reset">${icon('rotate-ccw')}Reset</button></div></div></section>`;
    },
    actions: {
      save(f) {
        const v = n => f.elements[n].value.trim(), tax = Number(v('taxRate'));
        const need = n => v(n) ? '' : 'This cannot be empty';
        if (!AHV.app.check(f, { receiptHeader: need('receiptHeader'), service: need('service'), area: need('area'), taxRate: v('taxRate') !== '' && tax >= 0 && tax <= 50 ? '' : 'Enter 0 to 50' })) return;
        Object.assign(S.s.settings, { receiptHeader: v('receiptHeader'), taxRate: tax, service: v('service'), area: v('area') });
        S.s.tables.forEach(S.touchOrder); S.save(); AHV.app.update(); AHV.toast('Preferences saved');
      },
      setTheme: el => AHV.app.theme(el.dataset.val), motion() { S.s.settings.motion = !S.s.settings.motion; S.save(); AHV.app.look(); AHV.app.update(); }, csv: () => AHV.exportCSV(),
      reset() { AHV.confirm({ title: 'Reset sample data?', body: 'Every change you made to tables, dishes, orders, staff and restaurant preferences will be replaced by the starting sample.', cta: 'Reset Data', danger: true, onOk() { const undo = S.snapshot(); S.reset(); AHV.app.update(); AHV.undoable('Sample data restored', undo); } }); }
    }
  };
})();
