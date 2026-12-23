/* Menu: Menu Catalogue */
(() => {
  const { store: S, icon, esc, fmt } = AHV;
  const CATS = [['all', 'All Dishes', 'layout-grid'], ['Starters', 'Starters', 'salad'], ['Main Course', 'Main Course', 'flame'], ['Desserts', 'Desserts', 'cake-slice'], ['Beverages', 'Beverages', 'wine']];
  const st = { cat: 'all', q: '', avail: 'all', sort: 'default' };
  const photo = d => d.img ? `<img src="${d.img.startsWith('data:') ? d.img : AHV.base + 'assets/img/' + d.img}" alt="${esc(d.name)}" decoding="async">` : `<span class="ph">${icon((CATS.find(c => c[0] === d.category) || CATS[0])[2])}</span>`;
  AHV.dishPhoto = photo;

  const card = d => `<article class="card dish${d.available ? '' : ' off'}" data-key="${d.id}" data-flip>
    <div class="photo">${photo(d)}<span class="badge glass">${esc(d.category)}</span>${AHV.badge(d.available ? 'Available' : 'Unavailable', d.available ? 'available' : 'occupied')}</div>
    <div class="body"><div class="row between top"><h2>${esc(d.name)}</h2><span class="mono price">${fmt.inr(d.price)}</span></div><p>${esc(d.desc)}</p></div>
    <footer>${AHV.sw(d.available, 'toggle', d.id, d.available ? 'In Stock' : 'Sold Out', `${d.name} in stock`)}<div class="acts"><button type="button" class="icon-btn" data-act="edit" data-id="${d.id}" aria-label="Edit ${esc(d.name)}">${icon('pencil')}</button><button type="button" class="icon-btn del" data-act="del" data-id="${d.id}" aria-label="Delete ${esc(d.name)}">${icon('trash-2')}</button></div></footer></article>`;

  function shrink(file) { // keep uploads light so the browser can store them
    return new Promise((ok, no) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => { const k = Math.min(1, 720 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', .8)); };
      im.onerror = no; im.src = url;
    });
  }

  function edit(id) {
    const d = id ? S.dish(id) : null; let img = d ? d.img : '';
    const h = AHV.modal({
      label: d ? 'Edit dish' : 'Add new dish',
      render: () => `<form data-submit="save" novalidate>${AHV.head(d ? 'Edit Dish' : 'Add New Dish', 'Configure dish details, category, pricing, and photography.')}<div class="d-body">
        <div class="upload"><div class="thumb">${photo({ img, name: 'Dish preview', category: d ? d.category : 'Main Course' })}</div><label class="field"><span>Dish Photograph</span><span class="btn small ghost file">${icon('image-plus')}Choose Photo<input type="file" accept="image/*" data-change="photo"></span></label></div>
        <label class="field"><span>Dish Name</span><input name="name" maxlength="60" value="${esc(d ? d.name : '')}" placeholder="e.g. Saffron Lobster Ravioli"><em class="err"></em></label>
        <div class="two"><label class="field"><span>Category</span><select name="category">${AHV.opts(CATS.slice(1).map(c => c[0]), d ? d.category : st.cat !== 'all' ? st.cat : 'Main Course')}</select></label><label class="field"><span>Price (₹)</span><input class="mono" name="price" type="number" min="1" step="1" value="${d ? d.price : ''}" placeholder="680"><em class="err"></em></label></div>
        <label class="field"><span>Description</span><textarea name="desc" rows="2" maxlength="160" placeholder="Short culinary description...">${esc(d ? d.desc : '')}</textarea><em class="err"></em></label></div>
        <footer class="d-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary">Save Dish</button></footer></form>`,
      actions: {
        save(f) {
          const v = n => f.elements[n].value.trim(), price = Number(v('price'));
          if (!AHV.app.check(f, { name: v('name') ? '' : 'Enter a dish name', price: price > 0 ? '' : 'Enter a price above ₹0', desc: v('desc') ? '' : 'Add a short description' })) return;
          const data = { name: v('name'), category: v('category'), price: Math.round(price), desc: v('desc'), img }, undo = S.snapshot();
          if (d) { const cur = S.dish(id); if (cur.name !== data.name) data.short = data.name; Object.assign(cur, data); }
          else { S.s.menu.unshift({ id: S.uid('d'), short: data.name, available: true, ...data }); Object.assign(st, { cat: 'all', q: '', avail: 'all' }); }
          if (!S.save()) { undo(); return AHV.toast('This browser is out of storage. Try a smaller photo.', { bad: true }); }
          h.close(); AHV.app.update(); AHV.toast(d ? `Updated ${data.name}` : `Added ${data.name} to catalogue`);
        }
      }
    });
    h.changes = { async photo(el) { const f = el.files[0]; if (!f) return; try { img = await shrink(f); h.el.querySelector('.thumb').innerHTML = photo({ img, name: 'Dish preview' }); } catch (e) { AHV.toast('That file could not be read as an image', { bad: true }); } } };
  }

  AHV.screens.menu = {
    title: 'Menu Catalogue', sub: 'Curate signature dishes, seasonal pricing, and real-time kitchen availability.', st,
    badge: () => `<span class="badge oat">${icon('sparkles')}Chef's Curated Selection</span>`,
    enter(p) { if (p.q != null || p.cat) Object.assign(st, { cat: p.cat || 'all', q: p.q || '', avail: 'all' }); if (p.do === 'add') edit(); },
    render() {
      const q = st.q.trim().toLowerCase();
      const list = S.s.menu.filter(d => (st.cat === 'all' || d.category === st.cat) && (st.avail === 'all' || d.available === (st.avail === 'available')) && (!q || (d.name + ' ' + (d.short || '') + ' ' + d.desc).toLowerCase().includes(q)));
      if (st.sort !== 'default') list.sort((a, b) => st.sort === 'price-asc' ? a.price - b.price : b.price - a.price);
      return `<section class="toolbar" aria-label="Menu Categories"><div class="pills">${CATS.map(([v, l, ic]) => `<button type="button" class="pill" data-act="cat" data-val="${v}" aria-pressed="${st.cat === v}">${icon(ic)}${l}</button>`).join('')}</div><button type="button" class="btn primary" data-act="add">${icon('plus')}Add New Item</button></section>
        <section class="card filters"><label class="search">${icon('search')}<input type="search" data-input="q" value="${esc(st.q)}" placeholder="Search dishes by name or ingredient..." aria-label="Search dishes"></label>
          <select data-change="avail" aria-label="Filter by availability">${AHV.opts([['all', 'All Availability'], ['available', 'Available Only'], ['unavailable', 'Unavailable Only']], st.avail)}</select><select data-change="sort" aria-label="Sort dishes">${AHV.opts([['default', 'Sort: Featured'], ['price-asc', 'Price: Low to High'], ['price-desc', 'Price: High to Low']], st.sort)}</select></section>
        <section class="grid dishes">${list.length ? list.map(card).join('') : AHV.empty('utensils-crossed', 'No dishes match your filters', 'Try another category or add a new signature dish to the catalogue.', '<button type="button" class="btn ghost" data-act="clear">Clear Filters</button>')}</section>`;
    },
    actions: {
      cat(el) { st.cat = el.dataset.val; AHV.app.update(); }, clear() { Object.assign(st, { cat: 'all', q: '', avail: 'all' }); AHV.app.update(); },
      add: () => edit(), edit: el => edit(el.dataset.id),
      toggle(el) { const d = S.dish(el.dataset.id); d.available = !d.available; S.save(); AHV.app.update(); AHV.toast(d.available ? `${d.short} is back in stock` : `${d.short} is sold out and hidden from table orders`); },
      del(el) { const d = S.dish(el.dataset.id); AHV.confirm({ title: 'Delete Dish?', body: `Remove <b>${esc(d.name)}</b> from the menu catalogue?`, cta: 'Delete Dish', danger: true, onOk() { const undo = S.snapshot(); S.s.menu = S.s.menu.filter(x => x.id !== d.id); S.save(); AHV.app.update(); AHV.undoable(`Removed ${d.name}`, undo); } }); }
    }
  };
})();
