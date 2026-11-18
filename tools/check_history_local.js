#!/usr/bin/env node
/* Checks the page-4 history parser (#104) on real bills, locally, printing pass/fail only: never a figure,
 * a date, a month or anything else from the bills (CLAUDE.md §7). The bills stay where they are.
 *
 *   node tools/check_history_local.js --pdfjs <pdfjs-dist package dir> <bill.pdf> [more.pdf …]
 *
 * --pdfjs: a copy of pdfjs-dist 3.11.174 (the version js/pdf-text.js pins), e.g. from `npm pack pdfjs-dist@3.11.174`
 * unpacked somewhere outside the repository; its legacy/build/pdf.js runs in Node. Nothing is installed in the repo.
 * Per file it reports the bill format and whether: the 13 months were read, they run month by month and end on the
 * bill's own month, every month has a kWh value and a cost per kWh, and the last month's kWh equals the bill's own.
 * Across files, every month that two bills' histories both cover must carry the same kWh (a printed history is the
 * same figure on every bill that shows it, unless a month was rebilled). Exit code 1 when anything fails. pdf.js warns that it can't polyfill DOMMatrix / Path2D without the optional
 * `canvas` module; that only concerns rendering, not the text layer, so those warnings are muted below.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');
global.Profile = require(path.join(root, 'js', 'profile-luma.js'));
const Parser = require(path.join(root, 'js', 'parser-luma.js'));

const argv = process.argv.slice(2);
const pi = argv.indexOf('--pdfjs');
if (pi < 0 || !argv[pi + 1] || argv.length < 3) {
  console.error('usage: node tools/check_history_local.js --pdfjs <pdfjs-dist dir> <bill.pdf> [more.pdf …]');
  process.exit(2);
}
const log = console.log;
console.log = (...a) => { if (!/^Warning: (Cannot polyfill|fetchStandardFontData)/.test(String(a[0]))) log(...a); };   // pdf.js warns through console.log
const pdfjs = require(path.resolve(argv[pi + 1], 'legacy', 'build', 'pdf.js'));
const files = argv.filter((a, i) => i !== pi && i !== pi + 1);

/* The same grouping as PdfText.linesOf / itemsOf in js/pdf-text.js (which needs a browser). */
function itemsOf(tc) {
  return (tc.items || []).filter(i => i.str && i.str.trim()).map(i => ({
    s: i.str, x: i.transform[4], y: i.transform[5], w: i.width || 0, h: Math.abs(i.height || i.transform[3] || i.transform[0]) || 10
  }));
}
function linesOf(items) {
  const its = items.slice().sort((a, b) => (b.y - a.y) || (a.x - b.x));
  const rows = [];
  its.forEach(it => {
    const r = rows[rows.length - 1];
    if (r && Math.abs(r.y - it.y) <= Math.max(2, it.h * 0.4)) r.items.push(it); else rows.push({ y: it.y, items: [it] });
  });
  return rows.map(r => {
    r.items.sort((a, b) => a.x - b.x);
    let s = '', end = null;
    r.items.forEach(it => { if (end != null && it.x - end > it.h * 0.12) s += ' '; s += it.s; end = it.x + it.w; });
    return s.replace(/\s+/g, ' ').trim();
  }).filter(Boolean);
}
function nextYm(ym) {
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7);
  return m === 12 ? (y + 1) + '-01' : y + '-' + String(m + 1).padStart(2, '0');
}

(async () => {
  let fails = 0;
  const seen = new Map();   // ym → { kwh, from } for the cross-file check (kept in memory only, never printed)
  const overlaps = { same: 0, differ: 0 };
  for (const file of files) {
    const name = path.basename(file).replace(/[0-9]/g, '#');   // never echo a file name that may carry a number
    try {
      const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)), isEvalSupported: false }).promise;
      const pages = [], items = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const tc = await (await doc.getPage(n)).getTextContent();
        const its = itemsOf(tc);
        items.push(its);
        pages.push(linesOf(its));
      }
      const r = Parser.parse(pages, { items });
      const b = r.bill;
      if (!b) { console.log(`FAIL ${name}: no bill (${r.failed})`); fails++; continue; }
      const h = b.history13 || [];
      const probs = [];
      if (h.length !== 13) probs.push(`${h.length} of 13 months read`);
      if (r.warnings.indexOf('parse:history') >= 0) probs.push('parse:history warning');
      if (h.length && !h.every((m, i) => i === 0 || m.ym === nextYm(h[i - 1].ym))) probs.push('months do not run month by month');
      if (h.length && b.period.end && h[h.length - 1].ym !== b.period.end.slice(0, 7)) probs.push("last month is not the bill's own");
      if (h.some(m => m.kwh == null)) probs.push('a month has no kWh');
      if (h.some(m => m.costPerKwh == null)) probs.push('a month has no cost per kWh');
      if (h.length && b.kwh != null && h[h.length - 1].kwh !== b.kwh) probs.push("last month's kWh differs from the bill's kWh");
      h.forEach(m => {
        const prev = seen.get(m.ym);
        if (prev) { if (prev.kwh === m.kwh) overlaps.same++; else { overlaps.differ++; probs.push(`a month's kWh differs from another bill's history (${prev.from})`); } }
        else seen.set(m.ym, { kwh: m.kwh, from: name });
      });
      const fmt = (b.source && b.source.billFormat) || '?';
      if (probs.length) { fails++; console.log(`FAIL ${name} (${fmt}): ${probs.join('; ')}`); }
      else console.log(`PASS ${name} (${fmt}): 13 months, month by month, ending on the bill's month, kWh and cost on each, last month = the bill's kWh`);
    } catch (e) {
      fails++;
      console.log(`FAIL ${name}: ${String(e && e.message || e).replace(/[0-9]/g, '#')}`);
    }
  }
  if (files.length > 1) console.log(`\nMonths covered by two bills' histories: ${overlaps.same} agree, ${overlaps.differ} differ`);
  console.log(fails ? `\n${fails} file(s) failed` : '\nAll files passed');
  process.exit(fails ? 1 : 0);
})();
