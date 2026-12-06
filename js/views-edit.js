/* EnergíaPR — views-edit.js: edit a saved bill (#79, DESIGN.md §4 and §5.1).
 * Opened from the Edit button by a month in Home's bills table: #/edit?bill=<bill id>, not a tab.
 * The bill as read is never changed. Save keeps only the fields that differ from it, in State.billOverrides
 * (Calc.diffEdits / Calc.applyEdits), and every page reads the bill with them applied. Reset to original
 * drops them. Period start and end are locked: they tell the bill apart. Delete this bill lives here too.
 * Reuses the review page's card (ImportView.card with { edit }), so both pages edit a bill the same way.
 */
'use strict';

registerView('edit', {
  tab: false,
  bottomBar: false,    // phones: the pinned Save changes / Cancel bar takes the bottom bar's place, as on the review page (#213)
  render() { return EditView.render(); },
  after(A, root) { EditView.wire(root); }
});

const EditView = {
  d: null,   // the bill being edited: { key, bill (with the saved edits applied), warnings, id }

  /** The stored bill behind the address, only for the user's own bills. */
  stored() {
    const id = UI.param('bill');
    return State.source === 'user' && id ? State.bills.find(b => b.id === id) || null : null;
  },

  /** The later bill that corrects this one (Calc.correctedBy), or null: its kWh and charges are locked. */
  corrector(orig) { return Calc.correctedBy(State.bills)[orig.id] || null; },

  /** The saved edits that show: on a corrected bill, not those to its kWh and charges. */
  saved(orig) { return Calc.liveEdits(State.billOverrides[orig.id], EditView.corrector(orig)); },

  /** The edits the draft makes, as Save would store them. */
  edits(orig, d) { return Calc.liveEdits(Calc.diffEdits(orig, ImportView.finish(d)), EditView.corrector(orig)); },

  /** Starts (or keeps) the draft for the bill in the address. A different bill, or none yet: a fresh copy. */
  draft(orig) {
    if (!EditView.d || EditView.d.id !== orig.id) {
      const ov = EditView.saved(orig);
      const shown = Calc.applyEdits(orig, ov);
      const bill = JSON.parse(JSON.stringify(shown));
      delete bill.edited;
      EditView.d = { key: 'e', id: orig.id, bill, warnings: EditView.parseWarnings(orig, ov) };
    }
    return EditView.d;
  },

  /** The parser's notes still worth showing: those a saved edit hasn't answered. Adds-up is shown by its chip. */
  parseWarnings(orig, ov) {
    const answered = new Set();
    Object.keys(ov || {}).forEach(p => (ImportView.FIELD_WARNINGS[p] || []).forEach(w => answered.add(w)));
    return (orig.warnings || []).filter(w => String(w).indexOf('parse:') === 0 && !answered.has(w));
  },

  render() {
    const orig = EditView.stored();
    if (!orig) {
      EditView.d = null;
      return `<section class="card empty">
        <h2 class="empty-title">${escapeHtml(t('edit.none.title'))}</h2>
        <p class="muted">${escapeHtml(t('edit.none.text'))}</p>
        <div class="btn-row"><a class="btn" href="#/home">${escapeHtml(t('edit.back'))}</a></div></section>`;
    }
    const d = EditView.draft(orig);
    const n = Calc.countEdits(orig, EditView.edits(orig, d));
    const by = EditView.corrector(orig);
    const top = n ? `<div class="edit-strip"><span>${escapeHtml(t('edit.changed', { n }))}</span>
        <button type="button" class="btn compact" data-action="reset">${UI.icon('undo')}${escapeHtml(t('edit.reset'))}</button></div>` : '';
    return `<a class="back-link" href="#/home">${UI.icon('arrow')}${escapeHtml(t('edit.back'))}</a>
      <h2 class="settings-title">${escapeHtml(t('edit.title'))}</h2>
      <div class="imp">${ImportView.card(d, 0, { edit: { orig, changed: n > 0, top, correctedBy: by ? EditView.month(by) : null } })}</div>
      <div class="imp-actions">
        <div class="btn-row">
          <button type="button" class="btn primary" data-action="edit-save">${escapeHtml(t('edit.save'))}</button>
          <button type="button" class="btn" data-action="edit-cancel">${escapeHtml(t('edit.cancel'))}</button>
        </div>
      </div>`;
  },

  month(orig) { return Fmt.monthYearLong(orig.period.end.slice(0, 7)); },

  wire(root) {
    if (!EditView.d) return;
    ImportView.wire(root, [EditView.d]);
    const on = (action, fn) => { const b = $('[data-action="' + action + '"]', root); if (b) b.addEventListener('click', fn); };
    on('edit-save', () => EditView.save());
    on('edit-cancel', () => { EditView.d = null; UI.go('home'); });
    on('reset', () => EditView.reset());
    on('delete', () => EditView.remove());
    const back = $('.back-link', root);
    if (back) back.addEventListener('click', () => { EditView.d = null; });
  },

  save() {
    const orig = EditView.stored(), d = EditView.d;
    if (!orig || !d || EditView._busy) return;
    const edited = ImportView.finish(d);
    edited.id = orig.id;   // the dates are locked, so this is the same bill
    if (!Calc.isBill(edited)) { UI.toast(t('import.needFields'), 'warn', 7000); return; }
    const live = Calc.liveEdits(Calc.diffEdits(orig, edited), EditView.corrector(orig));
    const ov = Object.assign({}, live);
    // Edits saved earlier to a corrected month's kWh and charges stay stored: they apply again if the correction goes.
    if (EditView.corrector(orig)) {
      const was = State.billOverrides[orig.id] || {};
      Object.keys(was).forEach(p => { if (Calc.lockedByCorrection(p)) ov[p] = was[p]; });
    }
    EditView._busy = true;
    UI.saveEdits(orig.id, ov).then(ok => {
      EditView._busy = false;
      if (!ok) return;
      UI.toast(t(Object.keys(live).length ? 'edit.saved' : 'edit.savedNone', { month: EditView.month(orig) }), 'ok');
      EditView.d = null;
      UI.go('home');
    }, () => { EditView._busy = false; });
  },

  /** Back to the bill as read: asks first, then drops the stored edits and any typed but not saved. */
  reset() {
    const orig = EditView.stored(), d = EditView.d;
    if (!orig || !d) return;
    const n = Calc.countEdits(orig, EditView.edits(orig, d));
    UI.ask({ text: t('edit.reset.ask', { month: EditView.month(orig), n }), yes: t('edit.reset.yes'), no: t('edit.reset.no') }).then(yes => {
      if (!yes) return;
      const done = State.billOverrides[orig.id] ? UI.saveEdits(orig.id, null) : Promise.resolve(true);
      done.then(ok => {
        if (!ok) return;
        EditView.d = null;
        UI.toast(t('edit.reset.done', { month: EditView.month(orig) }), 'ok');
        UI.renderView();
      });
    });
  },

  /** "Delete this bill": the same question and rules as before (#50), from the editor. */
  remove() {
    const orig = EditView.stored();
    if (!orig) return;
    const row = Calc.rows(State.bills).find(r => r.id === orig.id);
    if (!row) return;
    // The question is worked out when it shows, from the bills then: an import queued ahead may change them (#50).
    const text = () => {
      const rows = Calc.rows(State.bills);
      return HomeView.deleteQuestion(rows, rows.find(x => x.id === row.id) || row);
    };
    UI.removeBill(orig.id, { month: Fmt.monthYearLong(row.ym), text }).then(ok => {
      if (!ok) return;
      EditView.d = null;
      if (State.bills.length) UI.go('home');
    });
  }
};
