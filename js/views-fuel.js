/* EnergíaPR — views-fuel.js: Fuel Check tab teaser (DESIGN.md §5.4, VISUAL-DESIGN.md §8.4).
 * The full Fuel Check page (#33) replaces this file. Until then the tab shows the fuel charge per kWh on the latest
 * bill, how it moved (vs 3 months ago and vs last year), a bill-by-bill line, and a "More on this page soon" card.
 * No market prices here: the bills alone. */
'use strict';

registerView('fuel', {
  render(A) {
    return [FuelView.charge(A), FuelView.soon()].join('');
  },
  after(A) { FuelView.drawChart(A); }
});

const FuelView = {
  MAX: 24,
  data(A) { return Calc.fuelTeaser(A.rows, FuelView.MAX); },
  rate(r) { return Fmt.cents(r, 2); },

  /* ---------- 1. The fuel charge ---------- */
  charge(A) {
    const f = FuelView.data(A);
    if (!f) {
      return `<section class="card fuel-charge" aria-label="${escapeAttr(t('tab.fuel'))}">
        <p class="muted">${escapeHtml(t('fuel.teaser.none'))}</p>
      </section>`;
    }
    const L = f.latest;
    const month = Fmt.monthYear(L.ym);
    const pills = [['vs3', f.vs3], ['vs12', f.vs12]].filter(x => x[1]).map(([k, v]) => {
      const d = Fmt.dir(v.change);
      const sign = d === 'up' ? '+' : (d === 'down' ? '−' : '');
      const pct = sign + Fmt.pct(d === 'same' ? 0 : Math.abs(v.change));
      const aria = t('fuel.teaser.vsAria', { pct, label: t('fuel.teaser.' + k), month: Fmt.monthYear(v.ym), rate: FuelView.rate(v.rate) });
      return `<li class="fuel-vs" aria-label="${escapeAttr(aria)}">${UI.icon({ up: 'up', down: 'down', same: 'minus' }[d])}<strong class="fig">${escapeHtml(pct)}</strong><span>${escapeHtml(t('fuel.teaser.' + k))}</span></li>`;
    }).join('');
    const amount = Calc.sum(L.row.charges.clauses.filter(c => c.code === 'FCA').map(c => c.amount));
    const explain = isDetailed()
      ? `<div class="fuel-explain">
          <p>${tHtml('fuel.teaser.detailed.paid', { month, rate: FuelView.rate(L.rate), amount: Fmt.money(amount) })}</p>
          <p>${escapeHtml(t('fuel.teaser.detailed.quarterly'))}</p>
        </div>`
      : '';
    return `<section class="card fuel-charge" aria-label="${escapeAttr(t('fuel.teaser.cardLabel', { month }))}">
      <div class="fuel-head">
        <div class="eyebrow">${escapeHtml(t('fuel.teaser.eyebrow', { month }))}</div>
        <div class="fuel-fig fig">${escapeHtml(FuelView.rate(L.rate))}</div>
        <div class="fuel-per">${escapeHtml(t('fuel.teaser.perKwh'))}</div>
        ${pills ? `<ul class="fuel-vs-list" aria-label="${escapeAttr(t('fuel.teaser.vsLabel'))}">${pills}</ul>` : ''}
      </div>
      <div class="fuel-line">
        <div class="eyebrow">${escapeHtml(t('fuel.teaser.chartTitle'))}</div>
        ${UI.chartBox('fuel-chart', FuelView.aria(f), 220)}
      </div>
      ${explain}
    </section>`;
  },

  /** The chart's summary for screen readers; with Explain on it also names the highest and lowest bills. */
  aria(f) {
    const p = f.points;
    let s = t('fuel.teaser.chartAria', { n: p.length, from: Fmt.monthYear(p[0].ym), to: Fmt.monthYear(f.latest.ym), last: FuelView.rate(f.latest.rate) });
    if (isDetailed() && f.maxRate !== f.minRate) {
      s += ' ' + t('fuel.teaser.chartAriaMarks', { hi: FuelView.rate(f.maxRate), hiMonth: Fmt.monthYear(f.maxYm),
        lo: FuelView.rate(f.minRate), loMonth: Fmt.monthYear(f.minYm) });
    }
    return s;
  },

  /** The bill-by-bill line. With Explain on, the highest and lowest bills get an ink dot in a white ring and a label;
   *  when the latest bill is one of them, it keeps its own end point and its label says so instead. */
  drawChart(A) {
    const f = FuelView.data(A);
    if (!f) return;
    const p = f.points, last = p.length - 1;
    const yms = p.map(x => x.ym);
    const fuel = ChartKit.css('--c-fuel'), ink = ChartKit.css('--ink'), bg = ChartKit.css('--bg');
    const marks = isDetailed();
    const marked = i => marks && (i === f.highest || i === f.lowest);
    const word = k => t('fuel.teaser.' + k);
    const endText = FuelView.rate(f.latest.rate) + (marks && f.latestIs ? ' (' + word(f.latestIs) + ')' : '');
    const labels = [];
    const hi = f.maxRate * 100, lo = f.minRate * 100, span = Math.max(hi - lo, 0.2);
    if (marks && f.highest != null) labels.push({ index: f.highest, text: FuelView.rate(f.maxRate) + ' (' + word('highest') + ')', below: false });
    if (marks && f.lowest != null) labels.push({ index: f.lowest, text: FuelView.rate(f.minRate) + ' (' + word('lowest') + ')', below: true });
    UI.chart('fuel-chart', {
      type: 'line',
      data: {
        labels: yms,
        datasets: [{
          label: t('tab.fuel'), data: p.map(x => +(x.rate * 100).toFixed(3)),
          borderColor: fuel, borderWidth: 3, tension: 0,
          pointRadius: p.map((x, i) => (marked(i) ? 6.5 : (i === last ? 5 : 3))),
          pointHoverRadius: p.map((x, i) => (marked(i) ? 7.5 : (i === last ? 6 : 5))),
          pointBackgroundColor: p.map((x, i) => (marked(i) ? ink : (i === last ? bg : fuel))),
          pointBorderColor: p.map((x, i) => (marked(i) ? bg : fuel)),
          pointBorderWidth: p.map((x, i) => (marked(i) ? 2.5 : (i === last ? 3 : 0)))
        }]
      },
      options: {
        layout: { padding: { top: 28, bottom: marks ? 4 : 0, left: 4, right: 8 } },
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { grid: { display: false }, border: { color: ChartKit.css('--axis') }, ticks: { autoSkip: true, maxRotation: 0, callback: ChartKit.monthTicks(yms) } },
          // Room under the lowest point for its label, and above the highest for its own (and the end label).
          y: { suggestedMin: lo - span * 0.55, suggestedMax: hi + span * 0.25, border: { display: false },
            ticks: { maxTicksLimit: 5, callback: v => Fmt.num(v, Number.isInteger(v) ? 0 : 1) + '¢' } }
        },
        plugins: {
          tooltip: {
            callbacks: {
              title: items => Fmt.monthYear(yms[items[0].dataIndex]),
              label: item => {
                const i = item.dataIndex;
                const extra = marks && (i === f.highest || (i === last && f.latestIs === 'highest')) ? ' · ' + word('highest')
                  : (marks && (i === f.lowest || (i === last && f.latestIs === 'lowest')) ? ' · ' + word('lowest') : '');
                return ' ' + t('fuel.teaser.tipRate', { rate: FuelView.rate(p[i].rate) }) + extra;
              }
            }
          },
          epEndLabel: { datasetIndex: 0, text: endText },
          epPointLabels: { datasetIndex: 0, items: labels }
        }
      },
      plugins: [ChartKit.endLabel, ChartKit.pointLabels]
    });
  },

  /* ---------- 2. More on this page soon (decorative tiles, hidden from screen readers) ---------- */
  soon() {
    const art = {
      market: '<svg class="fuel-art" viewBox="0 0 200 96" preserveAspectRatio="none"><polyline class="a" points="8,70 40,62 72,66 104,48 136,52 168,36 192,40"/><polyline class="b" points="8,78 40,74 72,58 104,62 136,40 168,28 192,22"/></svg>',
      estimate: '<svg class="fuel-art" viewBox="0 0 200 96" preserveAspectRatio="none"><path class="band" d="M8 40 L60 30 L110 44 L160 24 L192 30 L192 76 L160 70 L110 82 L60 72 L8 80 Z"/><polyline class="a" points="8,60 60,52 110,62 160,46 192,50"/></svg>',
      prove: '<div class="fuel-lines"><span></span><span></span><span></span><span></span></div>'
    };
    const tiles = ['market', 'estimate', 'prove'].map(k => `<li class="fuel-soon-tile">
        <div class="fuel-soon-pic" aria-hidden="true">${art[k]}</div>
        <div class="fuel-soon-text"><span>${escapeHtml(t('fuel.teaser.soon.' + k))}</span>${isDetailed()
          ? `<span class="muted">${escapeHtml(t('fuel.teaser.soon.' + k + '.more'))}</span>` : ''}</div>
      </li>`).join('');
    return `<section class="card fuel-soon" aria-labelledby="fuel-soon-title">
      <div class="fuel-soon-head"><h2 class="card-title" id="fuel-soon-title">${escapeHtml(t('fuel.teaser.soon.title'))}</h2>${UI.chip(t('fuel.teaser.soon.chip'), 'info')}</div>
      <ul class="fuel-soon-tiles">${tiles}</ul>
    </section>`;
  }
};
