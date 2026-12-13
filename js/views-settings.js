/* EnergíaPR — views-settings.js: Settings (DESIGN.md §5.6). Opened from the gear, not a tab.
 * Visual design not mocked up yet (Q20): reuses the system in VISUAL-DESIGN.md.
 */
'use strict';

registerView('settings', {
  tab: false,
  needsData: false,
  oneLevel: true,      // nothing here changes with Explain, so the page keeps the Simple spacing (#128)
  render(A) {
    const S = SettingsView;
    return `<h2 class="settings-title">${escapeHtml(t('set.title'))}</h2>
      <div class="settings">${[S.language(), S.level(), S.data(A), S.fuelData(), S.privacy(), S.about()].join('')}</div>`;
  },
  after(A, root) {
    SettingsView.wire(root);
    // Opened from privacy page 1's "See what's saved": go straight to Your data.
    if (UI._savedFrom) { UI._savedFrom = false; const d = $('#set-data', root); if (d) d.scrollIntoView({ block: 'start' }); }
  }
});

const SettingsView = {
  _confirm: false,
  _waiting: false,    // Erase data is waiting for another tab to let go of the database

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
        <p class="muted">${escapeHtml(t('set.level.text'))}</p></div>
      ${UI.explainButton('set-level-btn', true)}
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
    return `<section class="card set-card stack" id="set-data">
      <div><h3>${escapeHtml(t('set.data.title'))}</h3><p class="muted">${escapeHtml(status)}</p></div>
      ${SettingsView.savedNow()}
      <div class="btn-row">
        <button type="button" class="btn primary" data-action="import"${busy}><span class="btn-label">${UI.icon('plus')}${escapeHtml(t('set.data.import'))}</span></button>
        ${n ? '' : `<button type="button" class="btn" data-action="samples"${busy}>${escapeHtml(t('set.data.samples'))}</button>`}
        <button type="button" class="btn danger-outline" data-action="clear"${!busy && (n || SettingsView.hasSettings()) ? '' : ' disabled'}>${escapeHtml(t('set.data.clear'))}</button>
      </div>
      ${confirm}${waiting}
      <p class="small muted">${escapeHtml(t('set.data.importNote'))}</p>
    </section>`;
  },

  /** The fuel-price data the Fuel Check uses (DESIGN.md §5.5); only when that page's data is loaded. */
  fuelData() {
    if (typeof FUEL_PRICES === 'undefined') return '';
    const m = FUEL_PRICES.months;
    return `<section class="card set-card stack">
      <div><h3>${escapeHtml(t('set.fuel.title'))}</h3>
      <p class="muted">${escapeHtml(t('set.fuel.text', { from: Fmt.monthYear(m[0]), to: Fmt.monthYear(m[m.length - 1]), date: Fmt.date(FUEL_PRICES.fetched_at) }))}</p></div>
    </section>`;
  },

  /** In this browser right now (#99): what is saved for this visitor, as counts and names, never a figure, date or
   *  code value. Read from what is actually stored (State, lsGet), so it follows adding bills and Erase data. */
  savedNow() {
    const n = State.bills.length, sample = State.source === 'sample';
    const keys = n && !sample ? Fingerprint.keys(State.bills).length : 0;
    const salt = State.salt ? 1 : 0;
    const settings = [lsGet('lang', null) != null ? t('set.saved.settings.lang') : null,
      lsGet('detailLevel', null) != null ? t('set.saved.settings.level') : null,
      lsGet('tourSeen', null) != null ? t('set.saved.settings.tips') : null].filter(Boolean);   // the first-visit tips seen (#157)
    const none = t('set.saved.none');
    const codes = n || salt;   // with no bills and no salt there is nothing to count
    const rows = [
      { id: 'bills', v: n ? t(sample ? 'set.saved.bills.sample' : 'set.saved.bills.user', { n }) : none,
        sub: n ? t(sample ? 'set.saved.bills.sampleSub' : 'set.saved.bills.userSub') : '' },
      { id: 'account', v: codes ? String(keys) : none, sub: keys ? t('set.saved.account.sub') : '' },
      { id: 'random', v: codes ? String(salt) : none, sub: salt ? t('set.saved.random.sub') : '' },
      { id: 'settings', v: settings.length ? settings.join(', ') : none, sub: '' }
    ];
    const where = Views['privacy-stored'] ? `<p class="saved-where"><a href="#/privacy-stored">${escapeHtml(t('set.saved.where'))}</a></p>` : '';
    return `<div class="saved-now" data-saved-now>
      <h4 class="eyebrow" id="saved-now-title">${escapeHtml(t('set.saved.title'))}</h4>
      <dl class="saved-rows" aria-labelledby="saved-now-title">${rows.map(r => `<div class="saved-row" data-saved="${r.id}">
        <dt>${escapeHtml(t('set.saved.' + r.id))}</dt>
        <dd><b>${escapeHtml(r.v)}</b>${r.sub ? `<span>${escapeHtml(r.sub)}</span>` : ''}</dd></div>`).join('')}</dl>
      ${where}
    </div>`;
  },

  privacy() {
    const pages = Views['bill-preview'] ? PrivacyNav.pages.filter(pg => Views[pg.route]) : [];
    const list = pages.length ? `<ol class="set-pv">${pages.map((pg, i) => `<li><a href="#/${pg.route}"><span class="set-pv-n">${i + 1}</span><span>${escapeHtml(t(pg.key))}</span></a></li>`).join('')}</ol>` : '';
    return `<section class="card set-card stack">
      <div><h3>${escapeHtml(t('set.privacy.title'))}</h3>
      <p>${escapeHtml(t(pages.length ? 'set.privacy.lead' : 'set.privacy.text'))}</p></div>
      ${list}
    </section>`;
  },

  about() {
    return `<section class="card set-card stack">
      <div><h3>${escapeHtml(t('set.about.title'))}</h3>
      <p>${escapeHtml(appLabel())}</p>
      <p class="small muted">${escapeHtml(t('set.about.notAffiliated'))}</p></div>
    </section>`;
  },

  /** Something besides bills that Erase data removes: a language or Explain chosen, or the first-visit tips seen (#157). */
  hasSettings() { return ['lang', 'detailLevel', 'tourSeen'].some(k => lsGet(k, null) != null); },

  wire(root) {
    $$('[data-set-lang]', root).forEach(b => b.addEventListener('click', () => setLang(b.getAttribute('data-set-lang'))));
    UI.wireLevelSwitch($('#set-level-btn', root));
    const on = (action, fn) => { const b = $('[data-action="' + action + '"]', root); if (b) b.addEventListener('click', fn); };
    on('samples', () => UI.loadSamples());
    on('import', () => UI.openImport());
    on('clear', () => { SettingsView._confirm = true; UI.renderView(); const y = $('[data-action="clear-yes"]'); if (y) y.focus(); });
    on('clear-no', () => { SettingsView._confirm = false; UI.renderView(); });
    on('clear-yes', () => SettingsView.clearAll());
  },

  /** Every place that stores data: IndexedDB + localStorage (DB.clearAll) and in-memory state. Reports success only
   * once the database is gone: while another tab blocks the delete, says to close it and keeps showing the bills. */
  clearAll() {
    SettingsView._confirm = false;
    UI.renderView();
    // The settings as saved (null: never chosen), so a delete that fails can put back exactly these.
    const saved = { lang: lsGet('lang', null), detailLevel: lsGet('detailLevel', null), tourSeen: lsGet('tourSeen', null) };
    DB.clearAll(() => {
      SettingsView._waiting = true;
      UI.renderView();
      UI.toast(t('set.data.waiting'), 'warn', 9000);
    }).then(deleted => {
      SettingsView._waiting = false;
      if (deleted) { SettingsView.showCleared('set.data.cleared', 'ok'); return; }
      // The bills are still in IndexedDB, but localStorage was emptied before the delete: put this page's
      // bills and settings back there, so a reload shows what the message says is still stored.
      SettingsView.restoreLocal(saved);
      UI.renderView();
      UI.toast(t('set.data.clearFailed'), 'warn', 9000);
    });
  },

  /**
   * localStorage as it was before an Erase data that then failed: bills, source, salt, the language and level
   * only if they had been saved (one never chosen stays unsaved, so the first-visit language still applies), and the
   * first-visit tips already seen (#157), unless the tips saved them again while the delete waited.
   */
  restoreLocal(saved) {
    lsSet('bills', State.bills);
    lsSet('source', State.source);
    lsSet('salt', State.salt || null);
    // The values in use (one may have been changed while the delete waited), if they were saved or changed since.
    if ((saved && saved.lang != null) || State.lang !== browserLang()) lsSet('lang', State.lang);
    if ((saved && saved.detailLevel != null) || State.detailLevel !== 'simple') lsSet('detailLevel', State.detailLevel);
    if (saved && saved.tourSeen != null && lsGet('tourSeen', null) == null) lsSet('tourSeen', saved.tourSeen);
  },

  /** True while this page still shows anything Erase data resets: bills, or a level other than Simple (the language stays). */
  hasState() {
    return !!(State.bills.length || State.source || State.detailLevel !== 'simple');
  },

  /**
   * Your data was erased in another tab (Bus 'db-deleted', or its localStorage keys removed): show the cleared
   * state once, however many of those signals arrive.
   */
  clearedElsewhere() {
    if (SettingsView.hasState()) { SettingsView.showCleared('set.data.clearedElsewhere', 'info'); return; }
    UI._gen++;   // nothing to show, but a load or import started before the delete must still not save
  },

  /**
   * In-memory state back to a fresh start, once the data was erased in this tab or in another one.
   * The language in use stays on screen, in memory only (the saved one is gone), so the page doesn't switch under
   * the message; the next visit opens in the browser's language (Q23, revised 2026-11-20).
   */
  showCleared(msgKey, tone) {
    UI._gen++;                                     // loads and imports started before this must not save
    const ask = $('#ask');
    if (ask && ask.open) ask.close();              // a question about bills that are gone
    State.bills = [];
    State.source = null;
    State.salt = null;
    State.billOverrides = {};
    if (typeof ImportView !== 'undefined') ImportView.drafts = [];   // PDFs read but not saved (they hold the account number in memory)
    State.detailLevel = 'simple';
    SettingsView._confirm = false;
    UI._open = {};
    if (typeof Tour !== 'undefined') Tour.reset();   // the tips start afresh with the render, as on a first visit (#157)
    UI.render();
    UI.toast(t(msgKey), tone);
  }
};
