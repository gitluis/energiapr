#!/usr/bin/env node
/* Parser accuracy eval (#310): scores every field js/parser-luma.js reads from a bill PDF against a known answer,
 * and prints accuracy per field and overall. Node only, plus a copy of pdfjs-dist 3.11.174 (the version
 * js/pdf-text.js pins) kept OUTSIDE the repository; nothing is installed in the repo.
 *
 *   node tools/eval_parser.js --pdfjs <pdfjs-dist dir>                 synthetic set (CI): exit 1 below 100%
 *   node tools/eval_parser.js --pdfjs <dir> --real <folder>            the owner's own bills: counts only
 *   … --list                                                           also name each synthetic case that missed a field
 *
 * Synthetic set. Each case is a bill from samples/bills.json, or one re-priced at another kWh, rendered as text by
 * tools/check_parser.js (the line layout docs/BILL-FORMATS.md records), written here as a plain, watermarked,
 * text-only PDF, read back by pdf.js, grouped into lines by js/pdf-text.js's own PdfText.linesOf / itemsOf (the code
 * the app runs), and parsed. The bill it was drawn from is the answer, so nothing is labelled by hand and every field
 * must be right. The cases cross:
 *   - every sample (both formats, the switchover, actual and estimated readings, the rebilled period),
 *   - the layout options check_parser.js already covers: three date styles; two columns merged into one line with
 *     stacked dates and unsigned payments; page 4's cost in cents with a year on every month label,
 *   - extraction noise the way pdf.js meets it in real PDFs: each word its own text item, words broken into pieces
 *     with no gap ("$" and "101.57"; "Cláu" and "sula"), and pieces a little above or below their line,
 *   - re-priced bills at kWh around the 425-kWh tier boundary and well above it, on a meter with constant 1 or 10.
 * Like every example PDF, these prove the parser against the layout as recorded, never LUMA's own PDF; only the
 * owner's bills do that (CLAUDE.md §8).
 *
 * --real <folder>: every <name>.pdf in the folder that has a <name>.labels.json beside it. The labels are the
 * bill model of docs/DESIGN.md §4, written by hand from the printed bill: any field left out is not scored
 * (tools/eval-labels.example.json shows the shape, with invented values). The folder must be outside the
 * repository. It prints only counts per field and file names with their digits masked: never a value, a date,
 * a month or anything else from a bill (CLAUDE.md §7), and it never runs in CI.
 *
 * pdf.js warns that it can't polyfill DOMMatrix / Path2D without the optional `canvas` module; that only concerns
 * rendering, not the text layer, so those warnings are muted below (as in tools/check_history_local.js).
 */
'use strict';
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const root = path.join(__dirname, '..');
global.Profile = require(path.join(root, 'js', 'profile-luma.js'));
const Calc = require(path.join(root, 'js', 'calc.js'));
const Parser = require(path.join(root, 'js', 'parser-luma.js'));
const { textOf, itemsOf, ACCOUNT, bills } = require(path.join(__dirname, 'check_parser.js'));

/* The app's own grouping of pdf.js text items into lines (js/pdf-text.js), loaded as the browser loads it. */
const PdfText = (() => {
  const ctx = {};
  vm.runInNewContext(fs.readFileSync(path.join(root, 'js', 'pdf-text.js'), 'utf8') + '\nthis.PdfText = PdfText;', ctx);
  return ctx.PdfText;
})();

const argv = process.argv.slice(2);
const opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const PDFJS = opt('--pdfjs'), REAL = opt('--real'), LIST = argv.indexOf('--list') >= 0;
if (!PDFJS || argv.indexOf('--real') >= 0 && !REAL) {
  console.error('usage: node tools/eval_parser.js --pdfjs <pdfjs-dist dir> [--real <folder outside the repo>] [--list]');
  process.exit(2);
}
const log = console.log;
console.log = (...a) => { if (!/^Warning: (Cannot polyfill|fetchStandardFontData)/.test(String(a[0]))) log(...a); };   // pdf.js warns through console.log
const pdfjs = require(path.resolve(PDFJS, 'legacy', 'build', 'pdf.js'));

/* ---------- A text-only PDF, like tools/samplepdf.py's example bills (Helvetica, WinAnsi, the example marks) ---------- */
const PAGE_W = 612, PAGE_H = 792, LEFT = 36, TOP = 728, LEADING = 13;
const BANNER = 'EXAMPLE BILL - NOT A REAL BILL  ·  FACTURA DE EJEMPLO - NO ES UNA FACTURA REAL';
const MARK = 'EXAMPLE · EJEMPLO';
const WIN = { 0x2013: 0x96, 0x2014: 0x97, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x20AC: 0x80 };
function esc(s) {
  let out = '';
  for (const ch of s) {
    const c = ch.codePointAt(0);
    const b = c < 0x80 || (c >= 0xA0 && c <= 0xFF) ? c : (WIN[c] || 0x3F);
    const k = String.fromCharCode(b);
    out += k === '\\' || k === '(' || k === ')' ? '\\' + k : k;
  }
  return out;
}
const num = v => String(Math.round(v * 100) / 100);

/* One line of text as PDF operators. noise: 'plain' one text item; 'runs' each word its own item (the font
 * resource alternates F1/F3, both Helvetica, which makes pdf.js start a new item at the glyph position, no gap);
 * 'split' words broken into pieces with no gap; 'jitter' runs a little above or below the line (text rise). */
function pieces(line, noise) {
  if (noise === 'plain') return [line];
  const words = line.split(/(?<= )/);
  if (noise !== 'split') return words;
  const out = [];
  words.forEach(w => {
    const m = /^([$(-]+)(\d.*)$/.exec(w);                 // "$101.57" → "$" + "101.57"
    if (m) { out.push(m[1], m[2]); return; }
    const t = w.trimEnd();
    if (t.length >= 6) { const k = Math.floor(t.length / 2); out.push(w.slice(0, k), w.slice(k)); return; }   // "Cláusula" → "Cláu" + "sula"
    out.push(w);
  });
  return out;
}
const RISE = [0, 0.7, -0.5, 0.3, -0.8, 0.5];
function lineOps(line, x, y, size, noise) {
  const ps = pieces(line, noise);
  let s = `BT 0 g ${x} ${y} Td`;
  ps.forEach((p, i) => {
    s += ` /F${i % 2 ? 3 : 1} ${size} Tf`;
    if (noise === 'jitter') s += ` ${RISE[i % RISE.length]} Ts`;
    s += ` (${esc(p)}) Tj`;
  });
  return s + ' ET';
}
function pdfBytes(pages, items, noise) {
  const objs = [];
  const add = body => { objs.push(body); return objs.length; };
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const f3 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const tree = add('');
  const kids = [];
  pages.forEach((lines, n) => {
    const ops = [];
    ops.push(`q 0.86 g BT /F2 52 Tf 0.819 0.574 -0.574 0.819 110 120 Tm (${esc(MARK)}) Tj ET Q`);
    ops.push(`q 0.95 0.55 0.10 rg 0 ${PAGE_H - 34} ${PAGE_W} 34 re f Q`);
    ops.push(`BT /F2 10 Tf 1 g ${LEFT} ${PAGE_H - 22} Td (${esc(BANNER)}) Tj ET`);
    const its = items && items[n] && items[n].length ? items[n] : null;
    if (its) its.forEach(it => ops.push(`BT /F1 7 Tf 0 g ${num(it.x)} ${num(it.y)} Td (${esc(it.s)}) Tj ET`));
    else {
      let y = TOP;
      lines.forEach(line => {
        let size = 9;
        while (size > 6 && line.length * size * 0.5 > PAGE_W - 2 * LEFT) size -= 0.5;
        if (line) ops.push(lineOps(line, LEFT, y, size, noise));
        y -= LEADING;
      });
    }
    ops.push(`BT /F1 8 Tf 0.45 g ${LEFT} 24 Td (${esc(`Example ${n + 1} / ${pages.length}  ·  Ejemplo ${n + 1} / ${pages.length}`)}) Tj ET`);
    const stream = ops.join('\n');
    const content = add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R /F3 ${f3} 0 R >> >> /Contents ${content} 0 R >>`));
  });
  objs[tree - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
  const info = add('<< /Title (Example bill - not a real bill) /Producer (EnergiaPR tools/eval_parser.js) >>');
  const catalog = add(`<< /Type /Catalog /Pages ${tree} 0 R >>`);
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const offsets = [];
  objs.forEach((body, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/* A PDF → pdf.js → the app's lines and items → the parser. */
async function readPdf(data) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false, verbosity: 0 }).promise;
  const pages = [], items = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    pages.push(PdfText.linesOf(tc));
    items.push(PdfText.itemsOf(tc));
  }
  await doc.destroy();
  return Parser.parse(pages, { items });
}

/* ---------- The synthetic cases ---------- */
const r2 = v => Math.round((v + 1e-9) * 100) / 100;
/** The same bill re-priced at another kWh with its own rates, so its arithmetic and page 4 still agree. */
function withKwh(b, kwh) {
  const n = JSON.parse(JSON.stringify(b));
  const ch = n.charges, bound = b.charges.consumption.kwh;   // the tier boundary as the bill prints it (every sample is above it)
  n.kwh = kwh;
  n.meter.constant = kwh % 10 ? 1 : 10;
  n.meter.curr = n.meter.prev + kwh / n.meter.constant;
  ch.consumption.kwh = Math.min(kwh, bound); ch.consumption.amount = r2(ch.consumption.kwh * ch.consumption.rate);
  ch.consumptionAdd.kwh = Math.max(kwh - bound, 0); ch.consumptionAdd.amount = r2(ch.consumptionAdd.kwh * ch.consumptionAdd.rate);
  ch.serviceSubtotal = r2(ch.customer.amount + ch.consumption.amount + ch.consumptionAdd.amount);
  ch.clauses.forEach(c => { c.kwh = kwh; c.amount = r2(kwh * c.rate); });
  ch.clausesSubtotal = r2(ch.clauses.reduce((s, c) => s + c.amount, 0));
  ch.current = r2(ch.serviceSubtotal + ch.clausesSubtotal);
  const bal = n.balance;
  bal.total = r2(bal.previous + bal.payments + bal.adjustments + ch.current);
  const last = n.history13[n.history13.length - 1];
  last.kwh = kwh; last.costPerKwh = Math.round(ch.current / kwh * 10000) / 10000;
  return n;
}
function cases() {
  const out = [];
  const add = (name, bill, o, noise) => out.push({ name, bill, o: o || {}, noise: noise || 'plain' });
  const LAYOUTS = [
    ['mdy', { dates: 'mdy' }], ['dmy', { dates: 'dmy' }], ['dmmmy', { dates: 'dmmmy' }],
    ['columns', { twoColumns: true, stacked: true, unsignedPayments: true }],
    ['cents', { costStyle: 'cents', yearOnEvery: true }]
  ];
  bills.forEach(b => {
    const ym = b.period.end.slice(0, 7);
    LAYOUTS.forEach(([n, o]) => add(`${ym} ${n}`, b, o));
    ['runs', 'split', 'jitter'].forEach(noise => add(`${ym} ${noise}`, b, {}, noise));
  });
  const base = [
    bills.find(b => b.source.billFormat === 'F1' && b.meter.readingType === 'actual' && !(b.adjustments || []).length),
    bills.find(b => b.source.billFormat === 'F1' && b.meter.readingType === 'estimated'),
    bills.find(b => b.source.billFormat === 'F2' && b.meter.readingType === 'actual'),
    bills.find(b => b.source.billFormat === 'F2' && b.meter.readingType === 'estimated')
  ];
  base.forEach(b => [180, 424, 425, 426, 1240, 2350].forEach(kwh => {
    const v = withKwh(b, kwh), ym = b.period.end.slice(0, 7);
    add(`${ym} @${kwh} kWh`, v, { dates: 'dmy' });
    add(`${ym} @${kwh} kWh split`, v, { twoColumns: true, stacked: true }, 'split');
  }));
  return out;
}

/* ---------- Scoring: one tally per field ---------- */
const tally = new Map();   // field → { right, total }
function score(field, ok) {
  const t = tally.get(field) || { right: 0, total: 0 };
  t.total++; if (ok) t.right++;
  tally.set(field, t);
  return ok;
}
const get = (o, p) => p.split('.').reduce((v, k) => v == null ? undefined : v[k], o);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const LINE = ['kwh', 'rate', 'amount'];
/** True when `got` matches every key of `want` that the answer gives (a key left out of a labels file isn't scored). */
const fits = (got, want, keys) => !!got && keys.every(k => want[k] === undefined || same(got[k], want[k]));
const SCALARS = [
  'period.start', 'period.end', 'period.days', 'period.issued', 'period.due', 'kwh',
  'meter.prev', 'meter.curr', 'meter.constant', 'meter.readingType',
  'account.cycle', 'account.tariff', 'source.billFormat',
  'balance.previous', 'balance.payments', 'balance.adjustments', 'balance.total', 'balance.deposit',
  'charges.customer.amount', 'charges.serviceSubtotal', 'charges.current'
];
/** Scores a parse against an answer; fields the answer leaves out (undefined) are not scored. Returns the fields missed. */
function scoreBill(want, r, o) {
  o = o || {};
  const missed = [];
  const s = (f, ok) => { if (!score(f, ok)) missed.push(f); };
  const p = r.bill;
  s('parsed', !!p);
  if (!p) return missed;
  SCALARS.forEach(f => { if (get(want, f) !== undefined) s(f, same(get(p, f), get(want, f))); });
  if (o.account) s('account.number', p.account && p.account.number === o.account);
  const ch = want.charges || {};
  if (ch.consumption) s('charges.tier1', fits(p.charges.consumption, ch.consumption, LINE));
  if (ch.consumptionAdd) s('charges.tier2', fits(p.charges.consumptionAdd, ch.consumptionAdd, LINE));
  if (ch.clauses) {
    const got = (p.charges.clauses || []).slice();
    ch.clauses.forEach(c => {
      const i = got.findIndex(g => g.code === c.code && (c.code !== 'OTHER' || g.label === c.label));
      s('clause.' + c.code, i >= 0 && fits(got[i], c, LINE));
      if (i >= 0) got.splice(i, 1);
    });
    s('clauses.none extra', got.length === 0);
  }
  const cmp = want.comparison || {};
  ['prevMonth', 'sameMonthLastYear'].forEach(k => {
    if (cmp[k]) s('comparison.' + k, fits(p.comparison && p.comparison[k], cmp[k], ['kwh', 'rate']));
  });
  const h = want.history13;
  if (h && h.length) {
    const got = p.history13 || [];
    h.forEach(m => {
      const g = got.find(x => x.ym === m.ym);
      if (m.kwh !== undefined) s('history.kwh', !!g && g.kwh === m.kwh);
      if (m.costPerKwh === undefined) return;
      // The cost as printed: "$0.22" is two decimals of a dollar, "22.08¢" four. Labels are written as printed.
      const printed = o.costDigits == null || m.costPerKwh == null ? m.costPerKwh : +m.costPerKwh.toFixed(o.costDigits);
      s('history.costPerKwh', !!g && (printed == null ? g.costPerKwh == null : g.costPerKwh != null && Math.abs(g.costPerKwh - printed) < 1e-9));
    });
  }
  (want.adjustments || []).forEach((a, i) => {
    const g = (p.adjustments || [])[i];
    s('adjustment.period', fits(g, a, ['replacesBillId', 'periodStart', 'periodEnd']));
    s('adjustment.amounts', fits(g, a, ['net']) && ['cancelled', 'rebilled'].every(k => a[k] === undefined || fits(g[k], a[k], ['amount'])));
  });
  if (want.adjustments) s('adjustment.none extra', (p.adjustments || []).length === want.adjustments.length);
  s('reconciles', Calc.reconcile(p).length === 0);
  s('no warnings', r.warnings.length === 0);
  return missed;
}

function report(title) {
  const rows = [...tally.entries()];
  const w = Math.max(...rows.map(([f]) => f.length), 5);
  let right = 0, total = 0;
  console.log(`\n${title}\n${'Field'.padEnd(w)}  Right / Total      %`);
  rows.forEach(([f, t]) => {
    right += t.right; total += t.total;
    console.log(`${f.padEnd(w)}  ${String(t.right).padStart(5)} / ${String(t.total).padEnd(5)}  ${(100 * t.right / t.total).toFixed(1).padStart(5)}${t.right < t.total ? '  ✗' : ''}`);
  });
  const pct = total ? 100 * right / total : 0;
  console.log(`${'Overall'.padEnd(w)}  ${String(right).padStart(5)} / ${String(total).padEnd(5)}  ${(Math.floor(pct * 10) / 10).toFixed(1).padStart(5)}`);
  return right === total;
}

/* ---------- Owner mode: real bills, counts only ---------- */
async function real(dir) {
  const abs = path.resolve(dir);
  if (abs === root || abs.startsWith(root + path.sep)) { console.error('--real: the folder must be outside the repository (CLAUDE.md §7)'); process.exit(2); }
  const files = fs.readdirSync(abs).filter(f => /\.pdf$/i.test(f)).sort();
  let fails = 0, used = 0;
  for (const f of files) {
    const name = f.replace(/[0-9]/g, '#');   // never echo a file name that may carry a number
    const lf = path.join(abs, f.replace(/\.pdf$/i, '.labels.json'));
    if (!fs.existsSync(lf)) { console.log(`SKIP ${name}: no labels file beside it`); continue; }
    used++;
    try {
      const want = JSON.parse(fs.readFileSync(lf, 'utf8'));
      const r = await readPdf(fs.readFileSync(path.join(abs, f)));
      const before = [...tally.values()].reduce((s, t) => s + t.total, 0);
      const missed = scoreBill(want, r);
      const n = [...tally.values()].reduce((s, t) => s + t.total, 0) - before;
      const fmt = (r.bill && r.bill.source && r.bill.source.billFormat) || '?';
      if (missed.length) { fails++; console.log(`FAIL ${name} (${fmt}): ${n - missed.length}/${n}, missed ${[...new Set(missed)].join(', ')}`); }
      else console.log(`PASS ${name} (${fmt}): ${n}/${n}`);
    } catch (e) {
      fails++;
      console.log(`FAIL ${name}: ${String(e && e.message || e).replace(/[0-9]/g, '#')}`);
    }
  }
  if (!used) { console.log('No bills with a labels file in that folder.'); process.exit(1); }
  const all = report(`Your bills: ${used} file(s), counts only`);
  process.exit(all && !fails ? 0 : 1);
}

/* ---------- Synthetic mode ---------- */
async function synthetic() {
  const cs = cases();
  const t0 = Date.now();
  const missedBy = [];
  for (const c of cs) {
    const pdf = pdfBytes(textOf(c.bill, c.o), itemsOf(c.bill, c.o), c.noise);
    const r = await readPdf(pdf);
    const missed = scoreBill(c.bill, r, { account: ACCOUNT, costDigits: c.o.costStyle === 'cents' ? 4 : 2 });
    if (missed.length) missedBy.push(`${c.name}: ${[...new Set(missed)].join(', ')}`);
  }
  const all = report(`Synthetic set: ${cs.length} bills as PDFs through pdf.js (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  if (missedBy.length) {
    console.log(`\n${missedBy.length} bill(s) missed a field${LIST ? ':' : ' (--list names them)'}`);
    if (LIST) missedBy.forEach(m => console.log('  ' + m));
  }
  console.log(all ? '\nEvery field right: 100%' : '\nBelow 100%: the parser misread a field (see ✗ above)');
  process.exit(all ? 0 : 1);
}

(REAL ? real(REAL) : synthetic()).catch(e => { console.error(e && e.stack || e); process.exit(1); });
