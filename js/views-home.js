/* EnergíaPR — views-home.js: Home (DESIGN.md §5.1, VISUAL-DESIGN.md §8.1). */
'use strict';

registerView('home', {
  render(A) {
    const H = HomeView;
    return [
      H.hero(A),
      H.flags(A),
      H.chartCard(A),
      H.more(A)
    ].join('');
  },
  after(A, root) { HomeView.drawChart(A); HomeView.wireWhatIf(A, root); }
});

const HomeView = {
  /** "+4.8%" with a sign */
  signedPct(v, digits) {
    const s = Fmt.pct(Math.abs(v), digits == null ? 1 : digits);
    return (v > 0.00005 ? '+' : (v < -0.00005 ? '−' : '')) + s;
  },
  href(view) { return Views[view] ? '#/' + view : null; },
  /** "Jan 2025 and Jul 2026" / "ene 2025 y jul 2026" */
  list(items) {
    return typeof Intl.ListFormat === 'function'
      ? new Intl.ListFormat(locale(), { type: 'conjunction' }).format(items)
      : items.join(', ');
  },

  /* ---------- 1. Hero + total due ---------- */
  hero(A) {
    const r = A.latest;
    const i = A.rows.length - 1;
    const cmp = Calc.comparisons(A.rows, i);
    const owed = Calc.owed(r);
    const month = Fmt.monthYear(r.ym);
    const readings = HomeView.href('readings');
    const eyebrow = `<div class="eyebrow">${escapeHtml(t('home.eyebrow', { month, days: t('unit.days', { n: r.days }) }))}</div>`;
    const label = escapeAttr(t('home.heroLabel', { month }));

    let left;
    if (!isDetailed()) {
      const chips = [];
      if (cmp.prev) {
        const txt = t('home.simple.vsPrev', { delta: Fmt.delta(cmp.prev.change), month: Fmt.month(cmp.prev.ym) });
        chips.push(cmp.prev.estimated
          ? UI.chip(txt + ' · ' + t('home.simple.prevEstimated', { month: Fmt.month(cmp.prev.ym) }), 'warn', { href: readings, icon: 'warn' })
          : UI.chip(txt, 'neutral'));
      }
      if (cmp.lastYear) chips.push(UI.chip(t('home.simple.vsLastYear', { delta: Fmt.delta(cmp.lastYear.change), month: Fmt.monthYear(cmp.lastYear.ym) }), 'neutral'));
      left = `<section class="card home-hero" aria-label="${label}">
        ${eyebrow}
        <div class="hero-figs">
          <div class="hero-main"><span class="hero-kwh fig">${escapeHtml(Fmt.num(r.kwh))}</span><span class="hero-unit">${escapeHtml(t('unit.kwh'))}</span></div>
          <div class="hero-side">
            <div><span class="hero-side-fig fig">${escapeHtml(Fmt.num(r.kwhDay, 1))}</span> <span class="muted">${escapeHtml(t('unit.kwhDay'))}</span></div>
            <div><span class="hero-side-fig fig">${escapeHtml(Fmt.cents(r.allIn))}</span> <span class="muted">${escapeHtml(t('home.simple.centsAllIn'))}</span></div>
          </div>
        </div>
        ${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}
      </section>`;
    } else {
      const s = [];
      s.push(`<p class="lead">${tHtml('home.detailed.lead', { kwh: Fmt.num(r.kwh), month, perDay: Fmt.num(r.kwhDay, 1) })}</p>`);
      const more = [];
      // A comparison is a sentence only when there is a % to give (no ∞ or NaN against a 0-kWh bill).
      const compare = (c, key) => {
        const d = Fmt.dir(c.change);
        if (d) more.push(tHtml(key + '.' + d, { pct: Fmt.pct(Math.abs(c.change)), month: Fmt.monthYear(c.ym) }));
      };
      if (cmp.prev) compare(cmp.prev, 'home.detailed.vsPrev');
      if (cmp.lastYear) compare(cmp.lastYear, 'home.detailed.vsLy');
      if (cmp.prev && cmp.prev.estimated) {
        // Only an actual reading catches up what the estimate missed (DESIGN.md §5.3).
        const key = r.readingType === 'actual' ? 'home.detailed.prevEstimated' : 'home.detailed.prevEstimatedNoCatchUp';
        more.push(tHtml(key, { month: Fmt.monthYear(cmp.prev.ym) }) +
          (readings ? ` <a href="${readings}">${escapeHtml(t('home.detailed.seeReadings'))}</a>` : ''));
      }
      more.push(r.allIn == null
        ? tHtml('home.detailed.chargesNoKwh', { amount: Fmt.money(r.current) })
        : tHtml('home.detailed.charges', { amount: Fmt.money(r.current), cents: Fmt.cents(r.allIn) }));
      s.push(`<p class="second">${more.join(' ')}</p>`);
      left = `<section class="card home-hero detailed" aria-label="${label}">${eyebrow}${s.join('')}</section>`;
    }
    return `<div class="home-top">${left}${HomeView.totalCard(r, owed)}</div>`;
  },

  totalCard(r, owed) {
    if (!owed) {
      // No balance on the bill: its charges, still with the due date when the bill has one.
      const eyebrow = r.due ? t('home.total.chargesDue', { date: Fmt.date(r.due) }) : t('home.total.charges');
      return `<section class="card total-card"><div class="eyebrow">${escapeHtml(eyebrow)}</div>
        <div class="total-fig fig">${escapeHtml(Fmt.money(r.current))}</div></section>`;
    }
    const due = r.due ? t('home.total.eyebrowDue', { date: Fmt.date(r.due) }) : t('home.total.eyebrow');
    const kind = Math.abs(owed.carried) < 0.005 ? 'nothing' : (owed.carried > 0 ? 'carried' : 'credit');
    const warn = kind === 'carried';
    let lines = `<p class="total-line tone-${warn ? 'warn' : 'ok'}">${UI.icon(warn ? 'warn' : 'ok')}<span>${
      tlHtml('home', 'total.' + kind, { amount: Fmt.money(Math.abs(owed.carried)), total: Fmt.money(owed.total) })}</span></p>`;
    if (kind !== 'nothing' && !isDetailed()) {
      lines += `<p class="small muted">${escapeHtml(t('home.simple.total.thisPeriod', { amount: Fmt.money(r.raw.charges.current) }))}</p>`;
    }
    if (warn) lines += HomeView.paymentPlan();
    return `<section class="card total-card">
      <div class="eyebrow">${escapeHtml(due)}</div>
      <div class="total-fig fig">${escapeHtml(Fmt.money(owed.total))}</div>
      ${lines}
    </section>`;
  },

  /** Where to ask for a payment plan, next to a carried balance (DESIGN.md §5.1): the utility's customer line. */
  paymentPlan() {
    const phone = Profile.readingChannels && Profile.readingChannels.phone;
    if (!phone) return '';
    return `<p class="small">${escapeHtml(t('home.total.paymentPlan', { utility: Profile.utility }))}
      <a href="tel:+${escapeAttr(phone.replace(/\D/g, ''))}">${escapeHtml(phone)}</a></p>`;
  },

  /* ---------- 2. Flags (only when true), in VISUAL-DESIGN.md §8.1 order: estimated · fuel share · rate change ---------- */
  flags(A) {
    const out = [];
    const readings = HomeView.href('readings');
    const r = A.latest;
    if (r.readingType === 'estimated') {
      out.push(UI.flag(r.due
        ? tHtml('home.flag.latestEstimated', { date: Fmt.date(r.due) })
        : tHtml('home.flag.latestEstimatedNoDate'), 'warn', readings));
    }
    if (A.estimated.length) {
      const html = tlHtml('home', 'flag.estimated', { n: A.estimated.length, total: A.rows.length }) +
        (isDetailed() && readings ? ' ' + escapeHtml(t('home.detailed.flag.seeReadings')) : '');
      out.push(UI.flag(html, 'warn', readings));
    }
    A.gaps.forEach(g => {
      out.push(UI.flag(tlHtml('home', 'flag.gap', { months: HomeView.list(g.missing.map(m => Fmt.monthYear(m))), n: g.missing.length }), 'warn'));
    });
    const fuel = Calc.fuelShare(r);
    if (fuel && fuel.biggest) out.push(UI.flag(tlHtml('home', 'flag.fuel', { pct: Fmt.pct(fuel.share) }), 'info'));
    // Only the latest rate change: "new rates since <month>" holds until the next change.
    const rc = A.rateChanges[A.rateChanges.length - 1];
    if (rc) {
      out.push(UI.flag(tlHtml('home', 'flag.rate.' + (rc.pct >= 0 ? 'up' : 'down'), {
        month: Fmt.monthYear(rc.row.ym), pct: HomeView.signedPct(rc.pct), pctAbs: Fmt.pct(Math.abs(rc.pct), 1), pctAll: HomeView.signedPct(rc.pctAll)
      }), 'info'));
    }
    return out.length ? `<section class="flags" aria-label="${escapeAttr(t('home.flagsLabel'))}">${out.join('')}</section>` : '';
  },

  /* ---------- 3. Last 24 bills ---------- */
  /** Bills plus the months known only from a bill's printed history (#104), by month, the latest 24. */
  chartRows(A) {
    const all = A.rows.concat((A.history ? A.history.months : []).map(m => Calc.historyRow(m)));
    all.sort((a, b) => (a.ym < b.ym ? -1 : (a.ym > b.ym ? 1 : (!a.history === !b.history ? 0 : (a.history ? -1 : 1)))));   // ties keep the bills' order
    return all.slice(-24);
  },

  chartCard(A) {
    const rows = HomeView.chartRows(A);
    const r = A.latest;
    const marks = ChartKit.periodMarks(A, rows);   // the same rate-change marks drawChart draws
    const legend = [{ label: t('home.legend.kwh'), kind: 'bar' }];
    const hist = rows.filter(x => x.history);
    if (hist.length) legend.push({ label: t('status.history'), kind: 'light' });
    if (rows.some(x => x.readingType === 'estimated')) legend.push({ label: t('status.estimated'), kind: 'est' });
    if (rows.some(x => x.corrected)) legend.push({ label: t('status.corrected'), kind: 'corr' });
    legend.push({ label: t('home.legend.price'), kind: 'line' });
    if (marks.at.length) legend.push({ label: t('home.legend.newRates'), kind: 'band' });
    let notes = '';
    if (isDetailed()) {
      notes = `<div class="note"><h3>${escapeHtml(t('home.note.kwh.title'))}</h3><p>${escapeHtml(t('home.note.kwh.text'))}</p></div>`;
      if (marks.at.length) {
        const months = HomeView.list(marks.at.map(i => Fmt.monthYear(rows[i].ym)));
        notes += `<div class="note"><h3>${escapeHtml(t('home.note.band.title'))}</h3><p>${escapeHtml(t('home.note.band.text', { months }))}</p></div>`;
      }
      if (hist.length) notes += UI.historyNote(A, hist);
    }
    return UI.card({
      title: t('home.chart.title', { n: rows.length - hist.length }),
      subtitle: isDetailed() ? escapeHtml(t('home.chart.sub')) : '',
      legend,
      bodyHtml: UI.chartBox('home-chart', t('home.chart.aria', { n: rows.length - hist.length, kwh: Fmt.num(r.kwh), cents: Fmt.cents(r.allIn) }), 380),
      footnote: isDetailed() ? '' : escapeHtml(hist.length ? t('home.simple.chart.footnote') + ' · ' + t('history.foot', { n: hist.length }) : t('home.simple.chart.footnote')),
      notesHtml: notes
    });
  },

  drawChart(A) {
    const rows = HomeView.chartRows(A);
    const last = rows[rows.length - 1];
    const hatch = ChartKit.hatch();
    // Chart.js darkens a colour on hover by itself, but not a pattern; made only when a bar needs it
    const hatchHover = rows.some(r => r.readingType === 'estimated') ? ChartKit.hatch(true) : null;
    const bar = ChartKit.css('--bar');
    const barHover = ChartKit.hoverColor(bar);
    const light = ChartKit.css('--bar-light');
    const lightHover = ChartKit.hoverColor(light);
    const fill = (r, est, usual, lt) => (r.readingType === 'estimated' ? est : (r.history ? lt : usual));
    const estLine = ChartKit.css('--est-line');
    const yms = rows.map(r => r.ym);
    const marks = ChartKit.periodMarks(A, rows);
    // A bill with no kWh has no price: a gap in the line, not a point at 0¢.
    const price = rows.map(r => (r.allIn == null ? null : +(r.allIn * 100).toFixed(2)));
    UI.chart('home-chart', {
      type: 'bar',
      data: {
        labels: yms,
        datasets: [
          {
            type: 'bar', label: t('home.legend.kwh'), data: rows.map(r => r.kwh), yAxisID: 'y', order: 3,
            backgroundColor: rows.map(r => fill(r, hatch, bar, light)),
            hoverBackgroundColor: rows.map(r => fill(r, hatchHover, barHover, lightHover)),
            borderColor: rows.map(r => (r.readingType === 'estimated' ? estLine : bar)),
            borderWidth: rows.map(r => (r.readingType === 'estimated' ? 1.5 : 0)),
            borderRadius: 4, maxBarThickness: 40, categoryPercentage: 0.72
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
        layout: { padding: { top: 30, right: 8 } },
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
            filter: item => item.datasetIndex !== 1 && item.raw != null,
            callbacks: {
              title: items => Fmt.monthYear(yms[items[0].dataIndex]),
              label: item => item.datasetIndex === 0
                ? ' ' + Fmt.num(item.raw) + ' ' + t('unit.kwh') + (rows[item.dataIndex].readingType === 'estimated' ? ' · ' + t('status.estimated') : '') + (rows[item.dataIndex].corrected ? ' · ' + t('status.corrected') : '') + (rows[item.dataIndex].history ? ' · ' + t('status.history') : '')
                : ' ' + Fmt.num(item.raw, 1) + '¢ ' + t('home.perKwh')
            }
          },
          epRatePeriods: marks,
          epOutline: { indices: rows.map((r, i) => (r.corrected ? i : -1)).filter(i => i >= 0), datasetIndex: 0 },
          epEndLabel: { datasetIndex: 2, text: last.allIn == null ? '' : Fmt.cents(last.allIn) }
        }
      },
      plugins: [ChartKit.ratePeriods, ChartKit.outline, ChartKit.endLabel]
    });
  },

  /* ---------- 4. Under the chart: "Show all bills", then "What if…" (#163); each pill opens its own body ---------- */
  more(A) {
    const pill = (id, show, hide) => {
      const open = !!UI._open[id];
      return `<button type="button" class="pill-btn" data-expander="${id}" aria-expanded="${open}" aria-controls="exp-${id}"
        data-show="${escapeAttr(show)}" data-hide="${escapeAttr(hide)}"><span>${escapeHtml(open ? hide : show)}</span>${UI.icon('chevron')}</button>`;
    };
    const body = (id, html) => `<div class="exp-body" id="exp-${id}"${UI._open[id] ? '' : ' hidden'}>${html}</div>`;
    const ok = Calc.whatIfOk(A);
    return `<div class="expander home-more">
      <div class="pill-row">${pill('home-bills', t('home.table.show'), t('home.table.hide'))}${ok ? pill('home-whatif', t('home.whatIf.pill'), t('home.whatIf.pillHide')) : ''}</div>
      ${body('home-bills', HomeView.billsTable(A))}
      ${ok ? body('home-whatif', HomeView.whatIfCard(A)) : ''}
    </div>`;
  },

  /* ---------- What if (#163): the latest bill with more or less kWh, priced with its own rates ---------- */
  /** Quick picks, as a share of the bill's kWh: 10% less, 25% less, 10% more. */
  WHATIF_PICKS: [['less10', 0.9], ['less25', 0.75], ['more10', 1.1]],
  WHATIF_STEP: 50,
  WHATIF_MAX: 99999,

  whatIfCard(A) {
    const r = A.latest;
    const month = Fmt.monthYear(r.ym);
    const w = Calc.whatIf(A, r.kwh);
    // With Explain on: a few short facts beside the difference, in the space under the bars (no paragraph).
    let facts = '';
    if (isDetailed()) {
      const q = Calc.whatIfRates(A), same = A.threshold == null || Math.abs(q.above - q.below) < 0.00005;
      const items = [t('home.whatIf.fact.fixed', { fixed: Fmt.money(q.fixed) })].concat(same
        ? [t('home.whatIf.fact.each', { c: Fmt.cents(q.below) })]
        : [t('home.whatIf.fact.first', { th: Fmt.num(A.threshold), c: Fmt.cents(q.below) }), t('home.whatIf.fact.after', { c: Fmt.cents(q.above) })]);
      facts = `<ul class="whatif-facts" id="whatif-facts">${items.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>`;
    }
    const bar = (cls, label, id, gap) => `<div class="whatif-row">
        <span class="whatif-name">${escapeHtml(label)}</span>
        <span class="whatif-track"><span class="whatif-fill ${cls}" id="${id}-bar" style="width:100%"></span>${gap ? `<span class="whatif-gap" id="whatif-gap" hidden></span><span class="whatif-diff" id="whatif-diff" aria-live="polite">${escapeHtml(HomeView.whatIfDiff(w).text)}</span>` : ''}</span>
        <span class="whatif-amt fig" id="${id}-amt">${escapeHtml(Fmt.money(w.real))}</span>
      </div>`;
    const picks = HomeView.WHATIF_PICKS.map(([key, f]) =>
      `<button type="button" class="whatif-pick" data-kwh="${Math.round(r.kwh * f)}" aria-pressed="false">${escapeHtml(t('home.whatIf.pick.' + key))}</button>`).join('');
    const step = n => t(n < 0 ? 'home.whatIf.minus' : 'home.whatIf.plus', { n: Fmt.num(HomeView.WHATIF_STEP) });
    const body = `<div class="whatif" id="whatif">
      <div class="whatif-label" id="whatif-label">${escapeHtml(t('home.whatIf.label'))}</div>
      <div class="whatif-ctrl">
        <div class="whatif-picks" role="group" aria-labelledby="whatif-label">${picks}</div>
        <div class="whatif-field">
          <button type="button" class="whatif-step" data-step="-1" aria-label="${escapeAttr(step(-1))}">−</button>
          <label class="whatif-box"><span class="sr-only">${escapeHtml(t('home.whatIf.field'))}</span>
            <input type="text" inputmode="numeric" autocomplete="off" id="whatif-kwh" class="fig" value="${escapeAttr(Fmt.num(r.kwh))}">
            <span class="whatif-unit">${escapeHtml(t('unit.kwh'))}</span></label>
          <button type="button" class="whatif-step" data-step="1" aria-label="${escapeAttr(step(1))}">+</button>
        </div>
      </div>
      <div class="whatif-bars">${bar('real', t('home.whatIf.yourBill', { month }), 'whatif-real')}${bar('sim', t('home.whatIf.whatIf'), 'whatif-sim', true)}
        ${facts ? `<div class="whatif-foot">${facts}</div>` : ''}
      </div>
    </div>`;
    return UI.card({
      title: t('home.whatIf.title'),
      subtitle: escapeHtml(t(isDetailed() ? 'home.whatIf.subDetailed' : 'home.whatIf.sub', { month })),
      bodyHtml: body,
      extraClass: 'whatif-card'
    });
  },

  /** The difference under the bars: its words and its tone (ok when it's less, warn when it's more). */
  whatIfDiff(w) {
    if (Math.abs(w.diff) < 0.005) return { text: t('home.whatIf.same'), tone: 'same' };
    return w.diff < 0
      ? { text: t('home.whatIf.less', { amount: Fmt.money(-w.diff) }), tone: 'ok' }
      : { text: t('home.whatIf.more', { amount: Fmt.money(w.diff) }), tone: 'warn' };
  },

  /** Digits typed in the field → kWh (null when there are none). */
  whatIfParse(text) {
    const n = parseInt(String(text).replace(/[^0-9]/g, ''), 10);
    return isNaN(n) ? null : Math.min(n, HomeView.WHATIF_MAX);
  },

  /** Live updates without a re-render. Nothing is saved: the card starts at the bill's kWh on every visit. */
  wireWhatIf(A, root) {
    const field = $('#whatif-kwh', root);
    if (!field) return;
    const r = A.latest;
    let kwh = r.kwh;
    const update = (k, rewrite) => {
      kwh = Math.max(0, Math.min(HomeView.WHATIF_MAX, Math.round(k)));
      const w = Calc.whatIf(A, kwh);
      const top = Math.max(w.real, w.total, 0.01);
      if (rewrite) field.value = Fmt.num(kwh);
      const d = HomeView.whatIfDiff(w), gap = $('#whatif-gap', root), diff = $('#whatif-diff', root);
      diff.textContent = d.text;
      // The amount goes inside the gap when it fits. When it doesn't, both bars shrink by the same factor to make
      // room for it right after the longer bar, so the comparison stays true. Widths come from the track and the
      // target %, not the bars' boxes, which may still be animating.
      const trackW = diff.parentNode.clientWidth || 1, labelW = diff.offsetWidth;
      let realW = Math.max(w.real, 0) / top * 100, simW = Math.max(w.total, 0) / top * 100;
      const inGap = d.tone !== 'same' && labelW + 8 <= trackW * Math.abs(realW - simW) / 100;
      if (!inGap) { const k = Math.max(0, (trackW - labelW - 8) / trackW); realW *= k; simW *= k; }
      $('#whatif-real-bar', root).style.width = realW.toFixed(2) + '%';
      $('#whatif-sim-bar', root).style.width = simW.toFixed(2) + '%';
      $('#whatif-sim-amt', root).textContent = Fmt.money(w.total);
      // The difference is the gap between the two bar ends: hatched green (less) or amber (more).
      gap.hidden = d.tone === 'same';
      gap.className = 'whatif-gap tone-' + d.tone;
      gap.style.left = Math.min(realW, simW).toFixed(2) + '%';
      gap.style.width = Math.abs(realW - simW).toFixed(2) + '%';
      if (inGap) { diff.style.left = ''; diff.style.right = (100 - Math.max(realW, simW)).toFixed(2) + '%'; }
      else { diff.style.right = ''; diff.style.left = Math.max(realW, simW).toFixed(2) + '%'; }
      diff.className = 'whatif-diff ' + (inGap ? 'in-gap' : 'after') + ' tone-' + d.tone;
      $$('.whatif-pick', root).forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.kwh === kwh)));
    };
    field.addEventListener('input', () => { const k = HomeView.whatIfParse(field.value); if (k != null) update(k, false); });
    field.addEventListener('blur', () => update(kwh, true));
    field.addEventListener('keydown', e => {
      if (e.key === 'Enter') update(kwh, true);
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); update(kwh + (e.key === 'ArrowUp' ? 1 : -1) * HomeView.WHATIF_STEP, true); }
    });
    $$('.whatif-step', root).forEach(b => b.addEventListener('click', () => update(kwh + (+b.dataset.step) * HomeView.WHATIF_STEP, true)));
    $$('.whatif-pick', root).forEach(b => b.addEventListener('click', () => update(+b.dataset.kwh, true)));
    update(kwh, true);
    // The amount's place depends on the track's width: place it again when the card opens or the window resizes.
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => { if (field.isConnected) update(kwh, false); else ro.disconnect(); });
      ro.observe($('#whatif-diff', root).parentNode);
    }
  },

  /* ---------- 5. All bills ---------- */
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
      // "Doesn't add up" only for a failed reconciliation, not for any warning (CLAUDE.md §4).
      UI.statusChip(r) + (Calc.failsReconcile(r.warnings) ? ' ' + UI.chip(t('status.warning'), 'warn') : ''),
      escapeHtml(Fmt.money(r.current)),
      escapeHtml(Fmt.cents(r.allIn))
    ]);
    const note = isDetailed() && A.corrected.length ? `<p class="table-note">${escapeHtml(t('home.table.note'))}</p>` : '';
    return UI.table(cols, rows) + note;
  }
};
