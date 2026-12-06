/* EnergíaPR — views-bill-preview.js: privacy page 1, "What do we read from a bill?" (DESIGN.md §5.8, VISUAL-DESIGN.md §8.6).
 * Reached from Settings → Privacy (#/bill-preview), not a tab. Shows a redrawn example bill (synthetic figures from
 * js/billmap-luma.js) with every field marked by what the app does with it, and a panel that follows the mark being
 * pointed at. Pages 2 and 3 (views-privacy-use.js, views-privacy-stored.js) explain the codes and where things are
 * kept; PrivacyNav below links the three. Explain is always on here (detailLocked): the page is the
 * explanation, so there is no shorter version of it.
 *
 * The drawing is HTML, not an image: it zooms with CSS, its text stays selectable and readable by assistive tech,
 * and the black boxes have nothing underneath. Printed labels stay in Spanish, as on paper (docs/BILL-FORMATS.md);
 * everything around them goes through t().
 */
'use strict';

/** The three privacy pages, in order, and the bar that links each to the next (DESIGN.md §5.8). */
const PrivacyNav = {
  pages: [
    { n: 1, route: 'bill-preview', key: 'pv.title.1' },
    { n: 2, route: 'privacy-use', key: 'pv.title.2' },
    { n: 3, route: 'privacy-stored', key: 'pv.title.3' }
  ],
  href(n) { return '#/' + PrivacyNav.pages[n - 1].route; },
  /** Where Back goes: the page the reader came from before entering the three pages (Settings when opened directly).
   *  Moving between the pages (Next, the previous link, "How it works, on page 2") keeps it, so Back never just
   *  swaps between two privacy pages. In memory only. */
  entry: null,
  back() {
    const from = UI._from, id = from && from.split('?')[0];
    if (!PrivacyNav.pages.some(pg => pg.route === id)) PrivacyNav.entry = from;
    return UI.backHref('settings', PrivacyNav.entry);
  },
  /* Hover selects only once the pointer has really moved on the page. A pointer left resting where the link to the
   * page was would otherwise land on whatever mark is drawn under it (Chrome hovers what a still pointer ends up over),
   * and the page would open on that mark instead of its first one. Keyboard focus and taps are unaffected. */
  still: false,
  _at: null,
  _last: null,
  /** Called once per render of a privacy page: hover waits for the pointer to move from where it is now. */
  settle() {
    PrivacyNav.still = true;
    PrivacyNav._at = PrivacyNav._last;
    if (PrivacyNav._listening) return;
    PrivacyNav._listening = true;
    document.addEventListener('pointermove', e => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      const at = PrivacyNav._at, x = e.clientX, y = e.clientY;
      PrivacyNav._last = [x, y];
      if (!PrivacyNav.still || (at && Math.abs(x - at[0]) + Math.abs(y - at[1]) < 3)) return;
      PrivacyNav.still = false;
      // the pointer is already over something hoverable: select it now, as if it had just entered
      const el = e.target && e.target.closest && e.target.closest('[data-field], [data-use], [data-piece]');
      if (el) el.dispatchEvent(new MouseEvent('mouseenter'));
    }, { passive: true });
  },
  /** mouseenter that waits for settle()'s first real move. */
  onHover(el, fn) { el.addEventListener('mouseenter', e => { if (!PrivacyNav.still) fn(e); }); },
  /** The page's top: Back, "Privacy · n of 3", its title and the intro (HTML from the caller). */
  top(n, intro) {
    return `<div class="bp-top">
        <a class="bp-back" href="${escapeAttr(PrivacyNav.back())}">${UI.icon('arrow')}${escapeHtml(t('bp.back'))}</a>
        <div class="eyebrow">${escapeHtml(t('pv.eyebrow', { n }))}</div>
        <h2 class="settings-title">${escapeHtml(t(PrivacyNav.pages[n - 1].key))}</h2>
        ${intro}
      </div>`;
  },
  /** The bar at the bottom: the previous page on the left, the next on the right. */
  bar(n) {
    const prev = n > 1 ? `<a class="pv-prev" href="${PrivacyNav.href(n - 1)}">← ${escapeHtml(t(PrivacyNav.pages[n - 2].key))}</a>` : '<span></span>';
    const next = n < 3 ? `<a class="pv-next" href="${PrivacyNav.href(n + 1)}">${escapeHtml(t('pv.next', { title: t(PrivacyNav.pages[n].key) }))} →</a>` : '<span></span>';
    return `<nav class="pv-bar" aria-label="${escapeAttr(t('pv.barLabel'))}">${prev}${next}</nav>`;
  },
  /** "Page 1", "Pages 1 and 3", "Pages 1, 2, 3 and 4". */
  pagesText(pages) {
    if (pages.length === 1) return t('bp.pages.one', { n: pages[0] });
    const list = pages.slice(0, -1).join(', ') + ' ' + t('bp.pages.and') + ' ' + pages[pages.length - 1];
    return t('bp.pages.many', { list });
  }
};

registerView('bill-preview', {
  tab: false,
  needsData: false,
  detailLocked: true,
  render() { return BillPreview.render(); },
  after(A, root) { PrivacyNav.settle(); BillPreview.wire(root); }
});

const BillPreview = {
  PAPER_W: 620,          // CSS px of the drawn page at 100%
  ZOOM_MIN: 0.4,
  ZOOM_MAX: 3,
  // Where the reader is. Page 1 the first time; after that, back where they left off for as long as the tab stays open.
  // Kept in memory only, never in storage or the address: nothing about how someone moves around the app is saved.
  page: 1,
  FIRST: { 1: 'account', 2: 'explainer', 3: 'reading', 4: 'history' },   // what the panel shows when a page opens
  sel: 'account',
  zoom: null,            // null = fit
  sheetOpen: false,      // phones: the panel is a bottom sheet, opened by a tap

  /* ---------- Helpers ---------- */
  bill() { return BillMap.example.bill; },
  usd(v) { return (v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); },
  kwh(v) { return v.toLocaleString('en-US'); },
  /** "13 de septiembre de 2026", as the bill prints long dates. */
  esLong(iso) { return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z')); },
  /** "13-sep-2026" / "13-sep" / "sep-26", as the bill prints short dates. */
  esShort(iso, form) {
    const d = new Date(iso + 'T00:00:00Z');
    const m = new Intl.DateTimeFormat('es', { month: 'short', timeZone: 'UTC' }).format(d).replace('.', '');
    if (form === 'dm') return d.getUTCDate() + '-' + m;
    if (form === 'my') return m + '-' + iso.slice(2, 4);
    return d.getUTCDate() + '-' + m + '-' + iso.slice(0, 4);
  },
  fieldVars() { return { actual: Profile.markers.actual, estimated: Profile.markers.estimated, rounds: Fingerprint.KDF_ITERATIONS.toLocaleString(locale()) }; },
  fieldName(f) { return t('bp.f.' + f.id + '.name', BillPreview.fieldVars()); },
  statusChip(status) {
    return `<span class="bp-status is-${status}">${escapeHtml(t('bp.status.' + status))}</span>`;
  },
  /** A numbered badge: a button, so keyboard users can reach every mark. */
  badge(f, extraClass) {
    const n = BillMap.number(f.id);
    // the welcome card's close-up draws no badges (its key names the marks); the numbers belong to the full page
    if (BillPreview._static === 'bare') return '';
    return `<button type="button" class="bp-badge${extraClass ? ' ' + extraClass : ''}${f.id === BillPreview.sel ? ' is-current' : ''}" data-field="${escapeAttr(f.id)}"
      aria-label="${escapeAttr(t('bp.markLabel', { n, name: BillPreview.fieldName(f) }))}" aria-pressed="${f.id === BillPreview.sel}">${n}</button>`;
  },
  /** A marked region of the drawing. Every mark carries its badge, repeats included (the payment stub, ID localidad): full transparency. pos: where the badge sits (tr by default). */
  mark(id, inner, opts) {
    const o = opts || {};
    const f = BillMap.field(id);
    const tag = o.block ? 'div' : 'span';
    return `<${tag} class="bp-mark is-${f.status}${o.cls ? ' ' + o.cls : ''}${id === BillPreview.sel ? ' is-current' : ''}" data-field="${escapeAttr(id)}"${o.style ? ' style="' + escapeAttr(o.style) + '"' : ''}>${inner}${BillPreview.badge(f, 'at-' + (o.pos || 'tr'))}</${tag}>`;
  },
  /** A black box: nothing underneath, by design. */
  box(id, w, opts) {
    return BillPreview.mark(id, `<span class="bp-black" style="width:${w}px"></span>`, Object.assign({ cls: 'bp-inline' }, opts || {}));
  },
  /** The account number: a grey box with a lock, never the number. */
  lockBox(id, opts) {
    return BillPreview.mark(id, `<span class="bp-locked">${BillPreview.lockIcon()}</span>`, Object.assign({ cls: 'bp-inline' }, opts || {}));
  },
  lockIcon() { return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'; },
  totalLine(b) {
    return BillPreview.mark('balance', `<span class="bp-text">Cantidad total adeudada al ${escapeHtml(BillPreview.esLong(b.period.issued))}: ${BillPreview.usd(b.balance.total)}</span>`, { cls: 'bp-inline' });
  },
  pageHead(b, n) {
    return `<div class="bp-head">${BillPreview.totalLine(b)}<span class="bp-muted">${BillPreview.pageOf(n)}</span></div>`;
  },
  /** Printed as on paper (Spanish), like every other bill label. */
  pageOf(n) { return `PÁGINA ${n} DE ${BillMap.pages}`; },
  watermark() { return `<div class="bp-watermark" aria-hidden="true">${escapeHtml(t('bp.watermark'))}</div>`; },

  /* ---------- Render ---------- */
  render() {
    const P = BillPreview, u = { utility: Profile.utility };
    return `${PrivacyNav.top(1, `<p class="bp-intro"><span class="pv-desk">${tHtml('bp.intro', u)}</span><span class="pv-phone">${tHtml('bp.intro.phone', u)}</span></p>`)}
      <div class="bp-layout">
        <section class="card bp-viewer" id="bp-viewer" aria-label="${escapeAttr(t('bp.example'))}">${P.viewer()}</section>
        <aside class="bp-side">
          <section class="card bp-nav" id="bp-nav">${P.nav()}</section>
          <section class="card bp-panel" id="bp-panel" aria-live="polite">${P.panel()}</section>
          <section class="card bp-legend" id="bp-legend">${P.legend()}</section>
          <section class="card bp-offbill" id="bp-offbill">${P.offBill()}</section>
          <p class="flag tone-info bp-note">${UI.icon('info')}<span>${tHtml('bp.note')}<span class="bp-note-saved"><a href="#/settings" data-saved-link>${escapeHtml(t('bp.seeSaved'))}</a></span></span></p>
        </aside>
      </div>
      ${PrivacyNav.bar(1)}`;
  },

  /* ---------- Viewer: the drawn page, whole (phones also get a row of page thumbnails above it).
     Fit fills the card's width; the card grows to the page's height, so the bill never scrolls up and down inside. ---------- */
  viewer() {
    const P = BillPreview;
    return `<div class="bp-mpages" role="group" aria-label="${escapeAttr(t('bp.page'))}">${P.thumbs()}</div>
      <div class="bp-frame">
        <div class="bp-stage" id="bp-stage" tabindex="0">
          <div class="bp-sizer" id="bp-sizer"><div class="bp-paper" id="bp-paper" lang="es">${P['page' + P.page]()}</div></div>
        </div>
        <p class="bp-hint small muted">${escapeHtml(t('bp.zoomHint'))}</p>
      </div>`;
  },

  /** Side column, top: the pages as thumbnails (the page switcher) and zoom. */
  nav() {
    const P = BillPreview;
    const pct = Math.round((P.zoom == null ? P._fit || 1 : P.zoom) * 100) + '%';
    return `<div class="eyebrow">${escapeHtml(t('bp.nav.title'))}</div>
      <div class="bp-thumbs" role="group" aria-label="${escapeAttr(t('bp.page'))}">${P.thumbs()}</div>
      <div class="bp-zoom">
        <span class="small muted">${escapeHtml(t('bp.nav.zoom'))}</span>
        <button type="button" class="bp-zbtn" data-zoom="out" aria-label="${escapeAttr(t('bp.zoomOut'))}">−</button>
        <span class="bp-zpct" id="bp-zpct" aria-live="off">${escapeHtml(pct)}</span>
        <button type="button" class="bp-zbtn" data-zoom="in" aria-label="${escapeAttr(t('bp.zoomIn'))}">+</button>
        <button type="button" class="bp-zbtn bp-fit" data-zoom="fit" aria-pressed="${P.zoom == null}">${escapeHtml(t('bp.fit'))}</button>
      </div>`;
  },

  /** One small picture per page, drawn from the field map: a bar per mark on that page, in its status colour. */
  thumbs() {
    const P = BillPreview, out = [];
    for (let n = 1; n <= BillMap.pages; n++) {
      const bars = BillMap.onPage(n).map(f => `<span class="bp-tb is-${f.status}"></span>`).join('');
      out.push(`<button type="button" class="bp-thumb" data-page="${n}" aria-pressed="${n === P.page}" aria-label="${escapeAttr(t('bp.pageN', { n }))}">
          <span class="bp-thumb-paper" aria-hidden="true">${bars}</span><span class="bp-thumb-n">${n}</span></button>`);
    }
    return out.join('');
  },

  /* Pieces of page 1 shared with the welcome card's close-up (peek), so the two can't drift apart. */
  whoBlock() {
    const P = BillPreview;
    return `<div class="bp-stack">
          <b class="bp-h1">Su factura de electricidad</b>
          ${P.box('name', 150)}
          <span class="bp-line">Su número de cuenta: ${P.lockBox('account')}</span>
        </div>`;
  },
  periodBlock(b) {
    const P = BillPreview;
    return P.mark('period', `<span class="bp-text">Para el periodo del ${escapeHtml(P.esLong(b.period.start))} al ${escapeHtml(P.esLong(b.period.end))}&nbsp; Fecha de expedición de esta factura: ${escapeHtml(P.esLong(b.period.issued))}</span><span class="bp-text">Ciclo de facturación: ${escapeHtml(b.account.cycle)}</span>`, { block: true, cls: 'bp-stack' });
  },
  totalBox(b) { return BillPreview.mark('balance', `<span class="bp-boxlabel">CANTIDAD TOTAL ADEUDADA</span><b class="bp-big">${BillPreview.usd(b.balance.total)}</b>`, { block: true, cls: 'bp-boxed' }); },
  usageBox(b) { return BillPreview.mark('reading', `<span class="bp-boxlabel">CONSUMO</span><b class="bp-big">${BillPreview.kwh(b.kwh)} kWh</b>`, { block: true, cls: 'bp-boxed' }); },

  /** The welcome card's companion, under it: the top of page 1 with a key in the order the marks appear on it.
   *  Pointing at a key row (focus or a tap on phones) keeps only those marks lit; a plain link opens page 1. */
  peek() {
    const P = BillPreview, b = P.bill(), sel = P.sel;
    P.sel = null; P._static = 'bare';   // nothing highlighted, no badges
    let paper;
    try {
      paper = `<div class="bp-peek-paper" lang="es">
        ${P.whoBlock()}
        ${P.periodBlock(b)}
        <div class="bp-peek-boxes">${P.totalBox(b)}${P.usageBox(b)}</div>
        <span class="bp-greyline" style="width:70%"></span><span class="bp-greyline" style="width:90%"></span>
      </div>`;
    } finally {
      P.sel = sel; P._static = false;   // even if drawing threw: the full page keeps its badges and selection
    }
    // the order the marks appear on the bill: name, account number, then the period, total and usage
    const rows = ['never', 'code', 'saved'].map(s => `<button type="button" class="bp-peek-row" data-peek="${s}" aria-pressed="false">
          <span class="bp-sw is-${s}" aria-hidden="true"></span>
          <span><b>${escapeHtml(t('bp.status.' + s))}</b><span class="bp-peek-sub">${escapeHtml(t('bp.peek.' + s))}</span></span>
        </button>`).join('');
    return `<section class="card bp-peek" aria-labelledby="bp-peek-title">
        <div>
          <div class="eyebrow">${escapeHtml(t('bp.peek.eyebrow'))}</div>
          <h2 class="bp-peek-title" id="bp-peek-title">${escapeHtml(t('shell.whatWeUse'))}</h2>
          <p class="bp-peek-text">${escapeHtml(t('bp.peek.text'))}</p>
        </div>
        <div class="bp-peek-body">
          <div class="bp-peek-frame" aria-hidden="true">${paper}<span class="bp-peek-fade"></span></div>
          <div class="bp-peek-side">
            <div class="bp-peek-key" role="group" aria-label="${escapeAttr(t('bp.peek.keyLabel'))}">${rows}</div>
            <p class="bp-peek-hint is-point">${escapeHtml(t('bp.peek.hintPoint'))}</p>
            <p class="bp-peek-hint is-tap">${escapeHtml(t('bp.peek.hintTap'))}</p>
            <a class="bp-peek-more" href="#/bill-preview" data-bp-page="1">${escapeHtml(t('bp.peek.cta'))} <span aria-hidden="true">→</span></a>
          </div>
        </div>
      </section>`;
  },
  /** The close-up's key: a mouse lights a row's marks while it points at it, the keyboard while the row has focus,
   *  a tap (phones) turns them on and a second tap off. */
  wirePeek(root) {
    const paper = $('.bp-peek-paper', root), rows = $$('[data-peek]', root);
    if (!paper || !rows.length) return;
    const cur = () => paper.dataset.hl || null;
    const set = s => {
      if (s) paper.dataset.hl = s; else delete paper.dataset.hl;
      rows.forEach(r => r.setAttribute('aria-pressed', String(r.dataset.peek === s)));
    };
    // keyboard focus; :focus-visible is unknown to older Safari, where matches() throws: any focus counts there
    const kb = r => { if (document.activeElement !== r) return false; try { return r.matches(':focus-visible'); } catch (e) { return true; } };
    let mouse = false, before = null;
    rows.forEach(r => {
      const s = r.dataset.peek;
      r.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') set(s); });
      // moving off goes back to the row the keyboard lit, if one still has the focus
      r.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { const f = rows.find(kb); set(f ? f.dataset.peek : null); } });
      r.addEventListener('pointerdown', e => { mouse = e.pointerType === 'mouse'; before = cur(); });
      r.addEventListener('focus', () => { if (kb(r)) set(s); });
      r.addEventListener('blur', () => { if (cur() === s) set(null); });
      r.addEventListener('click', e => {
        if (e.detail === 0) { set(cur() === s ? null : s); return; }   // Enter or Space
        if (!mouse) set(before === s ? null : s);                     // a tap
      });
    });
  },
  /** Opens the page on page n, with its first mark in the panel (the close-up's link). */
  openOn(n) {
    const P = BillPreview;
    P.page = n; P.sel = P.FIRST[n]; P.zoom = null;
  },

  page1() {
    const P = BillPreview, b = P.bill(), c = b.comparison, days = BillMap.example.comparisonDays;
    const bars = [
      { label: P.esShort(b.history13[0].ym + '-15', 'my'), kwh: c.sameMonthLastYear.kwh, days: days.sameMonthLastYear, rate: c.sameMonthLastYear.rate, est: c.sameMonthLastYear.readingType === 'estimated' },
      { label: P.esShort(b.history13[11].ym + '-15', 'my'), kwh: c.prevMonth.kwh, days: days.prevMonth, rate: c.prevMonth.rate, est: c.prevMonth.readingType === 'estimated' },
      { label: P.esShort(b.period.end, 'my'), kwh: b.kwh, days: b.period.days, rate: b.charges.current / b.kwh, est: b.meter.readingType === 'estimated' }
    ];
    const max = Math.max(...bars.map(x => x.kwh));
    const barHtml = bars.map(x => `<div class="bp-cbar">
        <b>${P.kwh(x.kwh)} kWh</b>
        <span class="bp-cbar-bar${x.est ? ' is-est' : ''}" style="height:${Math.round(x.kwh / max * 110)}px"></span>
        <span class="bp-small">${escapeHtml(x.label)}<br>${x.days} días · $${x.rate.toFixed(4)}/kWh</span>
      </div>`).join('');
    const avg = { day: b.charges.current / b.period.days, kwhDay: b.kwh / b.period.days, rate12: b.history13.slice(1).reduce((s, h) => s + h.costPerKwh, 0) / 12 };
    return `${P.watermark()}
      <div class="bp-head">
        ${P.whoBlock()}
        <span class="bp-muted">${P.pageOf(1)}</span>
      </div>
      ${P.periodBlock(b)}
      <div class="bp-boxes">
        ${P.totalBox(b)}
        ${P.mark('period', `<span class="bp-boxlabel">FECHA DE VENCIMIENTO</span><b class="bp-mid">${escapeHtml(P.esLong(b.period.due))}</b>`, { block: true, cls: 'bp-boxed' })}
        ${P.usageBox(b)}
      </div>
      ${P.mark('comparison', `<b class="bp-h2">Comparación de consumo</b><div class="bp-cbars">${barHtml}</div><span class="bp-small">▨ Lectura estimada &nbsp; ■ Lectura actual</span>`, { block: true, cls: 'bp-stack bp-pad' })}
      ${P.mark('averages', `<div class="bp-avg"><span>Costo promedio por día</span><b>${P.usd(avg.day)}</b></div>
        <div class="bp-avg"><span>Promedio de consumo diario</span><b>${avg.kwhDay.toFixed(1)} kWh</b></div>
        <div class="bp-avg"><span>Costo promedio de 12 meses por kWh</span><b>$${avg.rate12.toFixed(4)}</b></div>`, { block: true, cls: 'bp-avgs' })}
      <div class="bp-stub">
        <span class="bp-small bp-muted">Desprenda y envíe con su pago</span>
        <div class="bp-stub-cols">
          <div class="bp-stack">
            <span class="bp-line">Cuenta: ${P.lockBox('account')}</span>
            ${P.mark('balance', `<span class="bp-text">Cantidad adeudada: ${P.usd(b.balance.total)}</span>`, { cls: 'bp-inline' })}
            ${P.mark('period', `<span class="bp-text">Fecha de vencimiento: ${escapeHtml(P.esLong(b.period.due))}</span>`, { cls: 'bp-inline' })}
          </div>
          <div class="bp-stack">
            ${P.box('name', 200)}
            ${P.box('address', 220)}
            ${P.box('address', 170)}
          </div>
        </div>
      </div>`;
  },

  page2() {
    const P = BillPreview, b = P.bill();
    const widths = [[100, 96, 98, 62], [100, 94, 99, 97, 45], [100, 97, 70], [100, 94, 99, 97, 45, 100, 96, 98, 62], [100, 97, 70]];
    const titles = ['Explicación de cargos', 'Subsidios', 'Cláusulas de reconciliación', 'Derecho a objetar su factura', 'Cómo comunicarse'];
    const blocks = titles.map((title, i) => `<div class="bp-stack bp-dim"><b class="bp-h2">${title}</b>${widths[i].map(w => `<span class="bp-greyline" style="width:${w}%"></span>`).join('')}</div>`).join('');
    return `${P.watermark()}${P.pageHead(b, 2)}
      ${P.mark('explainer', blocks, { block: true, cls: 'bp-stack bp-gap' })}`;
  },

  page3() {
    const P = BillPreview, b = P.bill(), ch = b.charges;
    const row = (label, rate, amount, strong) => `<div class="bp-crow${strong ? ' is-strong' : ''}"><span>${escapeHtml(label)}</span><span>${escapeHtml(rate)}</span><span>${amount}</span></div>`;
    const lines = [
      row('Cargo por Cliente', '', P.usd(ch.customer.amount)),
      row('Cargo por Consumo', `${P.kwh(ch.consumption.kwh)} kWh x $${ch.consumption.rate}`, P.usd(ch.consumption.amount)),
      row('Cargo por Consumo Adicional', `${P.kwh(ch.consumptionAdd.kwh)} kWh x $${ch.consumptionAdd.rate}`, P.usd(ch.consumptionAdd.amount)),
      row('Subtotal', '', P.usd(ch.serviceSubtotal), true)
    ].concat(ch.clauses.map(c => row(c.label, `${P.kwh(c.kwh)} kWh x $${c.rate}`, P.usd(c.amount))))
      .concat([row('Subtotal', '', P.usd(ch.clausesSubtotal), true), row('Total', '', P.usd(ch.current), true)]);
    const bal = b.balance;
    const detail = [['Cantidad adeudada del periodo anterior', P.usd(bal.previous)], ['Pagos acreditados', P.usd(-bal.payments)], ['Balance', P.usd(bal.previous + bal.payments)],
      ['Cargos corrientes', P.usd(ch.current)], ['Cantidad Total Adeudada', P.usd(bal.total)]]
      .map((x, i) => `<div class="bp-drow${i === 4 ? ' is-strong' : ''}"><span>${x[0]}</span><span>${x[1]}</span></div>`).join('')
      + `<div class="bp-drow bp-muted"><span>Depósito(s) o bono(s) recibido(s)</span><span>${P.usd(bal.deposit)}</span></div>`;
    const meter = b.meter;
    return `${P.watermark()}${P.pageHead(b, 3)}
      <div class="bp-cols">
        ${P.mark('balance', `<b class="bp-h2">Detalle de la cuenta</b>${detail}`, { block: true, cls: 'bp-stack bp-pad bp-grow' })}
        ${P.mark('pie', `<div class="bp-dim bp-pie"><b class="bp-h2">Desglose</b>
          <svg viewBox="0 0 36 36" aria-hidden="true" focusable="false"><circle cx="18" cy="18" r="14" stroke-dasharray="30 58"/><circle cx="18" cy="18" r="14" stroke-dasharray="40 48" stroke-dashoffset="-30" class="l2"/><circle cx="18" cy="18" r="14" stroke-dasharray="18 70" stroke-dashoffset="-70" class="l3"/></svg>
          <span class="bp-small">Tarifa Base · Combustible · Compra de Energía · Subsidios, CILTA y Otros</span></div>`, { block: true, cls: 'bp-piebox' })}
      </div>
      <div class="bp-stack">
        <b class="bp-h2">Información del medidor y del servicio</b>
        <span class="bp-line">Dirección del servicio: ${P.box('address', 210)} <span class="bp-sp">ID localidad:</span> ${P.box('address', 80)}</span>
        ${P.mark('tariff', `<span class="bp-text">Tarifa: ${escapeHtml(b.account.tariffLabel)} &nbsp; Periodo: ${escapeHtml(P.esShort(b.period.start))} a ${escapeHtml(P.esShort(b.period.end))} &nbsp; Próxima lectura: ${escapeHtml(P.esShort(P.nextReading(b), 'dm'))}</span>`, { cls: 'bp-inline bp-self' })}
        <div class="bp-mhead"><span>Número de contador</span><span>Fecha de lectura</span><span>Lectura actual</span><span>Fecha lectura anterior</span><span>Lectura anterior</span><span>Consumo kWh</span><span>Días</span><span>Constante</span></div>
        <div class="bp-mrow">
          ${P.mark('meterNumber', '<span class="bp-black bp-fill"></span>', { cls: 'bp-inline bp-fill', pos: 'tl' })}
          ${P.mark('reading', `<span>${escapeHtml(P.esShort(b.period.end, 'dm'))}</span><span>${meter.curr.toFixed(2)} <b>${escapeHtml(Profile.markers[meter.readingType] || '?')}</b></span><span>${escapeHtml(P.esShort(b.period.start, 'dm'))}</span><span>${meter.prev.toFixed(2)}</span><span>${P.kwh(b.kwh)}.00</span><span>${b.period.days}</span><span>${meter.constant}</span>`, { block: true, cls: 'bp-mvals' })}
        </div>
      </div>
      ${P.mark('charges', `<b class="bp-h2">Detalle de los cargos corrientes</b><div class="bp-crow bp-chead"><span>DESCRIPCIÓN</span><span>TARIFA</span><span>CARGO</span></div><div class="bp-small bp-muted">Cargos por Servicio</div>${lines.slice(0, 4).join('')}<div class="bp-small bp-muted">Cláusulas de Reconciliación</div>${lines.slice(4).join('')}`, { block: true, cls: 'bp-stack bp-pad' })}`;
  },
  /** The bill prints "Próxima lectura" as a day-month about a month after the current reading. */
  nextReading(b) {
    const d = new Date(b.period.end + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + 30);
    return d.toISOString().slice(0, 10);
  },

  page4() {
    const P = BillPreview, b = P.bill(), h = b.history13;
    const maxK = Math.max(...h.map(x => x.kwh));
    const bars = h.map(x => `<div class="bp-hbar"><span class="bp-tiny">${P.kwh(x.kwh)}</span><span class="bp-hb is-${x.type}" style="height:${Math.round(x.kwh / maxK * 150)}px"></span></div>`).join('');
    const labels = h.map(x => `<span class="bp-tiny">${escapeHtml(P.esShort(x.ym + '-15', 'my'))}</span>`).join('');
    const minR = Math.min(...h.map(x => x.costPerKwh)), maxR = Math.max(...h.map(x => x.costPerKwh));
    const dots = h.map(x => `<div class="bp-hbar"><span class="bp-tiny">$${x.costPerKwh.toFixed(2)}</span><span class="bp-dot" style="margin-bottom:${Math.round((x.costPerKwh - minR) / ((maxR - minR) || 1) * 70)}px"></span></div>`).join('');
    return `${P.watermark()}${P.pageHead(b, 4)}
      ${P.mark('history', `<div class="bp-stack"><b class="bp-h2">Historial de consumo (kWh)</b><div class="bp-hist">${bars}</div><div class="bp-hlabels">${labels}</div><span class="bp-small">■ Lectura &nbsp; ■ Estimado &nbsp; □ Ajustado</span></div>
        <div class="bp-stack"><b class="bp-h2">Costo por kWh</b><div class="bp-hist is-short">${dots}</div><div class="bp-hlabels">${labels}</div></div>`, { block: true, cls: 'bp-stack bp-gap' })}
      <span class="bp-line">ID localidad: ${P.box('address', 110)}</span>`;
  },

  /* ---------- Side panel: the field being pointed at ---------- */
  panel() {
    const P = BillPreview, f = BillMap.field(P.sel) || BillMap.fields[0];
    const n = BillMap.number(f.id), total = BillMap.fields.length;
    const where = f.pages.length ? PrivacyNav.pagesText(f.pages) : t('bp.f.' + f.id + '.where');
    const how = f.status === 'code' ? `<div class="bp-panel-links"><a class="bp-link" href="${PrivacyNav.href(2)}">${escapeHtml(t('bp.panel.how'))} →</a></div>` : '';
    return `<div class="bp-panel-head">
        <div class="bp-where">${escapeHtml(where)}</div>
        <button type="button" class="icon-btn bp-sheet-close" data-action="sheet-close" aria-label="${escapeAttr(t('bp.panel.close'))}">${UI.icon('close')}</button>
      </div>
      <div class="bp-panel-title"><span class="bp-num is-dark">${n}</span><h3>${escapeHtml(P.fieldName(f))}</h3></div>
      ${P.statusChip(f.status)}
      <p>${escapeHtml(t('bp.f.' + f.id + '.how', P.fieldVars()))}</p>
      ${how}
      <div class="bp-step">
        <button type="button" class="bp-zbtn" data-step="-1" aria-label="${escapeAttr(t('bp.step.prev'))}">‹</button>
        <span class="bp-zpct">${escapeHtml(t('bp.step.pos', { n, total }))}</span>
        <button type="button" class="bp-zbtn" data-step="1" aria-label="${escapeAttr(t('bp.step.next'))}">›</button>
      </div>`;
  },

  legend() {
    const P = BillPreview, c = BillMap.counts(P.page);
    const item = (s, html) => `<li><span class="bp-sw is-${s}" aria-hidden="true"></span>${html}<b>${c[s]}</b></li>`;
    return `<div class="eyebrow">${escapeHtml(t('bp.legend.title'))}</div>
      <ul class="bp-leg">
        ${item('saved', `<span class="bp-leg-label">${escapeHtml(t('bp.status.saved'))}</span>`)}
        ${item('code', c.code
          ? `<a class="bp-leg-label bp-leg-link" href="${PrivacyNav.href(2)}">${escapeHtml(t('bp.status.code'))} →</a>`
          : `<span class="bp-leg-label">${escapeHtml(t('bp.status.code'))}</span>`)}
        ${item('never', `<span class="bp-leg-label">${escapeHtml(t('bp.status.never'))}</span>`)}
        ${item('skip', `<span class="bp-leg-label muted">${escapeHtml(t('bp.status.skip'))}</span>`)}
      </ul>`;
  },

  /** The fields that aren't printed on the bill (the PDF's file name, the codes the app makes): a list that selects them. */
  offBill() {
    const P = BillPreview;
    const rows = BillMap.fields.filter(f => !f.pages.length).map(f => `<li><button type="button" class="bp-offrow${f.id === P.sel ? ' is-current' : ''}" data-field="${escapeAttr(f.id)}">
        <span class="bp-num">${BillMap.number(f.id)}</span><span class="bp-sw is-${f.status}" aria-hidden="true"></span><span class="bp-off-name">${escapeHtml(P.fieldName(f))}</span></button></li>`).join('');
    return `<div class="eyebrow">${escapeHtml(t('bp.panel.offBill'))}</div><ul class="bp-off">${rows}</ul>`;
  },

  /* ---------- Behaviour ---------- */
  wire(root) {
    const saved = $('[data-saved-link]', root);   // "See what's saved": Settings opens at Your data (#99)
    if (saved) saved.addEventListener('click', e => {
      // only a plain click opens Settings in this tab; one opened elsewhere must not leave the flag behind
      if (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) UI._savedFrom = true;
    });
    const P = BillPreview;
    P.wireViewer(root);
    P.wireNav(root);
    P.wireMarks($('#bp-offbill', root));
    P.wirePanel(root);
  },
  /** The panel is re-rendered on every selection: its close button and its ‹ › through all the fields. */
  wirePanel(root) {
    const P = BillPreview, panel = $('#bp-panel', root);
    if (!panel) return;
    const close = $('[data-action="sheet-close"]', panel);
    if (close) close.addEventListener('click', () => P.openSheet(false, root));
    $$('[data-step]', panel).forEach(btn => btn.addEventListener('click', () => P.step(+btn.getAttribute('data-step'), root)));
  },
  /** ‹ › go through all the fields in number order, turning the page when the next one is on another page. */
  step(d, root) {
    const P = BillPreview, list = BillMap.fields, i = BillMap.number(P.sel) - 1;
    const f = list[(i + d + list.length) % list.length];
    P.sel = f.id;
    if (f.pages.length && f.pages.indexOf(P.page) < 0) P.showPage(f.pages[0], root);
    else P.select(f.id, root);
    const btn = $(`#bp-panel [data-step="${d}"]`, root);
    if (btn) btn.focus();
  },

  /** The viewer and the side column's page card are re-rendered when the page changes, so their wiring is separate. */
  wireViewer(root) {
    const P = BillPreview;
    const viewer = $('#bp-viewer', root);
    $$('.bp-thumb', viewer).forEach(btn => btn.addEventListener('click', () => P.showPage(+btn.getAttribute('data-page'), root)));
    P.wireStage(root);
    P.wireMarks(viewer);
    P.setZoom(P.zoom, root);
  },
  wireNav(root) {
    const P = BillPreview, nav = $('#bp-nav', root);
    if (!nav) return;
    $$('.bp-thumb', nav).forEach(btn => btn.addEventListener('click', () => P.showPage(+btn.getAttribute('data-page'), root)));
    $$('[data-zoom]', nav).forEach(btn => btn.addEventListener('click', () => {
      const z = btn.getAttribute('data-zoom');
      if (z === 'fit') P.setZoom(null, root);
      else P.setZoom((P.zoom == null ? P.fitZoom(root) : P.zoom) * (z === 'in' ? 1.25 : 0.8), root);
    }));
  },

  /** Hover, focus or tap on a mark, badge or off-bill row selects that field. A tap on a phone also opens the sheet. */
  wireMarks(scope) {
    const P = BillPreview, root = $('#main');
    $$('[data-field]', scope).forEach(el => {
      const id = el.getAttribute('data-field');
      PrivacyNav.onHover(el, () => P.select(id, root));
      el.addEventListener('focus', () => P.select(id, root));
      el.addEventListener('click', e => {
        P.select(id, root);
        if (el.classList.contains('bp-badge') || el.classList.contains('bp-mark') || el.classList.contains('bp-offrow')) { e.stopPropagation(); P.openSheet(true, root); }
      });
    });
  },

  select(id, root) {
    const P = BillPreview;
    if (!BillMap.field(id)) return;
    P.sel = id;
    $$('.is-current', root).forEach(el => { el.classList.remove('is-current'); if (el.classList.contains('bp-badge')) el.setAttribute('aria-pressed', 'false'); });
    $$(`[data-field="${id}"]`, root).forEach(el => { el.classList.add('is-current'); if (el.classList.contains('bp-badge')) el.setAttribute('aria-pressed', 'true'); });
    const panel = $('#bp-panel', root);
    if (!panel) return;
    panel.innerHTML = P.panel();
    P.wirePanel(root);
  },

  openSheet(open, root) {
    const P = BillPreview;
    P.sheetOpen = !!open;
    const panel = $('#bp-panel', root);
    if (panel) panel.classList.toggle('is-open', P.sheetOpen);
  },

  showPage(n, root) {
    const P = BillPreview;
    if (n < 1 || n > BillMap.pages) return;
    P.page = n;
    // the panel follows the page: its first mark, unless the current field is also on this page
    const cur = BillMap.field(P.sel);
    if (!cur || cur.pages.indexOf(n) < 0) P.sel = P.FIRST[n] || BillMap.onPage(n)[0].id;
    const viewer = $('#bp-viewer', root);
    const stage = $('#bp-stage', root);
    const scroll = stage ? { l: stage.scrollLeft, t: stage.scrollTop } : null;
    viewer.innerHTML = P.viewer();
    $('#bp-nav', root).innerHTML = P.nav();
    $('#bp-legend', root).innerHTML = P.legend();
    P.wireViewer(root);
    P.wireNav(root);
    P.select(P.sel, root);
    if (scroll) { const s = $('#bp-stage', root); s.scrollLeft = scroll.l; s.scrollTop = 0; }
  },

  /* ---------- Zoom: the paper is scaled with a transform; the sizer gives the box its real size. Fit fills the width. ---------- */
  fitZoom(root) {
    const stage = $('#bp-stage', root);
    const w = stage ? stage.clientWidth - 2 * BillPreview.stagePad(stage) : BillPreview.PAPER_W;
    return Math.max(BillPreview.ZOOM_MIN, Math.min(BillPreview.ZOOM_MAX, w / BillPreview.PAPER_W));
  },
  stagePad(stage) { return parseFloat(getComputedStyle(stage).paddingLeft) || 0; },
  setZoom(z, root) {
    const P = BillPreview;
    P.zoom = z == null ? null : Math.max(P.ZOOM_MIN, Math.min(P.ZOOM_MAX, z));
    const paper = $('#bp-paper', root), sizer = $('#bp-sizer', root), pct = $('#bp-zpct', root), fit = $('.bp-fit', root);
    if (!paper || !sizer) return;
    const scale = P.zoom == null ? P.fitZoom(root) : P.zoom;
    if (P.zoom == null) P._fit = scale;
    paper.style.transform = `scale(${scale})`;
    sizer.style.width = Math.round(P.PAPER_W * scale) + 'px';
    sizer.style.height = Math.round(paper.offsetHeight * scale) + 'px';
    if (pct) pct.textContent = Math.round(scale * 100) + '%';
    if (fit) fit.setAttribute('aria-pressed', String(P.zoom == null));
  },
  /** Drag to pan, pinch and ctrl+wheel to zoom, double-tap to toggle 100% / fit, keyboard + − 0. */
  wireStage(root) {
    const P = BillPreview, stage = $('#bp-stage', root);
    if (!stage) return;
    const pts = new Map();
    let drag = null, pinch = null, lastTap = 0;
    stage.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) { drag = { x: e.clientX, y: e.clientY, l: stage.scrollLeft, t: stage.scrollTop, moved: false }; }
      if (pts.size === 2) { const [a, b] = Array.from(pts.values()); pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: P.zoom == null ? P.fitZoom(root) : P.zoom }; drag = null; }
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size === 2) {
        const [a, b] = Array.from(pts.values());
        P.setZoom(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, root);
      } else if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
        stage.scrollLeft = drag.l - dx; stage.scrollTop = drag.t - dy;
      }
    });
    const up = e => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (drag && !drag.moved && e.pointerType === 'touch') {
        const now = Date.now();
        if (now - lastTap < 300) P.setZoom(P.zoom == null ? 1 : null, root);   // double-tap
        lastTap = now;
      }
      if (!pts.size) drag = null;
    };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    stage.addEventListener('dblclick', e => { if (e.target.closest('button')) return; P.setZoom(P.zoom == null ? 1 : null, root); });
    stage.addEventListener('wheel', e => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      P.setZoom((P.zoom == null ? P.fitZoom(root) : P.zoom) * (e.deltaY < 0 ? 1.1 : 0.9), root);
    }, { passive: false });
    stage.addEventListener('keydown', e => {
      if (e.target !== stage) return;
      if (e.key === '+' || e.key === '=') { e.preventDefault(); P.setZoom((P.zoom == null ? P.fitZoom(root) : P.zoom) * 1.25, root); }
      else if (e.key === '-') { e.preventDefault(); P.setZoom((P.zoom == null ? P.fitZoom(root) : P.zoom) * 0.8, root); }
      else if (e.key === '0') { e.preventDefault(); P.setZoom(null, root); }
    });
    if (!P._resize) {
      P._resize = () => { if (State.view === 'bill-preview' && P.zoom == null) P.setZoom(null, document); };
      window.addEventListener('resize', P._resize);
    }
  }
};
