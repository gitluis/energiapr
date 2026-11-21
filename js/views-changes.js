/* EnergíaPR — views-changes.js: Latest changes (DESIGN.md §5.5, #153). Opened from the footer link, not a tab.
 * Lists the versions from js/latest-changes.js grouped by the day they came out, newest day first (#185): the newest
 * LatestChanges.SHOW versions, plus the rest of the last day (LatestChanges.shown). Each day's heading has its date and how
 * many versions came out that day; under it, each version with its lines tagged New / Improved / Fixed / Removed;
 * the version in use carries a "Current version" tag. On a pull request's
 * branch, the branch's own unversioned entry shows first as "Preview of PR #N". Opening the page marks the
 * version as seen (UI.changesSeen), which clears the footer's dot and the tip card.
 */
'use strict';

registerView('changes', {
  tab: false,
  needsData: false,
  oneLevel: true,      // reads the same at both levels, so it keeps the Simple spacing (#128)
  explain: false,      // nothing to explain here: the header shows no Explain button on this page
  render() {
    const W = ChangesView;
    const preview = appPr() ? LatestChanges.preview() : null;
    const n = LatestChanges.shown().length;
    return `<div class="lc">
      <button type="button" class="lc-back" data-action="lc-back">${UI.icon('back')}${escapeHtml(t('lc.back'))}</button>
      <h2 class="lc-title">${escapeHtml(t('tab.changes'))}</h2>
      <p class="lc-sub muted">${escapeHtml(t('lc.sub'))}</p>
      ${preview ? W.preview(preview) : ''}
      ${LatestChanges.days().map(W.day).join('')}
      <div class="lc-note">${UI.flag(escapeHtml(n === 1 ? t('lc.note.one') : t('lc.note', { n })), 'info')}</div>
    </div>`;
  },
  after(A, root) {
    UI.changesSeen();   // the page was read: no dot, no card, until the next release
    $('[data-action="lc-back"]', root).addEventListener('click', () => {
      // Back to the page the link was on; opened straight from an address or another site, Home (never out of the app).
      if (UI._cameFrom) window.history.back(); else UI.go('home');
    });
  }
});

const ChangesView = {
  TONE: { new: 'info', improved: 'ok', fixed: 'warn', removed: 'neutral' },
  ICON: { new: 'star', improved: 'up', fixed: 'check', removed: 'minus' },

  /** One tag chip: icon + label, so colour is never the only signal. */
  tag(kind) { return UI.chip(t('lc.tag.' + kind), ChangesView.TONE[kind], { icon: ChangesView.ICON[kind] }); },

  lines(entry) {
    // Nothing visible: the entry's one line on the behind-the-scenes work, or the general one
    if (!entry.lines.length) return `<p class="lc-quiet muted">${entry.quiet ? LatestChanges.html(entry.quiet) : escapeHtml(t('lc.quiet'))}</p>`;
    return entry.lines.map(l => `<div class="lc-item">${ChangesView.tag(l.tag)}<p>${LatestChanges.html(l)}</p></div>`).join('');
  },

  /** One day: its date and count as a heading, then that day's versions, newest first. */
  day(d) {
    const count = d.entries.length === 1 ? t('lc.day.one') : t('lc.day.count', { n: d.entries.length });
    return `<section class="lc-day" aria-label="${escapeAttr(Fmt.dateMDY(d.date))}">
      <h3 class="lc-day-head"><time datetime="${escapeAttr(d.date)}">${escapeHtml(Fmt.dateMDY(d.date))}</time><span class="lc-day-count muted">${escapeHtml(count)}</span></h3>
      ${d.entries.map(ChangesView.release).join('')}
    </section>`;
  },

  release(entry) {
    const current = entry.version === appVersion();
    return `<section class="lc-rel" aria-label="${escapeAttr(t('lc.version', { v: entry.version }))}">
      <div class="lc-head">
        <p class="lc-ver">v${escapeHtml(entry.version)}</p>
        ${current ? `<span class="lc-current"><span class="dot" aria-hidden="true"></span>${escapeHtml(t('lc.current'))}</span>` : ''}
      </div>
      <div class="lc-items">${ChangesView.lines(entry)}</div>
    </section>`;
  },

  /** The branch's own changes, above the list, titled "Preview of PR #N" in both languages; never on master (tools/check_app.py). */
  preview(entry) {
    const title = t('lc.preview.title', { n: appPr() });
    return `<section class="lc-rel lc-preview" aria-label="${escapeAttr(title)}">
      <div class="lc-head">
        <p class="lc-ver">${escapeHtml(title)}</p>
        ${UI.chip(t('lc.preview.badge'), 'est')}
      </div>
      <div class="lc-items">${ChangesView.lines(entry)}</div>
    </section>`;
  }
};
