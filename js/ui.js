/* EnergíaPR — ui.js
 * View registry and router, header (tabs, data tag, Add bills, Simple | Detailed menu,
 * definitions, settings, phone menu), definitions panel, shared components and chart helpers
 * (docs/VISUAL-DESIGN.md §4, §6, §7).
 */
'use strict';

const Views = {};
const TAB_ORDER = ['home', 'consumption', 'readings', 'costs', 'fuel', 'consumers'];

/**
 * def: { render(A) → html, after(A, root)?, tab: true|false, needsData: true|false }
 * render must be synchronous (no async/await inside registerView callbacks, CLAUDE.md §5).
 */
function registerView(id, def) {
  Views[id] = Object.assign({ tab: true, needsData: true }, def);
}

const UI = {
  _charts: [],
  _open: {},          // expander state, kept across re-renders
  _analysis: null,
  _analysisOf: null,
  _panelOpen: false,
  _menuOpen: false,   // Simple | Detailed dropdown
  _navOpen: false,    // phone menu

  /* ---------- Analysis cache ---------- */
  analysis() {
    if (UI._analysisOf !== State.bills) {
      UI._analysis = Calc.analyze(State.bills);
      UI._analysisOf = State.bills;
    }
    return UI._analysis;
  },

  /* ---------- Routing ---------- */
  route() {
    const id = (window.location.hash || '').replace(/^#\/?/, '');
    return Views[id] ? id : (Views.home ? 'home' : Object.keys(Views)[0]);
  },
  go(id) { window.location.hash = '#/' + id; },

  /* ---------- Full render ---------- */
  render() {
    State.view = UI.route();
    UI.renderHeader();
    UI.renderView();
    UI.renderFooter();
    if (UI._panelOpen) UI.renderPanel();
  },

  renderView() {
    UI.destroyCharts();
    const main = $('#main');
    const view = Views[State.view];
    main.className = 'main level-' + State.detailLevel;
    if (!State.loaded) { main.innerHTML = ''; return; }
    const A = UI.analysis();
    if (!view) {   // no page registered yet: the shell still loads data and shows what it holds
      main.innerHTML = A.empty ? UI.emptyState() : `<section class="card empty"><p>${escapeHtml(t('shell.noViews', { n: A.rows.length }))}</p></section>`;
      if (A.empty) UI.wireEmpty(main);
      return;
    }
    if (view.needsData && A.empty) {
      main.innerHTML = UI.emptyState();
      UI.wireEmpty(main);
      return;
    }
    main.innerHTML = `<h1 class="sr-only">${escapeHtml(t('tab.' + State.view))}</h1>` + view.render(A);
    UI.wireCommon(main);
    // Only the latest render may draw: quick re-renders (language, level) would otherwise reuse a canvas.
    const seq = UI._seq = (UI._seq || 0) + 1;
    if (view.after) setTimeout(() => { if (seq === UI._seq) view.after(A, main); }, 0);
  },

  /* ---------- Header ---------- */
  renderHeader() {
    const tabs = TAB_ORDER.filter(id => Views[id] && Views[id].tab).map(id => {
      const active = State.view === id;
      return `<a class="tab${active ? ' is-active' : ''}" href="#/${id}"${active ? ' aria-current="page"' : ''}><span>${escapeHtml(t('tab.' + id))}</span></a>`;
    }).join('');
    const lvl = State.detailLevel;
    const settings = Views.settings
      ? `<a class="icon-btn${State.view === 'settings' ? ' is-pressed' : ''}" href="#/settings" aria-label="${escapeAttr(t('tab.settings'))}" title="${escapeAttr(t('tab.settings'))}">${UI.icon('gear')}</a>`
      : '';
    // Whose data is on screen: example bills (amber dot) or the user's own (green dot). Nothing loaded: no tag.
    const n = State.bills.length;
    const example = State.source === 'sample';
    const tagTip = !n ? '' : (example ? t('shell.exampleTip', { n }) : t('shell.yoursTip', { n }));
    const tag = n ? `<span class="data-tag ${example ? 'is-example' : 'is-yours'}" title="${escapeAttr(tagTip)}"><span class="dot" aria-hidden="true"></span>${escapeHtml(t(example ? 'shell.example' : 'shell.yours'))}<span class="sr-only">: ${escapeHtml(tagTip)}</span></span>` : '';
    // Adding bills is the main action until the user's own bills are in; after that it is a quieter "Add more bills".
    const own = n && !example;
    const add = State.loaded ? `<button type="button" class="btn${own ? '' : ' primary'} compact" data-action="import">${UI.icon('plus')}${escapeHtml(t(own ? 'shell.addMore' : 'shell.add'))}</button><span class="nav-sep" aria-hidden="true"></span>` : '';
    $('#tabs').innerHTML = tabs;
    $('#tabs').setAttribute('aria-label', t('shell.nav'));
    $('#controls').innerHTML = `
      ${tag}
      ${add}
      <div class="menu-wrap">
        <button type="button" class="menu-btn" id="level-btn" aria-haspopup="menu" aria-expanded="${UI._menuOpen}" aria-controls="level-menu"
          aria-label="${escapeAttr(t('shell.level') + ': ' + t('shell.' + lvl))}" title="${escapeAttr(t('shell.level'))}">${escapeHtml(t('shell.' + lvl))}${UI.icon('chevron')}</button>
        <div class="menu" id="level-menu" role="menu" aria-label="${escapeAttr(t('shell.level'))}"${UI._menuOpen ? '' : ' hidden'}>
          ${['simple', 'detailed'].map(l => `<button type="button" role="menuitemradio" aria-checked="${l === lvl}" data-level="${l}">${UI.icon('check')}<strong>${escapeHtml(t('shell.' + l))}</strong><small>${escapeHtml(t('shell.' + l + 'Hint'))}</small></button>`).join('')}
        </div>
      </div>
      <button type="button" class="icon-btn" id="defs-btn" aria-expanded="${UI._panelOpen}" aria-controls="defs-panel"
        aria-label="${escapeAttr(t('defs.title'))}" title="${escapeAttr(t('defs.title'))}">${UI.icon('book')}</button>
      ${settings}`;
    const imp = $('[data-action="import"]', $('#controls'));
    if (imp) imp.addEventListener('click', () => UI.openImport());
    $('#level-btn').addEventListener('click', () => UI.toggleLevelMenu());
    $$('[data-level]', $('#level-menu')).forEach(b => b.addEventListener('click', () => {
      UI._menuOpen = false;
      setDetailLevel(b.getAttribute('data-level'));
      $('#level-btn').focus();
    }));
    $('#defs-btn').addEventListener('click', () => UI.togglePanel());
    $('.brand').setAttribute('aria-label', t('shell.homeLink'));
    // Phones: tabs and controls fold under a menu button (index.html, max-width 760 px).
    const nav = $('#nav-toggle');
    nav.innerHTML = UI.icon(UI._navOpen ? 'close' : 'menu');
    nav.setAttribute('aria-label', t('shell.menu'));
    nav.setAttribute('aria-expanded', String(UI._navOpen));
    $('.header').classList.toggle('is-open', UI._navOpen);
  },

  /** Simple | Detailed dropdown. refocus: return focus to its button (Esc). */
  toggleLevelMenu(force, refocus) {
    UI._menuOpen = force == null ? !UI._menuOpen : force;
    const btn = $('#level-btn'), menu = $('#level-menu');
    if (!btn || !menu) return;
    btn.setAttribute('aria-expanded', String(UI._menuOpen));
    menu.hidden = !UI._menuOpen;
    if (UI._menuOpen) $('[aria-checked="true"]', menu).focus();
    else if (refocus) btn.focus();
  },

  toggleNav(force) {
    UI._navOpen = force == null ? !UI._navOpen : force;
    if (!UI._navOpen) UI._menuOpen = false;
    UI.renderHeader();
  },

  renderFooter() {
    $('#footer').innerHTML = `<span>EnergíaPR v${escapeHtml(appVersion())}</span><span>${escapeHtml(t('shell.privacy'))}</span>`;
  },

  /* ---------- Empty state ---------- */
  emptyState() {
    return `<section class="card empty">
      <div class="eyebrow">${escapeHtml(t('empty.eyebrow'))}</div>
      <h2 class="empty-title">${escapeHtml(t('empty.title'))}</h2>
      <p class="muted">${escapeHtml(t('empty.text'))}</p>
      <div class="btn-row">
        <button type="button" class="btn primary" data-action="samples">${escapeHtml(t('empty.samples'))}</button>
        <button type="button" class="btn" data-action="import">${escapeHtml(t('empty.import'))}</button>
      </div>
      <p class="small muted">${escapeHtml(t('empty.pdfSoon'))}</p>
    </section>`;
  },
  wireEmpty(root) {
    $('[data-action="samples"]', root).addEventListener('click', () => UI.loadSamples());
    $('[data-action="import"]', root).addEventListener('click', () => UI.openImport());
  },

  /* ---------- Data in ---------- */
  loadSamples() {
    fetch('samples/bills.json')
      .then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(bills => UI.setBills(bills.filter(Calc.isBill), 'sample'))
      .then(() => UI.toast(t('toast.samplesLoaded', { n: State.bills.length }), 'ok'))
      .catch(() => UI.toast(window.location.protocol === 'file:' ? t('toast.samplesFile') : t('toast.samplesFailed'), 'warn', 9000));
  },

  openImport() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', () => {
      const f = input.files && input.files[0];
      if (!f) return;
      f.text().then(text => UI.importText(text)).catch(() => UI.toast(t('toast.importBad'), 'warn'));
    });
    input.click();
  },

  /** Accepts a bill array or an app export ({ format, bills }). */
  importText(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { UI.toast(t('toast.importBad'), 'warn'); return Promise.resolve(false); }
    const list = Array.isArray(data) ? data : (data && Array.isArray(data.bills) ? data.bills : null);
    const bills = (list || []).filter(Calc.isBill);
    if (!bills.length) { UI.toast(t('toast.importBad'), 'warn'); return Promise.resolve(false); }
    // Reconciliation warnings are recorded at import, never "fixed" (CLAUDE.md §4).
    const checked = bills.map(b => {
      const w = Calc.reconcile(b);
      return w.length ? Object.assign({}, b, { warnings: Array.from(new Set((b.warnings || []).concat(w))) }) : b;
    });
    const replacing = State.source !== 'user';
    const existing = replacing ? [] : State.bills;
    const acct = b => (b.account && b.account.numberLast4) || null;
    const known = existing.map(acct).find(Boolean) || checked.map(acct).find(Boolean);
    const other = checked.filter(b => acct(b) && known && acct(b) !== known);
    if (other.length) {
      UI.toast(t('toast.otherAccount', { last4: acct(other[0]) }), 'warn', 9000);
      return Promise.resolve(false);
    }
    const byId = {};
    existing.concat(checked).forEach(b => { byId[b.id] = b; });   // same period re-uploaded → replace
    const merged = Object.keys(byId).map(k => byId[k]);
    // The samples imported as a file are still sample data, and stay labelled as such.
    const isSample = b => /^sample/.test((b.source && b.source.parserVersion) || '');
    const source = merged.every(isSample) ? 'sample' : 'user';
    return UI.setBills(merged, source).then(() => {
      const bad = checked.filter(b => b.warnings && b.warnings.length).length;
      UI.toast(t('toast.imported', { n: checked.length }) + (bad ? ' ' + t('toast.importWarn', { n: bad }) : ''), bad ? 'warn' : 'ok', 7000);
      return true;
    });
  },

  setBills(bills, source) {
    State.bills = bills;
    State.source = source;
    return DB.save(bills, source).then(res => {
      if (!res.persisted) UI.toast(t('toast.notSaved'), 'warn', 9000);
      UI.render();
    });
  },

  /* ---------- Definitions panel ("?") ---------- */
  DEF_IDS: ['kwh', 'kwhDay', 'allIn', 'periodCharges', 'totalDue', 'actual', 'estimated', 'catchUp', 'corrected',
    'fixed', 'base', 'rider', 'fuel', 'purchased', 'ratePeriod', 'regulator', 'advocate'],

  togglePanel(force) {
    UI._panelOpen = force == null ? !UI._panelOpen : force;
    const btn = $('#defs-btn');
    if (btn) btn.setAttribute('aria-expanded', String(UI._panelOpen));
    if (UI._panelOpen) { UI.renderPanel(); $('#defs-close').focus(); }
    else { $('#defs-panel').hidden = true; if (btn) btn.focus(); }
  },

  renderPanel() {
    const vars = {
      marker: '', regulator: Profile.regulator.short + ' (' + Profile.regulator.name + ')',
      advocate: Profile.advocate.short + ' (' + Profile.advocate.name + ')'
    };
    const items = UI.DEF_IDS.map(id => {
      const v = Object.assign({}, vars, { marker: id === 'actual' ? Profile.markers.actual : (id === 'estimated' ? Profile.markers.estimated : '') });
      return `<div class="def"><dt>${escapeHtml(t('def.' + id + '.term', v))}</dt><dd>${escapeHtml(t('def.' + id + '.text', v))}</dd></div>`;
    }).join('');
    const p = $('#defs-panel');
    p.hidden = false;
    p.style.top = ($('.header').offsetHeight + 6) + 'px';   // the header's height changes when it wraps or the phone menu is open
    p.innerHTML = `<div class="panel-head"><h2 id="defs-title">${escapeHtml(t('defs.title'))}</h2>
      <button type="button" class="icon-btn round soft" id="defs-close" aria-label="${escapeAttr(t('defs.close'))}">×</button></div>
      <dl class="defs">${items}</dl>`;
    $('#defs-close').addEventListener('click', () => UI.togglePanel(false));
  },

  /* ---------- Toast ---------- */
  toast(msg, tone, ms) {
    const el = $('#toast');
    el.className = 'toast tone-' + (tone || 'info');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(UI._toastT);
    UI._toastT = setTimeout(() => { el.hidden = true; }, ms || 4500);
  },

  /* ---------- Components (VISUAL-DESIGN.md §6) ---------- */
  icon(name) {
    const paths = {
      globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
      gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle cx="12" cy="12" r="6.6"/>',
      warn: '<path d="M12 3.5 2.8 19.5h18.4L12 3.5z"/><path d="M12 10v4.2M12 16.8v.4"/>',
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.4"/>',
      ok: '<circle cx="12" cy="12" r="9"/><path d="m7.8 12.3 2.8 2.8 5.6-5.8"/>',
      chevron: '<path d="m6 9 6 6 6-6"/>',
      plus: '<path d="M12 3v18M3 12h18"/>',
      check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
      menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
      close: '<path d="M6 6l12 12M18 6 6 18"/>',
      book: '<path d="M12 6.5C10.3 5.2 7.6 4.6 4 4.8v13.4c3.6-.2 6.3.4 8 1.7 1.7-1.3 4.4-1.9 8-1.7V4.8c-3.6-.2-6.3.4-8 1.7zM12 6.5v13.4"/>',
      arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>'
    };
    return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths[name] || ''}</svg>`;
  },

  /** label (string), value (string), unit (string), opts { sub, tone, id } */
  statTile(label, value, unit, opts) {
    const o = opts || {};
    return `<div class="tile${o.tone ? ' tone-' + o.tone : ''}">
      <div class="tile-label">${escapeHtml(label)}</div>
      <div class="tile-value"><span class="fig">${escapeHtml(value)}</span>${unit ? ` <span class="unit">${escapeHtml(unit)}</span>` : ''}</div>
      ${o.subHtml ? `<div class="tile-sub">${o.subHtml}</div>` : ''}
    </div>`;
  },

  /** tone: neutral | warn | info | ok | est | corr; opts { href, icon } */
  chip(text, tone, opts) {
    const o = opts || {};
    const ic = o.icon ? UI.icon(o.icon) : '';
    const cls = 'chip tone-' + (tone || 'neutral');
    return o.href
      ? `<a class="${cls} is-link" href="${escapeAttr(o.href)}">${ic}${escapeHtml(text)}</a>`
      : `<span class="${cls}">${ic}${escapeHtml(text)}</span>`;
  },

  /** html is trusted (built with tHtml); tone: warn | info | ok */
  flag(html, tone, href) {
    const icon = tone === 'warn' ? 'warn' : (tone === 'ok' ? 'ok' : 'info');
    const inner = `${UI.icon(icon)}<span>${html}</span>`;
    return href
      ? `<a class="flag tone-${tone}" href="${escapeAttr(href)}">${inner}</a>`
      : `<div class="flag tone-${tone}">${inner}</div>`;
  },

  /** legend: [{ label, kind: 'bar'|'est'|'corr'|'line'|'band'|'dash'|'light' }] */
  legend(items) {
    return `<ul class="legend">${items.map(i => `<li><span class="sw sw-${i.kind}" aria-hidden="true"></span>${escapeHtml(i.label)}</li>`).join('')}</ul>`;
  },

  /** o: { title, subtitle, legend, bodyHtml, footnote, notesHtml, extraClass } */
  card(o) {
    return `<section class="card${o.extraClass ? ' ' + o.extraClass : ''}">
      <div class="card-head">
        <div><h2 class="card-title">${escapeHtml(o.title)}</h2>${o.subtitle ? `<p class="card-sub">${o.subtitle}</p>` : ''}</div>
        ${o.legend ? UI.legend(o.legend) : ''}
      </div>
      ${o.bodyHtml}
      ${o.footnote ? `<p class="footnote">${o.footnote}</p>` : ''}
      ${o.notesHtml ? `<div class="notes">${o.notesHtml}</div>` : ''}
    </section>`;
  },

  /** A chart canvas inside a sideways-scrolling box; ariaLabel summarises the chart. */
  chartBox(id, ariaLabel, height) {
    return `<div class="chart-scroll"><div class="chart-box" style="height:${height || 300}px" role="img" aria-label="${escapeAttr(ariaLabel)}">
      <canvas id="${escapeAttr(id)}"></canvas></div></div>`;
  },

  /** Pill "Show …" / "Hide …" that opens a bordered card. */
  expander(id, showLabel, hideLabel, contentHtml) {
    const open = !!UI._open[id];
    return `<div class="expander">
      <button type="button" class="pill-btn" data-expander="${escapeAttr(id)}" aria-expanded="${open}" aria-controls="exp-${escapeAttr(id)}"
        data-show="${escapeAttr(showLabel)}" data-hide="${escapeAttr(hideLabel)}">
        <span>${escapeHtml(open ? hideLabel : showLabel)}</span>${UI.icon('chevron')}</button>
      <div class="exp-body" id="exp-${escapeAttr(id)}"${open ? '' : ' hidden'}>${contentHtml}</div>
    </div>`;
  },

  /** cols: [{ label, num?: bool }], rows: [[cellHtml…]] (cells are trusted html) */
  table(cols, rows) {
    return `<div class="table-card"><div class="table-scroll"><table>
      <thead><tr>${cols.map(c => `<th scope="col" class="${c.num ? 'num' : ''}">${escapeHtml(c.label)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map((cell, i) => `<td class="${cols[i].num ? 'num' : ''}">${cell}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div></div>`;
  },

  wireCommon(root) {
    $$('[data-expander]', root).forEach(btn => btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-expander');
      const open = !UI._open[id];
      UI._open[id] = open;
      btn.setAttribute('aria-expanded', String(open));
      $('span', btn).textContent = btn.getAttribute(open ? 'data-hide' : 'data-show');
      $('#exp-' + id, root).hidden = !open;
    }));
  },

  /** Reading status as a chip */
  statusChip(row) {
    if (row.corrected) return UI.chip(t('status.corrected'), 'corr');
    if (row.readingType === 'estimated') return UI.chip(t('status.estimated'), 'est');
    if (row.isCatchUp) return UI.chip(t('status.catchUp'), 'info');
    if (row.readingType === 'actual') return UI.chip(t('status.actual'), 'ok');
    return UI.chip(t('status.unknown'), 'neutral');
  },

  /* ---------- Charts ---------- */
  destroyCharts() {
    UI._charts.forEach(c => { try { c.destroy(); } catch (e) { /* already gone */ } });
    UI._charts = [];
  },
  /** Creates a Chart.js chart if the library loaded; returns null otherwise (the card stays readable). */
  chart(canvasId, config) {
    const el = $('#' + canvasId);
    if (!el || typeof Chart === 'undefined') return null;
    const c = new Chart(el, config);
    UI._charts.push(c);
    return c;
  }
};

/* ---------- Chart kit: tokens, hatch, in-repo plugins (no annotation plugin) ---------- */
const ChartKit = {
  css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); },
  fontMono() { return ChartKit.css('--font-mono'); },

  applyDefaults() {
    if (typeof Chart === 'undefined') return;
    Chart.defaults.font.family = ChartKit.fontMono();
    Chart.defaults.font.size = 12;
    Chart.defaults.color = ChartKit.css('--muted');
    Chart.defaults.borderColor = ChartKit.css('--line-soft');
    Chart.defaults.animation = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 300 };
    Chart.defaults.plugins.legend.display = false;
    Chart.defaults.plugins.tooltip.backgroundColor = ChartKit.css('--ink');
    Chart.defaults.plugins.tooltip.titleFont = { family: ChartKit.fontMono(), weight: '600' };
    Chart.defaults.plugins.tooltip.bodyFont = { family: ChartKit.fontMono() };
    Chart.defaults.maintainAspectRatio = false;
  },

  /** 45° hatch: est-fill background, est-line strokes */
  hatch() {
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    const x = c.getContext('2d');
    x.fillStyle = ChartKit.css('--est-fill');
    x.fillRect(0, 0, 8, 8);
    x.strokeStyle = ChartKit.css('--est-line');
    x.lineWidth = 1.6;
    x.beginPath();
    x.moveTo(0, 8); x.lineTo(8, 0);
    x.moveTo(-2, 2); x.lineTo(2, -2);
    x.moveTo(6, 10); x.lineTo(10, 6);
    x.stroke();
    return x.createPattern(c, 'repeat');
  },

  /** Category x position halfway between index i-1 and i */
  _between(chart, i) {
    const s = chart.scales.x;
    return i <= 0 ? chart.chartArea.left : (s.getPixelForValue(i - 1) + s.getPixelForValue(i)) / 2;
  },
  _half(chart) {
    const s = chart.scales.x;
    return s.ticks.length > 1 ? (s.getPixelForValue(1) - s.getPixelForValue(0)) / 2 : chart.chartArea.width / 2;
  },

  /** options.plugins.epRatePeriods = { at: [index…], labels: [text…] } — dashed line + band after it */
  ratePeriods: {
    id: 'epRatePeriods',
    beforeDatasetsDraw(chart, args, o) {
      if (!o || !o.at || !o.at.length) return;
      const ctx = chart.ctx, a = chart.chartArea;
      ctx.save();
      ctx.fillStyle = ChartKit.css('--band');
      o.at.forEach((idx, k) => {
        const x0 = ChartKit._between(chart, idx);
        const x1 = k + 1 < o.at.length ? ChartKit._between(chart, o.at[k + 1]) : a.right;
        ctx.fillRect(x0, a.top, x1 - x0, a.bottom - a.top);
      });
      ctx.restore();
    },
    afterDatasetsDraw(chart, args, o) {
      if (!o || !o.at || !o.at.length) return;
      const ctx = chart.ctx, a = chart.chartArea;
      ctx.save();
      o.at.forEach((idx, k) => {
        const x = ChartKit._between(chart, idx);
        ctx.strokeStyle = ChartKit.css('--ink');
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(x, a.top - 4); ctx.lineTo(x, a.bottom); ctx.stroke();
        ctx.setLineDash([]);
        const label = (o.labels || [])[k];
        if (label) {
          ctx.font = '600 11px ' + ChartKit.fontMono();
          ctx.textBaseline = 'bottom';
          const w = ctx.measureText(label).width;
          const right = x + 6 + w <= a.right;
          ctx.textAlign = right ? 'left' : 'right';
          ctx.fillStyle = ChartKit.css('--ink');
          ctx.fillText(label, right ? x + 6 : x - 6, a.top - 6);
        }
      });
      ctx.restore();
    }
  },

  /** options.plugins.epBands = { bands: [{ from, to, colorVar, label, labelColorVar }] } — shaded column ranges */
  bands: {
    id: 'epBands',
    beforeDatasetsDraw(chart, args, o) {
      if (!o || !o.bands) return;
      const ctx = chart.ctx, a = chart.chartArea, s = chart.scales.x, h = ChartKit._half(chart);
      ctx.save();
      o.bands.forEach(b => {
        const x0 = Math.max(a.left, s.getPixelForValue(b.from) - h), x1 = Math.min(a.right, s.getPixelForValue(b.to) + h);
        ctx.fillStyle = ChartKit.css(b.colorVar);
        ctx.fillRect(x0, a.top, x1 - x0, a.bottom - a.top);
        if (b.label) {
          ctx.font = '600 11px ' + ChartKit.fontMono();
          ctx.fillStyle = ChartKit.css(b.labelColorVar || '--muted');
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(b.label, (x0 + x1) / 2, a.top - 6);
        }
      });
      ctx.restore();
    }
  },

  /** options.plugins.epOutline = { indices: [i…], datasetIndex } — dashed corrected outline on bars */
  outline: {
    id: 'epOutline',
    afterDatasetsDraw(chart, args, o) {
      if (!o || !o.indices || !o.indices.length) return;
      const meta = chart.getDatasetMeta(o.datasetIndex || 0);
      const ctx = chart.ctx;
      ctx.save();
      ctx.strokeStyle = ChartKit.css('--corr');
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      o.indices.forEach(i => {
        const el = meta.data[i];
        if (!el) return;
        const p = el.getProps(['x', 'y', 'base', 'width'], true);
        ctx.strokeRect(p.x - p.width / 2 - 1.5, p.y - 1.5, p.width + 3, p.base - p.y + 1.5);
      });
      ctx.restore();
    }
  },

  /** options.plugins.epEndLabel = { datasetIndex, text } — labels the last point of a line */
  endLabel: {
    id: 'epEndLabel',
    afterDatasetsDraw(chart, args, o) {
      if (!o || !o.text) return;
      const meta = chart.getDatasetMeta(o.datasetIndex);
      const el = meta.data[meta.data.length - 1];
      if (!el) return;
      const ctx = chart.ctx;
      ctx.save();
      ctx.font = '700 12px ' + ChartKit.fontMono();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 4;
      ctx.strokeStyle = ChartKit.css('--bg');
      ctx.strokeText(o.text, el.x - 6, el.y - 8);
      ctx.fillStyle = ChartKit.css('--ink');
      ctx.fillText(o.text, el.x - 6, el.y - 8);
      ctx.restore();
    }
  },

  /** options.plugins.epBarValues = { datasetIndex, format(v) } — value above each bar */
  barValues: {
    id: 'epBarValues',
    afterDatasetsDraw(chart, args, o) {
      if (!o || !o.format) return;
      const ds = chart.data.datasets[o.datasetIndex || 0];
      const meta = chart.getDatasetMeta(o.datasetIndex || 0);
      const ctx = chart.ctx;
      ctx.save();
      ctx.font = '600 11px ' + ChartKit.fontMono();
      ctx.fillStyle = ChartKit.css('--ink');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      meta.data.forEach((el, i) => { if (ds.data[i] != null) ctx.fillText(o.format(ds.data[i]), el.x, el.y - 4); });
      ctx.restore();
    }
  },

  /** options.plugins.epHLine = { value, label } — dashed horizontal reference line */
  hLine: {
    id: 'epHLine',
    afterDatasetsDraw(chart, args, o) {
      if (!o || o.value == null) return;
      const a = chart.chartArea, y = chart.scales.y.getPixelForValue(o.value), ctx = chart.ctx;
      ctx.save();
      ctx.strokeStyle = ChartKit.css('--ink-2');
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(a.left, y); ctx.lineTo(a.right, y); ctx.stroke();
      ctx.setLineDash([]);
      if (o.label) {
        // Label on a solid backing so it stays readable over bars
        ctx.font = '600 11px ' + ChartKit.fontMono();
        const w = ctx.measureText(o.label).width, padX = 6, h = 18;
        const x1 = a.right - 2, x0 = x1 - w - padX * 2, y0 = y - h - 3;
        ctx.fillStyle = ChartKit.css('--bg');
        ctx.strokeStyle = ChartKit.css('--line');
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x0, y0, x1 - x0, h, 4); else ctx.rect(x0, y0, x1 - x0, h);
        ctx.fill(); ctx.stroke();
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = ChartKit.css('--ink-2');
        ctx.fillText(o.label, x1 - padX, y0 + h / 2 + 1);
      }
      ctx.restore();
    }
  },

  /** Month tick labels with the year under each January (and under the first label). */
  monthTicks(yms) {
    return function (value, index) {
      const ym = yms[index];
      if (!ym) return '';
      return (index === 0 || ym.slice(5, 7) === '01') ? [Fmt.month(ym), Fmt.year(ym)] : Fmt.month(ym);
    };
  },

  /** Indices in rows where a new rate period starts, and their labels */
  periodMarks(A, rows) {
    const at = [], labels = [];
    A.periods.slice(1).forEach(p => {
      const i = rows.indexOf(p.firstRow);
      if (i > 0) { at.push(i); labels.push(t('chart.newRates', { month: Fmt.monthYear(p.firstRow.ym) })); }
    });
    return { at, labels };
  }
};
