#!/usr/bin/env node
/* Checks js/calc.js against samples/bills.json and the sample figures quoted in
 * docs/DESIGN.md and docs/VISUAL-DESIGN.md. Run: node tools/check_calc.js
 * Node only (no npm packages). Exit code 1 on any failure.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');
const Calc = require(path.join(root, 'js', 'calc.js'));
const bills = JSON.parse(fs.readFileSync(path.join(root, 'samples', 'bills.json'), 'utf8'));

let fails = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? '  — ' + detail : ''));
  if (!ok) fails++;
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const A = Calc.analyze(bills);

check('24 bills → 24 rows (corrected bill replaced, not added)', A.rows.length === 24, A.rows.length + ' rows');
check('every sample reconciles', bills.every(b => Calc.reconcile(b).length === 0));

// Corrected bill: Jan 2026 (bill_2025-12-12) is rebilled by the Mar 2026 bill.
const jan = A.rows.find(r => r.id === 'bill_2025-12-12');
check('corrected bill uses the rebilled amount', jan.corrected && jan.current === 307.3, jan.current + ' (was ' + (jan.corrected && jan.corrected.oldAmount) + ')');
check('corrected bill lists what changed', jan.corrected.changed.length === 1 && jan.corrected.changed[0].code === 'FCA',
  JSON.stringify(jan.corrected.changed.map(c => c.code)));

// Without the original bill, the rebilled period stands in for it with the same days (LUMA: between the reading dates).
const orig = bills.find(b => b.id === 'bill_2025-12-12');
const standIn = Calc.analyze(bills.filter(b => b.id !== orig.id)).rows.find(r => r.id === orig.id);
check('stand-in for a corrected period has the original\'s days', standIn && standIn.standIn && standIn.days === orig.period.days, standIn && standIn.days + ' vs ' + orig.period.days);

// Pricing each bill at its own rates reproduces its charges.
const mism = A.rows.filter(r => Calc.priceAt(Calc.ratesOf(r, A.periods), r.kwh, A.threshold) !== r.current);
check('priceAt(own rates, own kWh) = charges for every bill', mism.length === 0, mism.map(r => r.id).join(', '));

check('threshold read from the bills = 425', A.threshold === 425, String(A.threshold));
check('two rate periods (F1 → F2)', A.periods.length === 2 && A.periods[0].label === 'F1' && A.periods[1].label === 'F2',
  A.periods.map(p => p.label + ' ' + p.from + '–' + p.to).join(', '));

// Rate change flag: +4.8% leaving out fuel and purchased power, +0.3% all-in (DESIGN.md §5.1).
const rc = A.rateChanges[0];
check('rate change % without fuel/purchased power ≈ +4.8%', rc && near(rc.pct, 0.048, 0.0005), (rc.pct * 100).toFixed(2) + '%');
check('rate change % all-in ≈ +0.3%', rc && near(rc.pctAll, 0.003, 0.0005), (rc.pctAll * 100).toFixed(2) + '%');

// Estimate → catch-up pairs (DESIGN.md §5.3, §6).
check('two estimate → catch-up pairs', A.pairs.length === 2);
const [p1, p2] = A.pairs;
check('pair 1: 790 estimated → 2,080 actual', p1.est.kwh === 790 && p1.next.kwh === 2080);
check('pair 1 factor ≈ 1.75× usual', near(p1.factor, 1.75, 0.005), p1.factor.toFixed(3));
check('pair 2 factor ≈ 1.36× usual (missed by the old 1.4× rule)', near(p2.factor, 1.36, 0.005), p2.factor.toFixed(3));
check('pair 1 estimation cost = $0.00', p1.cost.cost === 0, p1.cost.cost.toFixed(2));
check('pair 2 estimation cost = $2.42', p2.cost.cost === 2.42, p2.cost.cost.toFixed(2));

// Tier split (VISUAL-DESIGN.md §7): "+0.62¢ above 425 · ≈ $5.47/mo" in F1, same price in F2.
const tiers = Calc.tiers(A.rows, A.periods);
check('F1 tier premium = 0.62¢', near(tiers[0].premium, 0.0062, 1e-9), (tiers[0].premium * 100).toFixed(3) + '¢');
check('F1 premium ≈ $5.47 a month', near(tiers[0].premiumMonthly, 5.47, 0.005), tiers[0].premiumMonthly.toFixed(3));
check('F2 has no tier premium', tiers[1].premium === 0);

// Home comparisons on the latest bill: "↑ 55% vs Sep", "↑ 26% vs Oct 2025".
const cmp = Calc.comparisons(A.rows, A.rows.length - 1);
check('latest vs previous bill ≈ +55%, previous was estimated', near(cmp.prev.change, 0.548, 0.001) && cmp.prev.estimated, (cmp.prev.change * 100).toFixed(1) + '%');
check('latest vs same month last year ≈ +26%', near(cmp.lastYear.change, 0.262, 0.001), (cmp.lastYear.change * 100).toFixed(1) + '%');
// A previous bill with 0 kWh gives no % change (null), never Infinity or NaN.
const zeroRows = Calc.rows(bills.map(b => (b.id === A.rows[A.rows.length - 2].id ? Object.assign({}, b, { kwh: 0 }) : b)));
const zeroCmp = Calc.comparisons(zeroRows, zeroRows.length - 1);
check('no % change against a 0-kWh previous bill', zeroCmp.prev.change === null && near(zeroCmp.lastYear.change, 0.262, 0.001), String(zeroCmp.prev.change));

// "Doesn't add up" is only a reconcile() failure, not any warning.
check('failsReconcile: reconcile codes only',
  Calc.failsReconcile(['total']) && Calc.failsReconcile(['line:FCA']) && !Calc.failsReconcile(['parse:comparison-missing']) &&
  !Calc.failsReconcile([]) && !Calc.failsReconcile(undefined));

// Totals owed: two carried balances in the samples (bills ending Jul 2025 and Jul 2026 unpaid).
const carried = A.rows.map(r => Calc.owed(r)).filter(o => o && o.carried > 0.005);
check('two bills carry an unpaid balance', carried.length === 2, carried.map(o => o.carried).join(', '));
check('latest bill: nothing carried over', Calc.owed(A.latest).carried === 0);

// Consumption KPIs.
const k = Calc.kpis(A.rows, A.pairs);
check('highest/lowest leave out the 4 pair bills', k.excluded === 4 && k.highest.readingType === 'actual' && !k.highest.isCatchUp);
// Consumption chart (#59): one slot per month, oldest to newest, latest 24 months at most.
const tl = Calc.timeline(A.rows, A.pairs, 24);
check('timeline: 24 slots Nov 2024 → Oct 2026, in order', tl.length === 24 && tl[0].ym === '2024-11' && tl[23].ym === '2026-10' &&
  tl.every((s, i) => i === 0 || s.ym > tl[i - 1].ym), tl.length && (tl[0].ym + ' … ' + tl[tl.length - 1].ym));
const pair0 = A.pairs[0];
check('timeline: an estimate and its catch-up share combined kWh a day', near(tl.find(s => s.row === pair0.est).value, pair0.combinedKwhDay, 1e-9) &&
  near(tl.find(s => s.row === pair0.next).value, pair0.combinedKwhDay, 1e-9));
const A6 = Calc.analyze(bills.filter(b => b.period.end.slice(0, 7) >= '2025-09' && b.period.end.slice(0, 7) <= '2026-02'));
const tl6 = Calc.timeline(A6.rows, A6.pairs, 24);
check('timeline: six bills across New Year run Sep 2025 → Feb 2026', tl6.map(s => s.ym).join() === '2025-09,2025-10,2025-11,2025-12,2026-01,2026-02',
  tl6.map(s => s.ym).join());
check('timeline: 12-month cap keeps the latest months', Calc.timeline(A.rows, A.pairs, 12).map(s => s.ym).join() === tl.slice(12).map(s => s.ym).join());
const tlGap = Calc.timeline(Calc.rows(bills.filter(b => b.id !== 'bill_2026-02-11')), [], 24);
check('timeline: a missing bill keeps an empty slot', tlGap.length === 24 && tlGap.filter(s => s.value == null).map(s => s.ym).join() === '2026-03',
  tlGap.filter(s => s.value == null).map(s => s.ym).join());
check('timeline: no bills → no slots', Calc.timeline([], [], 24).length === 0);
// Reading dates drift and a short February fits no period end, so two bills can end in the same month
// (illustrative dates): both keep a bar and no month shows as missing, as Calc.gaps finds no gap.
const tRow = (start, end, kwh) => { const days = Calc.daysBetween(start, end) + 1;
  return { id: 'bill_' + start, start, end, days, ym: end.slice(0, 7), kwh, kwhDay: kwh / days }; };
const drift = [tRow('2025-12-02', '2026-01-01', 400), tRow('2026-01-02', '2026-01-31', 600),
  tRow('2026-02-01', '2026-03-02', 450), tRow('2026-03-03', '2026-04-01', 420)];
const tlDrift = Calc.timeline(drift, [], 24);
check('timeline: two bills ending in the same month both keep a bar, no empty slot', Calc.gaps(drift).length === 0 &&
  tlDrift.length === 4 && tlDrift.every((x, i) => x.row === drift[i]), tlDrift.map(x => x.ym + (x.row ? '' : ' (empty)')).join());
const tr = Calc.trend(A.rows, A.pairs);
check('trend computed over 12 bills', tr && tr.n === 12, tr && (tr.dir + ' ' + (tr.rel * 100).toFixed(1) + '%'));
check('no gaps in the samples', A.gaps.length === 0);
const gapTest = Calc.gaps(Calc.rows(bills.filter(b => b.id !== 'bill_2026-02-11')));
check('gap detected when a bill is removed', gapTest.length === 1 && gapTest[0].missing.join() === '2026-03', JSON.stringify(gapTest.map(g => g.missing)));

check('YoY rows: 12 (Nov 2025 → Oct 2026)', Calc.yoy(A.rows, A.pairs).length === 12);

// Costs (DESIGN.md §5.4): five pieces that add up to each bill; line items that start and end; the rate change.
const brk = A.rows.map(r => Calc.breakdown(r));
check('cost pieces add up to every bill\'s charges', A.rows.every((r, i) =>
  Math.abs(Calc.round2(Calc.sum(Object.values(brk[i].groups))) - r.current) <= 0.011));
const lb = brk[brk.length - 1];
check('latest bill: fuel + purchased power = $289.07 (59%)', lb.moving === 289.07 && near(lb.movingShare, 0.587, 0.001),
  lb.moving + ' · ' + (lb.movingShare * 100).toFixed(1) + '%');
const items = Calc.lineItems(A.rows);
check('10 line items (both base tiers are one)', items.length === 10, items.map(it => it.key).join(', '));
const pen = items.find(it => it.key === 'PENSIONES');
check('Pensions started Sep 2025 and ended Jun 2026 (10 bills)', pen && pen.started.ym === '2025-09' && pen.ended.ym === '2026-06' && pen.n === 10,
  pen && (pen.started.ym + ' → ' + pen.ended.ym + ', ' + pen.n));
const base = items.find(it => it.key === 'BASE');
check('base energy now 8.648¢ for every kWh (tier 2 = tier 1)', base.latest === 0.08648 && base.latestT2 === 0.08648);
const cr = Calc.compareRates(rc.prevRow, rc.row);
check('what changed: fixed charge $4 → $8, two riders removed',
  cr.find(c => c.code === 'CUSTOMER').after === 8 && cr.filter(c => c.after == null).map(c => c.code).join() === 'PENSIONES,PROVISIONAL');
const sw = Calc.switchover(rc.row, rc.prevRow, '2026-07-01', A.threshold, A.periods);
check('switchover: 20 of 30 days before Jul 1, a day split ≈ $5.75 less', sw && sw.daysBefore === 20 && sw.daysAfter === 10 && sw.diff === 5.75,
  sw && (sw.daysBefore + '/' + (sw.daysBefore + sw.daysAfter) + ' days, ' + sw.diff));
check('no switchover for a bill that starts after the change', Calc.switchover(A.latest, A.rows[A.rows.length - 2], '2026-07-01', A.threshold, A.periods) === null);
// Fuel Check (DESIGN.md §5.5, §6): bill ↔ market month, the delay finder and the estimate.
// The data files are browser scripts (const NAME = {...}); run each in a fresh context and read its value.
const loadJs = (file, name) => require('vm').runInNewContext(fs.readFileSync(path.join(root, file), 'utf8') + '\n' + name, {});
const FP = loadJs('fuel-prices/eia-monthly.js', 'FUEL_PRICES'), HR = loadJs('reference/heat-rates.js', 'HEAT_RATES');
check('fuel prices: 36 months, 4 EIA series', FP.months.length === 36 && FP.series.length === 4 && FP.series.every(s => s.values.length === 36),
  FP.months[0] + ' → ' + FP.months[35]);
check('a bill is matched to the month of its midpoint', Calc.billMonth(A.rows[0]) === '2024-10' && Calc.billMonth(A.latest) === '2026-09',
  Calc.billMonth(A.rows[0]) + ', ' + Calc.billMonth(A.latest));
check('fuel rider on the latest bill = 11.01¢', Calc.riderRate(A.latest, 'FCA') === 0.1101);
check('indexed series start at 100', Calc.indexed([null, 4, 6])[1] === 100 && Calc.indexed([null, 4, 6])[2] === 150 && Calc.indexed([null, 4, 6])[0] === null);
check('fuel lag needs 12 bills', Calc.fuelLag(A.rows.slice(0, 11), 'FCA', FP, 'brent') === null);
// A rider built as Brent two months earlier must come out as a 2-month delay with r ≈ 1.
const shifted = A.rows.map(r => Object.assign({}, r, { charges: Object.assign({}, r.charges, {
  clauses: [{ code: 'FCA', kwh: r.kwh, rate: Calc.marketAt(FP, 'brent', Calc.billMonth(r), 2) / 1000, amount: 0 }] }) }));
const lagT = Calc.fuelLag(shifted, 'FCA', FP, 'brent');
check('fuel lag finds a known 2-month delay', lagT && lagT.lag === 2 && lagT.r > 0.999 && lagT.strength === 'close', lagT && (lagT.lag + ' months, r ' + lagT.r.toFixed(3)));
const lagS = Calc.fuelLag(A.rows, 'FCA', FP, 'brent');
check('synthetic samples: fuel charge has no clear pattern vs Brent', lagS && lagS.strength === 'none', lagS && ('r ' + lagS.r.toFixed(2)));
const asm = { oilHeatRate: HR.heatRates.oilSteam.value, gasHeatRate: HR.heatRates.gasCombinedCycle.value,
  residualMMBtuPerBbl: HR.heatContent.residual.value, gasShipping: 0 };
const ic = Calc.impliedFuelCost(123.93, 2.99, asm);
check('estimate at Oct 2026 prices: oil plant ≈ 20.3¢, gas plant ≈ 2.25¢ per kWh', near(ic.oil, 0.2034, 0.0001) && near(ic.gas, 0.02253, 0.00001) && ic.low === ic.gas,
  (ic.oil * 100).toFixed(2) + '¢, ' + (ic.gas * 100).toFixed(3) + '¢');
check('gas shipping adds to the gas plant only', near(Calc.impliedFuelCost(123.93, 2.99, Object.assign({}, asm, { gasShipping: 5 })).gas, (2.99 + 5) * 7535 / 1e6, 1e-9));
// Consumption benchmark (Q21): the stored kWh a month must match EIA's sales ÷ customers, the two years averaged.
const HK = require('vm').runInNewContext(fs.readFileSync(path.join(root, 'reference', 'household-kwh.js'), 'utf8') + '\nReference.householdKwh', { window: {} });
const bench = HK.rows.find(r => r.id === HK.benchmark);
const derived = Calc.mean(bench.years.map(y => y.salesMWh * 1000 / y.customers / 12));
check('benchmark = EIA 2023–24 average ≈ 460 kWh a month', Math.round(derived) === bench.kwhPerMonth && bench.kwhPerMonth === 460,
  derived.toFixed(1) + ' kWh/mo, ' + (bench.kwhPerMonth / HK.daysPerMonth).toFixed(2) + ' kWh/day');

// The user's edits (#79): the bill as read is never changed; only differing fields are kept; pages read them applied.
{
  const b0 = bills[20];
  const before = JSON.stringify(b0);
  const ed = JSON.parse(before);
  ed.kwh += 20; ed.meter.curr += 20;
  ed.charges.clauses[0].amount = Calc.round2(ed.charges.clauses[0].amount + 1);
  const ov = Calc.diffEdits(b0, ed);
  check('diffEdits keeps only the changed fields', JSON.stringify(Object.keys(ov).sort()) === JSON.stringify(['charges.clauses', 'kwh', 'meter.curr']), Object.keys(ov).join(', '));
  check('countEdits counts fields and changed line cells', Calc.countEdits(b0, ov) === 3, String(Calc.countEdits(b0, ov)));
  check('no edits → empty diff', Object.keys(Calc.diffEdits(b0, JSON.parse(before))).length === 0);
  const e = Calc.applyEdits(b0, ov);
  check('applyEdits never changes the bill as read', JSON.stringify(b0) === before);
  check('applyEdits applies the fields', e.kwh === b0.kwh + 20 && e.meter.curr === b0.meter.curr + 20 && e.edited === true);
  check('applyEdits recomputes the clause subtotal', near(e.charges.clausesSubtotal, b0.charges.clausesSubtotal + 1, 0.001), e.charges.clausesSubtotal + ' vs ' + b0.charges.clausesSubtotal);
  check('an edited line that no longer adds up is flagged', Calc.failsReconcile(e.warnings) && !Calc.failsReconcile(b0.warnings), JSON.stringify(e.warnings));
  check('no edits → the same bill object', Calc.applyEdits(b0, {}) === b0 && Calc.applyEdits(b0, null) === b0);
  const rows = Calc.analyze(Calc.editedBills(bills, { [b0.id]: ov })).rows;
  const r = rows.find(x => x.id === b0.id);
  check('analysis reads the edited kWh and marks the row', r.kwh === b0.kwh + 20 && r.edited && rows.filter(x => x.edited).length === 1);
  // A month a later bill corrected: its kWh and charges come from the correction, so edits to them are ignored.
  const corrector = bills.find(b => (b.adjustments || []).length);
  const cid = corrector.adjustments[0].replacesBillId;
  check('correctedBy finds the month a later bill corrects', (Calc.correctedBy(bills)[cid] || {}).id === corrector.id && !Calc.correctedBy(bills)[corrector.id]);
  const cb = Calc.editedBills(bills, { [cid]: { kwh: 1, 'charges.current': 1, 'period.days': 40 } }).find(b => b.id === cid);
  check('on a corrected month, only edits outside kWh and charges apply', cb.edited && cb.period.days === 40 && cb.kwh !== 1 && cb.charges.current !== 1);
  check('a corrected month with only kWh edits is not marked edited', !Calc.analyze(Calc.editedBills(bills, { [cid]: { kwh: 1 } })).rows.find(r => r.id === cid).edited);
  check('unknown paths in stored edits are ignored', Calc.applyEdits(b0, { 'period.start': '1999-01-01' }).period.start === b0.period.start);
}

// The 13-month history printed on each bill (#104).
{
  check('with all 24 bills, only the 12 months before the first bill come from a printed history, and no history disagrees with a bill',
    A.history.months.length === 12 && A.history.months[0].ym === '2023-11' && A.history.months[11].ym === '2024-10' && A.history.conflicts.length === 0 && A.history.differs.length === 0,
    A.history.months.map(m => m.ym).join(',') + ' ' + JSON.stringify(A.history.conflicts.slice(0, 2)));
  const one = Calc.analyze(bills.slice(-1));
  check('one bill → the 12 months before it from its printed history, oldest first, never its own month',
    one.history.months.length === 12 && one.history.months[0].ym === '2025-10' && one.history.months[11].ym === '2026-09' && one.history.months.every(m => m.fromYm === '2026-10' && m.history),
    one.history.months.map(m => m.ym).join(','));
  const tl = Calc.timeline(one.rows, one.pairs, 24, one.history);
  check('timeline fills the months before the bill at the calendar month\'s days', tl.length === 13 && tl.slice(0, 12).every(x => x.history && x.row === null && near(x.value, x.history.kwh / Calc.daysInMonth(x.ym), 1e-9)) && tl[12].row === one.rows[0],
    tl.map(x => x.ym + (x.history ? 'h' : 'b')).join(' '));
  check('timeline without history is unchanged', Calc.timeline(one.rows, one.pairs, 24).length === 1);
  check('daysInMonth: Feb 2024 = 29, Feb 2025 = 28, Dec = 31', Calc.daysInMonth('2024-02') === 29 && Calc.daysInMonth('2025-02') === 28 && Calc.daysInMonth('2025-12') === 31);
  // Two bills a year apart: the newer bill's history wins the months both cover; the older fills the months only it reaches.
  const two = Calc.analyze([bills[12], bills[23]]);
  const from = {}; two.history.months.forEach(m => { from[m.ym] = m.fromYm; });
  check('two bills: the newer history wins the shared month, the older fills what only it reaches',
    two.history.months.length === 22 && from['2025-10'] === '2026-10' && from['2025-09'] === '2025-11' && from['2024-11'] === '2025-11' && !from['2025-11'] && !from['2026-10'],
    JSON.stringify(from));
  // A disagreement: the newer bill's history says something else about a month with no bill of its own, and about a month with one.
  const alt = JSON.parse(JSON.stringify(bills[23]));
  alt.history13.find(h => h.ym === '2025-10').kwh += 50;          // history-only month: both histories cover it
  alt.history13.find(h => h.ym === '2025-11').kwh += 7;           // 2025-11 has its own bill
  const d = Calc.analyze([bills[12], alt]);
  check('history-only month two histories disagree about: the newest is used and the difference is listed',
    d.history.months.find(m => m.ym === '2025-10').kwh === bills[23].history13.find(h => h.ym === '2025-10').kwh + 50
      && d.history.differs.length === 1 && d.history.differs[0].ym === '2025-10' && d.history.differs[0].fromYm === '2026-10' && d.history.differs[0].otherYm === '2025-11',
    JSON.stringify(d.history.differs));
  check('a month with its own bill: the bill wins and the printed history\'s disagreement is listed',
    d.rows.find(r => r.ym === '2025-11').kwh === bills[12].kwh && d.history.conflicts.length === 1 && d.history.conflicts[0].ym === '2025-11' && d.history.conflicts[0].fromYm === '2026-10' && d.history.conflicts[0].printed === bills[12].kwh + 7,
    JSON.stringify(d.history.conflicts));
  const hr = Calc.historyRow(one.history.months[0]);
  check('historyRow: kWh, price, kWh a day, no reading type', hr.kwh === one.history.months[0].kwh && hr.allIn === one.history.months[0].costPerKwh && hr.readingType === 'unknown' && hr.history && near(hr.kwhDay, hr.kwh / 31, 1e-9));
}

console.log(fails ? '\n' + fails + ' check(s) failed' : '\nAll calc checks passed');
process.exit(fails ? 1 : 0);
