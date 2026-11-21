/* EnergíaPR — views-readings.js: Readings (DESIGN.md §5.3, VISUAL-DESIGN.md §8.3). */
'use strict';

registerView('readings', {
  render(A) {
    const R = ReadingsView;
    return [R.top(A), R.timeline(A), R.cases(A), R.help(A), R.table(A)].join('');
  },
  after(A, root) { ReadingsView.drawArrows(A, root); }
});

const ReadingsView = {
  MIN_CELL: 40,   // px per bill before the timeline scrolls sideways

  totalCost(A) { return Calc.round2(Calc.sum(A.pairs.map(p => p.cost.cost))); },
  costChip(cost) {
    if (cost > 0.005) return UI.chip(t('read.chip.cost', { amount: Fmt.money(cost) }), 'warn');
    if (cost < -0.005) return UI.chip(t('read.chip.saved', { amount: Fmt.money(-cost) }), 'ok');
    return UI.chip(t('read.chip.cost', { amount: Fmt.money(0) }), 'ok');
  },
  sameRates(a, b) {
    const x = Calc.ratesOf(a), y = Calc.ratesOf(b);
    return x.customer === y.customer && x.t1 === y.t1 && x.t2 === y.t2 &&
      JSON.stringify(x.clauses.map(c => [c.code, c.rate])) === JSON.stringify(y.clauses.map(c => [c.code, c.rate]));
  },
  /** Plain name for a bill line; falls back to the printed label for riders we have no name for. */
  lineName(code, label) {
    const d = I18N.dict[State.lang] || {};
    return d['read.line.' + code] != null ? t('read.line.' + code) : (label || code);
  },

  /* ---------- 1. Tiles / sentences ---------- */
  top(A) {
    const n = A.estimated.length, total = A.rows.length, cost = ReadingsView.totalCost(A);
    const latest = A.latest;
    const latestEst = latest.readingType === 'estimated';
    const unknown = A.rows.filter(r => r.readingType === 'unknown').length;
    if (!isDetailed()) {
      const latestTile = latestEst
        ? UI.statTile(t('read.tile.latest', { month: Fmt.monthYear(latest.ym) }), t('status.estimated'), '',
          { tone: 'warn', subHtml: escapeHtml(t('read.tile.sendBy', { date: latest.due ? Fmt.date(latest.due) : Fmt.NONE })) })
        : UI.statTile(t('read.tile.latest', { month: Fmt.monthYear(latest.ym) }),
          latest.readingType === 'actual' ? t('status.actual') : t('status.unknown'), '', { tone: latest.readingType === 'actual' ? 'ok' : '' });
      return `<section class="tiles read-tiles">
        ${UI.statTile(t('read.tile.estimated'), t('read.tile.nOfM', { n, total }), '')}
        ${UI.statTile(t('read.tile.cost'), Fmt.money(cost), '', !A.pairs.length ? { subHtml: escapeHtml(t('read.tile.noPairs')) }
          : (cost < -0.005 ? { subHtml: escapeHtml(t('read.chip.saved', { amount: Fmt.money(-cost) })) } : {}))}
        ${UI.statTile(t('read.tile.corrected'), Fmt.num(A.corrected.length), '')}
        ${latestTile}
      </section>`;
    }
    const s = [];
    // One bill: one sentence about "your only bill", and the latest-bill line below keeps only what it adds (when to
    // send a reading). More bills: none estimated takes the plural of the number of bills, not of the 0 estimated.
    const only = total === 1;
    if (only) s.push(tHtml(n ? 'read.detailed.countOnly' : (unknown ? 'read.detailed.countOnlyUnk' : 'read.detailed.countNone'), { n: 1, total }));
    else s.push(n ? tHtml('read.detailed.count', { n, total }) : tHtml('read.detailed.countNone', { n: total, total }));
    if (A.pairs.length) s.push(tHtml(cost > 0.005 ? 'read.detailed.cost' : (cost < -0.005 ? 'read.detailed.saved' : 'read.detailed.costNone'),
      { amount: Fmt.money(Math.abs(cost)), n: A.pairs.length }));
    if (A.corrected.length) s.push(tHtml('read.detailed.corrected', { n: A.corrected.length }));
    if (unknown && !only) s.push(tHtml('read.detailed.unknown', { n: unknown }));
    const due = latest.due ? Fmt.date(latest.due) : Fmt.NONE;
    const line = only && !latestEst ? ''
      : latestEst
      ? `<p class="read-latest tone-warn">${UI.icon('warn')}<span>${only ? tHtml('read.detailed.sendBy', { date: due })
        : tHtml('read.detailed.latestEst', { month: Fmt.monthYear(latest.ym), date: due })}</span></p>`
      : latest.readingType === 'actual'
        ? `<p class="read-latest tone-ok">${UI.icon('ok')}<span>${tHtml('read.detailed.latestOk', { month: Fmt.monthYear(latest.ym) })}</span></p>`
        : `<p class="read-latest tone-info">${UI.icon('info')}<span>${tHtml('read.detailed.latestUnk', { month: Fmt.monthYear(latest.ym) })}</span></p>`;
    return `<section class="read-head"><p class="lead">${s.join(' ')}</p>${line}</section>`;
  },

  /* ---------- 2. Timeline ---------- */
  timeline(A) {
    const rows = A.rows;
    const cells = rows.map((r, i) => {
      const cls = ['cell'];
      if (r.readingType === 'estimated') cls.push('est');
      else if (r.readingType === 'unknown') cls.push('unk');
      if (r.corrected) cls.push('corr');
      const showYear = i === 0 || r.ym.slice(5, 7) === '01';
      const tip = Fmt.monthYear(r.ym) + ' · ' + Fmt.num(r.kwhDay, 1) + ' ' + t('unit.kwhDay') + ' · ' +
        (r.readingType === 'estimated' ? t('status.estimated') : r.readingType === 'actual' ? t('status.actual') : t('status.unknown')) +
        (r.corrected ? ' · ' + t('status.corrected') : '');
      return `<li class="tl-item" title="${escapeAttr(tip)}">
        ${r.corrected ? `<span class="tl-corr-label">${escapeHtml(t('read.tl.corrected'))}</span>` : ''}
        <div class="${cls.join(' ')}"><span class="fig">${escapeHtml(Fmt.num(r.kwhDay, 0))}</span></div>
        <span class="tl-month">${escapeHtml(Fmt.month(r.ym))}</span>
        <span class="tl-year">${showYear ? escapeHtml(Fmt.year(r.ym)) : ''}</span>
        <span class="sr-only">${escapeHtml(tip)}</span>
      </li>`;
    }).join('');
    const legend = [{ label: t('status.actual'), kind: 'cell' }, { label: t('status.estimated'), kind: 'est' }];
    if (rows.some(r => r.readingType === 'unknown')) legend.push({ label: t('status.unknown'), kind: 'unk' });
    if (A.corrected.length) legend.push({ label: t('status.corrected'), kind: 'corr' });
    const minWidth = rows.length * (ReadingsView.MIN_CELL + 6);
    return UI.card({
      title: t('read.tl.title'),
      subtitle: isDetailed() ? escapeHtml(t('read.tl.sub')) : '',
      legend,
      bodyHtml: `<div class="tl-scroll"><div class="tl" style="min-width:${minWidth}px">
          <svg class="tl-arrows" height="40" aria-hidden="true"></svg>
          <ol class="tl-row" aria-label="${escapeAttr(t('read.tl.aria', { n: rows.length, est: A.estimated.length }))}">${cells}</ol>
        </div></div>`,
      footnote: isDetailed() ? escapeHtml(t('read.tl.footDetailed')) : escapeHtml(t('read.tl.foot'))
    });
  },

  /** Arrows are placed from the measured cell positions, so the row can flex to the card's width. */
  drawArrows(A, root) {
    const svg = $('.tl-arrows', root);
    if (!svg) return;
    const box = $('.tl', root).getBoundingClientRect();
    const cells = $$('.tl-item .cell', root);
    const cx = i => { const r = cells[i].getBoundingClientRect(); return r.left - box.left + r.width / 2; };
    svg.setAttribute('width', String(Math.round(box.width)));
    if (!ReadingsView._resizeWired) {
      ReadingsView._resizeWired = true;
      let queued = false;
      window.addEventListener('resize', () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          if (State.view === 'readings' && $('.tl-arrows')) ReadingsView.drawArrows(UI.analysis(), $('#main'));
        });
      });
    }
    const parts = A.pairs.map(p => {
      const x0 = cx(p.estIndex), x1 = cx(p.nextIndex);
      const mid = (x0 + x1) / 2;
      return `<path d="M${x0} 36 C ${x0} 14, ${x1} 14, ${x1} 33" class="tl-arrow" marker-end="url(#tl-head)"/>
        <text x="${mid}" y="11" class="tl-arrow-label">${escapeHtml(t('read.tl.caughtUp'))}</text>`;
    }).join('');
    svg.innerHTML = `<defs><marker id="tl-head" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" class="tl-head"/></marker></defs>${parts}`;
  },

  /* ---------- 3. What happened ---------- */
  miniBars(p) {
    const max = Math.max(p.est.kwhDay || 0, p.next.kwhDay || 0, p.usual || 0) * 1.08 || 1;
    const w = v => ((v || 0) / max * 100).toFixed(2) + '%';
    return `<div class="mini" role="img" aria-label="${escapeAttr(t('read.mini.aria', {
      est: Fmt.num(p.est.kwhDay, 1), next: Fmt.num(p.next.kwhDay, 1), usual: Fmt.num(p.usual, 1)
    }))}">
      <div class="mini-row"><span class="mini-label">${escapeHtml(Fmt.month(p.est.ym))}</span>
        <span class="mini-track"><span class="mini-bar est" style="width:${w(p.est.kwhDay)}"></span>${p.usual ? `<span class="mini-usual" style="left:${w(p.usual)}"></span>` : ''}</span>
        <span class="mini-val fig">${escapeHtml(Fmt.num(p.est.kwhDay, 1))}</span></div>
      <div class="mini-row"><span class="mini-label">${escapeHtml(Fmt.month(p.next.ym))}</span>
        <span class="mini-track"><span class="mini-bar act" style="width:${w(p.next.kwhDay)}"></span>${p.usual ? `<span class="mini-usual" style="left:${w(p.usual)}"></span>` : ''}</span>
        <span class="mini-val fig">${escapeHtml(Fmt.num(p.next.kwhDay, 1))}</span></div>
      ${p.usual ? `<div class="mini-key"><span class="mini-usual-key" aria-hidden="true"></span>${escapeHtml(t('read.mini.usual', { v: Fmt.num(p.usual, 1), n: p.usualN }))}</div>` : ''}
    </div>`;
  },

  pairCard(p) {
    const title = t('read.case.pairTitle', { est: Fmt.monthYear(p.est.ym), next: Fmt.monthYear(p.next.ym) });
    const chips = [];
    if (p.factor) chips.push(UI.chip(t('read.chip.factor', { x: Fmt.num(p.factor, 2) }), 'info'));
    chips.push(ReadingsView.costChip(p.cost.cost));
    let text = '';
    if (isDetailed()) {
      const parts = [tHtml('read.case.pairStory', {
        est: Fmt.monthYear(p.est.ym), estDay: Fmt.num(p.est.kwhDay, 1), usual: Fmt.num(p.usual, 1),
        next: Fmt.monthYear(p.next.ym), nextDay: Fmt.num(p.next.kwhDay, 1), x: Fmt.num(p.factor, 2)
      })];
      const c = p.cost.cost;
      const same = ReadingsView.sameRates(p.est, p.next);
      if (Math.abs(c) < 0.005) parts.push(tHtml('read.case.costZero', { even: Fmt.money(p.cost.even), charged: Fmt.money(p.cost.charged) }));
      else parts.push(tHtml(c > 0 ? 'read.case.costUp' : 'read.case.costDown', {
        even: Fmt.money(p.cost.even), charged: Fmt.money(p.cost.charged), cost: Fmt.money(Math.abs(c)), next: Fmt.monthYear(p.next.ym),
        why: t(same ? 'read.case.whyTier' : (c > 0 ? 'read.case.whyRatesUp' : 'read.case.whyRatesDown'), { next: Fmt.monthYear(p.next.ym) })
      }));
      text = `<p>${parts.join(' ')}</p>`;
    }
    return `<article class="case-card">
      <h3>${escapeHtml(title)}</h3>
      ${ReadingsView.miniBars(p)}
      <div class="chips">${chips.join('')}</div>
      ${text}
    </article>`;
  },

  correctedCard(r) {
    const c = r.corrected;
    const title = t('read.case.corrTitle', { month: Fmt.monthYear(r.ym), by: Fmt.monthYear(c.byEnd.slice(0, 7)) });
    const changed = c.changed.map(x => x.perKwh
      ? t('read.case.changeRate', { name: ReadingsView.lineName(x.code, x.label), before: Fmt.cents(x.before, 2), after: Fmt.cents(x.after, 2) })
      : t('read.case.changeAmount', { name: ReadingsView.lineName(x.code, x.label), before: x.before == null ? Fmt.NONE : Fmt.money(x.before), after: x.after == null ? Fmt.NONE : Fmt.money(x.after) }));
    const net = c.net != null ? c.net : Calc.round2(c.newAmount - c.oldAmount);
    const netChip = net < 0 ? UI.chip(t('read.chip.credit', { amount: Fmt.money(-net) }), 'ok')
      : (net > 0 ? UI.chip(t('read.chip.extra', { amount: Fmt.money(net) }), 'warn') : UI.chip(t('read.chip.noChange'), 'neutral'));
    let body;
    if (!isDetailed()) {
      body = `<p class="corr-amounts fig">${escapeHtml(Fmt.money(c.oldAmount))} <span aria-hidden="true">→</span><span class="sr-only">${escapeHtml(t('read.case.to'))}</span> <strong>${escapeHtml(Fmt.money(c.newAmount))}</strong></p>
        ${changed.length ? `<p class="small muted">${escapeHtml(changed.join(' · '))}</p>` : ''}`;
    } else {
      const reading = r.readingType === 'estimated' ? 'read.case.corrReadingEst' : (r.readingType === 'actual' ? 'read.case.corrReadingAct' : 'read.case.corrReadingUnk');
      body = `<p>${tHtml('read.case.corrStory', { month: Fmt.monthYear(r.ym), by: Fmt.monthYear(c.byEnd.slice(0, 7)) })}
          ${c.reason ? tHtml('read.case.corrReason', { reason: c.reason }) : ''} ${tHtml(reading)}</p>
        ${changed.length ? `<p>${escapeHtml(t('read.case.corrChanged'))} ${escapeHtml(changed.join('; '))}.</p>` : ''}
        ${UI.table([{ label: '' }, { label: t('unit.kwh'), num: true }, { label: t('read.case.col.amount'), num: true }], [
          [escapeHtml(t('read.case.row.old')), escapeHtml(Fmt.num(c.oldKwh)), escapeHtml(Fmt.money(c.oldAmount))],
          [escapeHtml(t('read.case.row.new')), escapeHtml(Fmt.num(c.newKwh)), escapeHtml(Fmt.money(c.newAmount))],
          [`<strong>${escapeHtml(t(net < 0 ? 'read.case.row.credit' : (net > 0 ? 'read.case.row.extra' : 'read.chip.noChange')))}</strong>`, '', `<strong>${escapeHtml(Fmt.money(Math.abs(net)))}</strong>`]
        ])}`;
    }
    return `<article class="case-card corr-card">
      <h3>${escapeHtml(title)}</h3>
      ${body}
      <div class="chips">${UI.chip(t('status.corrected'), 'corr')}${netChip}</div>
    </article>`;
  },

  cases(A) {
    const cards = A.pairs.map(ReadingsView.pairCard).concat(A.corrected.map(ReadingsView.correctedCard));
    const pending = A.latest.readingType === 'estimated'
      ? `<p class="small muted">${escapeHtml(t('read.case.pending', { month: Fmt.monthYear(A.latest.ym) }))}</p>` : '';
    if (!cards.length) {
      return `<section class="read-cases"><h2 class="section-title">${escapeHtml(t('read.case.title'))}</h2>
        <div class="flag tone-ok">${UI.icon('ok')}<span>${escapeHtml(t('read.case.none'))}</span></div>${pending}</section>`;
    }
    const method = isDetailed() ? `<div class="note"><h3>${escapeHtml(t('read.case.methodTitle'))}</h3><p>${escapeHtml(t('read.case.method'))}</p></div>` : '';
    return `<section class="read-cases"><h2 class="section-title">${escapeHtml(t('read.case.title'))}</h2>
      <div class="case-grid">${cards.join('')}</div>${pending}${method}</section>`;
  },

  /* ---------- 4. If a bill looks wrong ---------- */
  help() {
    const P = Profile;
    const reg = `<a href="${escapeAttr(P.regulator.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(P.regulator.short)}</a>`;
    const adv = `<a href="${escapeAttr(P.advocate.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(P.advocate.short)}</a>`;
    if (!isDetailed()) {
      return `<section class="read-help"><h2 class="section-title">${escapeHtml(t('read.help.title'))}</h2>
        <ul class="help-list">
          <li>${tHtml('read.help.send', { app: P.readingChannels.app, phone: P.readingChannels.phone })}</li>
          <li>${tHtml('read.help.object', { law: P.objectionLaw })}</li>
          <li>${escapeHtml(t('read.help.outside'))} ${reg} · ${adv}</li>
        </ul></section>`;
    }
    return `<section class="read-help"><h2 class="section-title">${escapeHtml(t('read.help.titleDetailed'))}</h2>
      <div class="help-cards">
        <div class="note"><h3>${escapeHtml(t('read.help.d.send.title'))}</h3><p>${tHtml('read.help.d.send.text', { app: P.readingChannels.app, phone: P.readingChannels.phone })}</p></div>
        <div class="note"><h3>${escapeHtml(t('read.help.d.object.title'))}</h3><p>${tHtml('read.help.d.object.text', { law: P.objectionLaw })}</p></div>
        <div class="note"><h3>${escapeHtml(t('read.help.d.outside.title'))}</h3><p>${tHtml('read.help.d.outside.text', { reg: P.regulator.name, adv: P.advocate.name })} ${reg} · ${adv}</p></div>
      </div></section>`;
  },

  /* ---------- 5. All readings ---------- */
  table(A) {
    const pairByEst = {}, pairByNext = {};
    A.pairs.forEach(p => { pairByEst[p.est.id] = p; pairByNext[p.next.id] = p; });
    const lastActual = A.rows.map(r => r.readingType).lastIndexOf('actual');
    const L = isDetailed() ? 'detailed' : 'simple';
    const note = (r, i) => {
      const out = [];
      if (pairByEst[r.id]) out.push(t('read.note.' + L + '.est', { next: Fmt.monthYear(pairByEst[r.id].next.ym) }));
      else if (r.readingType === 'estimated') out.push(t('read.note.' + L + (i > lastActual ? '.estPending' : '.estNoPair')));
      if (pairByNext[r.id]) out.push(t('read.note.' + L + '.catchUp', { est: Fmt.monthYear(pairByNext[r.id].est.ym), x: Fmt.num(pairByNext[r.id].factor, 2) }));
      if (r.corrected) out.push(t('read.note.' + L + '.corr', { by: Fmt.monthYear(r.corrected.byEnd.slice(0, 7)) }));
      return escapeHtml(out.join(' '));
    };
    const reading = r => {
      const letter = r.readingType === 'estimated' ? Profile.markers.estimated : (r.readingType === 'actual' ? Profile.markers.actual : '?');
      const chip = r.readingType === 'estimated' ? UI.chip(t('status.estimated') + ' (' + letter + ')', 'est')
        : r.readingType === 'actual' ? UI.chip(t('status.actual') + ' (' + letter + ')', 'ok') : UI.chip(t('status.unknown'), 'neutral');
      return chip;
    };
    const cols = [{ label: t('read.col.bill') }, { label: t('read.col.reading') }, { label: t('read.col.days'), num: true },
      { label: t('unit.kwh'), num: true }, { label: t('unit.kwhDay'), num: true }, { label: t('read.col.note') }];
    const rows = A.rows.map((r, i) => [
      escapeHtml(Fmt.monthYear(r.ym)), reading(r), escapeHtml(Fmt.num(r.days)), escapeHtml(Fmt.num(r.kwh)), escapeHtml(Fmt.num(r.kwhDay, 1)), note(r, i)
    ]).reverse();
    return UI.expander('read-all', t('read.table.show'), t('read.table.hide'), UI.table(cols, rows));
  }
};
