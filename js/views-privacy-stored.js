/* EnergíaPR — views-privacy-stored.js: privacy page 3, "Where is the data stored?" (DESIGN.md §5.8).
 * #/privacy-stored, not a tab. A flat diagram of the eight pieces between the internet and this site's storage (drawn
 * here as SVG, so its labels go through t()), redrawn top to bottom on phones. Pointing at a piece fills the panel
 * beside it; moving off the picture clears the highlight and keeps the panel. On phones the panel is a bottom sheet
 * opened by a tap. Then a table of where data goes, where to check it in the browser, and how to erase it.
 * Explain is always on here (detailLocked).
 */
'use strict';

registerView('privacy-stored', {
  tab: false,
  needsData: false,
  detailLocked: true,
  render() { return PrivacyStored.render(); },
  after(A, root) { PrivacyNav.settle(); PrivacyStored.wire(root); }
});

const PrivacyStored = {
  sel: '1',          // the piece in the panel
  hot: '',           // the piece highlighted in the picture ('' after moving off it)
  sheetOpen: false,  // phones: the panel is a bottom sheet, opened by a tap
  ORDER: ['2', '4', '6', '1', '3', '5', '7', '8'],   // containers first, so the pieces inside sit on top for pointing

  render() {
    const P = PrivacyStored;
    return `${PrivacyNav.top(3, `<p class="bp-intro">${escapeHtml(t('ps.intro'))}</p>`)}
      <section class="pu-sec">
        <div><h3 class="pu-h">${escapeHtml(t('ps.pic.title'))}</h3>
          <p class="pu-sub"><span class="pv-desk">${escapeHtml(t('ps.pic.sub'))}</span><span class="pv-phone">${escapeHtml(t('ps.pic.sub.phone'))}</span></p></div>
        <div class="ps-layout">
          <div class="card ps-pic">
            ${P.picture('desk')}
            ${P.picture('phone')}
          </div>
          <aside class="card ps-panel" id="ps-panel" aria-live="polite">${P.panel()}</aside>
        </div>
      </section>
      <section class="pu-sec">
        <div><h3 class="pu-h">${escapeHtml(t('ps.goes.title'))}</h3><p class="pu-sub">${escapeHtml(t('ps.goes.sub'))}</p></div>
        <div class="table-card ps-table"><table>
          <thead><tr><th>${escapeHtml(t('ps.goes.when'))}</th><th>${escapeHtml(t('ps.goes.where'))}</th></tr></thead>
          <tbody>${['add', 'look', 'setting', 'close', 'clear'].map(k => `<tr><td>${escapeHtml(t('ps.goes.' + k))}</td><td>${P.rich('ps.goes.' + k + '.where')}</td></tr>`).join('')}</tbody>
        </table></div>
        <p class="flag tone-ok ps-net">${UI.icon('ok')}<span>${P.rich('ps.net')}</span></p>
      </section>
      <section class="pu-sec">
        <div><h3 class="pu-h">${escapeHtml(t('ps.check.title'))}</h3><p class="pu-sub">${escapeHtml(t('ps.check.sub'))}</p>
          <p class="pu-sub pv-phone ps-computer">${escapeHtml(t('ps.check.phone'))}</p></div>
        <div class="ps-check">
          <ol class="ps-steps">${[1, 2, 3, 4, 5].map(n => `<li>${P.rich('ps.check.' + n)}</li>`).join('')}</ol>
          ${P.devtools()}
        </div>
      </section>
      <section class="pu-sec">
        <h3 class="pu-h">${escapeHtml(t('ps.erase.title'))}</h3>
        <div class="ps-erase">${['clear', 'browser'].map(k => `<div class="pu-tile"><b>${escapeHtml(t('ps.erase.' + k + '.title'))}</b><span>${P.rich('ps.erase.' + k + '.text')}</span></div>`).join('')}</div>
      </section>
      ${PrivacyNav.bar(3)}`;
  },

  /** A string with the picture's numbers as [n], **bold** and `keys`: escaped, then dressed. */
  rich(key) {
    return escapeHtml(t(key))
      .replace(/\[(\d)\]/g, (m, n) => `<span class="ps-n" aria-label="${escapeAttr(t('ps.pieceN', { n }))}">${n}</span>`)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/`(.+?)`/g, '<code class="key">$1</code>');
  },

  /* ---------- The picture ---------- */
  /** The diagram for one layout ('desk': 960 × 760, side by side; 'phone': 358 wide, top to bottom), with a button over each piece. */
  picture(kind) {
    const P = PrivacyStored, d = P.draw(kind);
    const hits = P.ORDER.map(n => {
      const r = d.hits[n];
      const pct = v => (v * 100).toFixed(3) + '%';
      return `<button type="button" class="ps-hit${n === P.hot ? ' is-hot' : ''}" data-piece="${n}" aria-label="${escapeAttr(n + ' · ' + t('ps.p' + n + '.name'))}"
        style="left:${pct(r[0] / d.W)};top:${pct(r[1] / d.H)};width:${pct(r[2] / d.W)};height:${pct(r[3] / d.H)}"></button>`;
    }).join('');
    return `<div class="ps-draw is-${kind}" id="ps-draw-${kind}" style="max-width:${d.W}px">
        <svg viewBox="0 0 ${d.W} ${d.H}" role="img" aria-label="${escapeAttr(t('ps.pic.label'))}" focusable="false">${d.svg}</svg>${hits}</div>`;
  },

  /** Draws the diagram; returns { W, H, svg, hits: { n: [x, y, w, h] } }. Mirrors the agreed design (Privacy pages final). */
  draw(kind) {
    const out = [], hits = {};
    const L = k => escapeHtml(t('ps.d.' + k));
    const C = { ink: 'var(--ink)', ink2: 'var(--ink-2)', muted: 'var(--muted)', acc: 'var(--accent)', ok: 'var(--ok-dot)', okbg: 'var(--ok-bg)', red: 'var(--bad-ink)', bg: 'var(--bg)', on: 'var(--on-dark)' };
    const text = (x, y, s, size, color, anchor, mono, weight) => out.push(`<text x="${x}" y="${y}" text-anchor="${anchor || 'start'}" class="${mono ? 'ps-mono' : 'ps-sans'}" style="font-size:${size}px;font-weight:${weight || 400};fill:${color}">${s}</text>`);
    const num = (cx, cy, n) => { out.push(`<circle cx="${cx}" cy="${cy}" r="12" style="fill:${C.acc}"/>`); text(cx, cy + 4.5, n, 13, C.on, 'middle', true, 700); };
    const label = (x, y, n, name) => { num(x + 12, y + 12, n); text(x + 34, y + 18, name, 16, C.ink, 'start', false, 800); };
    const box = (x, y, w, h, opts) => { const o = opts || {}; out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx || 10}" style="fill:${o.fill || C.bg};stroke:${o.stroke || C.ink};stroke-width:1.5"${o.dash ? ' stroke-dasharray="6 4"' : ''}/>`); };
    const pdf = (x, y, w, h) => { const c = 16; out.push(`<path d="M${x},${y} H${x + w - c} L${x + w},${y + c} V${y + h} H${x} Z" style="fill:${C.bg};stroke:${C.ink};stroke-width:1.5"/><path d="M${x + w - c},${y} V${y + c} H${x + w}" style="fill:none;stroke:${C.ink};stroke-width:1.5"/>`); };
    const lock = (x, y) => out.push(`<g transform="translate(${x},${y})" style="fill:none;stroke:${C.ok};stroke-width:2"><rect x="0" y="0" width="12" height="9" rx="1.5"/><path d="M2.5 0V-3a3.5 3.5 0 0 1 7 0V0"/></g>`);
    const dbGlyph = (ix, iy) => out.push(`<g style="fill:none;stroke:${C.muted};stroke-width:1.5"><ellipse cx="${ix + 8}" cy="${iy + 3}" rx="8" ry="3"/><path d="M${ix},${iy + 3} V${iy + 15} A8,3 0 0 0 ${ix + 16},${iy + 15} V${iy + 3}"/><path d="M${ix},${iy + 9} A8,3 0 0 0 ${ix + 16},${iy + 9}"/></g>`);
    const arrow = (x1, y1, x2, y2, dash) => {
      const a = Math.atan2(y2 - y1, x2 - x1), len = 12, wd = 6;
      const bx = x2 - len * Math.cos(a), by = y2 - len * Math.sin(a);
      const lx = bx + wd * Math.sin(a), ly = by - wd * Math.cos(a), rx = bx - wd * Math.sin(a), ry = by + wd * Math.cos(a);
      const end = dash ? [x2, y2] : [bx, by];
      out.push(`<line x1="${x1}" y1="${y1}" x2="${end[0].toFixed(1)}" y2="${end[1].toFixed(1)}" style="stroke:${C.ink};stroke-width:1.6"${dash ? ' stroke-dasharray="6 4"' : ''}/>`);
      out.push(dash
        ? `<polyline points="${lx.toFixed(1)},${ly.toFixed(1)} ${x2},${y2} ${rx.toFixed(1)},${ry.toFixed(1)}" style="fill:none;stroke:${C.ink};stroke-width:1.6"/>`
        : `<polygon points="${lx.toFixed(1)},${ly.toFixed(1)} ${x2},${y2} ${rx.toFixed(1)},${ry.toFixed(1)}" style="fill:${C.ink}"/>`);
    };
    const stores = [[7, L('db'), 'IndexedDB', 'utility_bills_db'], [8, L('notepad'), 'localStorage', 'utility-bills.*']];

    if (kind === 'desk') {
      const W = 960, H = 760, P = 24;
      const SW = 300, SH = 72, DX = 24, DY = 160, DW = W - 60, DH = 580;
      const BX = DX + 272, BY = DY + 72, BW = DX + DW - P - BX, BH = DY + DH - P - BY;
      const CX = BX + P, CY = BY + 72, CW = BW - 2 * P, CH = 64;
      const SX = CX + CW / 2 - SW / 2, SY = 36;
      box(SX, SY, SW, SH, { dash: true }); label(SX + P, SY + (SH - 24) / 2, 1, L('github'));
      box(DX, DY, DW, DH); label(DX + P, DY + P, 2, L('device'));
      box(BX, BY, BW, BH, { stroke: C.acc }); label(BX + P, BY + P, 4, L('browser'));
      box(CX, CY, CW, CH, { rx: 6 }); label(CX + P, CY + (CH - 24) / 2, 5, L('site'));
      const PW = 200, PH = 96, PX = DX + P, PY = CY + CH / 2 - PH / 2;
      pdf(PX, PY, PW, PH); label(PX + P, PY + (PH - 24) / 2, 3, L('pdf'));
      const mid5 = CY + CH / 2;
      arrow(PX + PW, mid5, CX - 2, mid5);
      text(PX + PW / 2, PY + PH + 24, L('readOnce'), 12, C.muted, 'middle');
      text(PX + PW / 2, PY + PH + 42, L('discarded'), 12, C.red, 'middle', false, 700);
      const ax = CX + CW / 2;
      arrow(ax, SY + SH, ax, CY - 2); text(ax + 12, (SY + SH + DY) / 2 + 5, L('appFiles'), 12, C.muted);
      const GX = CX, GY = CY + CH + 56, GW = CW, GH = BY + BH - P - GY;
      box(GX, GY, GW, GH, { rx: 6, fill: C.okbg, stroke: C.ok }); label(GX + P, GY + P, 6, L('storage')); lock(GX + GW - P - 12, GY + P + 8);
      arrow(GX + GW / 2, CY + CH, GX + GW / 2, GY - 2, true); text(GX + GW / 2 + 12, (CY + CH + GY) / 2 + 5, L('rw'), 12, C.muted);
      Object.assign(hits, { 1: [SX, SY, SW, SH], 2: [DX, DY, DW, DH], 4: [BX, BY, BW, BH], 3: [PX, PY, PW, PH], 5: [CX, CY, CW, CH], 6: [GX, GY, GW, GH] });
      const cw = (GW - 3 * P) / 2, cy0 = GY + 68, ch = GY + GH - P - cy0;
      stores.forEach((s, i) => {
        const x = GX + P + i * (cw + P), cx = x + cw / 2, top = cy0 + 24 + (ch - 24 - 12 - 76) / 2;
        box(x, cy0, cw, ch); dbGlyph(x + cw - P - 16, cy0 + P); hits[s[0]] = [x, cy0, cw, ch];
        num(cx, top + 12, s[0]); text(cx, top + 46, s[1], 16, C.ink, 'middle', false, 800);
        text(cx, top + 66, s[2], 12, C.muted, 'middle', true); text(cx, top + 84, s[3], 12, C.muted, 'middle', true);
      });
      return { W, H, svg: out.join(''), hits };
    }
    // phone: the same pieces, stacked so the picture is drawn 1:1 at 358 px wide
    const W = 358;
    const GHX = 70, GHY = 4, GHW = 218, GHH = 56, DX = 0, DY = 112, DW = W;
    const PX = 16, PY = DY + 56, PW = 132, PH = 64, BX = 16, BY = PY + PH + 48, BW = W - 32;
    const CX = BX + 16, CY = BY + 56, CW = BW - 32, CH = 52, GX = CX, GY = CY + CH + 44, GW = CW;
    const cw = (GW - 36) / 2, cy0 = GY + 56, ch = 112, GHt = cy0 + ch + 12 - GY, BH = GY + GHt + 16 - BY, DH = BY + BH + 16 - DY, H = DY + DH + 2;
    box(GHX, GHY, GHW, GHH, { dash: true }); label(GHX + 16, GHY + (GHH - 24) / 2, 1, L('github'));
    box(DX + 1, DY, DW - 2, DH); label(DX + 16, DY + 16, 2, L('device'));
    pdf(PX, PY, PW, PH); label(PX + 14, PY + (PH - 24) / 2, 3, L('pdf'));
    text(PX + PW + 14, PY + 26, L('readOnce'), 12, C.muted); text(PX + PW + 14, PY + 44, L('discarded'), 12, C.red, 'start', false, 700);
    box(BX, BY, BW, BH, { stroke: C.acc }); label(PX + PW / 2 + 22, BY + 16, 4, L('browser'));   // starts right of the PDF's arrow
    box(CX, CY, CW, CH, { rx: 6 }); label(CX + 16, CY + (CH - 24) / 2, 5, L('site'));
    const ax = CX + CW - 28;
    arrow(ax, GHY + GHH, ax, CY - 2); text(ax - 8, GHY + GHH + 30, L('appFiles'), 12, C.muted, 'end');
    arrow(PX + PW / 2, PY + PH, PX + PW / 2, CY - 2);
    box(GX, GY, GW, GHt, { rx: 6, fill: C.okbg, stroke: C.ok }); label(GX + 14, GY + 14, 6, L('storage.short')); lock(GX + GW - 14 - 12, GY + 14 + 8);
    arrow(GX + GW / 2, CY + CH, GX + GW / 2, GY - 2, true); text(GX + GW / 2 + 10, (CY + CH + GY) / 2 + 5, L('rw'), 12, C.muted);
    Object.assign(hits, { 1: [GHX, GHY, GHW, GHH], 2: [DX + 1, DY, DW - 2, DH], 4: [BX, BY, BW, BH], 3: [PX, PY, PW, PH], 5: [CX, CY, CW, CH], 6: [GX, GY, GW, GHt] });
    stores.forEach((s, i) => {
      const x = GX + 12 + i * (cw + 12), cx = x + cw / 2, top = cy0 + 10;
      box(x, cy0, cw, ch); hits[s[0]] = [x, cy0, cw, ch];
      num(cx, top + 12, s[0]); text(cx, top + 44, s[1], 15, C.ink, 'middle', false, 800);
      text(cx, top + 64, s[2], 11, C.muted, 'middle', true); text(cx, top + 80, s[3], 11, C.muted, 'middle', true);
    });
    return { W, H, svg: out.join(''), hits };
  },

  /* ---------- The panel: the piece last pointed at ---------- */
  panel() {
    const P = PrivacyStored, n = P.sel;
    return `<div class="bp-panel-title"><span class="bp-num">${n}</span><h3>${escapeHtml(t('ps.p' + n + '.name'))}</h3></div>
      <p>${escapeHtml(t('ps.p' + n + '.line'))}</p>
      <div class="eyebrow">${escapeHtml(t('ps.means'))}</div>
      <p class="ps-means">${escapeHtml(t('ps.p' + n + '.means'))}</p>
      <div class="bp-step">
        <button type="button" class="bp-zbtn" data-step="-1" aria-label="${escapeAttr(t('ps.prev'))}">‹</button>
        <span class="bp-zpct">${escapeHtml(t('bp.step.pos', { n, total: 8 }))}</span>
        <button type="button" class="bp-zbtn" data-step="1" aria-label="${escapeAttr(t('ps.next'))}">›</button>
        <button type="button" class="bp-link ps-close" data-action="sheet-close">${escapeHtml(t('bp.panel.close'))}</button>
      </div>`;
  },

  /** A drawing of the browser's developer tools on the Application tab, with the example bill as the first record. */
  devtools() {
    const b = BillMap.example.bill, code = BillMap.example.codes.account.slice(0, 8) + '…';
    const rec = `{id: "${b.id}", period: {start: "${b.period.start}", end: "${b.period.end}", …}, kwh: ${b.kwh}, meter: {prev: ${b.meter.prev}, curr: ${b.meter.curr}, readingType: "${b.meter.readingType}"}, charges: {…}, fingerprint: {account: "${code}", …}}`;
    return `<div class="ps-dev" aria-hidden="true">
        <div class="ps-dev-bar"><span>${escapeHtml(t('ps.dev.elements'))}</span><span>${escapeHtml(t('ps.dev.console'))}</span><span>${escapeHtml(t('ps.dev.network'))}</span><b>${escapeHtml(t('ps.dev.application'))}</b><span>${escapeHtml(t('ps.dev.sources'))}</span></div>
        <div class="ps-dev-body">
          <div class="ps-dev-tree"><span>▾ ${escapeHtml(t('ps.dev.storage'))}</span><span class="i1">▸ ${escapeHtml(t('ps.dev.local'))}</span><span class="i1">▾ IndexedDB</span><span class="i2">▾ <span class="on">utility_bills_db</span></span><span class="i3">bills</span><span class="i3">meta</span></div>
          <div class="ps-dev-tree"><span>#&nbsp; ${escapeHtml(t('ps.dev.key'))} · ${escapeHtml(t('ps.dev.value'))}</span><span>0&nbsp; ${escapeHtml(b.id)} &nbsp;${escapeHtml(rec)}</span><span>1&nbsp; bill_2026-08-11 &nbsp;{id: "bill_2026-08-11", period: {…}, …}</span><span>…</span>
            <span class="ps-dev-note">${escapeHtml(t('ps.dev.none'))}</span></div>
        </div>
      </div>`;
  },

  /* ---------- Behaviour ---------- */
  wire(root) {
    const P = PrivacyStored;
    P.hot = ''; P.sheetOpen = false;
    $$('.ps-hit', root).forEach(btn => {
      const n = btn.getAttribute('data-piece');
      PrivacyNav.onHover(btn, () => P.point(n, root));
      btn.addEventListener('focus', () => P.point(n, root));
      btn.addEventListener('click', e => { e.stopPropagation(); P.point(n, root); P.openSheet(true, root); });
    });
    $$('.ps-draw', root).forEach(d => d.addEventListener('mouseleave', () => { P.hot = ''; P.paint(root); }));
    P.wirePanel(root);
  },
  wirePanel(root) {
    const P = PrivacyStored, panel = $('#ps-panel', root);
    if (!panel) return;
    $$('[data-action="sheet-close"]', panel).forEach(b => b.addEventListener('click', () => { P.openSheet(false, root); P.hot = ''; P.paint(root); }));
    $$('[data-step]', panel).forEach(btn => btn.addEventListener('click', () => {
      const n = String(((+P.sel - 1 + +btn.getAttribute('data-step') + 8) % 8) + 1);
      P.point(n, root);
      const again = $(`#ps-panel [data-step="${btn.getAttribute('data-step')}"]`, root);
      if (again) again.focus();
    }));
  },
  /** Pointing at a piece: it lights up and the panel shows it. */
  point(n, root) {
    const P = PrivacyStored;
    P.hot = n;
    if (P.sel !== n) {
      P.sel = n;
      const panel = $('#ps-panel', root);
      if (panel) { panel.innerHTML = P.panel(); P.wirePanel(root); }
    }
    P.paint(root);
  },
  paint(root) {
    const P = PrivacyStored;
    $$('.ps-hit', root).forEach(btn => btn.classList.toggle('is-hot', btn.getAttribute('data-piece') === P.hot));
  },
  openSheet(open, root) {
    const P = PrivacyStored, panel = $('#ps-panel', root);
    P.sheetOpen = !!open;
    if (panel) panel.classList.toggle('is-open', P.sheetOpen);
  }
};
