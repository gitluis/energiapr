/* EnergíaPR — init.js: boot. Loaded last. */
(function boot() {
  'use strict';
  State.lang = lsGet('lang', 'en') === 'es' ? 'es' : 'en';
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
  window.addEventListener('hashchange', () => { UI.render(); window.scrollTo(0, 0); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && UI._panelOpen) UI.togglePanel(false); });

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
