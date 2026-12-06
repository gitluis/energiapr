/* EnergíaPR — parser-luma.js
 * LUMA bill text → bill model (docs/DESIGN.md §4), keyed on the printed labels recorded in
 * docs/BILL-FORMATS.md (via Profile). Pure: it takes the lines PdfText extracted (one array of
 * lines per page) and returns { bill, warnings, failed }. No DOM, no State, so
 * tools/check_parser.js runs it in Node.
 *
 * Rules (CLAUDE.md §4): every rate, tier and amount is read from the bill, never from code;
 * an unknown "Cláusula …" line is kept as OTHER, never dropped; the reading type comes from the
 * page-3 marker only; a field the parser can't find becomes a 'parse:<field>' warning and the
 * user fills it in on the review card. Nothing is ever silently "fixed".
 * Privacy (Q24): the customer name, the address and the meter number are never put in the
 * model. The full account number is handed over as account.number for Fingerprint.intake, which
 * turns it into an account key and drops it before anything is stored; the review page keeps it
 * in memory only and never shows it.
 */
'use strict';

const ParserLuma = {
  VERSION: 'luma-1.0',

  /* ---------- Text helpers ---------- */
  /** Accent-stripped, lowercase, single-spaced: what every label regex runs on. */
  norm(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  },
  round2(x) { const s = x < 0 ? -1 : 1; return s * Math.round(Math.abs(x) * 100 + 1e-6) / 100; },

  // Money as printed: $1,234.56 · -$12.00 · ($12.00) · $12.00 CR · 12.00-
  // A sign touches the figure or its $: "Label - $4.00" (a dash) and "$5.00 -$3.00" (two columns) stay apart.
  AMOUNT_RE: /(\(|-|−)?\$?\s*(-|−)?(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})(?!\d)(\)|\s*CR\b|-(?!\s*[$\d(]))?/g,
  RATE_RE: /\$?\s*(\d*\.\d{3,7})(?!\d)/,
  INT_RE: /(\d{1,3}(?:,\d{3})+|\d+)(?![\d.,]\d)/g,   // whole numbers; a decimal's digits are skipped below
  // "<label>  <kWh> kWh x $<rate>  $<amount>" (docs/BILL-FORMATS.md, line pattern)
  LINE_RE: /^(.*?)\s*(\d{1,3}(?:,\d{3})+|\d+)\s*kwh\s*[x×*]\s*\$?\s*(\d*\.\d+)\s*=?\s*\$?\s*(\(?\s*-?\s*\$?\s*[\d,]+\.\d{2}\s*\)?(?:\s*CR)?)/i,

  amountsIn(line) {
    const out = [];
    const re = new RegExp(ParserLuma.AMOUNT_RE.source, 'g');
    let m;
    while ((m = re.exec(line))) {
      const v = parseFloat(m[3].replace(/,/g, '') + '.' + m[4]);
      const neg = !!(m[1] || m[2] || m[5]);
      out.push({ value: neg ? -v : v, index: m.index });
    }
    return out;
  },
  /** First printed amount after the label on the same line (survives two columns merged into one line). */
  amountAfter(line, labelRe) {
    const n = ParserLuma.norm(line);
    const m = labelRe.exec(n);
    if (!m) return null;
    // Map the label's end in the normalised string to the raw line: both keep the same character count
    // except for stripped accents, so searching the raw line from a proportional offset is safe enough.
    const start = Math.floor(m.index + m[0].length);
    const a = ParserLuma.amountsIn(line).find(x => x.index >= start - 2);
    return a ? a.value : null;
  },
  intsIn(s) {
    const out = [];
    const re = new RegExp(ParserLuma.INT_RE.source, 'g');
    let m;
    while ((m = re.exec(s))) {
      const before = m.index ? s[m.index - 1] : '';
      if (/[\d.,]/.test(before)) continue;   // the fraction of a decimal, or the tail of a thousands group
      out.push({ value: parseInt(m[1].replace(/,/g, ''), 10), index: m.index });
    }
    return out;
  },

  /* ---------- Dates ---------- */
  MONTHS: { ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dic: 12, dec: 12 },
  DATE_RE: /(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})(?!\d)|(\d{1,2})[\s/\-.]*(?:de\s+)?([a-záéíóú]{3,10})\.?[\s/\-.,]*(?:de\s+)?((?:19|20)\d{2})(?!\d)|([a-záéíóú]{3,10})\.?\s+(\d{1,2}),?\s+((?:19|20)\d{2})(?!\d)/gi,   // a year is 19xx/20xx, so "1-ago 5000.00" (date, then a reading) is not a date

  iso(y, m, d) {
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    const yy = y < 100 ? 2000 + y : y;
    const dt = new Date(Date.UTC(yy, m - 1, d));
    if (dt.getUTCMonth() !== m - 1) return null;   // Feb 30
    return yy + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  },
  /** Every date on a line. A numeric date carries both readings (mdy, dmy) until the bill decides the order. */
  datesIn(line) {
    const out = [];
    const re = new RegExp(ParserLuma.DATE_RE.source, 'gi');
    let m;
    while ((m = re.exec(line))) {
      if (m[1]) {
        const a = +m[1], b = +m[2], y = +m[3];
        out.push({ mdy: ParserLuma.iso(y, a, b), dmy: ParserLuma.iso(y, b, a), index: m.index });
      } else if (m[4]) {
        const mo = ParserLuma.MONTHS[ParserLuma.norm(m[5]).slice(0, 4)] || ParserLuma.MONTHS[ParserLuma.norm(m[5]).slice(0, 3)];
        if (mo) { const d = ParserLuma.iso(+m[6], mo, +m[4]); out.push({ mdy: d, dmy: d, index: m.index }); }
      } else {
        const mo = ParserLuma.MONTHS[ParserLuma.norm(m[7]).slice(0, 4)] || ParserLuma.MONTHS[ParserLuma.norm(m[7]).slice(0, 3)];
        if (mo) { const d = ParserLuma.iso(+m[9], mo, +m[8]); out.push({ mdy: d, dmy: d, index: m.index }); }
      }
    }
    return out.filter(d => d.mdy || d.dmy);
  },
  daysBetween(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); },
  addDays(iso, n) { return new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); },

  /* ---------- Lines ---------- */
  /** Flattens pages into [{ page, raw, n }] with the normalised text ready. */
  flatten(pages) {
    const out = [];
    (pages || []).forEach((lines, p) => (lines || []).forEach(raw => {
      const s = String(raw).replace(/\s+/g, ' ').trim();
      if (s) out.push({ page: p + 1, raw: s, n: ParserLuma.norm(s) });
    }));
    return out;
  },
  findLine(lines, re, from) { for (let i = from || 0; i < lines.length; i++) if (re.test(lines[i].n)) return i; return -1; },

  /** A charge line → { label, kwh, rate, amount } or null. */
  chargeLine(raw) {
    const m = ParserLuma.LINE_RE.exec(raw);
    if (!m) return null;
    const amt = ParserLuma.amountsIn(m[4]);
    if (!amt.length) return null;
    const label = m[1].replace(/[\s:.\-–]+$/, '').trim();
    return { label, kwh: parseInt(m[2].replace(/,/g, ''), 10), rate: parseFloat(m[3]), amount: amt[0].value };
  },
  clauseCode(label) {
    const n = ParserLuma.norm(label);
    const hit = Profile.clauseCodes.find(c => c.re.test(n));
    return hit ? hit.code : 'OTHER';
  },
  /** A rider line's code: only a "Cláusula …" line gets one from its label; any other line is 'OTHER'. */
  lineCode(label) {
    return Profile.labels.clause.test(ParserLuma.norm(label || '')) ? ParserLuma.clauseCode(label) : 'OTHER';
  },

  /* ---------- Main ---------- */
  /**
   * pages: string[][] (lines per page) · meta: unused (the file name is never kept)
   * → { bill, warnings: ['parse:…'], failed: null | 'noText' | 'notBill' }
   */
  parse(pages, meta) {
    const P = ParserLuma, L = Profile.labels;
    const lines = P.flatten(pages);
    const warnings = [];
    const warn = w => { if (warnings.indexOf(w) < 0) warnings.push(w); };
    const result = { bill: null, warnings, failed: null, pages: (pages || []).length };
    if (!lines.length) { result.failed = 'noText'; return result; }

    /* --- Charge blocks: current charges, and any cancelled / rebilled sections (corrected bills) --- */
    const blocks = { current: P._block(), cancelled: [], rebilled: [] };
    // With the "Detalle de los cargos corrientes" heading, only the lines after it are this period's
    // (a charge-shaped line on pages 1-2 would be counted twice); without it, every charge line is.
    let section = lines.some(ln => L.currentDetail.test(ln.n)) ? null : 'current', reason = null;
    lines.forEach((ln, i) => {
      if (L.currentDetail.test(ln.n)) { section = 'current'; return; }
      if (L.cancelledDetail.test(ln.n)) { section = 'cancelled'; blocks.cancelled.push(P._block(P._datesOf(lines, i))); return; }
      if (L.rebilledDetail.test(ln.n)) { section = 'rebilled'; blocks.rebilled.push(P._block(P._datesOf(lines, i))); return; }
      if (L.reason.test(ln.n)) { reason = ln.raw.replace(/^.*?:\s*/, '').trim() || reason; return; }
      const target = !section ? null : section === 'current' ? blocks.current : blocks[section][blocks[section].length - 1];
      if (!target) return;
      if (L.customer.test(ln.n) && !P.LINE_RE.test(ln.raw)) {
        const a = P.amountAfter(ln.raw, L.customer);
        if (a != null && target.customer == null) target.customer = a;
        return;
      }
      const c = P.chargeLine(ln.raw);
      if (!c) return;
      const n = P.norm(c.label);
      if (L.tier2.test(n)) { if (!target.tier2) target.tier2 = c; }
      else if (L.tier1.test(n)) { if (!target.tier1) target.tier1 = c; }
      else target.clauses.push(Object.assign({ code: P.lineCode(c.label) }, c));
    });
    const cur = blocks.current;
    if (!cur.tier1 && !cur.clauses.length) { result.failed = 'notBill'; return result; }
    if (cur.customer == null) warn('parse:customer');
    if (!cur.tier1) warn('parse:consumption');

    /* --- This period's charges --- */
    const charges = P._charges(cur);
    const curIdx = lines.findIndex(ln => L.current.test(ln.n) && !L.currentDetail.test(ln.n) && P.amountAfter(ln.raw, L.current) != null);
    if (curIdx >= 0) charges.current = P.amountAfter(lines[curIdx].raw, L.current);
    else { charges.current = P.round2(charges.serviceSubtotal + charges.clausesSubtotal); warn('parse:current'); }

    /* --- Dates: decide month/day order once, from every numeric date on the bill --- */
    const allDates = [];
    lines.forEach(ln => P.datesIn(ln.raw).forEach(d => allDates.push(d)));
    const dateNear = (re, span) => {
      for (let i = 0; i < lines.length; i++) {
        const m = re.exec(lines[i].n);
        if (!m) continue;
        // On the label's own line, only a date after the label (the period's dates may come first).
        const own = P.datesIn(lines[i].n).filter(d => d.index >= m.index);
        if (own.length) return own[0];
        for (let k = i + 1; k < Math.min(lines.length, i + 1 + (span || 0)); k++) {
          const ds = P.datesIn(lines[k].raw);
          if (ds.length) return ds[0];
        }
      }
      return null;
    };
    const found = { issued: dateNear(L.issued, 2), due: dateNear(L.due, 2), start: null, end: null };
    const pIdx = lines.findIndex(ln => L.period.test(ln.n) && P.datesIn(ln.raw).length >= 2);
    if (pIdx >= 0) { const ds = P.datesIn(lines[pIdx].raw); found.start = ds[0]; found.end = ds[1]; }
    // Every line that looks like the meter heading is tried ("contador" also appears in page 2's prose).
    const heads = [];
    lines.forEach((ln, i) => { if (L.meterHead.test(ln.n)) heads.push(i); });
    let rowIdx = -1;
    for (let h = 0; h < heads.length && rowIdx < 0; h++) rowIdx = P._meterRow(lines, heads[h]);
    if (!heads.length) rowIdx = P._meterRow(lines, -1);
    const rowInts = rowIdx >= 0 ? P._nums(lines[rowIdx].raw) : [];
    const order = P._dateOrder(allDates, found, rowInts.find(v => v >= 20 && v <= 40));
    const pick = d => d ? (d[order] || d.mdy || d.dmy) : null;
    const period = { start: pick(found.start), end: pick(found.end), days: null, issued: pick(found.issued), due: pick(found.due) };

    /* --- Meter row: readings, the reading-type marker, printed kWh and days --- */
    const meter = { prev: null, curr: null, constant: null, readingType: 'unknown', marker: null };
    let printedKwh = null, printedDays = null, readDates = [];
    if (rowIdx >= 0) {
      const row = lines[rowIdx];
      readDates = P.datesIn(row.raw).map(pick).filter(Boolean);
      const tokens = row.raw.split(/\s+/);
      const mk = tokens.findIndex(tk => /^[A-Z]$/.test(tk));
      const readings = P._nums(tokens.slice(0, mk < 0 ? tokens.length : mk).join(' ')).filter(v => v < 100000);
      const tail = mk < 0 ? '' : tokens.slice(mk + 1).join(' ');
      let after = P._nums(tail);
      if (mk >= 0 && readings.length && P._hasDate(tail)) {
        // LUMA's layout: current reading, its marker, previous reading date, previous reading, kWh, days, constant.
        meter.curr = readings[readings.length - 1];
        meter.prev = after.length ? after[0] : null;
        after = after.slice(1);
      } else if (readings.length >= 2) { meter.prev = readings[readings.length - 2]; meter.curr = readings[readings.length - 1]; }
      if (mk >= 0) {
        meter.marker = tokens[mk].toUpperCase();
        if (meter.marker === Profile.markers.actual) meter.readingType = 'actual';
        else if (meter.marker === Profile.markers.estimated) meter.readingType = 'estimated';
        else warn('parse:readingTypeUnknown');
        const days = after.find(v => v >= 20 && v <= 40);
        if (days != null) printedDays = days;
        const kwhGuess = cur.clauses.length ? P._mode(cur.clauses.map(c => c.kwh)) : null;
        const kwh = after.indexOf(kwhGuess) >= 0 ? kwhGuess : after.filter(v => v !== days).sort((a, b) => b - a)[0];   // 0 kWh is a match too
        if (kwh != null) printedKwh = kwh;
        const constant = after.find(v => v !== days && v !== kwh && v <= 100);
        if (constant != null) meter.constant = constant;
      } else warn('parse:readingType');
    } else { warn('parse:meter'); warn('parse:readingType'); }

    /* --- kWh: what the lines were billed on, cross-checked with the meter row --- */
    const lineKwh = cur.clauses.length ? P._mode(cur.clauses.map(c => c.kwh))
      : (cur.tier1 ? cur.tier1.kwh + (cur.tier2 ? cur.tier2.kwh : 0) : null);
    let kwh = lineKwh != null ? lineKwh : printedKwh;
    if (kwh == null) warn('parse:kwh');
    else if (printedKwh != null && printedKwh !== kwh) warn('parse:kwh');
    if (kwh != null && meter.prev != null && meter.curr != null && meter.constant != null &&
        (meter.curr - meter.prev) * meter.constant !== kwh && (meter.curr - meter.prev) !== kwh) warn('parse:meterDelta');

    /* --- Period fallbacks from the reading dates, then days --- */
    if ((!period.start || !period.end) && readDates.length >= 2) {
      const a = readDates[0] < readDates[1] ? readDates[0] : readDates[1], b = a === readDates[0] ? readDates[1] : readDates[0];
      // LUMA's period runs from the previous reading date to the current one (docs/BILL-FORMATS.md).
      period.end = period.end || b;
      period.start = period.start || a;
    }
    if (period.start && period.end) {
      const computed = P.daysBetween(period.start, period.end) + 1;
      period.days = printedDays != null ? printedDays : computed;
      // LUMA counts the days from the previous reading date (the period's first date) to the last: one less.
      if (printedDays != null && printedDays !== computed && printedDays !== computed - 1) warn('parse:days');
      if (computed < 1 || computed > 45) warn('parse:period');
    } else { period.days = printedDays; warn('parse:period'); }
    if (!period.issued) { warn('parse:issued'); }
    if (!period.due) warn('parse:due');

    /* --- Account number (for the account key only, Q24), cycle, tariff. The address is not read. --- */
    const account = { number: null, tariff: null, tariffLabel: null, cycle: null };
    // The digit run right after the label: dashes allowed, spaces not, so a date or figure from the
    // next column (two columns merged into one line) never joins the number. Read from the normalised
    // line, where the label was found: digits and punctuation are the same there, and an accent the
    // PDF stores as two characters can't shift the position.
    const acctOf = ln => {
      const m = L.account.exec(ln.n);
      const d = m ? /^[\s:#.]*(\d[\d-]{4,}\d)(?![\d/.])/.exec(ln.n.slice(m.index + m[0].length)) : null;
      return d ? d[1].replace(/\D/g, '') : null;
    };
    for (let i = 0; i < lines.length && !account.number; i++) account.number = acctOf(lines[i]);
    if (!account.number) warn('parse:account');
    const cycIdx = P.findLine(lines, L.cycle);
    if (cycIdx >= 0) { const m = /ciclo(?: de facturacion)?\D{0,6}(\d{1,3})/i.exec(lines[cycIdx].raw.normalize('NFD').replace(/[̀-ͯ]/g, '')); if (m) account.cycle = m[1].padStart(2, '0'); }
    const tariff = Profile.tariffs.find(tf => lines.some(ln => ln.n.indexOf(P.norm(tf.label)) >= 0));
    if (tariff) { account.tariff = tariff.code; account.tariffLabel = tariff.label; }

    /* --- Balance (total owed, shown separately; never enters an average) --- */
    const balance = { previous: null, payments: null, adjustments: 0, total: null, deposit: null };
    const amountOf = (re, skip) => {
      for (let i = 0; i < lines.length; i++) {
        if (!re.test(lines[i].n) || (skip && skip.test(lines[i].n))) continue;
        const a = P.amountAfter(lines[i].raw, re);
        if (a != null) return a;
      }
      return null;
    };
    balance.previous = amountOf(L.previousOwed);
    if (balance.previous == null) balance.previous = amountOf(L.previous);
    balance.payments = amountOf(L.payments, /pagar|pago pensiones/);
    balance.total = amountOf(L.total);
    balance.deposit = amountOf(L.deposit);
    const adjAmount = amountOf(L.adjustment);
    if (adjAmount != null) balance.adjustments = adjAmount;
    let bal = null;
    if (balance.total != null) {
      bal = { previous: balance.previous || 0, payments: balance.payments || 0, adjustments: balance.adjustments || 0, total: balance.total, deposit: balance.deposit };
      const sum = p => P.round2(bal.previous + p + bal.adjustments + charges.current);
      if (Math.abs(sum(bal.payments) - bal.total) > 0.011) {
        if (Math.abs(sum(-bal.payments) - bal.total) <= 0.011) bal.payments = -bal.payments;   // printed without its sign
        else warn('parse:balance');
      }
    } else warn('parse:total');

    /* --- Page-1 comparison (best effort, optional) --- */
    const comparison = {};
    const cmp = (re, key) => {
      const i = P.findLine(lines, re);
      if (i < 0) return;
      const win = lines.slice(i, i + 4).map(ln => ln.raw).join(' ');
      const k = /(\d{1,3}(?:,\d{3})+|\d+)\s*kwh/i.exec(win);
      const r = /(\d\.\d{3,4})(?!\d)/.exec(win);
      if (k || r) comparison[key] = { kwh: k ? parseInt(k[1].replace(/,/g, ''), 10) : null, rate: r ? parseFloat(r[1]) : null };
    };
    cmp(L.sameMonthLastYear, 'sameMonthLastYear');
    cmp(L.prevMonth, 'prevMonth');

    /* --- Corrected periods (cancelled + rebilled sections), from LUMA's filing: not yet seen on a real bill --- */
    const adjustments = [];
    if (blocks.cancelled.length || blocks.rebilled.length || lines.some(ln => L.cancelledLine.test(ln.n) || L.rebilledLine.test(ln.n))) {
      blocks.rebilled.forEach((rb, k) => {
        const cn = blocks.cancelled[k] || null;
        const dates = rb.dates.length >= 2 ? rb.dates : (cn && cn.dates.length >= 2 ? cn.dates : []);
        if (!rb.tier1 || dates.length < 2) { warn('parse:adjustments'); return; }
        const rch = P._charges(rb);
        rch.current = P.round2(rch.serviceSubtotal + rch.clausesSubtotal);
        const rk = rb.clauses.length ? P._mode(rb.clauses.map(c => c.kwh)) : rb.tier1.kwh + (rb.tier2 ? rb.tier2.kwh : 0);
        let cancelled = null;
        if (cn && (cn.tier1 || cn.clauses.length)) {
          const cch = P._charges(cn);
          const ck = cn.clauses.length ? P._mode(cn.clauses.map(c => c.kwh)) : (cn.tier1 ? cn.tier1.kwh + (cn.tier2 ? cn.tier2.kwh : 0) : null);
          const amt = P.round2(cch.serviceSubtotal + cch.clausesSubtotal);
          cancelled = { kwh: ck, amount: amt > 0 ? -amt : amt };
        }
        const start = pick(dates[0]), end = pick(dates[1]);
        adjustments.push({
          periodStart: start, periodEnd: end, replacesBillId: 'bill_' + start, reason: reason || '',
          cancelled, rebilled: { kwh: rk, amount: rch.current, charges: rch },
          net: cancelled ? P.round2(rch.current + cancelled.amount) : null
        });
      });
      if (!blocks.rebilled.length) warn('parse:adjustments');
    }

    // The format follows the issue date (Q15). Without one it stays unknown rather than guessed from the period
    // end, which is wrong for a bill issued after a rate change; the review page asks for the date (parse:issued).
    const issued = period.issued;
    result.bill = {
      id: period.start ? 'bill_' + period.start : null,
      source: { parsedAt: new Date().toISOString(), parserVersion: P.VERSION, billFormat: Profile.formatFor(issued), pages: result.pages },
      account,
      period,
      meter: { prev: meter.prev, curr: meter.curr, constant: meter.constant, readingType: meter.readingType, marker: meter.marker },
      kwh,
      charges,
      adjustments,
      balance: bal,
      comparison,
      history13: P.history(pages, meta && meta.items, period, warn),   // page 4; reading type 'unknown' (colour only)
      warnings: warnings.slice()
    };
    return result;
  },

  /* ---------- Page 4: the printed 13-month history (#104) ---------- */
  MONTH_LABEL_RE: /^([a-záéíóú]{3,4})\.?(?:-(\d{2}))?$/i,   // "oct-25", "nov", "dic", "ene-26"
  KWH_RE: /^(\d{1,3}(?:,\d{3})+|\d{1,5})(?:\.\d+)?$/,         // a bar's kWh value
  COST_RE: /^\$?(\d{1,2}\.\d{2,4})$|^(\d{1,3}(?:\.\d+)?)\s*¢$/, // "$0.27", "0.2691" (dollars) or "26.9¢" (cents)
  /**
   * The 13 months printed on page 4, as [{ ym, kwh, type, costPerKwh }] sorted by month, or [] when the page
   * can't be read or isn't in the PDF (a 'parse:history' warning says so either way). Needs the page's positioned items
   * (PdfText.extract's items): the page holds two charts, each with its own heading and its own row of 13 month
   * labels: the kWh bars (labels.historyHead) and, under it, the cost per kWh (labels.costPerKwhHead). In the
   * text layer each chart's values come out grouped by height, not by month, so every value between a chart's
   * heading and its label row is paired with the month label nearest to it on the x axis; the y-axis ticks sit
   * left of the first label and are skipped. The bars' colours (actual / estimated / corrected) don't reach the
   * text layer, so every month is type 'unknown'; page 3's marker is the current month's source.
   * Without items (older callers, which read no positions) it returns [] quietly.
   */
  history(pages, items, period, warn) {
    const P = ParserLuma, L = Profile.labels;
    const say = w => { if (warn) warn(w); };
    if (!items) return [];
    const flat = P.flatten(pages);
    const head = flat.find(ln => L.historyHead.test(ln.n));
    if (!head) { say('parse:history'); return []; }   // no page 4 (a print without it): the bill saves without its history
    const page = items[head.page - 1] || [];
    const labelRows = P._rowsOf(page.filter(it => P._monthLabel(it))).filter(r => r.length >= 6);
    labelRows.forEach(r => r.sort((a, b) => a.x - b.x));
    const kwh = P._chart(page, L.historyHead, labelRows, period, P.KWH_RE, s => +s.replace(/,/g, ''));
    if (!kwh) { say('parse:history'); return []; }
    const cost = P._chart(page, L.costPerKwhHead, labelRows, period, P.COST_RE, s => {
      const m = s.match(P.COST_RE); return m[1] != null ? +m[1] : +m[2] / 100;
    });
    const out = kwh.months.map((ym, i) => ({ ym, kwh: kwh.values[i], type: 'unknown', costPerKwh: null }));
    if (cost) out.forEach(h => { const i = cost.months.indexOf(h.ym); if (i >= 0 && cost.values[i] != null) h.costPerKwh = cost.values[i]; });
    const complete = out.filter(h => h.kwh != null);
    if (complete.length !== out.length || !cost || complete.some(h => h.costPerKwh == null)) say('parse:history');
    return complete;
  },
  _monthLabel(it) {
    const P = ParserLuma, m = it.s.trim().match(P.MONTH_LABEL_RE);
    if (!m) return null;
    const k = P.norm(m[1]);
    return P.MONTHS[k.slice(0, 4)] != null || P.MONTHS[k.slice(0, 3)] != null ? m : null;
  },
  /**
   * One chart: its heading (headRe), the first label row below it, and the values in between → { months, values }
   * with values[i] for months[i] (null when none was paired), or null when the heading or its labels aren't there.
   */
  _chart(page, headRe, labelRows, period, valueRe, toNumber) {
    const P = ParserLuma;
    const headItem = page.find(it => headRe.test(P.norm(it.s)));
    if (!headItem) return null;
    const row = labelRows.filter(r => r[0].y < headItem.y).sort((a, b) => b[0].y - a[0].y)[0];   // the nearest row under the heading
    if (!row) return null;
    const months = P._monthsOf(row, period);
    if (!months) return null;
    const centers = row.map(it => it.x + it.w / 2);
    const left = row[0].x, labelY = row[0].y, top = headItem.y;
    const step = centers.length > 1 ? (centers[centers.length - 1] - centers[0]) / (centers.length - 1) : 40;
    const values = months.map(() => null), dist = months.map(() => Infinity);
    page.forEach(it => {
      const s = it.s.trim();
      if (it.y <= labelY || it.y >= top || !valueRe.test(s)) return;
      const c = it.x + it.w / 2;
      if (c < left || c > centers[centers.length - 1] + step) return;        // y-axis ticks sit left of the first label
      let best = 0;
      centers.forEach((x, i) => { if (Math.abs(x - c) < Math.abs(centers[best] - c)) best = i; });
      const d = Math.abs(centers[best] - c);
      if (d < dist[best]) { dist[best] = d; values[best] = toNumber(s); }
    });
    return { months, values };
  },
  /** Items grouped by baseline (same y within a tolerance), each group in reading order. */
  _rowsOf(items) {
    const sorted = items.slice().sort((a, b) => (b.y - a.y) || (a.x - b.x));
    const rows = [];
    sorted.forEach(it => {
      const r = rows[rows.length - 1];
      if (r && Math.abs(r[0].y - it.y) <= Math.max(2, it.h * 0.4)) r.push(it); else rows.push([it]);
    });
    return rows;
  },
  /** Month labels, left to right → ['2025-10', '2025-11', …], or null when they don't run month by month. */
  _monthsOf(row, period) {
    const P = ParserLuma;
    const parsed = row.map(it => {
      const m = it.s.trim().match(P.MONTH_LABEL_RE);
      const key = P.norm(m[1]);
      return { mo: P.MONTHS[key.slice(0, 4)] || P.MONTHS[key.slice(0, 3)], yy: m[2] != null ? 2000 + +m[2] : null };
    });
    if (parsed.some(p => !p.mo)) return null;
    // Anchor the year on a labelled month; failing that, on the bill's own month (the last label).
    let year = null, i0 = parsed.findIndex(p => p.yy != null);
    if (i0 < 0) {
      if (!period || !period.end) return null;
      i0 = parsed.length - 1; year = +period.end.slice(0, 4);
      if (parsed[i0].mo !== +period.end.slice(5, 7)) return null;
    } else year = parsed[i0].yy;
    const out = new Array(parsed.length);
    out[i0] = P._ym(year, parsed[i0].mo);
    for (let i = i0 + 1, y = year, m = parsed[i0].mo; i < parsed.length; i++) {
      if (parsed[i].mo !== (m % 12) + 1) return null;
      if (parsed[i].mo === 1) y++;
      m = parsed[i].mo;
      if (parsed[i].yy != null && parsed[i].yy !== y) return null;
      out[i] = P._ym(y, m);
    }
    for (let i = i0 - 1, y = year, m = parsed[i0].mo; i >= 0; i--) {
      if (parsed[i].mo !== ((m + 10) % 12) + 1) return null;
      if (parsed[i].mo === 12) y--;
      m = parsed[i].mo;
      if (parsed[i].yy != null && parsed[i].yy !== y) return null;
      out[i] = P._ym(y, m);
    }
    return out;
  },
  _ym(y, m) { return y + '-' + String(m).padStart(2, '0'); },

  /* ---------- Internals ---------- */
  _block(dates) { return { customer: null, tier1: null, tier2: null, clauses: [], dates: dates || [] }; },
  /** Dates on a section heading or the line after it (a corrected period's range). */
  _datesOf(lines, i) {
    const ds = ParserLuma.datesIn(lines[i].raw);
    return ds.length >= 2 ? ds : (lines[i + 1] ? ParserLuma.datesIn(lines[i + 1].raw) : []);
  },
  _charges(b) {
    const P = ParserLuma;
    const ch = {
      customer: { amount: b.customer != null ? b.customer : 0 },
      consumption: b.tier1 ? { kwh: b.tier1.kwh, rate: b.tier1.rate, amount: b.tier1.amount } : { kwh: 0, rate: 0, amount: 0 }
    };
    if (b.tier2) ch.consumptionAdd = { kwh: b.tier2.kwh, rate: b.tier2.rate, amount: b.tier2.amount };
    ch.serviceSubtotal = P.round2(ch.customer.amount + ch.consumption.amount + (ch.consumptionAdd ? ch.consumptionAdd.amount : 0));
    ch.clauses = b.clauses.map(c => ({ code: c.code, label: c.label, kwh: c.kwh, rate: c.rate, amount: c.amount }));
    ch.clausesSubtotal = P.round2(ch.clauses.reduce((s, c) => s + c.amount, 0));
    ch.current = null;
    return ch;
  },
  /** The reading row: within a few lines of the meter heading, the first line with two readings and a single-letter marker. */
  _meterRow(lines, head) {
    const P = ParserLuma;
    const from = head >= 0 ? head : 0, to = head >= 0 ? Math.min(lines.length, head + 8) : lines.length;
    const ok = (ln, needMarker) => {
      if (P.LINE_RE.test(ln.raw) || !/^\d/.test(ln.raw)) return false;   // a charge line's "x" is no marker; the row starts with the meter number
      const nums = P._nums(ln.raw).filter(v => v < 100000);
      return nums.length >= 2 && (!needMarker || /(^|\s)[A-Z](\s|$)/.test(ln.raw));
    };
    for (let i = from; i < to; i++) if (i !== head && ok(lines[i], true)) return i;
    if (head >= 0) for (let i = from + 1; i < to; i++) if (ok(lines[i], false)) return i;
    return -1;
  },
  _stripDates(s) { return s.replace(new RegExp(ParserLuma.DATE_RE.source, 'gi'), ' ').replace(ParserLuma.DAY_MONTH_RE, ' '); },
  DAY_MONTH_RE: /\b\d{1,2}-[a-záéíóú]{3,4}\b/gi,   // "1-sep" in the meter row: a date without a year
  _hasDate(s) { return new RegExp(ParserLuma.DATE_RE.source, 'i').test(s) || new RegExp(ParserLuma.DAY_MONTH_RE.source, 'i').test(s); },
  /** Numbers in a meter row, decimals allowed ("5000.00", "1,000.00"), dates left out. */
  _nums(s) {
    const out = [];
    const re = /(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g;
    let m;
    const t = ParserLuma._stripDates(s);
    while ((m = re.exec(t))) out.push(parseFloat(m[0].replace(/,/g, '')));
    return out;
  },
  _mode(a) {
    const c = {};
    a.forEach(v => { c[v] = (c[v] || 0) + 1; });
    return +Object.keys(c).sort((x, y) => c[y] - c[x] || y - x)[0];
  },
  /**
   * Month/day order of the bill's numeric dates: a day above 12 decides it; otherwise the order
   * that makes the bill consistent (period start < end, printed days, issued after the period,
   * due after issued); otherwise mdy, as Puerto Rico prints US-style dates.
   */
  _dateOrder(dates, found, printedDays) {
    const P = ParserLuma;
    const num = dates.filter(d => d.mdy !== d.dmy);
    if (num.some(d => !d.mdy)) return 'dmy';
    if (num.some(d => !d.dmy)) return 'mdy';
    if (!found) return 'mdy';
    const score = o => {
      const g = k => found[k] ? (found[k][o] || found[k].mdy || found[k].dmy) : null;
      const s = g('start'), e = g('end'), i = g('issued'), d = g('due');
      let pts = 0;
      if (s && e) {
        const n = P.daysBetween(s, e) + 1;
        if (n >= 20 && n <= 40) pts += 1;
        if (printedDays != null && n === printedDays) pts += 2;
      }
      if (e && i && P.daysBetween(e, i) >= 0 && P.daysBetween(e, i) <= 20) pts += 1;
      if (i && d && P.daysBetween(i, d) > 0 && P.daysBetween(i, d) <= 60) pts += 1;
      return pts;
    };
    return score('dmy') > score('mdy') ? 'dmy' : 'mdy';
  }
};

if (typeof module !== 'undefined') module.exports = ParserLuma;
