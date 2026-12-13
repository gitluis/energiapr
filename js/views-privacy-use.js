/* EnergíaPR — views-privacy-use.js: privacy page 2, "How and where do we use the data from a bill?" (DESIGN.md §5.7).
 * #/privacy-use, not a tab. Three parts:
 *  - From your bill to the pages: each number read from the bill joined to the pages that use it. Side by side, lines
 *    drawn between two columns (pointing at a number lights its lines); on phones, a grid of numbers × pages.
 *  - The three codes: what each is made from, how it's scrambled and what is saved (real output for an invented
 *    account number, the same example as page 1).
 *  - Your data is…: four plain promises.
 * Like page 1, Explain is always on here (detailLocked).
 */
'use strict';

registerView('privacy-use', {
  tab: false,
  needsData: false,
  detailLocked: true,
  render() { return PrivacyUse.render(); },
  after(A, root) { PrivacyNav.settle(); PrivacyUse.wire(root); }
});

const PrivacyUse = {
  /** The app's pages, in tab order. A page whose view isn't built yet shows as "not released yet". */
  PAGES: [
    { id: 'home', icon: 'tab-home' },
    { id: 'consumption', icon: 'tab-consumption' },
    { id: 'readings', icon: 'tab-readings' },
    { id: 'costs', icon: 'tab-costs' },
    { id: 'fuel', icon: 'tab-fuel' },
    { id: 'settings', icon: 'gear' }
  ],
  /** Which pages use each number the app keeps from a bill (BillMap ids, in the order shown). */
  USES: [
    { id: 'reading', pages: ['home', 'consumption', 'readings', 'costs'] },
    { id: 'charges', pages: ['home', 'costs', 'fuel'] },
    { id: 'period', pages: ['home', 'consumption', 'readings', 'costs', 'fuel'] },
    { id: 'tariff', pages: ['costs'] },
    { id: 'balance', pages: ['costs'] },
    { id: 'comparison', pages: ['consumption'] },
    { id: 'history', pages: ['home', 'consumption'] },
    { id: 'account', pages: ['settings'] },
    { id: 'codes', pages: ['settings'] }
  ],
  sel: 'reading',

  soon(pageId) { return pageId !== 'settings' && !Views[pageId]; },
  /** A use that isn't on screen yet: its page isn't released, or the page is a first card that lists what it reads
   *  (`reads`, the Costs tab teaser) and this number isn't one of them. Drawn dashed, and "(soon)" in the note. */
  later(useId, pageId) { const v = Views[pageId]; return PrivacyUse.soon(pageId) || !!(v && v.reads && v.reads.indexOf(useId) < 0); },
  use(id) { return PrivacyUse.USES.find(u => u.id === id) || PrivacyUse.USES[0]; },
  pageName(pageId) { return t('pu.page.' + pageId); },
  fieldName(id) { return t('pu.f.' + id, BillPreview.fieldVars()); },
  num(id, cls) { return `<span class="bp-num${cls ? ' ' + cls : ''}">${BillMap.number(id)}</span>`; },

  render() {
    const P = PrivacyUse;
    return `${PrivacyNav.top(2, `<p class="bp-intro">${escapeHtml(t('pu.intro'))}</p>`)}
      <section class="pu-sec">
        <div><h3 class="pu-h">${escapeHtml(t('pu.map.title'))}</h3>
          <p class="pu-sub"><span class="pv-desk">${escapeHtml(t('pu.map.sub'))}</span><span class="pv-phone">${escapeHtml(t('pu.map.sub.phone'))}</span></p></div>
        <div class="card pu-map" id="pu-map">${P.map()}</div>
        <div class="card pu-grid" id="pu-grid">${P.grid()}</div>
        <p class="flag tone-info pu-note" id="pu-note" aria-live="polite">${P.note()}</p>
        <div class="pu-key">${P.PAGES.map(pg => `<span class="pu-key-item${P.soon(pg.id) ? ' is-soon' : ''}">${UI.icon(pg.icon)}${escapeHtml(P.pageName(pg.id))}</span>`).join('')}</div>
      </section>
      <section class="pu-sec" id="pu-codes">
        <div><h3 class="pu-h">${escapeHtml(t('pu.codes.title'))}</h3><p class="pu-sub">${escapeHtml(t('pu.codes.sub', { month: Fmt.monthYearLong(BillMap.example.bill.period.end) }))}</p></div>
        ${P.codes()}
      </section>
      <section class="pu-sec">
        <h3 class="pu-h">${escapeHtml(t('pu.data.title'))}</h3>
        <div class="pu-tiles">${['sent', 'identify', 'mixed', 'kept'].map(k => `<div class="pu-tile"><b>${escapeHtml(t('pu.data.' + k + '.title'))}</b><span>${escapeHtml(t('pu.data.' + k + '.text'))}</span></div>`).join('')}</div>
      </section>
      ${PrivacyNav.bar(2)}`;
  },

  /* ---------- From your bill to the pages ---------- */
  /** Side by side: the numbers on the left, the pages on the right, an SVG of lines between them (drawn after layout). */
  map() {
    const P = PrivacyUse;
    const fields = P.USES.map(u => `<button type="button" class="pu-field" data-use="${u.id}" aria-pressed="${u.id === P.sel}">${P.num(u.id)}<span>${escapeHtml(P.fieldName(u.id))}</span></button>`).join('');
    const pages = P.PAGES.map(pg => `<div class="pu-page${P.soon(pg.id) ? ' is-soon' : ''}" data-page="${pg.id}"><span class="pu-page-in">
        <i class="pu-ico">${UI.icon(pg.icon)}</i><span class="pu-page-name">${escapeHtml(P.pageName(pg.id))}</span>${P.soon(pg.id) ? `<span class="pu-soon">${escapeHtml(t('pu.soon'))}</span>` : ''}</span></div>`).join('');
    return `<svg class="pu-lines" id="pu-lines" aria-hidden="true" focusable="false"></svg>
      <div class="pu-col"><div class="eyebrow">${escapeHtml(t('pu.map.from'))}</div>${fields}</div>
      <div class="pu-col pu-col-pages"><div class="eyebrow">${escapeHtml(t('pu.map.to'))}</div>${pages}</div>`;
  },
  /** Phones: one row per number, one column per page, a dot where the page uses it. */
  grid() {
    const P = PrivacyUse;
    const head = P.PAGES.map(pg => `<span class="pu-gh${P.soon(pg.id) ? ' is-soon' : ''}" title="${escapeAttr(P.pageName(pg.id))}">${UI.icon(pg.icon)}<span class="sr-only">${escapeHtml(P.pageName(pg.id))}</span></span>`).join('');
    const rows = P.USES.map(u => `<button type="button" class="pu-grow" data-use="${u.id}" aria-pressed="${u.id === P.sel}" aria-label="${escapeAttr(P.fieldName(u.id))}">${P.num(u.id)}${P.PAGES.map(pg =>
      `<span class="pu-cell">${u.pages.indexOf(pg.id) >= 0 ? `<span class="pu-dot${P.later(u.id, pg.id) ? ' is-soon' : ''}"></span>` : '<span class="pu-nodot"></span>'}</span>`).join('')}</button>`).join('');
    return `<div class="pu-grow pu-ghead" aria-hidden="true"><span></span>${head}</div>${rows}`;
  },
  note() {
    const P = PrivacyUse, u = P.use(P.sel);
    return `${P.num(u.id, 'is-dark')}<span>${tHtml('pu.note', { name: P.fieldName(u.id), what: t('pu.what.' + u.id), pages: u.pages.map(pg => P.later(u.id, pg) ? t('pu.note.later', { page: P.pageName(pg) }) : P.pageName(pg)).join(', ') })}</span>`;
  },

  /* ---------- The three codes ---------- */
  codes() {
    const ex = BillMap.example, b = ex.bill, vars = BillPreview.fieldVars();
    const stamped = Fingerprint.stamp(b, BillMap.profile, ex.codes.account);
    const short = c => c.slice(0, 8) + '…' + c.slice(-7);
    const period = Fmt.date(b.period.start) + ' → ' + Fmt.date(b.period.end);
    const arrow = '<div class="pu-arrow" aria-hidden="true">' + UI.icon('arrow') + '</div>';
    const code = (n, key, inputs, method, out) => `<div class="pu-code">
        <div class="pu-code-head"><span class="bp-num is-grey">${n}</span><b>${escapeHtml(t('pu.codes.' + key + '.name'))}</b><span class="muted">${escapeHtml(t('pu.codes.' + key + '.why'))}</span></div>
        <div class="pu-code-row">
          <div class="pu-box"><span class="eyebrow">${escapeHtml(t('pu.codes.from'))}</span>${inputs.map(x => `<div class="pu-in"><span>${escapeHtml(x[0])}</span><code>${escapeHtml(x[1])}</code></div>`).join('')}</div>
          ${arrow}
          <div class="pu-box is-soft"><span class="eyebrow">${escapeHtml(t('pu.codes.scrambled'))}</span><span class="pu-oneway">${UI.icon('lock')}${escapeHtml(t('pu.codes.oneway'))}</span>
            <span class="pu-small">${escapeHtml(t('pu.codes.' + key + '.how', vars))}</span><code class="pu-method">${escapeHtml(method)}</code></div>
          ${arrow}
          <div class="pu-box is-out"><span class="eyebrow">${escapeHtml(t('pu.codes.saved'))}</span><code class="pu-out">${escapeHtml(short(out))}</code>
            <span class="pu-small">${escapeHtml(t('pu.codes.' + key + '.kept'))}</span></div>
        </div>
      </div>`;
    return code(1, 'account', [[t('pu.codes.in.account'), ex.account], [t('pu.codes.in.salt'), short(ex.salt)]], 'PBKDF2-SHA-256', ex.codes.account)
      + code(2, 'bill', [[t('pu.codes.in.utility'), BillMap.profile], [t('pu.codes.in.accountCode'), short(ex.codes.account)], [t('pu.codes.in.period'), period]], 'SHA-256', stamped.fingerprint.id)
      + code(3, 'content', [[t('pu.codes.in.kwh'), BillPreview.kwh(b.kwh)], [t('pu.codes.in.current'), BillPreview.usd(b.charges.current)], [t('pu.codes.in.reading'), t('pu.codes.in.reading.' + b.meter.readingType)]], 'SHA-256', stamped.fingerprint.content);
  },

  /* ---------- Behaviour ---------- */
  wire(root) {
    const P = PrivacyUse;
    $$('[data-use]', root).forEach(el => {
      const id = el.getAttribute('data-use');
      PrivacyNav.onHover(el, () => P.select(id, root));
      el.addEventListener('focus', () => P.select(id, root));
      el.addEventListener('click', () => P.select(id, root));
    });
    P.select(P.sel, root);
    if (!P._resize) {
      P._resize = () => { if (State.view === 'privacy-use') P.drawLines(document); };
      window.addEventListener('resize', P._resize);
    }
    // fonts and layout settle after the first paint; draw again then
    requestAnimationFrame(() => P.drawLines(root));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (State.view === 'privacy-use') P.drawLines(document); });
  },
  select(id, root) {
    const P = PrivacyUse, u = P.use(id);
    P.sel = u.id;
    $$('[data-use]', root).forEach(el => el.setAttribute('aria-pressed', String(el.getAttribute('data-use') === u.id)));
    $$('.pu-page', root).forEach(el => el.classList.toggle('is-used', u.pages.indexOf(el.getAttribute('data-page')) >= 0));
    const note = $('#pu-note', root);
    if (note) note.innerHTML = P.note();
    P.drawLines(root);
  },
  /** The lines: every link thin and grey (dashed when it isn't on screen yet, `later`), then the selected number's links thick, on top. */
  drawLines(root) {
    const P = PrivacyUse, map = $('#pu-map', root), svg = $('#pu-lines', root);
    if (!map || !svg || !map.offsetWidth) return;
    const box = map.getBoundingClientRect();
    svg.setAttribute('width', box.width); svg.setAttribute('height', box.height);
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    const right = id => { const r = $(`.pu-field[data-use="${id}"]`, map).getBoundingClientRect(); return [r.right - box.left, r.top + r.height / 2 - box.top]; };
    const left = id => { const r = $(`.pu-page[data-page="${id}"]`, map).getBoundingClientRect(); return [r.left - box.left, r.top + r.height / 2 - box.top]; };
    const path = (u, pg) => { const [x1, y1] = right(u.id), [x2, y2] = left(pg), mx = (x1 + x2) / 2; return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`; };
    let base = '', top = '';
    P.USES.forEach(u => u.pages.forEach(pg => {
      const dash = P.later(u.id, pg) ? ' stroke-dasharray="6 6"' : '';
      base += `<path class="pu-line" d="${path(u, pg)}"${dash}/>`;
      if (u.id === P.sel) top += `<path class="pu-line is-on" d="${path(u, pg)}"${dash}/>`;
    }));
    svg.innerHTML = base + top;
  }
};
