/* EnergíaPR — views-consumers.js: Big Consumers (DESIGN.md §5.6, VISUAL-DESIGN.md §8.6).
 * Typical watts and yearly use come from reference/appliances.js (loaded in this page's script slot), priced at the
 * person's own all-in price. Hours a day they set are kept with lsSet('applianceUse'), which Clear everything removes.
 */
'use strict';

registerView('consumers', {
  render(A) {
    const C = ConsumersView;
    const M = C.model(A);
    return [C.tiles(M), C.listCard(M), C.sourcesTable()].join('');
  },
  after(A, root) { ConsumersView.wire(A, root); }
});

const ConsumersView = {
  STORE: 'applianceUse',

  saved() { return lsGet(ConsumersView.STORE, null) || {}; },
  save(use) { lsSet(ConsumersView.STORE, use); },

  /** The price used: the latest bill's all-in ¢ per kWh (the figure Home shows), or the latest bill that has one. */
  price(A) {
    const r = A.rows.slice().reverse().find(x => x.allIn != null);
    return r ? { rate: r.allIn, row: r } : null;
  },

  /** Every appliance with its hours, kWh, $ and share, from the reference data and what the person set. */
  model(A) {
    const use = ConsumersView.saved();
    const p = ConsumersView.price(A);
    const usual = Calc.usualMonthKwh(A.rows);
    const items = APPLIANCES.items.map(a => {
      const u = use[a.id] || {};
      const h0 = Calc.applianceDefaultHours(a);
      const hours = a.slider ? (u.h != null ? u.h : h0) : null;
      const have = u.have != null ? u.have : a.have;
      const kwh = Calc.applianceKwhMonth(a, hours);
      return { a, h0, hours, have, kwh, cost: p ? kwh * p.rate : null, share: usual ? kwh / usual : null,
        edited: u.h != null || u.have != null };
    });
    const mine = items.filter(i => i.have);
    const total = Calc.sum(mine.map(i => i.kwh));
    const biggest = mine.slice().sort((x, y) => y.kwh - x.kwh)[0] || null;
    return { items, price: p, usual, total, totalShare: usual ? total / usual : null, biggest,
      max: Math.max(1e-9, ...mine.map(i => i.kwh)), edited: items.some(i => i.edited) };
  },

  name(id) { return t('cons.item.' + id); },
  hoursText(h) {
    if (h == null) return Fmt.NONE;
    if (h > 0 && h < 1) return t('cons.minutes', { n: Math.round(h * 60) });
    return t('cons.hours', { n: Fmt.num(h, h < 10 ? 1 : 0) });
  },
  money(v) { return v == null ? Fmt.NONE : Fmt.money(v); },
  /** Share of a usual month: "<1%" rather than a misleading "0%" for a small appliance */
  share(v) { return v != null && v > 0 && v < 0.005 ? '<' + Fmt.pct(0.01) : Fmt.pct(v); },

  /* ---------- 1. Tiles / lead ---------- */
  tiles(M) {
    const p = M.price;
    const priceSub = p ? escapeHtml(t('cons.tile.priceSub', { month: Fmt.monthYear(p.row.ym) })) : '';
    if (isDetailed()) {
      const b = M.biggest;
      return `<section class="card cons-hero">
        <div class="eyebrow">${escapeHtml(t('cons.eyebrow'))}</div>
        <p class="lead">${b ? tHtml('cons.detailed.lead', { name: ConsumersView.name(b.a.id).toLowerCase(), cost: ConsumersView.money(b.cost),
          kwh: Fmt.num(b.kwh), cents: p ? Fmt.cents(p.rate) : Fmt.NONE }) : escapeHtml(t('cons.detailed.none'))}</p>
        <p class="second" data-cons="total-sentence">${ConsumersView.totalSentence(M)}</p>
      </section>`;
    }
    return `<section class="tiles" aria-label="${escapeAttr(t('cons.tilesLabel'))}">
      ${UI.statTile(t('cons.tile.price'), p ? Fmt.cents(p.rate) : Fmt.NONE, t('cons.unit.perKwh'), { subHtml: priceSub })}
      ${UI.statTile(t('cons.tile.usual'), Fmt.num(M.usual), t('unit.kwh'), { subHtml: escapeHtml(t('cons.tile.usualSub')) })}
      <div class="tile"><div class="tile-label">${escapeHtml(t('cons.tile.biggest'))}</div>
        <div class="tile-value cons-tile-name" data-cons="biggest">${escapeHtml(M.biggest ? ConsumersView.name(M.biggest.a.id) : Fmt.NONE)}</div>
        <div class="tile-sub" data-cons="biggest-sub">${escapeHtml(M.biggest ? t('cons.perMonth', { amount: ConsumersView.money(M.biggest.cost) }) : '')}</div></div>
      <div class="tile"><div class="tile-label">${escapeHtml(t('cons.tile.together'))}</div>
        <div class="tile-value"><span class="fig" data-cons="total-share">${escapeHtml(Fmt.pct(M.totalShare))}</span></div>
        <div class="tile-sub" data-cons="total-sub">${escapeHtml(t('cons.tile.togetherSub', { kwh: Fmt.num(M.total) }))}</div></div>
    </section>`;
  },

  totalSentence(M) {
    return tHtml('cons.detailed.total', { kwh: Fmt.num(M.total), usual: Fmt.num(M.usual), pct: Fmt.pct(M.totalShare) });
  },

  /* ---------- 2. The list ---------- */
  listCard(M) {
    // Appliances not in the home go last, at render only, so rows don't jump while someone ticks them.
    const rows = M.items.filter(i => i.have).concat(M.items.filter(i => !i.have)).map(i => ConsumersView.row(i, M)).join('');
    let notes = '';
    if (isDetailed()) {
      notes = ['where', 'gap'].map(k => `<div class="note"><h3>${escapeHtml(t('cons.note.' + k + '.title'))}</h3><p>${escapeHtml(t('cons.note.' + k + '.text'))}</p></div>`).join('');
    }
    return `<section class="card cons-card">
      <div class="card-head">
        <div><h2 class="card-title">${escapeHtml(t('cons.list.title'))}</h2>
          <p class="card-sub">${escapeHtml(t(isDetailed() ? 'cons.detailed.list.sub' : 'cons.simple.list.sub'))}</p></div>
        <button type="button" class="btn" data-action="cons-reset"${M.edited ? '' : ' disabled'}>${escapeHtml(t('cons.reset'))}</button>
      </div>
      <ul class="cons-list">${rows}</ul>
      <p class="footnote">${escapeHtml(t('cons.footnote', { cents: M.price ? Fmt.cents(M.price.rate) : Fmt.NONE }))}</p>
      ${notes ? `<div class="notes">${notes}</div>` : ''}
    </section>`;
  },

  row(i, M) {
    const a = i.a, id = a.id, name = ConsumersView.name(id);
    let control;
    if (a.slider) {
      control = `<label class="cons-hours"><span class="cons-hours-label">${escapeHtml(t('cons.hoursLabel'))}</span>
        <input type="range" min="0" max="24" step="0.25" value="${escapeAttr(String(+i.hours.toFixed(2)))}" data-cons-hours="${escapeAttr(id)}"
          aria-label="${escapeAttr(t('cons.hoursAria', { name }))}" aria-valuetext="${escapeAttr(ConsumersView.hoursText(i.hours))}"${i.have ? '' : ' disabled'}>
        <span class="cons-hours-val fig" data-cons-hval="${escapeAttr(id)}">${escapeHtml(ConsumersView.hoursText(i.hours))}</span></label>`;
    } else {
      control = `<p class="cons-fixed small muted">${escapeHtml(t('cons.fixed.' + id))}</p>`;
    }
    const tip = isDetailed() && a.tip ? `<p class="cons-tip small">${UI.icon('info')}<span>${escapeHtml(t('cons.tip.' + id))}</span></p>` : '';
    const typical = isDetailed()
      ? `<p class="small muted">${escapeHtml(a.slider ? t('cons.typicalHours', { kwh: Fmt.num(a.kwhYear), hours: ConsumersView.hoursText(i.h0) })
        : t('cons.typical', { kwh: Fmt.num(a.kwhYear) }))}</p>` : '';
    return `<li class="cons-row${i.have ? '' : ' is-off'}" data-cons-row="${escapeAttr(id)}">
      <div class="cons-main">
        <label class="cons-have"><input type="checkbox" data-cons-have="${escapeAttr(id)}"${i.have ? ' checked' : ''}>
          <span><span class="cons-name">${escapeHtml(name)}</span>
          <span class="cons-watts small muted">${escapeHtml(ConsumersView.wattsText(a))}</span></span></label>
        <div class="cons-bar-wrap" aria-hidden="true"><span class="cons-bar" data-cons-bar="${escapeAttr(id)}" style="width:${ConsumersView.barPct(i, M)}%"></span></div>
        <div class="cons-figs">
          <span class="cons-cost fig" data-cons-cost="${escapeAttr(id)}">${escapeHtml(i.have ? t('cons.perMonth', { amount: ConsumersView.money(i.cost) }) : t('cons.notHere'))}</span>
          <span class="cons-kwh small muted" data-cons-kwh="${escapeAttr(id)}">${escapeHtml(i.have ? t('cons.kwhShare', { kwh: Fmt.num(i.kwh), pct: ConsumersView.share(i.share) }) : '')}</span>
        </div>
      </div>
      ${control}
      ${typical}
      ${tip}
    </li>`;
  },
  wattsText(a) {
    if (!a.watts) return t('cons.noWatts');
    const note = t('cons.wattsNote.' + a.id);
    return note ? t('cons.watts', { w: Fmt.num(a.watts), note }) : t('cons.wattsOnly', { w: Fmt.num(a.watts) });
  },
  barPct(i, M) { return i.have ? Math.max(0.5, i.kwh / M.max * 100).toFixed(1) : 0; },

  /* ---------- 3. Sources ---------- */
  sourcesTable() {
    const S = APPLIANCES.sources;
    const link = key => (S[key] ? `<a href="${escapeAttr(S[key].url)}" target="_blank" rel="noopener">${escapeHtml(t('cons.src.' + key))}</a>` : Fmt.NONE);
    const rows = APPLIANCES.items.map(a => {
      const h0 = Calc.applianceDefaultHours(a);
      return [
        escapeHtml(ConsumersView.name(a.id)),
        escapeHtml(a.watts ? Fmt.num(a.watts) : Fmt.NONE) + ' ' + (a.wattsSource ? link(a.wattsSource) : ''),
        escapeHtml(Fmt.num(a.kwhYear)) + ' ' + link(a.kwhSource),
        escapeHtml(a.slider ? ConsumersView.hoursText(h0) : Fmt.NONE)
      ];
    });
    const cols = [{ label: t('cons.col.appliance') }, { label: t('cons.col.watts'), num: true }, { label: t('cons.col.kwhYear'), num: true }, { label: t('cons.col.hours'), num: true }];
    const list = Object.keys(S).map(k => `<li><a href="${escapeAttr(S[k].url)}" target="_blank" rel="noopener">${escapeHtml(S[k].label)}</a></li>`).join('');
    const body = UI.table(cols, rows) +
      `<p class="table-note">${escapeHtml(t('cons.src.note', { date: Fmt.date(APPLIANCES.checked) }))}</p><ul class="src-list small">${list}</ul>`;
    return UI.expander('cons-sources', t('cons.src.show'), t('cons.src.hide'), body);
  },

  /* ---------- Wiring: live updates without a re-render ---------- */
  wire(A, root) {
    const update = () => {
      const M = ConsumersView.model(A);
      M.items.forEach(i => {
        const id = i.a.id;
        const set = (sel, text) => { const el = $(sel, root); if (el) el.textContent = text; };
        set(`[data-cons-cost="${id}"]`, i.have ? t('cons.perMonth', { amount: ConsumersView.money(i.cost) }) : t('cons.notHere'));
        set(`[data-cons-kwh="${id}"]`, i.have ? t('cons.kwhShare', { kwh: Fmt.num(i.kwh), pct: ConsumersView.share(i.share) }) : '');
        set(`[data-cons-hval="${id}"]`, ConsumersView.hoursText(i.hours));
        const bar = $(`[data-cons-bar="${id}"]`, root);
        if (bar) bar.style.width = ConsumersView.barPct(i, M) + '%';
        const rowEl = $(`[data-cons-row="${id}"]`, root);
        if (rowEl) rowEl.classList.toggle('is-off', !i.have);
        const slider = $(`[data-cons-hours="${id}"]`, root);
        if (slider) { slider.disabled = !i.have; slider.setAttribute('aria-valuetext', ConsumersView.hoursText(i.hours)); }
      });
      const set = (sel, text) => { const el = $(sel, root); if (el) el.textContent = text; };
      set('[data-cons="biggest"]', M.biggest ? ConsumersView.name(M.biggest.a.id) : Fmt.NONE);
      set('[data-cons="biggest-sub"]', M.biggest ? t('cons.perMonth', { amount: ConsumersView.money(M.biggest.cost) }) : '');
      set('[data-cons="total-share"]', Fmt.pct(M.totalShare));
      set('[data-cons="total-sub"]', t('cons.tile.togetherSub', { kwh: Fmt.num(M.total) }));
      const ts = $('[data-cons="total-sentence"]', root);
      if (ts) ts.innerHTML = ConsumersView.totalSentence(M);
      const reset = $('[data-action="cons-reset"]', root);
      if (reset) reset.disabled = !M.edited;
    };
    const change = (id, patch) => {
      const use = ConsumersView.saved();
      use[id] = Object.assign({}, use[id] || {}, patch);
      ConsumersView.save(use);
      update();
    };
    $$('[data-cons-hours]', root).forEach(inp => {
      inp.addEventListener('input', () => change(inp.getAttribute('data-cons-hours'), { h: parseFloat(inp.value) }));
    });
    $$('[data-cons-have]', root).forEach(cb => {
      cb.addEventListener('change', () => change(cb.getAttribute('data-cons-have'), { have: cb.checked }));
    });
    const reset = $('[data-action="cons-reset"]', root);
    if (reset) reset.addEventListener('click', () => { ConsumersView.save(null); UI.renderView(); });
  }
};
