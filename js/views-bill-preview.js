/* EnergíaPR — views-bill-preview.js: Bill Preview (DESIGN.md §5.8, VISUAL-DESIGN.md §8.4).
 * Reached from Settings → Privacy (#/bill-preview), not a tab. Shows a redrawn example bill (synthetic figures from
 * js/billmap-luma.js) with every field marked by what the app does with it, a panel that follows the mark being
 * pointed at, a table of every field, and how the account number becomes a code. "More detail" is always on here
 * (detailLocked): the page is the explanation, so there is no shorter version of it.
 *
 * The drawing is HTML, not an image: it zooms with CSS, its text stays selectable and readable by assistive tech,
 * and the black boxes have nothing underneath. Printed labels stay in Spanish, as on paper (docs/BILL-FORMATS.md);
 * everything around them goes through t().
 */
'use strict';

registerView('bill-preview', {
  tab: false,
  needsData: false,
  detailLocked: true,
  render() { return BillPreview.render(); },
  after(A, root) { BillPreview.wire(root); }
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
  open: { table: false, codes: false },   // the two sections under the bill start closed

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
    // the welcome card's close-up is one big link: its badges are pictures, not buttons
    if (BillPreview._static) return `<span class="bp-badge${extraClass ? ' ' + extraClass : ''}" aria-hidden="true">${n}</span>`;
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
    const P = BillPreview;
    return `<div class="bp-top">
        <a class="bp-back" href="${escapeAttr(UI.backHref('settings'))}">${UI.icon('arrow')}${escapeHtml(t('bp.back'))}</a>
        <div class="eyebrow">${escapeHtml(t('bp.eyebrow'))}</div>
        <h2 class="settings-title">${escapeHtml(t('bp.title'))}</h2>
        <p class="bp-intro">${tHtml('bp.intro', { utility: Profile.utility })}</p>
      </div>
      <div class="bp-layout">
        <section class="card bp-viewer" id="bp-viewer" aria-label="${escapeAttr(t('bp.example'))}">${P.viewer()}</section>
        <aside class="bp-side">
          <section class="card bp-nav" id="bp-nav">${P.nav()}</section>
          <section class="card bp-panel" id="bp-panel" aria-live="polite">${P.panel()}</section>
          <section class="card bp-legend" id="bp-legend">${P.legend()}</section>
          <p class="flag tone-info bp-note">${UI.icon('info')}<span>${tHtml('bp.note')}</span></p>
        </aside>
      </div>
      ${P.fold('table', t('bp.table.title'), t('bp.table.summary', { n: BillMap.fields.length }), `<div class="table-card bp-table" id="bp-table">${P.table()}</div>`)}
      ${P.fold('codes', t('bp.codes.title'), t('bp.codes.summary'), `<div class="bp-codes" id="bp-codes">${P.codes()}</div>`)}`;
  },

  /** A section under the bill, closed until opened (by its own button or by a link that points into it). */
  fold(name, title, summary, body) {
    const open = BillPreview.open[name];
    return `<section class="bp-fold${open ? ' is-open' : ''}" id="bp-fold-${name}" data-fold="${name}">
        <button type="button" class="bp-fold-btn" aria-expanded="${open}" aria-controls="bp-fold-${name}-body">
          <span class="bp-chev" aria-hidden="true"><svg class="ico" viewBox="0 0 24 24" focusable="false"><path d="M9 6l6 6-6 6"/></svg></span>
          <span class="bp-fold-text"><span class="bp-fold-title">${escapeHtml(title)}</span><span class="bp-fold-sub">${escapeHtml(summary)}</span></span>
        </button>
        <div class="bp-fold-body" id="bp-fold-${name}-body"${open ? '' : ' hidden'}>${body}</div>
      </section>`;
  },

  /* ---------- Viewer: the drawn page (phones also get a row of page thumbnails above it).
     Side by side, the frame fills the card, which is as tall as the side column, so the bill scrolls inside. ---------- */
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

  /** The welcome card's companion: a close-up of the top of page 1, one link that opens this page on page 1. */
  peek() {
    const P = BillPreview, b = P.bill(), sel = P.sel;
    P.sel = null; P._static = true;     // nothing highlighted, badges as pictures
    const paper = `<div class="bp-peek-paper" lang="es" aria-hidden="true">
        ${P.whoBlock()}
        ${P.periodBlock(b)}
        <div class="bp-peek-boxes">${P.totalBox(b)}${P.usageBox(b)}</div>
        <span class="bp-greyline" style="width:70%"></span><span class="bp-greyline" style="width:90%"></span>
      </div>`;
    P.sel = sel; P._static = false;
    const key = ['saved', 'code', 'never'].map(s => `<li><span class="bp-sw is-${s}" aria-hidden="true"></span>${escapeHtml(t('bp.status.' + s))}</li>`).join('');
    return `<section class="card bp-peek" aria-labelledby="bp-peek-title">
        <div class="eyebrow" id="bp-peek-title">${escapeHtml(t('bp.title'))}</div>
        <p class="bp-peek-text">${escapeHtml(t('bp.peek.text'))}</p>
        <a class="bp-peek-link" href="#/bill-preview" data-bp-page="1">
          ${paper}
          <span class="bp-peek-fade" aria-hidden="true"></span>
          <span class="bp-peek-cta">${escapeHtml(t('bp.peek.cta'))} <span aria-hidden="true">→</span></span>
        </a>
        <ul class="bp-peek-key">${key}</ul>
      </section>`;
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
    const dots = h.map(x => `<div class="bp-hbar"><span class="bp-tiny">${x.costPerKwh.toFixed(4)}</span><span class="bp-dot" style="margin-bottom:${Math.round((x.costPerKwh - minR) / ((maxR - minR) || 1) * 70)}px"></span></div>`).join('');
    return `${P.watermark()}${P.pageHead(b, 4)}
      ${P.mark('history', `<div class="bp-stack bp-dim"><b class="bp-h2">Historial de consumo (kWh)</b><div class="bp-hist">${bars}</div><div class="bp-hlabels">${labels}</div><span class="bp-small">■ Lectura &nbsp; ■ Estimado &nbsp; □ Ajustado</span></div>
        <div class="bp-stack bp-dim"><b class="bp-h2">Costo por kWh</b><div class="bp-hist is-short">${dots}</div></div>`, { block: true, cls: 'bp-stack bp-gap' })}
      <span class="bp-line">ID localidad: ${P.box('address', 110)}</span>`;
  },

  /* ---------- Side panel: the field being pointed at ---------- */
  panel() {
    const P = BillPreview, f = BillMap.field(P.sel) || BillMap.fields[0];
    const n = BillMap.number(f.id);
    const onPage = f.pages.indexOf(P.page) >= 0 ? P.page : f.pages[0];
    const where = onPage ? t('bp.panel.on', { n: onPage }) : t('bp.panel.offBill');
    const how = f.status === 'code' ? `<button type="button" class="bp-link" data-scroll="bp-fold-codes">${escapeHtml(t('bp.panel.how'))} ↓</button>` : '';
    return `<div class="bp-panel-head">
        <div class="eyebrow">${escapeHtml(t('bp.panel.eyebrow'))} · ${escapeHtml(where)}</div>
        <button type="button" class="icon-btn bp-sheet-close" data-action="sheet-close" aria-label="${escapeAttr(t('bp.panel.close'))}">${UI.icon('close')}</button>
      </div>
      <div class="bp-panel-title"><span class="bp-num is-dark">${n}</span><h3>${escapeHtml(P.fieldName(f))}</h3></div>
      ${P.statusChip(f.status)}
      <p>${escapeHtml(t('bp.f.' + f.id + '.short', P.fieldVars()))}</p>
      <div class="bp-panel-links">${how}<button type="button" class="bp-link" data-scroll="bp-row-${escapeAttr(f.id)}">${escapeHtml(t('bp.panel.row', { n }))} ↓</button></div>`;
  },

  legend() {
    const P = BillPreview, c = BillMap.counts(P.page);
    const item = (s, html) => `<li><span class="bp-sw is-${s}" aria-hidden="true"></span>${html}<b>${c[s]}</b></li>`;
    return `<div class="eyebrow">${escapeHtml(t('bp.legend.title'))}</div>
      <ul class="bp-leg">
        ${item('saved', `<span class="bp-leg-label">${escapeHtml(t('bp.status.saved'))}</span>`)}
        ${item('code', c.code
          ? `<button type="button" class="bp-leg-label bp-leg-link" data-scroll="bp-fold-codes">${escapeHtml(t('bp.status.code'))} ↓</button>`
          : `<span class="bp-leg-label">${escapeHtml(t('bp.status.code'))}</span>`)}
        ${item('never', `<span class="bp-leg-label">${escapeHtml(t('bp.status.never'))}</span>`)}
        ${item('skip', `<span class="bp-leg-label muted">${escapeHtml(t('bp.status.skip'))}</span>`)}
      </ul>`;
  },

  /* ---------- Every field ---------- */
  table() {
    const P = BillPreview, vars = P.fieldVars();
    const rows = BillMap.fields.map((f, i) => {
      const how = f.status === 'code' ? ` <button type="button" class="bp-link" data-scroll="bp-fold-codes">${escapeHtml(t('bp.panel.how'))} ↓</button>` : '';
      return `<tr class="bp-row${f.id === P.sel ? ' is-current' : ''}" id="bp-row-${escapeAttr(f.id)}" data-field="${escapeAttr(f.id)}">
        <td><span class="bp-num">${i + 1}</span></td>
        <td><b>${escapeHtml(P.fieldName(f))}</b><br><span class="muted small">${escapeHtml(t('bp.f.' + f.id + '.where'))}</span></td>
        <td>${P.statusChip(f.status)}</td>
        <td class="bp-how">${escapeHtml(t('bp.f.' + f.id + '.how', vars))}${how}</td>
      </tr>`;
    }).join('');
    return `<div class="table-scroll"><table>
        <thead><tr><th>${escapeHtml(t('bp.table.n'))}</th><th>${escapeHtml(t('bp.table.field'))}</th><th>${escapeHtml(t('bp.table.keep'))}</th><th>${escapeHtml(t('bp.table.how'))}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>`;
  },

  /* ---------- How we hide the account number ---------- */
  codes() {
    const P = BillPreview, ex = BillMap.example, b = ex.bill, vars = P.fieldVars();
    // The two bill codes are worked out here and now (plain SHA-256); the account code needs Web Crypto, so the
    // checked value from the map is shown (tools/check_fingerprint.js proves all three).
    const stamped = Fingerprint.stamp(b, BillMap.profile, ex.codes.account);
    const short = ex.codes.account.slice(0, 8) + '…' + ex.codes.account.slice(-7);
    const code = (key, step, method, inputs, out) => `<div class="bp-code">
        <div class="bp-code-what"><span class="eyebrow">${escapeHtml(t('bp.codes.step.' + step))}</span><b>${escapeHtml(t('bp.codes.' + key + '.name'))}</b><span class="muted">${escapeHtml(t('bp.codes.' + key + '.why'))}</span></div>
        <div class="bp-code-in"><span class="eyebrow">${escapeHtml(t('bp.codes.from'))}</span>${inputs.map(x => `<div class="bp-code-row"><span>${escapeHtml(x[0])}</span><code>${escapeHtml(x[1])}</code></div>`).join('')}</div>
        <div class="bp-code-arrow">${UI.icon('arrow')}<span class="small muted">${escapeHtml(method)}</span></div>
        <div class="bp-code-out"><span class="eyebrow">${escapeHtml(t('bp.codes.result'))}</span><code>${escapeHtml(out)}</code></div>
      </div>`;
    const card = (k, html) => `<div class="card bp-codecard"><b>${escapeHtml(t('bp.codes.' + k + '.title'))}</b><span>${html}</span></div>`;
    return `<p>${escapeHtml(t('bp.codes.intro', { month: Fmt.monthYearLong(b.period.end) }))}</p>
      <div class="table-card bp-codelist">
        ${code('account', 'account', t('bp.codes.account.method', vars), [[t('bp.codes.in.account'), ex.account], [t('bp.codes.in.salt'), ex.salt]], ex.codes.account)}
        ${code('bill', 'bill', t('bp.codes.method.sha'), [[t('bp.codes.in.utility'), BillMap.profile], [t('bp.codes.in.accountCode'), short], [t('bp.codes.in.period'), b.period.start + ' → ' + b.period.end]], stamped.fingerprint.id)}
        ${code('content', 'content', t('bp.codes.method.sha'), [[t('bp.codes.in.kwh'), P.kwh(b.kwh)], [t('bp.codes.in.current'), P.usd(b.charges.current)], [t('bp.codes.in.readingType'), t('bp.codes.in.readingType.' + b.meter.readingType)]], stamped.fingerprint.content)}
      </div>
      <div class="bp-codecards">
        ${card('can', escapeHtml(t('bp.codes.can.text')))}
        ${card('cant', escapeHtml(t('bp.codes.cant.text', vars)))}
        ${card('where', escapeHtml(t('bp.codes.where.text')))}
      </div>`;
  },

  /* ---------- Behaviour ---------- */
  wire(root) {
    const P = BillPreview;
    P.wireViewer(root);
    P.wireNav(root);
    P.wireMarks($('#bp-table', root));
    P.wireScroll(root);
    $$('.bp-fold-btn', root).forEach(btn => btn.addEventListener('click', () => {
      const name = btn.closest('.bp-fold').getAttribute('data-fold');
      P.setFold(name, !P.open[name], root);
    }));
    const close = $('[data-action="sheet-close"]', root);
    if (close) close.addEventListener('click', () => P.openSheet(false, root));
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

  /** Open or close a section under the bill, in place (no re-render, so the drawing and the selection stay). */
  setFold(name, open, root) {
    const P = BillPreview, sec = $('#bp-fold-' + name, root);
    P.open[name] = !!open;
    if (!sec) return;
    sec.classList.toggle('is-open', P.open[name]);
    $('.bp-fold-btn', sec).setAttribute('aria-expanded', String(P.open[name]));
    $('.bp-fold-body', sec).hidden = !P.open[name];
  },

  /** Scroll links are buttons, not hash links: the hash belongs to the router. */
  wireScroll(scope, root) {
    const P = BillPreview, r = root || scope;
    $$('[data-scroll]', scope).forEach(btn => btn.addEventListener('click', () => {
      const el = $('#' + btn.getAttribute('data-scroll'), r);
      if (!el) return;
      P.openSheet(false, r);
      // a link into a closed section opens it first
      const fold = el.classList.contains('bp-fold') ? el : el.closest('.bp-fold');
      if (fold) P.setFold(fold.getAttribute('data-fold'), true, r);
      el.scrollIntoView({ behavior: 'smooth', block: el.classList.contains('bp-row') ? 'center' : 'start' });
      if (el.classList.contains('bp-row')) P.select(el.getAttribute('data-field'), r);
    }));
  },

  /** Hover, focus or tap on a mark, badge or table row selects that field. A tap on a phone also opens the sheet. */
  wireMarks(scope) {
    const P = BillPreview, root = $('#main');
    $$('[data-field]', scope).forEach(el => {
      const id = el.getAttribute('data-field');
      el.addEventListener('mouseenter', () => P.select(id, root));
      el.addEventListener('focus', () => P.select(id, root));
      el.addEventListener('click', e => {
        if (e.target.closest('[data-scroll]')) return;
        P.select(id, root);
        if (el.classList.contains('bp-badge') || el.classList.contains('bp-mark')) { e.stopPropagation(); P.openSheet(true, root); }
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
    P.wireScroll(panel, root);
    $('[data-action="sheet-close"]', panel).addEventListener('click', () => P.openSheet(false, root));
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
    P.wireScroll($('#bp-legend', root), root);
    P.select(P.sel, root);
    if (scroll) { const s = $('#bp-stage', root); s.scrollLeft = scroll.l; s.scrollTop = 0; }
  },

  /* ---------- Zoom: the paper is scaled with a transform; the sizer gives the scroll box its real size ---------- */
  fitZoom(root) {
    const stage = $('#bp-stage', root);
    const w = stage ? stage.clientWidth - 2 * BillPreview.stagePad(stage) : BillPreview.PAPER_W;
    return Math.max(BillPreview.ZOOM_MIN, Math.min(1, w / BillPreview.PAPER_W));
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
