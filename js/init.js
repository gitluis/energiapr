/* EnergíaPR — init.js: boot. Loaded last. */
(function boot() {
  'use strict';
  State.lang = lsGet('lang', browserLang()) === 'es' ? 'es' : 'en';
  State.detailLevel = lsGet('detailLevel', 'simple') === 'detailed' ? 'detailed' : 'simple';
  document.documentElement.lang = State.lang;
  ChartKit.applyDefaults();

  Bus.on('settings', () => UI.render());
  window.addEventListener('hashchange', () => { UI._navOpen = false; UI._menuOpen = false; UI.render(); window.scrollTo(0, 0); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (UI._menuOpen) UI.toggleLevelMenu(false, true);
    else if (UI._panelOpen) UI.togglePanel(false);
    else if (UI._navOpen) UI.toggleNav(false);
  });
  document.addEventListener('click', e => { if (UI._menuOpen && !e.target.closest('.menu-wrap')) UI.toggleLevelMenu(false); });
  $('#nav-toggle').addEventListener('click', () => UI.toggleNav());

  UI.render();   // shell first, then the stored bills
  DB.load().then(res => {
    State.bills = (res.bills || []).filter(Calc.isBill);
    State.source = State.bills.length ? (res.source || 'user') : null;
    State.loaded = true;
    UI.render();
  });
})();
