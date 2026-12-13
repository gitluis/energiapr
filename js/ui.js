/* EnergíaPR — ui.js
 * View registry and router, header (tabs, data tag, Add bills, Explain button,
 * gear menu), the phones' bottom bar and examples strip, Word guide (the definitions panel), shared components and chart helpers
 * (docs/VISUAL-DESIGN.md §4, §6, §7).
 */
'use strict';

const Views = {};
const TAB_ORDER = ['home', 'consumption', 'readings', 'costs', 'fuel', 'consumers'];

/**
 * def: { render(A) → html, after(A, root)?, tab: true|false, needsData: true|false, oneLevel: true|false, explain: true|false, bottomBar: true|false }
 * render must be synchronous (no async/await inside registerView callbacks, CLAUDE.md §5).
 */
function registerView(id, def) {
  // oneLevel: the page reads the same at both levels (Settings), so it keeps the Simple layout and doesn't move when Explain is switched.
  // It sets the layout only: isDetailed() and tl() still follow the level, so such a page must not use them.
  // explain: false hides the header's Explain button on that page only (Latest changes, #153); the setting itself is untouched.
  // bottomBar: false hides the phones' bottom bar on that page (the review page and the bill editor, whose pinned Save bars take that place, #213).
  Views[id] = Object.assign({ tab: true, needsData: true, oneLevel: false, explain: true, bottomBar: true }, def);
}

const UI = {
  _charts: [],
  _open: {},          // expander state, kept across re-renders
  _scrollKeep: {},    // sideways chart scroll per canvas id ('end' or the share of the way across), kept while the same page redraws (UI.chart)
  _scrollView: null,
  _analysis: null,
  _analysisOf: null,
  _panelOpen: false,

  /* ---------- Analysis cache ---------- */
  /** Every page reads the bills with the user's edits applied (Calc.editedBills, #79). */
  analysis() {
    if (UI._analysisOf !== State.bills || UI._analysisOv !== State.billOverrides) {
      UI._analysis = Calc.analyze(Calc.editedBills(State.bills, State.billOverrides));
      UI._analysisOf = State.bills;
      UI._analysisOv = State.billOverrides;
    }
    return UI._analysis;
  },

  /* ---------- Routing ---------- */
  route() {
    const id = (window.location.hash || '').replace(/^#\/?/, '').split('?')[0];
    return Views[id] ? id : (Views.home ? 'home' : Object.keys(Views)[0]);
  },
  /** A value after the page in the address: #/edit?bill=bill_2026-08-20 → param('bill') = 'bill_2026-08-20'. */
  param(name) {
    const q = (window.location.hash || '').split('?')[1] || '';
    const m = q.split('&').map(kv => kv.split('=')).find(kv => kv[0] === name);
    if (!m) return null;
    try { return decodeURIComponent(m[1] || ''); } catch (e) { return null; }   // a malformed address: no value
  },
  go(id) { window.location.hash = '#/' + id; },
  /** True on a page that is always Detailed (def.detailLocked): the switch shows on and does nothing, the saved setting is untouched. */
  levelLocked() { const v = Views[State.view]; return !!(v && v.detailLocked); },
  /** The level a page is rendered at: the saved setting, or Detailed on a locked page. */
  level() { return UI.levelLocked() ? 'detailed' : State.detailLevel; },

  /* ---------- Full render ---------- */
  render() {
    const prev = State.view;
    State.view = UI.route();
    // The page this one was reached from inside the app (Latest changes's Back); none on the first render.
    if (UI._rendered && prev !== State.view) UI._cameFrom = prev;
    UI._rendered = true;
    UI.renderHeader();
    UI.renderView();
    UI.renderFooter();
    if (UI._panelOpen) UI.renderPanel();
    if (typeof Tour !== 'undefined') Tour.maybeStart();   // first-visit tips (js/tour.js)
  },

  renderView() {
    // A page that redraws itself (a tap on a bar, the Explain button, the language) keeps each sideways
    // chart where it was scrolled; a page opened afresh starts at the newest bill (UI.chart).
    // A position is kept as the share of the way across, so it still points at the same bills when the chart's width
    // changes (other labels, another bill). A canvas not drawn yet (two redraws in a row) keeps what it was given.
    const keep = {};
    const prev = UI._scrollKeep;
    if (State.view === UI._scrollView) {
      $$('#main .chart-scroll canvas[id]').forEach(cv => {
        if (typeof Chart === 'undefined' || !Chart.getChart(cv)) { if (cv.id in prev) keep[cv.id] = prev[cv.id]; return; }
        const sc = cv.closest('.chart-scroll');
        const max = sc.scrollWidth - sc.clientWidth;
        keep[cv.id] = sc.scrollLeft >= max - 1 ? 'end' : (max > 0 ? sc.scrollLeft / max : 0);
      });
    }
    UI._scrollKeep = keep;
    UI._scrollView = State.view;
    UI.destroyCharts();
    const main = $('#main');
    const view = Views[State.view];
    main.className = 'main level-' + (view && view.oneLevel ? 'simple' : UI.level());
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
      const label = t('tab.' + id);
      // Every tab shows its icon and name; the active one collapses to its icon (the name stays for assistive tech and as a tooltip).
      return `<a class="tab${active ? ' is-active' : ''}" href="#/${id}"${active ? ' aria-current="page" title="' + escapeAttr(label) + '"' : ''}><span>${UI.icon('tab-' + id)}<span class="${active ? 'sr-only' : 'tab-label'}">${escapeHtml(label)}</span></span></a>`;
    }).join('');
    // Whose data is on screen: example bills (orange ring) or the user's own (green dot). Nothing loaded: no tag.
    const n = State.bills.length;
    const example = State.source === 'sample';
    const tagTip = !n ? '' : (example ? t('shell.exampleTip', { n }) : t('shell.yoursTip', { n }));
    // The count shows in a tooltip on hover, tap or keyboard focus (tapping is wired in js/init.js); screen readers get it from the sr-only text.
    const tag = n ? `<span class="data-tag ${example ? 'is-example' : 'is-yours'}" tabindex="0"><span class="dot" aria-hidden="true"></span>${escapeHtml(t(example ? 'shell.example' : 'shell.yours'))}<span class="sr-only">: ${escapeHtml(tagTip)}</span><span class="tag-tip" aria-hidden="true">${escapeHtml(tagTip)}</span></span>` : '';
    // Adding bills is the main action in every data state: the blue button, always "Add bills" (#154).
    // A round icon button (#155): the name is in its label for assistive tech and in a tooltip on hover and keyboard focus.
    const addLabel = t('shell.add');
    const add = State.loaded ? `<button type="button" class="btn primary compact round" data-action="import" aria-label="${escapeAttr(addLabel)}">${UI.icon('plus')}<span class="tag-tip" aria-hidden="true">${escapeHtml(addLabel)}</span></button>` : '';
    $('#tabs').innerHTML = tabs;
    $('#tabs').setAttribute('aria-label', t('shell.nav'));
    // Order: tag · divider · Explain · Add bills · gear menu (VISUAL-DESIGN.md §4). With no bills there is nothing to explain, so no Explain;
    // a page registered with explain: false (Latest changes) has nothing to explain either.
    // The gear opens a menu: Language, Word guide, Settings.
    const explain = n && (!Views[State.view] || Views[State.view].explain !== false);
    $('#controls').innerHTML = `
      ${tag}${tag ? '<span class="nav-sep" aria-hidden="true"></span>' : ''}
      <span class="actions">${explain ? UI.explainButton('level-btn') : ''}${add}</span>
      ${UI.gearMenu()}`;
    const imp = $('[data-action="import"]', $('#controls'));
    if (imp) imp.addEventListener('click', () => UI.openImport());
    if (explain) UI.wireLevelSwitch($('#level-btn'));
    UI.wireGearMenu();
    $('.brand').setAttribute('aria-label', t('shell.homeLink'));
    $('.brand').classList.toggle('is-holiday', isHolidaySeason());   // Christmas logo, Dec–Jan (#190); same link and name
    UI.renderBottomBar();
    UI.renderStrip(n && example && State.view !== 'import');   // not on the review page, where bills are being added already
    if (typeof Tour !== 'undefined') Tour.place();        // keeps the tips' ring on its control
  },

  /** Phones (#213; index.html shows it under 760 px): the page tabs in a bar at the bottom of the screen, each an icon over its
   *  name. The current page's icon sits in the dark circle the desktop tabs use; on a page that isn't a tab (Settings,
   *  Latest changes) none is marked. A page registered with bottomBar: false (the review page and the bill editor) has no bar. */
  renderBottomBar() {
    const bar = $('#bottom-bar');
    const view = Views[State.view];
    const show = !view || view.bottomBar !== false;
    bar.hidden = !show;
    document.body.classList.toggle('has-bar', show);
    bar.setAttribute('aria-label', t('shell.nav'));
    const ids = !show ? [] : TAB_ORDER.filter(id => Views[id] && Views[id].tab);
    const key = ids.map(id => id + ':' + t('tab.' + id)).join('|');
    if (show && bar.dataset.key === key) {
      // The same items: only move the mark, so the circle fades over (a new element would start out dark)
      $$('.bar-tab', bar).forEach(a => a.getAttribute('href') === '#/' + State.view
        ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    } else {
      bar.dataset.key = show ? key : '';
      bar.innerHTML = ids.map(id => {
        const active = State.view === id;
        return `<a class="bar-tab" href="#/${id}"${active ? ' aria-current="page"' : ''}><span class="bar-ico">${UI.icon('tab-' + id)}</span><span class="bar-name">${escapeHtml(t('tab.' + id))}</span></a>`;
      }).join('');
    }
    // The bar's real height (it grows with larger text), for the page's room under it and a bottom sheet above it.
    // Hidden (wider screens, or no bar) it measures 0 and the stylesheet's value stands.
    if (!UI._barObserver && window.ResizeObserver) {
      UI._barObserver = new ResizeObserver(() => {
        const h = bar.offsetHeight;
        if (h) document.body.style.setProperty('--bar-h', h + 'px');
        else document.body.style.removeProperty('--bar-h');
      });
      UI._barObserver.observe(bar);
    }
  },

  /** Phones: with no data tag in the header, a slim strip under it says when example bills are loaded, with a link to add
   *  one's own (index.html hides it on wider screens, where the tag says it). Nothing with the person's own bills, and
   *  nothing on the review page. */
  renderStrip(show) {
    const strip = $('#data-strip');
    strip.hidden = !show;
    strip.innerHTML = !show ? '' : `<span class="dot" aria-hidden="true"></span><span>${escapeHtml(t('shell.example'))}</span>
      <button type="button" class="strip-add" data-action="import">${escapeHtml(t('shell.addYours'))}</button>`;
    if (show) $('[data-action="import"]', strip).addEventListener('click', () => UI.openImport());
  },

  /** "Explain" button: off = Simple (the default), on = Detailed. A light bulb: an outline when off, lit when on.
   *  Header: a round icon button, the same size as Add bills, white in both states; only the bulb changes (#155). Its name
   *  is in the label for assistive tech and in a tooltip on hover and keyboard focus. Settings: a labelled button.
   *  On a page that is always Detailed (UI.levelLocked(), the privacy pages) the header's button shows on, lit and locked
   *  ("Always on for this page"); clicking it says so and leaves the saved setting alone. Settings' button is never locked. */
  explainButton(id, action) {
    const locked = !action && UI.levelLocked();
    const on = locked || isDetailed();
    // Settings (action): the card already says "Explain", so the button names the action, Turn on / Turn off, and its bulb shows what you'll get.
    if (action) {
      return `<button type="button" class="btn compact explain" id="${escapeAttr(id)}" data-lit="${!on}" title="${escapeAttr(t('shell.explainTip'))}">
        ${UI.icon('bulb')}${escapeHtml(t(on ? 'set.level.off' : 'set.level.on'))}</button>`;
    }
    // Header: a toggle that shows the state (pressed, bulb lit while on); locked on the privacy pages.
    const tip = locked ? t('shell.explainLocked') : t('shell.explain');
    return `<button type="button" class="btn compact explain round" id="${escapeAttr(id)}" aria-pressed="${on}" data-lit="${on}"${locked ? ' aria-disabled="true"' : ''} aria-label="${escapeAttr(t('shell.explain'))}">
      ${UI.icon('bulb')}<span class="tag-tip" aria-hidden="true">${escapeHtml(tip)}</span></button>`;
  },
  wireLevelSwitch(btn) {
    const id = btn.id;
    btn.addEventListener('click', () => {
      if (btn.getAttribute('aria-disabled') === 'true') { UI.toast(t('shell.explainLocked'), 'info'); return; }
      setDetailLevel(isDetailed() ? 'simple' : 'detailed');
      const again = $('#' + id);   // the header and page re-render; keep keyboard focus on the switch
      if (again) again.focus();
    });
  },

  /* ---------- Gear menu: Language, Word guide, Settings ---------- */
  _menuOpen: false,
  /** The rows the menu holds: a popover under the gear on desktop, a sheet across the header's width on phones (index.html). */
  gearRows() {
    const lang = v => `<button type="button" data-lang="${v}" lang="${v}" aria-pressed="${State.lang === v}" aria-label="${v === 'en' ? 'English' : 'Español'}">${v.toUpperCase()}</button>`;
    return `
      <div class="menu-row">${UI.icon('globe')}<span class="menu-label" id="menu-lang-label">${escapeHtml(t('shell.language'))}</span>
        <span class="seg compact" role="group" aria-labelledby="menu-lang-label">${lang('en')}${lang('es')}</span></div>
      <button type="button" class="menu-row" id="defs-btn" aria-expanded="${UI._panelOpen}" aria-controls="defs-panel">${UI.icon('words')}<span class="menu-label">${escapeHtml(t('defs.title'))}</span>${UI.icon('arrow')}</button>
      <a class="menu-row" href="#/settings"${State.view === 'settings' ? ' aria-current="page"' : ''}>${UI.icon('gear')}<span class="menu-label">${escapeHtml(t('tab.settings'))}</span>${UI.icon('arrow')}</a>`;
  },
  gearMenu() {
    const open = UI._menuOpen;
    return `<span class="gear-wrap">
      <button type="button" class="icon-btn gear-btn${State.view === 'settings' ? ' is-pressed' : ''}" id="gear-btn" aria-expanded="${open}" aria-controls="gear-menu"
        aria-label="${escapeAttr(t('shell.gearMenu'))}" title="${escapeAttr(t('shell.gearMenu'))}">${UI.icon('gear')}${UI.icon('chevron')}</button>
      <div class="gear-menu" id="gear-menu" role="group" aria-label="${escapeAttr(t('shell.gearMenu'))}"${open ? '' : ' hidden'}>${UI.gearRows()}</div></span>`;
  },
  wireGearMenu() {
    $('#gear-btn').addEventListener('click', () => UI.toggleMenu());
    $$('#gear-menu [data-lang]').forEach(b => b.addEventListener('click', () => {
      const v = b.getAttribute('data-lang');
      if (v === State.lang) return;
      setLang(v);   // the header re-renders with the menu still open
      const again = $(`#gear-menu [data-lang="${v}"]`);
      if (again) again.focus();
    }));
    $('#defs-btn').addEventListener('click', () => { UI.toggleMenu(false); UI.togglePanel(); });
    // Settings is a link: hashchange re-renders the header with the menu closed (js/init.js); on Settings already there is no hashchange, so close it here.
    $('#gear-menu a.menu-row').addEventListener('click', () => UI.toggleMenu(false));
  },
  toggleMenu(force) {
    const open = force == null ? !UI._menuOpen : force;
    if (open === UI._menuOpen) return;
    UI._menuOpen = open;
    if (open && UI._panelOpen) UI.togglePanel(false);
    const menu = $('#gear-menu'), btn = $('#gear-btn');
    if (!menu || !btn) return;
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (open) { const first = $('[data-lang][aria-pressed="true"]', menu); if (first) first.focus(); }
    else if (force == null) btn.focus();
  },

  renderFooter() {
    // Left: the version (or, on a PR branch, "Staging · PR #N · abc1234" / "Local · PR #N") and the Latest changes link, with a dot while a release the person hasn't seen has something visible (#153, #196).
    // Right: the privacy line. The label stays alone in the first span (tools/check_app.py reads it there).
    if (!Views.changes) {   // the page's files didn't load: the footer as before, with no link to a page that isn't there
      $('#footer').innerHTML = `<span>${escapeHtml(appLabel())}</span><span class="footer-right">${UI.keepLink() || escapeHtml(t('shell.privacy'))}</span>`;
      return;
    }
    const pending = UI.changesPending();
    const dot = pending ? `<span class="new-dot" aria-hidden="true"></span><span class="sr-only"> (${escapeHtml(t('shell.changesDot'))})</span>` : '';
    const link = `<a class="footer-link" href="#/changes"${State.view === 'changes' ? ' aria-current="page"' : ''}>${escapeHtml(t('tab.changes'))}${dot}</a>`;
    $('#footer').innerHTML = `<span>${escapeHtml(appLabel())}</span><span class="footer-sep" aria-hidden="true">·</span>${link}<span class="footer-right">${UI.keepLink() || escapeHtml(t('shell.privacy'))}</span>`;
  },

  /** Link to the Bill Preview page (privacy page 1), labelled "Privacy", when that page exists. prefix goes before it. */
  keepLink(prefix, cls) {
    return Views['bill-preview'] ? `${prefix || ''}<a class="keep-link${cls ? ' ' + cls : ''}" href="#/bill-preview">${escapeHtml(t('shell.privacyLink'))}</a>` : '';
  },
  /** Where "Back" goes on a page reached from several places: the page we came from in this tab (or from, when given), or fallback. */
  backHref(fallback, from) {
    if (from === undefined) from = UI._from;
    const id = from && from.split('?')[0];   // #/edit?bill=… → the edit page, with its bill
    return id && id !== State.view && Views[id] ? '#/' + from : '#/' + fallback;
  },

  /* ---------- Latest changes: the footer's dot (#153, #196) ---------- */
  /** What the dot is keyed to: the version on master; on a pull request's branch its number, so the branch can be tried. */
  changesKey() { return appPr() ? 'pr#' + appPr() : appVersion(); },
  /** True while a release the person hasn't seen has something visible (a release with only behind-the-scenes work doesn't
   *  count, #196), and only with bills of their own loaded (example bills are a try-out).
   *  Nothing seen yet: someone whose bills were already saved when the app opened is from before this feature and gets it
   *  once; someone who added their first bills this session has nothing to catch up on, and their version is saved as seen
   *  so their next visit stays quiet too (#168). Nothing is written without own bills, so Erase data leaves storage empty (CLAUDE.md §7). */
  changesPending() {
    if (!State.loaded) return false;
    const own = !!(State.bills.length && State.source !== 'sample');
    // What was saved when the app opened; with no own bills (none yet, example bills, or just erased) the next own bills are first bills.
    if (UI._lcBoot === undefined || !own) UI._lcBoot = own;
    if (!own) return false;
    const key = UI.changesKey(), seen = lsGet('changesSeen', null);
    // First own bills this session: this version is the one they start on, so it counts as seen (#168). Written only
    // alongside their bills, so Erase data still leaves storage empty.
    if (seen == null && !UI._lcBoot) { lsSet('changesSeen', key); return false; }
    if (seen === key) return false;
    return typeof LatestChanges === 'undefined' || LatestChanges.visibleSince(seen);
  },
  /** The page was read: nothing to point at until the next release with something visible. */
  changesSeen() {
    if (lsGet('changesSeen', null) === UI.changesKey()) return;
    lsSet('changesSeen', UI.changesKey());
    UI.renderFooter();
  },

  /* ---------- Empty state ---------- */
  emptyState() {
    // With the Bill Preview page, a close-up of the example bill sits under the welcome card.
    // Its drawing needs the field map (js/billmap-luma.js): without it, the welcome card keeps its plain link instead.
    const peek = Views['bill-preview'] && typeof BillPreview !== 'undefined' && typeof BillMap !== 'undefined';
    const card = UI.welcomeCard(!peek);
    return peek ? `<div class="welcome">${card}${BillPreview.peek()}</div>` : card;
  },
  welcomeCard(withLink) {
    return `<section class="card empty" data-drop>
      <div class="eyebrow">${escapeHtml(t('empty.eyebrow'))}</div>
      <h2 class="empty-title">${escapeHtml(t('empty.title'))}</h2>
      <p class="muted">${escapeHtml(t('empty.text'))}</p>
      <div class="btn-row">
        <button type="button" class="btn primary" data-action="import"><span class="btn-label">${UI.icon('plus')}${escapeHtml(t('empty.import'))}</span></button>
        <button type="button" class="btn" data-action="samples">${escapeHtml(t('empty.samples'))}</button>
      </div>
      ${withLink && Views['bill-preview'] ? `<p>${UI.keepLink()}</p>` : ''}
    </section>`;
  },
  wireEmpty(root) {
    $('[data-action="samples"]', root).addEventListener('click', () => UI.loadSamples());
    $('[data-action="import"]', root).addEventListener('click', () => UI.openImport());
    const card = $('[data-drop]', root);
    ['dragenter', 'dragover'].forEach(ev => card.addEventListener(ev, e => { e.preventDefault(); card.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach(ev => card.addEventListener(ev, () => card.classList.remove('is-over')));
    const peek = $('[data-bp-page]', root);
    if (peek) peek.addEventListener('click', () => {
      // A first visit has no #/… in the address, so Back would have nowhere to return to (Settings): name this page first.
      if (!window.location.hash) history.replaceState(null, '', '#/' + State.view);
      BillPreview.openOn(Number(peek.dataset.bpPage));
    });
    if (typeof BillPreview !== 'undefined' && $('.bp-peek', root)) BillPreview.wirePeek(root);
  },

  /* ---------- Data in ---------- */
  /** True while Erase data waits for another tab: a save now would put bills back once the delete finishes. */
  deleting() {
    if (DB._deleting) UI.toast(t('set.data.waiting'), 'warn', 9000);
    return DB._deleting;
  },

  /** Bumped by Erase data (this tab or another): a load or import started before it must not save. */
  _gen: 0,
  /** True when a load or import that started at generation gen should not save any more. */
  stale(gen) { return gen !== UI._gen || UI.deleting(); },

  loadSamples() {
    if (UI.deleting()) return;
    const gen = UI._gen;
    // Queued with the imports (UI.addBills): saving the samples while an import works out its account key would
    // either be saved over by it or save over the bills it just added.
    // Only into an empty workspace (#171): the example bills would replace any bills already saved, the person's own
    // included. Checked again once the queue reaches it, since an import ahead of it may have saved bills meanwhile.
    if (State.bills.length) return;
    const run = UI._importing.then(() => UI.stale(gen) || State.bills.length ? null : fetch('samples/bills.json')
      .then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(bills => UI.seal(bills.filter(Calc.isBill)))
      .then(bills => UI.stale(gen) ? null : UI.setBills(bills, 'sample')
        .then(() => UI.toast(t('toast.samplesLoaded', { n: State.bills.length }), 'ok')))
      .catch(() => UI.toast(window.location.protocol === 'file:' ? t('toast.samplesFile') : t('toast.samplesFailed'), 'warn', 9000)));
    UI._importing = run.catch(() => {});
  },

  openImport() {
    if (UI.deleting()) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.pdf,application/pdf';
    input.addEventListener('change', () => UI.importFiles(input.files));
    input.click();
  },

  /**
   * Files from the picker or a drop. Only PDFs are taken (#63): each one is read on this device
   * (js/pdf-text.js), parsed (js/parser-luma.js) and shown on the review page before anything is
   * saved (Q1). Nothing is uploaded anywhere. A file that isn't a PDF is turned away by name: on its
   * own with a message, or next to PDFs as a card on the review page saying it was skipped.
   */
  importFiles(fileList) {
    const files = Array.from(fileList || []);
    const isPdf = f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
    const pdfs = files.filter(isPdf), others = files.filter(f => !isPdf(f));
    if (!pdfs.length) {
      if (!files.length) UI.toast(t('import.toast.noFiles'), 'warn');
      else UI.toast(t('import.toast.notPdf', { n: others.length, file: others[0].name }), 'warn', 9000);
      return Promise.resolve(false);
    }
    const reading = t('import.reading', { n: pdfs.length });
    UI.toast(reading, 'info', 20000);
    // Only a failure to load pdf.js gets the "couldn't load the PDF reader" message; anything later is a real error.
    return PdfText.load().then(() => true, () => { UI.toast(t('import.toast.libFailed'), 'warn', 9000); return false; }).then(ok => {
      if (!ok) return false;
      const results = [];
      let p = Promise.resolve();
      pdfs.forEach(f => {
        p = p.then(() => PdfText.extract(f))
          .then(out => { const r = ParserLuma.parse(out.pages, { file: f.name, items: out.items }); results.push({ file: f.name, pages: out.numPages, bill: r.bill, warnings: r.warnings, failed: r.failed }); })
          .catch(() => { results.push({ file: f.name, pages: 0, bill: null, warnings: [], failed: 'error' }); });
      });
      return p.then(() => {
        others.forEach(f => results.push({ file: f.name, pages: 0, bill: null, warnings: [], failed: 'notPdf' }));
        if ($('#toast').textContent === reading) $('#toast').hidden = true;
        ImportView.add(results);
        return true;
      });
    });
  },

  /**
   * Strips identifying fields and works out account keys (js/bill-hash.js). Every bill passes
   * through here before it is stored. opts.keepKey: these bills were already stored in this browser.
   */
  intake(raws, opts) {
    if (!State.salt && raws.some(Fingerprint.rawAccount) && Fingerprint.canKey()) State.salt = Fingerprint.newSalt();
    const cache = new Map();
    return Promise.all(raws.map(r => Fingerprint.intake(r, { salt: State.salt, keepKey: !!(opts && opts.keepKey), cache })));
  },

  /** intake + fingerprints, for bills that need no duplicate check (samples, bills already stored). */
  seal(raws, opts) {
    return UI.intake(raws, opts).then(bills => {
      const key = Fingerprint.keys(bills)[0] || null;
      return bills.map(b => Fingerprint.stamp(b, Profile.id, key));
    });
  },

  /** The import running now, if any: the next one waits for it (UI.addBills). */
  _importing: Promise.resolve(),

  /**
   * Adds bills to the workspace, from the PDF review page. Reconciles each (warnings
   * recorded, never "fixed"), strips identifying fields (UI.intake), keeps one account (Q7) by
   * account key, then sorts by fingerprint (DESIGN.md §3.3): a bill already here is skipped, one
   * that changed is replaced only if the user says so. Own bills replace the samples.
   * Resolves true when the bills were taken (even if all were already here), false when refused.
   * Imports run one at a time, so each starts from the bills the one before it saved: a second import waits
   * for the first one's question instead of saving over it. One queued before Erase data is dropped.
   */
  addBills(bills) {
    const gen = UI._gen;
    const run = UI._importing.then(() => (UI.stale(gen) ? false : UI._addNow(bills)));
    UI._importing = run.catch(() => {});
    return run;
  },

  _addNow(bills) {
    const checked = bills.map(b => {
      const w = Calc.reconcile(b);
      return w.length ? Object.assign({}, b, { warnings: Array.from(new Set((b.warnings || []).concat(w))) }) : b;
    });
    // The samples imported as a file are still sample data, and stay labelled as such.
    const isSample = b => /^sample/.test((b.source && b.source.parserVersion) || '');
    const samplesIn = checked.every(isSample);
    // Sample bills are never mixed into the user's own (DESIGN.md §3.3), neither from a sample
    // file on top of own bills nor from a file that holds both kinds.
    if ((samplesIn && State.source === 'user' && State.bills.length) || (!samplesIn && checked.some(isSample))) {
      UI.toast(t('toast.sampleIntoUser'), 'warn', 9000);
      return Promise.resolve(false);
    }
    const existing = !samplesIn && State.source !== 'user' ? [] : State.bills;   // own bills replace the samples
    const gen = UI._gen;

    return UI.intake(checked).then(taken => {
      // One account per workspace (Q7), told apart by account key: the number itself is never kept.
      const known = Fingerprint.keys(existing)[0] || null;
      const incoming = Fingerprint.keys(taken);
      if (incoming.length > 1 || (known && incoming.length && incoming[0] !== known)) {
        UI.toast(t('toast.otherAccount'), 'warn', 9000);
        return false;
      }
      const key = known || incoming[0] || null;
      const stamp = b => Fingerprint.stamp(b, Profile.id, key);
      const current = existing.map(stamp);   // bills stored before the account was known take its key
      const sorted = Fingerprint.classify(current, taken.map(stamp));
      const a = sorted.added.length, d = sorted.duplicates.length, u = sorted.updated.length;
      // A bill the user edited (#79) loses those edits if it is replaced: the question says so.
      const edited = sorted.updated.filter(x => State.billOverrides[x.old.id]).length;
      const question = !u ? Promise.resolve(false) : UI.ask({
        text: t('ask.updated', { n: u, month: Fmt.monthYearLong(sorted.updated[0].next.period.end.slice(0, 7)) }) + (edited ? ' ' + t('ask.editsLost', { n: edited }) : ''),
        yes: t('ask.replace'), no: t('ask.keep')
      });
      return question.then(replace => {
        // Everything was cleared while the key was derived or the question was open: saving now would bring the bills back.
        if (UI.stale(gen)) return false;
        const swap = replace ? sorted.updated : [];
        // A bill already here, saved before its printed history was read (#104): the same bill read again
        // carries the history, which the content fingerprint doesn't cover, so it is added to the stored copy.
        const fill = sorted.duplicates.map(b => {
          const old = current.find(e => e.fingerprint.id === b.fingerprint.id);
          return old && !(old.history13 || []).length && (b.history13 || []).length ? { old, next: Object.assign({}, old, { history13: b.history13 }) } : null;
        }).filter(Boolean);
        const gone = new Set(swap.concat(fill).map(x => x.old));
        if (swap.some(x => State.billOverrides[x.old.id])) {   // a replaced bill comes in clean: its edits go (#79)
          const ov = Object.assign({}, State.billOverrides);
          swap.forEach(x => { delete ov[x.old.id]; });
          State.billOverrides = ov;
        }
        const stored = swap.map(x => x.next).concat(sorted.added);
        const merged = current.filter(b => !gone.has(b)).concat(stored, fill.map(x => x.next));
        // Nothing added, replaced or filled in: save only if the stored bills just took the account key.
        const save = stored.length || fill.length || (key && !known) ? UI.setBills(merged, merged.every(isSample) ? 'sample' : 'user') : Promise.resolve();
        return save.then(() => {
          const bad = stored.filter(b => Calc.failsReconcile(b.warnings)).length;
          const parts = [];
          if (!a && !u) parts.push(t(fill.length ? 'toast.historyAdded' : 'toast.nothingNew', { n: fill.length || d }));
          else {
            if (a) parts.push(t('toast.imported', { n: a }));
            if (d) parts.push(t('toast.dupes', { n: d }));
            if (fill.length) parts.push(t('toast.historyAdded', { n: fill.length }));
            if (u) parts.push(t(replace ? 'toast.replaced' : 'toast.keptOld', { n: u }));
          }
          if (bad) parts.push(t('toast.importWarn', { n: bad }));
          UI.toast(parts.join(' '), bad ? 'warn' : (stored.length || fill.length ? 'ok' : 'info'), 7000);
          return true;
        });
      });
    });
  },

  /**
   * Deletes one of the user's own bills (Home's bills table), after asking. opts: { month, text } — the question
   * shown (a string, or a function called when the question shows) and the month named in the toast. Example bills are never deleted one by one. Deleting the last bill is a
   * fresh start for the data: source and account-key salt reset, so a different account may be added next and no
   * pseudonym stays behind; language and level stay. Resolves true when the bill was deleted.
   * Queued with the imports (UI.addBills): an import waiting on its question would otherwise save its list over the
   * delete (bringing the bill back), or the delete would save over the bills the import just added.
   */
  removeBill(id, opts) {
    if (UI.deleting() || State.source !== 'user') return Promise.resolve(false);
    if (!State.bills.some(b => b.id === id)) return Promise.resolve(false);
    const gen = UI._gen;
    const run = UI._importing.then(() => {
      if (UI.stale(gen) || State.source !== 'user' || !State.bills.some(b => b.id === id)) return false;
      return UI.ask({ text: typeof opts.text === 'function' ? opts.text() : opts.text, yes: t('home.del.yes'), no: t('home.del.no'), danger: true }).then(yes => {
        if (!yes || UI.stale(gen)) return false;
        const left = State.bills.filter(b => b.id !== id);
        if (!left.length) State.salt = null;
        return UI.setBills(left, left.length ? 'user' : null).then(() => {
          UI.toast(t(left.length ? 'home.del.done' : 'home.del.last', { month: opts.month }), 'ok');
          return true;
        });
      });
    });
    UI._importing = run.catch(() => {});
    return run;
  },

  /**
   * Stores the user's edits to one bill (#79), or removes them (ov empty or null): "Save changes" and "Reset to
   * original" in the editor. The bill as read is never touched. Queued with the imports, like a delete, so an
   * import's open question can't save over the edits. Resolves true when stored.
   */
  saveEdits(id, ov) {
    if (UI.deleting()) return Promise.resolve(false);
    const gen = UI._gen;
    const run = UI._importing.then(() => {
      if (UI.stale(gen) || State.source !== 'user' || !State.bills.some(b => b.id === id)) return false;
      const all = Object.assign({}, State.billOverrides);
      if (ov && Object.keys(ov).length) all[id] = ov; else delete all[id];
      State.billOverrides = all;
      return DB.save(State.bills, State.source, State.salt, all).then(res => {
        if (!res.persisted) UI.toast(t('toast.notSaved'), 'warn', 9000);
        return true;
      });
    });
    UI._importing = run.catch(() => {});
    return run;
  },

  setBills(bills, source) {
    State.bills = bills;
    State.source = source;
    // Edits only for bills that are still here (#79): a bill deleted or replaced takes its edits with it.
    const ov = {};
    bills.forEach(b => { if (State.billOverrides[b.id]) ov[b.id] = State.billOverrides[b.id]; });
    State.billOverrides = ov;
    return DB.save(bills, source, State.salt, ov).then(res => {
      if (!res.persisted) UI.toast(t('toast.notSaved'), 'warn', 9000);
      UI.render();
    });
  },

  /**
   * One question, two answers. o: { text, yes, no, danger } → Promise<boolean> (true = yes). danger (a delete): the
   * safe answer comes first as a plain button and the action second in red, so nothing invites the action (#70).
   * Esc or closing the dialog counts as no, so the safe answer goes in `no`. Without <dialog>, the browser's
   * confirm box asks o.text (OK = yes), so the question should read well with OK and Cancel too.
   */
  ask(o) {
    const d = $('#ask');
    // No question element on the page: keep what is stored (the safe answer).
    if (!d) return Promise.resolve(false);
    // No <dialog> support (older browsers): the browser's own OK / Cancel box, where OK is yes.
    if (typeof d.showModal !== 'function') {
      try { return Promise.resolve(!!window.confirm(o.text)); } catch (e) { return Promise.resolve(false); }
    }
    // A question already open: keep what is stored. Not reached from the app (UI.addBills and UI.removeBill are the callers,
    // and both are queued); kept as a guard so a second question can never replace the first one's text or buttons.
    if (d.open) return Promise.resolve(false);
    const yes = `<button type="button" class="btn ${o.danger ? 'destructive' : 'primary'}" data-ask="yes">${escapeHtml(o.yes)}</button>`;
    const no = `<button type="button" class="btn" data-ask="no">${escapeHtml(o.no)}</button>`;
    d.innerHTML = `<p id="ask-text">${escapeHtml(o.text)}</p>
      <div class="btn-row">${o.danger ? no + yes : yes + no}</div>`;
    return new Promise(resolve => {
      d.returnValue = '';
      $$('[data-ask]', d).forEach(b => b.addEventListener('click', () => d.close(b.getAttribute('data-ask'))));
      d.addEventListener('close', () => resolve(d.returnValue === 'yes'), { once: true });
      d.showModal();
      $('[data-ask="no"]', d).focus();
    });
  },

  /* ---------- Word guide (the definitions panel) ---------- */
  DEF_IDS: ['kwh', 'kwhDay', 'allIn', 'periodCharges', 'totalDue', 'actual', 'estimated', 'catchUp', 'corrected',
    'fixed', 'base', 'rider', 'fuel', 'purchased', 'ratePeriod', 'regulator', 'advocate', 'randomCode'],

  togglePanel(force, focusBack) {
    UI._panelOpen = force == null ? !UI._panelOpen : force;
    if (!UI._panelOpen) { UI._defsSearch = false; UI._defsQ = ''; }   // closing the Word guide resets its search (#191)
    const btn = $('#defs-btn');
    if (btn) btn.setAttribute('aria-expanded', String(UI._panelOpen));
    const p = $('#defs-panel');
    if (UI._panelOpen) { UI.renderPanel(); $('#defs-close').focus(); }
    else {
      // Fade out (about 150 ms; none with reduced motion), then hide. Focus returns to the gear, which the Word guide row lives under.
      p.classList.add('is-closing');
      const done = () => { UI._panelFade = null; p.hidden = true; p.classList.remove('is-closing'); };
      clearTimeout(UI._panelFade);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) done(); else UI._panelFade = setTimeout(done, 150);
      if (focusBack !== false) { const g = $('#gear-btn'); if (g) g.focus(); }
    }
  },

  /** Under the header: its height changes when it wraps. */
  placePanel() { $('#defs-panel').style.top = ($('.header').offsetHeight + 6) + 'px'; },

  /** Word guide search (#191): open or not, and what's typed. Never saved; closing the Word guide resets it. */
  _defsSearch: false,
  _defsQ: '',

  /** Lower case with accents dropped, one character for one, so match positions line up with the original text. */
  foldText(s) { return Array.from(String(s), c => c.normalize('NFD')[0].toLowerCase()).join(''); },

  /** Escaped text with every match of q (folded) wrapped in <mark>. */
  markText(text, q) {
    const chars = Array.from(String(text));
    if (!q) return escapeHtml(text);
    const hay = Array.from(UI.foldText(text)), needle = Array.from(UI.foldText(q));
    let out = '', i = 0;
    for (let j = 0; j <= hay.length - needle.length;) {
      if (needle.every((c, k) => hay[j + k] === c)) {
        out += escapeHtml(chars.slice(i, j).join('')) + '<mark>' + escapeHtml(chars.slice(j, j + needle.length).join('')) + '</mark>';
        j += needle.length; i = j;
      } else j++;
    }
    return out + escapeHtml(chars.slice(i).join(''));
  },

  /** Every term as [term, text], in the guide's order. */
  defEntries() {
    const vars = {
      marker: '', regulator: Profile.regulator.short + ' (' + Profile.regulator.name + ')',
      advocate: Profile.advocate.short + ' (' + Profile.advocate.name + ')'
    };
    return UI.DEF_IDS.map(id => {
      const v = Object.assign({}, vars, { marker: id === 'actual' ? Profile.markers.actual : (id === 'estimated' ? Profile.markers.estimated : '') });
      return [t('def.' + id + '.term', v), t('def.' + id + '.text', v)];
    });
  },

  /** The list under the head: every term, or the ones matching the search (term or text, ignoring case and accents). */
  defsList() {
    const q = UI._defsSearch ? UI._defsQ.trim() : '';
    const fq = UI.foldText(q);
    const rows = UI.defEntries().filter(([term, text]) => !q || UI.foldText(term).includes(fq) || UI.foldText(text).includes(fq));
    if (q && !rows.length) {
      return `<div class="defs-none"><p class="defs-none-title">${escapeHtml(t('defs.none', { q }))}</p>
        <p class="defs-none-hint">${escapeHtml(t('defs.noneHint'))}</p>
        <button type="button" class="btn" data-action="defs-clear">${escapeHtml(t('defs.clearSearch'))}</button></div>`;
    }
    const count = q ? `<p class="defs-count">${escapeHtml(t('defs.count', { n: rows.length }))}</p>` : '';
    return count + '<dl class="defs">' + rows.map(([term, text]) =>
      `<div class="def"><dt>${UI.markText(term, q)}</dt><dd>${UI.markText(text, q)}</dd></div>`).join('') + '</dl>';
  },

  renderPanel() {
    const p = $('#defs-panel');
    clearTimeout(UI._panelFade);   // reopened while fading out: don't let the fade hide it
    UI._panelFade = null;
    p.classList.remove('is-closing');
    p.hidden = false;
    UI.placePanel();
    const on = UI._defsSearch;
    p.innerHTML = `<div class="panel-head"><div class="panel-title"><h2 id="defs-title">${escapeHtml(t('defs.title'))}</h2>
        <span class="panel-tools">
          <button type="button" class="panel-icon" id="defs-search-btn" aria-pressed="${on}" aria-controls="defs-search"
            aria-label="${escapeAttr(t('defs.search'))}">${UI.icon('search')}<span class="tag-tip" aria-hidden="true">${escapeHtml(t('defs.search'))}</span></button>
          <button type="button" class="panel-icon" id="defs-close" aria-label="${escapeAttr(t('defs.close'))}">${UI.icon('close')}</button>
        </span></div>
        <div class="defs-search" id="defs-search"${on ? '' : ' hidden'}>
          <label class="defs-field">${UI.icon('search')}
            <input type="search" id="defs-q" value="${escapeAttr(UI._defsQ)}" placeholder="${escapeAttr(t('defs.searchField'))}"
              aria-label="${escapeAttr(t('defs.searchField'))}" aria-controls="defs-list" autocomplete="off" spellcheck="false" enterkeyhint="search">
            <button type="button" class="defs-clear" id="defs-clear" aria-label="${escapeAttr(t('defs.clearSearch'))}"${UI._defsQ ? '' : ' hidden'}>${UI.icon('close')}</button>
          </label></div></div>
      <div id="defs-list" aria-live="polite">${UI.defsList()}</div>`;
    $('#defs-close').addEventListener('click', () => UI.togglePanel(false));
    $('#defs-search-btn').addEventListener('click', () => UI.toggleDefsSearch());
    const q = $('#defs-q');
    q.addEventListener('input', () => UI.setDefsQuery(q.value));
    q.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      // Esc clears what's typed, then hides the field; the Word guide itself stays open (js/init.js closes it on the next Esc).
      e.preventDefault(); e.stopPropagation();
      if (q.value) UI.setDefsQuery('', true);
      else UI.toggleDefsSearch(false);
    });
    $('#defs-clear').addEventListener('click', () => UI.setDefsQuery('', true));
    $('#defs-list').addEventListener('click', e => { if (e.target.closest('[data-action="defs-clear"]')) UI.setDefsQuery('', true); });
  },

  /** Open or hide the search field. Hiding it clears the search; opening it puts the cursor in the field. */
  toggleDefsSearch(force) {
    UI._defsSearch = force == null ? !UI._defsSearch : force;
    if (!UI._defsSearch) UI._defsQ = '';
    const btn = $('#defs-search-btn'), box = $('#defs-search'), q = $('#defs-q');
    if (!btn || !box || !q) return;
    btn.setAttribute('aria-pressed', String(UI._defsSearch));
    box.hidden = !UI._defsSearch;
    q.value = UI._defsQ;
    $('#defs-clear').hidden = true;
    $('#defs-list').innerHTML = UI.defsList();
    if (UI._defsSearch) q.focus(); else btn.focus();
  },

  /** New text in the field: filter the list in place (the field keeps focus). */
  setDefsQuery(v, focus) {
    UI._defsQ = v;
    const q = $('#defs-q');
    if (q && q.value !== v) q.value = v;
    $('#defs-clear').hidden = !v;
    $('#defs-list').innerHTML = UI.defsList();
    if (focus && q) q.focus();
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
      // tabs
      'tab-home': '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.8V20h13V9.8"/><path d="M10 20v-5.5h4V20"/>',
      // Consumption: a plug (prongs, body, cord), so the selected tab never looks like the Explain bulb beside it (#200)
      'tab-consumption': '<path d="M9 2.5v4.5M15 2.5v4.5"/><path d="M6 7h12v3.5a6 6 0 0 1-12 0z"/><path d="M12 16.5v5"/>',
      'tab-readings': '<circle cx="12" cy="12" r="9"/><path d="M12 12l4-5"/><circle cx="12" cy="12" r="1.2"/>',
      // a page not built yet, for the privacy pages' map
      'tab-costs': '<circle cx="12" cy="12" r="9"/><path d="M12 6.5v11M14.8 9.2c-.4-1-1.4-1.5-2.8-1.5-1.7 0-2.8.8-2.8 2 0 2.6 5.6 1.4 5.6 4.1 0 1.3-1.2 2.1-2.8 2.1-1.6 0-2.7-.7-3-1.8"/>',
      // Fuel Check: a flame, the fuel the plants burn (#204)
      'tab-fuel': '<path d="M12 21a6 6 0 0 0 6-6c0-4.2-3.4-6.6-4.6-11-2.2 1.8-3 4.3-2.6 6.6-1.3-.7-2-1.9-2.2-3.1C7.1 9.3 6 11.7 6 15a6 6 0 0 0 6 6z"/><path d="M12 21a2.6 2.6 0 0 1-2.6-2.6c0-1.6 1.3-2.4 2.6-4.1 1.3 1.7 2.6 2.5 2.6 4.1A2.6 2.6 0 0 1 12 21z"/>',
      gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle cx="12" cy="12" r="6.6"/>',
      warn: '<path d="M12 3.5 2.8 19.5h18.4L12 3.5z"/><path d="M12 10v4.2M12 16.8v.4"/>',
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.4"/>',
      ok: '<circle cx="12" cy="12" r="9"/><path d="m7.8 12.3 2.8 2.8 5.6-5.8"/>',
      chevron: '<path d="m6 9 6 6 6-6"/>',
      plus: '<path d="M12 3v18M3 12h18"/>',
      menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
      close: '<path d="M6 6l12 12M18 6 6 18"/>',
      search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
      // Word guide: a book with "Aa" (words), not a bulb (the bulb is Explain's)
      words: '<path d="M5 4.5h11.5A2.5 2.5 0 0 1 19 7v12.5H7.5A2.5 2.5 0 0 1 5 17V4.5z"/><path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H19"/><path d="M8.6 11.5l1.8-5 1.8 5M9.2 9.9h2.4"/><path d="M15.6 11.5V9.3a1.2 1.2 0 1 0-1.2 1.2h1.2"/>',
      globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>',
      // Explain: a flat-shoulder bulb with a filament and rays; the rays and fill show only when on (index.html)
      bulb: '<path class="ray" d="M12 .9v1.5M4.3 3.4l1.1 1.1M19.7 3.4l-1.1 1.1M1.4 9.7h1.5M21.1 9.7h1.5"/><path class="glass" d="M12 2.8a6.3 6.3 0 0 0-3.7 11.4c.5.4.8 1 .8 1.6V17h5.8v-1.2c0-.6.3-1.2.8-1.6A6.3 6.3 0 0 0 12 2.8z"/><path class="fil" d="M10.2 12.4l.9-2.6.9 1.4.9-1.4.9 2.6"/><path d="M9.6 19.6h4.8M10.6 22h2.8"/>',
      arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
      back: '<path d="M15 6l-6 6 6 6"/>',
      clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',   // Latest changes: Last update (#202)
      // Latest changes tags (#153, #198, #214): sparkles = New, up arrow = Improved, wrench = Fixed, trash can = Removed.
      // Each shape is centred on the 24-unit box, so it sits in the middle of its tag beside the label.
      // sparkles: the "sparkles" icon from Tabler Icons (https://tabler.io/icons), MIT License, Copyright (c) 2020-2024
      // Paweł Kuna. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
      // associated documentation files (the "Software"), to deal in the Software without restriction, including without
      // limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the
      // Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
      // The above copyright notice and this permission notice shall be included in all copies or substantial portions of
      // the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
      // LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT
      // SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
      // CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
      // IN THE SOFTWARE. Shifted half a unit right so the three sparks sit in the middle of the box.
      sparkles: '<path transform="translate(.5 0)" d="M16 18a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2zm0 -12a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2zm-7 12a6 6 0 0 1 6 -6a6 6 0 0 1 -6 -6a6 6 0 0 1 -6 6a6 6 0 0 1 6 6z"/>',
      up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
      down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
      minus: '<path d="M6 12h12"/>',
      wrench: '<path d="M15.44 3.96a4.2 4.2 0 0 0-3.9 5.7L4.54 16.66a1.98 1.98 0 0 0 2.8 2.8l7-7a4.2 4.2 0 0 0 5.7-3.9l-2.6 2.6-2.4-.6-.6-2.4z"/>',
      trash: '<path d="M4.5 7.5h15M9.5 7.5V5h5v2.5M6.5 7.5l.9 11.5h9.2l.9-11.5M12 10.5v5"/>',
      lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
      pencil: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/>',
      undo: '<path d="M4 9h11a5 5 0 0 1 0 10H9"/><path d="m8 5-4 4 4 4"/>'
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

  /** Detailed note under a chart with lighter bars (#104): where the printed-history months come from, any month a
   *  history disagrees about (the bill, or the newest history, wins), plus an optional page-specific sentence. */
  historyNote(A, hist, extra) {
    const h = A.history, months = Array.from(new Set(hist.map(x => Fmt.monthYear(x.fromYm))));
    const list = typeof Intl.ListFormat === 'function' ? new Intl.ListFormat(locale(), { type: 'conjunction' }).format(months) : months.join(', ');
    let text = t('history.note.text', { n: hist.length, source: t('history.note.src', { n: months.length, months: list }) });
    h.conflicts.forEach(c => { text += ' ' + t('history.note.conflict', { month: Fmt.monthYear(c.ym), billed: Fmt.num(c.billed), printed: Fmt.num(c.printed), from: Fmt.monthYear(c.fromYm) }); });
    h.differs.forEach(d => { text += ' ' + t('history.note.differs', { month: Fmt.monthYear(d.ym), used: Fmt.num(d.used), from: Fmt.monthYear(d.fromYm), other: Fmt.num(d.other), otherFrom: Fmt.monthYear(d.otherYm) }); });
    if (extra) text += ' ' + extra;
    return `<div class="note"><h3>${escapeHtml(t('history.note.title'))}</h3><p>${escapeHtml(text)}</p></div>`;
  },

  /** legend: [{ label, kind: 'bar'|'est'|'corr'|'line'|'band'|'dash'|'light'|'peak' }] */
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

  /** A chart canvas inside a sideways-scrolling box; ariaLabel summarises the chart.
   *  minWidth (px) widens the box beyond the usual 760 px, so a crowded chart scrolls further instead of squeezing its bars. */
  chartBox(id, ariaLabel, height, minWidth) {
    const wide = minWidth > 760 ? `;min-width:${Math.ceil(minWidth)}px` : '';
    return `<div class="chart-scroll"><div class="chart-box" style="height:${height || 300}px${wide}" role="img" aria-label="${escapeAttr(ariaLabel)}">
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
    // Bills run oldest to newest, so a chart that scrolls sideways (narrow screens) opens at the newest bill,
    // the one people look for first, unless the page is redrawing and the chart was scrolled elsewhere.
    const sc = el.closest('.chart-scroll');
    if (sc) {
      const k = UI._scrollKeep[canvasId];
      sc.scrollLeft = k === undefined || k === 'end' ? sc.scrollWidth : Math.round(k * (sc.scrollWidth - sc.clientWidth));
    }
    return c;
  }
};

/* ---------- Chart kit: tokens, hatch, in-repo plugins (no annotation plugin) ---------- */
const ChartKit = {
  css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); },
  fontMono() { return ChartKit.css('--font-mono'); },
  /** Chart.js's hover shade of a colour, the one a plain bar turns on hover (the colour itself without Chart.js) */
  hoverColor(c) { return typeof Chart !== 'undefined' ? Chart.helpers.getHoverColor(c) : c; },

  applyDefaults() {
    if (typeof Chart === 'undefined') return;
    Chart.defaults.font.family = ChartKit.fontMono();
    Chart.defaults.font.size = 12;
    Chart.defaults.color = ChartKit.css('--muted');
    Chart.defaults.borderColor = ChartKit.css('--line-soft');
    // Change only the duration. Replacing Chart.defaults.animation drops its other keys (type, fn…),
    // so colour fades on hover throw and freeze every animation on the page, the tooltip's included.
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) Chart.defaults.animation = false;
    else Chart.defaults.animation.duration = 300;
    // Every bar, on every chart, gets a thin ink outline while hovered, whatever its fill: a plain bar's darker
    // shade is easy to miss, and the outline reads the same on a hatched (estimated) bar, replacing its own frame.
    // Like that frame it's open at the axis, and Chart.js draws it inside the bar, so nothing moves.
    Chart.defaults.elements.bar.hoverBorderColor = ChartKit.css('--ink');
    Chart.defaults.elements.bar.hoverBorderWidth = 1;
    Chart.defaults.plugins.legend.display = false;
    Chart.defaults.plugins.tooltip.backgroundColor = ChartKit.css('--ink');
    ChartKit._onDark = ChartKit.css('--on-dark');   // swatch colour for a series too dark to see on the tooltip
    ChartKit._chartBg = ChartKit.css('--bg');       // what charts are drawn on, for see-through colours
    Chart.defaults.plugins.tooltip.titleFont = { family: ChartKit.fontMono(), weight: '600' };
    Chart.defaults.plugins.tooltip.bodyFont = { family: ChartKit.fontMono() };
    // Bars before lines, then dataset order; a chart's `order` sets only drawing order. With one bar per
    // index (Home) the hovered bar comes first; stacked bars list every segment in dataset order.
    Chart.defaults.plugins.tooltip.itemSort = (a, b) => ChartKit._isBar(b) - ChartKit._isBar(a) || a.datasetIndex - b.datasetIndex;
    Chart.defaults.plugins.tooltip.callbacks.labelColor = ChartKit.tooltipSwatch;
    Chart.defaults.maintainAspectRatio = false;
  },

  _isBar(item) { return item.chart.getDatasetMeta(item.datasetIndex).type === 'bar' ? 1 : 0; },

  /**
   * Tooltip swatch: a solid square in the colour the series shows on the chart, so each row matches its line,
   * bar or slice.
   * - A line shows its stroke, dash included, or its fill when it has no visible stroke (a shaded band).
   * - A bar shows its fill (hatch included) and border. A pie or doughnut slice shows its fill only: its border
   *   just separates slices.
   * - Colours go through _swatchColour: see-through ones flattened, ones too dark for the tooltip in --on-dark.
   * Chart.js fills the box white, strokes it, then insets the colour 1px. A swatch with no border of its own gets a
   * 3px stroke in its colour, which covers that white ring (2px still leaves an anti-aliased seam). A bar with its
   * own border keeps that width, as in the legend (an estimated bar's 1.5px frame); the ring barely shows against a
   * light fill like the hatch.
   */
  tooltipSwatch(item) {
    const meta = item.chart.getDatasetMeta(item.datasetIndex);
    const shown = ChartKit._swatchColour(item.chart.tooltip.options.backgroundColor);
    if (meta.dataset) {   // a line: its dataset element is the line itself
      const l = meta.dataset.options;
      const stroke = l.borderWidth > 0 && ChartKit._alpha(l.borderColor) > 0;
      const c = shown(stroke ? l.borderColor : l.backgroundColor);
      return { borderColor: c, backgroundColor: c, borderWidth: 3, borderDash: stroke ? l.borderDash : [],
        borderDashOffset: l.borderDashOffset, borderRadius: 2 };
    }
    const o = meta.controller.getStyle(item.dataIndex);
    if (meta.data[item.dataIndex] instanceof Chart.ArcElement) {
      const c = shown(o.backgroundColor);
      return { borderColor: c, backgroundColor: c, borderWidth: 3, borderRadius: 2 };
    }
    const w = (o.borderWidth && typeof o.borderWidth === 'object' ? Math.max(...Object.values(o.borderWidth)) : o.borderWidth) || 0;
    return {
      borderColor: shown(w ? o.borderColor : o.backgroundColor), backgroundColor: shown(o.backgroundColor),
      borderWidth: w || 3, borderDash: o.borderDash, borderDashOffset: o.borderDashOffset, borderRadius: 2
    };
  },

  /** Opacity of a colour string (1 for a pattern or anything Chart.js can't parse) */
  _alpha(c) {
    const k = typeof c === 'string' ? Chart.helpers.color(c) : null;
    return k && k.valid ? k.rgb.a : 1;
  },

  /**
   * How a colour shows in a swatch on a tooltip with background tipBg. A see-through colour is flattened onto the
   * chart background (what you see on the chart), so the swatch is one even colour. A colour with contrast under
   * 1.6:1 against the tooltip shows in --on-dark: that's the dark inks (--ink, --ink-2 1.44, --info-ink 1.52,
   * --accent-hover 1.57), while the darkest colours with a hue (--warn-ink 1.82) keep theirs.
   */
  _swatchColour(tipBg) {
    const color = Chart.helpers.color, tip = color(String(tipBg)), page = color(ChartKit._chartBg).rgb;
    const lum = ({ r, g, b }) => {
      const f = v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    return c => {
      const k = typeof c === 'string' ? color(c) : null;
      if (!k || !k.valid) return c;   // a pattern (the hatch) or gradient
      const { r, g, b, a } = k.rgb;
      const mix = (v, p) => Math.round(v * a + p * (1 - a));
      const flat = a < 1 ? color({ r: mix(r, page.r), g: mix(g, page.g), b: mix(b, page.b), a: 1 }).hexString() : c;
      if (!tip.valid) return flat;
      const [x, y] = [lum(color(flat).rgb), lum(tip.rgb)];
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) < 1.6 ? ChartKit._onDark : flat;
    };
  },

  /**
   * 45° hatch: est-fill background, est-line strokes. With hover, the fill is --est-fill-hover (clearly darker, so
   * the whole bar changes tone as a plain bar does) and the stripes take Chart.js's hover shade, keeping their contrast.
   */
  hatch(hover) {
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    const x = c.getContext('2d');
    x.fillStyle = ChartKit.css(hover ? '--est-fill-hover' : '--est-fill');
    x.fillRect(0, 0, 8, 8);
    const line = ChartKit.css('--est-line');
    x.strokeStyle = hover ? ChartKit.hoverColor(line) : line;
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

  /** options.plugins.epPointLabels = { datasetIndex, items: [{ index, text, below }] } — a label centred above
   *  (or below) a point of a line, on a white halo so it stays readable over the line (Fuel Check's highest and
   *  lowest bills, #204). The labels drawn are kept on chart.$epPointLabels as { index, x0, x1, y0, y1 } boxes, for the checks. */
  pointLabels: {
    id: 'epPointLabels',
    afterDatasetsDraw(chart, args, o) {
      if (!o || !o.items || !o.items.length) { chart.$epPointLabels = []; return; }
      const meta = chart.getDatasetMeta(o.datasetIndex || 0);
      const ctx = chart.ctx, a = chart.chartArea, h = 12, gap = 11;
      ctx.save();
      ctx.font = '500 12px ' + ChartKit.fontMono();
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      const drawn = [];
      o.items.forEach(it => {
        const el = meta.data[it.index];
        if (!el) return;
        const w = ctx.measureText(it.text).width;
        // Kept inside the chart's width: a label near either end slides in rather than being cut off.
        const x = Math.min(Math.max(el.x, a.left + w / 2), a.right - w / 2);
        const y1 = it.below ? el.y + gap + h : el.y - gap;
        ctx.textAlign = 'center';
        ctx.strokeStyle = ChartKit.css('--bg');
        ctx.strokeText(it.text, x, y1);
        ctx.fillStyle = ChartKit.css('--ink');
        ctx.fillText(it.text, x, y1);
        drawn.push({ index: it.index, x0: x - w / 2, x1: x + w / 2, y0: y1 - h, y1 });
      });
      chart.$epPointLabels = drawn;
      ctx.restore();
    }
  },

  /** options.plugins.epBarValues = { datasetIndex, format(v), first } — value above each bar.
   *  A label that would touch one already drawn (narrow screens, neighbouring bars of similar height) is left out;
   *  the tooltip still shows it. Placed first: bar `first` (e.g. the highest month), then newest to oldest.
   *  The labels drawn are kept on chart.$epBarValues as { i, x0, x1, y0, y1 } boxes, for the checks. */
  barValues: {
    id: 'epBarValues',
    GAP: 4,
    afterDatasetsDraw(chart, args, o) {
      if (!o || !o.format) return;
      const ds = chart.data.datasets[o.datasetIndex || 0];
      const meta = chart.getDatasetMeta(o.datasetIndex || 0);
      const ctx = chart.ctx, gap = ChartKit.barValues.GAP, h = 11;
      ctx.save();
      ctx.font = '600 11px ' + ChartKit.fontMono();
      ctx.fillStyle = ChartKit.css('--ink');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const order = meta.data.map((el, i) => i).reverse();
      if (o.first != null && o.first >= 0 && o.first < order.length) order.splice(order.indexOf(o.first), 1), order.unshift(o.first);
      const drawn = [];
      order.forEach(i => {
        const el = meta.data[i];
        if (!el || ds.data[i] == null) return;
        const text = o.format(ds.data[i]), w = ctx.measureText(text).width;
        const box = { i, x0: el.x - w / 2, x1: el.x + w / 2, y0: el.y - 4 - h, y1: el.y - 4 };
        const clash = drawn.some(b => box.x0 < b.x1 + gap && b.x0 < box.x1 + gap && box.y0 < b.y1 + gap && b.y0 < box.y1 + gap);
        if (clash) return;
        drawn.push(box);
        ctx.fillText(text, el.x, el.y - 4);
      });
      chart.$epBarValues = drawn;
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
