/* EnergíaPR — views-home.js: Home (DESIGN.md §5.1, VISUAL-DESIGN.md §8.1). */
'use strict';

registerView('home', {
  render(A) {
    const H = HomeView;
    return [
      H.hero(A),
      H.flags(A),
      H.chartCard(A),
      H.billsTable(A)
    ].join('');
  },
  after(A) { HomeView.drawChart(A); }
});

const HomeView = {
  /** "+4.8%" with a sign */
  signedPct(v, digits) {
    const s = Fmt.pct(Math.abs(v), digits == null ? 1 : digits);
    return (v > 0.00005 ? '+' : (v < -0.00005 ? '−' : '')) + s;
  },
  href(view) { return Views[view] ? '#/' + view : null; },

  /* ---------- 1. Hero + total due ---------- */
  hero(A) {
    const r = A.latest;
    const i = A.rows.length - 1;
    const cmp = Calc.comparisons(A.rows, i);
    const owed = Calc.owed(r);
    const month = Fmt.monthYear(r.ym);
    const readings = HomeView.href('readings');

    let left;
    if (!isDetailed()) {
      const chips = [];
      if (cmp.prev) {
        const txt = t('home.vsPrev', { delta: Fmt.delta(cmp.prev.change), month: Fmt.month(cmp.prev.ym) });
        chips.push(cmp.prev.estimated
          ? UI.chip(txt + ' · ' + t('home.prevEstimated', { month: Fmt.month(cmp.prev.ym) }), 'warn', { href: readings, icon: 'warn' })
          : UI.chip(txt, 'neutral'));
      }
      if (cmp.lastYear) chips.push(UI.chip(t('home.vsLastYear', { delta: Fmt.delta(cmp.lastYear.change), month: Fmt.monthYear(cmp.lastYear.ym) }), 'neutral'));
      left = `<section class="card home-hero" aria-label="${escapeAttr(t('home.heroLabel', { month }))}">
        <div class="eyebrow">${escapeHtml(t('home.eyebrow', { month, days: t('unit.days', { n: r.days }) }))}</div>
        <div class="hero-figs">
          <div class="hero-main"><span class="hero-kwh fig">${escapeHtml(Fmt.num(r.kwh))}</span><span class="hero-unit">${escapeHtml(t('unit.kwh'))}</span></div>
          <div class="hero-side">
            <div><span class="hero-side-fig fig">${escapeHtml(Fmt.num(r.kwhDay, 1))}</span> <span class="muted">${escapeHtml(t('unit.kwhDay'))}</span></div>
            <div><span class="hero-side-fig fig">${escapeHtml(Fmt.cents(r.allIn))}</span> <span class="muted">${escapeHtml(t('home.centsAllIn'))}</span></div>
          </div>
        </div>
        ${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}
      </section>`;
    } else {
      const s = [];
      s.push(`<p class="lead">${tHtml('home.detailed.lead', { kwh: Fmt.num(r.kwh), month, perDay: Fmt.num(r.kwhDay, 1) })}</p>`);
      const more = [];
      if (cmp.prev) more.push(tHtml('home.detailed.vsPrev.' + HomeView.dir(cmp.prev.change), { pct: Fmt.pct(Math.abs(cmp.prev.change)), month: Fmt.monthYear(cmp.prev.ym) }));
      if (cmp.lastYear) more.push(tHtml('home.detailed.vsLy.' + HomeView.dir(cmp.lastYear.change), { pct: Fmt.pct(Math.abs(cmp.lastYear.change)), month: Fmt.monthYear(cmp.lastYear.ym) }));
      if (cmp.prev && cmp.prev.estimated) {
        more.push(tHtml('home.detailed.prevEstimated', { month: Fmt.monthYear(cmp.prev.ym) }) +
          (readings ? ` <a href="${readings}">${escapeHtml(t('home.detailed.seeReadings'))}</a>` : ''));
      }
      more.push(tHtml('home.detailed.charges', { amount: Fmt.money(r.current), cents: Fmt.cents(r.allIn) }));
      s.push(`<p class="second">${more.join(' ')}</p>`);
      left = `<section class="card home-hero detailed" aria-label="${escapeAttr(t('home.heroLabel', { month }))}">
        <div class="eyebrow">${escapeHtml(t('home.eyebrow', { month, days: t('unit.days', { n: r.days }) }))}</div>${s.join('')}</section>`;
    }
    return `<div class="home-top">${left}${HomeView.totalCard(r, owed)}</div>`;
  },

  dir(v) { return Math.round(v * 100) === 0 ? 'same' : (v > 0 ? 'up' : 'down'); },

  totalCard(r, owed) {
    const due = r.due ? t('home.total.eyebrowDue', { date: Fmt.date(r.due) }) : t('home.total.eyebrow');
    if (!owed) {
      return `<section class="card total-card"><div class="eyebrow">${escapeHtml(t('home.total.charges'))}</div>
        <div class="total-fig fig">${escapeHtml(Fmt.money(r.current))}</div></section>`;
    }
    let line;
    if (Math.abs(owed.carried) < 0.005) {
      line = isDetailed()
        ? `<p class="total-line tone-ok">${UI.icon('ok')}<span>${tHtml('home.detailed.total.nothing')}</span></p>`
        : `<p class="total-line tone-ok">${UI.icon('ok')}<span>${escapeHtml(t('home.total.nothingCarried'))}</span></p>`;
    } else if (owed.carried > 0) {
      line = isDetailed()
        ? `<p class="total-line tone-warn">${UI.icon('warn')}<span>${tHtml('home.detailed.total.carried', { carried: Fmt.money(owed.carried), total: Fmt.money(owed.total) })}</span></p>`
        : `<p class="total-line tone-warn">${UI.icon('warn')}<span>${escapeHtml(t('home.total.carried', { amount: Fmt.money(owed.carried) }))}</span></p>
           <p class="small muted">${escapeHtml(t('home.total.thisPeriod', { amount: Fmt.money(r.raw.charges.current) }))}</p>`;
    } else {
      line = isDetailed()
        ? `<p class="total-line tone-ok">${UI.icon('ok')}<span>${tHtml('home.detailed.total.credit', { credit: Fmt.money(-owed.carried), total: Fmt.money(owed.total) })}</span></p>`
        : `<p class="total-line tone-ok">${UI.icon('ok')}<span>${escapeHtml(t('home.total.credit', { amount: Fmt.money(-owed.carried) }))}</span></p>
           <p class="small muted">${escapeHtml(t('home.total.thisPeriod', { amount: Fmt.money(r.raw.charges.current) }))}</p>`;
    }
    return `<section class="card total-card">
      <div class="eyebrow">${escapeHtml(due)}</div>
      <div class="total-fig fig">${escapeHtml(Fmt.money(owed.total))}</div>
      ${line}
    </section>`;
  },

  /* ---------- 2. Flags (only when true) ---------- */
  flags(A) {
    const L = State.detailLevel, out = [];
    const readings = HomeView.href('readings');
    const r = A.latest;
    if (r.readingType === 'estimated') {
      out.push(UI.flag(tHtml('home.flag.latestEstimated', { date: r.due ? Fmt.date(r.due) : '—' }), 'warn', readings));
    }
    if (A.estimated.length) {
      const html = tHtml('home.' + L + '.flag.estimated', { n: A.estimated.length, total: A.rows.length }) +
        (L === 'detailed' && readings ? ' ' + escapeHtml(t('home.detailed.flag.seeReadings')) : '');
      out.push(UI.flag(html, 'warn', readings));
    }
    A.gaps.forEach(g => {
      out.push(UI.flag(tHtml('home.' + L + '.flag.gap', { months: g.missing.map(Fmt.monthYear).join(', '), n: g.missing.length }), 'warn'));
    });
    A.rateChanges.forEach(rc => {
      out.push(UI.flag(tHtml('home.' + L + '.flag.rate.' + (rc.pct >= 0 ? 'up' : 'down'), {
        month: Fmt.monthYear(rc.row.ym), pct: HomeView.signedPct(rc.pct), pctAbs: Fmt.pct(Math.abs(rc.pct), 1), pctAll: HomeView.signedPct(rc.pctAll)
      }), 'info'));
    });
    const fuel = Calc.fuelShare(r);
    if (fuel && fuel.biggest) out.push(UI.flag(tHtml('home.' + L + '.flag.fuel', { pct: Fmt.pct(fuel.share) }), 'info'));
    return out.length ? `<section class="flags" aria-label="${escapeAttr(t('home.flagsLabel'))}">${out.join('')}</section>` : '';
  },

  /* ---------- 3. Last 24 bills ---------- */
  chartRows(A) { return A.rows.slice(-24); },

  chartCard(A) {
    const rows = HomeView.chartRows(A);
    const r = A.latest;
    const legend = [{ label: t('home.legend.kwh'), kind: 'bar' }];
    if (rows.some(x => x.readingType === 'estimated')) legend.push({ label: t('status.estimated'), kind: 'est' });
    if (rows.some(x => x.corrected)) legend.push({ label: t('status.corrected'), kind: 'corr' });
    legend.push({ label: t('home.legend.price'), kind: 'line' });
    const marks = A.rateChanges.filter(rc => rows.indexOf(rc.row) > 0);
    if (marks.length) legend.push({ label: t('home.legend.newRates'), kind: 'band' });
    let notes = '';
    if (isDetailed()) {
      notes = `<div class="note"><h3>${escapeHtml(t('home.note.kwh.title'))}</h3><p>${escapeHtml(t('home.note.kwh.text'))}</p></div>`;
      if (marks.length) {
        notes += `<div class="note"><h3>${escapeHtml(t('home.note.band.title'))}</h3><p>${escapeHtml(t('home.note.band.text', { month: Fmt.monthYear(marks[0].row.ym) }))}</p></div>`;
      }
    }
    return UI.card({
      title: t('home.chart.title', { n: rows.length }),
      subtitle: isDetailed() ? escapeHtml(t('home.chart.sub')) : '',
      legend,
      bodyHtml: UI.chartBox('home-chart', t('home.chart.aria', { n: rows.length, kwh: Fmt.num(r.kwh), cents: Fmt.cents(r.allIn) }), 320),
      footnote: isDetailed() ? '' : escapeHtml(t('home.chart.footnote')),
      notesHtml: notes
    });
  },

  drawChart(A) {
    const rows = HomeView.chartRows(A);
    const hatch = ChartKit.hatch();
    const bar = ChartKit.css('--bar');
    const yms = rows.map(r => r.ym);
    const marks = ChartKit.periodMarks(A, rows);
    const price = rows.map(r => +(r.allIn * 100).toFixed(2));
    UI.chart('home-chart', {
      type: 'bar',
      data: {
        labels: yms,
        datasets: [
          {
            type: 'bar', label: t('home.legend.kwh'), data: rows.map(r => r.kwh), yAxisID: 'y', order: 3,
            backgroundColor: rows.map(r => (r.readingType === 'estimated' ? hatch : bar)),
            borderColor: rows.map(r => (r.readingType === 'estimated' ? ChartKit.css('--est-line') : bar)),
            borderWidth: rows.map(r => (r.readingType === 'estimated' ? 1.5 : 0)),
            borderRadius: 4, maxBarThickness: 34
          },
          {
            type: 'line', label: '', data: price, yAxisID: 'y2', order: 2,
            borderColor: ChartKit.css('--bg'), borderWidth: 7, pointRadius: 0, pointHoverRadius: 0, tension: 0.25
          },
          {
            type: 'line', label: t('home.legend.price'), data: price, yAxisID: 'y2', order: 1,
            borderColor: ChartKit.css('--ink'), borderWidth: 2.5, tension: 0.25,
            pointRadius: rows.map((r, i) => (i === rows.length - 1 ? 4.5 : 0)),
            pointBackgroundColor: ChartKit.css('--ink'), pointBorderColor: ChartKit.css('--bg'), pointBorderWidth: 2
          }
        ]
      },
      options: {
        layout: { padding: { top: 26, right: 8 } },
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { grid: { display: false }, border: { color: ChartKit.css('--axis') }, ticks: { autoSkip: false, maxRotation: 0, callback: ChartKit.monthTicks(yms) } },
          y: { beginAtZero: true, position: 'left', border: { display: false }, ticks: { callback: v => Fmt.num(v) },
            title: { display: true, text: t('unit.kwh'), font: { weight: '600' } } },
          y2: { beginAtZero: true, position: 'right', grid: { display: false }, border: { display: false },
            ticks: { callback: v => Fmt.num(v) + '¢' }, title: { display: true, text: t('home.axisCents'), font: { weight: '600' } } }
        },
        plugins: {
          tooltip: {
            filter: item => item.datasetIndex !== 1,
            callbacks: {
              title: items => Fmt.monthYear(yms[items[0].dataIndex]),
              label: item => item.datasetIndex === 0
                ? ' ' + Fmt.num(item.raw) + ' ' + t('unit.kwh') + (rows[item.dataIndex].readingType === 'estimated' ? ' · ' + t('status.estimated') : '') + (rows[item.dataIndex].corrected ? ' · ' + t('status.corrected') : '')
                : ' ' + Fmt.num(item.raw, 1) + '¢ ' + t('home.perKwh')
            }
          },
          epRatePeriods: marks,
          epOutline: { indices: rows.map((r, i) => (r.corrected ? i : -1)).filter(i => i >= 0), datasetIndex: 0 },
          epEndLabel: { datasetIndex: 2, text: Fmt.cents(rows[rows.length - 1].allIn) }
        }
      },
      plugins: [ChartKit.ratePeriods, ChartKit.outline, ChartKit.endLabel]
    });
  },

  /* ---------- 4. All bills ---------- */
  billsTable(A) {
    const cols = [
      { label: t('home.col.bill') }, { label: t('home.col.days'), num: true }, { label: t('unit.kwh'), num: true },
      { label: t('unit.kwhDay'), num: true }, { label: t('home.col.reading') }, { label: t('home.col.charges'), num: true },
      { label: t('home.col.cents'), num: true }
    ];
    const rows = A.rows.slice().reverse().map(r => [
      escapeHtml(Fmt.monthYear(r.ym)),
      escapeHtml(Fmt.num(r.days)),
      escapeHtml(Fmt.num(r.kwh)),
      escapeHtml(Fmt.num(r.kwhDay, 1)),
      UI.statusChip(r) + (r.warnings && r.warnings.length ? ' ' + UI.chip(t('status.warning'), 'warn') : ''),
      escapeHtml(Fmt.money(r.current)),
      escapeHtml(Fmt.cents(r.allIn))
    ]);
    const note = isDetailed() && A.corrected.length ? `<p class="table-note">${escapeHtml(t('home.table.note'))}</p>` : '';
    return UI.expander('home-bills', t('home.table.show'), t('home.table.hide'), UI.table(cols, rows) + note);
  }
};
