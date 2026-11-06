/* EnergíaPR — views-costs.js: Costs, where the money goes (DESIGN.md §5.4, §7; VISUAL-DESIGN.md §8.4). */
'use strict';

registerView('costs', {
  render(A) {
    const C = CostsView;
    const row = C.selected(A);
    return [
      C.top(A, row),
      C.flags(A),
      C.chartCard(A),
      C.changed(A),
      C.items(A),
      C.why(),
      C.billsTable(A)
    ].join('');
  },
  after(A, root) {
    CostsView.wire(A, root);
    CostsView.drawDonut(A);
    CostsView.drawStack(A);
  }
});

const CostsView = {
  _sel: null,   // id of the bill shown in the breakdown (in memory only; the latest bill by default)

  selected(A) {
    return A.rows.find(r => r.id === CostsView._sel) || A.latest;
  },
  groupName(g) { return t('costs.group.' + g); },
  color(g) { return ChartKit.css('--c-' + g); },
  href(view) { return Views[view] ? '#/' + view : null; },
  list(items) {
    return typeof Intl.ListFormat === 'function'
      ? new Intl.ListFormat(locale(), { type: 'conjunction' }).format(items)
      : items.join(', ');
  },
  /** A rate in ¢ per kWh with enough digits for the small riders: 11.01¢, 8.648¢, 0.085¢ */
  cents(v) {
    if (v == null || !isFinite(v)) return Fmt.NONE;
    const c = v * 100;
    return Fmt.num(c, Math.abs(c) >= 10 ? 2 : 3) + '¢';
  },
  /** An item's rate as shown: ¢ per kWh, or dollars for the fixed charge */
  rate(it, v) { return it.perKwh ? CostsView.cents(v) : (v == null ? Fmt.NONE : Fmt.money(v)); },
  itemName(it) {
    return it.code === 'OTHER' ? (it.label || t('clause.OTHER.name')) : t('clause.' + it.code + '.name');
  },
  vars(A) {
    return { utility: Profile.utility, generator: Profile.generator, owner: Profile.owner,
      regulator: Profile.regulator.short, threshold: Fmt.num(A.threshold), law: Profile.objectionLaw };
  },
  chartRows(A) { return A.rows.slice(-24); },

  /* ---------- 1. This bill, piece by piece + fuel and purchased power ---------- */
  top(A, row) {
    const b = Calc.breakdown(row);
    const month = Fmt.monthYear(row.ym);
    const options = A.rows.slice().reverse().map(r =>
      `<option value="${escapeAttr(r.id)}"${r.id === row.id ? ' selected' : ''}>${escapeHtml(Fmt.monthYear(r.ym))}</option>`).join('');
    const rows = Calc.COST_GROUPS.map(g => {
      const amt = b.groups[g];
      return `<tr>
        <th scope="row"><span class="sw" style="background:var(--c-${g})" aria-hidden="true"></span>${escapeHtml(CostsView.groupName(g))}</th>
        <td class="num">${escapeHtml(Fmt.money(amt))}</td>
        <td class="num muted">${escapeHtml(b.total ? Fmt.pct(amt / b.total) : Fmt.NONE)}</td></tr>`;
    }).join('');
    let lead = '';
    if (isDetailed()) {
      const biggest = Calc.COST_GROUPS.slice().sort((x, y) => b.groups[y] - b.groups[x])[0];
      lead = `<p class="cost-lead">${tHtml('costs.detailed.lead', {
        total: Fmt.money(b.total), month, group: CostsView.groupName(biggest).toLowerCase(),
        amount: Fmt.money(b.groups[biggest]), pct: Fmt.pct(b.total ? b.groups[biggest] / b.total : null)
      })} ${escapeHtml(t('costs.detailed.paper'))}</p>`;
    }
    const aria = t('costs.donut.aria', { month, total: Fmt.money(b.total), parts: Calc.COST_GROUPS.map(g =>
      CostsView.groupName(g) + ' ' + Fmt.money(b.groups[g])).join(', ') });
    const left = `<section class="card cost-break" aria-label="${escapeAttr(t('costs.break.label', { month }))}">
      <div class="break-head">
        <div class="eyebrow">${escapeHtml(t('costs.break.eyebrow', { month }))}</div>
        <label class="bill-pick"><span>${escapeHtml(t('costs.break.pick'))}</span>
          <select id="costs-bill">${options}</select></label>
      </div>
      ${lead}
      <div class="break-body">
        <div class="donut-box" role="img" aria-label="${escapeAttr(aria)}"><canvas id="costs-donut"></canvas></div>
        <table class="break-list"><caption class="sr-only">${escapeHtml(t('costs.break.caption', { month }))}</caption>
          <tbody>${rows}</tbody>
          <tfoot><tr><th scope="row">${escapeHtml(t('costs.break.total'))}</th><td class="num">${escapeHtml(Fmt.money(b.total))}</td><td class="num muted">${escapeHtml(Fmt.pct(1))}</td></tr></tfoot>
        </table>
      </div>
    </section>`;
    return `<div class="costs-top">${left}${CostsView.movingCard(A, row, b)}</div>`;
  },

  movingCard(A, row, b) {
    const month = Fmt.monthYear(row.ym);
    const fuel = CostsView.href('fuel');
    const link = fuel ? `<a class="small" href="${fuel}">${escapeHtml(t('costs.moving.seeFuel'))}</a>` : '';
    const body = isDetailed()
      ? `<p class="moving-text">${tHtml('costs.detailed.moving', { amount: Fmt.money(b.moving), total: Fmt.money(b.total), month })}</p>`
      : `<p class="moving-text">${escapeHtml(t('costs.simple.moving', { month }))}<br>
          <span class="muted">${escapeHtml(t('costs.simple.movingAmount', { amount: Fmt.money(b.moving), total: Fmt.money(b.total) }))}</span></p>`;
    // The two pieces as a share of the whole bill: one bar, the rest in the neutral band colour.
    const share = g => (b.total ? b.groups[g] / b.total : 0);
    const seg = g => `<span style="width:${(Math.max(0, share(g)) * 100).toFixed(2)}%;background:var(--c-${g})"></span>`;
    const aria = t('costs.moving.barAria', { fuel: Fmt.pct(share('fuel')), purchased: Fmt.pct(share('purchased')),
      rest: Fmt.pct(Math.max(0, 1 - share('fuel') - share('purchased'))) });
    const bar = `<div class="share-bar" role="img" aria-label="${escapeAttr(aria)}">${seg('fuel')}${seg('purchased')}</div>
      <ul class="legend share-legend">
        <li><span class="sw sw-c-fuel" aria-hidden="true"></span>${escapeHtml(CostsView.groupName('fuel'))} ${escapeHtml(Fmt.pct(share('fuel')))}</li>
        <li><span class="sw sw-c-purchased" aria-hidden="true"></span>${escapeHtml(CostsView.groupName('purchased'))} ${escapeHtml(Fmt.pct(share('purchased')))}</li>
      </ul>`;
    return `<section class="card moving-card">
      <div class="eyebrow">${escapeHtml(t('costs.moving.eyebrow'))}</div>
      <div class="moving-fig fig">${escapeHtml(Fmt.pct(b.movingShare))}</div>
      ${body}
      ${bar}
      <div class="chips">${UI.chip(t('costs.chip.quarterly'), 'info', { icon: 'info' })}</div>
      ${link}
    </section>`;
  },

  /* ---------- 2. Flags: charges that started or ended (only when true) ---------- */
  flags(A) {
    const items = Calc.lineItems(A.rows);
    const by = (kind) => {
      const m = {};
      items.filter(it => it[kind]).forEach(it => {
        const ym = it[kind].ym;
        (m[ym] = m[ym] || []).push(CostsView.itemName(it));
      });
      return Object.keys(m).sort().map(ym => ({ ym, names: m[ym] }));
    };
    const out = [];
    by('started').forEach(g => out.push(UI.flag(tlHtml('costs', 'flag.started', { month: Fmt.monthYear(g.ym), names: CostsView.list(g.names), n: g.names.length }), 'info')));
    by('ended').forEach(g => out.push(UI.flag(tlHtml('costs', 'flag.ended', { month: Fmt.monthYear(g.ym), names: CostsView.list(g.names), n: g.names.length }), 'info')));
    return out.length ? `<section class="flags" aria-label="${escapeAttr(t('costs.flagsLabel'))}">${out.join('')}</section>` : '';
  },

  /* ---------- 3. Where the money went, bill by bill ---------- */
  chartCard(A) {
    const rows = CostsView.chartRows(A);
    const marks = ChartKit.periodMarks(A, rows);
    const legend = Calc.COST_GROUPS.map(g => ({ label: CostsView.groupName(g), kind: 'c-' + g }));
    if (rows.some(r => r.corrected)) legend.push({ label: t('status.corrected'), kind: 'corr' });
    if (marks.at.length) legend.push({ label: t('home.legend.newRates'), kind: 'band' });
    const notes = isDetailed() && A.corrected.length
      ? `<div class="note"><h3>${escapeHtml(t('costs.note.corrected.title'))}</h3><p>${escapeHtml(t('costs.note.corrected.text'))}</p></div>` : '';
    const last = rows[rows.length - 1];
    return UI.card({
      title: t('costs.chart.title', { n: rows.length }),
      subtitle: isDetailed() ? escapeHtml(t('costs.chart.sub')) : '',
      legend,
      bodyHtml: UI.chartBox('costs-chart', t('costs.chart.aria', { n: rows.length, month: Fmt.monthYear(last.ym), total: Fmt.money(last.current) }), 380),
      footnote: escapeHtml(t('costs.chart.footnote')),
      notesHtml: notes
    });
  },

  /* ---------- 4. What changed (latest rate change, bills on both sides) ---------- */
  changed(A) {
    const rc = A.rateChanges[A.rateChanges.length - 1];
    if (!rc) return '';
    const before = Fmt.monthYear(rc.prevRow.ym), after = Fmt.monthYear(rc.row.ym);
    const sign = v => (v > 0.00005 ? '+' : (v < -0.00005 ? '−' : '')) + Fmt.pct(Math.abs(v), 1);
    const kwh = Fmt.num(rc.kwh);
    let head;
    if (isDetailed()) {
      head = `<p class="changed-lead">${tHtml('costs.detailed.changed.lead', {
        month: after, kwh, old: Fmt.money(rc.oldAll), now: Fmt.money(rc.newAll), pct: sign(rc.pct), pctAll: sign(rc.pctAll) })}</p>`;
    } else {
      head = `<div class="changed-figs">
        <div class="changed-fig"><div class="tile-label">${escapeHtml(t('costs.simple.changed.old'))}</div><div class="tile-value fig">${escapeHtml(Fmt.money(rc.oldAll))}</div></div>
        <div class="changed-arrow" aria-hidden="true">${UI.icon('arrow')}</div>
        <div class="changed-fig"><div class="tile-label">${escapeHtml(t('costs.simple.changed.new'))}</div><div class="tile-value fig">${escapeHtml(Fmt.money(rc.newAll))}</div></div>
      </div>
      <div class="chips">${UI.chip(t('costs.simple.changed.pct', { pct: sign(rc.pct) }), 'info')}${UI.chip(t('costs.simple.changed.pctAll', { pct: sign(rc.pctAll) }), 'neutral')}</div>`;
    }
    // Switchover: a bill that started before the effective date but was billed wholly at the new rates.
    let sw = '';
    const eff = (Profile.rateChanges || []).map(x => x.effective).find(d => rc.row.start < d && d <= rc.row.end);
    const s = Calc.switchover(rc.row, rc.prevRow, eff, A.threshold, A.periods);
    if (s && Math.abs(s.diff) >= 0.005) {
      const dir = s.diff > 0 ? 'less' : 'more';
      const v = { month: after, days: rc.row.days, before: s.daysBefore, date: Fmt.date(s.effective), diff: Fmt.money(Math.abs(s.diff)) };
      sw = `<div class="note switch-note"><h3>${escapeHtml(t('costs.switch.title'))}</h3><p>${tlHtml('costs', 'switch.' + dir, v)}</p></div>`;
    }
    const table = CostsView.ratesTable(rc, before, after);
    return `<section class="card changed-card" id="costs-changed">
      <div class="card-head"><div><h2 class="card-title">${escapeHtml(t('costs.changed.title', { month: after }))}</h2>
        ${isDetailed() ? '' : `<p class="card-sub">${escapeHtml(t('costs.changed.sub', { kwh, month: after }))}</p>`}</div></div>
      ${head}
      ${sw ? `<div class="notes">${sw}</div>` : ''}
      <div class="changed-more">${UI.expander('costs-rates', t('costs.changed.show'), t('costs.changed.hide'), table)}</div>
    </section>`;
  },

  ratesTable(rc, before, after) {
    const name = c => (c.code === 'TIER1' ? t('costs.rate.tier1', { threshold: Fmt.num(UI.analysis().threshold) })
      : c.code === 'TIER2' ? t('costs.rate.tier2', { threshold: Fmt.num(UI.analysis().threshold) })
        : c.code === 'OTHER' ? (c.label || t('clause.OTHER.name')) : t('clause.' + c.code + '.name'));
    const fmt = (c, v) => (c.perKwh ? CostsView.cents(v) : (v == null ? Fmt.NONE : Fmt.money(v)));
    const rows = Calc.compareRates(rc.prevRow, rc.row).map(c => {
      let change;
      if (c.before == null) change = UI.chip(t('costs.rate.new'), 'info');
      else if (c.after == null) change = UI.chip(t('costs.rate.removed'), 'ok');
      else if (c.before === c.after) change = `<span class="muted">${escapeHtml(t('costs.rate.same'))}</span>`;
      else change = escapeHtml(Fmt.delta(c.after / c.before - 1));
      return [
        escapeHtml(name(c)) + (c.moves ? ' ' + UI.chip(t('costs.chip.quarterly'), 'neutral') : ''),
        escapeHtml(fmt(c, c.before)), escapeHtml(fmt(c, c.after)), change
      ];
    });
    const cols = [{ label: t('costs.col.charge') }, { label: before, num: true }, { label: after, num: true }, { label: t('costs.col.change'), num: true }];
    return UI.table(cols, rows) + `<p class="table-note">${escapeHtml(t('costs.rate.note'))}</p>`;
  },

  /* ---------- 5. Each charge, explained ---------- */
  items(A) {
    const rows = A.rows;
    const n = rows.length;
    const items = Calc.lineItems(rows).sort((x, y) =>
      (x.ended ? 1 : 0) - (y.ended ? 1 : 0) || y.avgAmount - x.avgAmount);
    const marks = ChartKit.periodMarks(A, rows);
    const v = CostsView.vars(A);
    const cards = items.map(it => {
      const name = CostsView.itemName(it);
      const chips = [];
      if (Calc.RIDERS_THAT_MOVE.indexOf(it.code) >= 0) chips.push(UI.chip(t('costs.chip.quarterly'), 'info'));
      if (it.started) chips.push(UI.chip(t('costs.chip.started', { month: Fmt.monthYear(it.started.ym) }), 'neutral'));
      if (it.ended) chips.push(UI.chip(t('costs.chip.ended', { month: Fmt.monthYear(it.ended.ym) }), 'neutral'));
      const unit = it.perKwh ? t('costs.unit.perKwh') : t('costs.unit.perBill');
      const figLabel = it.ended ? t('costs.item.lastRate', { month: Fmt.monthYear(it.ended.ym) }) : t('costs.item.now');
      const t2 = it.code === 'BASE' && it.latestT2 != null && it.latestT2 !== it.latest
        ? `<span class="item-t2">${escapeHtml(t('costs.item.above', { rate: CostsView.cents(it.latestT2), threshold: v.threshold }))}</span>` : '';
      const textKey = it.code === 'OTHER' ? 'clause.OTHER' : 'clause.' + it.code;
      let text;
      if (isDetailed()) {
        const who = it.code === 'OTHER' || it.code === 'PROVISIONAL' ? '' :
          `<li><span class="muted">${escapeHtml(t('costs.item.who'))}</span> ${escapeHtml(t(textKey + '.who', v))}</li>`;
        const how = Calc.RIDERS_THAT_MOVE.indexOf(it.code) >= 0 ? t('costs.item.howQuarterly') : t('costs.item.howOrder', v);
        text = `<p class="item-text">${escapeHtml(t(textKey + '.meaning', v))}</p>
          <ul class="item-facts">${who}
            <li><span class="muted">${escapeHtml(t('costs.item.how'))}</span> ${escapeHtml(how)}</li>
            <li><span class="muted">${escapeHtml(t('costs.item.avg'))}</span> ${escapeHtml(it.perKwh
              ? t('costs.item.avgPerKwh', { rate: CostsView.cents(it.avgRate), amount: Fmt.money(it.avgAmount), n: it.n })
              : t('costs.item.avgFixed', { amount: Fmt.money(it.avgAmount), n: it.n }))}</li>
          </ul>`;
      } else {
        text = `<p class="item-text">${escapeHtml(t(textKey + '.short', v))}</p>`;
      }
      return `<article class="card item-card${it.ended ? ' is-ended' : ''}">
        <div class="item-head"><span class="sw" style="background:var(--c-${it.group})" aria-hidden="true"></span>
          <h3>${escapeHtml(name)}</h3></div>
        <div class="item-fig"><span class="item-fig-label">${escapeHtml(figLabel)}</span>
          <span><span class="fig item-rate">${escapeHtml(CostsView.rate(it, it.latest))}</span> <span class="muted">${escapeHtml(unit)}</span></span>${t2}</div>
        ${CostsView.spark(it, rows, marks)}
        ${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}
        ${text}
      </article>`;
    }).join('');
    const range = t('costs.items.range', { from: Fmt.monthYear(rows[0].ym), to: Fmt.monthYear(rows[n - 1].ym) });
    return `<section class="items-sec" aria-labelledby="costs-items-title">
      <div class="sec-head"><h2 class="section-title" id="costs-items-title">${escapeHtml(t('costs.items.title'))}</h2>
        <p class="card-sub">${escapeHtml(isDetailed() ? t('costs.detailed.items.sub', { range }) : range)}</p></div>
      <div class="item-grid">${cards}</div>
    </section>`;
  },

  /** Inline-SVG sparkline of an item's rate on every bill: gaps where a bill doesn't have it, the rate-change band. */
  spark(it, rows, marks) {
    const W = 240, H = 46, P = 5, n = rows.length;
    const vals = it.values;
    const ok = vals.filter(x => x != null);
    if (!ok.length) return '';
    const min = Math.min(...ok), max = Math.max(...ok);
    const x = i => (n === 1 ? W / 2 : P + i * (W - 2 * P) / (n - 1));
    const y = v => (max === min ? H / 2 : H - P - (v - min) / (max - min) * (H - 2 * P));
    let d = '', pen = false;
    vals.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1) + ' ';
      pen = true;
    });
    const band = marks.at.map((at, k) => {
      const x0 = (x(at - 1) + x(at)) / 2;
      const x1 = k + 1 < marks.at.length ? (x(marks.at[k + 1] - 1) + x(marks.at[k + 1])) / 2 : W;
      return `<rect x="${x0.toFixed(1)}" y="0" width="${(x1 - x0).toFixed(1)}" height="${H}" class="spark-band"/>
        <line x1="${x0.toFixed(1)}" x2="${x0.toFixed(1)}" y1="0" y2="${H}" class="spark-mark"/>`;
    }).join('');
    // Points where a single bill stands alone (no neighbours) would not draw as a line: give them a dot.
    const dots = vals.map((v, i) => (v != null && (vals[i - 1] == null) && (vals[i + 1] == null)
      ? `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2.5" fill="var(--c-${it.group})"/>` : '')).join('');
    const lastI = it.last;
    const aria = t('costs.spark.aria', {
      name: CostsView.itemName(it), from: CostsView.rate(it, vals[it.first]), to: CostsView.rate(it, vals[lastI]),
      first: Fmt.monthYear(rows[it.first].ym), last: Fmt.monthYear(rows[lastI].ym)
    });
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeAttr(aria)}">
      ${band}
      <path d="${d.trim()}" fill="none" stroke="var(--c-${it.group})" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      ${dots}
      <circle cx="${x(lastI).toFixed(1)}" cy="${y(vals[lastI]).toFixed(1)}" r="3.5" fill="var(--c-${it.group})" stroke="var(--bg)" stroke-width="1.5"/>
    </svg>`;
  },

  /* ---------- 6. Why can they charge this? (DESIGN.md §7) ---------- */
  why() {
    const v = { utility: Profile.utility, generator: Profile.generator, owner: Profile.owner,
      regulator: Profile.regulator.short, law: Profile.objectionLaw };
    const notes = ['who', 'riders', 'law', 'rights'].map(k =>
      `<div class="note"><h3>${escapeHtml(t('costs.why.' + k + '.title'))}</h3><p>${escapeHtml(t('costs.why.' + k + '.text', v))}</p></div>`).join('');
    const links = `<p class="table-note">${escapeHtml(t('costs.why.links'))}
      <a href="${escapeAttr(Profile.regulator.url)}" target="_blank" rel="noopener">${escapeHtml(Profile.regulator.short)}</a> ·
      <a href="${escapeAttr(Profile.advocate.url)}" target="_blank" rel="noopener">${escapeHtml(Profile.advocate.short)}</a></p>`;
    return UI.expander('costs-why', t('costs.why.show'), t('costs.why.hide'),
      `<div class="card why-card"><div class="why-notes">${notes}</div>${links}</div>`);
  },

  /* ---------- 7. Every bill's charges ---------- */
  billsTable(A) {
    const rows = A.rows.slice().reverse();
    let cols, body;
    if (!isDetailed()) {
      cols = [{ label: t('home.col.bill') }].concat(Calc.COST_GROUPS.map(g => ({ label: CostsView.groupName(g), num: true })), [{ label: t('costs.break.total'), num: true }]);
      body = rows.map(r => {
        const b = Calc.breakdown(r);
        return [CostsView.billCell(r)].concat(Calc.COST_GROUPS.map(g => escapeHtml(Fmt.money(b.groups[g]))), [`<strong>${escapeHtml(Fmt.money(r.current))}</strong>`]);
      });
    } else {
      const items = Calc.lineItems(A.rows);
      cols = [{ label: t('home.col.bill') }].concat(items.map(it => ({ label: CostsView.itemName(it), num: true })), [{ label: t('costs.break.total'), num: true }]);
      body = rows.map(r => {
        const i = A.rows.indexOf(r);
        return [CostsView.billCell(r)].concat(items.map(it => escapeHtml(it.present[i] ? Fmt.money(it.amounts[i]) : Fmt.NONE)),
          [`<strong>${escapeHtml(Fmt.money(r.current))}</strong>`]);
      });
    }
    const note = `<p class="table-note">${escapeHtml(t(isDetailed() ? 'costs.table.noteDetailed' : 'costs.table.note'))}</p>`;
    return UI.expander('costs-bills', t('costs.table.show'), t('costs.table.hide'), UI.table(cols, body) + note);
  },
  billCell(r) {
    return escapeHtml(Fmt.monthYear(r.ym)) + (r.corrected ? ' ' + UI.chip(t('status.corrected'), 'corr') : '');
  },

  /* ---------- Wiring and charts ---------- */
  wire(A, root) {
    const sel = $('#costs-bill', root);
    if (sel) sel.addEventListener('change', () => { CostsView._sel = sel.value; UI.renderView(); const s = $('#costs-bill'); if (s) s.focus(); });
  },

  /** Doughnut of the selected bill's five pieces, with the total in the middle. */
  drawDonut(A) {
    const row = CostsView.selected(A);
    const b = Calc.breakdown(row);
    const bg = ChartKit.css('--bg');
    const center = {
      id: 'epCostsCenter',
      afterDraw(chart) {
        const m = chart.getDatasetMeta(0).data[0];
        if (!m) return;
        const ctx = chart.ctx;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = ChartKit.css('--ink');
        ctx.font = '800 20px ' + ChartKit.css('--font');
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(Fmt.money(b.total), m.x, m.y + 4);
        ctx.font = '600 12px ' + ChartKit.fontMono();
        ctx.fillStyle = ChartKit.css('--muted');
        ctx.textBaseline = 'top';
        ctx.fillText(t('costs.donut.center'), m.x, m.y + 10);
        ctx.restore();
      }
    };
    UI.chart('costs-donut', {
      type: 'doughnut',
      data: {
        labels: Calc.COST_GROUPS.map(g => CostsView.groupName(g)),
        datasets: [{
          data: Calc.COST_GROUPS.map(g => b.groups[g]),
          backgroundColor: Calc.COST_GROUPS.map(g => CostsView.color(g)),
          borderColor: bg, borderWidth: 2, hoverOffset: 4
        }]
      },
      options: {
        cutout: '64%',
        layout: { padding: 6 },
        plugins: {
          tooltip: { callbacks: {
            title: () => Fmt.monthYear(row.ym),
            label: item => ' ' + item.label + ': ' + Fmt.money(item.raw) + ' · ' + Fmt.pct(b.total ? item.raw / b.total : null)
          } }
        }
      },
      plugins: [center]
    });
  },

  /** Stacked bars of each bill's five pieces, with the rate-change band and the corrected outline. */
  drawStack(A) {
    const rows = CostsView.chartRows(A);
    const yms = rows.map(r => r.ym);
    const marks = ChartKit.periodMarks(A, rows);
    const parts = rows.map(r => Calc.breakdown(r).groups);
    const top = Calc.COST_GROUPS.length - 1;
    const bg = ChartKit.css('--bg');
    // A 2px surface gap between stacked pieces (VISUAL-DESIGN.md §7): a border on each piece's top, in the page colour.
    const datasets = Calc.COST_GROUPS.map((g, k) => ({
      type: 'bar', label: CostsView.groupName(g), data: parts.map(p => p[g]),
      backgroundColor: CostsView.color(g), borderColor: bg,
      borderWidth: { top: k === top ? 0 : 2, left: 0, right: 0, bottom: 0 }, borderSkipped: false,
      borderRadius: k === top ? { topLeft: 4, topRight: 4 } : 0, maxBarThickness: 40, categoryPercentage: 0.72, stack: 'bill'
    }));
    // The corrected outline wraps the whole stack: from the top piece's top to the bottom piece's base.
    const stackOutline = {
      id: 'epStackOutline',
      afterDatasetsDraw(chart) {
        const lo = chart.getDatasetMeta(0), hi = chart.getDatasetMeta(top), ctx = chart.ctx;
        ctx.save();
        ctx.strokeStyle = ChartKit.css('--corr');
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        rows.forEach((r, i) => {
          if (!r.corrected || !lo.data[i] || !hi.data[i]) return;
          const a = hi.data[i].getProps(['x', 'y', 'width'], true), b = lo.data[i].getProps(['base'], true);
          ctx.strokeRect(a.x - a.width / 2 - 2, a.y - 2, a.width + 4, b.base - a.y + 2);
        });
        ctx.restore();
      }
    };
    UI.chart('costs-chart', {
      type: 'bar',
      data: { labels: yms, datasets },
      options: {
        layout: { padding: { top: 26, right: 8 } },
        interaction: { mode: 'index', intersect: false },
        onClick: (evt, els) => {
          if (!els.length) return;
          CostsView._sel = rows[els[0].index].id;
          UI.renderView();
          const card = $('.cost-break');
          if (card) card.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        },
        scales: {
          x: { stacked: true, grid: { display: false }, border: { color: ChartKit.css('--axis') },
            ticks: { autoSkip: false, maxRotation: 0, callback: ChartKit.monthTicks(yms) } },
          y: { stacked: true, beginAtZero: true, border: { display: false }, ticks: { callback: v => Fmt.moneyRound(v) },
            title: { display: true, text: t('costs.axis'), font: { weight: '600' } } }
        },
        plugins: {
          tooltip: {
            itemSort: (a, b) => b.datasetIndex - a.datasetIndex,   // top piece first, as stacked
            callbacks: {
              title: items => Fmt.monthYear(yms[items[0].dataIndex]) + ' · ' + Fmt.money(rows[items[0].dataIndex].current) +
                (rows[items[0].dataIndex].corrected ? ' · ' + t('status.corrected') : ''),
              label: item => ' ' + item.dataset.label + ': ' + Fmt.money(item.raw),
              // Solid swatch in the piece's colour: its white gap border is a spacer, not part of the series.
              labelColor: item => {
                const c = item.dataset.backgroundColor;
                return { borderColor: c, backgroundColor: c, borderWidth: 3, borderRadius: 2 };
              }
            }
          },
          epRatePeriods: marks
        }
      },
      plugins: [ChartKit.ratePeriods, stackOutline]
    });
  }
};
