/* EnergíaPR — views-import.js: the review page for bills read from PDFs (DESIGN.md §3.2, Q1).
 * Every parsed bill is shown pre-filled and editable, and nothing is stored until "Add N bills".
 * Drafts live only in memory here (ImportView.drafts); "Erase data" empties them (js/views-settings.js).
 * Opened by the flow (#/import), not a tab. Reuses the visual system (cards, chips, flags, table).
 * The card also serves the editor for saved bills (js/views-edit.js, #79): card(d, i, { edit }) locks the period
 * dates, shows what the bill says under a changed field, and ends with "Delete this bill" instead of "Leave out".
 * Add / Cancel sit in a bar pinned to the bottom with one note on what Add keeps, the same at both levels (#78).
 */
'use strict';

registerView('import', {
  tab: false,
  needsData: false,
  bottomBar: false,    // phones: the pinned Save / Cancel bar takes the bottom bar's place (#213)
  render() {
    const V = ImportView;
    if (!V.drafts.length) return V.empty();
    const n = V.drafts.filter(d => !d.failed).length;
    return `<h2 class="settings-title">${escapeHtml(t('import.title', { n: n || V.drafts.length }))}</h2>
      <p class="muted imp-intro">${escapeHtml(tl('import', 'intro'))}</p>
      <div class="imp">${V.drafts.map((d, i) => V.card(d, i)).join('')}</div>
      <div class="imp-actions">
        <div class="flag tone-info imp-stored">${UI.icon('lock')}<span>${escapeHtml(t('import.storedNote'))}</span></div>
        <div class="btn-row">
          <button type="button" class="btn primary" data-action="save"${n ? '' : ' disabled'}>${escapeHtml(t('import.save', { n }))}</button>
          <button type="button" class="btn" data-action="cancel">${escapeHtml(t('import.cancel'))}</button>
        </div>
      </div>`;
  },
  after(A, root) { ImportView.wire(root); }
});

const ImportView = {
  drafts: [],   // { key, repeatKey, file, pages, bill, warnings: ['parse:…'], failed: null | 'noText' | 'notBill' | 'error' | 'notPdf' }
  _seq: 0,
  _saving: false,   // a Save is running: a second click would queue the same bills again (UI.addBills)

  /**
   * Adds parsed results (from UI.importFiles) and shows the page. A bill already on the page, or picked twice
   * in one go, is dropped and the toast says so (#166): one card per bill, so the title and Add count it once.
   */
  add(list) {
    const seen = new Set(ImportView.drafts.map(d => d.repeatKey).filter(Boolean));
    let added = 0, repeats = 0;
    list.forEach(r => {
      const k = ImportView.repeatKey(r);
      if (k && seen.has(k)) { repeats++; return; }
      if (k) seen.add(k);
      added++;
      ImportView.drafts.push(Object.assign({ key: 'd' + (++ImportView._seq), repeatKey: k }, r));
    });
    if (State.view === 'import') UI.renderView(); else UI.go('import');
    if (repeats) UI.toast(t(added ? 'import.toast.repeats' : 'import.toast.allRepeats', { n: repeats }), 'info', 7000);
  },

  /**
   * Which bill a draft is, as read from its PDF: period, account and content (DESIGN.md §3.3). Worked out once,
   * when the PDF is added, so a figure fixed on the card still matches the same PDF picked again. In memory only.
   */
  repeatKey(r) {
    const b = r.bill;
    if (r.failed || !b || !b.period || !b.period.start || !b.period.end) return null;
    return [b.period.start, b.period.end, (b.account && b.account.number) || '-', Fingerprint.content(b)].join('|');
  },

  empty() {
    return `<section class="card empty">
      <h2 class="empty-title">${escapeHtml(t('import.none.title'))}</h2>
      <p class="muted">${escapeHtml(t('import.none.text'))}</p>
      <div class="btn-row">
        <button type="button" class="btn primary" data-action="import">${escapeHtml(t('import.none.add'))}</button>
        <a class="btn" href="#/home">${escapeHtml(t('import.none.home'))}</a>
      </div></section>`;
  },

  /* ---------- One bill ---------- */
  /** opts.edit (the editor, #79): { orig: the bill as read, top: html under the head (Edited strip) } */
  card(d, i, opts) {
    const b = d.bill;
    const edit = opts && opts.edit;
    const file = edit ? '' : `<span class="muted small">${escapeHtml(t('import.file', { file: d.file }))}${d.pages ? ' · ' + escapeHtml(t('import.pages', { n: d.pages })) : ''}</span>`;
    if (d.failed) {
      return `<section class="card imp-card" data-draft="${d.key}">
        <div class="card-head"><div><h2 class="card-title">${escapeHtml(d.file)}</h2></div></div>
        ${UI.flag(tHtml('import.failed.' + d.failed, { utility: Profile.utility }), 'warn')}
        <div class="btn-row imp-foot"><button type="button" class="btn" data-remove="${d.key}">${escapeHtml(t(d.failed === 'notPdf' ? 'import.removeFile' : 'import.remove'))}</button></div>
      </section>`;
    }
    const title = b.period.end ? t('import.billFor', { month: Fmt.monthYear(b.period.end) }) : t('import.billUnknown');
    const rec = ImportView.reconcile(b);
    const chips = [UI.statusChip({ readingType: b.meter.readingType })];
    chips.push(rec.ok ? UI.chip(t('import.addsUp'), 'ok', { icon: 'ok' }) : UI.chip(t('import.notAddsUp', { sum: Fmt.money(rec.sum) }), 'warn', { icon: 'warn' }));
    if (b.source.billFormat && isDetailed()) chips.push(UI.chip(t('import.format', { format: b.source.billFormat }), 'neutral'));
    if (edit && edit.changed) chips.push(UI.chip(t('edit.mark'), 'neutral', { icon: 'pencil' }));
    // A period already here: say whether Save will skip it or ask first (DESIGN.md §3.3; one account per workspace).
    const have = !edit && b.period.start && State.source === 'user' ? State.bills.find(x => x.id === 'bill_' + b.period.start) : null;
    if (have) {
      const same = have.fingerprint && have.period.end === b.period.end && Fingerprint.content(b) === have.fingerprint.content;
      chips.push(same ? UI.chip(t('import.already'), 'info', { icon: 'info' }) : UI.chip(t('import.differs'), 'warn', { icon: 'warn' }));
    }
    const warns = d.warnings.map(w => UI.flag(escapeHtml(ImportView.warnText(w)), 'warn')).join('');
    const hint = key => isDetailed() ? `<p class="card-sub">${escapeHtml(t(key))}</p>` : '';
    const f = (path, label, type, extra) => ImportView.field(d, path, label, type, extra, edit);
    const lock = edit ? ' readonly aria-readonly="true"' : '';
    // A month a later bill corrected (#79): its kWh and charges come from that correction, so they are locked too.
    const fixed = edit && edit.correctedBy ? lock : '';
    return `<section class="card imp-card" data-draft="${d.key}">
      <div class="card-head"><div><h2 class="card-title">${escapeHtml(title)}</h2>${file}</div><div class="chips">${chips.join('')}</div></div>
      ${edit && edit.top ? edit.top : ''}
      ${warns ? `<div class="flags imp-warns">${warns}</div>` : ''}

      <h3 class="imp-h">${escapeHtml(t('import.sec.period'))}</h3>${hint('import.sec.period.hint')}
      <div class="imp-grid">
        ${f('period.start', t('import.f.start'), 'date', lock)}${f('period.end', t('import.f.end'), 'date', lock)}${f('period.days', t('import.f.days'), 'int')}
        ${f('period.issued', t('import.f.issued'), 'date')}${f('period.due', t('import.f.due'), 'date')}
        ${f('kwh', t('import.f.kwh'), 'int', fixed)}${f('meter.prev', t('import.f.prev'), 'int')}${f('meter.curr', t('import.f.curr'), 'int')}
        ${f('meter.readingType', t('import.f.readingType'), 'reading')}
      </div>
      ${edit ? `<p class="muted small imp-lock-note">${escapeHtml(t('edit.datesLocked'))}</p>` : ''}

      <h3 class="imp-h">${escapeHtml(t('import.sec.charges'))}</h3>${hint('import.sec.charges.hint')}
      ${fixed ? `<p class="muted small imp-lock-note">${escapeHtml(t('edit.correctedLocked', { by: edit.correctedBy }))}</p>` : ''}
      ${ImportView.linesTable(d, edit)}
      <div class="imp-grid imp-grid-2">
        ${f('charges.current', t('import.f.current'), 'money', fixed)}
        <div class="field"><span class="field-label">${escapeHtml(t('import.sum', { sum: Fmt.money(rec.sum) }))}</span>
          ${rec.ok ? UI.chip(t('import.addsUp'), 'ok', { icon: 'ok' }) : UI.chip(t('import.notAddsUp', { sum: Fmt.money(rec.sum) }), 'warn', { icon: 'warn' })}</div>
      </div>

      <h3 class="imp-h">${escapeHtml(t('import.sec.balance'))}</h3>${hint('import.sec.balance.hint')}
      <div class="imp-grid">
        ${f('balance.previous', t('import.f.previous'), 'money')}${f('balance.payments', t('import.f.payments'), 'money')}${f('balance.total', t('import.f.total'), 'money')}
      </div>
      <div class="btn-row imp-foot">${edit
        ? `<button type="button" class="btn danger-outline" data-action="delete">${UI.icon('trash')}${escapeHtml(t('edit.delete'))}</button>`
        : `<button type="button" class="btn" data-remove="${d.key}">${escapeHtml(t('import.remove'))}</button>`}</div>
    </section>`;
  },

  /** One labelled input bound to a path in the draft's bill. In the editor, a changed field says what the bill says. */
  field(d, path, label, type, extra, edit) {
    const v = ImportView.get(d.bill, path);
    const id = 'f-' + d.key + '-' + path.replace(/\./g, '-');
    const locked = extra && extra.indexOf('readonly') >= 0;
    let was = '';
    if (edit && !locked) {
      const o = ImportView.get(edit.orig, path);
      if (JSON.stringify(o == null ? null : o) !== JSON.stringify(v == null ? null : v)) {
        const shown = o == null || o === '' ? '—' : (type === 'reading' ? t('status.' + o) : type === 'money' ? Fmt.money(o) : type === 'date' ? Fmt.date(o) : String(o));
        was = `<span class="field-was">${escapeHtml(t('edit.was', { value: shown }))}</span>`;
      }
    }
    let input;
    if (type === 'reading') {
      const opts = [['actual', t('status.actual')], ['estimated', t('status.estimated')], ['unknown', t('status.unknown')]];
      input = `<select id="${id}" data-d="${d.key}" data-f="${path}" data-t="${type}">${opts.map(o => `<option value="${o[0]}"${v === o[0] ? ' selected' : ''}>${escapeHtml(o[1])}</option>`).join('')}</select>`;
    } else {
      const attrs = type === 'date' ? 'type="date"'
        : type === 'int' ? 'type="number" step="1" inputmode="numeric"' : type === 'rate' ? 'type="number" step="0.000001" inputmode="decimal"'
          : type === 'money' ? 'type="number" step="0.01" inputmode="decimal"' : 'type="text"';
      input = `<input id="${id}" ${attrs} data-d="${d.key}" data-f="${path}" data-t="${type}" value="${escapeAttr(ImportView.str(v, type))}"${extra || ''}>`;
    }
    return `<div class="field${was ? ' is-changed' : ''}${locked ? ' is-locked' : ''}"><label class="field-label" for="${id}">${escapeHtml(label)}${locked ? UI.icon('lock') : ''}</label>${input}${was}</div>`;
  },

  linesTable(d, edit) {
    const b = d.bill, ch = b.charges;
    const fixed = !!(edit && edit.correctedBy);   // a corrected month: the lines are locked, none added or removed
    const changed = path => {
      if (!edit) return false;
      const o = ImportView.get(edit.orig, path), v = ImportView.get(b, path);
      return JSON.stringify(o == null ? null : o) !== JSON.stringify(v == null ? null : v);
    };
    const cell = (path, type) => `<input ${type === 'text' ? 'type="text"' : type === 'rate' ? 'type="number" step="0.000001" inputmode="decimal"' : type === 'int' ? 'type="number" step="1" inputmode="numeric"' : 'type="number" step="0.01" inputmode="decimal"'}
      id="f-${d.key}-${path.replace(/\./g, '-')}" class="cell-${type}${changed(path) ? ' is-changed' : ''}" data-d="${d.key}" data-f="${path}" data-t="${type}" value="${escapeAttr(ImportView.str(ImportView.get(b, path), type))}" aria-label="${escapeAttr(path)}"${fixed ? ' readonly aria-readonly="true"' : ''}>`;
    const rows = [[escapeHtml(t('import.line.customer')), '', '', cell('charges.customer.amount', 'money'), '']];
    rows.push([escapeHtml(t('import.line.tier1')), cell('charges.consumption.kwh', 'int'), cell('charges.consumption.rate', 'rate'), cell('charges.consumption.amount', 'money'), '']);
    if (ch.consumptionAdd) rows.push([escapeHtml(t('import.line.tier2')), cell('charges.consumptionAdd.kwh', 'int'), cell('charges.consumptionAdd.rate', 'rate'), cell('charges.consumptionAdd.amount', 'money'), '']);
    ch.clauses.forEach((c, k) => {
      const p = 'charges.clauses.' + k + '.';
      rows.push([cell(p + 'label', 'text'), cell(p + 'kwh', 'int'), cell(p + 'rate', 'rate'), cell(p + 'amount', 'money'), fixed ? '' :
        `<button type="button" class="icon-btn soft" data-remove-line="${d.key}:${k}" aria-label="${escapeAttr(t('import.line.remove'))}" title="${escapeAttr(t('import.line.remove'))}">×</button>`]);
    });
    const cols = [{ label: t('import.col.line') }, { label: t('import.col.kwh'), num: true }, { label: t('import.col.rate'), num: true }, { label: t('import.col.amount'), num: true }, { label: '' }];
    return `<div class="imp-lines${fixed ? ' is-locked' : ''}">${UI.table(cols, rows)}
      ${fixed ? '' : `<div class="btn-row">
        ${ch.consumptionAdd ? '' : `<button type="button" class="pill-btn" data-add-tier2="${d.key}">${escapeHtml(t('import.line.addTier2'))}</button>`}
        <button type="button" class="pill-btn" data-add-line="${d.key}">${escapeHtml(t('import.line.add'))}</button>
      </div>`}</div>`;
  },

  warnText(w) {
    if (w === 'total') return t('import.warn.total');
    if (String(w).indexOf('line:') === 0) return t('import.warn.line');
    return t('import.warn.' + w);
  },

  /** Input text for a value: money with two decimals, everything else as it is. */
  str(v, type) {
    if (v == null) return '';
    return type === 'money' && typeof v === 'number' ? v.toFixed(2) : String(v);
  },

  /* ---------- Model helpers ---------- */
  get(obj, path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); },
  set(obj, path, value) {
    const ks = path.split('.');
    let o = obj;
    ks.slice(0, -1).forEach(k => { if (o[k] == null) o[k] = {}; o = o[k]; });
    o[ks[ks.length - 1]] = value;
  },
  /** Σ lines vs "Cargos corrientes", with the same tolerance as Calc.reconcile. */
  reconcile(b) {
    let sum = null, ok = false;
    try {
      const ls = Calc.lines(b.charges);
      sum = Calc.round2(Calc.sum(ls.map(l => +l.amount || 0)));
      ok = typeof b.charges.current === 'number' && Math.abs(sum - b.charges.current) <= 0.011 && Calc.reconcile(b).length === 0;
    } catch (e) { /* half-filled draft */ }
    return { sum, ok };
  },

  /* ---------- Events ---------- */
  /** list: the drafts the page shows (the review page's, or the editor's one bill). */
  wire(root, list) {
    const drafts = () => list || ImportView.drafts;
    const byKey = key => drafts().find(d => d.key === key);
    $$('[data-f]', root).forEach(el => el.addEventListener('change', () => {
      const d = byKey(el.getAttribute('data-d'));
      if (!d) return;
      const type = el.getAttribute('data-t'), path = el.getAttribute('data-f');
      let v = el.value;
      if (type === 'int') v = v === '' ? null : parseInt(v, 10);
      else if (type === 'money' || type === 'rate') v = v === '' ? null : parseFloat(v);
      else if (type === 'date') v = v || null;
      if (typeof v === 'number' && !isFinite(v)) v = null;
      ImportView.set(d.bill, path, v);
      ImportView.refresh(d, path);
      ImportView.clearWarnings(d, path, v);
      ImportView.rerender();
    }));
    $$('[data-remove]', root).forEach(el => el.addEventListener('click', () => {
      ImportView.drafts = ImportView.drafts.filter(d => d.key !== el.getAttribute('data-remove'));
      UI.renderView();
    }));
    $$('[data-remove-line]', root).forEach(el => el.addEventListener('click', () => {
      const [key, k] = el.getAttribute('data-remove-line').split(':');
      const d = byKey(key);
      if (d) { d.bill.charges.clauses.splice(+k, 1); ImportView.refresh(d); UI.renderView(); }
    }));
    $$('[data-add-line]', root).forEach(el => el.addEventListener('click', () => {
      const d = byKey(el.getAttribute('data-add-line'));
      if (d) { d.bill.charges.clauses.push({ code: 'OTHER', label: t('import.line.newLabel'), kwh: d.bill.kwh, rate: null, amount: null }); UI.renderView(); }
    }));
    $$('[data-add-tier2]', root).forEach(el => el.addEventListener('click', () => {
      const d = byKey(el.getAttribute('data-add-tier2'));
      if (d) { d.bill.charges.consumptionAdd = { kwh: null, rate: null, amount: null }; UI.renderView(); }
    }));
    const on = (action, fn) => { const b = $('[data-action="' + action + '"]', root); if (b) b.addEventListener('click', fn); };
    on('import', () => UI.openImport());
    on('save', () => ImportView.save());
    on('cancel', () => { ImportView.drafts = []; UI.go('home'); UI.toast(t('import.cancelled'), 'info'); });
  },

  /**
   * Re-renders after an edit without eating what caused it. `change` fires on blur, often from the
   * mousedown on Save or on the next field: re-rendering then would swap the DOM under the pointer
   * (the click is lost) and drop the focus. So wait for the pointer to come up, and for the focus to
   * land, then render and put the focus back on the same field.
   */
  rerender() {
    if (!ImportView._ptr) {
      ImportView._ptr = true;
      const up = () => {
        ImportView._down = false;
        if (ImportView._pending) { ImportView._pending = false; setTimeout(ImportView.rerender, 0); }
      };
      document.addEventListener('pointerdown', () => { ImportView._down = true; }, true);
      document.addEventListener('pointerup', up, true);
      document.addEventListener('pointercancel', up, true);
    }
    if (ImportView._down) { ImportView._pending = true; return; }
    clearTimeout(ImportView._rt);
    ImportView._rt = setTimeout(() => {
      if (State.view !== 'import' && State.view !== 'edit') return;
      const active = document.activeElement;
      const id = active && active.id && $('#main').contains(active) ? active.id : null;
      UI.renderView();
      const el = id ? $('#' + id) : null;
      if (el) el.focus();
    }, 0);
  },

  /** Which parser warnings an edit to a field answers (the user has filled it in). */
  FIELD_WARNINGS: {
    'period.start': ['parse:period', 'parse:days'], 'period.end': ['parse:period', 'parse:days'], 'period.days': ['parse:days'],
    'period.issued': ['parse:issued'], 'period.due': ['parse:due'],
    'kwh': ['parse:kwh', 'parse:meterDelta'], 'meter.prev': ['parse:meter', 'parse:meterDelta'], 'meter.curr': ['parse:meter', 'parse:meterDelta'],
    'meter.readingType': ['parse:readingType', 'parse:readingTypeUnknown'],
    'charges.customer.amount': ['parse:customer'], 'charges.current': ['parse:current'],
    'charges.consumption.kwh': ['parse:consumption'], 'charges.consumption.rate': ['parse:consumption'], 'charges.consumption.amount': ['parse:consumption'],
    'balance.previous': ['parse:balance'], 'balance.payments': ['parse:balance'], 'balance.total': ['parse:total', 'parse:balance']
  },
  /** Drops the warnings a field's edit answers, so neither the card nor the saved bill keeps an outdated one. */
  clearWarnings(d, path, value) {
    const codes = ImportView.FIELD_WARNINGS[path];
    if (!codes || value == null || (path === 'meter.readingType' && value === 'unknown')) return;
    if ((path === 'period.start' || path === 'period.end') && !(d.bill.period.start && d.bill.period.end)) return;
    d.warnings = d.warnings.filter(w => codes.indexOf(w) < 0);
  },

  /** Keeps derived fields consistent after an edit; never touches what the user typed. */
  refresh(d, path) {
    const b = d.bill, ch = b.charges;
    if (path === 'period.start' || path === 'period.end') {
      // LUMA counts the days from the previous reading date to the current one (docs/BILL-FORMATS.md).
      if (b.period.start && b.period.end) b.period.days = ParserLuma.daysBetween(b.period.start, b.period.end);
    }
    if (path && /^charges\.clauses\.\d+\.label$/.test(path)) {
      const c = ImportView.get(b, path.replace(/\.label$/, ''));
      if (c) c.code = ParserLuma.clauseCode(c.label || '');
    }
    const t2 = ch.consumptionAdd && ch.consumptionAdd.amount != null ? ch.consumptionAdd.amount : 0;
    ch.serviceSubtotal = Calc.round2((+ch.customer.amount || 0) + (+ch.consumption.amount || 0) + t2);
    ch.clausesSubtotal = Calc.round2(ch.clauses.reduce((s, c) => s + (+c.amount || 0), 0));
    if (path === 'period.issued') b.source.billFormat = Profile.formatFor(b.period.issued || b.period.end);
  },

  /* ---------- Save ---------- */
  /** A draft's bill as it will be stored: id, days, empty lines dropped, each line's clause code kept (from its label when it has none). */
  finish(d) {
    const b = JSON.parse(JSON.stringify(d.bill));
    b.id = 'bill_' + b.period.start;
    if (b.period.days == null) b.period.days = ParserLuma.daysBetween(b.period.start, b.period.end);
    if (b.charges.consumptionAdd && b.charges.consumptionAdd.amount == null && !b.charges.consumptionAdd.kwh) delete b.charges.consumptionAdd;
    b.charges.clauses = b.charges.clauses.filter(c => c.amount != null || c.rate != null);
    // A line keeps the code it has (the parser's, or refresh's when its label was typed), so an unchanged line never reads as an edit.
    b.charges.clauses.forEach(c => { if (!c.code) c.code = ParserLuma.clauseCode(c.label || ''); });
    b.warnings = d.warnings.slice();   // what the parser couldn't find stays on the record; UI.addBills adds reconciliation
    if (b.balance && b.balance.total == null) b.balance = null;
    return b;
  },

  save() {
    if (ImportView._saving) return;   // a double click: the second run would find them all "already added" and say so
    const ready = ImportView.drafts.filter(d => !d.failed);
    if (ready.some(d => !d.bill.period.start || !d.bill.period.end)) { UI.toast(t('import.needDates'), 'warn', 7000); return; }
    const bills = ready.map(ImportView.finish);
    // Dates are checked above; what else a bill needs is the kWh and "Cargos corrientes" (Calc.isBill).
    const bad = bills.filter(b => !Calc.isBill(b));
    if (bad.length) { UI.toast(t('import.needFields'), 'warn', 7000); return; }
    // UI.addBills says what happened (added, already here, changed) and drops the account number.
    ImportView._saving = true;
    UI.addBills(bills).then(ok => {
      ImportView._saving = false;
      if (!ok) return;
      ImportView.drafts = [];
      UI.go('home');
    }, () => { ImportView._saving = false; });
  }
};
