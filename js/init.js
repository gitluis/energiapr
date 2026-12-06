/* EnergíaPR — init.js: boot. Loaded last. */
(function boot() {
  'use strict';
  // A file of the app that didn't load (an ad blocker, a dropped connection) would leave a blank page: say so instead (#146).
  // Read each name inside try, not with window[name]: the app's globals are const, which aren't properties of
  // window, and a file that threw before its const ran (views-settings.js without ui.js) leaves the name unreadable.
  // Not Chart: without Chart.js the app still opens, with the charts left out (ChartKit.make). Not the page views
  // either: a page that didn't register is left out of the tabs. ImportView and SettingsView are called directly.
  const parts = [() => State, () => I18N, () => Profile, () => Calc, () => Fingerprint, () => PdfText,
    () => ParserLuma, () => DB, () => UI, () => ChartKit, () => ImportView, () => SettingsView];
  const loaded = get => { try { return get() !== undefined; } catch (e) { return false; } };
  const shellText = () => typeof I18N !== 'undefined' && !!(I18N.dict.en || {})['shell.blocked'];   // js/i18n/core.js
  if (!parts.every(loaded) || !shellText()) { showBlocked(); return; }

  State.lang = lsGet('lang', browserLang()) === 'es' ? 'es' : 'en';
  State.detailLevel = lsGet('detailLevel', 'simple') === 'detailed' ? 'detailed' : 'simple';
  document.documentElement.lang = State.lang;
  ChartKit.applyDefaults();

  Bus.on('settings', () => UI.render());
  // Erase data in another tab: show the cleared state here, so this tab can't save the old bills back.
  Bus.on('db-deleted', () => SettingsView.clearedElsewhere());
  // A tab without a database connection (IndexedDB blocked) never gets the delete's versionchange, but it does see
  // another tab remove the stored bills from localStorage. DB._deleting: this tab's own Erase data.
  window.addEventListener('storage', e => {
    if (e.key === LS_PREFIX + 'bills' && e.newValue === null && !DB._deleting) SettingsView.clearedElsewhere();
  });
  window.addEventListener('hashchange', e => {
    UI._from = (String(e.oldURL || '').split('#')[1] || '').replace(/^\/?/, '') || null;   // for a page's "Back" link (UI.backHref)
    UI._navOpen = false;
    UI._menuOpen = false;
    UI.render();
    window.scrollTo(0, 0);
  });
  // A toast stays clear of the review page's pinned bar when the window changes size or the bar steps aside for the keyboard (#179).
  window.addEventListener('resize', () => UI.placeToast());
  ['focusin', 'focusout'].forEach(ev => document.addEventListener(ev, () => setTimeout(() => UI.placeToast(), 0)));
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    // A data tag showing its count (tapped, pointed at or focused), or a round header button showing its name (#155):
    // Esc hides the tooltip until it is left (WCAG 1.4.13). A round button counts only while its tooltip is on screen,
    // so in the phone menu (no tooltip there) Esc still closes the menu.
    const tag = $$('.data-tag').find(x => !x.classList.contains('is-shut')
      && (x.classList.contains('is-open') || x.matches(':hover') || x === document.activeElement))
      || $$('.btn.round').find(x => !x.classList.contains('is-shut') && $$('.tag-tip', x).some(t => t.getClientRects().length));
    if (UI._panelOpen) UI.togglePanel(false);
    else if (UI._menuOpen) { UI.toggleMenu(false); $('#gear-btn').focus(); }   // the focused row is now hidden
    else if (tag) { tag.classList.remove('is-open'); tag.classList.add('is-shut'); }
    else if (UI._navOpen) { UI.toggleNav(false); $('#nav-toggle').focus(); }   // the focused control was re-rendered away
  });
  $('#nav-toggle').addEventListener('click', () => UI.toggleNav());
  // Phone menu: a link in the header (even to the page already open, which fires no hashchange) or Add bills closes it.
  // Focus goes to the menu button, since the tapped control is re-rendered away.
  // Word guide also closes it, but keeps the focus the panel just took.
  $('.header').addEventListener('click', e => {
    if (!UI._navOpen) return;
    if (e.target.closest('#defs-btn')) UI.toggleNav(false);
    else if (e.target.closest('a, [data-action="import"]')) { UI.toggleNav(false); $('#nav-toggle').focus(); }
  });
  // A click outside the gear menu closes it; outside the Word guide (and not on the gear menu, which opened it) closes that, without moving focus.
  document.addEventListener('click', e => {
    if (UI._menuOpen && !e.target.closest('.gear-wrap')) UI.toggleMenu(false);
    // A control the Word guide just redrew (its search's Clear search, #191) is no longer in the page: not a click outside.
    if (UI._panelOpen && e.target.isConnected && !e.target.closest('#defs-panel, .gear-wrap')) UI.togglePanel(false, false);
  });
  // The data tag's count: a tap (or click) on the tag shows or hides it; a tap anywhere else hides it. Hover and keyboard focus show it by CSS.
  document.addEventListener('click', e => {
    const tag = e.target.closest('.data-tag');
    $$('.data-tag.is-open').forEach(x => { if (x !== tag) x.classList.remove('is-open'); });
    if (tag) { tag.classList.remove('is-shut'); tag.classList.toggle('is-open'); }
  });
  // After Esc, the tooltip stays hidden until focus leaves the tag or button (or, when it isn't focused, the pointer does).
  const unshut = e => {
    const tag = e.target.closest && e.target.closest('.data-tag.is-shut, .btn.round.is-shut');
    // A tag or button focused by a click (Explain keeps focus after one) shows no tooltip for that focus, so the pointer leaving is enough.
    if (tag && !tag.contains(e.relatedTarget) && (e.type === 'focusout' || tag !== document.activeElement || !tag.matches(':focus-visible'))) tag.classList.remove('is-shut');
  };
  document.addEventListener('focusout', unshut);
  document.addEventListener('mouseout', unshut);
  // A file dropped anywhere on the page is added, instead of the browser opening it.
  document.addEventListener('dragover', e => { if (e.dataTransfer && Array.from(e.dataTransfer.types).indexOf('Files') >= 0) e.preventDefault(); });
  document.addEventListener('drop', e => {
    if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
    e.preventDefault();
    UI.importFiles(e.dataTransfer.files);
  });

  UI.render();   // shell first, then the stored bills
  DB.load().then(res => {
    const stored = (res.bills || []).filter(Calc.isBill);
    State.salt = res.salt || null;
    State.source = stored.length ? (res.source || 'user') : null;
    // The user's edits (#79), only for bills that are still here.
    const ov = res.overrides || {};
    State.billOverrides = {};
    stored.forEach(b => { if (ov[b.id] && Object.keys(ov[b.id]).length) State.billOverrides[b.id] = ov[b.id]; });
    // Bills saved by an earlier version: drop identifying fields, add fingerprints, save back.
    const migrate = stored.some(Fingerprint.needsIntake);
    let migrateOk = true;
    const sealed = migrate ? UI.seal(stored, { keepKey: true }) : Promise.resolve(stored);
    // If the migration fails, show the stored bills as they are rather than never finishing loading.
    return sealed.catch(() => { migrateOk = false; return stored; }).then(bills => {
      State.bills = bills;
      State.loaded = true;
      UI.render();
      if (migrate && migrateOk) DB.save(State.bills, State.source, State.salt, State.billOverrides);
    });
  });

  /** The "part of the app didn't load" notice, in the visitor's language. Without core.js or the shell's
   *  translations (the files that may be missing), both languages. */
  function showBlocked() {
    // Copy of 'shell.blocked' in js/i18n/core.js, for when the translations didn't load. Keep the two the same.
    const BLOCKED = {
      en: "Part of EnergíaPR didn't load, so the page can't open. If you use an ad blocker, allow this site and reload the page.",
      es: 'Una parte de EnergíaPR no cargó, así que la página no puede abrir. Si usas un bloqueador de anuncios, permite este sitio y vuelve a cargar la página.'
    };
    const main = document.querySelector('#main');   // core.js's $() may be what's missing
    let html;
    if (typeof t === 'function' && typeof lsGet === 'function' && shellText()) {
      State.lang = lsGet('lang', browserLang()) === 'es' ? 'es' : 'en';
      document.documentElement.lang = State.lang;
      html = `<p>${escapeHtml(t('shell.blocked'))}</p>`;
    } else {
      html = ['en', 'es'].map(l => `<p lang="${l}">${BLOCKED[l]}</p>`).join('');
    }
    main.innerHTML = `<div class="flag tone-warn boot-blocked" role="alert"><span>${html}</span></div>`;
  }
})();
