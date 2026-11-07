/* EnergíaPR — views-settings.js: Settings (DESIGN.md §5.7). Opened from the gear, not a tab.
 * Visual design not mocked up yet (Q20): reuses the system in VISUAL-DESIGN.md.
 */
'use strict';

registerView('settings', {
  tab: false,
  needsData: false,
  render(A) {
    const S = SettingsView;
    return `<h2 class="settings-title">${escapeHtml(t('set.title'))}</h2>
      <div class="settings">${[S.language(), S.level(), S.data(A), S.privacy(), S.about()].join('')}</div>`;
  },
  after(A, root) { SettingsView.wire(root); }
});

const SettingsView = {
  _confirm: false,
  _waiting: false,    // Clear everything is waiting for another tab to let go of the database

  seg(name, options, current) {
    return `<div class="seg" role="group" aria-label="${escapeAttr(t('set.' + name + '.title'))}">
      ${options.map(o => `<button type="button" data-set-${name}="${o.v}" aria-pressed="${o.v === current}">${escapeHtml(o.label)}</button>`).join('')}
    </div>`;
  },

  language() {
    return `<section class="card set-card">
      <div><h3>${escapeHtml(t('set.lang.title'))}</h3><p class="muted">${escapeHtml(t('set.lang.text'))}</p></div>
      ${SettingsView.seg('lang', [{ v: 'en', label: 'English' }, { v: 'es', label: 'Español' }], State.lang)}
    </section>`;
  },

  level() {
    return `<section class="card set-card">
      <div><h3>${escapeHtml(t('set.level.title'))}</h3>
        <p class="muted">${escapeHtml(t(State.detailLevel === 'simple' ? 'set.level.simpleText' : 'set.level.detailedText'))}</p></div>
      ${SettingsView.seg('level', [{ v: 'simple', label: t('shell.simple') }, { v: 'detailed', label: t('shell.detailed') }], State.detailLevel)}
    </section>`;
  },

  data(A) {
    const n = State.bills.length;
    const status = !n ? t('set.data.none')
      : State.source === 'sample' ? t('set.data.sample', { n })
        : t('set.data.user', { n, from: Fmt.monthYear(A.rows[0].ym), to: Fmt.monthYear(A.latest.ym) });
    const confirm = SettingsView._confirm
      ? `<div class="confirm" role="alertdialog" aria-labelledby="confirm-text">
          <p id="confirm-text">${UI.icon('warn')}<span>${escapeHtml(t('set.data.confirm'))}</span></p>
          <div class="btn-row">
            <button type="button" class="btn danger" data-action="clear-yes">${escapeHtml(t('set.data.clearYes'))}</button>
            <button type="button" class="btn" data-action="clear-no">${escapeHtml(t('set.data.clearNo'))}</button>
          </div></div>` : '';
    const waiting = SettingsView._waiting
      ? `<div class="confirm" role="status" data-clear-waiting><p>${UI.icon('warn')}<span>${escapeHtml(t('set.data.waiting'))}</span></p></div>` : '';
    const busy = SettingsView._waiting ? ' disabled' : '';   // nothing may save or clear again until the delete is done
    return `<section class="card set-card stack">
      <div><h3>${escapeHtml(t('set.data.title'))}</h3><p class="muted">${escapeHtml(status)}</p></div>
      <div class="btn-row">
        <button type="button" class="btn" data-action="samples"${busy}>${escapeHtml(t('set.data.samples'))}</button>
        <button type="button" class="btn" data-action="import"${busy}>${escapeHtml(t('set.data.import'))}</button>
        <button type="button" class="btn" data-action="export"${n ? '' : ' disabled'}>${escapeHtml(t('set.data.export'))}</button>
        <button type="button" class="btn danger-outline" data-action="clear"${!busy && (n || SettingsView.hasSettings()) ? '' : ' disabled'}>${escapeHtml(t('set.data.clear'))}</button>
      </div>
      ${confirm}${waiting}
      <p class="small muted">${escapeHtml(t('set.data.importNote'))}</p>
    </section>`;
  },

  privacy() {
    return `<section class="card set-card stack">
      <div><h3>${escapeHtml(t('set.privacy.title'))}</h3>
      <p>${escapeHtml(t('set.privacy.text'))}</p></div>
    </section>`;
  },

  about() {
    return `<section class="card set-card stack">
      <div><h3>${escapeHtml(t('set.about.title'))}</h3>
      <p>${escapeHtml(t('set.about.version', { v: appVersion() }))}</p>
      <p class="small muted">${escapeHtml(t('set.about.notAffiliated'))}</p></div>
    </section>`;
  },

  hasSettings() { return lsGet('lang', null) != null || lsGet('detailLevel', null) != null; },

  wire(root) {
    $$('[data-set-lang]', root).forEach(b => b.addEventListener('click', () => setLang(b.getAttribute('data-set-lang'))));
    $$('[data-set-level]', root).forEach(b => b.addEventListener('click', () => setDetailLevel(b.getAttribute('data-set-level'))));
    const on = (action, fn) => { const b = $('[data-action="' + action + '"]', root); if (b) b.addEventListener('click', fn); };
    on('samples', () => UI.loadSamples());
    on('import', () => UI.openImport());
    on('export', () => SettingsView.exportJson());
    on('clear', () => { SettingsView._confirm = true; UI.renderView(); const y = $('[data-action="clear-yes"]'); if (y) y.focus(); });
    on('clear-no', () => { SettingsView._confirm = false; UI.renderView(); });
    on('clear-yes', () => SettingsView.clearAll());
  },

  /** Downloads the stored bills as an app export (re-importable), without account keys or
   *  fingerprints (Fingerprint.forExport). Generic names, CLAUDE.md §6. */
  exportJson() {
    const today = new Date().toISOString().slice(0, 10);
    const data = { format: 'utility-bills', version: appVersion(), exportedAt: new Date().toISOString(), source: State.source, bills: State.bills.map(Fingerprint.forExport) };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'utility-bills-export-' + today + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
    UI.toast(t('set.data.exported', { n: State.bills.length }), 'ok');
  },

  /** Every place that stores data: IndexedDB + localStorage (DB.clearAll) and in-memory state. Reports success only
   * once the database is gone: while another tab blocks the delete, says to close it and keeps showing the bills. */
  clearAll() {
    SettingsView._confirm = false;
    UI.renderView();
    DB.clearAll(() => {
      SettingsView._waiting = true;
      UI.renderView();
      UI.toast(t('set.data.waiting'), 'warn', 9000);
    }).then(deleted => {
      SettingsView._waiting = false;
      if (deleted) { SettingsView.showCleared('set.data.cleared', 'ok'); return; }
      // The bills are still in IndexedDB, but localStorage was emptied before the delete: put this page's
      // bills and settings back there, so a reload shows what the message says is still stored.
      SettingsView.restoreLocal();
      UI.renderView();
      UI.toast(t('set.data.clearFailed'), 'warn', 9000);
    });
  },

  /** localStorage as it was before a Clear everything that then failed: bills, source, salt, language, level. */
  restoreLocal() {
    lsSet('bills', State.bills);
    lsSet('source', State.source);
    lsSet('salt', State.salt || null);
    lsSet('lang', State.lang);
    lsSet('detailLevel', State.detailLevel);
  },

  /** True while this page still shows anything Clear everything resets: bills, a language or a level. */
  hasState() {
    return !!(State.bills.length || State.source || State.lang !== 'en' || State.detailLevel !== 'simple');
  },

  /**
   * Everything was deleted in another tab (Bus 'db-deleted', or its localStorage keys removed): show the cleared
   * state once, however many of those signals arrive.
   */
  clearedElsewhere() {
    if (SettingsView.hasState()) { SettingsView.showCleared('set.data.clearedElsewhere', 'info'); return; }
    UI._gen++;   // nothing to show, but a load or import started before the delete must still not save
  },

  /**
   * In-memory state back to a fresh start, once everything was deleted in this tab or in another one.
   * The message is in the language that was in use, before the language goes back to English.
   */
  showCleared(msgKey, tone) {
    const msg = t(msgKey);
    UI._gen++;                                     // loads and imports started before this must not save
    const ask = $('#ask');
    if (ask && ask.open) ask.close();              // a question about bills that are gone
    State.bills = [];
    State.source = null;
    State.salt = null;
    State.billOverrides = {};
    State.lang = 'en';
    State.detailLevel = 'simple';
    document.documentElement.lang = 'en';
    SettingsView._confirm = false;
    UI._open = {};
    UI.render();
    UI.toast(msg, tone);
  }
};
