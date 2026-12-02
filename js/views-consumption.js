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
  _data: null,
  /** The chart shows at most this many months, the latest ones (as Home's chart). */
  MAX_MONTHS: 24,
  // Each month on "kWh a day, by month" gets at least this many px, so its bar is wider than its value
  // ("47.3" at 11 px) and neighbouring values never run together (#102). More months than fit scroll sideways.
  SLOT_PX: 42,
  AXIS_PX: 60,
  _dataOf: null,
  /** Everything the page draws from one analysis; computed once and reused by render and after (and level / language changes). */
  data(A) {
    if (ConsumptionView._dataOf === A) return ConsumptionView._data;
    const trend = Calc.trend(A.rows, A.pairs);
    const kpis = Calc.kpis(A.rows, A.pairs, A.history, ConsumptionView.MAX_MONTHS);   // bills + the printed-history months on the chart (#104, #258)
    const line = Calc.timeline(A.rows, A.pairs, ConsumptionView.MAX_MONTHS, A.history);   // printed-history months fill the gaps (#104)
    // The amber bar is the Highest tile's month (a bill, or a month from a bill's printed history), so the tile
    // and the chart always agree (-1 when it isn't on the chart: older than the latest months, or no Highest at all).
    const h = kpis.highest;
    const peakIdx = h ? line.findIndex(s => (h.month ? s.history === h.month : s.row === h)) : -1;
    const runs = ConsumptionView.seasonRuns(line);
    const clipped = !!line.length && kpis.from < line[0].ym;   // older months (bills or history) left off the chart
    const tiers = A.threshold == null ? [] : Calc.tiers(A.rows, A.periods);
    ConsumptionView._dataOf = A;
    ConsumptionView._data = { trend, kpis, line, peakIdx, runs, clipped, tiers, bench: ConsumptionView.benchmark() };
    return ConsumptionView._data;
  },

  benchYears(b) { return b.row.years.map(y => y.year).join('–'); },

  benchmark() {
    const R = window.Reference && Reference.householdKwh;
    if (!R) return null;
    const row = R.rows.find(r => r.id === R.benchmark);
    return row ? { row, perDay: row.kwhPerMonth / R.daysPerMonth } : null;
  },

  /** Runs of AC-season months (Jun–Oct) in the timeline, as index ranges. */
  seasonRuns(line) {
    const runs = [];
    line.forEach((s, i) => {
      const m = +s.ym.slice(5, 7);
      if (m < 6 || m > 10) return;
      const r = runs[runs.length - 1];
      if (r && r.to === i - 1) r.to = i; else runs.push({ from: i, to: i });
    });
    return runs;
  },
  range(A, d) {
    const from = Fmt.monthYear(d.kpis.from || A.rows[0].ym), to = Fmt.monthYear(A.latest.ym);
    return from === to ? from : from + ' – ' + to;
  },
  /** Change across the trend window relative to the fitted value at its start ("start to end"), not to the window's mean. */
  startToEnd(trend) {
    const span = trend.slope * (trend.n - 1);
    const start = trend.mean - span / 2;
    return start > 0 ? span / start : trend.rel;
  },
  trendChip(trend) {
    if (!trend) return '';
    const tone = trend.dir === 'rising' ? 'warn' : (trend.dir === 'falling' ? 'ok' : 'neutral');
    return UI.chip(t('cons.trend.' + trend.dir) + ' · ' + t('cons.trend.window', { n: trend.n }), tone);
  },

  /* ---------- 1. Header ---------- */
  /** "Oct 2024 – Feb 2026 · 17 months (5 bills)" with printed-history months, else "Oct 2025 – Feb 2026 · 5 bills". */
  eyebrow(A, d) {
    const range = ConsumptionView.range(A, d), n = A.rows.length;
    return d.kpis.historyMonths ? t('cons.eyebrowMonths', { range, n, months: d.kpis.months }) : t('cons.eyebrow', { range, n });
  },
  head(A, d) {
    if (!isDetailed()) {
      return `<section class="cons-head"><div class="eyebrow">${escapeHtml(ConsumptionView.eyebrow(A, d))}</div>
        ${d.trend ? `<div class="chips">${ConsumptionView.trendChip(d.trend)}</div>` : ''}</section>`;
    }
    const avg = { month: Fmt.num(d.kpis.avgMonth), day: Fmt.num(d.kpis.avgDay, 1), n: A.rows.length, months: d.kpis.months };
    const s = [tHtml(d.kpis.historyMonths ? 'cons.detailed.avgMonths' : 'cons.detailed.avg', avg)];
    if (d.trend) {
      s.push(tHtml('cons.detailed.trend.' + d.trend.dir, { n: d.trend.n, pct: Fmt.pct(Math.abs(ConsumptionView.startToEnd(d.trend))) }));
    }
    const days = A.rows.map(r => r.days);
    return `<section class="cons-head detailed">
      <div class="eyebrow">${escapeHtml(ConsumptionView.eyebrow(A, d))}</div>
      <p class="lead">${s.join(' ')}</p>
      <p class="second">${escapeHtml(t('cons.detailed.perDayNote', { min: Math.min.apply(null, days), max: Math.max.apply(null, days) }))}</p>
    </section>`;
  },

  /* ---------- 2. Stat tiles ---------- */
  tiles(A, d) {
    const k = d.kpis;
    const perDay = t(isDetailed() ? 'unit.kwhDay' : 'unit.kwhDayShort');   // short next to a number with Explain off (#208)
    const tiles = [
      UI.statTile(t('cons.tile.avgMonth'), Fmt.num(k.avgMonth), t('unit.kwh')),
      UI.statTile(t('cons.tile.avgDay'), Fmt.num(k.avgDay, 1), perDay)
    ];
    if (k.highest) tiles.push(UI.statTile(t('cons.tile.highest', { month: Fmt.monthYear(k.highest.ym) }), Fmt.num(k.highest.kwhDay, 1), perDay));
    if (k.lowest) tiles.push(UI.statTile(t('cons.tile.lowest', { month: Fmt.monthYear(k.lowest.ym) }), Fmt.num(k.lowest.kwhDay, 1), perDay));
    if (isDetailed() && d.trend) {
      const ch = ConsumptionView.startToEnd(d.trend);
      tiles.push(UI.statTile(t('cons.tile.trend', { n: d.trend.n }), t('cons.trend.' + d.trend.dir), '',
        { subHtml: escapeHtml(t('cons.tile.trendSub', { pct: (ch >= 0 ? '+' : '−') + Fmt.pct(Math.abs(ch)) })) }));
    }
    const note = isDetailed() && k.excluded
      ? `<p class="small muted">${escapeHtml(t('cons.detailed.excluded', { n: k.excluded }))}</p>` : '';
    return `<section class="tiles-wrap"><div class="tiles${tiles.length === 5 ? ' five' : ''}">${tiles.join('')}</div>${note}</section>`;
  },

  /* ---------- 3. kWh a day, by month ---------- */
  seasonCard(A, d) {
    const legend = [{ label: t('unit.kwhDay'), kind: 'bar' }];
    const hist = d.line.filter(s => s.history);
    if (hist.length) legend.push({ label: t('status.history'), kind: 'light' });
    if (d.peakIdx >= 0) legend.push({ label: t('cons.legend.peak'), kind: 'peak' });
    if (d.runs.length) legend.push({ label: t('cons.legend.season'), kind: 'season' });
    if (d.bench) legend.push({ label: t('cons.legend.bench'), kind: 'dash' });
    const foot = [t(hist.length ? 'cons.foot.perMonth' : 'cons.foot.perBill'), hist.length ? t('history.foot', { n: hist.length }) : null, d.clipped ? t('cons.foot.latest', { n: ConsumptionView.MAX_MONTHS }) : null,
      A.pairs.length ? t('cons.foot.spread') : null,
      d.bench ? t('cons.foot.bench', { kwh: Fmt.num(d.bench.row.kwhPerMonth), years: ConsumptionView.benchYears(d.bench) }) : null].filter(Boolean).join(' · ');
    let notes = '';
    if (isDetailed()) {
      notes += `<div class="note"><h3>${escapeHtml(t('cons.note.month.title'))}</h3><p>${escapeHtml(t('cons.note.month.text'))}</p></div>`;
      if (d.clipped) {
        const n = ConsumptionView.MAX_MONTHS;
        notes += `<div class="note"><h3>${escapeHtml(t('cons.note.latest.title', { n }))}</h3><p>${escapeHtml(t('cons.note.latest.text', { n }))}</p></div>`;
      }
      if (A.pairs.length) notes += `<div class="note"><h3>${escapeHtml(t('cons.note.spread.title'))}</h3><p>${escapeHtml(t('cons.note.spread.text'))}</p></div>`;
      if (hist.length) notes += UI.historyNote(A, hist.map(s => s.history), t('cons.note.history.days'));
      if (d.bench) {
        notes += `<div class="note"><h3>${escapeHtml(t('cons.note.bench.title'))}</h3><p>${escapeHtml(t('cons.note.bench.text', { kwh: Fmt.num(d.bench.row.kwhPerMonth), day: Fmt.num(d.bench.perDay, 1) }))}
          <a href="${escapeAttr(d.bench.row.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('cons.note.bench.source', { years: ConsumptionView.benchYears(d.bench) }))}</a>${d.bench.row.url2
            ? ` <a href="${escapeAttr(d.bench.row.url2)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('cons.note.bench.source2'))}</a>` : ''}</p></div>`;
      }
    }
    const k = d.kpis;
    const pl = k.highest && k.lowest ? {
      peak: Fmt.monthYear(k.highest.ym), peakV: Fmt.num(k.highest.kwhDay, 1), low: Fmt.monthYear(k.lowest.ym), lowV: Fmt.num(k.lowest.kwhDay, 1)
    } : null;
    return UI.card({
      title: t('cons.season.title'),
      subtitle: isDetailed() && pl ? escapeHtml(t('cons.season.sub', pl)) : '',
      legend,
      bodyHtml: UI.chartBox('cons-season', pl ? t(hist.length ? 'cons.season.ariaMonths' : 'cons.season.aria', pl) : t('cons.season.title'), 380,
        d.line.length * ConsumptionView.SLOT_PX + ConsumptionView.AXIS_PX),
      footnote: isDetailed() ? '' : escapeHtml(foot),
      notesHtml: notes
    });
  },

  drawSeason(A, d) {
    const line = d.line, yms = line.map(s => s.ym), peakIdx = d.peakIdx;
    const vals = line.map(s => (s.value == null ? null : +s.value.toFixed(1)));
    const top = Math.max.apply(null, vals.filter(v => v != null).concat(d.bench ? [d.bench.perDay] : []));
    // Label every band wide enough for the words; if none is, label the widest.
    const runs = d.runs;
    const widest = runs.reduce((a, r) => (a && a.to - a.from >= r.to - r.from ? a : r), null);
    const bands = runs.map(r => ({ from: r.from, to: r.to, colorVar: '--season', labelColorVar: '--season-ink',
      label: (r.to - r.from >= 2 || r === widest) ? t('cons.legend.season') : '' }));
    UI.chart('cons-season', {
      type: 'bar',
      data: {
        labels: yms.map(ym => Fmt.monthYear(ym)),
        datasets: [{
          data: vals,
          backgroundColor: vals.map((v, i) => (i === peakIdx ? ChartKit.css(line[i].history ? '--peak-light' : '--peak')   // a history month stays lighter, amber or not
            : (line[i].history ? ChartKit.css('--bar-light') : ChartKit.css('--bar')))),
          borderRadius: 5, maxBarThickness: 64
        }]
      },
      options: {
        layout: { padding: { top: 32, right: 8 } },
        scales: {
          x: { grid: { display: false }, border: { color: ChartKit.css('--axis') },
            ticks: { autoSkip: false, maxRotation: 0, callback: ChartKit.monthTicks(yms) } },
          y: { beginAtZero: true, suggestedMax: Math.ceil(top * 1.12), border: { display: false },
            title: { display: true, text: t('unit.kwhDay'), font: { weight: '600' } } }
        },
        plugins: {
          tooltip: { filter: item => item.raw != null, callbacks: {
            title: items => Fmt.monthYear(yms[items[0].dataIndex]),
            label: item => ' ' + Fmt.num(item.raw, 1) + ' ' + t('unit.kwhDay') + (line[item.dataIndex].history ? ' · ' + t('status.history') : '') } },
          epBands: { bands },
          epBarValues: { datasetIndex: 0, format: v => Fmt.num(v, 1), first: peakIdx },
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
    // No bill in this period went above the threshold, so its tier-2 rate was never printed (Calc falls back to tier 1).
    if (!(tr.avgK2 > 0)) return UI.chip(t('cons.tier.unseen', { th: Fmt.num(th) }), 'neutral');
    if (tr.premium > 0) {
      return UI.chip(t('cons.tier.premium', { cents: Fmt.cents(tr.premium, 2), th: Fmt.num(th), month: Fmt.money(tr.premiumMonthly) }), 'warn');
    }
    if (tr.premium < 0) return UI.chip(t('cons.tier.discount', { cents: Fmt.cents(-tr.premium, 2), th: Fmt.num(th) }), 'ok');
    return UI.chip(t('cons.tier.same'), 'ok');
  },
  tierBar(tr, max, th) {
    const w1 = max > 0 ? tr.avgK1 / max * 100 : 0, w2 = max > 0 ? tr.avgK2 / max * 100 : 0;
    // A segment too narrow for its number shows none (the aria label and the Detailed table carry it) instead of a clipped one.
    const seg = (cls, w, v) => `<span class="${cls}" style="width:${w.toFixed(2)}%">${w >= 8 ? `<span>${escapeHtml(Fmt.num(v))}</span>` : ''}</span>`;
    return `<div class="tier-bar" role="img" aria-label="${escapeAttr(t('cons.tier.aria', { k1: Fmt.num(tr.avgK1), k2: Fmt.num(tr.avgK2), th: Fmt.num(th) }))}">
      ${seg('seg1', w1, tr.avgK1)}
      ${seg('seg2', w2, tr.avgK2)}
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
          [escapeHtml(t('cons.tier.first', { th: Fmt.num(th) })), escapeHtml(Fmt.num(tr.avgK1)), escapeHtml(Fmt.money(tr.avgD1)), escapeHtml(Fmt.cents(tr.t1, 3))],
          [escapeHtml(t('cons.tier.rest', { th: Fmt.num(th) })), escapeHtml(Fmt.num(tr.avgK2)), escapeHtml(Fmt.money(tr.avgD2)), escapeHtml(tr.avgK2 > 0 ? Fmt.cents(tr.t2, 3) : Fmt.NONE)],
          [`<strong>${escapeHtml(t('cons.tier.all'))}</strong>`, `<strong>${escapeHtml(Fmt.num(tr.avgK1 + tr.avgK2))}</strong>`, `<strong>${escapeHtml(Fmt.money(tr.avgD))}</strong>`, '']
        ]);
      const sentence = !(tr.avgK2 > 0) ? tHtml('cons.tier.sentence.unseen', { th: Fmt.num(th) }) : tr.premium > 0
        ? tHtml('cons.tier.sentence.premium', { cents: Fmt.cents(tr.premium, 2), th: Fmt.num(th), month: Fmt.money(tr.premiumMonthly) })
        : (tr.premium < 0 ? tHtml('cons.tier.sentence.discount', { cents: Fmt.cents(-tr.premium, 2), th: Fmt.num(th) })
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
      const dir = Fmt.dir(v);
      const cls = dir === 'up' || dir === 'down' ? dir : '';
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
