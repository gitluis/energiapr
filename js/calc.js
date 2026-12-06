/* EnergíaPR — calc.js
 * Pure calculations over the bill model (DESIGN.md §4, §6). No DOM, no State:
 * every function takes its inputs, so tools/check_calc.js can run them in Node.
 * Derived numbers are never stored; views call Calc.analyze() on every render.
 */
'use strict';

const Calc = {

  RIDERS_THAT_MOVE: ['FCA', 'PPCA'],   // fuel + purchased power: reset quarterly (DESIGN.md §5.1)

  /** Cents, half away from zero, robust to binary floating point (1630 × 0.1045 = 170.335 → 170.34). */
  round2(x) {
    const s = x < 0 ? -1 : 1;
    return s * Math.round(Math.abs(x) * 100 + 1e-6) / 100;
  },
  mean(a) { return a.length ? a.reduce((s, v) => s + v, 0) / a.length : null; },
  sum(a) { return a.reduce((s, v) => s + v, 0); },

  /* ---------- Dates ---------- */
  _ms(iso) { return Date.parse(iso + 'T00:00:00Z'); },
  daysBetween(a, b) { return Math.round((Calc._ms(b) - Calc._ms(a)) / 86400000); },
  /** 'YYYY-MM' shifted by n months */
  addMonths(ym, n) {
    const y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + n;
    const yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12 + 1;
    return yy + '-' + String(mm).padStart(2, '0');
  },

  /* ---------- Validation and reconciliation (import time) ---------- */
  /** Minimal shape check for an imported record. */
  isBill(b) {
    return !!(b && typeof b.id === 'string' && b.period && b.period.start && b.period.end &&
      typeof b.period.days === 'number' && typeof b.kwh === 'number' &&
      b.charges && typeof b.charges.current === 'number' && b.charges.customer && b.charges.consumption &&
      Array.isArray(b.charges.clauses) && b.meter);
  },

  /* ---------- The user's edits (#79): the stored bill is never changed ---------- */
  /** Every path the editor can change. Whole objects for the parts whose shape can change (lines added or removed). */
  EDIT_PATHS: ['period.days', 'period.issued', 'period.due', 'kwh', 'meter.prev', 'meter.curr', 'meter.readingType',
    'charges.customer.amount', 'charges.consumption.kwh', 'charges.consumption.rate', 'charges.consumption.amount',
    'charges.consumptionAdd', 'charges.clauses', 'charges.current', 'balance.previous', 'balance.payments', 'balance.total'],
  getPath(o, path) { return path.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o); },
  setPath(o, path, v) {
    const ks = path.split('.');
    let x = o;
    ks.slice(0, -1).forEach(k => { if (x[k] == null) x[k] = {}; x = x[k]; });
    x[ks[ks.length - 1]] = v;
  },
  _same(a, b) { return JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b); },
  /** The edits that turn bill b into edited: { path: value } for each EDIT_PATHS entry that differs. Empty = no edits. */
  diffEdits(b, edited) {
    const ov = {};
    Calc.EDIT_PATHS.forEach(p => {
      const v = Calc.getPath(edited, p);
      if (!Calc._same(Calc.getPath(b, p), v)) ov[p] = v == null ? null : JSON.parse(JSON.stringify(v));
    });
    return ov;
  },
  /** How many figures an edit changed, for "You changed N figures": one per field, one per changed cell of a line. */
  countEdits(b, ov) {
    let n = 0;
    Object.keys(ov || {}).forEach(p => {
      const was = Calc.getPath(b, p), now = ov[p];
      if (p === 'charges.clauses' && Array.isArray(was) && Array.isArray(now) && was.length === now.length) {
        now.forEach((c, i) => ['label', 'kwh', 'rate', 'amount'].forEach(k => { if (!Calc._same(was[i][k], c[k])) n++; }));
      } else if (p === 'charges.consumptionAdd' && was && now) {
        ['kwh', 'rate', 'amount'].forEach(k => { if (!Calc._same(was[k], now[k])) n++; });
      } else n++;
    });
    return n;
  },
  /**
   * Bill b with the user's edits applied, as every page reads it. A copy: b itself stays as it was read.
   * Subtotals follow the edited lines, and the adds-up warnings ('total', 'line:…') are worked out again.
   */
  applyEdits(b, ov) {
    if (!ov || !Object.keys(ov).length) return b;
    const e = JSON.parse(JSON.stringify(b));
    Object.keys(ov).forEach(p => { if (Calc.EDIT_PATHS.indexOf(p) >= 0) Calc.setPath(e, p, ov[p] == null ? null : JSON.parse(JSON.stringify(ov[p]))); });
    const ch = e.charges;
    if (ch) {
      const t2 = ch.consumptionAdd && ch.consumptionAdd.amount != null ? ch.consumptionAdd.amount : 0;
      ch.serviceSubtotal = Calc.round2((+(ch.customer && ch.customer.amount) || 0) + (+(ch.consumption && ch.consumption.amount) || 0) + t2);
      ch.clausesSubtotal = Calc.round2((ch.clauses || []).reduce((s, c) => s + (+c.amount || 0), 0));
    }
    if (e.balance && e.balance.total == null) e.balance = null;
    let rec = [];
    try { rec = Calc.reconcile(e); } catch (err) { /* half-filled: isBill fails and the editor says so */ }
    e.warnings = (b.warnings || []).filter(w => !Calc.failsReconcile([w])).concat(rec);
    e.edited = true;
    return e;
  },
  /**
   * Bills a later bill corrects (adjustments[]), by id → the correcting bill. Their kWh and charges come from that
   * correction (Calc.rows), so edits to those can't show: the editor locks them and Calc.editedBills ignores them.
   * The match is the one Calc.rows uses.
   */
  correctedBy(bills) {
    const out = {};
    bills.forEach(c => (c.adjustments || []).forEach(adj => {
      const t = bills.find(b => b.id === adj.replacesBillId) || bills.find(b => b.period.start === adj.periodStart);
      if (t && t.id !== c.id) out[t.id] = c;
    }));
    return out;
  },
  /** Paths a correction replaces: kWh and the whole charges block. */
  lockedByCorrection(path) { return path === 'kwh' || path.indexOf('charges.') === 0; },
  /** ov without the paths a correction replaces (the bill is corrected), or ov itself. */
  liveEdits(ov, corrected) {
    if (!ov || !corrected) return ov;
    const out = {};
    Object.keys(ov).forEach(p => { if (!Calc.lockedByCorrection(p)) out[p] = ov[p]; });
    return out;
  },
  /** Every bill with its edits applied (State.bills, State.billOverrides). On a corrected bill, only the edits that show. */
  editedBills(bills, overrides) {
    const corr = overrides && Object.keys(overrides).length ? Calc.correctedBy(bills) : {};
    return bills.map(b => Calc.applyEdits(b, Calc.liveEdits(overrides && overrides[b.id], corr[b.id])));
  },

  /** Lines of a charges block, in bill order. */
  lines(ch) {
    const out = [{ code: 'CUSTOMER', amount: ch.customer.amount }];
    out.push({ code: 'TIER1', kwh: ch.consumption.kwh, rate: ch.consumption.rate, amount: ch.consumption.amount });
    if (ch.consumptionAdd) out.push({ code: 'TIER2', kwh: ch.consumptionAdd.kwh, rate: ch.consumptionAdd.rate, amount: ch.consumptionAdd.amount });
    ch.clauses.forEach(c => out.push({ code: c.code, label: c.label, kwh: c.kwh, rate: c.rate, amount: c.amount }));
    return out;
  },

  /** Σ line items = current charges (±$0.01) and each line = kWh × rate (±$0.01). Returns warning codes. */
  reconcile(b) {
    const w = [];
    const ls = Calc.lines(b.charges);
    ls.forEach(l => {
      if (l.kwh != null && l.rate != null && Math.abs(Calc.round2(l.kwh * l.rate) - l.amount) > 0.011) w.push('line:' + l.code);
    });
    const total = Calc.round2(Calc.sum(ls.map(l => l.amount)));
    if (Math.abs(total - b.charges.current) > 0.011) w.push('total');
    return w;
  },

  /** True when a bill's warnings include a reconcile() failure ('total', 'line:…'), not just any warning. */
  failsReconcile(warnings) {
    return (warnings || []).some(w => w === 'total' || String(w).indexOf('line:') === 0);
  },

  /* ---------- Effective rows: corrections applied, derived fields added ---------- */
  /**
   * Sorts bills by period start and applies every adjustment: a rebilled period REPLACES the
   * original bill (never added to it). If the original isn't loaded, the rebilled section
   * stands in for it.
   */
  rows(bills) {
    const sorted = bills.slice().sort((a, b) => a.period.start < b.period.start ? -1 : 1);
    const rows = sorted.map(b => Calc._row(b));
    const byId = {};
    rows.forEach(r => { byId[r.id] = r; });

    sorted.forEach(b => (b.adjustments || []).forEach(adj => {
      const reb = adj.rebilled || {};
      let target = byId[adj.replacesBillId] || rows.find(r => r.start === adj.periodStart);
      if (!target) {
        target = Calc._row({
          id: adj.replacesBillId || ('bill_' + adj.periodStart),
          period: { start: adj.periodStart, end: adj.periodEnd, days: Calc.daysBetween(adj.periodStart, adj.periodEnd) },   // days between the reading dates, as LUMA counts them
          meter: { readingType: 'unknown' }, kwh: reb.kwh, charges: reb.charges,
          source: {}, balance: null, warnings: []
        });
        target.standIn = true;
        rows.push(target);
        byId[target.id] = target;
      }
      const before = target.charges;
      target.corrected = {
        byId: b.id, byEnd: b.period.end, reason: adj.reason || '',
        oldKwh: adj.cancelled ? adj.cancelled.kwh : target.kwh,
        oldAmount: adj.cancelled ? -adj.cancelled.amount : target.current,
        newKwh: reb.kwh, newAmount: reb.amount != null ? reb.amount : (reb.charges && reb.charges.current),
        net: adj.net,
        changed: reb.charges ? Calc._changedRates(before, reb.charges) : []
      };
      if (reb.charges) {
        target.charges = reb.charges;
        target.kwh = reb.kwh;
        target.current = reb.charges.current;
        Calc._derive(target);
      }
    }));

    rows.sort((a, b) => a.start < b.start ? -1 : 1);
    return rows;
  },

  _row(b) {
    const r = {
      id: b.id, raw: b,
      start: b.period.start, end: b.period.end, days: b.period.days,
      issued: b.period.issued || b.period.end, due: b.period.due || null,
      ym: b.period.end.slice(0, 7),
      kwh: b.kwh, charges: b.charges, current: b.charges ? b.charges.current : null,
      readingType: (b.meter && b.meter.readingType) || 'unknown',
      format: (b.source && b.source.billFormat) || null,
      balance: b.balance || null, comparison: b.comparison || null,
      warnings: b.warnings || [], corrected: null, standIn: false, edited: !!b.edited
    };
    Calc._derive(r);
    return r;
  },
  _derive(r) {
    r.kwhDay = r.days ? r.kwh / r.days : null;
    r.allIn = r.kwh ? r.current / r.kwh : null;
  },
  _changedRates(a, b) {
    const map = ch => {
      const m = {};
      Calc.lines(ch).forEach(l => { m[l.code] = l; });
      return m;
    };
    const A = map(a), B = map(b), out = [];
    Object.keys(Object.assign({}, A, B)).forEach(code => {
      const x = A[code], y = B[code];
      const xr = x ? (x.rate != null ? x.rate : x.amount) : null;
      const yr = y ? (y.rate != null ? y.rate : y.amount) : null;
      if (xr !== yr) out.push({ code, label: (y || x).label || null, before: xr, after: yr, perKwh: (y || x).rate != null });
    });
    return out;
  },

  /* ---------- Rate periods ---------- */
  /** Tier threshold read from the bills: tier-1 kWh on any bill that has tier-2 kWh. */
  threshold(rows) {
    let th = null;
    rows.forEach(r => {
      const a = r.charges.consumptionAdd;
      if (a && a.kwh > 0) th = Math.max(th || 0, r.charges.consumption.kwh);
    });
    return th;
  },

  /** Groups consecutive rows priced with the same fixed charge and base rates. */
  ratePeriods(rows) {
    const periods = [];
    rows.forEach((r, i) => {
      const ch = r.charges;
      const key = { customer: ch.customer.amount, t1: ch.consumption.rate, t2: ch.consumptionAdd && ch.consumptionAdd.kwh > 0 ? ch.consumptionAdd.rate : null };
      const cur = periods[periods.length - 1];
      const same = cur && cur.rates.customer === key.customer && cur.rates.t1 === key.t1 &&
        (key.t2 == null || cur.rates.t2 == null || cur.rates.t2 === key.t2);
      if (same) {
        cur.to = i;
        if (cur.rates.t2 == null) cur.rates.t2 = key.t2;
        if (r.format && cur.label !== r.format) cur.mixed = true;
      } else {
        periods.push({ index: periods.length, from: i, to: i, rates: key, label: r.format, mixed: false });
      }
      r.period = periods.length - 1;
    });
    periods.forEach(p => {
      if (p.rates.t2 == null) p.rates.t2 = p.rates.t1;
      p.firstRow = rows[p.from];
      p.lastRow = rows[p.to];
      if (p.mixed) p.label = null;
    });
    return periods;
  },

  /** Rates a row was billed at, with the tier-2 rate falling back to its rate period. */
  ratesOf(row, periods) {
    const ch = row.charges;
    const p = periods && row.period != null ? periods[row.period] : null;
    const t2 = ch.consumptionAdd && ch.consumptionAdd.kwh > 0 ? ch.consumptionAdd.rate : (p ? p.rates.t2 : ch.consumption.rate);
    return {
      customer: ch.customer.amount, t1: ch.consumption.rate, t2,
      clauses: ch.clauses.map(c => ({ code: c.code, label: c.label, rate: c.rate }))
    };
  },

  /** Prices kWh with a set of rates, rounding each line to the cent as the bill does. */
  priceAt(rates, kwh, threshold, exclude) {
    const ex = exclude || [];
    const k1 = threshold == null ? kwh : Math.min(kwh, threshold);
    const k2 = Math.max(kwh - k1, 0);
    let total = rates.customer + Calc.round2(k1 * rates.t1) + Calc.round2(k2 * rates.t2);
    rates.clauses.forEach(c => { if (ex.indexOf(c.code) < 0) total += Calc.round2(kwh * c.rate); });
    return Calc.round2(total);
  },

  /**
   * Each rate change, priced on the first new-period bill's kWh with the last old-period bill's
   * rates and with its own: pct leaves out fuel and purchased power; pctAll keeps every line.
   */
  rateChanges(rows, periods, threshold) {
    const out = [];
    for (let p = 1; p < periods.length; p++) {
      const oldRow = periods[p - 1].lastRow, newRow = periods[p].firstRow, k = newRow.kwh;
      const ro = Calc.ratesOf(oldRow, periods), rn = Calc.ratesOf(newRow, periods);
      const oldEx = Calc.priceAt(ro, k, threshold, Calc.RIDERS_THAT_MOVE);
      const newEx = Calc.priceAt(rn, k, threshold, Calc.RIDERS_THAT_MOVE);
      const oldAll = Calc.priceAt(ro, k, threshold), newAll = Calc.priceAt(rn, k, threshold);
      out.push({
        period: p, row: newRow, prevRow: oldRow, kwh: k,
        oldExcl: oldEx, newExcl: newEx, pct: newEx / oldEx - 1,
        oldAll, newAll, pctAll: newAll / oldAll - 1
      });
    }
    return out;
  },

  /* ---------- Estimated readings ---------- */
  /**
   * Every estimated bill followed by an actual one is a pair (no threshold, DESIGN.md §5.3).
   * factor = catch-up kWh/day ÷ mean kWh/day of the (up to) 6 bills before the estimate.
   */
  pairs(rows, periods, threshold) {
    const out = [];
    for (let i = 0; i < rows.length - 1; i++) {
      const e = rows[i], n = rows[i + 1];
      if (e.readingType !== 'estimated' || n.readingType !== 'actual') continue;
      const before = rows.slice(Math.max(0, i - 6), i).map(r => r.kwhDay);
      const usual = Calc.mean(before);
      const combinedKwhDay = (e.kwh + n.kwh) / (e.days + n.days);
      out.push({
        est: e, next: n, estIndex: i, nextIndex: i + 1,
        usual, usualN: before.length,
        factor: usual ? n.kwhDay / usual : null,
        estFactor: usual ? e.kwhDay / usual : null,
        combinedKwhDay,
        cost: Calc.estimationCost(e, n, periods, threshold)
      });
    }
    return out;
  },

  /**
   * One method for every case (DESIGN.md §6): split the pair's combined kWh in proportion to
   * days, price each share at its own bill's rates, compare with what was charged.
   */
  estimationCost(e, n, periods, threshold) {
    const K = e.kwh + n.kwh, D = e.days + n.days;
    const evenE = Math.round(K * e.days / D), evenN = K - evenE;   // whole kWh, as bills count them
    const charged = Calc.round2(e.current + n.current);
    const even = Calc.round2(Calc.priceAt(Calc.ratesOf(e, periods), evenE, threshold) +
      Calc.priceAt(Calc.ratesOf(n, periods), evenN, threshold));
    return { charged, even, cost: Calc.round2(charged - even), evenE, evenN };
  },

  /** kWh/day per row, with each estimate → catch-up pair replaced by its combined kWh/day. */
  smoothedKwhDay(rows, pairs) {
    const s = rows.map(r => r.kwhDay);
    pairs.forEach(p => { s[p.estIndex] = p.combinedKwhDay; s[p.nextIndex] = p.combinedKwhDay; });
    return s;
  },

  /* ---------- Consumption ---------- */
  /** OLS slope over the last 12 bills of (smoothed) kWh/day → 'rising' | 'flat' | 'falling'. */
  trend(rows, pairs, flatBand) {
    const band = flatBand == null ? 0.05 : flatBand;
    const s = Calc.smoothedKwhDay(rows, pairs).slice(-12);
    if (s.length < 6) return null;
    const n = s.length, xm = (n - 1) / 2, ym = Calc.mean(s);
    let num = 0, den = 0;
    s.forEach((y, x) => { num += (x - xm) * (y - ym); den += (x - xm) * (x - xm); });
    const slope = num / den;                 // kWh/day per bill
    const rel = slope * (n - 1) / ym;        // change across the window, relative to its mean
    return { dir: rel > band ? 'rising' : (rel < -band ? 'falling' : 'flat'), rel, slope, n, from: s[0], mean: ym };
  },

  /** Average a month, average a day, highest and lowest (kWh/day, leaving out estimate/catch-up pairs). */
  kpis(rows, pairs) {
    const inPair = new Set();
    pairs.forEach(p => { inPair.add(p.estIndex); inPair.add(p.nextIndex); });
    const normal = rows.filter((r, i) => !inPair.has(i));
    const byDay = normal.slice().sort((a, b) => b.kwhDay - a.kwhDay);
    return {
      avgMonth: Calc.mean(rows.map(r => r.kwh)),
      avgDay: Calc.sum(rows.map(r => r.kwh)) / Calc.sum(rows.map(r => r.days)),
      highest: byDay[0] || null,
      lowest: byDay[byDay.length - 1] || null,
      excluded: inPair.size
    };
  },

  /**
   * One slot per bill, oldest to newest, for the latest `max` months (by period-end month).
   * Each slot holds its bill's kWh a day, with an estimate and its catch-up spread evenly
   * (smoothedKwhDay). A missing bill (a gap, as Calc.gaps finds them) keeps an empty slot
   * (value null) for each month it leaves out. Two bills that end in the same month both get
   * a slot, so no bill is dropped and no month looks missing when the reading dates drift.
   */
  timeline(rows, pairs, max, history) {
    if (!rows.length) return [];
    const s = Calc.smoothedKwhDay(rows, pairs);
    const gapBefore = new Map();
    Calc.gaps(rows).forEach(g => gapBefore.set(g.before, g.missing));
    const out = [];
    rows.forEach((r, i) => {
      (gapBefore.get(r) || []).forEach(ym => { if (ym < r.ym) out.push({ ym, row: null, value: null }); });
      out.push({ ym: r.ym, row: r, value: s[i] });
    });
    // Months known only from a bill's printed history fill the gaps and the months before the first bill,
    // at the calendar month's days (a printed month has no reading dates). Never a month a bill covers.
    const latest = rows[rows.length - 1].ym;
    const have = new Map(out.map(x => [x.ym, x]));
    ((history && history.months) || []).forEach(m => {
      if (m.ym > latest) return;
      const slot = have.get(m.ym);
      const value = m.kwh / Calc.daysInMonth(m.ym);
      if (slot) { if (!slot.row) { slot.value = value; slot.history = m; } }
      else { const x = { ym: m.ym, row: null, value, history: m }; have.set(m.ym, x); out.push(x); }
    });
    out.sort((a, b) => (a.ym < b.ym ? -1 : (a.ym > b.ym ? 1 : 0)));   // ties keep Calc.rows' order
    const floor = Calc.addMonths(latest, -((max || 24) - 1));
    return out.filter(x => x.ym >= floor);
  },

  /* ---------- The 13-month history printed on each bill (#104) ---------- */
  daysInMonth(ym) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate(); },
  /**
   * Months known only from a bill's printed history (page 4), as { months, conflicts, differs }:
   *   months    [{ ym, kwh, costPerKwh, fromYm, fromId, history: true }], oldest first, one per month with no bill
   *             of its own. When two bills' histories cover the same month, the newest bill wins (it may show a
   *             corrected month), month by month: an older bill still fills the months only its history reaches.
   *   conflicts [{ ym, billed, printed, fromYm }]: a month with its own bill whose kWh another bill's history
   *             disagrees with. The bill always wins; this only says so.
   *   differs   [{ ym, used, other, fromYm, otherYm }]: a history-only month two histories disagree about.
   * Rows are Calc.rows (corrections applied); bills are the raw records with history13.
   */
  history(rows, bills) {
    const own = new Map();
    rows.forEach(r => own.set(r.ym, r));
    const months = new Map(), conflicts = [], differs = [];
    const seen = new Set();
    bills.slice().sort((a, b) => (a.period.end < b.period.end ? 1 : -1)).forEach(b => {
      const fromYm = b.period.end.slice(0, 7);
      (b.history13 || []).forEach(h => {
        if (!h || !h.ym || h.kwh == null) return;
        const r = own.get(h.ym);
        if (r) {
          if (h.ym !== fromYm && r.kwh !== h.kwh && !seen.has(h.ym + '/' + fromYm)) { seen.add(h.ym + '/' + fromYm); conflicts.push({ ym: h.ym, billed: r.kwh, printed: h.kwh, fromYm }); }
          return;
        }
        const m = months.get(h.ym);
        if (!m) months.set(h.ym, { ym: h.ym, kwh: h.kwh, costPerKwh: h.costPerKwh == null ? null : h.costPerKwh, fromYm, fromId: b.id, history: true });
        else if (m.kwh !== h.kwh) differs.push({ ym: h.ym, used: m.kwh, other: h.kwh, fromYm: m.fromYm, otherYm: fromYm });
      });
    });
    return { months: Array.from(months.values()).sort((a, b) => (a.ym < b.ym ? -1 : 1)), conflicts, differs };
  },
  /** A history month shaped like a chart row (kWh, price, no reading type), for charts that mix the two. */
  historyRow(m) {
    return { id: null, ym: m.ym, kwh: m.kwh, allIn: m.costPerKwh, kwhDay: m.kwh / Calc.daysInMonth(m.ym), days: null,
      readingType: 'unknown', corrected: null, standIn: false, isCatchUp: false, history: true, fromYm: m.fromYm };
  },

  /** Each bill vs the bill for the same month a year earlier. Newest first. */
  yoy(rows, pairs) {
    const pairOf = {};
    pairs.forEach(p => { pairOf[p.est.id] = 'estimated'; pairOf[p.next.id] = 'catchUp'; });
    const byYm = {};
    rows.forEach(r => { if (!byYm[r.ym]) byYm[r.ym] = r; });
    const out = [];
    rows.forEach(r => {
      const prev = byYm[Calc.addMonths(r.ym, -12)];
      if (!prev) return;
      const notes = [];
      [r, prev].forEach(x => {
        if (pairOf[x.id] && notes.indexOf(pairOf[x.id]) < 0) notes.push(pairOf[x.id]);
        else if (x.readingType === 'estimated' && notes.indexOf('estimated') < 0) notes.push('estimated');
        if (x.corrected && notes.indexOf('corrected') < 0) notes.push('corrected');
      });
      out.push({ row: r, prev, change: (r.kwh - prev.kwh) / prev.kwh, changeDay: (r.kwhDay - prev.kwhDay) / prev.kwhDay, notes });
    });
    return out.reverse();
  },

  /** Base energy up to the threshold vs above it, averaged per rate period. */
  tiers(rows, periods) {
    return periods.map(p => {
      const rs = rows.slice(p.from, p.to + 1);
      const k1 = rs.map(r => r.charges.consumption.kwh);
      const k2 = rs.map(r => r.charges.consumptionAdd ? r.charges.consumptionAdd.kwh : 0);
      const d1 = rs.map(r => r.charges.consumption.amount);
      const d2 = rs.map(r => r.charges.consumptionAdd ? r.charges.consumptionAdd.amount : 0);
      const premium = Calc.round2((p.rates.t2 - p.rates.t1) * 1e6) / 1e6;
      const avgK2 = Calc.mean(k2);
      return {
        period: p, n: rs.length,
        avgK1: Calc.mean(k1), avgK2, avgK: Calc.mean(rs.map(r => r.kwh)),
        avgD1: Calc.mean(d1), avgD2: Calc.mean(d2), avgD: Calc.mean(d1) + Calc.mean(d2),
        t1: p.rates.t1, t2: p.rates.t2, premium,
        premiumMonthly: premium * avgK2
      };
    });
  },

  /* ---------- Costs ---------- */
  /**
   * The five pieces a bill's charges are grouped into, in chart order (bottom of a stacked bar first).
   * They mirror the breakdown pie a bill may print (LUMA's "Desglose" uses the same five), so users can
   * reconcile with paper. The order is also the validated colour order (VISUAL-DESIGN.md §5.1).
   */
  COST_GROUPS: ['base', 'fuel', 'purchased', 'other', 'fixed'],

  costGroup(code) {
    if (code === 'CUSTOMER') return 'fixed';
    if (code === 'TIER1' || code === 'TIER2') return 'base';
    if (code === 'FCA') return 'fuel';
    if (code === 'PPCA') return 'purchased';
    return 'other';
  },

  /** A bill's charges by group. "moving" = fuel + purchased power, the two riders reset every quarter. */
  breakdown(row) {
    const g = {};
    Calc.COST_GROUPS.forEach(k => { g[k] = 0; });
    Calc.lines(row.charges).forEach(l => { g[Calc.costGroup(l.code)] += l.amount; });
    Calc.COST_GROUPS.forEach(k => { g[k] = Calc.round2(g[k]); });
    const moving = Calc.round2(g.fuel + g.purchased);
    return { groups: g, total: row.current, moving, movingShare: row.current ? moving / row.current : null };
  },

  /** Key of a line in the cost tables: both base-energy tiers are one item; unknown riders keep their label. */
  _itemKey(l) {
    if (l.code === 'TIER1' || l.code === 'TIER2') return 'BASE';
    return l.code === 'OTHER' ? 'OTHER:' + (l.label || '') : l.code;
  },

  /**
   * Every line item that appears on at least one bill, in bill order, with its rate on each bill (null when the
   * bill doesn't have it), its amounts, and the bill it started or ended on. The fixed charge's "rate" is its
   * amount. Base energy keeps tier 1 in values and tier 2 in t2 (null when a bill had no kWh above the threshold).
   */
  lineItems(rows) {
    const items = {}, order = [];
    const blank = () => rows.map(() => null);
    rows.forEach((r, i) => {
      Calc.lines(r.charges).forEach(l => {
        const k = Calc._itemKey(l);
        if (!items[k]) {
          items[k] = { key: k, code: k === 'BASE' ? 'BASE' : l.code, label: l.label || null, group: Calc.costGroup(l.code),
            perKwh: l.code !== 'CUSTOMER', values: blank(), t2: blank(), amounts: rows.map(() => 0), present: rows.map(() => false) };
          order.push(k);
        }
        const it = items[k];
        if (l.code === 'TIER2') { if (l.kwh > 0) it.t2[i] = l.rate; }
        else it.values[i] = l.code === 'CUSTOMER' ? l.amount : l.rate;
        it.amounts[i] = Calc.round2(it.amounts[i] + l.amount);
        it.present[i] = true;
      });
    });
    return order.map(k => {
      const it = items[k];
      const idx = it.present.map((p, i) => (p ? i : -1)).filter(i => i >= 0);
      it.first = idx[0];
      it.last = idx[idx.length - 1];
      it.n = idx.length;
      it.started = it.first > 0 ? rows[it.first] : null;          // absent from the earlier bills
      it.ended = it.last < rows.length - 1 ? rows[it.last] : null; // absent from the later bills
      it.latest = it.values[it.last];
      it.latestT2 = it.t2[it.last];
      it.avgAmount = Calc.mean(idx.map(i => it.amounts[i]));
      // Per-kWh items: kWh-weighted average price (amounts ÷ kWh); the fixed charge: its average amount.
      const kwh = Calc.sum(idx.map(i => rows[i].kwh));
      it.avgRate = it.perKwh ? (kwh ? Calc.sum(idx.map(i => it.amounts[i])) / kwh : null) : it.avgAmount;
      return it;
    });
  },

  /** Every line on either of two bills, with its rate on each (null when absent): the "What changed" table. */
  compareRates(a, b) {
    const val = l => (l ? (l.code === 'CUSTOMER' ? l.amount : l.rate) : null);
    const map = r => {
      const m = {};
      Calc.lines(r.charges).forEach(l => { m[Calc._itemKey(l) + (l.code === 'TIER2' ? '2' : '')] = l; });
      return m;
    };
    const A = map(a), B = map(b), keys = [];
    [a, b].forEach(r => Calc.lines(r.charges).forEach(l => {
      const k = Calc._itemKey(l) + (l.code === 'TIER2' ? '2' : '');
      if (keys.indexOf(k) < 0) keys.push(k);
    }));
    return keys.map(k => {
      const x = A[k], y = B[k], l = y || x;
      return { code: l.code, label: l.label || null, perKwh: l.code !== 'CUSTOMER', before: val(x), after: val(y),
        moves: Calc.RIDERS_THAT_MOVE.indexOf(l.code) >= 0 };
    });
  },

  /**
   * A bill whose period started before a rate change's effective date but was billed wholly at the new rates:
   * what a day-by-day split would have charged instead. The fixed charge, base energy (its threshold too) and the
   * riders that don't move quarterly are split by days between the previous bill's rates and this bill's;
   * fuel and purchased power are left as billed, since they change every quarter anyway.
   */
  switchover(row, prevRow, effective, threshold, periods) {
    if (!row || !prevRow || !effective || !(row.start < effective && effective <= row.end)) return null;
    const dOld = Calc.daysBetween(row.start, effective), dNew = row.days - dOld;
    if (dOld <= 0 || dNew <= 0) return null;
    const kOld = Math.round(row.kwh * dOld / row.days), kNew = row.kwh - kOld;
    const ex = Calc.RIDERS_THAT_MOVE;
    const part = (rates, k, d) => Calc.priceAt(Object.assign({}, rates, { customer: rates.customer * d / row.days }),
      k, threshold == null ? null : threshold * d / row.days, ex);
    const split = Calc.round2(part(Calc.ratesOf(prevRow, periods), kOld, dOld) + part(Calc.ratesOf(row, periods), kNew, dNew));
    const charged = Calc.priceAt(Calc.ratesOf(row, periods), row.kwh, threshold, ex);
    return { daysBefore: dOld, daysAfter: dNew, effective, charged, split, diff: Calc.round2(charged - split) };
  },

  /* ---------- Home ---------- */
  /** Fuel rider share of a bill's charges, and whether it is the single biggest line. */
  fuelShare(row) {
    const fuel = row.charges.clauses.filter(c => c.code === 'FCA');
    if (!fuel.length) return null;
    const amt = Calc.sum(fuel.map(c => c.amount));
    const others = Calc.lines(row.charges).filter(l => l.code !== 'FCA').map(l => l.amount);
    return { share: amt / row.current, amount: amt, biggest: others.every(a => a <= amt) };
  },

  /** Missing months between consecutive bills (more than a week between one end and the next start; LUMA's next bill starts on the previous end). */
  gaps(rows) {
    const out = [];
    for (let i = 1; i < rows.length; i++) {
      const gapDays = Calc.daysBetween(rows[i - 1].end, rows[i].start);   // 0 when the bills share their reading date
      if (gapDays <= 7) continue;
      const missing = [];
      for (let ym = Calc.addMonths(rows[i - 1].ym, 1); ym < rows[i].ym; ym = Calc.addMonths(ym, 1)) missing.push(ym);
      if (!missing.length) missing.push(Calc.addMonths(rows[i - 1].ym, 1));
      out.push({ after: rows[i - 1], before: rows[i], days: gapDays, missing });
    }
    return out;
  },

  /** Previous bill and same month last year for a row: from loaded bills, else the bill's printed comparison. */
  comparisons(rows, i) {
    const r = rows[i];
    const cmp = r.comparison || {};
    let prev = null, lastYear = null;
    if (i > 0 && Calc.daysBetween(rows[i - 1].end, r.start) <= 7) {
      prev = { kwh: rows[i - 1].kwh, ym: rows[i - 1].ym, estimated: rows[i - 1].readingType === 'estimated' };
    } else if (cmp.prevMonth) {
      prev = { kwh: cmp.prevMonth.kwh, ym: Calc.addMonths(r.ym, -1), estimated: cmp.prevMonth.readingType === 'estimated', printed: true };
    }
    const ly = rows.find(x => x.ym === Calc.addMonths(r.ym, -12));
    if (ly) lastYear = { kwh: ly.kwh, ym: ly.ym, estimated: ly.readingType === 'estimated' };
    else if (cmp.sameMonthLastYear) lastYear = { kwh: cmp.sameMonthLastYear.kwh, ym: Calc.addMonths(r.ym, -12), estimated: cmp.sameMonthLastYear.readingType === 'estimated', printed: true };
    // No % change against a bill with no kWh (0, or missing from the printed comparison).
    const change = base => (base.kwh > 0 && r.kwh != null ? (r.kwh - base.kwh) / base.kwh : null);
    if (prev) prev.change = change(prev);
    if (lastYear) lastYear.change = change(lastYear);
    return { prev, lastYear };
  },

  /** What is owed beyond this period's charges (carried balance, credits). Never enters averages. */
  owed(row) {
    const b = row.balance;
    if (!b || typeof b.total !== 'number') return null;
    const carried = Calc.round2(b.total - row.raw.charges.current);
    return { total: b.total, carried, previous: b.previous, payments: b.payments, adjustments: b.adjustments };
  },

  /* ---------- Fuel Check ---------- */
  /** The market month a bill is compared with: the month its period's midpoint falls in. */
  billMonth(row) {
    const mid = Calc._ms(row.start) + Math.floor((row.days - 1) / 2) * 86400000;
    return new Date(mid).toISOString().slice(0, 7);
  },

  /** A rider's price per kWh on a bill (its lines' amounts ÷ kWh if it appears twice), or null when absent. */
  riderRate(row, code) {
    const ls = row.charges.clauses.filter(c => c.code === code);
    if (!ls.length) return null;
    if (ls.length === 1) return ls[0].rate;
    const k = Calc.sum(ls.map(c => c.kwh));
    return k ? Calc.sum(ls.map(c => c.amount)) / k : null;
  },

  /** A market series' value for month ym, shifted back by lag months; null when the month isn't in the data. */
  marketAt(prices, id, ym, lag) {
    const s = prices.series.find(x => x.id === id);
    if (!s) return null;
    const i = prices.months.indexOf(Calc.addMonths(ym, -(lag || 0)));
    return i < 0 ? null : (s.values[i] == null ? null : s.values[i]);
  },

  /** Each value as 100 × value ÷ the first value that exists; null stays null. */
  indexed(values) {
    const base = values.find(v => v != null && v !== 0);
    return values.map(v => (v == null || base == null ? null : 100 * v / base));
  },

  /** Pearson correlation over the positions where both series have a value; null with fewer than 3 pairs. */
  corr(x, y) {
    const p = x.map((v, i) => [v, y[i]]).filter(([a, b]) => a != null && b != null);
    if (p.length < 3) return null;
    const mx = Calc.mean(p.map(q => q[0])), my = Calc.mean(p.map(q => q[1]));
    let sxy = 0, sxx = 0, syy = 0;
    p.forEach(([a, b]) => { sxy += (a - mx) * (b - my); sxx += (a - mx) ** 2; syy += (b - my) ** 2; });
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
  },

  /**
   * The delay (0..maxLag months) at which a rider best follows a market series (DESIGN.md §6): the lag with the
   * highest correlation between the rider on each bill and the market price lag months before that bill's month.
   * Needs at least 12 bills; returns null otherwise. strength: 'close' (r ≥ 0.7), 'loose' (r ≥ 0.4) or 'none'.
   */
  fuelLag(rows, code, prices, id, maxLag) {
    if (rows.length < 12) return null;
    const rider = rows.map(r => Calc.riderRate(r, code));
    const byLag = [];
    for (let lag = 0; lag <= (maxLag == null ? 4 : maxLag); lag++) {
      byLag.push({ lag, r: Calc.corr(rider, rows.map(r => Calc.marketAt(prices, id, Calc.billMonth(r), lag))) });
    }
    const ok = byLag.filter(b => b.r != null);
    if (!ok.length) return null;
    const best = ok.reduce((a, b) => (b.r > a.r ? b : a));
    return { lag: best.lag, r: best.r, byLag, strength: best.r >= 0.7 ? 'close' : (best.r >= 0.4 ? 'loose' : 'none') };
  },

  /**
   * Fuel cost per kWh generated at market prices ($/kWh), for an oil steam plant and a gas combined-cycle plant
   * (DESIGN.md §5.5 "Estimate"): $/MMBtu × heat rate (Btu/kWh) ÷ 1,000,000. Oil: residual fuel oil priced at Brent
   * per barrel ÷ its heat content per barrel. Gas: Henry Hub + any shipping adder ($/MMBtu). a = assumptions
   * { oilHeatRate, gasHeatRate, residualMMBtuPerBbl, gasShipping }.
   */
  impliedFuelCost(brentPerBbl, gasPerMMBtu, a) {
    const oil = brentPerBbl == null ? null : brentPerBbl / a.residualMMBtuPerBbl * a.oilHeatRate / 1e6;
    const gas = gasPerMMBtu == null ? null : (gasPerMMBtu + (a.gasShipping || 0)) * a.gasHeatRate / 1e6;
    return { oil, gas, low: oil == null || gas == null ? null : Math.min(oil, gas), high: oil == null || gas == null ? null : Math.max(oil, gas) };
  },

  /* ---------- Everything a view needs, computed once per render ---------- */
  analyze(bills) {
    const rows = Calc.rows(bills);
    if (!rows.length) return { rows, empty: true };
    const periods = Calc.ratePeriods(rows);
    const threshold = Calc.threshold(rows);
    const pairs = Calc.pairs(rows, periods, threshold);
    const catchUpIds = new Set(pairs.map(p => p.next.id));
    rows.forEach(r => { r.isCatchUp = catchUpIds.has(r.id); });
    return {
      rows, periods, threshold, pairs,
      history: Calc.history(rows, bills),
      latest: rows[rows.length - 1],
      rateChanges: Calc.rateChanges(rows, periods, threshold),
      gaps: Calc.gaps(rows),
      estimated: rows.filter(r => r.readingType === 'estimated'),
      corrected: rows.filter(r => r.corrected)
    };
  }
};

if (typeof module !== 'undefined') module.exports = Calc;
