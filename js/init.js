/* EnergíaPR — init.js: boot. Loaded last. */
(function boot() {
  'use strict';
  State.lang = lsGet('lang', 'en') === 'es' ? 'es' : 'en';
  State.detailLevel = lsGet('detailLevel', 'simple') === 'detailed' ? 'detailed' : 'simple';
  document.documentElement.lang = State.lang;
  ChartKit.applyDefaults();

  Bus.on('settings', () => UI.render());
  // Clear everything in another tab: show the cleared state here, so this tab can't save the old bills back.
  Bus.on('db-deleted', () => SettingsView.showCleared('set.data.clearedElsewhere', 'info'));
  window.addEventListener('hashchange', () => { UI.render(); window.scrollTo(0, 0); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && UI._panelOpen) UI.togglePanel(false); });

  UI.render();   // shell first, then the stored bills
  DB.load().then(res => {
    State.bills = (res.bills || []).filter(Calc.isBill);
    State.source = State.bills.length ? (res.source || 'user') : null;
    State.loaded = true;
    UI.render();
  });
})();
