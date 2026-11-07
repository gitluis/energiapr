/* EnergíaPR — views-consumption.js: Consumption (DESIGN.md §5.2, VISUAL-DESIGN.md §8.2). */
'use strict';

registerView('consumption', {
  render(A) {
    const C = ConsumptionView;
    const d = C.data(A);
    return [C.head(A, d), C.tiles(A, d), C.seasonCard(A, d), C.tierCard(A, d), C.yoyTable(A, d)].join('');
  },
  after(A) { ConsumptionView.drawSeason(A, ConsumptionView.data(A)); }
});

const ConsumptionView = {
  data(A) {
    const trend = Calc.trend(A.rows, A.pairs);
    const kpis = Calc.kpis(A.rows, A.pairs);
    const season = Calc.seasonality(A.rows, A.pairs);
    const filled = season.filter(s => s.value != null);
    const peak = filled.reduce((a, b) => (b.value > a.value ? b : a), filled[0]);
    const low = filled.reduce((a, b) => (b.value < a.value ? b : a), filled[0]);
    const tiers = A.threshold == null ? [] : Calc.tiers(A.rows, A.periods);
    return { trend, kpis, season, peak, low, tiers, bench: ConsumptionView.benchmark() };
  },

  benchmark() {
    const R = window.Reference && Reference.householdKwh;
    if (!R) return null;
    const row = R.rows.find(r => r.id === R.benchmark);
    return row ? { row, perDay: row.kwhPerMonth / R.daysPerMonth } : null;
  },

  monthName(m) { return Fmt.month('2026-' + String(m).padStart(2, '0')); },
  monthLong(m) {
    return new Intl.DateTimeFormat(locale(), { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, m - 1, 15)));
  },
  range(A) { return Fmt.monthYear(A.rows[0].ym) + ' – ' + Fmt.monthYear(A.latest.ym); },
  trendChip(trend) {
    if (!trend) return '';
    const tone = trend.dir === 'rising' ? 'warn' : (trend.dir === 'falling' ? 'ok' : 'neutral');
    return UI.chip(t('cons.trend.' + trend.dir) + ' · ' + t('cons.trend.window', { n: trend.n }), tone);
  },

  /* ---------- 1. Header ---------- */
  head(A, d) {
    if (!isDetailed()) {
      return `<section class="cons-head"><div class="eyebrow">${escapeHtml(t('cons.eyebrow', { range: ConsumptionView.range(A), n: A.rows.length }))}</div>
        ${d.trend ? `<div class="chips">${ConsumptionView.trendChip(d.trend)}</div>` : ''}</section>`;
    }
    const s = [tHtml('cons.detailed.avg', { month: Fmt.num(d.kpis.avgMonth), day: Fmt.num(d.kpis.avgDay, 1), n: A.rows.length })];
    if (d.trend) {
      s.push(tHtml('cons.detailed.trend.' + d.trend.dir, { n: d.trend.n, pct: Fmt.pct(Math.abs(d.trend.rel)) }));
    }
    const days = A.rows.map(r => r.days);
    return `<section class="cons-head detailed">
      <div class="eyebrow">${escapeHtml(t('cons.eyebrow', { range: ConsumptionView.range(A), n: A.rows.length }))}</div>
      <p class="lead">${s.join(' ')}</p>
      <p class="second">${escapeHtml(t('cons.detailed.perDayNote', { min: Math.min.apply(null, days), max: Math.max.apply(null, days) }))}</p>
    </section>`;
  },

  /* ---------- 2. Stat tiles ---------- */
  tiles(A, d) {
    const k = d.kpis;
    const tiles = [
      UI.statTile(t('cons.tile.avgMonth'), Fmt.num(k.avgMonth), t('unit.kwh')),
      UI.statTile(t('cons.tile.avgDay'), Fmt.num(k.avgDay, 1), t('unit.kwhDay'))
    ];
    if (k.highest) tiles.push(UI.statTile(t('cons.tile.highest', { month: Fmt.monthYear(k.highest.ym) }), Fmt.num(k.highest.kwhDay, 1), t('unit.kwhDay'), { tone: 'peak' }));
    if (k.lowest) tiles.push(UI.statTile(t('cons.tile.lowest', { month: Fmt.monthYear(k.lowest.ym) }), Fmt.num(k.lowest.kwhDay, 1), t('unit.kwhDay')));
    if (isDetailed() && d.trend) {
      tiles.push(UI.statTile(t('cons.tile.trend', { n: d.trend.n }), t('cons.trend.' + d.trend.dir), '',
        { subHtml: escapeHtml(t('cons.tile.trendSub', { pct: (d.trend.rel >= 0 ? '+' : '−') + Fmt.pct(Math.abs(d.trend.rel)) })) }));
    }
    const note = isDetailed() && k.excluded
      ? `<p class="small muted">${escapeHtml(t('cons.detailed.excluded', { n: k.excluded }))}</p>` : '';
    return `<section class="tiles-wrap"><div class="tiles${tiles.length === 5 ? ' five' : ''}">${tiles.join('')}</div>${note}</section>`;
  },

  /* ---------- 3. kWh a day, by month ---------- */
  seasonCard(A, d) {
    const legend = [{ label: t('unit.kwhDay'), kind: 'bar' }, { label: t('cons.legend.peak'), kind: 'peak' },
      { label: t('cons.legend.season'), kind: 'season' }];
    if (d.bench) legend.push({ label: t('cons.legend.bench'), kind: 'dash' });
    const years = new Set(A.rows.map(r => r.ym.slice(0, 4))).size;
    const foot = [t('cons.foot.avg.' + (years > 1 ? 'many' : 'one')), A.pairs.length ? t('cons.foot.spread') : null,
      d.bench ? t('cons.foot.bench', { kwh: Fmt.num(d.bench.row.kwhPerMonth) }) : null].filter(Boolean).join(' · ');
    let notes = '';
    if (isDetailed()) {
      notes += `<div class="note"><h3>${escapeHtml(t('cons.note.month.title'))}</h3><p>${escapeHtml(t('cons.note.month.text'))}</p></div>`;
      if (A.pairs.length) notes += `<div class="note"><h3>${escapeHtml(t('cons.note.spread.title'))}</h3><p>${escapeHtml(t('cons.note.spread.text'))}</p></div>`;
      if (d.bench) {
        notes += `<div class="note"><h3>${escapeHtml(t('cons.note.bench.title'))}</h3><p>${escapeHtml(t('cons.note.bench.text', { kwh: Fmt.num(d.bench.row.kwhPerMonth), day: Fmt.num(d.bench.perDay, 1) }))}
          <a href="${escapeAttr(d.bench.row.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('cons.note.bench.source', { years: d.bench.row.years.map(y => y.year).join('–') }))}</a></p></div>`;
      }
    }
    return UI.card({
      title: t('cons.season.title'),
      subtitle: isDetailed() && d.peak ? escapeHtml(t('cons.season.sub', {
        peak: ConsumptionView.monthLong(d.peak.m), peakV: Fmt.num(d.peak.value, 1), low: ConsumptionView.monthLong(d.low.m), lowV: Fmt.num(d.low.value, 1)
      })) : '',
      legend,
      bodyHtml: UI.chartBox('cons-season', t('cons.season.aria', {
        peak: ConsumptionView.monthLong(d.peak.m), peakV: Fmt.num(d.peak.value, 1), low: ConsumptionView.monthLong(d.low.m), lowV: Fmt.num(d.low.value, 1)
      }), 380),
      footnote: isDetailed() ? '' : escapeHtml(foot),
      notesHtml: notes
    });
  },

  drawSeason(A, d) {
    const vals = d.season.map(s => (s.value == null ? null : +s.value.toFixed(1)));
    const peakIdx = d.peak ? d.peak.m - 1 : -1;
    const top = Math.max.apply(null, vals.filter(v => v != null).concat(d.bench ? [d.bench.perDay] : []));
    UI.chart('cons-season', {
      type: 'bar',
      data: {
        labels: d.season.map(s => ConsumptionView.monthName(s.m)),
        datasets: [{
          data: vals,
          backgroundColor: vals.map((v, i) => (i === peakIdx ? ChartKit.css('--peak') : ChartKit.css('--bar'))),
          borderRadius: 5, maxBarThickness: 64
        }]
      },
      options: {
        layout: { padding: { top: 32, right: 8 } },
        scales: {
          x: { grid: { display: false }, border: { color: ChartKit.css('--axis') } },
          y: { beginAtZero: true, suggestedMax: Math.ceil(top * 1.12), border: { display: false },
            title: { display: true, text: t('unit.kwhDay'), font: { weight: '600' } } }
        },
        plugins: {
          tooltip: { callbacks: { label: item => ' ' + Fmt.num(item.raw, 1) + ' ' + t('unit.kwhDay') } },
          epBands: { bands: [{ from: 5, to: 9, colorVar: '--season', labelColorVar: '--season-ink', label: t('cons.legend.season') }] },
          epBarValues: { datasetIndex: 0, format: v => Fmt.num(v, 1) },
          epHLine: d.bench ? { value: d.bench.perDay, label: t('cons.benchLabel', { v: Fmt.num(d.bench.perDay, 1) }) } : {}
        }
      },
      plugins: [ChartKit.bands, ChartKit.barValues, ChartKit.hLine]
    });
  },

  /* ---------- 4. First <threshold> kWh vs the rest ---------- */
  periodName(p) {
    const from = Fmt.monthYear(p.firstRow.ym), to = Fmt.monthYear(p.lastRow.ym);
    return from === to ? from : from + ' – ' + to;
  },
  premiumChip(tr, th) {
    if (tr.premium > 0) {
      return UI.chip(t('cons.tier.premium', { cents: Fmt.num(tr.premium * 100, 2) + '¢', th: Fmt.num(th), month: Fmt.money(tr.premiumMonthly) }), 'warn');
    }
    if (tr.premium < 0) return UI.chip(t('cons.tier.discount', { cents: Fmt.num(-tr.premium * 100, 2) + '¢', th: Fmt.num(th) }), 'ok');
    return UI.chip(t('cons.tier.same'), 'ok');
  },
  tierBar(tr, max, th) {
    const w1 = tr.avgK1 / max * 100, w2 = tr.avgK2 / max * 100;
    return `<div class="tier-bar" role="img" aria-label="${escapeAttr(t('cons.tier.aria', { k1: Fmt.num(tr.avgK1), k2: Fmt.num(tr.avgK2), th: Fmt.num(th) }))}">
      <span class="seg1" style="width:${w1.toFixed(2)}%"><span>${escapeHtml(Fmt.num(tr.avgK1))}</span></span>
      <span class="seg2" style="width:${w2.toFixed(2)}%"><span>${escapeHtml(Fmt.num(tr.avgK2))}</span></span>
    </div>`;
  },

  tierCard(A, d) {
    if (!d.tiers.length) return '';
    const th = A.threshold;
    const max = Math.max.apply(null, d.tiers.map(x => x.avgK1 + x.avgK2));
    const legend = [{ label: t('cons.tier.first', { th: Fmt.num(th) }), kind: 'light' }, { label: t('cons.tier.rest', { th: Fmt.num(th) }), kind: 'bar' }];
    if (!isDetailed()) {
      const rows = d.tiers.map(tr => `<div class="tier-row">
        <div class="tier-label"><strong>${escapeHtml(ConsumptionView.periodName(tr.period))}</strong>
          <span class="muted small">${escapeHtml(t('cons.tier.avgOf', { n: tr.n }))}</span></div>
        ${ConsumptionView.tierBar(tr, max, th)}
        <div class="tier-chip">${ConsumptionView.premiumChip(tr, th)}</div>
      </div>`).join('');
      return UI.card({ title: t('cons.tier.title', { th: Fmt.num(th) }), legend, bodyHtml: `<div class="tier-rows">${rows}</div>`,
        footnote: escapeHtml(t('cons.tier.foot')) });
    }
    const cards = d.tiers.map(tr => {
      const tbl = UI.table(
        [{ label: '' }, { label: t('cons.tier.col.kwh'), num: true }, { label: t('cons.tier.col.cost'), num: true }, { label: t('cons.tier.col.price'), num: true }],
        [
          [escapeHtml(t('cons.tier.first', { th: Fmt.num(th) })), escapeHtml(Fmt.num(tr.avgK1)), escapeHtml(Fmt.money(tr.avgD1)), escapeHtml(Fmt.num(tr.t1 * 100, 3) + '¢')],
          [escapeHtml(t('cons.tier.rest', { th: Fmt.num(th) })), escapeHtml(Fmt.num(tr.avgK2)), escapeHtml(Fmt.money(tr.avgD2)), escapeHtml(Fmt.num(tr.t2 * 100, 3) + '¢')],
          [`<strong>${escapeHtml(t('cons.tier.all'))}</strong>`, `<strong>${escapeHtml(Fmt.num(tr.avgK1 + tr.avgK2))}</strong>`, `<strong>${escapeHtml(Fmt.money(tr.avgD))}</strong>`, '']
        ]);
      const sentence = tr.premium > 0
        ? tHtml('cons.tier.sentence.premium', { cents: Fmt.num(tr.premium * 100, 2) + '¢', th: Fmt.num(th), month: Fmt.money(tr.premiumMonthly) })
        : (tr.premium < 0 ? tHtml('cons.tier.sentence.discount', { cents: Fmt.num(-tr.premium * 100, 2) + '¢', th: Fmt.num(th) })
          : tHtml('cons.tier.sentence.same', { th: Fmt.num(th) }));
      return `<div class="tier-compare">
        <h3>${escapeHtml(ConsumptionView.periodName(tr.period))} <span class="muted small">${escapeHtml(t('cons.tier.avgOf', { n: tr.n }))}</span></h3>
        ${ConsumptionView.tierBar(tr, max, th)}
        ${tbl}
        <p>${sentence}</p>
      </div>`;
    }).join('');
    return UI.card({
      title: t('cons.tier.title', { th: Fmt.num(th) }),
      subtitle: escapeHtml(t('cons.tier.sub', { th: Fmt.num(th) })),
      legend,
      bodyHtml: `<div class="tier-compares">${cards}</div>`,
      notesHtml: `<div class="note"><h3>${escapeHtml(t('cons.note.basePart.title'))}</h3><p>${escapeHtml(t('cons.note.basePart.text'))}</p></div>`
    });
  },

  /* ---------- 5. Year over year ---------- */
  yoyTable(A) {
    const rows = Calc.yoy(A.rows, A.pairs);
    if (!rows.length) return '';
    const noteChip = n => (n === 'estimated' ? UI.chip(t('status.estimated'), 'est')
      : n === 'catchUp' ? UI.chip(t('status.catchUp'), 'info') : UI.chip(t('status.corrected'), 'corr'));
    const changeCell = v => {
      const cls = Math.round(v * 100) === 0 ? '' : (v > 0 ? 'up' : 'down');
      return `<span class="chg ${cls}">${escapeHtml(Fmt.delta(v))}</span>`;
    };
    let cols, body;
    if (!isDetailed()) {
      cols = [{ label: t('cons.yoy.col.month') }, { label: t('cons.yoy.col.this'), num: true }, { label: t('cons.yoy.col.before'), num: true },
        { label: t('cons.yoy.col.change'), num: true }, { label: t('cons.yoy.col.note') }];
      body = rows.map(y => [
        escapeHtml(Fmt.monthYear(y.row.ym)), escapeHtml(Fmt.num(y.row.kwh)), escapeHtml(Fmt.num(y.prev.kwh)),
        changeCell(y.change), y.notes.map(noteChip).join(' ')
      ]);
    } else {
      cols = [{ label: t('cons.yoy.col.month') }, { label: t('cons.yoy.col.this'), num: true }, { label: t('cons.yoy.col.thisDay'), num: true },
        { label: t('cons.yoy.col.before'), num: true }, { label: t('cons.yoy.col.beforeDay'), num: true },
        { label: t('cons.yoy.col.changeDay'), num: true }, { label: t('cons.yoy.col.note') }];
      body = rows.map(y => [
        escapeHtml(Fmt.monthYear(y.row.ym)), escapeHtml(Fmt.num(y.row.kwh)), escapeHtml(Fmt.num(y.row.kwhDay, 1)),
        escapeHtml(Fmt.num(y.prev.kwh)), escapeHtml(Fmt.num(y.prev.kwhDay, 1)), changeCell(y.changeDay),
        y.notes.length ? escapeHtml(y.notes.map(n => t('cons.yoy.longNote.' + n)).join(' ')) : ''
      ]);
    }
    const note = isDetailed() ? `<p class="table-note">${escapeHtml(t('cons.yoy.detailNote'))}</p>` : '';
    return UI.expander('cons-yoy', t('cons.yoy.show'), t('cons.yoy.hide'), UI.table(cols, body) + note);
  }
};
