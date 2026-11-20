/* EnergíaPR — tour.js: first-visit tips (#157, DESIGN.md §5.5, VISUAL-DESIGN.md §4).
 * One card per control: Add bills, Explain, the data tag, the gear menu. A card shows only when its control can be on screen,
 * so a first visit (the welcome screen, no bills yet) shows Add bills and the gear, and the first time bills are on screen
 * the tour picks up with Explain and the data tag. A visit that already has bills sees all four at once.
 * Desktop: a white card under the control, which gets a blue ring. Phones: a sheet at the bottom of the screen, with the
 * phone menu opened for the controls that live in it.
 * Only Done, Skip tips, × and Esc close it: clicks elsewhere and other pages leave it open (hidden on the review page).
 * Saved: lsSet('tourSeen', [step ids]). Done saves the cards just shown; Skip tips, × and Esc save them all.
 * Erase data clears it with every other utility-bills.* key. */
const Tour = {
  batch: [],         // the steps this run of the tour shows, in order
  step: -1,          // index in batch; -1: not showing
  _opened: false,    // the tour opened the phone menu, so it closes it again
  _drawn: '',        // what the card shows now (step, language, data), so a re-render keeps focus
  _from: null,       // focus before the tour, given back when it ends
  STEPS: [
    // The welcome card's Add bills first (the screen a first visit sees), else the header's
    { id: 'add', sel: 'main .empty [data-action="import"], #controls [data-action="import"]' },
    { id: 'explain', sel: '#level-btn', bills: true },
    { id: 'tag', sel: '#tag-phone .data-tag, #controls .data-tag', bills: true },
    // Phones show the gear menu's rows in the open menu; the ring goes on Settings there
    { id: 'gear', sel: '#gear-btn, .header.is-open #gear-menu a.menu-row' }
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

  /** Called after every full render (UI.render): keeps a showing card in place, or starts the cards not seen yet
   *  whose controls exist now. */
  maybeStart() {
    if (Tour.step >= 0) { Tour.place(); return; }
    if (window.__noTour || !State.loaded || State.view === 'import') return;
    if ($('.wn-tip')) return;   // What's new (#153) is showing: one tip at a time
    const seen = Tour.seen();
    const bills = State.bills.length > 0;
    Tour.batch = Tour.STEPS.filter(s => !seen.includes(s.id) && (bills || !s.bills));
    if (!Tour.batch.length) return;
    Tour._from = document.activeElement;
    Tour.step = 0;
    Tour.listen(true);
    Tour.show();
  },

  show() {
    // Phones: a control that isn't on screen is in the menu, so open it for the person
    if (Tour.phone() && !UI._navOpen && !Tour.target(Tour.batch[Tour.step])) { Tour._opened = true; UI.toggleNav(true); }   // re-renders the header, which calls place()
    const el = Tour.target(Tour.batch[Tour.step]);
    if (el && !Tour.phone()) {
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: 'center' });
    }
    Tour.place();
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
    box.hidden = State.view === 'import';   // the review page has its own pinned bar; the tour comes back after it
    const drawn = [Tour.step, State.lang, State.source].join('|');
    if (Tour._drawn !== drawn || !$('.tour-card', box)) {
      Tour._drawn = drawn;
      box.innerHTML = Tour.html();
      Tour.wire(box);
    }
    if (box.hidden) return;
    const ring = $('.tour-ring', box);
    const card = $('.tour-card', box);
    const el = Tour.target(Tour.batch[Tour.step]);
    // No control on screen for now (e.g. the phone menu was closed): no ring, and the card waits at the bottom
    const sheet = Tour.phone() || !el;
    card.classList.toggle('is-sheet', sheet);
    ring.hidden = !el;
    if (sheet) card.style.left = card.style.top = '';
    if (!el) return;
    const r = el.getBoundingClientRect();
    const sx = window.scrollX, sy = window.scrollY;
    const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    Object.assign(ring.style, {
      left: r.left + sx + 'px', top: r.top + sy + 'px', width: r.width + 'px', height: r.height + 'px',
      borderRadius: Math.max(radius, 12) + 'px'
    });
    if (sheet) return;   // the sheet sits at the bottom (CSS)
    const w = card.offsetWidth;
    const vw = document.documentElement.clientWidth;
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

  /** Ends this run. done: Done on the last card, so the cards not shown yet (Explain and the tag, before bills) still
   *  come later. Otherwise (Skip tips, ×, Esc) every card is saved as seen. Closes the menu the tour opened and gives focus back. */
  end(done) {
    if (Tour.step < 0) return;
    const ids = done ? Tour.seen().concat(Tour.batch.map(s => s.id)) : Tour.STEPS.map(s => s.id);
    lsSet('tourSeen', Tour.STEPS.map(s => s.id).filter(id => ids.includes(id)));
    Tour.step = -1;
    Tour.batch = [];
    Tour._drawn = '';
    Tour.listen(false);
    const box = $('#tour');
    if (box) box.remove();
    if (Tour._opened && UI._navOpen) { UI.toggleNav(false); $('#nav-toggle').focus(); }
    else if (Tour._from && document.contains(Tour._from)) Tour._from.focus();
    Tour._opened = false;
    Tour._from = null;
    if (done) Tour.maybeStart();   // bills arrived while the tour was showing: their cards follow now
  },

  listen(on) {
    const f = on ? 'addEventListener' : 'removeEventListener';
    document[f]('keydown', Tour._esc, true);   // before the header's own Esc handling (js/init.js)
    window[f]('resize', Tour._resize);
  },
  _esc(e) {
    const box = $('#tour');
    if (e.key !== 'Escape' || Tour.step < 0 || !box || box.hidden) return;
    e.stopImmediatePropagation();
    Tour.end(false);
  },
  _resize() { Tour.place(); }
};
