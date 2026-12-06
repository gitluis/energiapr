#!/usr/bin/env node
/* Checks js/parser-luma.js against samples/bills.json. Run: node tools/check_parser.js
 *
 * Each sample is rendered as TEXT in the line layout
 * docs/BILL-FORMATS.md records for the LUMA bill ("<label>  <kWh> kWh x $<rate>  $<amount>",
 * the "Consumo kWh Días" meter row, page-3 account detail), then parsed back and compared
 * with the sample. That proves the parser is self-consistent and handles the variants below;
 * only the owner's real bills can prove the layout assumptions (CLAUDE.md §8).
 *
 *   --print <YYYY-MM> [--dates mdy|dmy|dmmmy]   prints the synthetic text of one sample
 *                                               (tools/samplepdf.py turns it into the example PDFs in
 *                                               samples/pdf/, and tools/check_app.py into a test PDF)
 *   --items <YYYY-MM>                            prints page 4's positioned items (the printed history) as JSON
 * Node only (no npm packages). Exit code 1 on any failure.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');
global.Profile = require(path.join(root, 'js', 'profile-luma.js'));
const Calc = require(path.join(root, 'js', 'calc.js'));
const Parser = require(path.join(root, 'js', 'parser-luma.js'));
const Fingerprint = require(path.join(root, 'js', 'bill-hash.js'));
const ACCOUNT = '1234567890';   // invented
const bills = JSON.parse(fs.readFileSync(path.join(root, 'samples', 'bills.json'), 'utf8'));

/* ---------- Synthetic text of a bill (layout per docs/BILL-FORMATS.md; every figure from the sample) ---------- */
const money = v => (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const int = v => v.toLocaleString('en-US');
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function fmtDate(iso, style) {
  const [y, m, d] = iso.split('-');
  if (style === 'dmy') return `${d}/${m}/${y}`;
  if (style === 'dmmmy') return `${d}/${MES[+m - 1]}/${y}`;
  return `${m}/${d}/${y}`;                      // mdy (default)
}
function chargeLines(ch) {
  const out = [`Cargo por Cliente ${money(ch.customer.amount)}`];
  const t = ch.consumption;
  out.push(`Cargo por Consumo ${int(t.kwh)} kWh x $${t.rate} ${money(t.amount)}`);
  if (ch.consumptionAdd) out.push(`Cargo por Consumo Adicional ${int(ch.consumptionAdd.kwh)} kWh x $${ch.consumptionAdd.rate} ${money(ch.consumptionAdd.amount)}`);
  ch.clauses.forEach(c => out.push(`${c.label} ${int(c.kwh)} kWh x $${c.rate} ${money(c.amount)}`));
  return out;
}
function textOf(b, o) {
  o = o || {};
  const D = iso => fmtDate(iso, o.dates);
  const marker = b.meter.readingType === 'actual' ? Profile.markers.actual : (b.meter.readingType === 'estimated' ? Profile.markers.estimated : 'X');
  const p1 = [
    'LUMA Energy', 'Nombre Inventado Pérez',
    `Número de cuenta: ${ACCOUNT} Ciclo: ${b.account.cycle} Página 1 de 4`,
    o.stacked ? 'Fecha de factura' : `Fecha de factura: ${D(b.period.issued)}`
  ];
  if (o.stacked) p1.push(D(b.period.issued));
  p1.push(`Tarifa: ${b.account.tariffLabel}`, `Total a pagar ${money(b.balance.total)}`,
    o.stacked ? 'Fecha de vencimiento' : `Fecha de vencimiento: ${D(b.period.due)}`);
  if (o.stacked) p1.push(D(b.period.due));
  p1.push(`Consumo (kWh) ${int(b.kwh)}`);
  const cmp = b.comparison || {};
  if (cmp.sameMonthLastYear) p1.push(`Mismo mes año anterior ${int(cmp.sameMonthLastYear.kwh)} kWh $${cmp.sameMonthLastYear.rate.toFixed(4)}/kWh`);   // printed to four decimals
  if (cmp.prevMonth) p1.push(`Mes anterior ${int(cmp.prevMonth.kwh)} kWh $${cmp.prevMonth.rate.toFixed(4)}/kWh`);
  p1.push('Dirección de servicio: CALLE INVENTADA 123', 'SAN JUAN PR 00901');
  const p2 = ['Explicación de los cargos', 'Ley 57-2014: puede objetar su factura antes de la fecha de vencimiento.'];
  const col2 = o.twoColumns ? ['Tarifa Base – Cargo Fijo 1.6%', 'Tarifa Base – Cargo Variable 20.1%', 'Cargo de Combustible 40.2%', 'Compra de Energía 17.9%', 'Subsidios, CILTA y Otros 20.2%'] : [];
  const bal = b.balance;
  const p3 = ['Detalle de la cuenta',
    `${bal.previous > 0 && bal.payments === 0 ? 'Balance Pague Inmediatamente' : 'Balance anterior'} ${money(bal.previous)} ${col2[0] || ''}`.trim(),
    `Pagos recibidos - Gracias ${money(o.unsignedPayments ? Math.abs(bal.payments) : bal.payments)} ${col2[1] || ''}`.trim()];
  if (b.adjustments && b.adjustments.length) {
    p3.push(`Ajuste de Factura ${money(bal.adjustments)} ${col2[2] || ''}`.trim());
    b.adjustments.forEach(a => {
      p3.push(`Cargos Cancelados ${D(a.periodStart)} - ${D(a.periodEnd)} ${money(a.cancelled.amount)}`);
      p3.push(`Cargos Refacturados ${D(a.periodStart)} - ${D(a.periodEnd)} ${money(a.rebilled.amount)}`);
    });
  }
  if (!o.noCurrent) p3.push(`Cargos corrientes ${money(b.charges.current)} ${col2[3] || ''}`.trim());
  p3.push(`Total a pagar ${money(bal.total)} ${col2[4] || ''}`.trim());
  if (bal.deposit != null) p3.push(`Depósito ${money(bal.deposit)}`);
  if (!o.noPeriodLine) p3.push(`Período de facturación: ${D(b.period.start)} - ${D(b.period.end)}`);
  p3.push('Número de contador Fecha de lectura anterior Fecha de lectura actual Lectura anterior Lectura actual Constante Consumo kWh Días');
  const prevRead = b.period.start;   // LUMA: the period starts on the previous reading date
  p3.push(`123456789 ${D(prevRead)} ${D(b.period.end)} ${int(b.meter.prev)} ${int(b.meter.curr)} ${marker} ${b.meter.constant} ${int(b.kwh)} ${b.period.days}`);
  p3.push('Detalle de los cargos corrientes');
  p3.push(...chargeLines(b.charges));
  if (o.unknownClause) p3.push('Cláusula NUEVA-Algo que no existe 960 kWh x $0.001 $0.96');
  p3.push(`Subtotal ${money(b.charges.serviceSubtotal)}`);
  if (!o.noCurrent) p3.push(`Cargos corrientes ${money(b.charges.current)}`);
  const full = (b.history13 || []).length === 13 && !o.noHistory;   // a real bill always prints 13 months
  const p4 = full ? ['Historial de consumo (kWh)', 'Lectura Estimado Ajustado', 'Costo por kWh'] : ['Lectura Estimado Ajustado'];
  const pages = [p1, p2, p3, p4];
  (b.adjustments || []).forEach(a => {
    const p5 = [`Detalle de Cargos Cancelados ${D(a.periodStart)} - ${D(a.periodEnd)}`, `Razón de cancelación: ${a.reason}`];
    p5.push(...chargeLines(a.rebilled.charges).map((l, i) => i === 0 ? l : l));   // cancelled lines mirror the rebilled kWh in the sample
    // The sample only records the cancelled amount, so render it as its own line set at the old FCA rate:
    p5.length = 2;
    const old = JSON.parse(JSON.stringify(a.rebilled.charges));
    const fca = old.clauses.find(c => c.code === 'FCA');
    const delta = Calc.round2(-a.cancelled.amount - a.rebilled.amount);
    fca.amount = Calc.round2(fca.amount + delta); fca.rate = +(fca.amount / fca.kwh).toFixed(6);
    p5.push(...chargeLines(old));
    const p6 = [`Detalle de Cargos Refacturados ${D(a.periodStart)} - ${D(a.periodEnd)}`];
    p6.push(...chargeLines(a.rebilled.charges));
    pages.push(p5, p6);
  });
  return pages;
}
/**
 * Page 4 as positioned text items (what PdfText.extract's `items` gives the parser), shaped like the real page
 * (docs/BILL-FORMATS.md, page 4; verified on real bills of both formats, 2026-11-18): two charts, each with its own
 * heading and its own row of 13 month labels, the year only on the first and last ("oct-25 nov … oct-26"). The kWh
 * chart's bar values come out grouped by bar height (not month order); its y-axis ticks ("#,###", "###", "#") sit
 * left of the first label and the reading-type legend sits under its labels. The cost chart below has "$#.##"
 * values near one height, "#.##" ticks on its own y axis and its own label row.
 * Options: o.costStyle 'dollars' (default "$0.27") | 'cents' ("26.91¢"); o.yearOnEvery labels every month "mmm-yy".
 */
function itemsOf(b, o) {
  o = o || {};
  const h = b.history13 || [];
  if (h.length !== 13 || o.noHistory) return null;
  const items = [];
  const it = (s, x, y, w) => items.push({ s, x, y, w: w || s.length * 5, h: 7 });
  const x0 = 110, step = 35;
  const labels = y => h.forEach((m, i) => {
    const mo = MES[+m.ym.slice(5, 7) - 1];
    const label = (i === 0 || i === 12 || o.yearOnEvery) ? `${mo}-${m.ym.slice(2, 4)}` : mo;
    it(label, x0 + i * step, y, label.length > 3 ? 18 : 10);
  });
  it('Resumen de consumo', 404, 759, 36);
  it('$999.99', 404, 759, 36);                       // figures above the heading: not part of either chart
  it('Historial de consumo (kWh)', 235, 719, 163);
  [2000, 1500, 1000, 500].forEach((v, i) => it(int(v), 82, 693 - i * 16, 14));   // kWh y-axis ticks, left of the first label
  [300, 200, 100].forEach((v, i) => it(String(v), 86, 631 - i * 16, 10));
  it('0', 93, 584, 4);
  // bar values, tallest first, each a little right of its bar's centre
  h.map((m, i) => ({ m, i })).sort((a, b) => b.m.kwh - a.m.kwh).forEach(({ m, i }) => it(int(m.kwh), x0 + i * step + 2, 640 + m.kwh / 50, 14));
  labels(578);
  it('Lectura', 266, 555, 19); it('Estimado', 319, 555, 24); it('Ajustado', 373, 555, 23);   // legend, under the kWh labels
  it('Costo por kWh', 310, 531, 49);
  it('Costo', 79, 520, 16);
  [0.3, 0.25, 0.2, 0.15, 0.1, 0.05, 0].forEach((v, i) => it(v.toFixed(2), 81, 500 - i * 14, 12));   // cost y-axis ticks
  h.forEach((m, i) => it(o.costStyle === 'cents' ? (m.costPerKwh * 100).toFixed(2) + '¢' : '$' + m.costPerKwh.toFixed(2), x0 + i * step, 500 + (i % 3) * 3, 14));
  labels(411);
  it('ID localidad 12345', 60, 20, 80);
  const pages = textOf(b, o);
  const out = pages.map(() => []);
  out[3] = items;
  return out;
}

/* ---------- CLI: --print ---------- */
const argv = process.argv.slice(2);
if (argv[0] === '--print') {
  const ym = argv[1];
  const b = bills.find(x => x.period.end.slice(0, 7) === ym);
  if (!b) { console.error('no sample ends in ' + ym); process.exit(2); }
  const di = argv.indexOf('--dates');
  const pages = textOf(b, { dates: di > 0 ? argv[di + 1] : 'mdy' });
  process.stdout.write(pages.map(p => p.join('\n')).join('\n\f\n') + '\n');
  process.exit(0);
}
if (argv[0] === '--items') {
  const b = bills.find(x => x.period.end.slice(0, 7) === argv[1]);
  if (!b) { console.error('no sample ends in ' + argv[1]); process.exit(2); }
  const items = itemsOf(b);
  process.stdout.write(JSON.stringify(items ? items[3] : []) + '\n');
  process.exit(0);
}

/* ---------- Checks ---------- */
let fails = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? '  — ' + detail : ''));
  if (!ok) fails++;
}
const canon = v => Array.isArray(v) ? v.map(canon) : (v && typeof v === 'object' ? Object.keys(v).sort().reduce((o, k) => { o[k] = canon(v[k]); return o; }, {}) : v);
const eq = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const stripLineLabels = ch => Object.assign({}, ch, { clauses: ch.clauses.map(c => ({ code: c.code, label: c.label, kwh: c.kwh, rate: c.rate, amount: c.amount })) });

function compare(b, r, tag) {
  const p = r.bill;
  const probs = [];
  if (!p) return ['no bill (' + r.failed + ')'];
  if (p.id !== b.id) probs.push('id ' + p.id);
  ['start', 'end', 'days', 'issued', 'due'].forEach(k => { if (p.period[k] !== b.period[k]) probs.push('period.' + k + ' ' + p.period[k]); });
  if (p.kwh !== b.kwh) probs.push('kwh ' + p.kwh);
  ['prev', 'curr', 'constant', 'readingType'].forEach(k => { if (p.meter[k] !== b.meter[k]) probs.push('meter.' + k + ' ' + p.meter[k]); });
  if ('number' in p.meter) probs.push('meter.number kept');
  if (!eq(stripLineLabels(p.charges), stripLineLabels(b.charges))) probs.push('charges differ: ' + JSON.stringify(p.charges).slice(0, 200));
  if (p.account.number !== ACCOUNT) probs.push('account ' + p.account.number);
  if (p.account.cycle !== b.account.cycle) probs.push('cycle ' + p.account.cycle);
  if (p.account.tariff !== b.account.tariff) probs.push('tariff ' + p.account.tariff);
  ['previous', 'payments', 'adjustments', 'total', 'deposit'].forEach(k => { if (p.balance[k] !== b.balance[k]) probs.push('balance.' + k + ' ' + p.balance[k]); });
  if (p.source.billFormat !== b.source.billFormat) probs.push('format ' + p.source.billFormat);
  const cmp = b.comparison || {};
  ['prevMonth', 'sameMonthLastYear'].forEach(k => {
    if (cmp[k] && (!p.comparison[k] || p.comparison[k].kwh !== cmp[k].kwh || p.comparison[k].rate !== cmp[k].rate)) probs.push('comparison.' + k + ' ' + JSON.stringify(p.comparison[k]));
  });
  if (Calc.reconcile(p).length) probs.push('does not reconcile: ' + Calc.reconcile(p).join(','));
  if (r.warnings.length) probs.push('warnings: ' + r.warnings.join(','));
  const hist = (b.history13 || []).length === 13 ? b.history13.map(m => ({ ym: m.ym, kwh: m.kwh, type: 'unknown', costPerKwh: +m.costPerKwh.toFixed(2) })) : [];
  if (!eq(p.history13, hist)) probs.push('history13 differs: ' + JSON.stringify(p.history13).slice(0, 120));
  return probs;
}

// 1. Every sample round-trips, in the three date styles.
['mdy', 'dmy', 'dmmmy'].forEach(style => {
  const bad = [];
  bills.forEach(b => {
    const r = Parser.parse(textOf(b, { dates: style }), { file: b.source.file, items: itemsOf(b, { dates: style }) });
    const probs = compare(b, r);
    if (probs.length) bad.push(b.id + ': ' + probs.join('; '));
  });
  check(`all ${bills.length} samples round-trip through the parser (${style} dates)`, bad.length === 0, bad.slice(0, 3).join(' | '));
});

// 1a. A rider line's code (#79): only a "Cláusula …" line takes a code from its label, as the parser and the
// review card's save (ImportView.finish) both give it, so an unchanged line never reads as an edit.
check('lineCode: a Cláusula line takes its code, any other line is OTHER',
  Parser.lineCode('Cláusula de compra de combustible (FCA)') === 'FCA' && Parser.lineCode('Ajuste provisional') === 'OTHER' && Parser.lineCode('') === 'OTHER');

// 1b. Page 4's history (#104): paired with the months by position, whatever order the values come in.
{
  const withHist = bills.filter(b => (b.history13 || []).length === 13);
  check('samples with a 13-month history to check page 4 on', withHist.length >= 6, String(withHist.length));
  const last = withHist[withHist.length - 1];
  const r = Parser.parse(textOf(last), { items: itemsOf(last) });
  check('page 4: 13 months, oldest first, kWh and cost per kWh from the right bar, type unknown',
    r.bill.history13.length === 13 && r.bill.history13[0].ym === last.history13[0].ym && r.bill.history13[12].ym === last.period.end.slice(0, 7)
      && r.bill.history13.every((m, i) => m.kwh === last.history13[i].kwh && m.costPerKwh === +last.history13[i].costPerKwh.toFixed(2) && m.type === 'unknown'),
    JSON.stringify(r.bill.history13.slice(0, 2)));
  const r2 = Parser.parse(textOf(last), { items: itemsOf(last, { costStyle: 'cents' }) });
  check('page 4: cost per kWh printed in cents is read as dollars', r2.bill.history13.every((m, i) => Math.abs(m.costPerKwh - last.history13[i].costPerKwh) < 1e-9));
  const r3 = Parser.parse(textOf(last), { items: itemsOf(last, { yearOnEvery: true }) });
  check('page 4: a year on every label reads the same', eq(r3.bill.history13, r.bill.history13));
  const r4 = Parser.parse(textOf(last), {});
  check('no positioned items (older callers) → empty history, no warning', r4.bill.history13.length === 0 && r4.warnings.indexOf('parse:history') < 0);
  const broken = itemsOf(last); broken[3] = broken[3].filter(x => x.s !== int(last.history13[4].kwh) || x.y < 600);
  const r5 = Parser.parse(textOf(last), { items: broken });
  check('a bar value missing → that month left out + parse:history warning', r5.bill.history13.length === 12 && r5.warnings.indexOf('parse:history') >= 0, r5.warnings.join(','));
  const noCost = itemsOf(last); noCost[3] = noCost[3].filter(x => !/^Costo por kWh$/.test(x.s));
  const r7 = Parser.parse(textOf(last), { items: noCost });
  check('cost chart missing → 13 months with kWh, no cost, parse:history warning', r7.bill.history13.length === 13 && r7.bill.history13.every(m => m.costPerKwh === null) && r7.warnings.indexOf('parse:history') >= 0);
  const early = Object.assign({}, last, { history13: last.history13.slice(-4) });   // every sample prints 13 months (#141): cut one short
  const r6 = Parser.parse(textOf(early), { items: itemsOf(early) || [[], [], [], []] });   // a PDF always has items, even with no chart
  check('a sample with fewer printed months renders no chart: no history + parse:history warning', r6.bill.history13.length === 0 && r6.warnings.indexOf('parse:history') >= 0);
  const r8 = Parser.parse(textOf(last).slice(0, 3), { items: itemsOf(last).slice(0, 3) });
  check('a print without page 4 → the bill parses, no history, parse:history warning', r8.bill && !r8.failed && r8.bill.history13.length === 0 && r8.warnings.indexOf('parse:history') >= 0, r8.warnings.join(','));
}

// 2. The corrected bill's cancelled/rebilled pages become adjustments[] that match the sample.
const corr = bills.find(b => b.adjustments && b.adjustments.length);
{
  const r = Parser.parse(textOf(corr), {});
  const a = r.bill.adjustments[0], s = corr.adjustments[0];
  check('corrected bill: one adjustment, replacing the right period', r.bill.adjustments.length === 1 && a.replacesBillId === s.replacesBillId && a.periodStart === s.periodStart && a.periodEnd === s.periodEnd,
    JSON.stringify(r.bill.adjustments.map(x => x.replacesBillId)));
  check('corrected bill: rebilled charges, kWh and net match', a && a.rebilled.kwh === s.rebilled.kwh && a.rebilled.amount === s.rebilled.amount && eq(stripLineLabels(a.rebilled.charges), stripLineLabels(s.rebilled.charges)) && a.net === s.net && a.cancelled.amount === s.cancelled.amount,
    a && `rebilled ${a.rebilled.amount}, cancelled ${a.cancelled.amount}, net ${a.net}`);
  check('corrected bill: reason kept', a && a.reason === s.reason, a && a.reason);
  check('corrected bill: this period\'s charges exclude the rebilled lines', r.bill.charges.current === corr.charges.current && r.bill.kwh === corr.kwh);
}

// 3. Variants.
const one = bills.find(b => b.period.end.slice(0, 7) === '2026-03');
{
  const r = Parser.parse(textOf(one, { unknownClause: true }), {});
  const other = r.bill.charges.clauses.find(c => c.code === 'OTHER');
  check('unknown "Cláusula" line is kept as OTHER with its label', !!other && other.label === 'Cláusula NUEVA-Algo que no existe' && other.amount === 0.96);
  check('…and then the bill no longer reconciles (never silently fixed)', Calc.reconcile(r.bill).indexOf('total') >= 0);
}
{
  const r = Parser.parse(textOf(one, { noCurrent: true, noPeriodLine: true }), {});
  check('missing "Cargos corrientes" → filled from the lines + parse:current warning', r.bill.charges.current === one.charges.current && r.warnings.indexOf('parse:current') >= 0, r.warnings.join(','));
  check('period from the reading dates when no period line (starts on the previous reading date)', r.bill.period.start === one.period.start && r.bill.period.end === one.period.end && r.bill.period.days === one.period.days,
    r.bill.period.start + ' → ' + r.bill.period.end);
}
{
  const r = Parser.parse(textOf(one, { twoColumns: true, stacked: true, unsignedPayments: true }), { items: itemsOf(one) });
  check('two columns merged into one line, stacked dates, unsigned payments', compare(one, r).length === 0, compare(one, r).join('; '));
}
{
  const est = bills.find(b => b.meter.readingType === 'estimated');
  const r = Parser.parse(textOf(est), {});
  check('estimated marker → readingType estimated', r.bill.meter.readingType === 'estimated' && r.bill.meter.marker === Profile.markers.estimated);
  const odd = JSON.parse(JSON.stringify(est)); odd.meter.readingType = 'weird';
  const r2 = Parser.parse(textOf(odd), {});
  check('other marker letter → unknown + warning, never guessed', r2.bill.meter.readingType === 'unknown' && r2.warnings.indexOf('parse:readingTypeUnknown') >= 0 && r2.bill.meter.marker === 'X');
}
{
  const f2 = bills.find(b => b.source.billFormat === 'F2'), f1 = bills.find(b => b.source.billFormat === 'F1');
  check('format follows the issue date (F1 / F2)', Parser.parse(textOf(f1), {}).bill.source.billFormat === 'F1' && Parser.parse(textOf(f2), {}).bill.source.billFormat === 'F2');
}
// 4. Review fixes: signs, the account digit run, lines before the current-charges heading, the meter row.
{
  const vals = s => Parser.amountsIn(s).map(a => a.value);
  check('a sign touches its amount: two columns and a dash separator keep their signs',
    eq(vals('$120.00 -$120.00'), [120, -120]) && eq(vals('Cargo por Cliente - $4.00'), [4]) && eq(vals('($12.00) $12.00 CR 12.00- -$1.00 $-2.00'), [-12, -12, -12, -1, -2]),
    JSON.stringify([vals('$120.00 -$120.00'), vals('Cargo por Cliente - $4.00'), vals('($12.00) $12.00 CR 12.00- -$1.00 $-2.00')]));
  const pages = textOf(one);
  // The issue date printed right after the number (two columns merged): it must not join the account number.
  pages[0] = pages[0].map(l => l.indexOf('Número de cuenta') === 0 ? `Número de cuenta ${ACCOUNT} ${fmtDate(one.period.issued)} Ciclo: ${one.account.cycle}` : l);
  // A charge-shaped line on page 2, before "Detalle de los cargos corrientes": not this period's.
  pages[1] = pages[1].concat(['Ejemplo: Cargo por Consumo 100 kWh x $0.10 $10.00']);
  const r = Parser.parse(pages, { items: itemsOf(one) });
  check('account: only the digit run after "Número de cuenta", never a date from the next column', r.bill.account.number === ACCOUNT, r.bill.account.number);
  const nfd = textOf(one);
  nfd[0] = nfd[0].map(l => l.indexOf('Número de cuenta') === 0 ? l.normalize('NFD') : l);
  const rn = Parser.parse(nfd, {});
  check('account: found when the PDF stores "ú" as two characters', rn.bill.account.number === ACCOUNT, String(rn.bill.account.number));
  check('a charge-shaped line before "Detalle de los cargos corrientes" is not counted', compare(one, r).length === 0, compare(one, r).join('; '));
  const credit = textOf(one);
  const at = credit[2].indexOf('Detalle de los cargos corrientes');
  credit[2].splice(at + 1, 0, 'Cláusula NUEVA-Crédito 100 kWh x $0.01 -$1.00');
  const c = Parser.parse(credit, {}).bill.charges.clauses.find(x => x.code === 'OTHER');
  check('a credit charge line printed "-$1.00" is read as negative', !!c && c.amount === -1, c && String(c.amount));
  const meter = Parser.flatten([['Lectura del contador', 'Cargo por Consumo 400 kWh x $0.10 $40.00', '123456789 01/01/2026 01/31/2026 1,000 1,400 L 1 400 30']]);
  check('a charge line is never taken for the meter row (its "x" is not a marker)', Parser._meterRow(meter, 0) === 2, String(Parser._meterRow(meter, 0)));
}
// 5. LUMA's real layout, as seen on the owner's F2 bills (layout only; every figure here comes from a sample):
//    the issue date on the period line, "Cantidad Total Adeudada", the meter row with the marker after the current
//    reading and the previous reading after its date, readings with decimals, "Días" one less than the inclusive
//    count, and "contador" in page 2's prose before the real heading.
{
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const long = iso => { const [y, m, d] = iso.split('-'); return `${+d} de ${MESES[+m - 1]} de ${y}`; };
  const dm = iso => { const [, m, d] = iso.split('-'); return `${+d}-${MES[+m - 1]}`; };
  const dec = v => int(v) + '.00';
  const b = bills.find(x => x.source.billFormat === 'F2' && x.meter.readingType === 'estimated' && x.balance.deposit != null);
  const start = b.period.start;   // the samples follow LUMA: the period starts on the previous reading date
  const bal = b.balance, marker = Profile.markers.estimated;
  const pages = [
    ['PÁGINA 1 DE 4', 'Su factura de electricidad NOMBRE INVENTADO', `Su número de cuenta: ${ACCOUNT}`,
      `Para el periodo del ${long(start)} al ${long(b.period.end)} Fecha de expedición de esta factura: ${long(b.period.issued)}`,
      `Ciclo de facturación: ${b.account.cycle}`, 'Fecha de vencimiento:', long(b.period.due)],
    ['• La lectura de contadores y pedir una investigación de su', 'Las horas de operación de la OIPC son de', 'lunes a viernes de 8:00 am a 5 pm'],
    [`Cantidad total adeudada al ${long(b.period.due)}: ${money(bal.total)} PÁGINA 3 DE 4`, 'DETALLE DE LA CUENTA DESGLOSE DEL CARGO DE ELECTRICIDAD',
      `Balance Pague Inmediatamente ${money(bal.previous + bal.payments)} 40.5%`, `Cantidad adeudada del periodo anterior ${money(bal.previous)}`,
      `Pagos acreditados ${money(Math.abs(bal.payments))} Combustible`, `Cargos corrientes ${money(b.charges.current)} Energía`,
      `Cantidad Total Adeudada ${money(bal.total)}`, `Depósito(s) o bono(s) recibido(s): ${money(bal.deposit)}`,
      'INFORMACIÓN DEL MEDIDOR Y DEL SERVICIO', `Tarifa: ${b.account.tariffLabel} Periodo: ${dm(start)}-${start.slice(0, 4)} a ${dm(b.period.end)}-${b.period.end.slice(0, 4)}`,
      'Consumo', 'Número de Fecha de Lectura Fecha de Lectura', 'Constante', 'contador lectura actual lectura anterior anterior', 'kWh Días',
      `000123456 ${dm(b.period.end)} ${dec(b.meter.curr)} ${marker} ${dm(start)} ${dec(b.meter.prev)} ${dec(b.kwh)} ${b.period.days} ${b.meter.constant}`,
      'DETALLE DE LOS CARGOS CORRIENTES', 'DESCRIPCIÓN TARIFA CARGO', 'Cargos por Servicio', ...chargeLines(b.charges), `Total ${money(b.charges.current)}`]
  ];
  const r = Parser.parse(pages, {});
  const m = r.bill.meter, p = r.bill.period;
  check('LUMA layout: no warnings', r.warnings.length === 0, r.warnings.join(','));
  check('LUMA layout: meter row (marker after the current reading, decimals, prose "contador" skipped)',
    m.readingType === 'estimated' && m.prev === b.meter.prev && m.curr === b.meter.curr && m.constant === b.meter.constant && r.bill.kwh === b.kwh,
    JSON.stringify(m));
  check('LUMA layout: issue date after "Fecha de expedición", not the period\'s first date', p.issued === b.period.issued && p.due === b.period.due && p.start === start && p.end === b.period.end && p.days === b.period.days,
    JSON.stringify(p));
  check('LUMA layout: balance from "Cantidad adeudada del periodo anterior", "Pagos acreditados", "Cantidad Total Adeudada"',
    r.bill.balance && r.bill.balance.previous === bal.previous && r.bill.balance.payments === bal.payments && r.bill.balance.total === bal.total && r.bill.balance.deposit === bal.deposit,
    JSON.stringify(r.bill.balance));
  check('LUMA layout: "Ciclo de facturación"', r.bill.account.cycle === b.account.cycle, r.bill.account.cycle);
}
{
  // A month with no use: the meter row's 0 kWh matches the lines' 0 kWh (no false parse:kwh). Invented figures.
  const zero = Parser.parse([['Su número de cuenta: ' + ACCOUNT, 'Para el periodo del 1 de agosto de 2026 al 1 de septiembre de 2026 Fecha de expedición de esta factura: 2 de septiembre de 2026', 'Fecha de vencimiento:', '5 de octubre de 2026'],
    ['contador lectura actual lectura anterior anterior', '000123456 1-sep 5000.00 L 1-ago 5000.00 0.00 31 10', 'DETALLE DE LOS CARGOS CORRIENTES', 'Cargo por Cliente $8.00', 'Cargo por Consumo 0 kWh x $0.08648 $0.00',
      'Cláusula FCA-Ajuste Cargo de Combustible 0 kWh x $0.11 $0.00', 'Cargos corrientes $8.00', 'Cantidad Total Adeudada $8.00']], {});
  check('0 kWh on the meter row and the lines: no kWh warning', zero.bill.kwh === 0 && zero.warnings.indexOf('parse:kwh') < 0, zero.warnings.join(','));
}
{
  // No issue date: the format stays unknown (never guessed from the period end) and the review page asks for the date.
  const one2 = bills.find(b => b.source.billFormat === 'F2');
  const r = Parser.parse(textOf(one2).map(p => p.filter(l => !/^Fecha de factura/.test(l))), {});
  check('no issue date → format unknown + parse:issued', r.bill.source.billFormat === null && r.warnings.indexOf('parse:issued') >= 0, r.bill.source.billFormat + ' ' + r.warnings.join(','));
}
check('empty text → failed: noText', Parser.parse([[], []], {}).failed === 'noText');
check('text without charge lines → failed: notBill', Parser.parse([['Hola', 'Total a pagar $12.00']], {}).failed === 'notBill');
const privacy = (() => {
  const r = Parser.parse(textOf(one), { file: 'bill-' + ACCOUNT + '.pdf' });
  const txt = JSON.stringify(r.bill);
  check('privacy: no name, address, meter number or file name in the model', ['Inventado', 'CALLE', '123456789 ', '"number":"123456789"', '.pdf'].every(x => txt.indexOf(x) < 0) && !('number' in r.bill.meter) && !('file' in r.bill.source));
  check('privacy: the full account number is handed over for the account key', r.bill.account.number === ACCOUNT);
  return Fingerprint.intake(r.bill, { salt: 'ab'.repeat(16) }).then(kept => {
    const out = JSON.stringify(kept);
    check('privacy: after intake the account number is gone and a key is there', out.indexOf(ACCOUNT) < 0 && out.indexOf(ACCOUNT.slice(-4)) < 0 && /^[0-9a-f]{64}$/.test(kept.account.key) && kept.meter.marker === r.bill.meter.marker);
  });
})();

privacy.then(() => {
  console.log(fails ? `\n${fails} check(s) failed` : '\nAll parser checks passed');
  process.exit(fails ? 1 : 0);
});
