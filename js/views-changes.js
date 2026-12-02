/* EnergíaPR — views-changes.js: Latest changes (DESIGN.md §5.5, #153). Opened from the footer link, not a tab.
 * Lists the versions from js/latest-changes.js grouped by the day they came out, newest day first (#185): the versions
 * with something visible, plus the one in use (LatestChanges.listed, #253), the newest LatestChanges.SHOW of them and
 * the rest of the last day (LatestChanges.shown). Each day's heading has its date and how
 * many versions came out that day; under it, each version with its lines tagged New / Improved / Fixed / Removed
 * and its number in a grey pill on the right (#214); the version in use adds a green-dot "Live" tag before the pill.
 * Four scorecards sit above the title (#202): Last update, New, Improved and Fixes. On a pull request's
 * branch, the branch's own unversioned entry shows first as "Preview of PR #N". Opening the page marks the
 * version as seen (UI.changesSeen), which clears the footer's dot.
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
      ${W.cards(LatestChanges.stats())}
      <h2 class="lc-title">${escapeHtml(t('tab.changes'))}<span class="lc-title-count muted">${escapeHtml(n === 1 ? t('lc.day.one') : t('lc.day.count', { n }))}</span></h2>
      ${preview ? W.preview(preview) : ''}
      ${LatestChanges.days().map(W.day).join('')}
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
  ICON: { new: 'sparkles', improved: 'up', fixed: 'wrench', removed: 'trash' },

  /** One tag chip: icon + label, so colour is never the only signal. */
  tag(kind) { return UI.chip(t('lc.tag.' + kind), ChangesView.TONE[kind], { icon: ChangesView.ICON[kind] }); },

  lines(entry) {
    // Nothing visible: the one general line (#247). Only the version in use and a branch's empty preview get here; the others aren't listed (#253)
    if (!entry.lines.length) return `<p class="lc-quiet muted">${escapeHtml(t('lc.quiet'))}</p>`;
    return entry.lines.map(l => `<div class="lc-item">${ChangesView.tag(l.tag)}<p>${LatestChanges.html(l)}</p></div>`).join('');
  },

  /** The scorecards above the title (#202): Last update (the version, "N days ago" under it; the list has the date),
   *  then New, Improved and Fixes (each with its tag's icon) in the versions the list shows, "in the last N days" under
   *  each, N being the dates the list shows. Counted from js/latest-changes.js only. */
  cards(s) {
    if (!s) return '';
    const when = s.daysAgo === 0 ? t('lc.card.today') : s.daysAgo === 1 ? t('lc.card.yesterday') : t('lc.card.daysAgo', { n: s.daysAgo });
    const win = escapeHtml(s.dayCount === 1 ? t('lc.card.window.one') : t('lc.card.window', { n: s.dayCount }));
    const card = (cls, labelHtml, value, sub) => `<div class="lc-card ${cls}">
        <p class="lc-card-label">${labelHtml}</p>
        <p class="lc-card-value">${escapeHtml(value)}</p>
        <p class="lc-card-sub muted">${sub}</p>
      </div>`;
    return `<section class="lc-cards" aria-label="${escapeAttr(t('lc.cards'))}">
      ${card('lc-card-last', UI.icon('clock') + `<span>${escapeHtml(t('lc.card.last'))}</span>`, 'v' + s.latest.version, escapeHtml(when))}
      ${card('lc-card-new', UI.icon(ChangesView.ICON.new) + `<span>${escapeHtml(t('lc.tag.new'))}</span>`, String(s.newCount), win)}
      ${card('lc-card-improved', UI.icon(ChangesView.ICON.improved) + `<span>${escapeHtml(t('lc.tag.improved'))}</span>`, String(s.improvedCount), win)}
      ${card('lc-card-fixes', UI.icon(ChangesView.ICON.fixed) + `<span>${escapeHtml(t('lc.card.fixes'))}</span>`, String(s.fixCount), win)}
    </section>`;
  },

  /** One day: its date and count as a heading, then that day's versions, newest first. */
  day(d) {
    const count = d.entries.length === 1 ? t('lc.day.one') : t('lc.day.count', { n: d.entries.length });
    return `<section class="lc-day" aria-label="${escapeAttr(Fmt.dateMDY(d.date))}">
      <h3 class="lc-day-head"><time datetime="${escapeAttr(d.date)}">${escapeHtml(Fmt.dateMDY(d.date))}</time><span class="lc-day-count muted">${escapeHtml(count)}</span></h3>
      ${d.entries.map(ChangesView.release).join('')}
    </section>`;
  },

  /** One version (#214): its lines, then its number in a grey pill (and Live, when it's the version in use) on the right.
   *  Desktop: the pill sits in its own column, level with the first tag, and every line wraps before it. Phones: it sits
   *  on the first tag's row, on the right, and each line's text runs full width under its tag; a version with only a
   *  behind-the-scenes line keeps that row for the pill (index.html, .lc-rel.is-quiet). */
  release(entry) {
    const current = entry.version === appVersion();
    return `<section class="lc-rel${entry.lines.length ? '' : ' is-quiet'}" aria-label="${escapeAttr(t('lc.version', { v: entry.version }))}">
      <div class="lc-items">${ChangesView.lines(entry)}</div>
      <div class="lc-head">
        ${current ? ChangesView.live() : ''}
        <span class="lc-ver">v${escapeHtml(entry.version)}</span>
      </div>
    </section>`;
  },

  /** The version in use (#214, was a dot with a tooltip in #202): a green dot and "Live", no tooltip. Screen readers
   *  hear "Current version (live)" instead of the bare word. */
  live() {
    return `<span class="lc-live"><span class="dot" aria-hidden="true"></span><span aria-hidden="true">${escapeHtml(t('lc.live'))}</span><span class="sr-only">${escapeHtml(t('lc.currentTip'))}</span></span>`;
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
