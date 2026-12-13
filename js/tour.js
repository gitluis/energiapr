/* EnergíaPR — tour.js: first-visit tips (#157, DESIGN.md §5.9, VISUAL-DESIGN.md §4).
 * One card per control. Desktop: Add bills, Explain, the data tag, the gear menu. Phones (#213): Add bills, Explain, the
 * bottom bar with the pages, the gear menu (phones have no data tag). A card shows only when its control can be on screen,
 * so a first visit (the welcome screen, no bills yet) shows the cards that need no bills, and the first time bills are on
 * screen the tour picks up with the rest. A visit that already has bills sees all four at once.
 * Desktop: a white card under the control, which gets a blue ring. Phones: a sheet just above the bottom bar.
 * Only Done, Skip tips, × and Esc close it: clicks elsewhere and other pages leave it open (hidden on the review page).
 * Saved: lsSet('tourSeen', [step ids]). Done saves the cards just shown; Skip tips, × and Esc save them all.
 * Erase data clears it with every other utility-bills.* key and starts the tips afresh (Tour.reset); an Erase data that
 * fails puts it back (SettingsView.restoreLocal). */
const Tour = {
  batch: [],         // the steps this run of the tour shows, in order
  step: -1,          // index in batch; -1: not showing
  _drawn: '',        // what the card shows now (step, language, data), so a re-render keeps focus
  _from: null,       // focus before the tour, given back when it ends
  _ro: null,         // watches the page and the ringed control for size changes while the tour shows
  _watched: null,    // the control it watches now
  _frame: 0,         // a placing already asked for this frame
  STEPS: [
    // The welcome card's Add bills first (the screen a first visit sees), else the header's
    { id: 'add', sel: 'main .empty [data-action="import"], #controls [data-action="import"]' },
    { id: 'explain', sel: '#level-btn', bills: true },
    { id: 'tag', sel: '#controls .data-tag', bills: true, desktop: true },   // phones show no data tag (#213)
    { id: 'pages', sel: '#bottom-bar', phone: true },                        // phones: the pages are in the bottom bar (#213)
    { id: 'gear', sel: '#gear-btn' }
  ],

  phone() { return window.matchMedia('(max-width: 760px)').matches; },
  /** The step's control that is on screen (the header renders some controls twice, one for each width; Add bills is also on the welcome card). */
  target(s) {
    const shown = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    for (const sel of s.sel.split(', ')) {   // in the order listed: the first selector with a control on screen wins
      const el = $$(sel).find(shown);
      if (el) return el;
    }
    return null;
  },
  seen() { const v = lsGet('tourSeen', []); return Array.isArray(v) ? v : []; },

  /** Pages the tour never starts on and hides on, coming back after: the review page and the bill editor (each with its own
   *  pinned Save bar where the phone sheet would go) and the privacy pages, where Explain is locked on (detailLocked), so its
   *  tip would explain a button that can't be switched there. */
  away() {
    const v = Views[State.view];
    return !!v && (v.bottomBar === false || !!v.detailLocked);
  },

  /** Called after every full render (UI.render): keeps a showing card in place, or starts the cards not seen yet
   *  whose controls exist now. */
  maybeStart() {
    if (Tour.step >= 0) { Tour.place(); return; }
    if (window.__noTour || !State.loaded || Tour.away()) return;
    if ($('.wn-tip')) return;   // What's new (#153) is showing: one tip at a time
    const seen = Tour.seen();
    const bills = State.bills.length > 0;
    const phone = Tour.phone();
    Tour.batch = Tour.STEPS.filter(s => !seen.includes(s.id) && (bills || !s.bills) && !(phone ? s.desktop : s.phone));
    if (!Tour.batch.length) return;
    Tour._from = document.activeElement;
    Tour.step = 0;
    Tour.listen(true);
    Tour.show();
  },

  show() {
    const el = Tour.target(Tour.batch[Tour.step]);
    if (el && !Tour.phone()) {
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: 'center' });
    }
    Tour.place();
    // Phones: the sheet covers the lower part of the screen, so a control under it (or above the screen) is scrolled
    // into the space above the sheet. The bottom bar is fixed and sits below the sheet already.
    const card = $('#tour .tour-card');
    if (el && card && Tour.phone() && !el.closest('#bottom-bar')) {
      const r = el.getBoundingClientRect();
      const room = card.getBoundingClientRect().top;
      if (r.top < 0 || r.bottom > room - 12) {
        window.scrollBy(0, r.top + r.height / 2 - room / 2);
        Tour.place();
      }
    }
    const next = $('#tour [data-tour="next"]');
    if (next) next.focus({ preventScroll: true });
  },

  /** Draws the card and puts the ring on the step's control. Called again after each render and on resize. */
  place() {
    if (Tour.step < 0) return;
    let box = $('#tour');
    if (!box) {
      box = document.createElement('div');
      box.id = 'tour';
      document.body.appendChild(box);
    }
    box.hidden = Tour.away();   // the review page, the bill editor and the privacy pages: the tour comes back after them
    const drawn = [Tour.step, State.lang, State.source].join('|');
    if (Tour._drawn !== drawn || !$('.tour-card', box)) {
      Tour._drawn = drawn;
      box.innerHTML = Tour.html();
      Tour.wire(box);
    }
    if (box.hidden) { document.body.classList.remove('tour-sheet'); return; }
    const ring = $('.tour-ring', box);
    const card = $('.tour-card', box);
    const el = Tour.target(Tour.batch[Tour.step]);
    // No control on screen for now (e.g. the window was widened past a phone's on a phone-only step): no ring, and the card waits at the bottom
    const sheet = Tour.phone() || !el;
    card.classList.toggle('is-sheet', sheet);
    ring.hidden = !el;
    if (sheet) card.style.left = card.style.top = '';
    // The page gets room below for the sheet, so nothing on it stays out of reach under the sheet while it's open
    document.body.classList.toggle('tour-sheet', sheet);
    if (sheet) document.body.style.setProperty('--tour-sheet', card.offsetHeight + 'px');
    Tour._watch(el);
    if (!el) return;
    const r = el.getBoundingClientRect();
    // A control in a fixed bar (the phones' bottom bar) stays put as the page scrolls, so its ring is fixed too
    const fixed = !!el.closest('#bottom-bar');
    ring.style.position = fixed ? 'fixed' : '';
    const sx = fixed ? 0 : window.scrollX, sy = fixed ? 0 : window.scrollY;
    const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    Object.assign(ring.style, {
      left: r.left + sx + 'px', top: r.top + sy + 'px', width: r.width + 'px', height: r.height + 'px',
      borderRadius: Math.max(radius, 12) + 'px'
    });
    if (sheet) return;   // the sheet sits at the bottom (CSS)
    const w = card.offsetWidth;
    // Inside the page, not just the window: something beside the app (staging's Edit panel) narrows it
    const vw = Math.min(document.documentElement.clientWidth, document.body.getBoundingClientRect().right);
    const mid = r.left + r.width / 2;
    const left = Math.max(16, Math.min(mid - w / 2, vw - w - 16));
    card.style.left = left + sx + 'px';
    card.style.top = r.bottom + sy + 14 + 'px';
    card.style.setProperty('--ax', (mid - left) + 'px');   // the arrow points at the control
  },

  html() {
    const total = Tour.batch.length;
    const i = Tour.step;
    const id = Tour.batch[i].id;
    const last = i === total - 1;
    // The data tag's card says what the tag says now: example bills or the person's own
    const text = id === 'tag' && State.source !== 'sample' ? 'tour.tag.textYours' : `tour.${id}.text`;
    return `<div class="tour-ring" aria-hidden="true"></div>
      <section class="tour-card" role="dialog" aria-modal="false" aria-labelledby="tour-title" aria-describedby="tour-text">
        <div class="tour-top">
          <span class="tour-count">${escapeHtml(t('tour.count', { i: i + 1, total }))}</span>
          <button type="button" class="icon-btn tour-x" data-tour="close" aria-label="${escapeAttr(t('tour.close'))}" title="${escapeAttr(t('tour.close'))}">${UI.icon('close')}</button>
        </div>
        <h2 class="tour-title" id="tour-title">${escapeHtml(t(`tour.${id}.title`))}</h2>
        <p class="tour-text" id="tour-text">${escapeHtml(t(text))}</p>
        <div class="tour-btns">
          ${last ? '' : `<button type="button" class="tour-skip" data-tour="skip">${escapeHtml(t('tour.skip'))}</button>`}
          <span class="tour-nav">
            ${i ? `<button type="button" class="btn compact" data-tour="back">${escapeHtml(t('tour.back'))}</button>` : ''}
            <button type="button" class="btn compact primary" data-tour="next">${escapeHtml(t(last ? 'tour.done' : 'tour.next'))}</button>
          </span>
        </div>
      </section>`;
  },

  wire(box) {
    $$('[data-tour]', box).forEach(b => b.addEventListener('click', () => {
      const act = b.getAttribute('data-tour');
      if (act === 'next' && Tour.step < Tour.batch.length - 1) { Tour.step++; Tour.show(); }
      else if (act === 'back' && Tour.step > 0) { Tour.step--; Tour.show(); }
      else Tour.end(act === 'next');   // Done saves the cards just shown; Skip tips and × save them all
    }));
  },

  /** Ends this run. done: Done on the last card, so the cards not shown yet (those that need bills, or the other width's)
   *  still come later. Otherwise (Skip tips, ×, Esc) every card is saved as seen. Gives focus back. */
  end(done) {
    if (Tour.step < 0) return;
    const ids = done ? Tour.seen().concat(Tour.batch.map(s => s.id)) : Tour.STEPS.map(s => s.id);
    lsSet('tourSeen', Tour.STEPS.map(s => s.id).filter(id => ids.includes(id)));
    const from = Tour._from;
    Tour.reset();
    if (from && document.contains(from)) from.focus();
    if (done) Tour.maybeStart();   // bills arrived while the tour was showing: their cards follow now
  },

  /** Takes the tour off the screen without saving anything. Erase data (SettingsView.showCleared) calls it before
   *  rendering again, so the next render starts the tips afresh, as on a first visit, instead of carrying on with
   *  cards whose controls (or saved setting) are gone. */
  reset() {
    Tour.step = -1;
    Tour.batch = [];
    Tour._drawn = '';
    Tour.listen(false);
    const box = $('#tour');
    if (box) box.remove();
    document.body.classList.remove('tour-sheet');
    document.body.style.removeProperty('--tour-sheet');
    Tour._from = null;
  },

  listen(on) {
    const f = on ? 'addEventListener' : 'removeEventListener';
    document[f]('keydown', Tour._esc, true);   // before the header's own Esc handling (js/init.js)
    window[f]('resize', Tour._resize);
    // The page can move under the ring without a render or a resize: fonts finishing loading, a late image or chart,
    // something added above the app or beside it. Any change in the page's size, or the control's, places it again.
    if (Tour._ro) { Tour._ro.disconnect(); Tour._ro = null; Tour._watched = null; }
    if (on && window.ResizeObserver) {
      Tour._ro = new ResizeObserver(Tour._resize);
      Tour._ro.observe(document.documentElement);
      Tour._ro.observe(document.body);
    }
    if (on && document.fonts) document.fonts.ready.then(Tour._resize);
  },
  /** Watches the ringed control's own size too (the one after a re-render, when the header draws it again). */
  _watch(el) {
    if (!Tour._ro || Tour._watched === el) return;
    if (Tour._watched) Tour._ro.unobserve(Tour._watched);
    Tour._watched = el;
    if (el) Tour._ro.observe(el);
  },
  _esc(e) {
    const box = $('#tour');
    if (e.key !== 'Escape' || Tour.step < 0 || !box || box.hidden) return;
    if (UI._menuOpen || UI._panelOpen) return;   // Esc closes the gear menu or the Word guide first (js/init.js), not the tips
    e.stopImmediatePropagation();
    Tour.end(false);
  },
  _resize() {   // at most once a frame, however many changes come in
    if (Tour._frame) return;
    Tour._frame = requestAnimationFrame(() => { Tour._frame = 0; Tour.place(); });
  },
};
