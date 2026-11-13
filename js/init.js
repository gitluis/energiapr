/* EnergíaPR — init.js: boot. Loaded last. */
(function boot() {
  'use strict';
  State.lang = lsGet('lang', browserLang()) === 'es' ? 'es' : 'en';
  State.detailLevel = lsGet('detailLevel', 'simple') === 'detailed' ? 'detailed' : 'simple';
  document.documentElement.lang = State.lang;
  ChartKit.applyDefaults();

  Bus.on('settings', () => UI.render());
  // Clear everything in another tab: show the cleared state here, so this tab can't save the old bills back.
  Bus.on('db-deleted', () => SettingsView.clearedElsewhere());
  // A tab without a database connection (IndexedDB blocked) never gets the delete's versionchange, but it does see
  // another tab remove the stored bills from localStorage. DB._deleting: this tab's own Clear everything.
  window.addEventListener('storage', e => {
    if (e.key === LS_PREFIX + 'bills' && e.newValue === null && !DB._deleting) SettingsView.clearedElsewhere();
  });
  window.addEventListener('hashchange', () => { UI._navOpen = false; UI.render(); window.scrollTo(0, 0); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (UI._panelOpen) UI.togglePanel(false);
    else if (UI._navOpen) { UI.toggleNav(false); $('#nav-toggle').focus(); }   // the focused control was re-rendered away
  });
  $('#nav-toggle').addEventListener('click', () => UI.toggleNav());
  // A PDF or .json dropped anywhere on the page is added, instead of the browser opening it.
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
    // Bills saved by an earlier version: drop identifying fields, add fingerprints, save back.
    const migrate = stored.some(Fingerprint.needsIntake);
    let migrateOk = true;
    const sealed = migrate ? UI.seal(stored, { keepKey: true }) : Promise.resolve(stored);
    // If the migration fails, show the stored bills as they are rather than never finishing loading.
    return sealed.catch(() => { migrateOk = false; return stored; }).then(bills => {
      State.bills = bills;
      State.loaded = true;
      UI.render();
      if (migrate && migrateOk) DB.save(State.bills, State.source, State.salt);
    });
  });
})();
