/* EnergíaPR — tour.js: first-visit tips (#157, DESIGN.md §5.5, VISUAL-DESIGN.md §4).
 * Four short cards, one per header control: Add bills, Explain, the data tag, the gear menu.
 * Shown once, the first time a page shows bills (not the review page). Desktop: a white card under the control,
 * which gets a blue ring. Phones: a sheet at the bottom of the screen, with the phone menu opened for the controls in it.
 * Done, Skip tips, ×, Esc, a click elsewhere or leaving the page end it for good: lsSet('tourDone', true),
 * which Erase data clears with every other utility-bills.* key. */
const Tour = {
  step: -1,          // -1: not showing
  _opened: false,    // the tour opened the phone menu, so it closes it again
  _drawn: '',        // what the card shows now (step, language, data), so a re-render keeps focus
  _from: null,       // focus before the tour, given back when it ends from the card
  STEPS: [
    { id: 'add', sel: '#controls [data-action="import"]' },
    { id: 'explain', sel: '#level-btn' },
    { id: 'tag', sel: '#tag-phone .data-tag, #controls .data-tag' },
    // Phones show the gear menu's rows in the open menu; the ring goes on Settings there
    { id: 'gear', sel: '#gear-btn, .header.is-open #gear-menu a.menu-row' }
  ],

  phone() { return window.matchMedia('(max-width: 760px)').matches; },
  /** The step's control that is on screen (the header renders some controls twice, one for each width). */
  target(s) {
    return $$(s.sel).find(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
  },

  /** Called after every full render (UI.render). Starts the tour the first time bills are on screen. */
  maybeStart() {
    if (Tour.step >= 0 || window.__noTour || lsGet('tourDone', false)) return;
    if (!State.loaded || !State.bills.length || State.view === 'import') return;
    if ($('.wn-tip')) return;   // What's new (#153) is showing: one tip at a time
    Tour._from = document.activeElement;
    Tour.step = 0;
    // Listen from the next tick, so the click that loaded the bills doesn't end the tour it started
    setTimeout(() => { if (Tour.step >= 0) Tour.listen(true); }, 0);
    Tour.show();
  },

  show() {
    if (Tour.phone() && !UI._navOpen) { Tour._opened = true; UI.toggleNav(true); }   // re-renders the header, which calls place()
    Tour.place();
    const next = $('#tour [data-tour="next"]');
    if (next) next.focus({ preventScroll: true });
  },

  /** Draws the card and puts the ring on the step's control. Called again after each header render and on resize. */
  place() {
    if (Tour.step < 0) return;
    let box = $('#tour');
    if (!box) {
      box = document.createElement('div');
      box.id = 'tour';
      document.body.appendChild(box);
    }
    const drawn = [Tour.step, State.lang, State.source].join('|');
    if (Tour._drawn !== drawn || !$('.tour-card', box)) {
      Tour._drawn = drawn;
      box.innerHTML = Tour.html();
      Tour.wire(box);
    }
    const ring = $('.tour-ring', box);
    const card = $('.tour-card', box);
    const phone = Tour.phone();
    card.classList.toggle('is-sheet', phone);
    const el = Tour.target(Tour.STEPS[Tour.step]);
    ring.hidden = !el;
    if (!el) { card.style.left = card.style.top = ''; return; }
    const r = el.getBoundingClientRect();
    const sx = window.scrollX, sy = window.scrollY;
    const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    Object.assign(ring.style, {
      left: r.left + sx + 'px', top: r.top + sy + 'px', width: r.width + 'px', height: r.height + 'px',
      borderRadius: Math.max(radius, 12) + 'px'
    });
    if (phone) { card.style.left = card.style.top = ''; return; }   // the sheet sits at the bottom (CSS)
    if (r.top < 0) window.scrollTo(0, 0);
    const w = card.offsetWidth;
    const vw = document.documentElement.clientWidth;
    const mid = r.left + r.width / 2;
    const left = Math.max(16, Math.min(mid - w / 2, vw - w - 16));
    card.style.left = left + sx + 'px';
    card.style.top = r.bottom + sy + 14 + 'px';
    card.style.setProperty('--ax', (mid - left) + 'px');   // the arrow points at the control
  },

  html() {
    const total = Tour.STEPS.length;
    const i = Tour.step;
    const id = Tour.STEPS[i].id;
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
      if (act === 'next' && Tour.step < Tour.STEPS.length - 1) { Tour.step++; Tour.show(); }
      else if (act === 'back' && Tour.step > 0) { Tour.step--; Tour.show(); }
      else Tour.end(true);   // Done, Skip tips, ×
    }));
  },

  /** Ends the tour for good in this browser. fromCard: ended from the card or Esc, so the menu it opened closes
   *  and focus goes back. A click elsewhere leaves the header alone: re-rendering it would lose that click. */
  end(fromCard) {
    if (Tour.step < 0) return;
    Tour.step = -1;
    Tour._drawn = '';
    lsSet('tourDone', true);
    Tour.listen(false);
    const box = $('#tour');
    if (box) box.remove();
    if (fromCard && Tour._opened && UI._navOpen) { UI.toggleNav(false); $('#nav-toggle').focus(); }
    else if (fromCard && Tour._from && document.contains(Tour._from)) Tour._from.focus();
    Tour._opened = false;
    Tour._from = null;
  },

  listen(on) {
    const f = on ? 'addEventListener' : 'removeEventListener';
    document[f]('click', Tour._click, true);
    document[f]('keydown', Tour._esc, true);   // before the header's own Esc handling (js/init.js)
    window[f]('hashchange', Tour._leave);
    window[f]('resize', Tour._resize);
  },
  _click(e) { if (!e.target.closest('#tour')) Tour.end(false); },
  _esc(e) { if (e.key === 'Escape') { e.stopImmediatePropagation(); Tour.end(true); } },
  _leave() { Tour.end(false); },
  _resize() { Tour.place(); }
};
