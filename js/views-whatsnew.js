/* EnergíaPR — views-whatsnew.js: What's new (DESIGN.md §5.5, #153). Opened from the footer link, not a tab.
 * Lists the versions from js/whats-new.js grouped by the day they came out, newest day first (#185): the newest
 * WhatsNew.SHOW versions, plus the rest of the last day (WhatsNew.shown). Each day's heading has its date and how
 * many versions came out that day; under it, each version with its lines tagged New / Improved / Fixed / Removed;
 * the version in use carries a "Current version" tag. On a pull request's
 * branch, the branch's own unversioned entry shows first as "Preview of PR #N". Opening the page marks the
 * version as seen (UI.whatsNewSeen), which clears the footer's dot and the tip card.
 */
'use strict';

registerView('whatsnew', {
  tab: false,
  needsData: false,
  oneLevel: true,      // reads the same at both levels, so it keeps the Simple spacing (#128)
  explain: false,      // nothing to explain here: the header shows no Explain button on this page
  render() {
    const W = WhatsNewView;
    const preview = appPr() ? WhatsNew.preview() : null;
    const n = WhatsNew.shown().length;
    return `<div class="wn">
      <button type="button" class="wn-back" data-action="wn-back">${UI.icon('back')}${escapeHtml(t('wn.back'))}</button>
      <h2 class="wn-title">${escapeHtml(t('tab.whatsnew'))}</h2>
      <p class="wn-sub muted">${escapeHtml(t('wn.sub'))}</p>
      ${preview ? W.preview(preview) : ''}
      ${WhatsNew.days().map(W.day).join('')}
      <div class="wn-note">${UI.flag(escapeHtml(n === 1 ? t('wn.note.one') : t('wn.note', { n })), 'info')}</div>
    </div>`;
  },
  after(A, root) {
    UI.whatsNewSeen();   // the page was read: no dot, no card, until the next release
    $('[data-action="wn-back"]', root).addEventListener('click', () => {
      // Back to the page the link was on; opened straight from an address or another site, Home (never out of the app).
      if (UI._cameFrom) window.history.back(); else UI.go('home');
    });
  }
});

const WhatsNewView = {
  TONE: { new: 'info', improved: 'ok', fixed: 'warn', removed: 'neutral' },
  ICON: { new: 'star', improved: 'up', fixed: 'check', removed: 'minus' },

  /** One tag chip: icon + label, so colour is never the only signal. */
  tag(kind) { return UI.chip(t('wn.tag.' + kind), WhatsNewView.TONE[kind], { icon: WhatsNewView.ICON[kind] }); },

  lines(entry) {
    // Nothing visible: the entry's one line on the behind-the-scenes work, or the general one
    if (!entry.lines.length) return `<p class="wn-quiet muted">${entry.quiet ? WhatsNew.html(entry.quiet) : escapeHtml(t('wn.quiet'))}</p>`;
    return entry.lines.map(l => `<div class="wn-item">${WhatsNewView.tag(l.tag)}<p>${WhatsNew.html(l)}</p></div>`).join('');
  },

  /** One day: its date and count as a heading, then that day's versions, newest first. */
  day(d) {
    const count = d.entries.length === 1 ? t('wn.day.one') : t('wn.day.count', { n: d.entries.length });
    return `<section class="wn-day" aria-label="${escapeAttr(Fmt.dateMDY(d.date))}">
      <h3 class="wn-day-head"><time datetime="${escapeAttr(d.date)}">${escapeHtml(Fmt.dateMDY(d.date))}</time><span class="wn-day-count muted">${escapeHtml(count)}</span></h3>
      ${d.entries.map(WhatsNewView.release).join('')}
    </section>`;
  },

  release(entry) {
    const current = entry.version === appVersion();
    return `<section class="wn-rel" aria-label="${escapeAttr(t('wn.version', { v: entry.version }))}">
      <div class="wn-head">
        <p class="wn-ver">v${escapeHtml(entry.version)}</p>
        ${current ? `<span class="wn-current"><span class="dot" aria-hidden="true"></span>${escapeHtml(t('wn.current'))}</span>` : ''}
      </div>
      <div class="wn-items">${WhatsNewView.lines(entry)}</div>
    </section>`;
  },

  /** The branch's own changes, above the list, titled "Preview of PR #N" in both languages; never on master (tools/check_app.py). */
  preview(entry) {
    const title = t('wn.preview.title', { n: appPr() });
    return `<section class="wn-rel wn-preview" aria-label="${escapeAttr(title)}">
      <div class="wn-head">
        <p class="wn-ver">${escapeHtml(title)}</p>
        ${UI.chip(t('wn.preview.badge'), 'est')}
      </div>
      <div class="wn-items">${WhatsNewView.lines(entry)}</div>
    </section>`;
  }
};
