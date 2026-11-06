/* EnergíaPR — views-fuel.js: Fuel Check (DESIGN.md §5.5, VISUAL-DESIGN.md §8.5).
 * Market prices come from fuel-prices/eia-monthly.js and the estimate's assumptions from reference/heat-rates.js,
 * both loaded in this page's script slot. Nothing is fetched at runtime.
 */
'use strict';

registerView('fuel', {
  render(A) {
    const F = FuelView;
    return [F.top(A), F.chartCard(A), F.estimateCard(A), F.proveCard(), F.table(A)].join('');
  },
  after(A, root) {
    FuelView.wire(root);
    FuelView.drawCompare(A);
    FuelView.drawEstimate(A);
  }
});

const FuelView = {
  MARKETS: ['brent', 'gas', 'diesel', 'wti'],
  // What the compare chart shows (in memory only). The fuel charge and Brent are always on.
  _show: { PPCA: false, gas: false, diesel: false, wti: false },
  _a: null,     // edited estimate assumptions (in memory only; null = the cited defaults)

  defaults() {
    const H = HEAT_RATES;
    return { oilHeatRate: H.heatRates.oilSteam.value, gasHeatRate: H.heatRates.gasCombinedCycle.value,
      residualMMBtuPerBbl: H.heatContent.residual.value, gasShipping: H.gasShipping.value };
  },
  assumptions() { return Object.assign(FuelView.defaults(), FuelView._a || {}); },
  edited() {
    const d = FuelView.defaults(), a = FuelView.assumptions();
    return Object.keys(d).some(k => a[k] !== d[k]);
  },

  /** Rows with a fuel charge, the last 24 (the chart window). */
  rows(A) { return A.rows.filter(r => Calc.riderRate(r, 'FCA') != null).slice(-24); },
  market(id, row) { return Calc.marketAt(FUEL_PRICES, id, Calc.billMonth(row), 0); },
  lastMonth() {
    const s = FUEL_PRICES.series.find(x => x.id === 'brent');
    const i = s.values.map((v, k) => (v == null ? -1 : k)).filter(k => k >= 0).pop();
    return FUEL_PRICES.months[i];
  },
  name(id) { return t('fuel.series.' + id); },
  money(v, unit) {
    if (v == null) return Fmt.NONE;
    const d = unit === 'USD/gal' ? 3 : 2;
    return '$' + Fmt.num(v, d) + t('fuel.unit.' + unit.replace(/\W/g, ''));
  },
  pctChange(a, b) { return a == null || b == null || !a ? null : b / a - 1; },
  signed(v) { return v == null ? Fmt.NONE : (v > 0.0005 ? '+' : (v < -0.0005 ? '−' : '')) + Fmt.pct(Math.abs(v)); },
  unitOf(id) { return FUEL_PRICES.series.find(s => s.id === id).unit; },

  /* ---------- 1. Key numbers ---------- */
  top(A) {
    const rows = FuelView.rows(A);
    if (!rows.length) return `<section class="card empty"><p>${escapeHtml(t('fuel.noRider'))}</p></section>`;
    const first = rows[0], last = rows[rows.length - 1];
    const r0 = Calc.riderRate(first, 'FCA'), r1 = Calc.riderRate(last, 'FCA');
    const b0 = FuelView.market('brent', first), b1 = FuelView.market('brent', last);
    const riderCh = FuelView.pctChange(r0, r1), oilCh = FuelView.pctChange(b0, b1);
    const lag = Calc.fuelLag(rows, 'FCA', FUEL_PRICES, 'brent');
    const from = Fmt.monthYear(first.ym), to = Fmt.monthYear(last.ym);
    if (!isDetailed()) {
      const lagTile = !lag
        ? UI.statTile(t('fuel.tile.follows'), t('fuel.tile.needMore'), '', { subHtml: escapeHtml(t('fuel.tile.needMoreSub', { n: 12 })) })
        : lag.strength === 'none'
          ? UI.statTile(t('fuel.tile.follows'), t('fuel.tile.noPattern'), '', { subHtml: escapeHtml(t('fuel.tile.noPatternSub')) })
          : UI.statTile(t('fuel.tile.follows'), lag.lag === 0 ? t('fuel.tile.sameMonth') : t('fuel.tile.behind', { n: lag.lag }), '',
            { subHtml: UI.chip(t('fuel.tile.' + lag.strength), 'info') });
      return `<section class="tiles" aria-label="${escapeAttr(t('fuel.tilesLabel'))}">
        ${UI.statTile(t('fuel.tile.now', { month: to }), Fmt.cents(r1, 2), t('fuel.unit.perKwh'))}
        ${UI.statTile(t('fuel.tile.rider', { month: from }), FuelView.signed(riderCh), '', { subHtml: escapeHtml(t('fuel.tile.riderSub', { from: Fmt.cents(r0, 2), to: Fmt.cents(r1, 2) })) })}
        ${UI.statTile(t('fuel.tile.oil', { month: from }), FuelView.signed(oilCh), '', { subHtml: escapeHtml(t('fuel.tile.oilSub', { from: FuelView.money(b0, 'USD/bbl'), to: FuelView.money(b1, 'USD/bbl') })) })}
        ${lagTile}
      </section>`;
    }
    const v = { from, to, r0: Fmt.cents(r0, 2), r1: Fmt.cents(r1, 2), riderCh: FuelView.signed(riderCh),
      b0: FuelView.money(b0, 'USD/bbl'), b1: FuelView.money(b1, 'USD/bbl'), oilCh: FuelView.signed(oilCh) };
    let lagText;
    if (!lag) lagText = tHtml('fuel.detailed.lag.needMore', { n: 12 });
    else if (lag.strength === 'none') lagText = tHtml('fuel.detailed.lag.none', { r: Fmt.num(lag.r, 2) });
    else lagText = tHtml('fuel.detailed.lag.' + lag.strength + (lag.lag === 0 ? '0' : ''), { n: lag.lag, r: Fmt.num(lag.r, 2) });
    return `<section class="card fuel-hero">
      <div class="eyebrow">${escapeHtml(t('fuel.eyebrow', { from, to }))}</div>
      <p class="lead">${tHtml('fuel.detailed.lead', v)}</p>
      <p class="second">${tHtml('fuel.detailed.oil', v)} ${lagText}</p>
    </section>`;
  },

  /* ---------- 2. Fuel charge vs fuel prices, indexed ---------- */
  compareLines(A) {
    const rows = FuelView.rows(A);
    const lines = [{ id: 'FCA', kind: 'rider', values: rows.map(r => Calc.riderRate(r, 'FCA')) }];
    if (FuelView._show.PPCA) lines.push({ id: 'PPCA', kind: 'rider', values: rows.map(r => Calc.riderRate(r, 'PPCA')) });
    FuelView.MARKETS.forEach(id => {
      if (id === 'brent' || FuelView._show[id]) lines.push({ id, kind: 'market', values: rows.map(r => FuelView.market(id, r)) });
    });
    lines.forEach(l => { l.index = Calc.indexed(l.values); });
    return { rows, lines };
  },
  style(id) {
    const ink = ChartKit.css('--ink');
    return {
      FCA: { color: ChartKit.css('--c-fuel'), width: 3, dash: [] },
      PPCA: { color: ChartKit.css('--c-purchased'), width: 3, dash: [] },
      brent: { color: ink, width: 2, dash: [] },
      gas: { color: ink, width: 2, dash: [9, 4] },
      diesel: { color: ink, width: 2, dash: [2, 3] },
      wti: { color: ChartKit.css('--muted'), width: 2, dash: [12, 3, 3, 3] }
    }[id];
  },
  legendKind(id) { return { FCA: 'c-fuel', PPCA: 'c-purchased', brent: 'line', gas: 'dash', diesel: 'dot', wti: 'dashdot' }[id]; },

  chartCard(A) {
    const { rows, lines } = FuelView.compareLines(A);
    if (!rows.length) return '';
    const toggles = ['PPCA', 'gas', 'diesel', 'wti'].map(id =>
      `<button type="button" class="toggle" data-fuel-toggle="${id}" aria-pressed="${!!FuelView._show[id]}">
        <span class="sw sw-${FuelView.legendKind(id)}" aria-hidden="true"></span>${escapeHtml(FuelView.name(id))}</button>`).join('');
    const legend = lines.map(l => ({ label: FuelView.name(l.id), kind: FuelView.legendKind(l.id) }));
    // "Why Brent?" shows in both levels (owner, 2026-11-06): Brent stands in for the residual fuel oil the plants burn.
    const note = (k, vars) => `<div class="note"><h3>${escapeHtml(t('fuel.note.' + k + '.title'))}</h3><p>${escapeHtml(t('fuel.note.' + k + '.text', vars))}</p></div>`;
    let notes = note('brent');
    if (isDetailed()) {
      const mix = Profile.generationMix;
      notes = note('index') + notes +
        (mix ? note('mix', { year: mix.fiscalYear, gas: mix.shares.gas, oil: mix.shares.oil, coal: mix.shares.coal, renewables: mix.shares.renewables }) : '');
    }
    const last = rows[rows.length - 1];
    const fca = lines[0];
    return UI.card({
      title: t('fuel.chart.title'),
      subtitle: isDetailed() ? escapeHtml(t('fuel.chart.sub', { month: Fmt.monthYear(rows[0].ym) })) : '',
      legend,
      bodyHtml: `<div class="toggles" role="group" aria-label="${escapeAttr(t('fuel.compare'))}"><span class="toggles-label">${escapeHtml(t('fuel.compare'))}</span>${toggles}</div>` +
        UI.chartBox('fuel-chart', t('fuel.chart.aria', { n: rows.length, from: Fmt.monthYear(rows[0].ym), to: Fmt.monthYear(last.ym),
          rider: Fmt.num(fca.index[fca.index.length - 1]) }), 380),
      footnote: escapeHtml(t('fuel.chart.footnote', { last: Fmt.monthYear(FuelView.lastMonth()) })),
      notesHtml: notes
    });
  },

  /* ---------- 3. Estimate: what the fuel would cost at market prices ---------- */
  estimate(A) {
    const rows = FuelView.rows(A), a = FuelView.assumptions();
    const pts = rows.map(r => {
      const c = Calc.impliedFuelCost(FuelView.market('brent', r), FuelView.market('gas', r), a);
      const rider = Calc.riderRate(r, 'FCA');
      const where = c.low == null || rider == null ? null : (rider > c.high ? 'above' : (rider < c.low ? 'below' : 'inside'));
      return { row: r, rider, oil: c.oil, gas: c.gas, low: c.low, high: c.high, where };
    });
    const count = k => pts.filter(p => p.where === k).length;
    return { pts, a, inside: count('inside'), above: count('above'), below: count('below'), n: pts.filter(p => p.where).length };
  },

  estimateCard(A) {
    const E = FuelView.estimate(A);
    if (!E.pts.length) return '';
    const last = E.pts[E.pts.length - 1];
    const chips = [];
    if (E.above) chips.push(UI.chip(t('fuel.est.above', { n: E.above, total: E.n }), 'warn', { icon: 'warn' }));
    if (E.inside) chips.push(UI.chip(t('fuel.est.inside', { n: E.inside, total: E.n }), 'ok', { icon: 'ok' }));
    if (E.below) chips.push(UI.chip(t('fuel.est.below', { n: E.below, total: E.n }), 'neutral'));
    if (FuelView.edited()) chips.push(UI.chip(t('fuel.est.edited'), 'info', { icon: 'info' }));
    const lead = isDetailed()
      ? `<p class="est-lead">${tHtml('fuel.detailed.est.lead', { month: Fmt.monthYear(last.row.ym), rider: Fmt.cents(last.rider, 2),
          gas: Fmt.cents(last.gas, 1), oil: Fmt.cents(last.oil, 1) })}</p>` : '';
    let notes = '';
    if (isDetailed()) {
      notes = ['range', 'gap', 'signal'].map(k =>
        `<div class="note"><h3>${escapeHtml(t('fuel.est.note.' + k + '.title'))}</h3><p>${escapeHtml(t('fuel.est.note.' + k + '.text', { generator: Profile.generator || Profile.utility }))}</p></div>`).join('');
    }
    return `<section class="card est-card">
      <div class="card-head">
        <div><h2 class="card-title">${escapeHtml(t('fuel.est.title'))} ${UI.chip(t('fuel.est.badge'), 'neutral')}</h2>
          ${isDetailed() ? `<p class="card-sub">${escapeHtml(t('fuel.est.sub'))}</p>` : ''}</div>
        ${UI.legend([{ label: FuelView.name('FCA'), kind: 'c-fuel' }, { label: t('fuel.est.oil'), kind: 'dash' },
          { label: t('fuel.est.gas'), kind: 'dot' }, { label: t('fuel.est.range'), kind: 'range' }])}
      </div>
      ${lead}
      ${chips.length ? `<div class="chips est-chips">${chips.join('')}</div>` : ''}
      ${UI.chartBox('fuel-est', t('fuel.est.aria', { n: E.n, inside: E.inside, above: E.above }), 340)}
      <p class="footnote">${escapeHtml(t('fuel.est.footnote'))}</p>
      ${notes ? `<div class="notes">${notes}</div>` : ''}
      <div class="est-more">${UI.expander('fuel-assume', t('fuel.est.show'), t('fuel.est.hide'), FuelView.assumptionsForm(E.a))}</div>
    </section>`;
  },

  assumptionsForm(a) {
    const H = HEAT_RATES;
    const field = (key, val, step, ref) => `<label class="assume">
        <span class="assume-label">${escapeHtml(t('fuel.assume.' + key))}</span>
        <span class="assume-input"><input type="number" inputmode="decimal" min="0" step="${step}" value="${escapeAttr(String(val))}" data-assume="${key}">
          <span class="muted">${escapeHtml(t('fuel.assume.' + key + '.unit'))}</span></span>
        <span class="small muted">${ref ? `<a href="${escapeAttr(ref.url)}" target="_blank" rel="noopener">${escapeHtml(t('fuel.assume.source'))}</a> · ${escapeHtml(ref.label)}${ref.year ? ' · ' + ref.year : ''}` : escapeHtml(t('fuel.assume.' + key + '.note'))}</span>
      </label>`;
    return `<div class="card assume-card">
      <div class="assume-grid">
        ${field('oilHeatRate', a.oilHeatRate, 1, H.heatRates.oilSteam)}
        ${field('gasHeatRate', a.gasHeatRate, 1, H.heatRates.gasCombinedCycle)}
        ${field('residualMMBtuPerBbl', a.residualMMBtuPerBbl, 0.001, H.heatContent.residual)}
        ${field('gasShipping', a.gasShipping, 0.01, null)}
      </div>
      <p class="small muted">${escapeHtml(t('fuel.assume.brentNote'))}
        <a href="${escapeAttr(H.residualPrice.sources[0].url)}" target="_blank" rel="noopener">${escapeHtml(H.residualPrice.sources[0].label)}</a></p>
      <div class="btn-row"><button type="button" class="btn" data-action="assume-reset"${FuelView.edited() ? '' : ' disabled'}>${escapeHtml(t('fuel.assume.reset'))}</button></div>
    </div>`;
  },

  /* ---------- 4. What this can and can't prove ---------- */
  proveCard() {
    const li = k => `<li>${escapeHtml(t(k))}</li>`;
    return `<section class="card prove-card">
      <h2 class="card-title">${escapeHtml(t('fuel.prove.title'))}</h2>
      <div class="prove-cols">
        <div><h3 class="prove-h ok">${UI.icon('ok')}${escapeHtml(t('fuel.prove.can'))}</h3>
          <ul>${['fuel.prove.can1', 'fuel.prove.can2', 'fuel.prove.can3'].map(li).join('')}</ul></div>
        <div><h3 class="prove-h warn">${UI.icon('warn')}${escapeHtml(t('fuel.prove.cannot'))}</h3>
          <ul>${['fuel.prove.cannot1', 'fuel.prove.cannot2', 'fuel.prove.cannot3'].map(li).join('')}</ul></div>
      </div>
      <p class="small">${escapeHtml(t('fuel.prove.where', { regulator: Profile.regulator.short, advocate: Profile.advocate.short }))}
        <a href="${escapeAttr(Profile.regulator.url)}" target="_blank" rel="noopener">${escapeHtml(Profile.regulator.short)}</a> ·
        <a href="${escapeAttr(Profile.advocate.url)}" target="_blank" rel="noopener">${escapeHtml(Profile.advocate.short)}</a></p>
    </section>`;
  },

  /* ---------- 5. Monthly figures ---------- */
  table(A) {
    const rows = FuelView.rows(A).slice().reverse();
    if (!rows.length) return '';
    const ids = isDetailed() ? ['brent', 'wti', 'diesel', 'gas'] : ['brent', 'gas'];
    const cols = [{ label: t('home.col.bill') }];
    if (isDetailed()) cols.push({ label: t('fuel.col.market') });
    cols.push({ label: FuelView.name('FCA'), num: true });
    if (isDetailed()) cols.push({ label: FuelView.name('PPCA'), num: true });
    ids.forEach(id => cols.push({ label: FuelView.name(id) + ' (' + t('fuel.unit.' + FuelView.unitOf(id).replace(/\W/g, '') + '.short') + ')', num: true }));
    const body = rows.map(r => {
      const c = [escapeHtml(Fmt.monthYear(r.ym))];
      if (isDetailed()) c.push(escapeHtml(Fmt.monthYear(Calc.billMonth(r))));
      c.push(escapeHtml(Fmt.cents(Calc.riderRate(r, 'FCA'), 2)));
      if (isDetailed()) c.push(escapeHtml(Fmt.cents(Calc.riderRate(r, 'PPCA'), 2)));
      ids.forEach(id => { const v = FuelView.market(id, r); c.push(escapeHtml(v == null ? Fmt.NONE : Fmt.num(v, FuelView.unitOf(id) === 'USD/gal' ? 3 : 2))); });
      return c;
    });
    const note = `<p class="table-note">${escapeHtml(t('fuel.table.note', { date: Fmt.date(FUEL_PRICES.fetched_at) }))}</p>`;
    return UI.expander('fuel-table', t('fuel.table.show'), t('fuel.table.hide'), UI.table(cols, body) + note);
  },

  /* ---------- Wiring and charts ---------- */
  wire(root) {
    $$('[data-fuel-toggle]', root).forEach(b => b.addEventListener('click', () => {
      const id = b.getAttribute('data-fuel-toggle');
      FuelView._show[id] = !FuelView._show[id];
      UI.renderView();
      const again = $('[data-fuel-toggle="' + id + '"]');
      if (again) again.focus();
    }));
    $$('[data-assume]', root).forEach(inp => inp.addEventListener('change', () => {
      const key = inp.getAttribute('data-assume'), v = parseFloat(inp.value);
      const min = key === 'gasShipping' ? 0 : Number.MIN_VALUE;   // a heat rate or heat content must be above 0
      if (!isFinite(v) || v < min) { inp.value = FuelView.assumptions()[key]; return; }
      FuelView._a = Object.assign({}, FuelView._a || {}, { [key]: v });
      UI.renderView();
      const again = $('[data-assume="' + key + '"]');
      if (again) again.focus();
    }));
    const reset = $('[data-action="assume-reset"]', root);
    if (reset) reset.addEventListener('click', () => { FuelView._a = null; UI.renderView(); });
  },

  /** Labels at the end of each line (no overlaps: nudged apart vertically). */
  endLabels: {
    id: 'epFuelEndLabels',
    afterDatasetsDraw(chart, args, o) {
      if (!o || !o.labels) return;
      const ctx = chart.ctx, a = chart.chartArea;
      const items = [];
      chart.data.datasets.forEach((ds, i) => {
        const text = o.labels[i];
        if (!text || chart.getDatasetMeta(i).hidden) return;
        const pts = chart.getDatasetMeta(i).data.filter((p, k) => ds.data[k] != null);
        const p = pts[pts.length - 1];
        if (p) items.push({ x: p.x, y: p.y, text, color: o.colors[i] });
      });
      items.sort((p, q) => p.y - q.y);
      for (let k = 1; k < items.length; k++) if (items[k].y - items[k - 1].y < 15) items[k].y = items[k - 1].y + 15;
      ctx.save();
      ctx.font = '700 11px ' + ChartKit.fontMono();
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      items.forEach(it => {
        const y = Math.max(a.top, Math.min(a.bottom, it.y));
        ctx.lineWidth = 4;
        ctx.strokeStyle = ChartKit.css('--bg');
        ctx.strokeText(it.text, it.x + 8, y);
        ctx.fillStyle = it.color;
        ctx.fillText(it.text, it.x + 8, y);
      });
      ctx.restore();
    }
  },

  drawCompare(A) {
    const { rows, lines } = FuelView.compareLines(A);
    if (!rows.length) return;
    const yms = rows.map(r => r.ym);
    const datasets = lines.map(l => {
      const s = FuelView.style(l.id);
      return { type: 'line', label: FuelView.name(l.id), data: l.index.map(v => (v == null ? null : +v.toFixed(1))),
        borderColor: s.color, backgroundColor: s.color, borderWidth: s.width, borderDash: s.dash, pointRadius: 0,
        pointHoverRadius: 4, tension: 0.2, spanGaps: false, _raw: l.values, _id: l.id };
    });
    const textColor = id => (lines.find(l => l.id === id).kind === 'rider' ? FuelView.style(id).color : ChartKit.css('--ink'));
    UI.chart('fuel-chart', {
      type: 'line',
      data: { labels: yms, datasets },
      options: {
        layout: { padding: { top: 12, right: 64 } },
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { grid: { display: false }, border: { color: ChartKit.css('--axis') }, ticks: { autoSkip: false, maxRotation: 0, callback: ChartKit.monthTicks(yms) } },
          y: { border: { display: false }, ticks: { callback: v => Fmt.num(v) }, title: { display: true, text: t('fuel.axis.index'), font: { weight: '600' } } }
        },
        plugins: {
          tooltip: {
            callbacks: {
              title: items => t('fuel.tip.title', { bill: Fmt.monthYear(yms[items[0].dataIndex]), market: Fmt.monthYear(Calc.billMonth(rows[items[0].dataIndex])) }),
              label: item => {
                const ds = item.dataset, raw = ds._raw[item.dataIndex];
                const id = ds._id;
                const val = id === 'FCA' || id === 'PPCA' ? Fmt.cents(raw, 2) + ' ' + t('fuel.unit.perKwh') : FuelView.money(raw, FuelView.unitOf(id));
                return ' ' + ds.label + ': ' + Fmt.num(item.raw) + ' (' + val + ')';
              }
            }
          },
          epHLine: { value: 100 },   // the start line; the axis title and footnote name it, so its label can't cover the line ends
          epFuelEndLabels: { labels: lines.map(l => Fmt.num(l.index[l.index.length - 1])), colors: lines.map(l => textColor(l.id)) }
        }
      },
      plugins: [ChartKit.hLine, FuelView.endLabels]
    });
  },

  drawEstimate(A) {
    const E = FuelView.estimate(A);
    if (!E.pts.length) return;
    const rows = E.pts.map(p => p.row), yms = rows.map(r => r.ym);
    const c = v => (v == null ? null : +(v * 100).toFixed(2));
    const ink = ChartKit.css('--ink-2'), fuel = ChartKit.css('--c-fuel');
    UI.chart('fuel-est', {
      type: 'line',
      data: {
        labels: yms,
        datasets: [
          // The range: the oil line filled down to the gas line (dataset 1).
          { label: t('fuel.est.oil'), data: E.pts.map(p => c(p.oil)), borderColor: ink, borderWidth: 1.5, borderDash: [6, 4],
            backgroundColor: ChartKit.css('--band'), fill: '+1', pointRadius: 0, pointHoverRadius: 3, tension: 0.2, order: 3 },
          { label: t('fuel.est.gas'), data: E.pts.map(p => c(p.gas)), borderColor: ink, borderWidth: 1.5, borderDash: [2, 3],
            pointRadius: 0, pointHoverRadius: 3, tension: 0.2, order: 2 },
          { label: FuelView.name('FCA'), data: E.pts.map(p => c(p.rider)), borderColor: fuel, backgroundColor: fuel, borderWidth: 3,
            pointRadius: E.pts.map(p => (p.where === 'above' ? 4 : 0)), pointBackgroundColor: fuel, pointBorderColor: ChartKit.css('--bg'),
            pointBorderWidth: 1.5, pointHoverRadius: 4, tension: 0.2, order: 1 }
        ]
      },
      options: {
        layout: { padding: { top: 12, right: 8 } },
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { grid: { display: false }, border: { color: ChartKit.css('--axis') }, ticks: { autoSkip: false, maxRotation: 0, callback: ChartKit.monthTicks(yms) } },
          y: { beginAtZero: true, border: { display: false }, ticks: { callback: v => Fmt.num(v) + '¢' }, title: { display: true, text: t('fuel.axis.cents'), font: { weight: '600' } } }
        },
        plugins: {
          tooltip: {
            itemSort: (a, b) => b.datasetIndex - a.datasetIndex,   // the fuel charge first
            callbacks: {
              title: items => Fmt.monthYear(yms[items[0].dataIndex]),
              label: item => ' ' + item.dataset.label + ': ' + Fmt.num(item.raw, 2) + '¢'
            }
          }
        }
      }
    });
  }
};
