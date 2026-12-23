/* AHVANAM charts: light, crisp SVG drawn at the exact size of the card. */
(() => {
  const { esc, fmt } = AHV;
  const nice = max => { if (max <= 0) return [1, 1]; const raw = max / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), s = [1, 2, 2.5, 5, 10].map(m => m * p).find(v => v >= raw); const step = Math.max(s, 1); return [Math.ceil(max / step) * step, step]; };
  const attrs = (d, label) => `tabindex="0" role="${d.act ? 'button' : 'img'}" data-tip="${esc(d.tip)}" aria-label="${esc(label || d.tip.replace('|', ': '))}"${d.act ? ` data-act="${d.act}" data-val="${esc(d.val)}"` : ''}`;

  function frame(w, h, max, f, m) {
    const [top, step] = nice(max), y = v => m.t + (h - m.t - m.b) * (1 - v / top);
    let g = '';
    for (let v = 0; v <= top + 1e-6; v += step) g += `<line class="grid" x1="${m.l}" x2="${w - m.r}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${m.l - 10}" y="${y(v) + 4}" text-anchor="end">${f(v)}</text>`;
    return { y, g };
  }

  AHV.charts = {
    line(w, h, data) {
      const m = { t: 26, r: 26, b: 28, l: 48 }, { y, g } = frame(w, h, Math.max(...data.map(d => d.v)), fmt.short, m);
      const iw = w - m.l - m.r, n = data.length, x = i => m.l + (n === 1 ? iw / 2 : iw * i / (n - 1));
      const P = data.map((d, i) => [x(i), y(d.v)]);
      // monotone curve: never dips below or overshoots the real values
      const dx = [], sl = [], t = [];
      for (let i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0]; sl[i] = (P[i + 1][1] - P[i][1]) / dx[i]; }
      for (let i = 0; i < n; i++) t[i] = i === 0 ? sl[0] || 0 : i === n - 1 ? sl[n - 2] : sl[i - 1] * sl[i] <= 0 ? 0 : 2 * sl[i - 1] * sl[i] / (sl[i - 1] + sl[i]);
      let path = `M${P[0]}`;
      for (let i = 0; i < n - 1; i++) path += `C${P[i][0] + dx[i] / 3},${P[i][1] + t[i] * dx[i] / 3} ${P[i + 1][0] - dx[i] / 3},${P[i + 1][1] - t[i + 1] * dx[i] / 3} ${P[i + 1]}`;
      const band = iw / Math.max(1, n - 1), peak = data.reduce((a, d, i) => d.v > data[a].v ? i : a, 0), base = h - m.b;
      return `<svg width="${w}" height="${h}" role="group">${g}
        <g class="reveal"><path class="area" d="${path}L${P[n - 1][0]},${base}L${P[0][0]},${base}Z"/><path class="stroke" d="${path}"/></g>
        ${data.map((d, i) => `<g class="pt" ${attrs(d)}><rect class="hit" x="${Math.max(0, P[i][0] - band / 2)}" y="${m.t}" width="${band}" height="${base - m.t}"/><line class="cross" x1="${P[i][0]}" x2="${P[i][0]}" y1="${m.t}" y2="${base}"/><circle class="mark" cx="${P[i][0]}" cy="${P[i][1]}" r="4.5"/></g>
        <text class="tick" x="${P[i][0]}" y="${h - 6}" text-anchor="middle">${esc(d.label)}</text>`).join('')}
        ${data[peak].v ? `<text class="value" x="${P[peak][0]}" y="${P[peak][1] - 12}" text-anchor="middle">${fmt.inr(data[peak].v)}</text>` : ''}</svg>`;
    },
    columns(w, h, data) {
      const m = { t: 26, r: 6, b: 28, l: 34 }, { y, g } = frame(w, h, Math.max(...data.map(d => d.v)), v => v, m);
      const band = (w - m.l - m.r) / data.length, bw = Math.min(24, band - 8), base = h - m.b, peak = data.reduce((a, d, i) => d.v > data[a].v ? i : a, 0);
      return `<svg width="${w}" height="${h}" role="group">${g}${data.map((d, i) => {
        const cx = m.l + band * (i + .5), x = cx - bw / 2, top = y(d.v), r = Math.min(4, base - top);
        return `<g class="col" ${attrs(d)}><rect class="hit" x="${cx - band / 2}" y="${m.t}" width="${band}" height="${base - m.t}"/>${d.v ? `<path class="mark bar" style="--n:${i}" d="M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${base}Z"/>` : ''}</g>
        <text class="tick" x="${cx}" y="${h - 6}" text-anchor="middle">${esc(d.label)}</text>${i === peak && d.v ? `<text class="value" x="${cx}" y="${top - 8}" text-anchor="middle">${d.v}</text>` : ''}`;
      }).join('')}</svg>`;
    },
    rows(data) {
      const max = Math.max(1, ...data.map(d => d.v));
      return `<div class="hbars">${data.map((d, i) => `<div class="hbar" ${attrs(d)}><span class="hname">${esc(d.label)}</span><span class="htrack"><span class="mark hfill" style="--n:${i};width:${d.v / max * 100}%"></span></span><b>${d.v}</b></div>`).join('')}</div>`;
    },
    donut(data, center, caption) {
      const sum = data.reduce((a, d) => a + d.v, 0); if (!sum) return '<p class="none">No settled orders in this period.</p>';
      const R = 80, r = 54; let a = -Math.PI / 2;
      const pt = (rad, an) => `${(100 + rad * Math.cos(an)).toFixed(2)},${(100 + rad * Math.sin(an)).toFixed(2)}`;
      const arcs = data.map((d, i) => {
        if (!d.v) return ''; const s = Math.min(d.v / sum, .9999) * Math.PI * 2, b = a + s, big = s > Math.PI ? 1 : 0;
        const p = `M${pt(R, a)}A${R},${R} 0 ${big} 1 ${pt(R, b)}L${pt(r, b)}A${r},${r} 0 ${big} 0 ${pt(r, a)}Z`; a = b;
        return `<path class="mark arc s${i + 1}" ${attrs(d)} d="${p}"/>`;
      }).join('');
      return `<div class="donut"><div class="ring"><svg viewBox="16 16 168 168" role="group">${arcs}</svg><div><b>${center}</b><span>${caption}</span></div></div>
        <ul>${data.map((d, i) => `<li><i class="s${i + 1}"></i>${esc(d.label)}<b>${Math.round(d.v / sum * 100)}%</b></li>`).join('')}</ul></div>`;
    },
    table(cols, data, f) { return `<div class="t-wrap"><table class="mini"><thead><tr><th>${cols[0]}</th><th>${cols[1]}</th></tr></thead><tbody>${data.map(d => `<tr><td>${esc(d.long || d.label)}</td><td class="mono">${f(d.v)}</td></tr>`).join('')}</tbody></table></div>`; }
  };
})();
