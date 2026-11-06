/* EnergíaPR — init.js: boot. Loaded last. */
(function boot() {
  'use strict';
  State.lang = lsGet('lang', 'en') === 'es' ? 'es' : 'en';
  State.detailLevel = lsGet('detailLevel', 'simple') === 'detailed' ? 'detailed' : 'simple';
  document.documentElement.lang = State.lang;
  ChartKit.applyDefaults();

  Bus.on('settings', () => UI.render());
  window.addEventListener('hashchange', () => { UI.render(); window.scrollTo(0, 0); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && UI._panelOpen) UI.togglePanel(false); });
  // A PDF or .json dropped anywhere on the page is added, instead of the browser opening it.
  document.addEventListener('dragover', e => { if (e.dataTransfer && Array.from(e.dataTransfer.types).indexOf('Files') >= 0) e.preventDefault(); });
  document.addEventListener('drop', e => {
    if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
    e.preventDefault();
    UI.importFiles(e.dataTransfer.files);
  });

  UI.render();   // shell first, then the stored bills
  DB.load().then(res => {
    State.bills = (res.bills || []).filter(Calc.isBill);
    State.source = State.bills.length ? (res.source || 'user') : null;
    State.loaded = true;
    UI.render();
  });
})();
