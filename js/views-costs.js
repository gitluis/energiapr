/* EnergíaPR — views-costs.js: Costs tab teaser (DESIGN.md §5.4, VISUAL-DESIGN.md §8.4).
 * The full Costs page (#32) replaces this file. Until then the tab shows the latest bill's
 * fuel + purchased power share and a "More on this page soon" card. */
'use strict';

registerView('costs', {
  // What this tab reads from a bill (BillMap ids): Settings → Privacy, page 2 draws only these as Costs' lines and keeps
  // the full page's other uses dashed, as "soon". The full page (#32) drops this list along with the rest of the file.
  reads: ['charges', 'period'],
  render(A) {
    return [CostsView.share(A.latest), CostsView.soon()].join('');
  }
});

const CostsView = {
  /* ---------- 1. Where the latest bill went ---------- */
  share(row) {
    const month = Fmt.monthYear(row.ym);
    const label = escapeAttr(t('costs.teaser.cardLabel', { month }));
    if (!row.charges || !(row.current > 0)) {
      return `<section class="card costs-share" aria-label="${label}">
        <div class="eyebrow">${escapeHtml(t('costs.teaser.eyebrow', { month, total: Fmt.money(row.current || 0) }))}</div>
        <p class="muted">${escapeHtml(t('costs.teaser.none'))}</p>
      </section>`;
    }
    const b = Calc.breakdown(row);
    const rest = Calc.round2(b.total - b.moving);
    const share = v => Math.max(0, v / b.total);
    const seg = (v, cls) => `<span class="${cls}" style="width:${(share(v) * 100).toFixed(2)}%"></span>`;
    const aria = t('costs.moving.barAria', { fuel: Fmt.pct(share(b.groups.fuel)),
      purchased: Fmt.pct(share(b.groups.purchased)), rest: Fmt.pct(share(rest)) });
    const item = (cls, name, amount) => `<li><span class="sw ${cls}" aria-hidden="true"></span><span class="costs-leg-name">${escapeHtml(name)}</span>
      <strong class="fig">${escapeHtml(Fmt.money(amount))}</strong></li>`;
    const explain = isDetailed()
      ? `<div class="costs-explain">
          <p>${tHtml('costs.teaser.detailed.paid', { amount: Fmt.money(b.moving), total: Fmt.money(b.total) })}</p>
          <p>${escapeHtml(t('costs.teaser.detailed.quarterly'))}</p>
        </div>`
      : '';
    return `<section class="card costs-share" aria-label="${label}">
      <div class="costs-share-head">
        <div class="eyebrow">${escapeHtml(t('costs.teaser.eyebrow', { month, total: Fmt.money(b.total) }))}</div>
        <div class="costs-share-fig fig">${escapeHtml(Fmt.pct(b.movingShare))}</div>
        <div class="costs-share-went">${escapeHtml(t('costs.teaser.went'))}</div>
      </div>
      <div class="costs-share-body">
        <div class="costs-bar" role="img" aria-label="${escapeAttr(aria)}">${seg(b.groups.fuel, 'sw-c-fuel')}${seg(b.groups.purchased, 'sw-c-purchased')}${seg(rest, 'sw-c-rest')}</div>
        <ul class="costs-legend">
          ${item('sw-c-fuel', t('costs.group.fuel'), b.groups.fuel)}
          ${item('sw-c-purchased', t('costs.group.purchased'), b.groups.purchased)}
          ${item('sw-c-rest', t('costs.teaser.rest'), rest)}
        </ul>
      </div>
      ${explain}
    </section>`;
  },

  /* ---------- 2. More on this page soon (decorative tiles, hidden from screen readers) ---------- */
  soon() {
    const art = {
      pieces: '<div class="soon-art soon-donut"></div>',
      history: '<div class="soon-art soon-bars"><span></span><span></span><span></span><span></span><span></span><span></span></div>',
      why: '<div class="soon-art soon-lines"><span></span><span></span><span></span><span></span></div>'
    };
    const tiles = ['pieces', 'history', 'why'].map(k => `<li class="soon-tile">
        <div class="soon-pic" aria-hidden="true">${art[k]}</div>
        <div class="soon-text"><span>${escapeHtml(t('costs.teaser.soon.' + k))}</span>${isDetailed()
          ? `<span class="muted">${escapeHtml(t('costs.teaser.soon.' + k + '.more'))}</span>` : ''}</div>
      </li>`).join('');
    return `<section class="card costs-soon" aria-labelledby="costs-soon-title">
      <div class="costs-soon-head"><h2 class="card-title" id="costs-soon-title">${escapeHtml(t('costs.teaser.soon.title'))}</h2>${UI.chip(t('costs.teaser.soon.chip'), 'info')}</div>
      <ul class="soon-tiles">${tiles}</ul>
    </section>`;
  }
};
