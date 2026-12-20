#!/usr/bin/env python3
"""Headless browser check of the app against samples/ (CLAUDE.md §8).

For every registered page, in English and Spanish, Simple and Detailed, at desktop and phone
width: loads the sample bills, opens the page and fails on any console error, page error,
missing translation key, unreplaced {placeholder}, "NaN"/"undefined" text, or a page that
scrolls sideways. Also checks the header (data tag and Add bills in each data state, the phone header and bottom bar, Explain button, gear menu, Word guide,
definitions panel) and that a first visit opens in the browser's language. Page-specific expectations below run only when that page exists.

PDF import: a throwaway text PDF is written from one sample (its text comes from
`node tools/check_parser.js --print`, the layout docs/BILL-FORMATS.md records) and fed through
the real flow: file picker → pdf.js → parser → review page → Save (double-clicked: it saves once) →
Home → reload. It is a plumbing check, not a synthetic bill (Q2): the owner's real bills are the
parser's real test.

Hover: on desktop, hovers the middle bar, point or doughnut slice (or the nearest one with a value: an
empty bill, or a bar under 1 px tall once drawn, can't be hovered) of every chart on every page, and of
a throwaway test chart (so the check runs even before any page has a chart), with and without reduced
motion; with reduced motion at least one page chart must be hovered. The test chart's middle bill is
empty and its tooltip shows only over a bar, so the check must find one. The tooltip must show fully,
with at least one row and the bar listed first, and its swatches must be solid (no white ring), visible
on the dark tooltip, and different for series of different colours. The hovered bar must be drawn with
its thin ink outline, and every hatched bar must hover to a clearly darker hatch (10% or more). A chart
on screen that can't be hovered (no chart on the canvas, no bars or points with a value) fails. One that
isn't on screen, or has nothing to paint (below), is skipped, and one that already failed the draw check
isn't hovered, so a problem is reported once.

Draw: every chart on every page, at both widths (and on desktop with reduced motion), must actually
draw: something on its canvas, and no animation still going 1.5 s after Chart.js planned it to end (bar
heights, point positions, pie slice angles, colours and borders), so a chart with a longer animation isn't
failed; looping animations don't count. A chart with nothing to paint may be blank: no axes shown, and
every value empty, or 0 on a bar or slice, or a slice hidden from the legend (a doughnut of zeros); a 0 on
a line still paints. The wait checks every 100 ms, and reads a chart's pixels only once it has stopped
animating. The planned end comes from Chart.js's internals, so the first test chart, which is animating
when it's built, must show one: if an upgrade renamed them, the run fails instead of passing every chart.
A canvas that isn't on screen (hidden, or no size) is skipped, but a page whose charts are all hidden
fails; one no longer on the page fails. After the hover, a second test chart must draw too, so a hover
that breaks every later chart is caught. Both test charts must be on screen and
checked, so this can't pass without testing anything. They're built with new Chart, not UI.chart, so no
page render can destroy them while they're checked.

Erase data (Settings): deletes utility_bills_db and every utility-bills.* localStorage key,
and a reload starts again with 0 bills, both alone and with a second tab open (which must let go
of the database and show the cleared state). When a tab won't let go (an older EnergíaPR), it must
say to close the other tabs instead of reporting success, lock Load sample bills, Import and
Erase data so nothing is saved meanwhile, and finish once that tab closes.

A step that times out (the samples never load, boot never finishes) or a test chart that
can't be built is reported as a failure, and the run goes on.

Bill Preview (check_bill_preview, when the page exists): the four pages switch and every field on the map has a
mark on one of them, badge numbers match the table rows, hovering a mark (or focusing its badge, or hovering a table
row) updates the side panel to that field, the legend counts match the map, every code shown is the one
js/bill-hash.js gives, "Explain" shows on and locked without changing the saved setting, the Settings link
leads there, nothing identifying appears in the drawing (black boxes are empty), zoom buttons change the size,
and on a phone a tap opens the panel as a bottom sheet.

Then the import flow (check_import): a bill added twice, a changed bill (keep and replace), a
second account, samples kept apart from own bills (a file that mixes both included), nothing
identifying in storage, bills saved by an earlier version (and a migration that fails),
the question dialog with a question already open or without showModal (the confirm box), two imports at
once (one after the other, both kept; also bills saved from the PDF review page, and the example bills,
behind an open question), and Erase data.
Every account number, name and address used is invented.

First-visit tips (#157, check_tour): a first visit (the welcome screen) shows Add bills, ringing the welcome
card's button, then on phones the pages (the bottom bar, #213), and the gear; the first time bills are on screen,
Explain and, on desktop, the data tag; a visit that already has bills, all four. Desktop and phone, both languages;
each step's ring sits on its control, and on phones the card sits above the bottom bar. A click elsewhere and
another page keep it open, the review page hides it, and it never starts there. Skip tips, × and Esc end every
card, also the ones still to come; Erase data clears it. Every other check runs with the tips off (open_page).

Blocked files (#146): with an app file blocked the way an ad blocker does it (bill-hash.js, ui.js,
views-import.js, the shell's translations, core.js), the page shows the "didn't load" notice instead of
staying blank, in the visitor's language, or in both when the translations are what's missing. With
only Chart.js blocked, the app still opens, without the charts. And no file the site serves has a
name ad-block lists match (fingerprint, analytics, track, beacon, ads…).

Needs Python Playwright and a Chromium/Chrome (maintainer tool, not a repo dependency):
    pip install playwright && playwright install chromium
    python3 tools/check_app.py [--chrome /usr/bin/google-chrome] [--chartjs PATH] [--pdfjs DIR] [--shots DIR]

--chartjs serves a local copy of chart.umd.min.js for the pinned CDN URL (offline runs).
--pdfjs serves pdf.min.js and pdf.worker.min.js from DIR for the pinned CDN URLs (offline runs).
"""
import argparse
import functools
import http.server
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import threading

from playwright.sync_api import Error as PlaywrightError, TimeoutError as PlaywrightTimeout, sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
CDN_CHART = re.compile(r"https://cdn\.jsdelivr\.net/npm/chart\.js@[^/]+/dist/chart\.umd\.min\.js")
CDN_PDF = re.compile(r"https://cdn\.jsdelivr\.net/npm/pdfjs-dist@[^/]+/build/(pdf(?:\.worker)?\.min\.js)")
VIEWS = ["home", "consumption", "readings", "costs", "fuel", "consumers", "changes", "settings", "import", "bill-preview", "privacy-use", "privacy-stored"]   # the header checks after the page loop expect Explain, which Latest changes hides, so it is not last

BILLS = json.loads((ROOT / "samples" / "bills.json").read_text(encoding="utf-8"))
LATEST = sorted(BILLS, key=lambda b: b["period"]["start"])[-1]
PDF_SAMPLE = "2026-03"   # the corrected bill: exercises the adjustments pages too
PDF_BILL = next(b for b in BILLS if b["period"]["end"].startswith(PDF_SAMPLE))

# Text each page must show with the sample bills loaded, per language. Runs only if the page exists.
EXPECT = {
    "home": {
        "en": [f"{LATEST['kwh']:,}", f"${LATEST['balance']['total']:,.2f}"],
        "es": [f"{LATEST['kwh']:,}", f"${LATEST['balance']['total']:,.2f}"],
    },
}

# Shared by the draw and hover checks: a canvas is on screen when it's on the page, not hidden (it has an
# offsetParent), and has a size both in pixels and on the page.
ON_SCREEN_JS = """(cv => cv.isConnected && !!cv.offsetParent && cv.width > 0 && cv.height > 0
  && cv.getBoundingClientRect().width > 0 && cv.getBoundingClientRect().height > 0)"""

# Where a canvas is: 'gone' (no longer on the page), 'hidden' (not on screen) or 'shown'.
SCREEN_JS = "(cv) => !cv.isConnected ? 'gone' : __ON_SCREEN__(cv) ? 'shown' : 'hidden'".replace(
    "__ON_SCREEN__", ON_SCREEN_JS)

# EMPTY: a chart with nothing to paint, so a blank canvas is right for it: no axes shown, and every value in its
# visible datasets empty, or 0 on a bar or slice (a doughnut of zeros, a line of gaps). A 0 on a line or point still
# paints, so it counts as something; so do values given as objects. A slice hidden from the legend counts as empty.
EMPTY_JS = """(c => !Object.values(c.scales).some(s => s.options.display !== false)
  && c.data.datasets.every((ds, i) => {
    if (!c.isDatasetVisible(i)) return true;
    const type = c.getDatasetMeta(i).type, arc = ['doughnut', 'pie', 'polarArea'].includes(type);
    return ds.data.every((v, j) => v == null || (v === 0 && (arc || type === 'bar')) || (arc && !c.getDataVisibility(j)));
  }))"""
# RUNNING: when each animation still going on a chart's lines, bars, points and slices is due to end, by Chart.js's
# own timing (start + duration, delay included): their positions, and their colours and borders (element.options),
# as Chart.animator.running counted. Looping animations never end, so they aren't counted.
RUNNING_JS = """(c => c.getSortedVisibleDatasetMetas().flatMap(m => [m.dataset, ...m.data]).filter(Boolean)
  .flatMap(el => [...Object.values(el.$animations || {}), ...Object.values((el.options && el.options.$animations) || {})])
  .filter(a => a.active() && !a._loop)
  .map(a => a._start + a._duration))"""

# Viewport point over the middle bar of a chart (or the middle point if it has no bars), or the nearest one with a
# value: a gap (a bill with no kWh) shows no tooltip. Otherwise { why } it can't be hovered; skip is set when that
# isn't a failure for a page chart: the canvas isn't on screen, or the chart has nothing to paint (EMPTY).
HOVER_POINT_JS = """(cv) => {
  if (!cv.isConnected) return { why: 'no longer on the page' };
  cv.scrollIntoView({ block: 'center', inline: 'center' });
  if (!__ON_SCREEN__(cv)) return { why: 'not on screen', skip: true };
  const c = Chart.getChart(cv);
  if (!c) return { why: 'no chart on it' };
  if (__EMPTY__(c)) return { why: 'nothing to paint', skip: true };
  const metas = c.getSortedVisibleDatasetMetas();
  const m = metas.find(x => x.type === 'bar') || metas[0];
  const raw = m ? c.data.datasets[m.index].data : [], mid = m ? Math.floor(m.data.length / 2) : 0;
  const hasValue = i => raw[i] != null && !m.data[i].skip && Number.isFinite(m.data[i].x) && Number.isFinite(m.data[i].y)
    && m.data[i].circumference !== 0                        // a doughnut slice of 0 has nothing to hover
    && (m.type !== 'bar' || barHeight(i) >= 1);             // nor a bar of (nearly) 0 height
  // Its height once drawn (final props), not mid-animation: a bar still growing from the axis isn't empty.
  function barHeight(i) { const e = m.data[i].getProps(['y', 'base'], true); return Math.abs(e.base - e.y); }
  const i = m ? m.data.map((_, j) => j).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid)).find(hasValue) : undefined;
  if (i === undefined) return { why: 'no bars or points with a value' };
  const el = m.data[i], r = cv.getBoundingClientRect();
  // A bar: halfway up. A doughnut slice: its middle (its x, y is the doughnut's centre, the empty hole). A point: itself.
  const p = m.type === 'bar' ? { x: el.x, y: (el.y + el.base) / 2 } : (el.tooltipPosition ? el.tooltipPosition(true) : el);
  return { x: r.left + p.x, y: r.top + p.y };
}""".replace("__ON_SCREEN__", ON_SCREEN_JS).replace("__EMPTY__", EMPTY_JS)

# Tooltip state, plus what is wrong with its swatches: a white ring (a stroke under 3px, unless it's a bar keeping its
# own border; see ChartKit.tooltipSwatch),
# a swatch in the tooltip's own colour, or series of different colours sharing one swatch colour.
TOOLTIP_JS = """(cv) => {
  const c = Chart.getChart(cv), t = c.tooltip, pts = t.dataPoints || [];
  const types = pts.map(d => c.getDatasetMeta(d.datasetIndex).type);
  const key = v => (typeof v === 'string' ? v.toLowerCase() : v);
  const sw = (t.labelColors || []).map(s => key(s.backgroundColor));
  const series = pts.map(d => { const m = c.getDatasetMeta(d.datasetIndex);
    return key(m.dataset ? m.dataset.options.borderColor : m.controller.getStyle(d.dataIndex).backgroundColor); });
  const swatch = [];
  const own = pts.map(d => { const m = c.getDatasetMeta(d.datasetIndex), w = m.type === 'bar' ? m.controller.getStyle(d.dataIndex).borderWidth : 0;
    return (w && typeof w === 'object' ? Math.max(...Object.values(w)) : w) || 0; });
  if ((t.labelColors || []).some((s, i) => !(s.borderWidth >= 3 || (own[i] > 0 && s.borderWidth === own[i])))) swatch.push('not solid (white ring)');
  if (sw.includes(key(t.options.backgroundColor))) swatch.push('same colour as the tooltip');
  if (new Set(sw).size < new Set(series).size) swatch.push('series of different colours share a swatch colour');
  // Hover outline (ChartKit.applyDefaults): every hovered bar is drawn with a 1px --ink border
  const ink = ChartKit.css('--ink').toLowerCase(), outline = [];
  c.getActiveElements().forEach(a => {
    if (c.getDatasetMeta(a.datasetIndex).type !== 'bar') return;
    const o = a.element.options;
    if (key(o.borderColor) !== ink || o.borderWidth !== 1) outline.push(`${o.borderWidth}px ${o.borderColor}`);
  });
  // Hatched (estimated) bars must have a hover fill of their own: Chart.js returns a pattern unchanged on hover.
  // The hover hatch must also be clearly darker: its mean luminance at least 10% under the resting one's, so the
  // whole bar changes tone and the outline isn't the only sign. Checked on every bar's resolved hover style, not
  // only the hovered one, which is seldom estimated.
  const lumOf = p => { const k = document.createElement('canvas'); k.width = k.height = 16;
    const x = k.getContext('2d'); x.fillStyle = p; x.fillRect(0, 0, 16, 16);
    const d = x.getImageData(0, 0, 16, 16).data; let s = 0;
    for (let j = 0; j < d.length; j += 4) s += 0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2];
    return s / (d.length / 4); };
  const hatch = [];
  c.getSortedVisibleDatasetMetas().filter(m => m.type === 'bar').forEach(m => m.data.forEach((_, i) => {
    const rest = m.controller.getStyle(i, false).backgroundColor, hov = m.controller.getStyle(i, true).backgroundColor;
    if (typeof CanvasPattern === 'undefined' || !(rest instanceof CanvasPattern)) return;
    if (hov === rest) { hatch.push(`${i} doesn't change on hover (same pattern)`); return; }
    const [a, b] = [lumOf(rest), lumOf(hov)];
    if (b > a * 0.9) hatch.push(`${i} barely darkens on hover (${Math.round((1 - b / a) * 100)}%, needs 10%)`);
  }));
  return { opacity: t.opacity, first: types[0] || null, hasBar: types.includes('bar'), swatch, outline, hatch };
}"""

# A bar + two lines: Chart.js would list a line first on its own (lower order is drawn on top), and one line
# is drawn in the tooltip's own colour (ink) while the other has its own. The middle bill is empty and, as on
# Chart.js's default, a tooltip shows only over a bar, so the hover must find a bar with a value. Built with new Chart, not UI.chart, so
# the app doesn't track it and no page render destroys it; it still gets ChartKit's defaults, which are global.
# Returns why RUNNING can't read Chart.js's animations, or null. RUNNING reads Chart.js internals: if an upgrade
# renamed them, every chart would look finished and pass unchecked. A chart just built is animating (unless motion
# is reduced, which turns animations off), so RUNNING must find at least one planned end, as a number.
TEST_CHART_JS = """() => {
  const box = document.createElement('div');
  box.id = 'hover-test';
  box.style.cssText = 'position:fixed;left:0;top:0;width:360px;height:240px;z-index:9999;background:var(--bg)';
  box.innerHTML = '<canvas id="hover-test-chart"></canvas>';
  document.body.appendChild(box);
  const c = new Chart(box.firstChild, {
    type: 'bar',
    data: { labels: ['A', 'B', 'C'], datasets: [
      { type: 'bar', label: 'bar', data: [3, null, 4], backgroundColor: ChartKit.css('--bar'), order: 2 },
      { type: 'line', label: 'line', data: [2, 3, 2], borderColor: ChartKit.css('--ink'), order: 1 },
      { type: 'line', label: 'line 2', data: [1, 2, 1], borderColor: ChartKit.css('--est-line'), order: 0 }
    ] },
    options: { interaction: { mode: 'index', intersect: true } }
  });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  if (!Chart.animator.running(c)) return "a new chart isn't animating";
  const ends = __RUNNING__(c);
  if (!ends.length) return 'no running animation found on a new chart';
  return ends.every(Number.isFinite) ? null : 'a planned end time is not a number';
}""".replace("__RUNNING__", RUNNING_JS)

# Destroys the test chart, leaving the page's own charts alone, and removes its box (if it got that far).
REMOVE_TEST_CHART_JS = """() => {
  const c = Chart.getChart('hover-test-chart');
  if (c) c.destroy();
  const box = $('#hover-test');
  if (box) box.remove();
}"""

# Why a chart isn't drawn, or null if it is. check_drawn skips a canvas that isn't on screen before it waits, so
# here one that isn't (or is no longer on the page) fails. A blank canvas is fine for a chart with nothing to paint
# (EMPTY). "Stuck" means an animation on any property is still going (RUNNING): bar heights and point positions,
# pie slice angles, colours and borders. While waiting (final false), a chart still animating returns at once,
# without reading its pixels; the final answer reports a blank canvas first.
# Returns what went wrong instead of throwing, so the rest of the run still reports.
NOT_DRAWN_JS = """(cv, o) => {
  try {
    const { final = true } = o || {};
    if (!cv.isConnected) return 'is no longer on the page';
    if (!__ON_SCREEN__(cv)) return 'is not on screen';
    const c = Chart.getChart(cv);
    if (!c) return 'has no chart';
    const running = __RUNNING__(c).length > 0;
    if (running && !final) return 'is still animating';
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let painted = false;
    for (let i = 3; i < d.length; i += 4) if (d[i]) { painted = true; break; }
    if (!painted && !__EMPTY__(c)) return 'is blank';
    if (running) return 'is stuck mid-animation';
    return null;
  } catch (e) {
    return `could not be checked (${e.message})`;
  }
}""".replace("__ON_SCREEN__", ON_SCREEN_JS).replace("__RUNNING__", RUNNING_JS).replace("__EMPTY__", EMPTY_JS)

# Milliseconds until a chart's running animations are due to end, by Chart.js's own timing; 0 if none or no chart.
ANIMATION_LEFT_JS = """(cv) => {
  const c = Chart.getChart(cv);
  return c ? Math.max(0, ...__RUNNING__(c).map(end => end - Date.now())) : 0;
}""".replace("__RUNNING__", RUNNING_JS)

GRACE_MS = 1500   # how long past its animation's planned end a chart has to be drawn
POLL_MS = 100     # how often check_drawn looks while it waits


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def text_pdf(pages, items=None):
    """A minimal text-only PDF (Helvetica, WinAnsi), one line per text row. Enough for pdf.js.
    items: {page index: [{s, x, y}, …]} draws those strings at their positions instead (page 4's printed history, #104)."""
    objs = []

    def add(body):
        objs.append(body)
        return len(objs)

    font = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
    page_ids = []
    kids_placeholder = add(b"")   # pages tree, filled below
    def esc(s):
        return s.encode("cp1252", "replace").replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")

    for n, lines in enumerate(pages):
        if items and n in items:
            ops = [b"BT /F1 9 Tf"]
            for it in items[n]:
                ops.append(b"1 0 0 1 %d %d Tm (" % (it["x"], it["y"]) + esc(it["s"]) + b") Tj")
            ops.append(b"ET")
        else:
            ops = [b"BT /F1 9 Tf 40 800 Td 12 TL"]
            for line in lines:
                ops.append(b"(" + esc(line) + b") Tj T*")
            ops.append(b"ET")
        stream = b"\n".join(ops)
        content = add(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream")
        page_ids.append(add(b"<< /Type /Page /Parent %d 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 %d 0 R >> >> /Contents %d 0 R >>" % (kids_placeholder, font, content)))
    objs[kids_placeholder - 1] = b"<< /Type /Pages /Kids [" + b" ".join(b"%d 0 R" % p for p in page_ids) + b"] /Count %d >>" % len(page_ids)
    catalog = add(b"<< /Type /Catalog /Pages %d 0 R >>" % kids_placeholder)
    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = []
    for i, body in enumerate(objs, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % i + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1)
    for off in offsets:
        out += b"%010d 00000 n \n" % off
    out += b"trailer\n<< /Size %d /Root %d 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, catalog, xref)
    return bytes(out)


def make_test_pdf(tmpdir):
    text = subprocess.run(["node", str(ROOT / "tools" / "check_parser.js"), "--print", PDF_SAMPLE],
                          check=True, capture_output=True, text=True, encoding="utf-8").stdout
    pages = [p.strip("\n").split("\n") for p in text.split("\f")]
    items = json.loads(subprocess.run(["node", str(ROOT / "tools" / "check_parser.js"), "--items", PDF_SAMPLE],
                                      check=True, capture_output=True, text=True, encoding="utf-8").stdout)
    path = pathlib.Path(tmpdir) / "test-bill.pdf"
    path.write_bytes(text_pdf(pages, {3: items} if items else None))
    return path


def make_no_page4_pdf(tmpdir):
    """A print of a bill without its page 4 (#104): pages 1-3 only, so no printed history."""
    text = subprocess.run(["node", str(ROOT / "tools" / "check_parser.js"), "--print", "2026-10"],
                          check=True, capture_output=True, text=True, encoding="utf-8").stdout
    pages = [p.strip("\n").split("\n") for p in text.split("\f")][:3]
    path = pathlib.Path(tmpdir) / "test-bill-no-page4.pdf"
    path.write_bytes(text_pdf(pages))
    return path


def check_sample_pdfs(page, base, fails):
    """The example PDFs in samples/pdf/ (#64): pdf.js reads each one back to exactly the text
    tools/check_parser.js renders for that bill (which check_parser.js proves parses right), and the
    parser turns it into that bill, adding up to the cent with no warnings."""
    tag = "[example PDFs]"
    page.goto(base)
    page.wait_for_function("State.loaded")
    for b in BILLS:
        ym = b["period"]["end"][:7]
        want = subprocess.run(["node", str(ROOT / "tools" / "check_parser.js"), "--print", ym],
                              check=True, capture_output=True, text=True, encoding="utf-8").stdout
        want = [[l for l in p.strip("\n").split("\n") if l] for p in want.split("\f")]
        drawn = len(b.get("history13") or []) == 13   # page 4 drawn by position (#141): its text is compared through the history below
        if drawn:
            want[3] = []
        got = page.evaluate("""([ym, drawn]) => fetch('samples/pdf/' + ym + '.pdf').then(r => r.blob()).then(PdfText.extract).then(out => {
            const r = ParserLuma.parse(out.pages, { file: ym + '.pdf', items: out.items });
            const marks = /^(EXAMPLE BILL|Example \\d|EXAMPLE \u00b7 EJEMPLO)/;
            return { pages: out.pages.map((p, i) => i === 3 && drawn ? [] : p.filter(l => !marks.test(l))), failed: r.failed, warnings: r.warnings, bill: r.bill };
        })""", [ym, drawn])
        if got["pages"] != want:
            diff = next(((i, a, w) for i, (a, w) in enumerate(zip(got["pages"], want)) if a != w), None)
            fails.append(f"{tag} {ym}.pdf reads back differently from the text it was made from (page {diff[0] + 1 if diff else '?'})")
            continue
        bill = got["bill"] or {}
        if got["failed"] or got["warnings"]:
            fails.append(f"{tag} {ym}.pdf: failed={got['failed']} warnings={got['warnings']}")
            continue
        for path in [("id",), ("kwh",), ("period", "start"), ("period", "end"), ("meter", "readingType"),
                     ("charges", "current"), ("balance", "total")]:
            a, w = bill, b
            for k in path:
                a, w = (a or {}).get(k), (w or {}).get(k)
            if a != w:
                fails.append(f"{tag} {ym}.pdf: {'.'.join(path)} = {a!r}, expected {w!r}")
        if len(bill.get("charges", {}).get("clauses", [])) != len(b["charges"]["clauses"]) or len(bill.get("adjustments") or []) != len(b.get("adjustments") or []):
            fails.append(f"{tag} {ym}.pdf: clauses or corrected periods differ from the sample")
        # Page 4's printed history (#141), read by position as the app reads it: 13 months, paired with their months.
        want_h = [{"ym": h["ym"], "kwh": h["kwh"], "type": "unknown", "costPerKwh": round(h["costPerKwh"], 2)} for h in b["history13"]]
        if bill.get("history13") != want_h:
            fails.append(f"{tag} {ym}.pdf: printed history {str(bill.get('history13'))[:120]}")


def check_picker(page, base, fails):
    """The file picker's input stays in the page while the picker is open (#312): one held only by its
    listener can be thrown away while the person picks, and then Open does nothing. Only one is ever
    there, it goes once files arrive or the picker is cancelled, and 12 bills picked at once all reach
    the review page."""
    tag = "[picker]"
    count = "document.querySelectorAll('body > input[type=file][data-picker]').length"
    page.goto(base)
    page.evaluate("DB.clearAll()")
    page.reload()
    page.wait_for_function("State.loaded")
    page.evaluate("setLang('en')")
    page.goto(f"{base}#/home")
    page.wait_for_selector("main .empty [data-action=import]")
    with page.expect_file_chooser():
        page.click("main .empty [data-action=import]")
    if page.evaluate(count) != 1:
        fails.append(f"{tag} the open picker's input is not in the page ({page.evaluate(count)} found)")
    page.evaluate("document.querySelector('[data-picker]')?.dispatchEvent(new Event('cancel'))")
    if page.evaluate(count) != 0:
        fails.append(f"{tag} cancelling the picker left its input in the page")
    for _ in range(2):   # a picker closed with no cancel event: the next open replaces its input
        with page.expect_file_chooser():
            page.click("main .empty [data-action=import]")
    if page.evaluate(count) != 1:
        fails.append(f"{tag} opening the picker twice left {page.evaluate(count)} inputs, expected 1")
    with page.expect_file_chooser() as fc:
        page.click("main .empty [data-action=import]")
    pdfs = sorted((ROOT / "samples" / "pdf").glob("*.pdf"))[:12]
    fc.value.set_files([str(f) for f in pdfs])
    try:
        page.wait_for_function("document.querySelectorAll('.imp-card').length === 12", timeout=60000)
    except PlaywrightError:
        fails.append(f"{tag} 12 PDFs picked at once did not all reach the review page")
    if page.evaluate(count) != 0:
        fails.append(f"{tag} the picker's input stayed in the page after files arrived")


def check_pdf_no_history(page, base, fails, pdf_path):
    """A PDF without page 4: the review page says the history couldn't be read, and Save still works (#104)."""
    tag = "[desktop pdf no page 4]"
    page.goto(base)
    page.evaluate("DB.clearAll()")
    page.reload()
    page.wait_for_function("State.loaded")
    page.evaluate("setLang('en')")
    page.goto(f"{base}#/settings")
    page.wait_for_selector("main [data-action=import]")
    with page.expect_file_chooser() as fc:
        page.click("main [data-action=import]")
    fc.value.set_files(str(pdf_path))
    try:
        page.wait_for_selector(".imp-card", timeout=20000)
    except Exception:
        fails.append(f"{tag} review page did not appear")
        return
    warns = page.inner_text(".imp-warns") if page.locator(".imp-warns").count() else ""
    if "13-month history printed on page 4" not in warns:
        fails.append(f"{tag} no history warning under Please check: {warns!r}")
    page.click("[data-action=save]")
    try:
        page.wait_for_function("State.bills.length === 1 && (State.bills[0].history13 || []).length === 0", timeout=6000)
    except PlaywrightError:
        fails.append(f"{tag} Save did not keep the bill without a history")


def check_pdf_import(page, base, fails, tag, pdf_path, shots):
    """Picker → review page → Save → Home shows the bill → survives a reload."""
    page.goto(f"{base}#/settings")
    page.wait_for_selector("main [data-action=import]")
    with page.expect_file_chooser() as fc:
        page.click("main [data-action=import]")
    fc.value.set_files(str(pdf_path))
    try:
        page.wait_for_selector(".imp-card", timeout=20000)
    except Exception:
        fails.append(f"{tag} review page did not appear after choosing the PDF")
        return
    page.wait_for_timeout(300)
    text = page.inner_text("main")
    if "Adds up to the cent" not in text:
        fails.append(f"{tag} review page does not say the bill adds up")
    if page.locator(".imp-warns").count():
        fails.append(f"{tag} review page shows parser warnings: {page.inner_text('.imp-warns')!r}")
    vals = page.evaluate("Array.from(document.querySelectorAll('[data-f]')).map(e => [e.getAttribute('data-f'), e.value])")
    got = dict(vals)
    for f, want in [("period.start", PDF_BILL["period"]["start"]), ("period.end", PDF_BILL["period"]["end"]), ("kwh", str(PDF_BILL["kwh"])),
                    ("charges.current", str(PDF_BILL["charges"]["current"])), ("meter.readingType", PDF_BILL["meter"]["readingType"]),
                    ("balance.total", str(PDF_BILL["balance"]["total"]))]:
        if got.get(f) != want:
            fails.append(f"{tag} review field {f} = {got.get(f)!r}, expected {want!r}")
    # The page reads in both languages and levels without missing keys
    stored_note = {"en": "Only the numbers shown on this page are saved in this browser. PDFs were discarded.",
                   "es": "Solo los números que se muestran en esta página se almacenan en este navegador. Los PDF se descartaron."}
    for lang in ["en", "es"]:
        for level in ["simple", "detailed"]:
            page.evaluate(f"setLang('{lang}'); setDetailLevel('{level}')")
            page.wait_for_timeout(100)
            t = page.inner_text("main")
            for bad in re.findall(r"\{\w+\}|\bNaN\b|\bundefined\b|\bnull\b", t):
                fails.append(f"{tag} review page ({lang} {level}) shows {bad!r}")
            # What Add keeps (#78): one note, the same at both levels, in the bar with Add
            note = page.locator(".imp-actions .imp-stored")
            if note.count() != 1 or note.inner_text().strip() != stored_note[lang]:
                fails.append(f"{tag} review page ({lang} {level}) storage note is {note.inner_text() if note.count() else None!r}")
            elif not page.locator(".imp-actions [data-action=save]").count():
                fails.append(f"{tag} review page ({lang} {level}) storage note is not in the bar with Add")
            elif "desktop" in tag and note.evaluate("e => { const s = e.querySelector('span'); return s.getBoundingClientRect().height > parseFloat(getComputedStyle(s).lineHeight) * 1.5; }"):
                fails.append(f"{tag} review page ({lang} {level}) storage note wraps on desktop")
            if shots:
                page.screenshot(path=str(shots / f"import-{lang}-{level}-{tag.strip('[]').split()[0]}.png"), full_page=True)
    page.evaluate("setLang('en'); setDetailLevel('simple')")
    # The same PDF picked again while it waits here is dropped, and the toast says so (#166): alone, twice in one
    # pick, after a fix on its card (the fix stays), and in Spanish. The title and Add count the bill once.
    copy_path = pathlib.Path(pdf_path).with_name("copy-" + pathlib.Path(pdf_path).name)
    shutil.copy(pdf_path, copy_path)
    def repick(paths, want, label):
        page.evaluate("document.getElementById('toast').textContent = ''")
        page.goto(f"{base}#/settings")
        page.wait_for_selector("main [data-action=import]")
        with page.expect_file_chooser() as fc:
            page.click("main [data-action=import]")
        fc.value.set_files([str(x) for x in paths])
        page.wait_for_function("document.getElementById('toast').textContent.trim() !== '' && State.view === 'import'", timeout=20000)
        page.wait_for_timeout(200)
        cards, toast = page.locator(".imp-card").count(), page.inner_text("#toast")
        title, add = page.inner_text("main h2.settings-title"), page.inner_text("[data-action=save]")
        if cards != 1 or toast.strip() != want or title.strip() not in ("Check this bill before adding it", "Revisa esta factura antes de añadirla") or not re.search(r"\b1\b", add):
            fails.append(f"{tag} same PDF again ({label}): {cards} cards, title {title!r}, button {add!r}, toast {toast!r}")
    repick([pdf_path], "You are already reviewing this bill.", "alone")
    repick([pdf_path, copy_path], "You are already reviewing these bills.", "twice in one pick")
    page.fill("[data-f='charges.customer.amount']", "7.00")
    page.locator("[data-f='charges.customer.amount']").dispatch_event("change")
    repick([pdf_path], "You are already reviewing this bill.", "after a fix")
    fixed = page.input_value("[data-f='charges.customer.amount']")
    if fixed not in ("7.00", "7", "7.0"):
        fails.append(f"{tag} the fix on the card was lost when the same PDF was picked again: {fixed!r}")
    # A new bill next to one already here: 2 cards, and the toast names only the repeat
    page.goto(f"{base}#/settings")
    page.wait_for_selector("main [data-action=import]")
    page.evaluate("document.getElementById('toast').textContent = ''")
    with page.expect_file_chooser() as fc:
        page.click("main [data-action=import]")
    fc.value.set_files([str(pdf_path), str(ROOT / "samples" / "pdf" / "2025-01.pdf")])
    page.wait_for_function("document.getElementById('toast').textContent.trim() !== '' && State.view === 'import'", timeout=20000)
    page.wait_for_timeout(200)
    if page.locator(".imp-card").count() != 2 or page.inner_text("#toast").strip() != "This bill is already on this page." or "2" not in page.inner_text("[data-action=save]"):
        fails.append(f"{tag} a new PDF next to a repeat: {page.locator('.imp-card').count()} cards, button {page.inner_text('[data-action=save]')!r}, toast {page.inner_text('#toast')!r}")
    page.locator(".imp-card").nth(1).locator("[data-remove]").click()
    page.wait_for_timeout(200)
    if page.locator(".imp-card").count() != 1:
        fails.append(f"{tag} removing the second card left {page.locator('.imp-card').count()} cards")
    page.evaluate("setLang('es')")
    repick([pdf_path], "Ya estás revisando esta factura.", "Spanish")
    if shots:
        page.screenshot(path=str(shots / f"import-repeat-es-{tag.strip('[]').split()[0]}.png"))
    page.evaluate("setLang('en')")
    repick([copy_path], "You are already reviewing this bill.", "a copy under another name")
    if shots:
        page.screenshot(path=str(shots / f"import-repeat-en-{tag.strip('[]').split()[0]}.png"))
    copy_path.unlink()
    # The bar stays in view at the bottom while the page is scrolled to its top
    page.evaluate("window.scrollTo(0, 0)")
    page.wait_for_timeout(100)
    box, vh = page.locator(".imp-actions").bounding_box(), page.viewport_size["height"]
    tall = page.evaluate("document.documentElement.scrollHeight") > vh + 50
    if tall and (not box or box["y"] < 0 or box["y"] + box["height"] > vh + 1 or box["y"] + box["height"] < vh - 2):
        fails.append(f"{tag} the Add bar is not pinned to the bottom of the screen at the top of the page ({box}, viewport {vh})")
    # An edit is reflected: change the fixed charge and the bill stops adding up; change it back
    page.fill("[data-f='charges.customer.amount']", "5.00")
    page.locator("[data-f='charges.customer.amount']").dispatch_event("change")
    page.wait_for_timeout(100)
    if "Doesn't add up" not in page.inner_text("main"):
        fails.append(f"{tag} editing a line did not update the adds-up check")
    page.fill("[data-f='charges.customer.amount']", str(PDF_BILL["charges"]["customer"]["amount"]))
    page.locator("[data-f='charges.customer.amount']").dispatch_event("change")
    page.wait_for_timeout(100)
    page.dblclick("[data-action=save]")   # a double click saves once (ImportView._saving) and says so
    page.wait_for_function("State.source === 'user' && State.bills.length === 1", timeout=5000)
    page.wait_for_timeout(300)
    if "Added 1 bill" not in page.inner_text("#toast"):
        fails.append(f"{tag} a double click on Add ends on {page.inner_text('#toast')!r}, not \"Added 1 bill\"")
    saved = page.evaluate("State.bills[0]")
    if saved["id"] != PDF_BILL["id"] or saved["charges"]["current"] != PDF_BILL["charges"]["current"] or saved.get("warnings"):
        fails.append(f"{tag} saved bill differs from the sample: id={saved['id']} current={saved['charges']['current']} warnings={saved.get('warnings')}")
    if not saved["adjustments"] or saved["adjustments"][0]["replacesBillId"] != PDF_BILL["adjustments"][0]["replacesBillId"]:
        fails.append(f"{tag} saved bill lost its corrected-period section")
    # The printed 13-month history (#104), read from page 4 through pdf.js and paired with its months by position.
    want = [{"ym": h["ym"], "kwh": h["kwh"], "type": "unknown", "costPerKwh": round(h["costPerKwh"], 2)} for h in PDF_BILL["history13"]]   # the page prints 2 decimals
    if saved.get("history13") != want:
        fails.append(f"{tag} saved bill's printed history: {str(saved.get('history13'))[:160]}")
    if f"{PDF_BILL['history13'][0]['kwh']:,}" not in page.inner_text("main") or "From your bill's history" not in page.inner_text("main"):
        fails.append(f"{tag} Home does not show the months from the bill's printed history")
    if "#/home" not in page.url:
        fails.append(f"{tag} did not return to Home after saving ({page.url})")
    if f"{PDF_BILL['kwh']}" not in page.inner_text("main"):
        fails.append(f"{tag} Home does not show the saved bill's kWh")
    if not page.is_hidden("#banner"):
        fails.append(f"{tag} sample banner still shown after saving a real bill")
    page.reload()
    page.wait_for_function("State.loaded")
    if page.evaluate("State.bills.length") != 1 or page.evaluate("State.source") != "user":
        fails.append(f"{tag} the saved bill did not survive a reload")
    # Nothing identifying was stored, and the same PDF again is recognised before and at Save
    stored = page.evaluate(STORAGE_JS)
    for secret in [ACCOUNT, "Inventado", "INVENTADA", "123456789", "test-bill.pdf"]:
        if secret in stored:
            fails.append(f"{tag} storage contains {secret!r} after saving a PDF")
    if not re.fullmatch(r"[0-9a-f]{64}", page.evaluate("State.bills[0].account.key || ''")):
        fails.append(f"{tag} the bill saved from a PDF has no account key")
    page.goto(f"{base}#/settings")
    page.wait_for_selector("main [data-action=import]")
    with page.expect_file_chooser() as fc:
        page.click("main [data-action=import]")
    fc.value.set_files(str(pdf_path))
    page.wait_for_selector(".imp-card", timeout=20000)
    if "You already added this bill" not in page.inner_text("main"):
        fails.append(f"{tag} review card does not say the bill is already here")
    page.click("[data-action=save]")
    page.wait_for_timeout(500)
    if page.evaluate("State.bills.length") != 1 or "You already added this bill" not in page.inner_text("#toast"):
        fails.append(f"{tag} saving the same PDF again: {page.evaluate('State.bills.length')} bills, toast {page.inner_text('#toast')!r}")
    # Empty review page, and a non-bill PDF is refused with a message instead of a crash
    page.goto(f"{base}#/import")
    page.wait_for_timeout(200)
    if "Nothing to check" not in page.inner_text("main"):
        fails.append(f"{tag} empty review page missing its message")
    if page.locator(".imp-actions, .imp-stored").count():
        fails.append(f"{tag} the empty review page shows the Add bar or its note")
    junk = pathlib.Path(pdf_path).with_name("junk.pdf")
    junk.write_bytes(text_pdf([["Hello", "Total a pagar $12.00"]]))
    with page.expect_file_chooser() as fc:
        page.click("main [data-action=import]")
    fc.value.set_files(str(junk))
    page.wait_for_selector(".imp-card", timeout=20000)
    if "doesn't look like" not in page.inner_text("main"):
        fails.append(f"{tag} a PDF with no charge lines was not refused with a message")
    if not page.locator("[data-action=save]").is_disabled():
        fails.append(f"{tag} Save is enabled with nothing to save")
    page.click("[data-action=cancel]")
    # Only PDFs are taken (#63): the picker offers PDFs only; a file that isn't one is named and turned away,
    # alone with a message, or as a card next to the PDFs chosen with it.
    page.goto(f"{base}#/settings")
    page.wait_for_selector("main [data-action=import]")
    with page.expect_file_chooser() as fc:
        page.click("main [data-action=import]")
    accept = fc.value.element.get_attribute("accept")
    if accept != ".pdf,application/pdf":
        fails.append(f"{tag} the file picker accepts {accept!r}, not PDFs only")
    notes = pathlib.Path(pdf_path).with_name("notes.json")
    notes.write_text("[]", encoding="utf-8")
    fc.value.set_files(str(notes))
    page.wait_for_timeout(300)
    toast = page.inner_text("#toast")
    if toast != "\u201cnotes.json\u201d isn't a PDF. Only bills in PDF format can be added." or "#/settings" not in page.url:
        fails.append(f"{tag} a .json file alone: toast {toast!r}, page {page.url}")
    page.evaluate("setLang('es')")
    page.evaluate("f => UI.importFiles([new File(['x'], 'a.txt'), new File(['y'], 'b.json')])", None)
    page.wait_for_timeout(200)
    toast = page.inner_text("#toast")
    if "Ninguno de estos 2 archivos es un PDF" not in toast:
        fails.append(f"{tag} two non-PDF files (Spanish): toast {toast!r}")
    page.evaluate("setLang('en')")
    with page.expect_file_chooser() as fc:
        page.click("main [data-action=import]")
    fc.value.set_files([str(junk), str(notes)])
    page.wait_for_function("document.querySelectorAll('.imp-card').length === 2", timeout=20000)
    text = page.inner_text("main")
    if "isn't a PDF, so it was skipped" not in text or "notes.json" not in text or "doesn't look like" not in text:
        fails.append(f"{tag} a PDF and a .json together: the .json has no skipped card ({text[:300]!r})")
    buttons = page.eval_on_selector_all(".imp-card [data-remove]", "bs => bs.map(b => b.textContent.trim())")
    if buttons != ["Leave this bill out", "Remove"]:
        fails.append(f"{tag} the skipped card's button: {buttons!r}, expected Remove (a PDF's card keeps Leave this bill out)")
    page.click(".imp-card:last-of-type [data-remove]")
    page.wait_for_function("document.querySelectorAll('.imp-card').length === 1", timeout=5000)
    page.click("[data-action=cancel]")


def watch(page, errors):
    """Records the page's console errors and page errors in errors."""
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    return page


def open_page(browser, args, errors, tour=False, **ctx_opts):
    """New context + page, with the local Chart.js route (if any) and error capture.
    The first-visit tips (js/tour.js) stay off unless tour=True, so their card can't cover what other checks click."""
    ctx = browser.new_context(**ctx_opts)
    if not tour:
        ctx.add_init_script("window.__noTour = true")
    if args.chartjs:
        body = pathlib.Path(args.chartjs).read_bytes()
        ctx.route(CDN_CHART, lambda route: route.fulfill(status=200, body=body,
                  headers={"content-type": "application/javascript", "access-control-allow-origin": "*"}))
    if args.pdfjs:
        def serve_pdfjs(route):
            name = CDN_PDF.search(route.request.url).group(1)
            route.fulfill(status=200, body=(pathlib.Path(args.pdfjs) / name).read_bytes(),
                          headers={"content-type": "application/javascript", "access-control-allow-origin": "*"})
        ctx.route(CDN_PDF, serve_pdfjs)
    return ctx, watch(ctx.new_page(), errors)


# Erase data (Settings): what's left in this browser. The database is listed while it exists; every
# utility-bills.* localStorage key counts.
STORED_JS = """() => indexedDB.databases().then(dbs => ({
  db: dbs.some(d => d.name === 'utility_bills_db'),
  keys: Object.keys(localStorage).filter(k => k.indexOf('utility-bills.') === 0)
}))"""

# A connection that ignores another tab's request to delete the database, like a tab still running an
# EnergíaPR from before v0.4.7: Erase data is blocked until it closes.
HOLD_DB_JS = """() => new Promise((resolve, reject) => {
  const req = indexedDB.open('utility_bills_db');
  req.onsuccess = () => { window.__heldDb = req.result; resolve(true); };
  req.onerror = () => reject(req.error);
})"""


# Counts how often this page shows the cleared state (it must be once, however many signals arrive).
COUNT_CLEARED_JS = """() => { window.__cleared = 0; const f = SettingsView.showCleared;
  SettingsView.showCleared = function () { window.__cleared++; return f.apply(this, arguments); }; }"""

# This page's deleteDatabase fails, as it could on a full or damaged disk.
FAIL_DELETE_JS = """() => { indexedDB.deleteDatabase = () => { const req = {};
  setTimeout(() => { if (req.onerror) req.onerror(); }, 50); return req; }; }"""


def load_samples(page, base, timeout=10000):
    """Opens Settings on a page and loads the sample bills (all of them stored once State has them). With nothing
    saved it clicks Load example bills; with bills saved (a check's own set) Settings has no such button (#171), so
    the samples are put back the way the loader does it."""
    page.goto(f"{base}#/settings")
    page.wait_for_function("State.loaded", timeout=timeout)
    if page.evaluate("State.bills.length"):
        page.evaluate("b => UI.seal(b.filter(Calc.isBill)).then(s => UI.setBills(s, 'sample'))", BILLS)
    else:
        page.click("[data-action=samples]", timeout=timeout)
    page.wait_for_function("n => State.bills.length === n", arg=len(BILLS), timeout=timeout)


def clear_everything(page, base):
    """Clicks Erase data, then the confirm's Erase data, on the page's Settings."""
    if "#/settings" not in page.url:
        page.goto(f"{base}#/settings")
    page.click("[data-action=clear]", timeout=5000)
    page.click("[data-action=clear-yes]", timeout=5000)


def wait_toast(page, key, timeout=5000):
    """Waits for the toast to show t(key), in the page's language."""
    page.wait_for_function("k => !$('#toast').hidden && $('#toast').textContent === t(k)", arg=key, timeout=timeout)


def check_reload_empty(page, tag, fails):
    """After Erase data, a reload must finish loading with no bills and an empty database again."""
    page.reload()
    try:
        page.wait_for_function("State.loaded === true", timeout=5000)
    except PlaywrightError:
        fails.append(f"{tag} a reload never finished loading (State.loaded stays false)")
        return
    if page.evaluate("State.bills.length"):
        fails.append(f"{tag} a reload shows {page.evaluate('State.bills.length')} bills, not 0")
    if page.evaluate("DB.load().then(r => r.bills.length)"):
        fails.append(f"{tag} the database has bills again after a reload")


def check_clear_everything(browser, args, base, fails):
    """Erase data deletes the database and every utility-bills.* key, in one tab and with a second one open.

    One tab: deleted, and a reload recreates an empty database with 0 bills. Two tabs: the second tab lets go
    of the database so the delete isn't blocked, and shows the cleared state, so it can't write the old bills
    back; the first tab then reloads with 0 bills. A tab that won't let go (an older EnergíaPR, simulated by a
    connection that ignores the request): the first tab says to close it and doesn't report the delete as done
    or show the cleared state, then finishes once it closes."""
    errors = []
    ctx, page = open_page(browser, args, errors, viewport={"width": 1280, "height": 900})
    try:
        tag = "[erase data, one tab]"
        page.goto(base)
        page.evaluate("localStorage.clear(); indexedDB.deleteDatabase('utility_bills_db')")
        load_samples(page, base)
        page.evaluate("setLang('es'); setDetailLevel('detailed')")      # settings are stored too
        # The button and its confirm say Erase data / Borrar datos (#148).
        page.goto(f"{base}#/settings")
        for lang, want in (("en", "Erase data"), ("es", "Borrar datos")):
            page.evaluate(f"setLang('{lang}')")
            page.click("[data-action=clear]", timeout=5000)
            got = page.evaluate("[$('[data-action=clear]').textContent.trim(), $('[data-action=clear-yes]').textContent.trim()]")
            if got != [want, want]:
                fails.append(f"{tag} {lang}: the button and its confirm read {got}, not {want!r}")
            # Soft red, not the amber of warnings: text --danger-ink, border --danger-line.
            red = page.evaluate("""() => { const b = $('[data-action=clear]'), cs = getComputedStyle(b), probe = document.createElement('i');
                document.body.appendChild(probe); const c = v => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
                const r = [cs.color === c('--danger-ink'), cs.borderTopColor === c('--danger-line')]; probe.remove(); return r; }""")
            if red != [True, True]:
                fails.append(f"{tag} {lang}: the Erase data button isn't --danger-ink text with a --danger-line border ({red})")
            page.click("[data-action=clear-no]", timeout=5000)
        page.evaluate("setLang('es')")
        clear_everything(page, base)
        # The message and the page stay in the language in use (Spanish), kept in memory only: nothing is saved.
        try:
            page.wait_for_function("!$('#toast').hidden && $('#toast').textContent === I18N.dict.es['set.data.cleared']", timeout=5000)
        except PlaywrightError:
            fails.append(f"{tag} no 'Se borraron tus datos' toast in Spanish (got {page.inner_text('#toast')!r})")
        left = page.evaluate(STORED_JS)
        if left["db"]:
            fails.append(f"{tag} utility_bills_db is still listed after Erase data")
        if left["keys"]:
            fails.append(f"{tag} localStorage keys left: {', '.join(left['keys'])}")
        if page.evaluate("State.bills.length || State.detailLevel !== 'simple'"):
            fails.append(f"{tag} the page doesn't show the cleared state (bills or level kept)")
        if page.evaluate("State.lang") != "es" or page.evaluate("document.documentElement.lang") != "es":
            fails.append(f"{tag} the page switched language under the message (expected it to stay Spanish)")
        check_reload_empty(page, tag, fails)
        if page.evaluate("State.lang") != "en":
            fails.append(f"{tag} after a reload the page is {page.evaluate('State.lang')!r}, not the browser's language (en)")

        tag = "[erase data, second tab open]"
        load_samples(page, base)
        other = watch(ctx.new_page(), errors)
        other.goto(base)
        other.wait_for_function("n => State.loaded && State.bills.length === n", arg=len(BILLS), timeout=10000)
        other.evaluate(COUNT_CLEARED_JS)
        clear_everything(page, base)
        try:
            wait_toast(page, "set.data.cleared")
        except PlaywrightError:
            fails.append(f"{tag} no 'Your data was erased' toast (the delete is blocked by the other tab)")
        if page.evaluate(STORED_JS)["db"]:
            fails.append(f"{tag} utility_bills_db is still listed after Erase data")
        try:
            other.wait_for_function("State.bills.length === 0", timeout=5000)
            if not other.evaluate("!$('#toast').hidden && $('#toast').textContent === t('set.data.clearedElsewhere')"):
                fails.append(f"{tag} the other tab doesn't say the data was erased in another tab")
        except PlaywrightError:
            fails.append(f"{tag} the other tab still shows {other.evaluate('State.bills.length')} bills")
        other.wait_for_timeout(300)
        if other.evaluate("window.__cleared") != 1:
            fails.append(f"{tag} the other tab showed the cleared state {other.evaluate('window.__cleared')} times, not once")
        check_reload_empty(page, tag, fails)
        other.close()

        # Same, in a tab whose browser is in Spanish (its language must not count as something left to clear).
        tag = "[erase data, second tab, browser in Spanish]"
        load_samples(page, base)
        other = watch(ctx.new_page(), errors)
        other.goto(base)
        other.wait_for_function("n => State.loaded && State.bills.length === n", arg=len(BILLS), timeout=10000)
        other.evaluate("() => Object.defineProperty(navigator, 'languages', { get: () => ['es-PR'] })")
        other.evaluate(COUNT_CLEARED_JS)
        clear_everything(page, base)
        wait_toast(page, "set.data.cleared")
        try:
            other.wait_for_function("State.bills.length === 0", timeout=5000)
        except PlaywrightError:
            fails.append(f"{tag} the other tab shows {other.evaluate('State.bills.length')} bills, {other.evaluate('State.lang')}")
        other.wait_for_timeout(300)
        if other.evaluate("window.__cleared") != 1:
            fails.append(f"{tag} the other tab showed the cleared state {other.evaluate('window.__cleared')} times, not once")
        check_reload_empty(page, tag, fails)
        other.close()

        # A tab with no database connection (IndexedDB blocked there) hears about it through localStorage.
        tag = "[erase data, other tab without a database connection]"
        load_samples(page, base)
        other = watch(ctx.new_page(), errors)
        other.goto(base)
        other.wait_for_function("n => State.loaded && State.bills.length === n", arg=len(BILLS), timeout=10000)
        other.evaluate("() => { if (DB._db) { DB._db.close(); DB._db = null; } DB.open = () => Promise.reject(new Error('blocked')); }")
        clear_everything(page, base)
        wait_toast(page, "set.data.cleared")
        try:
            other.wait_for_function("State.bills.length === 0", timeout=5000)
            if not other.evaluate("!$('#toast').hidden && $('#toast').textContent === t('set.data.clearedElsewhere')"):
                fails.append(f"{tag} the other tab doesn't say everything was deleted in another tab")
        except PlaywrightError:
            fails.append(f"{tag} the other tab still shows {other.evaluate('State.bills.length')} bills")
        check_reload_empty(page, tag, fails)
        other.close()

        # An import waiting on its question in the other tab must not save the old bills back once it is answered.
        tag = "[erase data, question open in another tab]"
        load_samples(page, base)
        other = watch(ctx.new_page(), errors)
        other.goto(base)
        other.wait_for_function("n => State.loaded && State.bills.length === n", arg=len(BILLS), timeout=10000)
        changed = json.loads(json.dumps(BILLS[-1]))
        changed["meter"]["readingType"] = "estimated" if changed["meter"]["readingType"] == "actual" else "actual"
        other.evaluate("b => { window.__imp = UI.addBills([b]); }", changed)
        other.wait_for_selector("#ask[open]", timeout=5000)
        # A second import queued behind the question must be dropped too, not run on the emptied page.
        other.evaluate("b => { window.__imp2 = UI.addBills([b]); }", BILLS[0])
        clear_everything(page, base)
        wait_toast(page, "set.data.cleared")
        other.wait_for_function("State.bills.length === 0", timeout=5000)
        if other.evaluate("$('#ask').open"):
            fails.append(f"{tag} the question is still open in the other tab after the data was erased")
            other.click("#ask [data-ask=yes]")
        if other.evaluate("window.__imp") is not False:
            fails.append(f"{tag} the import went ahead after the data was erased")
        if other.evaluate("window.__imp2") is not False:
            fails.append(f"{tag} an import queued behind the question ran after the data was erased")
        other.wait_for_timeout(300)
        if other.evaluate("State.bills.length"):
            fails.append(f"{tag} the other tab shows {other.evaluate('State.bills.length')} bills again")
        check_reload_empty(page, tag, fails)
        other.close()

        tag = "[erase data, blocked by a tab that won't close]"
        load_samples(page, base)
        other = watch(ctx.new_page(), errors)
        other.goto(base)
        other.wait_for_function("State.loaded", timeout=10000)
        other.evaluate(HOLD_DB_JS)
        clear_everything(page, base)
        try:
            wait_toast(page, "set.data.waiting")
            if not page.is_visible("[data-clear-waiting]"):
                fails.append(f"{tag} Settings doesn't say it's waiting for the other tab")
        except PlaywrightError:
            fails.append(f"{tag} no toast saying to close the other EnergíaPR tabs")
        page.wait_for_timeout(300)
        if page.evaluate("$('#toast').textContent === t('set.data.cleared')"):
            fails.append(f"{tag} reports 'Your data was erased' while the delete is still blocked")
        if page.evaluate("State.bills.length") != len(BILLS):
            fails.append(f"{tag} shows the cleared state while the bills are still stored")
        enabled = [a for a in ("import", "clear") if not page.is_disabled(f"#main [data-action={a}]")]   # no Load example bills with bills saved (#171)
        if enabled:
            fails.append(f"{tag} buttons still enabled while the delete waits: {', '.join(enabled)}")
        # Loading bills while the delete waits (as the sample banner's Add your bills could) must not save them:
        # they would be back in the database once the delete finished. check_reload_empty catches that.
        page.evaluate("UI.loadSamples()")
        page.wait_for_timeout(500)
        other.evaluate("window.__heldDb.close()")
        try:
            wait_toast(page, "set.data.cleared")
        except PlaywrightError:
            fails.append(f"{tag} didn't finish once the other tab let go")
        left = page.evaluate(STORED_JS)
        if left["db"] or left["keys"]:
            fails.append(f"{tag} still stored once the other tab let go: "
                         f"{'utility_bills_db ' if left['db'] else ''}{', '.join(left['keys'])}")
        if page.evaluate("State.bills.length") or page.is_visible("[data-clear-waiting]"):
            fails.append(f"{tag} the page doesn't show the cleared state once done")
        check_reload_empty(page, tag, fails)

        # A delete that fails keeps the bills, and puts localStorage back, so a reload keeps the language and level.
        tag = "[erase data, the delete fails]"
        load_samples(page, base)
        page.evaluate("setLang('es'); setDetailLevel('detailed'); lsSet('tourSeen', ['add', 'gear'])")
        page.evaluate(FAIL_DELETE_JS)
        clear_everything(page, base)
        try:
            wait_toast(page, "set.data.clearFailed")
        except PlaywrightError:
            fails.append(f"{tag} no 'could not be deleted' toast")
        keys = page.evaluate(STORED_JS)["keys"]
        missing = [k for k in ("bills", "source", "lang", "detailLevel", "tourSeen") if "utility-bills." + k not in keys]
        if missing:
            fails.append(f"{tag} localStorage lost {', '.join(missing)} although nothing was deleted")
        page.reload()
        page.wait_for_function("State.loaded", timeout=5000)
        got = page.evaluate("[State.bills.length, State.lang, State.detailLevel]")
        if got != [len(BILLS), "es", "detailed"]:
            fails.append(f"{tag} after a reload: {got[0]} bills, {got[1]}, {got[2]} (expected {len(BILLS)}, es, detailed)")
        page.evaluate("setLang('en'); setDetailLevel('simple')")
        clear_everything(page, base)
        wait_toast(page, "set.data.cleared")
    except PlaywrightError as e:
        fails.append(f"{tag} could not be checked ({first_line(e)})")
    fails += [f"[erase data] {e}" for e in errors]
    ctx.close()


# What ChartKit.tooltipSwatch gives kinds of series no page draws yet, on throwaway charts: a pie slice shows its fill,
# not its white separator border; a band with no visible stroke shows its fill, flattened to one even colour; a line
# too dark for the tooltip (--ink-2) shows in --on-dark, while a dark colour with a hue (--warn-ink) keeps it;
# a dashed line keeps its dash; a bar with its own border keeps it (like the legend), one without gets a 3px stroke.
# Returns what's wrong, including a missing or throwing tooltipSwatch, so the rest of the run still reports.
SWATCH_RULES_JS = """() => {
  if (typeof ChartKit.tooltipSwatch !== 'function') return ['ChartKit.tooltipSwatch is missing'];
  const css = ChartKit.css, lc = v => String(v).toLowerCase(), onDark = lc(css('--on-dark')), bad = [], made = [];
  const mk = cfg => {
    const d = document.createElement('div');
    d.className = 'swatch-test';
    d.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:200px';
    d.innerHTML = '<canvas></canvas>';
    document.body.appendChild(d);
    const c = new Chart(d.firstChild, { ...cfg, options: { animation: false } });
    made.push(c);
    return c;
  };
  const sw = (chart, datasetIndex) => ChartKit.tooltipSwatch({ chart, datasetIndex, dataIndex: 0 });
  try {
    const pie = mk({ type: 'doughnut', data: { labels: ['a', 'b'], datasets: [{ data: [3, 2], backgroundColor: [css('--bar'), css('--est-line')] }] } });
    let s = sw(pie, 0);
    if (lc(s.borderColor) !== lc(css('--bar')) || lc(s.backgroundColor) !== lc(css('--bar'))) bad.push(`pie slice isn't its own fill (${s.borderColor} around ${s.backgroundColor})`);
    const lines = mk({ type: 'line', data: { labels: ['a', 'b'], datasets: [
      { data: [2, 3], fill: '+1', borderWidth: 0, borderColor: 'transparent', backgroundColor: 'rgba(196,118,18,0.25)' },
      { data: [1, 2], borderWidth: 0, borderColor: 'transparent' },
      { data: [3, 4], borderColor: css('--ink-2') },
      { data: [4, 5], borderColor: css('--bar'), borderDash: [6, 4] }
    ] } });
    s = sw(lines, 0);
    const band = Chart.helpers.color(String(s.backgroundColor));
    if (!band.valid || band.rgb.a !== 1 || lc(s.backgroundColor) === onDark) bad.push(`fill-only band isn't its flattened fill (${s.backgroundColor})`);
    if (lc(sw(lines, 2).backgroundColor) !== onDark) bad.push('--ink-2 line isn\\'t shown in --on-dark');
    if (!(sw(lines, 3).borderDash || []).length) bad.push('dashed line lost its dash');
    const bars = mk({ type: 'bar', data: { labels: ['a'], datasets: [
      { data: [3], backgroundColor: css('--warn-ink') },
      { data: [2], backgroundColor: css('--est-fill'), borderColor: css('--est-line'), borderWidth: 1.5 }
    ] } });
    s = sw(bars, 0);
    if (lc(s.backgroundColor) !== lc(css('--warn-ink'))) bad.push('--warn-ink bar lost its colour');
    if (s.borderWidth !== 3) bad.push(`borderless bar's stroke is ${s.borderWidth}px, not 3px`);
    s = sw(bars, 1);
    if (s.borderWidth !== 1.5 || lc(s.borderColor) !== lc(css('--est-line'))) bad.push(`bordered bar didn't keep its 1.5px ${css('--est-line')} border (${s.borderWidth}px ${s.borderColor})`);
  } catch (e) {
    bad.push(`threw ${e.message}`);
  } finally {
    made.forEach(c => c.destroy());
    document.querySelectorAll('.swatch-test').forEach(d => d.remove());
  }
  return bad;
}"""


def check_swatch_rules(page, tag, fails):
    """Tooltip swatch rules for series no page draws yet (SWATCH_RULES_JS)."""
    fails += [f"{tag} tooltip swatch rule: {why}" for why in page.evaluate(SWATCH_RULES_JS)]


def first_line(e):
    """First non-empty line of a Playwright error's message, or the error's type if it has none."""
    return next((ln for ln in (e.message or str(e)).splitlines() if ln.strip()), type(e).__name__)


def hover(page, canvas, tag, fails, must_show=False):
    """Hovers the canvas's middle bar (or the nearest one with a value); the tooltip must fully show, with the bar
    listed first and good swatches, and the hovered bar must get its thin ink outline. A canvas that isn't on
    screen is skipped, unless must_show; anything else that can't be hovered fails. Returns True once hovered,
    False if it couldn't be (recorded in fails), None if skipped."""
    try:
        pt = canvas.evaluate(HOVER_POINT_JS)
    except PlaywrightError as e:
        pt = {"why": first_line(e)}
    if pt.get("skip") and not must_show:
        return None
    if "why" in pt:
        fails.append(f"{tag} could not be hovered ({pt['why']})")
        return False
    page.evaluate("() => { const t = $('#toast'); if (t) t.hidden = true; }")   # a toast must not cover the bar
    page.mouse.move(pt["x"], pt["y"])
    page.wait_for_timeout(700)                                  # tooltip fade + move
    tip = canvas.evaluate(TOOLTIP_JS)
    page.mouse.move(1, 1)
    if tip["opacity"] < 0.99:
        fails.append(f"{tag} tooltip did not show on hover (opacity {tip['opacity']:.2f})")
    elif not tip["first"]:                                      # shown, but every row filtered out
        fails.append(f"{tag} tooltip shows no rows")
    elif tip["hasBar"] and tip["first"] != "bar":
        fails.append(f"{tag} tooltip lists the {tip['first']} before the bar")
    fails += [f"{tag} tooltip swatch {why}" for why in tip["swatch"]]
    fails += [f"{tag} hovered bar has no 1px ink outline (border is {got})" for got in tip["outline"]]
    fails += [f"{tag} hatched bar {why}" for why in tip["hatch"]]
    return True


def check_drawn(page, canvas, tag, fails, must_show=False):
    """The chart must be drawn once its animation is over. It gets GRACE_MS past the end Chart.js planned for its
    animations, so a chart with a longer animation isn't failed, checked every POLL_MS. A canvas that isn't on
    screen is skipped, unless must_show; one no longer on the page fails, since its replacement isn't being checked.
    Returns True if drawn, False if it failed (recorded in fails), None if skipped."""
    try:
        where = canvas.evaluate(SCREEN_JS)
        if where == "hidden" and not must_show:
            return None
        if where == "shown":
            timeout = GRACE_MS + canvas.evaluate(ANIMATION_LEFT_JS)
            page.wait_for_function(f"([cv, o]) => !({NOT_DRAWN_JS})(cv, o)", arg=[canvas, {"final": False}],
                                   polling=POLL_MS, timeout=timeout)
            return True
        why = canvas.evaluate(NOT_DRAWN_JS)                     # gone, or a test chart that isn't on screen
    except PlaywrightError:                                     # timed out, or the page went away
        try:
            why = canvas.evaluate(NOT_DRAWN_JS)
        except PlaywrightError as e:
            why = f"could not be checked ({first_line(e)})"
    if not why:                                                 # drew just as the wait gave up
        return True
    fails.append(f"{tag} {why}")
    return False


def check_page_charts(page, tag, fails, hover_them, shot=None):
    """Draw check on every chart on the page; a page whose charts are all off screen fails, since none was checked.
    Then the screenshot, if asked (before any hover, so no tooltip shows in it), then, if hover_them, the hover check
    on each chart that drew (one that's hidden, or already reported by the draw check, isn't hovered). Used by the
    desktop and phone pass and the reduced-motion pass, so both apply the same rules. Returns how many were hovered."""
    canvases = page.query_selector_all("main canvas")
    drawn = [check_drawn(page, cv, f"{tag} chart {i + 1}", fails) for i, cv in enumerate(canvases)]
    if canvases and all(d is None for d in drawn):
        fails.append(f"{tag} no chart is on screen ({len(canvases)} hidden), so none was checked")
    if shot:
        page.screenshot(path=shot, full_page=True)
    if not hover_them:
        return 0
    return sum(1 for i, cv in enumerate(canvases) if drawn[i] and hover(page, cv, f"{tag} chart {i + 1}", fails))


def hover_test_chart(page, tag, fails):
    """Hover check on a throwaway chart, then a second one must still draw; both removed afterwards.
    Both must be on screen and checked, so this can't pass without testing anything. A test chart that can't be
    built (a chart bug that throws while one is created, say) is reported, and the run goes on."""
    try:
        why = page.evaluate(TEST_CHART_JS)
        if why:
            fails.append(f"{tag} can't read Chart.js's animations ({why}): the draw check would pass every chart")
        page.wait_for_timeout(400)                              # first-draw animation
        hover(page, page.query_selector("#hover-test-chart"), f"{tag} test chart", fails, must_show=True)
        page.evaluate(REMOVE_TEST_CHART_JS)
        page.evaluate(TEST_CHART_JS)
        check_drawn(page, page.query_selector("#hover-test-chart"), f"{tag} test chart drawn after a hover", fails,
                    must_show=True)
    except PlaywrightError as e:
        fails.append(f"{tag} test chart could not be checked ({first_line(e)})")
    finally:
        try:
            page.evaluate(REMOVE_TEST_CHART_JS)
        except PlaywrightError:
            pass                                                # the page itself is gone; nothing left to clean


ACCOUNT, OTHER_ACCOUNT, NAME = "1234567890", "5550001111", "Persona Inventada"


def own(bill, account=ACCOUNT, **changes):
    """A sample turned into a bill of the user's own, as a parser would hand it over."""
    b = json.loads(json.dumps(bill))
    b["source"]["parserVersion"] = "test-1"
    b["source"]["file"] = f"bill-{account}.pdf"
    b["account"]["number"] = account
    b["customerName"] = NAME
    b["meter"]["number"] = "000111222"
    b.update(changes)
    return b


STORAGE_JS = """async () => {
  const db = await DB.open();
  const all = store => new Promise(r => { db.transaction(store).objectStore(store).getAll().onsuccess = e => r(e.target.result); });
  return JSON.stringify([await all('bills'), await all('meta'), Object.assign({}, localStorage)]);
}"""


def check_import(page, base, fails):
    """Duplicates, changed bills, accounts and what gets stored (js/bill-hash.js, UI.addBills)."""
    def bad(msg):
        fails.append(f"[import] {msg}")

    def reset():
        page.goto(base)
        page.evaluate("DB.clearAll()")
        page.reload()
        page.wait_for_function("State.loaded")

    def imp(bills, answer=None):
        """Imports through the app; answers the question dialog if one opens. Returns the toast."""
        page.evaluate("document.getElementById('toast').textContent = ''")
        page.evaluate("b => { window.__imp = UI.addBills(b); }", bills)
        if answer:
            page.wait_for_selector("#ask[open]")
            page.click(f"#ask [data-ask={answer}]")
        page.evaluate("window.__imp")
        if page.evaluate("document.getElementById('ask').open"):
            bad("the question dialog stayed open")
        return page.inner_text("#toast")

    count = lambda: page.evaluate("State.bills.length")

    reset()
    page.evaluate("setLang('en')")
    if not page.evaluate("Fingerprint.canKey()"):
        bad("Web Crypto is not available on localhost")

    # Samples: adding one again changes nothing.
    page.click("[data-action=samples]")
    page.wait_for_function("State.bills.length === %d" % len(BILLS))
    if not page.evaluate("State.bills.every(b => b.fingerprint && !Fingerprint.needsIntake(b))"):
        bad("sample bills were stored without fingerprints")
    toast = imp([BILLS[3]])
    if count() != len(BILLS) or "already added this bill" not in toast:
        bad(f"a sample added twice: {count()} bills, toast {toast!r}")
    # A file mixing sample and own bills is turned away, so the samples never become own bills.
    toast = imp([own(BILLS[0]), BILLS[1]])
    if count() != len(BILLS) or page.evaluate("State.source") != "sample" or "example bills" not in toast:
        bad(f"mixed file onto samples: {count()} bills, source {page.evaluate('State.source')}, toast {toast!r}")

    # Own bills replace the samples; the same file again adds nothing.
    mine = [own(b) for b in BILLS[:6]]
    toast = imp(mine)
    if count() != 6 or page.evaluate("State.source") != "user" or "Added 6 bills" not in toast:
        bad(f"own bills: {count()} bills, source {page.evaluate('State.source')}, toast {toast!r}")
    toast = imp(mine)
    if count() != 6 or "already added these 6 bills" not in toast:
        bad(f"same file twice: {count()} bills, toast {toast!r}")
    toast = imp([own(b) for b in BILLS[4:9]])
    if count() != 9 or "Added 3 bills" not in toast or "2 were already here" not in toast:
        bad(f"overlapping file: {count()} bills, toast {toast!r}")

    # Nothing identifying is stored, in either store.
    stored = page.evaluate(STORAGE_JS)
    for secret in [ACCOUNT, ACCOUNT[-4:], NAME, "000111222", ".pdf", "numberLast4", "serviceAddressHash"]:
        if secret in stored:
            bad(f"storage contains {secret!r}")
    key = page.evaluate("Fingerprint.keys(State.bills)")
    if len(key) != 1 or not re.fullmatch(r"[0-9a-f]{64}", key[0]) or not page.evaluate("/^[0-9a-f]{32}$/.test(State.salt)"):
        bad("own bills have no account key or salt")

    # A changed bill asks first: keep, then replace. Esc keeps.
    changed = own(BILLS[2])
    changed["meter"]["readingType"] = "estimated" if BILLS[2]["meter"]["readingType"] == "actual" else "actual"
    was = BILLS[2]["meter"]["readingType"]
    now = "State.bills.find(b => b.id === %s).meter.readingType" % json.dumps(BILLS[2]["id"])
    toast = imp([changed], answer="no")
    if count() != 9 or page.evaluate(now) != was or "left as it was" not in toast:
        bad(f"changed bill, keep: {page.evaluate(now)}, toast {toast!r}")
    page.evaluate("b => { window.__imp = UI.addBills(b); }", [changed])
    page.wait_for_selector("#ask[open]")
    question = page.inner_text("#ask")
    if "has changed since you added it" not in question or re.search(r"\{\w+\}", question):
        bad(f"question reads {question!r}")
    if page.evaluate("Array.from(document.querySelectorAll('#ask [data-ask]')).map(b => b.getAttribute('data-ask') + ':' + b.className).join(' ')") != "yes:btn primary no:btn":
        bad("the Replace it? question no longer has its blue Replace first")
    page.keyboard.press("Escape")
    page.evaluate("window.__imp")
    if page.evaluate(now) != was:
        bad("Esc on the question replaced the bill")
    toast = imp([changed], answer="yes")
    if count() != 9 or page.evaluate(now) == was or "was replaced" not in toast:
        bad(f"changed bill, replace: {page.evaluate(now)}, toast {toast!r}")
    page.evaluate("setLang('es')")
    page.evaluate("b => { window.__imp = UI.addBills(b); }", [own(BILLS[2]), own(BILLS[3], kwh=1)])
    page.wait_for_selector("#ask[open]")
    question = page.inner_text("#ask")
    if "2 facturas cambiaron" not in question or "Reemplazar" not in question:
        bad(f"Spanish question reads {question!r}")
    page.click("#ask [data-ask=no]")
    page.evaluate("window.__imp")
    page.evaluate("setLang('en')")
    check_ask(page, bad)

    # A second account and sample bills are both turned away.
    toast = imp([own(BILLS[10], account=OTHER_ACCOUNT)])
    if count() != 9 or "different account" not in toast or OTHER_ACCOUNT[-4:] in toast:
        bad(f"second account: {count()} bills, toast {toast!r}")
    toast = imp([BILLS[12]])
    if count() != 9 or "example bills" not in toast:
        bad(f"sample into own bills: {count()} bills, toast {toast!r}")
    toast = imp([own(BILLS[13]), BILLS[14]])
    if count() != 9 or page.evaluate(SAMPLE_STORED) or "example bills" not in toast:
        bad(f"mixed file onto own bills: {count()} bills, toast {toast!r}")
    # A bill with no account number (none read from its PDF) belongs to the account already here.
    no_number = json.loads(page.evaluate(
        "JSON.stringify(State.bills.slice(0, 2).map(b => { const o = Object.assign({}, b); delete o.fingerprint;"
        " o.account = Object.assign({}, b.account); delete o.account.key; return o; }))"))
    toast = imp(no_number + [dict(own(BILLS[11]), account=BILLS[11]["account"])])
    if count() != 10 or "Added 1 bill" not in toast or "2 were already here" not in toast:
        bad(f"bills with no account number: {count()} bills, toast {toast!r}")

    # Reload: bills, account key and salt survive, and the same file is still recognised.
    salt = page.evaluate("State.salt")
    page.reload()
    page.wait_for_function("State.loaded")
    if count() != 10 or page.evaluate("State.salt") != salt or page.evaluate("Fingerprint.keys(State.bills)") != key:
        bad("bills, account key or salt did not survive a reload")
    toast = imp(mine[:1])
    if count() != 10 or "already added this bill" not in toast:
        bad(f"after reload: {count()} bills, toast {toast!r}")

    # Two imports at once run one after the other: the second waits for the first one's question, and both are kept.
    changed5 = own(BILLS[5])
    changed5["meter"]["readingType"] = "estimated" if BILLS[5]["meter"]["readingType"] == "actual" else "actual"
    rt5 = "State.bills.find(b => b.id === %s).meter.readingType" % json.dumps(BILLS[5]["id"])
    page.evaluate("([a, b]) => { window.__a = UI.addBills(a); window.__b = UI.addBills(b); }",
                  [[changed5], [own(BILLS[16])]])
    page.wait_for_selector("#ask[open]")
    page.wait_for_timeout(300)
    if count() != 10:
        bad(f"a second import saved while the first one's question was open: {count()} bills")
    page.click("#ask [data-ask=yes]")
    page.evaluate("Promise.all([window.__a, window.__b])")
    if count() != 11 or page.evaluate(rt5) != changed5["meter"]["readingType"]:
        bad(f"two imports at once: {count()} bills (11 expected), changed bill reads {page.evaluate(rt5)!r}")

    # Bills saved from the PDF review page (ImportView.save → UI.addBills) wait for an open question too.
    changed6 = own(BILLS[6])
    changed6["meter"]["readingType"] = "estimated" if BILLS[6]["meter"]["readingType"] == "actual" else "actual"
    rt6 = "State.bills.find(b => b.id === %s).meter.readingType" % json.dumps(BILLS[6]["id"])
    page.evaluate("([a, b]) => { window.__a = UI.addBills(a); window.__b = UI.addBills(b); }",
                  [[changed6], [own(BILLS[17])]])
    page.wait_for_selector("#ask[open]")
    page.wait_for_timeout(300)
    if count() != 11:
        bad(f"bills from the review page saved while an import's question was open: {count()} bills")
    page.click("#ask [data-ask=no]")
    page.evaluate("Promise.all([window.__a, window.__b])")
    if count() != 12 or page.evaluate(rt6) != BILLS[6]["meter"]["readingType"]:
        bad(f"review page behind a question: {count()} bills (12 expected), kept bill reads {page.evaluate(rt6)!r}")

    # Loading the example bills waits for an open question too, and once it's answered the own bills are still
    # there, so the example bills never replace them (#171).
    changed7 = own(BILLS[7])
    changed7["meter"]["readingType"] = "estimated" if BILLS[7]["meter"]["readingType"] == "actual" else "actual"
    page.evaluate("b => { window.__a = UI.addBills(b); UI.loadSamples(); }", [changed7])
    page.wait_for_selector("#ask[open]")
    page.wait_for_timeout(300)
    if count() != 12 or page.evaluate("State.source") != "user":
        bad(f"example bills loaded while an import's question was open: {count()} bills, source {page.evaluate('State.source')}")
    page.click("#ask [data-ask=no]")
    page.evaluate("window.__a")
    page.evaluate("UI._importing")   # wait until the queued loader has run (or refused)
    if count() != 12 or page.evaluate("State.source") != "user":
        bad(f"example bills replaced own bills after the question: {count()} bills, source {page.evaluate('State.source')}")

    # Load example bills (#171): offered in Settings only while nothing is saved, and the loader refuses otherwise.
    page.goto(f"{base}#/settings")
    page.wait_for_selector("#main [data-action=import]")
    if page.query_selector("#main [data-action=samples]"):
        bad("Settings offers Load example bills while the person's own bills are saved")
    page.evaluate("UI.loadSamples()")
    page.evaluate("UI._importing")
    if count() != 12 or page.evaluate("State.source") != "user":
        bad(f"UI.loadSamples() replaced own bills: {count()} bills, source {page.evaluate('State.source')}")

    # Erase data removes the salt too.
    page.goto(f"{base}#/settings")
    page.click("[data-action=clear]")
    page.click("[data-action=clear-yes]")
    page.wait_for_function("State.bills.length === 0")
    left = json.loads(page.evaluate("JSON.stringify(Object.assign({}, localStorage))"))
    if page.evaluate("State.salt") is not None or left:
        bad(f"Erase data left salt or storage behind: {left}")
    page.wait_for_selector("#main [data-action=import]")
    if not page.query_selector("#main [data-action=samples]"):
        bad("Settings hides Load example bills with nothing saved")
    page.click("#main [data-action=samples]")
    page.wait_for_function("State.bills.length === %d" % len(BILLS))
    page.wait_for_selector("#main [data-action=import]")
    if page.query_selector("#main [data-action=samples]"):
        bad("Settings still offers Load example bills with the example bills loaded")
    page.click("[data-action=clear]")
    page.click("[data-action=clear-yes]")
    page.wait_for_function("State.bills.length === 0")

    # Bills saved by an earlier version lose their identifying fields on the next visit.
    old = []
    for b in BILLS[:4]:
        o = json.loads(json.dumps(b))
        o["source"].update(parserVersion="test-1", file="old.pdf")
        o["account"].update(numberLast4="7890", serviceAddressHash="feedfacefeedface")
        o["meter"]["number"] = "000111222"
        old.append(o)
    page.evaluate("b => DB.save(b, 'user', null)", old)
    page.reload()
    page.wait_for_function("State.loaded")
    page.wait_for_timeout(300)
    stored = page.evaluate(STORAGE_JS)
    leaks = [x for x in ["numberLast4", "7890", "feedface", "000111222", "old.pdf"] if x in stored]
    if count() != 4 or leaks or not page.evaluate("State.bills.every(b => !Fingerprint.needsIntake(b))"):
        bad(f"earlier-version bills: {count()} bills, still stored: {leaks}")
    toast = imp([own(BILLS[1])])
    if count() != 4 or "already added this bill" not in toast or len(page.evaluate("Fingerprint.keys(State.bills)")) != 1:
        bad(f"earlier-version bills then the same bill with its account: {count()} bills, toast {toast!r}")

    # A bill saved before its printed history was read (#104): adding its PDF again fills in the history, nothing else.
    reset()
    page.evaluate("setLang('en')")
    full = next(b for b in reversed(BILLS) if len(b.get("history13") or []) == 13)
    imp([own(full, history13=[])])
    toast = imp([own(full)])
    got = page.evaluate("State.bills.map(b => (b.history13 || []).length)")
    if got != [13] or "history was added" not in toast:
        bad(f"the same bill again with its printed history: history lengths {got}, toast {toast!r}")
    toast = imp([own(full)])
    if count() != 1 or "already added this bill" not in toast:
        bad(f"the same bill a third time: {count()} bills, toast {toast!r}")

    # A migration that fails still shows the bills, leaves storage as it was, and runs again next visit.
    page.evaluate("DB.clearAll()")
    page.evaluate("b => DB.save(b, 'user', null)", old)
    broken = (ROOT / "js" / "bill-hash.js").read_text(encoding="utf-8") + \
        "\nFingerprint.stamp = function () { throw new Error('stamp failed (check_app stub)'); };\n"
    page.context.route("**/js/bill-hash.js", lambda route: route.fulfill(
        status=200, body=broken, headers={"content-type": "application/javascript"}))
    page.reload()
    try:
        page.wait_for_function("State.loaded", timeout=5000)
        if count() != 4:
            bad(f"failed migration: {count()} bills shown")
        if not page.evaluate("DB.load().then(r => r.bills.length === 4 && r.bills.every(b => b.account.numberLast4 === '7890'))"):
            bad("failed migration changed what was stored")
    except PlaywrightTimeout:
        bad("failed migration: the app never finished loading")
    page.context.unroute("**/js/bill-hash.js")
    page.reload()
    page.wait_for_function("State.loaded")
    try:
        page.wait_for_function("DB.load().then(r => r.bills.length === 4 && r.bills.every(b => !Fingerprint.needsIntake(b)))",
                               timeout=5000)
    except PlaywrightTimeout:
        bad("after a failed migration, the next visit did not migrate")
    page.evaluate("DB.clearAll()")


def check_delete(page, base, fails, tag="[delete]"):
    """Deleting one bill (UI.removeBill), from "Delete this bill" in the editor (#79 moved it there from Home's table):
    example bills have no Edit button; Keep and Esc keep the bill; Delete removes it from both stores and survives a
    reload; the corrected-bill questions name what else changes; a stand-in month has no Edit button; deleting the
    last bill returns to the first screen and resets the salt."""
    def bad(msg):
        fails.append(f"{tag} {msg}")

    def home():
        page.goto(base + "#/home")
        page.wait_for_function("State.loaded")
        page.wait_for_timeout(300)
        if page.is_visible("[data-expander=home-bills]") and page.get_attribute("[data-expander=home-bills]", "aria-expanded") != "true":
            page.click("[data-expander=home-bills]")

    def ask_text(bill_id):
        page.goto(base + "#/edit?bill=" + bill_id)
        page.wait_for_selector(".imp-card [data-action=delete]")
        page.click(".imp-card [data-action=delete]")
        page.wait_for_selector("#ask[open]")
        return page.inner_text("#ask-text")

    def answer(which):
        page.click(f"#ask [data-ask={which}]")
        page.wait_for_function("!document.getElementById('ask').open")
        page.wait_for_timeout(300)

    stored_ids = "DB.load().then(r => r.bills.map(b => b.id).sort().join(','))"
    page.goto(base)
    page.evaluate("DB.clearAll()")
    page.reload()
    page.wait_for_function("State.loaded")
    page.evaluate("setLang('en'); setDetailLevel('simple')")

    # Example bills: no trash can.
    page.click("[data-action=samples]")
    page.wait_for_function("State.bills.length === %d" % len(BILLS))
    home()
    if page.query_selector("[data-edit-bill]"):
        bad("example bills show an Edit button")

    # Own bills: the 14 bills from Oct 2025 on, which include the corrected pair (Dec 2025 corrected by Feb 2026).
    mine = [own(b) for b in BILLS[10:]]
    page.evaluate("b => UI.addBills(b)", mine)
    page.wait_for_function("State.source === 'user' && State.bills.length === %d" % len(mine))
    home()
    buttons = len(page.query_selector_all("[data-edit-bill]"))
    if buttons != len(mine):
        bad(f"{buttons} Edit buttons for {len(mine)} bills")
    if len(page.query_selector_all("tbody td:first-child [data-edit-bill]")) != buttons:
        bad("an Edit button is not next to its bill's month")
    if page.query_selector("tbody [data-delete-bill], tbody .del-btn"):
        bad("the bills table still has a trash can")
    if not page.evaluate("""() => { const t = document.querySelector('[data-edit-bill]').getBoundingClientRect();
        return t.right <= window.innerWidth && t.left >= 0; }"""):
        bad("the first Edit button is off-screen")

    middle = BILLS[13]["id"]
    month = page.evaluate("id => Fmt.monthYearLong(State.bills.find(b => b.id === id).period.end.slice(0, 7))", middle)
    text = ask_text(middle)
    if month not in text or "can't be undone" not in text:
        bad(f"the question doesn't name {month!r}: {text!r}")
    # Cancel first, plain and focused; Delete second, red; no blue button (#70).
    btns = page.evaluate("""() => Array.from(document.querySelectorAll('#ask [data-ask]')).map(b => ({
        a: b.getAttribute('data-ask'), t: b.textContent.trim(), cls: b.className, bg: getComputedStyle(b).backgroundColor,
        focus: b === document.activeElement }))""")
    red = page.evaluate("() => { const s = document.createElement('span'); s.style.color = 'var(--danger-ink)'; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return c; }")
    if [b["a"] for b in btns] != ["no", "yes"] or [b["t"] for b in btns] != ["Cancel", "Delete"]:
        bad(f"the delete question's buttons read {[(b['a'], b['t']) for b in btns]}, not Cancel then Delete")
    elif btns[1]["bg"] != red or "primary" in btns[0]["cls"] + btns[1]["cls"] or not btns[0]["focus"]:
        bad(f"the delete question's buttons look wrong: {btns}, red {red}")
    answer("no")
    if page.evaluate("State.bills.length") != len(mine):
        bad("Keep it deleted the bill")
    ask_text(middle)
    page.keyboard.press("Escape")
    page.wait_for_timeout(300)
    if page.evaluate("State.bills.length") != len(mine):
        bad("Esc deleted the bill")

    ask_text(middle)
    answer("yes")
    if page.evaluate("State.bills.length") != len(mine) - 1 or page.evaluate("id => State.bills.some(b => b.id === id)", middle):
        bad("Delete did not remove the bill")
    if month not in page.inner_text("#toast"):
        bad(f"no toast naming {month!r}")
    if page.evaluate(stored_ids) != ",".join(sorted(b["id"] for b in mine if b["id"] != middle)):
        bad("storage does not match after the delete")
    page.reload()
    page.wait_for_function("State.loaded")
    if page.evaluate("State.bills.length") != len(mine) - 1:
        bad("the deleted bill came back after a reload")
    home()
    if "Missing bill" not in page.inner_text("main"):
        bad("no gap flag after deleting a middle bill")

    # Corrected pair: the corrector's question names the month it corrects; the corrected month's names the corrector.
    corrector, corrected = BILLS[16]["id"], BILLS[16]["adjustments"][0]["replacesBillId"]
    text = ask_text(corrector)
    if "also corrects" not in text:
        bad(f"the corrector's question doesn't say what it corrects: {text!r}")
    answer("no")
    text = ask_text(corrected)
    if "corrected figures stay" not in text:
        bad(f"the corrected month's question doesn't say the correction stays: {text!r}")
    answer("yes")
    home()
    stand_in = page.evaluate("id => Calc.rows(State.bills).some(r => r.id === id && r.standIn)", corrected)
    if not stand_in:
        bad("the corrected month did not stay as a stand-in after its bill was deleted")
    if page.query_selector(f"[data-edit-bill={json.dumps(corrected)}]"):
        bad("a stand-in month shows an Edit button")
    # The corrector's question, now that the month it corrects is a stand-in: that month goes too, no originals to go back to.
    text = ask_text(corrector)
    if "goes too" not in text or "original figures" in text:
        bad(f"the corrector's question doesn't say the stand-in month goes too: {text!r}")
    answer("no")

    # A delete waits for an import's open question, and neither saves over the other.
    changed = own(BILLS[20])
    changed["meter"]["readingType"] = "estimated" if BILLS[20]["meter"]["readingType"] == "actual" else "actual"
    victim = BILLS[22]["id"]
    n0 = page.evaluate("State.bills.length")
    page.evaluate("b => { window.__imp = UI.addBills(b); }", [changed])
    page.wait_for_selector("#ask[open]")
    page.evaluate("id => { window.__del = UI.removeBill(id, { month: 'test', text: 'delete-test' }); }", victim)
    page.wait_for_timeout(300)
    if page.inner_text("#ask-text") == "delete-test":
        bad("the delete question showed while an import's question was open")
    page.click("#ask [data-ask=yes]")
    try:
        page.wait_for_function("document.getElementById('ask').open && document.getElementById('ask-text').textContent === 'delete-test'", timeout=5000)
        page.click("#ask [data-ask=yes]")
    except PlaywrightError:
        bad("the delete's question never came after the import's question was answered")
    page.evaluate("Promise.all([window.__imp, window.__del])")
    rt = page.evaluate("id => (State.bills.find(b => b.id === id) || {meter: {}}).meter.readingType", BILLS[20]["id"])
    if page.evaluate("State.bills.length") != n0 - 1 or page.evaluate("id => State.bills.some(b => b.id === id)", victim) or rt != changed["meter"]["readingType"]:
        bad(f"a delete queued behind an import: {page.evaluate('State.bills.length')} bills ({n0 - 1} expected), replaced bill reads {rt!r}")
    if page.evaluate(stored_ids) != ",".join(sorted(page.evaluate("State.bills.map(b => b.id)"))):
        bad("storage does not match after a delete queued behind an import")

    # Down to the last bill: back to the first screen, salt reset, settings kept.
    page.evaluate("setLang('es')")
    page.evaluate("""() => { const keep = State.bills[0]; return UI.setBills([keep], 'user'); }""")
    home()
    last = page.evaluate("State.bills[0].id")
    if "no se puede deshacer" not in ask_text(last).lower():
        bad("the Spanish question is missing")
    if page.evaluate("Array.from(document.querySelectorAll('#ask [data-ask]')).map(b => b.textContent.trim()).join('/')") != "Cancelar/Borrar":
        bad("the Spanish buttons don't read Cancelar, then Borrar")
    answer("yes")
    if page.evaluate("State.bills.length") != 0 or page.evaluate("State.salt") is not None or page.evaluate("State.source") is not None:
        bad("the last delete left bills, a source or a salt")
    if not page.query_selector("[data-action=samples]"):
        bad("no first screen after deleting the last bill")
    if page.evaluate("DB.load().then(r => r.salt)") is not None:
        bad("the salt is still stored after deleting the last bill")
    if page.evaluate("State.lang") != "es":
        bad("deleting the last bill reset the language")
    page.evaluate("setLang('en')")
    page.evaluate("DB.clearAll()")


def check_edit(page, base, fails, tag="[edit]", shots=None):
    """Editing a saved bill (#79): Edit by the month opens the editor; dates are locked; a changed field says what
    the bill says; Save keeps only the changed fields apart from the bill as read, every page uses them, and they
    survive a reload; Reset to original asks and drops them; a total that doesn't add up can be saved and keeps its
    warning; the same PDF again keeps the edits, a reissued one that replaces the bill drops them after saying so;
    deleting the bill drops its edits; example bills can't be edited; both languages and levels read without gaps."""
    def bad(msg):
        fails.append(f"{tag} {msg}")

    def home():
        page.goto(base + "#/home")
        page.wait_for_function("State.loaded")
        page.wait_for_timeout(300)
        if page.is_visible("[data-expander=home-bills]") and page.get_attribute("[data-expander=home-bills]", "aria-expanded") != "true":
            page.click("[data-expander=home-bills]")

    def set_field(path, value):
        page.fill(f".imp-card [data-f='{path}']", str(value))
        page.locator(f".imp-card [data-f='{path}']").dispatch_event("change")
        page.wait_for_timeout(150)

    def ov(bill_id):
        return page.evaluate("id => State.billOverrides[id] || null", bill_id)

    stored_raw = "id => DB.load().then(r => JSON.stringify([r.bills.find(b => b.id === id), (r.overrides || {})[id] || null]))"
    page.goto(base)
    page.evaluate("DB.clearAll()")
    page.reload()
    page.wait_for_function("State.loaded")
    page.evaluate("setLang('en'); setDetailLevel('simple')")

    # Example bills: no Edit button, and the editor refuses them.
    page.click("[data-action=samples]")
    page.wait_for_function("State.bills.length === %d" % len(BILLS))
    home()
    if page.query_selector("[data-edit-bill]"):
        bad("example bills show an Edit button")
    page.goto(base + "#/edit?bill=" + BILLS[20]["id"])
    page.wait_for_timeout(300)
    if "Nothing to edit" not in page.inner_text("main") or page.query_selector(".imp-card"):
        bad("the editor opened an example bill")

    mine = [own(b) for b in BILLS[12:]]
    page.evaluate("b => UI.addBills(b)", mine)
    page.wait_for_function("State.source === 'user' && State.bills.length === %d" % len(mine))
    target = BILLS[20]
    tid = target["id"]
    home()
    page.click(f"[data-edit-bill={json.dumps(tid)}]")
    try:
        page.wait_for_selector(".imp-card", timeout=5000)
    except PlaywrightError:
        bad("Edit did not open the editor")
        return
    if "#/edit?bill=" + tid not in page.url:
        bad(f"the editor's address is {page.url}")
    if page.query_selector(".edit-strip") or "Edited" in page.inner_text(".imp-card .chips"):
        bad("an unedited bill shows the Edited mark or the Reset strip")
    if page.get_attribute(".imp-card [data-f='period.start']", "readonly") is None or page.get_attribute(".imp-card [data-f='period.end']", "readonly") is None:
        bad("the period dates are not locked")
    if "delete this bill and add it again" not in page.inner_text("main"):
        bad("no note on how to fix a date")

    # A change shows what the bill says, and the Reset strip counts it; Cancel keeps nothing.
    kwh0 = target["kwh"]
    set_field("kwh", kwh0 + 20)
    txt = page.inner_text("main")
    if f"On the bill: {kwh0}" not in txt or "You changed 1 figure." not in txt or not page.query_selector(".edit-strip [data-action=reset]"):
        bad("a changed field doesn't show what the bill says, or the strip doesn't count it")
    page.click("[data-action=edit-cancel]")
    page.wait_for_timeout(300)
    if ov(tid) or "#/home" not in page.url:
        bad("Cancel kept the edit or didn't return to Home")

    # Save: only the changed fields are kept, apart from the bill as read; every page reads the edited figures.
    page.goto(base + "#/edit?bill=" + tid)
    page.wait_for_selector(".imp-card")
    set_field("kwh", kwh0 + 20)
    set_field("meter.curr", target["meter"]["curr"] + 20)
    page.click("[data-action=edit-save]")
    page.wait_for_timeout(500)
    if "#/home" not in page.url or "Saved your changes" not in page.inner_text("#toast"):
        bad(f"Save changes ended on {page.url} with toast {page.inner_text('#toast')!r}")
    if ov(tid) != {"kwh": kwh0 + 20, "meter.curr": target["meter"]["curr"] + 20}:
        bad(f"stored edits are {ov(tid)!r}")
    if page.evaluate("id => State.bills.find(b => b.id === id).kwh", tid) != kwh0:
        bad("the bill as read was changed")
    if page.evaluate("id => UI.analysis().rows.find(r => r.id === id).kwh", tid) != kwh0 + 20:
        bad("the pages don't use the edited kWh")
    home()
    btn = page.locator(f"[data-edit-bill={json.dumps(tid)}]")
    if "Edited" not in btn.inner_text() or "is-edited" not in (btn.get_attribute("class") or ""):
        bad("the edited bill's button doesn't read Edited")
    if page.locator("[data-edit-bill].is-edited").count() != 1:
        bad("more than one bill reads Edited")
    page.evaluate("setDetailLevel('detailed')")
    page.wait_for_timeout(300)
    if "Every page uses your figures" not in page.inner_text("main") or "has figures you edited" not in page.inner_text("main"):
        bad("Detailed doesn't say the table and chart use edited figures")
    page.evaluate("setDetailLevel('simple')")
    raw, saved = json.loads(page.evaluate(stored_raw, tid))
    if raw["kwh"] != kwh0 or saved != {"kwh": kwh0 + 20, "meter.curr": target["meter"]["curr"] + 20}:
        bad(f"storage: bill kWh {raw['kwh']}, edits {saved!r}")
    if tid not in (page.evaluate("localStorage.getItem('utility-bills.overrides')") or ""):
        bad("the edits are not mirrored to localStorage")
    page.reload()
    page.wait_for_function("State.loaded")
    if ov(tid) is None or page.evaluate("id => UI.analysis().rows.find(r => r.id === id).kwh", tid) != kwh0 + 20:
        bad("the edits did not survive a reload")

    # The editor opens with the saved edits, the Edited mark and Reset to original.
    page.goto(base + "#/edit?bill=" + tid)
    page.wait_for_selector(".imp-card")
    if page.input_value(".imp-card [data-f='kwh']") != str(kwh0 + 20) or "Edited" not in page.inner_text(".imp-card .chips") or "You changed 2 figures." not in page.inner_text("main"):
        bad("the editor doesn't open with the saved edits, the Edited mark and the count")
    if shots:
        page.screenshot(path=str(shots / f"edit-{tag.strip('[]').split()[0]}.png"), full_page=True)
    page.click("[data-action=reset]")
    page.wait_for_selector("#ask[open]")
    if "original figures" not in page.inner_text("#ask-text") or page.inner_text("#ask [data-ask=yes]") != "Reset" or page.inner_text("#ask [data-ask=no]") != "Keep my changes":
        bad(f"the Reset question reads {page.inner_text('#ask-text')!r}")
    page.click("#ask [data-ask=no]")
    page.wait_for_timeout(300)
    if not ov(tid):
        bad("Keep my changes dropped the edits")
    page.click("[data-action=reset]")
    page.wait_for_selector("#ask[open]")
    page.click("#ask [data-ask=yes]")
    page.wait_for_timeout(400)
    if ov(tid) or json.loads(page.evaluate(stored_raw, tid))[1] is not None:
        bad("Reset to original kept the edits")
    if page.input_value(".imp-card [data-f='kwh']") != str(kwh0) or page.query_selector(".edit-strip"):
        bad("after Reset the editor doesn't show the bill's own figures")

    # A total that doesn't add up can be saved and keeps its warning.
    set_field("charges.current", target["charges"]["current"] + 5)
    if "Doesn't add up" not in page.inner_text(".imp-card"):
        bad("the editor doesn't flag a total that doesn't add up")
    page.click("[data-action=edit-save]")
    page.wait_for_timeout(500)
    if page.evaluate("id => Calc.failsReconcile(UI.analysis().rows.find(r => r.id === id).warnings)", tid) is not True:
        bad("an edited total that doesn't add up lost its warning")
    if page.evaluate("id => Calc.failsReconcile(State.bills.find(b => b.id === id).warnings)", tid):
        bad("the warning was written onto the bill as read")

    # The same bill again: skipped, edits kept. A reissued one: the question says the edits go; Replace drops them.
    page.evaluate("b => UI.addBills(b)", [own(target)])
    page.wait_for_timeout(600)
    if not ov(tid):
        bad("adding the same bill again dropped the edits")
    changed = own(target)
    changed["meter"]["readingType"] = "estimated" if target["meter"]["readingType"] == "actual" else "actual"
    page.evaluate("b => { window.__imp = UI.addBills(b); }", [changed])
    page.wait_for_selector("#ask[open]")
    if "Your changes to this bill will be lost." not in page.inner_text("#ask-text"):
        bad(f"the replace question doesn't say the edits will be lost: {page.inner_text('#ask-text')!r}")
    page.click("#ask [data-ask=no]")
    page.evaluate("window.__imp")
    if not ov(tid):
        bad("keeping the stored bill dropped its edits")
    page.evaluate("b => { window.__imp = UI.addBills(b); }", [changed])
    page.wait_for_selector("#ask[open]")
    page.click("#ask [data-ask=yes]")
    page.evaluate("window.__imp")
    page.wait_for_timeout(300)
    if ov(tid) or json.loads(page.evaluate(stored_raw, tid))[1] is not None:
        bad("replacing the bill kept its old edits")

    # A month a later bill corrected: kWh and charges are locked with a note; the rest can still be edited; stored
    # edits to the locked fields never show and don't mark the row Edited.
    corr_id = BILLS[16]["adjustments"][0]["replacesBillId"]
    page.goto(base + "#/edit?bill=" + corr_id)
    page.wait_for_selector(".imp-card")
    locked = page.evaluate("""() => Array.from(document.querySelectorAll('.imp-card [data-f]')).filter(el => el.readOnly || el.disabled).map(el => el.getAttribute('data-f'))""")
    must = ["kwh", "charges.current", "charges.customer.amount", "charges.consumption.kwh", "charges.clauses.0.amount", "charges.clauses.0.label"]
    if any(p not in locked for p in must) or any(p in locked for p in ["period.days", "meter.readingType", "period.due"]):
        bad(f"a corrected month locks the wrong fields: {locked}")
    if page.query_selector(".imp-card [data-add-line], .imp-card [data-add-tier2], .imp-card [data-remove-line]"):
        bad("a corrected month can still add or remove lines")
    corr_month = page.evaluate("Fmt.monthYearLong(State.bills.find(b => b.id === %s).period.end.slice(0, 7))" % json.dumps(BILLS[16]["id"]))
    if f"Your {corr_month} bill corrected this month, so its kWh and charges come from that correction." not in page.inner_text(".imp-card"):
        bad("a corrected month has no note saying why kWh and charges are locked")
    page.evaluate("id => { State.billOverrides = Object.assign({}, State.billOverrides, { [id]: { kwh: 1 } }); }", corr_id)
    if page.evaluate("id => { const r = UI.analysis().rows.find(x => x.id === id); return r.edited || r.kwh === 1; }", corr_id):
        bad("a stored edit to a corrected month's kWh shows, or marks the row Edited")
    page.goto(base + "#/edit?bill=" + corr_id)
    page.wait_for_selector(".imp-card")
    days0 = page.evaluate("id => State.bills.find(b => b.id === id).period.days", corr_id)
    set_field("period.days", days0 + 1)
    page.click("[data-action=edit-save]")
    page.wait_for_function("location.hash.indexOf('#/home') === 0")
    if ov(corr_id) != {"kwh": 1, "period.days": days0 + 1} or not page.evaluate("id => UI.analysis().rows.find(x => x.id === id).edited", corr_id):
        bad(f"a corrected month's other fields don't save as edits, or the hidden kWh edit was dropped: {ov(corr_id)}")
    page.evaluate("id => UI.saveEdits(id, null)", corr_id)

    # Both languages and levels read without gaps.
    page.goto(base + "#/edit?bill=" + tid)
    page.wait_for_selector(".imp-card")
    set_field("kwh", kwh0 + 1)
    for lang in ["en", "es"]:
        for level in ["simple", "detailed"]:
            page.evaluate(f"setLang('{lang}'); setDetailLevel('{level}')")
            page.wait_for_timeout(150)
            t = page.inner_text("main")
            for b_ in re.findall(r"\{\w+\}|\bNaN\b|\bundefined\b|\bnull\b", t):
                bad(f"the editor ({lang} {level}) shows {b_!r}")
    if "Restaurar original" not in page.inner_text("main") or "Guardar cambios" not in page.inner_text("main"):
        bad("the Spanish editor is missing Restaurar original or Guardar cambios")
    if page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
        bad("the editor scrolls sideways")
    page.evaluate("setLang('en'); setDetailLevel('simple')")
    page.click("[data-action=edit-save]")
    page.wait_for_timeout(500)

    # Deleting the bill from the editor drops its edits too.
    page.goto(base + "#/edit?bill=" + tid)
    page.wait_for_selector(".imp-card [data-action=delete]")
    page.click(".imp-card [data-action=delete]")
    page.wait_for_selector("#ask[open]")
    page.click("#ask [data-ask=yes]")
    page.wait_for_timeout(500)
    if page.evaluate("id => State.bills.some(b => b.id === id)", tid) or ov(tid) or tid in page.evaluate("DB.load().then(r => JSON.stringify(r.overrides || {}))"):
        bad("deleting an edited bill kept the bill or its edits")
    page.evaluate("DB.clearAll()")


# Whether any stored bill is a sample (they never mix with own bills).
SAMPLE_STORED = "State.bills.some(b => /^sample/.test((b.source && b.source.parserVersion) || ''))"

# UI.ask with a question already open, and in a browser without showModal. Each call is raced against a timer
# so a question that never answers is reported instead of stalling the run.
ASK_JS = """async () => {
  const d = document.getElementById('ask');
  const settle = (p, ms) => Promise.race([p.then(v => 'answered ' + v, e => 'threw ' + e.name),
    new Promise(r => setTimeout(() => r('no answer'), ms))]);
  const first = UI.ask({ text: 'first', yes: 'y', no: 'n' });
  const out = { second: await settle(UI.ask({ text: 'second', yes: 'y', no: 'n' }), 1000) };
  out.shown = d.open ? document.getElementById('ask-text').textContent : null;
  const yes = d.querySelector('[data-ask=yes]');
  if (yes) yes.click(); else if (d.open) d.close();
  out.first = await settle(first, 1000);
  d.showModal = undefined;                    // own property: hides HTMLDialogElement.prototype.showModal
  const confirm0 = window.confirm;
  window.confirm = text => { out.confirmAsked = text; return true; };   // the user clicks OK
  out.noDialog = await settle(UI.ask({ text: 'third', yes: 'y', no: 'n' }), 1000);
  delete d.showModal;
  if (d.open) d.close();
  // No question element at all: keep what is stored, and don't fall back to the confirm box.
  const parent = d.parentNode, next = d.nextSibling;
  d.remove();
  out.noElement = await settle(UI.ask({ text: 'fourth', yes: 'y', no: 'n' }), 1000);
  parent.insertBefore(d, next);
  window.confirm = confirm0;
  return out;
}"""


def check_ask(page, bad):
    """A second question while one is open keeps what is stored and leaves the first one working.
    A browser without <dialog>.showModal asks with the browser's confirm box (OK = yes); with no #ask
    element at all, the stored bill is kept and the confirm box isn't used."""
    r = page.evaluate(ASK_JS)
    if r["second"] != "answered false" or r["shown"] != "first":
        bad(f"a second question while one is open: {r['second']}, dialog shows {r['shown']!r}")
    if r["first"] != "answered true":
        bad(f"the first question after a second one: {r['first']}")
    if r["noDialog"] != "answered true" or r.get("confirmAsked") != "third":
        bad(f"a question without showModal: {r['noDialog']}, confirm box asked {r.get('confirmAsked')!r}")
    if r["noElement"] != "answered false" or r.get("confirmAsked") != "third":
        bad(f"a question with no #ask element: {r['noElement']}, confirm box asked {r.get('confirmAsked')!r}")


def check_welcome_peek(page, base, bad, size):
    """The welcome card's close-up of page 1 (#106, reworked in #107): under the card, marked like page 1 without badges,
    a key in the order the marks appear that lights its marks, and a link to page 1."""
    # the welcome card shows only with nothing loaded: set the bills aside and put them back at the end
    # (setBills drops the edits of bills it doesn't get, so they are kept and put back too, with the language)
    page.evaluate("window._qaKeep = [State.bills, State.source, State.billOverrides, State.lang]; UI.setBills([], null)")
    page.wait_for_timeout(200)
    try:
        _check_welcome_peek(page, base, bad, size)
    finally:
        page.evaluate("const k = window._qaKeep; if (State.lang !== k[3]) setLang(k[3]); State.billOverrides = k[2]; UI.setBills(k[0], k[1])")
        page.wait_for_timeout(200)


def _check_welcome_peek(page, base, bad, size):
    page.goto(f"{base}#/home")
    page.wait_for_timeout(200)
    if not page.query_selector(".welcome .empty") or not page.query_selector(".welcome .bp-peek"):
        bad("welcome close-up: the welcome card and its close-up are not shown together")
        return
    if page.query_selector(".empty a[href='#/bill-preview']"):
        bad("welcome close-up: the old text link is still under the welcome buttons")
    # under the welcome card, same left edge and width, at every size
    a = page.evaluate("(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return [r('.welcome .empty'), r('.bp-peek')].map(b => [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]); })()")
    if not (a[1][1] >= a[0][1] + a[0][3] - 1 and abs(a[1][0] - a[0][0]) <= 1 and abs(a[1][2] - a[0][2]) <= 1):
        bad(f"welcome close-up: not under the welcome card at its width ({a})")
    # the key sits beside the bill on desktop, under it on a phone
    k = page.evaluate("(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return [r('.bp-peek-frame'), r('.bp-peek-key')].map(b => [Math.round(b.left), Math.round(b.top), Math.round(b.height)]); })()")
    if size == "desktop" and not (k[1][0] > k[0][0] and abs(k[1][1] - k[0][1]) <= 1):
        bad(f"welcome close-up: the key is not beside the bill ({k})")
    if size == "phone" and not (k[1][1] >= k[0][1] + k[0][2] - 1):
        bad(f"welcome close-up: the key is not under the bill on a phone ({k})")
    # marks: the same fields and statuses as the field map, no badges; no account number, empty black boxes
    marks = page.evaluate("Array.from(document.querySelectorAll('.bp-peek .bp-mark')).map(m => [m.dataset.field, (m.className.match(/is-(saved|code|never|skip)/) || [])[1]])")
    want = page.evaluate("['name', 'account', 'period', 'balance', 'reading'].map(id => [id, BillMap.field(id).status])")
    if marks != want:
        bad(f"welcome close-up: marks {marks} != field map {want}")
    if page.query_selector(".bp-peek .bp-badge"):
        bad("welcome close-up: badge numbers are drawn (they belong to the full page)")
    text = page.inner_text(".bp-peek")
    acct = page.evaluate("BillMap.example.account")
    if acct in text or acct[-4:] in text.replace(",", ""):
        bad("welcome close-up: the account number (or its last 4) is drawn")
    if page.evaluate("Array.from(document.querySelectorAll('.bp-peek .bp-black')).some(b => b.textContent.trim())"):
        bad("welcome close-up: a black box holds text")
    # the key: the order the marks first appear on the bill, every row a button
    order = page.evaluate("Array.from(document.querySelectorAll('.bp-peek-row')).map(r => r.dataset.peek)")
    first = page.evaluate("(() => { const seen = []; document.querySelectorAll('.bp-peek .bp-mark').forEach(m => { const s = (m.className.match(/is-(saved|code|never)/) || [])[1]; if (s && seen.indexOf(s) < 0) seen.push(s); }); return seen; })()")
    if order != first or order != ["never", "code", "saved"]:
        bad(f"welcome close-up: key order {order}, marks appear as {first}")
    lit = "(() => { const p = document.querySelector('.bp-peek-paper'); return [p.dataset.hl || null, Array.from(p.querySelectorAll('.bp-mark')).filter(m => getComputedStyle(m).opacity === '1').map(m => m.dataset.field), Array.from(document.querySelectorAll('.bp-peek-row[aria-pressed=true]')).map(r => r.dataset.peek)]; })()"
    page.wait_for_timeout(200)
    if page.evaluate(lit)[0] is not None:
        bad("welcome close-up: a key row is lit before anything points at it")
    if size == "desktop":
        page.hover(".bp-peek-row[data-peek='code']"); page.wait_for_timeout(250)
        got = page.evaluate(lit)
        if got != ["code", ["account"], ["code"]]:
            bad(f"welcome close-up: pointing at 'Turned into a code' lit {got}")
        page.mouse.move(2, 2); page.wait_for_timeout(250)
        if page.evaluate(lit)[0] is not None:
            bad("welcome close-up: moving off the key left a row lit")
        # keyboard: Tab onto the key lights the row with focus
        page.focus(".bp-peek-row[data-peek='never']")
        page.keyboard.press("Shift+Tab"); page.keyboard.press("Tab"); page.wait_for_timeout(250)
        got = page.evaluate(lit)
        if got != ["never", ["name"], ["never"]]:
            bad(f"welcome close-up: keyboard focus on 'Never read' lit {got}")
        page.evaluate("document.activeElement.blur()")
    else:
        # a tap, as a touch screen sends it (the phone pass may run without touch emulation)
        tap = lambda sel: page.evaluate("s => { const el = document.querySelector(s); el.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true })); el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); }", sel)
        tap(".bp-peek-row[data-peek='saved']"); page.wait_for_timeout(250)
        got = page.evaluate(lit)
        if got != ["saved", ["period", "balance", "reading"], ["saved"]]:
            bad(f"welcome close-up: a tap on 'Saved in this browser' lit {got}")
        tap(".bp-peek-row[data-peek='never']"); page.wait_for_timeout(250)
        if page.evaluate(lit)[0] != "never":
            bad("welcome close-up: a tap on another row didn't move the light")
        tap(".bp-peek-row[data-peek='never']"); page.wait_for_timeout(250)
        if page.evaluate(lit)[0] is not None:
            bad("welcome close-up: a second tap didn't turn the row off")
    hint = page.evaluate("Array.from(document.querySelectorAll('.bp-peek-hint')).filter(h => getComputedStyle(h).display !== 'none').map(h => h.className)")
    touch = page.evaluate("matchMedia('(hover: none), (pointer: coarse)').matches")
    if hint != ["bp-peek-hint " + ("is-tap" if touch else "is-point")]:
        bad(f"welcome close-up: hint shown {hint}")
    # the link: opens the Bill Preview on page 1, Back returns here
    page.evaluate("BillPreview.page = 3")
    page.focus(".bp-peek-more")
    page.keyboard.press("Enter")
    page.wait_for_timeout(300)
    got = page.evaluate("[State.view, BillPreview.page, BillPreview.sel]")
    if got != ["bill-preview", 1, "account"]:
        bad(f"welcome close-up: the link opened {got}, not page 1 with the account number")
    back = page.get_attribute(".bp-back", "href") if page.query_selector(".bp-back") else None
    if back != "#/home":
        bad(f"welcome close-up: Back goes to {back!r}, not the welcome card")
    page.evaluate("setLang('es')")
    page.goto(f"{base}#/home")
    page.wait_for_timeout(200)
    es = page.inner_text(".bp-peek")
    for want in ("Ver la factura de ejemplo completa", "Nunca se lee", "Tu número de cuenta, para no añadir la misma factura dos veces"):
        if want not in es:
            bad(f"welcome close-up: Spanish text missing: {want!r}")


def check_saved_now(page, base, size, fails):
    """Settings → Your data → In this browser right now (#99): counts and names only, read from what is stored,
    for nothing saved, example bills and the user's own bills, in both languages, and back to None after the
    erase; privacy page 1's note links to it."""
    tag = f"[{size} saved-now]"

    def rows():
        page.goto(f"{base}#/settings")
        page.wait_for_selector("[data-saved-now]")
        return page.evaluate("""() => Object.fromEntries([...document.querySelectorAll('[data-saved]')].map(r =>
            [r.dataset.saved, [r.querySelector('dt').textContent.trim(), r.querySelector('dd b').textContent.trim(),
             (r.querySelector('dd span') || {textContent: ''}).textContent.trim()]]))""")

    def expect(got, want, state):
        for k, v in want.items():
            if got.get(k) != v:
                fails.append(f"{tag} {state}: {k} reads {got.get(k)}, not {v}")

    def no_figures(state):
        text = page.inner_text("[data-saved-now]")
        stored = page.evaluate("[State.salt, ...State.bills.map(b => b.account && b.account.key), ...State.bills.map(b => b.fingerprint && b.fingerprint.id)].filter(Boolean)")
        if any(v and v in text for v in stored) or re.search(r"\b20\d\d\b|\$|kWh", text):
            fails.append(f"{tag} {state}: the card shows a figure, date or code value: {text!r}")
        if page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
            fails.append(f"{tag} {state}: Settings scrolls sideways")

    page.goto(base)
    page.evaluate("DB.clearAll()")
    page.reload()
    page.wait_for_function("State.loaded")
    page.evaluate("setLang('en'); localStorage.removeItem('utility-bills.lang')")
    none = ["None", ""]
    expect(rows(), {"bills": ["Bill data"] + none, "account": ["Account code"] + none, "random": ["A random code"] + none,
                    "settings": ["Settings"] + none}, "nothing saved")
    if page.get_attribute("[data-saved-now] .saved-where a", "href") != "#/privacy-stored":
        fails.append(f"{tag} the card does not link to page 3")
    no_figures("nothing saved")

    load_samples(page, base)
    n = len(BILLS)
    expect(rows(), {"bills": ["Bill data", f"From {n} example bills", "Invented, not yours"], "account": ["Account code", "0", ""],
                    "random": ["A random code", "0", ""]}, "example bills")
    no_figures("example bills")

    page.evaluate("DB.clearAll()")
    page.reload()
    page.wait_for_function("State.loaded")
    page.evaluate("b => { window.__imp = UI.addBills(b); }", [own(b) for b in BILLS[:3]])
    page.evaluate("window.__imp")
    page.wait_for_function("State.bills.length === 3")
    page.evaluate("setLang('es'); setDetailLevel('detailed')")
    expect(rows(), {"bills": ["Datos de facturas", "De 3 facturas", "Solo los números, los archivos PDF se descartan."],
                    "account": ["Código de cuenta", "1", "Un código de una sola vía, no tu número"],
                    "random": ["Un código al azar", "1", "Se usa para hacer el código de cuenta"],
                    "settings": ["Configuración", "Idioma, Explicar", ""]}, "own bills, Spanish")
    no_figures("own bills")
    if page.inner_text("[data-saved-now] .saved-where") != "Mira dónde se guarda →":
        fails.append(f"{tag} the Spanish link reads {page.inner_text('[data-saved-now] .saved-where')!r}")
    page.evaluate("setLang('en'); setDetailLevel('simple')")

    # Privacy page 1's note: "See what's saved →" opens Settings at Your data.
    page.goto(f"{base}#/bill-preview")
    page.wait_for_selector("[data-saved-link]")
    if page.inner_text("[data-saved-link]").strip() != "See what\u2019s saved →":
        fails.append(f"{tag} page 1's note link reads {page.inner_text('[data-saved-link]')!r}")
    page.click("[data-saved-link]")
    page.wait_for_selector("[data-saved-now]")
    top = page.evaluate("document.querySelector('#set-data').getBoundingClientRect().top")
    if "#/settings" not in page.url or not (-2 <= top < 120):
        fails.append(f"{tag} the note's link does not open Settings at Your data (url {page.url}, top {top})")

    # Erase data: the card goes back to None at once.
    clear_everything(page, base)
    page.wait_for_function("State.bills.length === 0")
    expect(rows(), {"bills": ["Bill data"] + none, "account": ["Account code"] + none, "random": ["A random code"] + none}, "after the erase")

    # Word guide: the random code is defined.
    terms = page.evaluate("UI.DEF_IDS.map(id => t('def.' + id + '.term'))")
    if "Random code" not in terms:
        fails.append(f"{tag} the Word guide has no 'Random code' entry")


def check_bill_preview(page, base, fails, tag, size):
    """Bill Preview: pages, marks, panel, legend, codes, the locked switch and the Settings link (docstring above)."""
    def bad(msg):
        fails.append(f"{tag} {msg}")
    page.evaluate("setLang('en'); setDetailLevel('simple')")
    # the way in: Settings → Privacy, from a fresh load, so this is the first visit in this tab
    page.goto(f"{base}#/settings")
    page.reload()
    page.wait_for_function("State.loaded")
    page.wait_for_timeout(150)
    pv = page.evaluate("Array.from(document.querySelectorAll('.set-pv a')).map(a => [a.getAttribute('href'), a.querySelector('.set-pv-n').textContent.trim()])")
    if pv != [["#/bill-preview", "1"], ["#/privacy-use", "2"], ["#/privacy-stored", "3"]]:
        bad(f"Settings → Privacy does not list the three pages, numbered: {pv}")
    if not page.query_selector(".set-card a[href='#/privacy-stored']") or "never leaves your browser" not in page.inner_text("main"):
        bad("Settings lacks the Privacy lead or 'See where they're kept'")
    link = page.query_selector(".set-pv a[href='#/bill-preview']")
    if not link:
        bad("Settings has no link to the page")
    else:
        page.mouse.move(0, 0)                           # follow it with the keyboard: a pointer resting where a mark appears would select that mark
        link.focus()
        page.keyboard.press("Enter")
        page.wait_for_timeout(300)
        if page.evaluate("State.view") != "bill-preview":
            bad("the Settings link did not open the page")
    # "Back" returns where the page was opened from: Settings here
    back = page.get_attribute(".bp-back", "href") if page.query_selector(".bp-back") else None
    if back != "#/settings":
        bad(f"Back from a page opened from Settings goes to {back!r}")
    # the first visit opens page 1 with the account number in the panel
    if page.evaluate("[BillPreview.page, BillPreview.sel]") != [1, "account"]:
        bad(f"the first visit opens {page.evaluate('[BillPreview.page, BillPreview.sel]')}, not page 1 with the account number")
    # leaving and coming back in the same tab keeps the reader's place; a reload starts on page 1 again; nothing is stored either way
    page.evaluate("BillPreview.showPage(4, document); BillPreview.select('history', document)")
    keys_before = page.evaluate("Object.keys(localStorage).sort().join(',')")
    page.goto(f"{base}#/settings"); page.wait_for_timeout(150)
    page.goto(f"{base}#/bill-preview"); page.wait_for_timeout(300)
    if page.evaluate("[BillPreview.page, BillPreview.sel]") != [4, "history"]:
        bad(f"coming back in the same tab lost the place: {page.evaluate('[BillPreview.page, BillPreview.sel]')}")
    if page.evaluate("Object.keys(localStorage).sort().join(',')") != keys_before or "page" in page.url.split("#")[-1].replace("bill-preview", ""):
        bad("the reader's place was written to storage or the address")
    page.reload(); page.wait_for_function("State.loaded"); page.wait_for_timeout(300)
    if page.evaluate("[BillPreview.page, BillPreview.sel]") != [1, "account"]:
        bad(f"after a reload the page opens {page.evaluate('[BillPreview.page, BillPreview.sel]')}, not page 1")
    if "keep" in page.inner_text("main").lower():
        bad("the page still says 'keep'")
    # the other ways in: the footer (every page, the review page included) and the welcome card
    page.goto(f"{base}#/home")
    page.wait_for_timeout(150)
    if not page.query_selector("#footer a[href='#/bill-preview']"):
        bad("the footer has no link to the page")
    if "#/bill-preview" not in page.evaluate("UI.emptyState()"):
        bad("the welcome card has no link to the page")
    check_welcome_peek(page, base, bad, size)
    page.evaluate("ImportView.drafts = [{ key: 'qa', file: 'not-a-bill.pdf', failed: 'notBill', warnings: [] }]; UI.go('import')")
    page.wait_for_timeout(200)
    if page.query_selector(".imp-actions a[href='#/bill-preview']"):
        bad("the review page's Save row has a link to the page (the footer covers it)")
    keep = page.query_selector("#footer a[href='#/bill-preview']")
    if not keep:
        bad("the review page's footer has no link to the page")
    else:
        keep.click()
        page.wait_for_timeout(250)
        back = page.get_attribute(".bp-back", "href")
        if back != "#/import":
            bad(f"Back from a page opened from the review page goes to {back!r}")
        else:
            page.click(".bp-back")
            page.wait_for_timeout(200)
            if page.evaluate("State.view") != "import" or not page.query_selector(".imp-card"):
                bad("Back did not return to the review page with its bill still there")
    page.evaluate("ImportView.drafts = []")
    page.goto(f"{base}#/bill-preview")
    page.reload()                                       # opened directly: no page to go back to
    page.wait_for_function("State.loaded", timeout=10000)
    page.wait_for_timeout(200)
    if page.get_attribute(".bp-back", "href") != "#/settings":
        bad("Back on a page opened directly does not fall back to Settings")
    # Explain: shown on (pressed, lit) and locked, the saved setting untouched
    if page.get_attribute("#level-btn", "aria-pressed") != "true" or page.get_attribute("#level-btn", "aria-disabled") != "true" \
            or page.get_attribute("#level-btn", "data-lit") != "true":
        if size == "desktop" or page.is_visible("#level-btn"):
            bad("the Explain button is not shown on, lit and locked")
    if page.evaluate("document.querySelector('#main').className") != "main level-detailed":
        bad("the page is not rendered at the Detailed level")
    if size == "desktop":
        page.click("#level-btn", force=True)          # aria-disabled: Playwright would otherwise wait for it to be enabled
    if page.evaluate("State.detailLevel") != "simple" or page.evaluate("lsGet('detailLevel', 'simple')") != "simple":
        bad("the locked Explain button changed the saved level")
    fields = page.evaluate("BillMap.fields.map(f => ({ id: f.id, status: f.status, pages: f.pages }))")
    # fields not printed on the bill are listed under the panel, numbered like the marks
    off = page.evaluate("Array.from(document.querySelectorAll('#bp-offbill .bp-offrow')).map(r => [r.getAttribute('data-field'), r.querySelector('.bp-num').textContent.trim()])")
    want_off = [[f["id"], str(i + 1)] for i, f in enumerate(fields) if not f["pages"]]
    if off != want_off:
        bad(f"'Not printed on the bill' lists {off}, expected {want_off}")
    if page.query_selector("#bp-table, #bp-fold-table, #bp-fold-codes"):
        bad("the old table or codes section is still on the page")
    # pages: every field with pages has a mark on each of them; legend counts match; no page lacks marks
    seen = {}
    thumb = lambda n: page.locator(f".bp-thumb[data-page='{n}']:visible").first   # side column on desktop, above the bill on phones
    for n in range(1, page.evaluate("BillMap.pages") + 1):
        thumb(n).click()
        page.wait_for_timeout(150)
        if thumb(n).get_attribute("aria-pressed") != "true":
            bad(f"page thumbnail {n} is not pressed after a click")
        # the legend's code row is a link only when this page has a code on it, and sits on the same line either way
        has_code = page.evaluate("BillMap.counts(%d).code" % n) > 0
        if bool(page.query_selector("#bp-legend .bp-leg-link")) != has_code:
            bad(f"page {n}: the legend's 'Turned into a code' link is {'missing' if has_code else 'shown with a count of 0'}")
        tops = page.evaluate("Array.from(document.querySelectorAll('#bp-legend .bp-leg-label')).map(e => e.getBoundingClientRect().height)")
        if len(set(round(h) for h in tops)) > 1:
            bad(f"page {n}: legend labels have different heights {tops}")
        if f"PÁGINA {n} DE" not in page.inner_text("#bp-paper"):
            bad(f"page {n} does not say which page it is")
        marks = page.evaluate("Array.from(document.querySelectorAll('#bp-paper .bp-mark')).map(m => m.getAttribute('data-field'))")
        badges = page.evaluate("Array.from(document.querySelectorAll('#bp-paper .bp-badge')).map(b => [b.getAttribute('data-field'), b.textContent.trim()])")
        for fid in set(marks):
            seen.setdefault(fid, set()).add(n)
        for f in fields:
            if n in f["pages"] and f["id"] not in marks:
                bad(f"page {n}: no mark for {f['id']}")
            if n not in f["pages"] and f["id"] in marks:
                bad(f"page {n}: a mark for {f['id']}, which the map does not put there")
        unbadged = page.evaluate("Array.from(document.querySelectorAll('#bp-paper .bp-mark')).filter(m => !m.querySelector(':scope > .bp-badge')).map(m => m.getAttribute('data-field'))")
        if unbadged:
            bad(f"page {n}: marks without a badge: {unbadged}")
        for fid, num in badges:
            want = str([f["id"] for f in fields].index(fid) + 1)
            if num != want:
                bad(f"page {n}: badge for {fid} reads {num!r}, expected {want}")
        counts = page.evaluate("BillMap.counts(%d)" % n)
        for status in ["saved", "code", "never", "skip"]:
            shown = page.inner_text(f"#bp-legend .bp-sw.is-{status} ~ b").strip()
            if shown != str(counts[status]):
                bad(f"page {n}: legend shows {shown!r} for {status}, map says {counts[status]}")
        # black boxes are empty: nothing drawn underneath (no text in them)
        if page.evaluate("Array.from(document.querySelectorAll('#bp-paper .bp-black')).some(b => b.textContent.trim())"):
            bad(f"page {n}: a black box has text underneath")
        if not page.evaluate("getComputedStyle(document.querySelector('#bp-paper .bp-watermark')).opacity") or "EJEMPLO" not in page.inner_text("#bp-paper .bp-watermark"):
            bad(f"page {n}: no example watermark")
    for f in fields:
        if f["pages"] and set(f["pages"]) != seen.get(f["id"], set()):
            bad(f"{f['id']} is marked on pages {sorted(seen.get(f['id'], []))}, map says {f['pages']}")
    # nothing identifying in the drawing: the invented account number and no name-like placeholder
    paper = page.inner_text("#bp-paper")
    acct = page.evaluate("BillMap.example.account")
    if acct in paper or acct[-4:] in paper.replace(",", ""):
        bad("the account number (or its last 4) is drawn on the bill")
    # panel follows hover (desktop) or tap (phone), and table-row hover
    thumb(3).click()
    page.wait_for_timeout(150)
    if size == "desktop":
        # the whole bill page shows: no scroll bar inside the card at Fit
        page.click("[data-zoom='fit']")
        page.wait_for_timeout(150)
        if page.evaluate("(st => st.scrollHeight > st.clientHeight + 1)(document.querySelector('#bp-stage'))"):
            bad("the bill page scrolls inside its card at Fit")
        thumb(3).click()
        page.wait_for_timeout(150)
        page.hover("#bp-paper .bp-mark[data-field='charges']")
        page.wait_for_timeout(100)
        if page.inner_text("#bp-panel .bp-num").strip() != "13":
            bad("hovering the charges mark did not select field 13 in the panel")
        if page.inner_text("#bp-panel .bp-where").strip() != "Page 3":
            bad(f"the panel's pages line reads {page.inner_text('#bp-panel .bp-where')!r}, not 'Page 3'")
        page.click("#bp-panel [data-step='1']")
        page.wait_for_timeout(150)
        if page.inner_text("#bp-panel .bp-num").strip() != "14":
            bad("the panel's › did not step to field 14")
        page.evaluate("BillPreview.showPage(1, document); BillPreview.select('account', document)")
        page.wait_for_timeout(100)
        if not page.query_selector("#bp-panel a.bp-link[href='#/privacy-use']"):
            bad("the panel for the account number has no link to page 2")
        page.focus("#bp-paper .bp-badge[data-field='reading']")
        page.wait_for_timeout(100)
        if page.inner_text("#bp-panel .bp-num").strip() != "12":
            bad("focusing a badge did not select its field")
        # zoom
        before = page.evaluate("document.querySelector('#bp-sizer').offsetWidth")
        page.click("[data-zoom='in']")
        after = page.evaluate("document.querySelector('#bp-sizer').offsetWidth")
        if not after > before:
            bad(f"zoom in did not enlarge the page ({before} → {after})")
        page.click("[data-zoom='fit']")
        if page.get_attribute(".bp-fit", "aria-pressed") != "true":
            bad("Fit is not pressed after clicking it")
    else:
        page.click("#bp-paper .bp-badge[data-field='reading']")
        page.wait_for_timeout(300)
        if "is-open" not in (page.get_attribute("#bp-panel", "class") or "") or page.inner_text("#bp-panel .bp-num").strip() != "12":
            bad("tapping a badge did not open the sheet on field 12")
        page.click("#bp-panel [data-action='sheet-close']")
        page.wait_for_timeout(250)
        if "is-open" in (page.get_attribute("#bp-panel", "class") or ""):
            bad("the sheet did not close")
    # both languages render without missing keys (the main loop covers the full text checks)
    for lang in ["en", "es"]:
        page.evaluate(f"setLang('{lang}')")
        page.wait_for_timeout(200)
        text = page.text_content("main")             # text, not inner_text: the eyebrow is upper-cased by CSS
        for want in ({"en": ["What do we read from a bill?", "Privacy · 1 of 3", "Next: How and where do we use the data from a bill?"],
                      "es": ["¿Qué leemos de una factura?", "Privacidad · 1 de 3", "Siguiente: ¿Cómo y dónde usamos la data de una factura?"]}[lang]):
            if want not in text:
                bad(f"[{lang}] missing {want!r}")
        if "no server" in text or "no tiene servidor" in text:
            bad(f"[{lang}] the removed 'no server' line is back")
    page.evaluate("setLang('en')")


def check_privacy_use(page, base, fails, tag, size):
    """Privacy page 2: the map (desktop) or grid (phone), the note, the three codes, the locked switch and the page links."""
    def bad(msg):
        fails.append(f"{tag} {msg}")
    page.evaluate("setLang('en'); setDetailLevel('simple')")
    page.goto(f"{base}#/privacy-use")
    page.wait_for_timeout(400)
    if page.evaluate("document.querySelector('#main').className") != "main level-detailed" or page.evaluate("lsGet('detailLevel', 'simple')") != "simple":
        bad("the page is not Detailed, or the saved level changed")
    uses = page.evaluate("PrivacyUse.USES.map(u => u.id)")
    if size == "desktop":
        if len(page.query_selector_all("#pu-map .pu-field")) != len(uses):
            bad("the map does not list every number")
        page.hover(".pu-field[data-use='balance']")
        page.wait_for_timeout(150)
        on = page.evaluate("document.querySelectorAll('#pu-lines .pu-line.is-on').length")
        want = page.evaluate("PrivacyUse.use('balance').pages.length")
        if on != want or on == 0:
            bad(f"pointing at a number lights {on} lines, expected {want}")
        last = page.evaluate("Array.from(document.querySelectorAll('#pu-lines .pu-line')).slice(-%d).every(l => l.classList.contains('is-on'))" % max(want, 1))
        if not last:
            bad("the lit lines are not drawn on top of the grey ones")
    else:
        if not page.is_visible("#pu-grid") or page.is_visible("#pu-map"):
            bad("phones do not show the grid instead of the map")
        page.click(".pu-grow[data-use='account']")
        page.wait_for_timeout(150)
        if page.get_attribute(".pu-grow[data-use='account']", "aria-pressed") != "true":
            bad("tapping a row did not select it")
    codes = page.evaluate("""() => {
      const ex = BillMap.example, st = Fingerprint.stamp(ex.bill, BillMap.profile, ex.codes.account), s = c => c.slice(0, 8) + '…' + c.slice(-7);
      return { shown: Array.from(document.querySelectorAll('.pu-out')).map(c => c.textContent.trim()),
               want: [ex.codes.account, st.fingerprint.id, st.fingerprint.content].map(s), map: [ex.codes.account, ex.codes.bill, ex.codes.content].map(s) };
    }""")
    if codes["shown"] != codes["want"] or codes["shown"] != codes["map"]:
        bad(f"the codes shown are not the ones bill-hash.js gives: {codes}")
    for lang in ["en", "es"]:
        page.evaluate(f"setLang('{lang}')")
        page.wait_for_timeout(200)
        text = page.inner_text("main")
        for want in ({"en": ["How and where do we use the data from a bill?", "From your bill to the pages", "The three codes", "Account code", "Your data is…", "Next: Where is the data stored?"],
                      "es": ["¿Cómo y dónde usamos la data de una factura?", "De tu factura a las páginas", "Los tres códigos", "Siguiente: ¿Dónde se almacena la data?"]}[lang]):
            if want not in text:
                bad(f"[{lang}] missing {want!r}")
    page.evaluate("setLang('en')")


def check_privacy_nav(page, base, fails, tag):
    """The privacy pages with a mouse: a still pointer selects nothing, and Back leaves the three pages."""
    def bad(msg):
        fails.append(f"{tag} {msg}")
    page.evaluate("setLang('en'); setDetailLevel('simple')")
    page.goto(f"{base}#/home")
    page.reload()                                      # a fresh tab: page 1 opens on its first field
    page.wait_for_function("State.loaded")
    page.goto(f"{base}#/settings")
    page.wait_for_timeout(200)
    # clicked with the mouse, which then rests over the drawing: page 1 still opens on the account number
    page.click(".set-pv a[href='#/bill-preview']")
    page.wait_for_timeout(500)
    if page.evaluate("BillPreview.sel") != "account":
        bad(f"a click from Settings opens page 1 on {page.evaluate('BillPreview.sel')!r}, not the account number (the resting pointer selected a mark)")
    badge = page.locator(".bp-badge[data-field='comparison']:visible").first
    box = badge.bounding_box()
    if box:
        page.mouse.move(box["x"] + 4, box["y"] + 4, steps=3)
        page.wait_for_timeout(150)
        if page.evaluate("BillPreview.sel") != "comparison":
            bad("moving the pointer onto a mark does not select it")
    # Next, Next, Back: back to Settings, not to page 2
    page.click(".pv-next")
    page.wait_for_timeout(400)
    page.click(".pv-next")
    page.wait_for_timeout(400)
    back = page.get_attribute(".bp-back", "href")
    if back != "#/settings":
        bad(f"Back on page 3, reached with Next from Settings, goes to {back!r}")
    page.click(".pv-prev")                             # page 3 → page 2 with the previous link: Back still leaves the pages
    page.wait_for_timeout(400)
    back = page.get_attribute(".bp-back", "href")
    if back != "#/settings":
        bad(f"Back on page 2, reached with the previous link, goes to {back!r}")
    page.click(".bp-back")
    page.wait_for_timeout(300)
    if page.evaluate("State.view") != "settings":
        bad("Back did not return to Settings")


def check_privacy_stored(page, base, fails, tag, size):
    """Privacy page 3: the picture's eight pieces, the panel (desktop) or bottom sheet (phone), the table, the checks and erase."""
    def bad(msg):
        fails.append(f"{tag} {msg}")
    page.evaluate("setLang('en'); setDetailLevel('simple')")
    page.goto(f"{base}#/privacy-stored")
    page.wait_for_timeout(400)
    kind = "desk" if size == "desktop" else "phone"
    if not page.is_visible(f"#ps-draw-{kind}"):
        bad(f"the {kind} picture is not shown")
    if len(page.query_selector_all(f"#ps-draw-{kind} .ps-hit")) != 8:
        bad("the picture does not have eight pieces to point at")
    if size == "desktop":
        page.hover("#ps-draw-desk .ps-hit[data-piece='7']")
        page.wait_for_timeout(100)
        if page.inner_text("#ps-panel .bp-num").strip() != "7" or "is-hot" not in page.get_attribute("#ps-draw-desk .ps-hit[data-piece='7']", "class"):
            bad("pointing at piece 7 did not fill the panel and light it")
        page.mouse.move(5, 5)
        page.wait_for_timeout(100)
        if page.query_selector("#ps-draw-desk .ps-hit.is-hot") or page.inner_text("#ps-panel .bp-num").strip() != "7":
            bad("moving off the picture did not clear the highlight and keep the panel")
        page.click("#ps-panel [data-step='1']")
        if page.inner_text("#ps-panel .bp-num").strip() != "8":
            bad("› did not step to piece 8")
    else:
        if "is-open" in (page.get_attribute("#ps-panel", "class") or ""):
            bad("the bottom sheet is open before a tap")
        page.click("#ps-draw-phone .ps-hit[data-piece='3']")
        page.wait_for_timeout(300)
        if "is-open" not in (page.get_attribute("#ps-panel", "class") or "") or page.inner_text("#ps-panel .bp-num").strip() != "3":
            bad("tapping piece 3 did not open the sheet on it")
        page.click("#ps-panel .ps-close")
        page.wait_for_timeout(250)
        if "is-open" in (page.get_attribute("#ps-panel", "class") or ""):
            bad("Close did not close the sheet")
    acct = page.evaluate("BillMap.example.account")
    if acct in page.inner_text("main"):
        bad("the example account number is shown on the page")
    for lang in ["en", "es"]:
        page.evaluate(f"setLang('{lang}')")
        page.wait_for_timeout(200)
        text = page.inner_text("main")
        for want in ({"en": ["Where is the data stored?", "Where your data goes when you…", "Nothing reaches the internet", "Check it yourself", "How to erase your data", "How and where do we use the data from a bill?"],
                      "es": ["¿Dónde se almacena la data?", "A dónde va tu data cuando…", "Nada llega al internet", "Compruébalo tú mismo", "Cómo borrar tu data"]}[lang]):
            if want not in text:
                bad(f"[{lang}] missing {want!r}")
        if (size != "desktop") != page.is_visible(".ps-computer"):
            bad(f"[{lang}] the 'do it on a computer' line shows on the wrong size")
    page.evaluate("setLang('en')")


SEASON_JS = """() => {
  const c = Chart.getChart('cons-season');
  if (!c) return null;
  const ds = c.data.datasets[0];
  const peak = ChartKit.css('--peak');
  return {
    n: c.data.labels.length,
    ticks: c.scales.x.ticks.map(k => [].concat(k.label).join(' ')),
    values: ds.data,
    peakAt: ds.backgroundColor.map((col, i) => (col === peak ? i : -1)).filter(i => i >= 0),
    highestAt: (() => { const A = UI.analysis(), h = Calc.kpis(A.rows, A.pairs).highest;
      return h ? Calc.timeline(A.rows, A.pairs, 24).findIndex(s => s.row === h) : -1; })(),
    bands: ((c.options.plugins.epBands || {}).bands || []).map(b => [b.from, b.to, !!b.label]),
    legend: [...document.querySelector('#cons-season').closest('.card').querySelectorAll('.legend > *')].map(e => e.textContent.trim()),
    labels: c.$epBarValues || [],
    barW: (c.getDatasetMeta(0).data[0] || {}).width,
    foot: (document.querySelector('#cons-season').closest('.card').innerText || '')
  };
}"""


HISTORY_JS = """(id) => {
  const c = Chart.getChart(id);
  if (!c) return null;
  const ds = c.data.datasets[0], light = ChartKit.css('--bar-light'), bar = ChartKit.css('--bar');
  const card = document.getElementById(id).closest('.card');
  return {
    n: c.data.labels.length, values: ds.data,
    lightAt: ds.backgroundColor.map((col, i) => (col === light ? i : -1)).filter(i => i >= 0),
    barAt: ds.backgroundColor.map((col, i) => (col === bar || col === ChartKit.css('--peak') ? i : -1)).filter(i => i >= 0),   // a bill's bar: usual, or amber when it's the Highest
    legend: [...card.querySelectorAll('.legend > *')].map(e => e.textContent.trim()),
    title: (card.querySelector('h2, h3') || {}).textContent || '',
    text: card.innerText || '',
    aria: (card.querySelector('[role=img]') || { getAttribute: () => '' }).getAttribute('aria-label') || ''
  };
}"""


def check_history_months(page, base, size, fails):
    """The 13-month history printed on a bill (#104): with one bill added, Home and Consumption show the 12 months
    before it as lighter bars, marked apart; a month with its own bill always uses the bill; the printed history
    goes with its bill (deleting it, or Erase data, removes the months). Both languages and levels."""
    tag = f"[{size} history]"
    words = {"en": ("From your bill's history", "Months from a printed history", "Lighter bars: 12 months", "Your bill"),
             "es": ("Del historial de tu factura", "Meses del historial impreso", "Barras más claras: 12 meses", "Tu factura")}
    per_month = {"en": ("One bar per month", "kWh a day for each month"), "es": ("Una barra por mes", "al día de cada mes")}
    page.evaluate("UI.setBills(State.bills.slice(-1), 'user')")   # the newest example bill alone: its history covers 12 earlier months
    for lang in ["en", "es"]:
        for level in ["simple", "detailed"]:
            page.evaluate(f"setLang('{lang}'); setDetailLevel('{level}')")
            legend_word, note_title, foot, one_bill = words[lang]
            for view, cid, n_bars in [("home", "home-chart", 1), ("consumption", "cons-season", 1)]:
                page.goto(f"{base}#/{view}")
                page.wait_for_timeout(450)
                got = page.evaluate(HISTORY_JS, cid)
                t2 = f"{tag} {lang} {level} {view}"
                if not got:
                    fails.append(f"{t2}: no chart")
                    continue
                if got["n"] != 13 or got["lightAt"] != list(range(12)) or got["barAt"] != [12] or None in got["values"]:
                    fails.append(f"{t2}: {got['n']} bars, light at {got['lightAt']}, usual at {got['barAt']}")
                if legend_word not in got["legend"]:
                    fails.append(f"{t2}: legend {got['legend']} lacks {legend_word!r}")
                if level == "detailed" and note_title not in got["text"]:
                    fails.append(f"{t2}: More detail has no {note_title!r} note")
                if level == "simple" and foot not in got["text"]:
                    fails.append(f"{t2}: footnote lacks {foot!r}: {got['text'][-160:]!r}")
                # Consumption names its bars by month when history months are among them, not by bill
                if view == "consumption" and level == "simple" and per_month[lang][0] not in got["text"]:
                    fails.append(f"{t2}: footnote should say {per_month[lang][0]!r}: {got['text'][-200:]!r}")
                if view == "consumption" and per_month[lang][1] not in got["aria"]:
                    fails.append(f"{t2}: chart label {got['aria']!r} should say {per_month[lang][1]!r}")
                if view == "home" and one_bill not in got["title"]:
                    fails.append(f"{t2}: chart title {got['title']!r} should count the bill only, not the history months")
    page.evaluate("setLang('en'); setDetailLevel('simple')")
    # Readings leaves history months out: it has nothing to say about a month with no reading.
    page.goto(f"{base}#/readings")
    page.wait_for_timeout(450)
    if "From your bill's history" in page.inner_text("main"):
        fails.append(f"{tag} Readings mentions history months")
    # Two bills a year apart: the month both histories cover comes from the newer bill; an added bill always wins its own month.
    load_samples(page, base)
    page.evaluate("""() => { const b = State.bills.slice().sort((x, y) => (x.period.end < y.period.end ? -1 : 1)); UI.setBills([b[12], b[23]], 'user'); }""")
    got = page.evaluate("""() => { const A = UI.analysis(); const h = A.history;
      return { months: h.months.length, newer: (h.months.find(m => m.ym === '2025-10') || {}).fromYm, older: (h.months.find(m => m.ym === '2025-09') || {}).fromYm,
               own: h.months.some(m => m.ym === '2025-11' || m.ym === '2026-10'), conflicts: h.conflicts.length }; }""")
    if got != {"months": 22, "newer": "2026-10", "older": "2025-11", "own": False, "conflicts": 0}:
        fails.append(f"{tag} two bills a year apart: {got}")
    page.goto(f"{base}#/home")
    page.wait_for_timeout(450)
    got = page.evaluate(HISTORY_JS, "home-chart")
    if not got or got["n"] != 24 or len(got["lightAt"]) != 22 or got["barAt"] != [12, 23]:
        fails.append(f"{tag} two bills on Home: {got and (got['n'], got['lightAt'], got['barAt'])}")
    # A printed month that disagrees with the month's own bill is flagged in More detail, and the bill is used.
    page.evaluate("""() => { const b = JSON.parse(JSON.stringify(State.bills)); b[1].history13.find(h => h.ym === '2025-11').kwh += 7; UI.setBills(b, 'user'); setDetailLevel('detailed'); }""")
    page.goto(f"{base}#/home")
    page.wait_for_timeout(450)
    text = page.inner_text("main")
    if "the bill is used" not in text or page.evaluate("UI.analysis().rows.find(r => r.ym === '2025-11').kwh") != page.evaluate("State.bills[0].kwh"):
        fails.append(f"{tag} disagreement with a bill: not flagged, or the bill lost")
    page.evaluate("setDetailLevel('simple')")
    # Deleting the bill the history came from removes its months; Erase data removes everything.
    page.evaluate("UI.setBills(State.bills.slice(0, 1), 'user')")
    if page.evaluate("UI.analysis().history.months.length") != 12 or page.evaluate("UI.analysis().history.months.some(m => m.fromYm === '2026-10')"):
        fails.append(f"{tag} the deleted bill's history months are still there")
    # Nothing identifying in a history month: kWh, cost and the month only.
    keys = page.evaluate("Array.from(new Set(State.bills.flatMap(b => (b.history13 || []).flatMap(h => Object.keys(h))))).sort()")
    if keys != ["costPerKwh", "kwh", "type", "ym"]:
        fails.append(f"{tag} history months carry {keys}")
    clear_everything(page, base)
    try:
        page.wait_for_function("State.bills.length === 0", timeout=5000)
    except PlaywrightError:
        fails.append(f"{tag} Erase data left bills")
    load_samples(page, base)


def check_consumption_timeline(page, base, fails):
    """kWh a day, by month (#59): one bar per bill, oldest to newest, with years, one AC band per summer."""
    tag = "[desktop consumption timeline]"
    page.evaluate("setLang('en'); setDetailLevel('simple')")

    def read():
        page.goto(f"{base}#/consumption")
        page.wait_for_timeout(450)
        return page.evaluate(SEASON_JS)

    # The 24 example bills: Nov 2024 → Oct 2026, two AC seasons, amber on the Highest bill.
    got = read()
    if not got:
        fails.append(f"{tag} no chart on the example bills")
        return
    if got["n"] != 24 or not got["ticks"][0].startswith("Nov 2024") or not got["ticks"][-1].startswith("Oct") \
            or "Jan 2025" not in got["ticks"] or "Jan 2026" not in got["ticks"]:
        fails.append(f"{tag} example bills: {got['n']} bars, ticks {got['ticks']}")
    if [b[:2] for b in got["bands"]] != [[7, 11], [19, 23]] or not all(b[2] for b in got["bands"]):
        fails.append(f"{tag} example bills: AC bands {got['bands']}, expected Jun–Oct 2025 and Jun–Oct 2026, both labelled")
    if got["peakAt"] != [got["highestAt"]] or got["highestAt"] < 0:
        fails.append(f"{tag} amber bar at {got['peakAt']}, the Highest tile's bill is at {got['highestAt']}")
    if "One bar per bill" not in got["foot"] or "Average of" in got["foot"]:
        fails.append(f"{tag} example bills footnote: {got['foot'][-200:]!r}")
    if "Highest month" not in got["legend"] or "your latest" in got["foot"]:
        fails.append(f"{tag} example bills: legend {got['legend']}, footnote {got['foot'][-200:]!r}")

    # Older bills left out (a 12-month chart over the 24 bills): the footnote says so, and so does a
    # Detailed note, since Detailed has no footnote.
    # Re-rendered in place (no navigation), so the override isn't lost to a reload.
    def read_capped(level):
        page.evaluate(f"ConsumptionView.MAX_MONTHS = 12; ConsumptionView._dataOf = null; setDetailLevel('{level}'); UI.render()")
        page.wait_for_timeout(450)
        return page.evaluate(SEASON_JS)

    got = read_capped("simple")
    if not got or got["n"] != 12 or "your latest 12 months" not in got["foot"]:
        fails.append(f"{tag} 12-month cap, Simple: {got and got['n']} bars, footnote {got and got['foot'][-200:]!r}")
    got = read_capped("detailed")
    if not got or "Only your latest 12 months" not in got["foot"]:
        fails.append(f"{tag} 12-month cap, Detailed: no note saying older bills are left out")
    page.evaluate("ConsumptionView.MAX_MONTHS = 24; ConsumptionView._dataOf = null; setDetailLevel('simple'); UI.render()")

    # Only an estimate and its catch-up: no Highest tile, so no amber bar and no "Highest month" in the legend.
    # (without the bills' printed histories, which would fill the months around them: check_history_months covers those)
    page.evaluate("""() => { const p = UI.analysis().pairs[0];
      UI.setBills(State.bills.filter(b => b.id === p.est.id || b.id === p.next.id).map(b => Object.assign({}, b, { history13: [] })), 'user'); }""")
    got = read()
    if not got or got["n"] != 2 or got["peakAt"] or "Highest month" in got["legend"]:
        fails.append(f"{tag} estimate + catch-up only: amber at {got and got['peakAt']}, legend {got and got['legend']}")
    load_samples(page, base)

    # Six bills crossing New Year (the bug): Sep 2025 → Feb 2026, in order, with both years.
    page.evaluate("""() => UI.setBills(State.bills.filter(b => b.period.end.slice(0, 7) >= '2025-09'
      && b.period.end.slice(0, 7) <= '2026-02').map(b => Object.assign({}, b, { history13: [] })), 'user')""")
    got = read()
    want = ["Sep 2025", "Oct", "Nov", "Dec", "Jan 2026", "Feb"]
    if not got or got["ticks"] != want or None in got["values"]:
        fails.append(f"{tag} six bills: ticks {got and got['ticks']}, expected {want}")
    elif [b[:2] for b in got["bands"]] != [[0, 1]] or not got["bands"][0][2]:
        fails.append(f"{tag} six bills: AC bands {got['bands']}, expected Sep–Oct only, labelled")
    if got and ("One bar per bill" not in got["foot"] or "Average of" in got["foot"]):
        fails.append(f"{tag} six bills footnote: {got['foot'][-200:]!r}")
    page.evaluate("setLang('es')")
    got = read()
    if not got or not got["ticks"][0].endswith("2025") or not got["ticks"][4].endswith("2026"):
        fails.append(f"{tag} six bills in Spanish: ticks {got and got['ticks']}")
    if got and "Una barra por factura" not in got["foot"]:
        fails.append(f"{tag} six bills Spanish footnote: {got['foot'][-200:]!r}")
    page.evaluate("setLang('en')")
    load_samples(page, base)

    # Phone width: the chart scrolls sideways and opens at the newest bill.
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(f"{base}#/consumption")
    page.wait_for_timeout(450)
    pos = page.evaluate("""() => { const s = document.querySelector('#cons-season').closest('.chart-scroll');
      return [s.scrollLeft, s.scrollWidth - s.clientWidth]; }""")
    if pos[1] <= 0 or abs(pos[0] - pos[1]) > 1:
        fails.append(f"{tag} phone: chart opens at scroll {pos[0]} of {pos[1]}, not at the newest bill")
    # Value labels (#102): the chart scrolls further so each value fits inside its bar; none touch, none left out.
    got = page.evaluate(SEASON_JS)
    check_bar_labels(got, f"{tag} phone", fails)
    # Values too wide even so (5 digits): some are left out, the amber and newest bars keep theirs.
    page.evaluate("""() => { const c = Chart.getChart('cons-season');
      c.options.plugins.epBarValues.format = v => Fmt.num(v * 100, 1); c.update('none'); }""")
    check_bar_labels(page.evaluate(SEASON_JS), f"{tag} phone, 6-character values", fails, all_shown=False)
    page.set_viewport_size({"width": 1280, "height": 900})
    page.evaluate("UI.render()")  # same route, so goto wouldn't redraw: drops the 6-character format
    page.wait_for_timeout(450)
    check_bar_labels(page.evaluate(SEASON_JS), f"{tag} desktop", fails)


SCROLL_JS = """id => { const cv = document.getElementById(id); const s = cv && cv.closest('.chart-scroll');
  return s ? [Math.round(s.scrollLeft), s.scrollWidth - s.clientWidth] : null; }"""
SCROLLERS = {"home": "home-chart", "consumption": "cons-season", "costs": "costs-chart"}
SCROLLERS_LATER = {"costs"}   # checked once the page exists (#32 picks this up when master is synced into it)


def check_phone_scroll(browser, args, base, fails):
    """Phone width (#101): every sideways-scrolling bill chart opens at the newest bill; a page that redraws
    itself (Explain, language, a tap on a Costs bar once Costs exists) keeps the chart where it was scrolled;
    a page opened again starts at the newest bill."""
    errors = []
    ctx, page = open_page(browser, args, errors, viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    try:
        page.goto(base)
        load_samples(page, base)
        registered = page.evaluate("Object.keys(Views)")
        views = [v for v in SCROLLERS if v in registered]
        missing = [v for v in SCROLLERS if v not in registered and v not in SCROLLERS_LATER]
        if missing:
            fails.append(f"[phone scroll] pages missing: {missing}")

        def pos(view):
            return page.evaluate(SCROLL_JS, SCROLLERS[view])

        def at_end(p):
            return p and p[1] > 0 and abs(p[0] - p[1]) <= 1

        for lang in ["en", "es"]:
            for level in ["simple", "detailed"]:
                page.evaluate(f"setLang('{lang}'); setDetailLevel('{level}')")
                for view in views:
                    page.goto(f"{base}#/{view}")
                    page.wait_for_timeout(250)
                    p = pos(view)
                    if not at_end(p):
                        fails.append(f"[phone scroll {lang} {level} {view}] chart opens at {p}, not at the newest bill")
        page.evaluate("setLang('en'); setDetailLevel('simple')")

        for view in views:
            tag = f"[phone scroll {view}]"
            page.goto(f"{base}#/{view}")
            page.wait_for_timeout(250)
            page.evaluate("id => { document.getElementById(id).closest('.chart-scroll').scrollLeft = 0; }", SCROLLERS[view])
            page.evaluate("setDetailLevel('detailed')")
            page.wait_for_timeout(250)
            p = pos(view)
            if not p or p[0] != 0:
                fails.append(f"{tag} Explain redraw moved the chart to {p}, not kept at the oldest bill")
            page.evaluate("setLang('es')")
            page.wait_for_timeout(250)
            p = pos(view)
            if not p or p[0] != 0:
                fails.append(f"{tag} language redraw moved the chart to {p}, not kept at the oldest bill")
            page.evaluate("setDetailLevel('simple'); setDetailLevel('detailed')")   # two redraws before the chart is drawn
            page.wait_for_timeout(250)
            p = pos(view)
            if not p or p[0] != 0:
                fails.append(f"{tag} two redraws in a row moved the chart to {p}, not kept at the oldest bill")
            page.evaluate("setLang('en'); setDetailLevel('simple')")
            page.wait_for_timeout(250)
            page.goto(f"{base}#/settings")
            page.wait_for_selector("#set-level-btn")   # Settings drawn, so the next page counts as opened afresh
            page.goto(f"{base}#/{view}")
            page.wait_for_timeout(250)
            if not at_end(pos(view)):
                fails.append(f"{tag} opened again at {pos(view)}, not at the newest bill")

        if "costs" in views:
            tag = "[phone scroll costs tap]"
            page.goto(f"{base}#/costs")
            page.wait_for_timeout(250)
            page.evaluate("""() => { const s = document.getElementById('costs-chart').closest('.chart-scroll');
              s.scrollIntoView({ block: 'center' }); s.scrollLeft = 0; }""")
            pt = page.evaluate("""() => { const cv = document.getElementById('costs-chart'); const c = Chart.getChart(cv);
              const bar = c.getDatasetMeta(0).data[0]; const r = cv.getBoundingClientRect();
              return [r.left + bar.x, r.top + (bar.y + bar.base) / 2 - 4]; }""")
            page.mouse.click(pt[0], pt[1])
            page.wait_for_timeout(300)
            first = page.evaluate("CostsView.chartRows(UI.analysis())[0].id")
            if page.evaluate("CostsView._sel") != first:
                fails.append(f"{tag} tapping the oldest bar did not select its bill")
            p = pos("costs")
            if not p or p[0] != 0:
                fails.append(f"{tag} tapping a bar moved the chart to {p}, away from the tapped bill")
    except PlaywrightError as e:
        fails.append(f"[phone scroll] could not be checked ({first_line(e)})")
    fails += [f"[phone scroll] {e}" for e in errors]
    ctx.close()


# Words ad-block lists match in a file's URL (#146): an app file named like this is blocked, and the app can't open.
BLOCKED_NAME = re.compile(r"fingerprint|analytic|track|beacon|telemetry|advert|(?:^|[-_./])ads?(?:[-_./]|$)", re.I)
BLOCKED_TEXT = {
    "en": "Part of EnergíaPR didn't load, so the page can't open. If you use an ad blocker, allow this site and reload the page.",
    "es": "Una parte de EnergíaPR no cargó, así que la página no puede abrir. Si usas un bloqueador de anuncios, permite este sitio y vuelve a cargar la página.",
}


def check_blocked_names(fails):
    """No file the site serves (CONTRIBUTING.md §7) has a name ad-block lists match (#146)."""
    served = [ROOT / "index.html", ROOT / "favicon.ico", ROOT / "samples" / "bills.json"]
    for d in ["js", "fonts", "icons", "reference", "fuel-prices"]:
        served += [f for f in (ROOT / d).rglob("*") if f.is_file()]
    rels = [f.relative_to(ROOT).as_posix() for f in served] + ["LICENSE.txt"]    # LICENSE, served under this name (#293)
    for rel in rels:
        if BLOCKED_NAME.search(rel):
            fails.append(f"[blocked names] {rel}: ad blockers block files named like this (#146)")



# What index.html's opening comment must say, so view-source shows the same terms as LICENSE (#293).
NOTICE_THIRD_PARTY = ["Chart.js (MIT License)", "pdf.js (Apache License 2.0)", "Tabler Icons (MIT License)",
                      "Atkinson Hyperlegible Next and", "(SIL Open Font License 1.1"]


def check_copyright_notice(fails):
    """index.html opens, right after its doctype, with LICENSE's Required Notice copyright line, its license sentences (PolyForm
    Noncommercial 1.0.0, the name and logo not licensed), a pointer to LICENSE.txt and the third-party licenses; LICENSE is served
    as LICENSE.txt (#293), and holds the PolyForm Noncommercial 1.0.0 text under its notice (#302)."""
    lic = (ROOT / "LICENSE").read_text(encoding="utf-8")
    html_ = (ROOT / "index.html").read_text(encoding="utf-8")
    m = re.match(r"<!doctype html>\s*<!--(.*?)-->\s*<html\b", html_, re.S | re.I)
    if not m:
        fails.append("[copyright] index.html doesn't open with a comment between the doctype and <html>")
        return
    words = lambda s: " ".join(s.split())
    note, lic_w = words(m.group(1)), words(lic)
    copyright_line = lic.splitlines()[0].strip()
    if not copyright_line.startswith("Required Notice: Copyright (c)") or copyright_line not in note:
        fails.append(f"[copyright] index.html's notice lacks LICENSE's first line: {copyright_line!r}")
    if "# PolyForm Noncommercial License 1.0.0" not in lic or "<https://polyformproject.org/licenses/noncommercial/1.0.0>" not in lic:
        fails.append("[copyright] LICENSE doesn't hold the PolyForm Noncommercial License 1.0.0 text (#302)")
    for section in ["Acceptance", "Copyright License", "Distribution License", "Notices", "Changes and New Works License",
                    "Patent License", "Noncommercial Purposes", "Personal Uses", "Noncommercial Organizations", "Fair Use",
                    "No Other Rights", "Patent Defense", "Violations", "No Liability", "Definitions"]:
        if f"\n## {section}\n" not in lic:
            fails.append(f"[copyright] LICENSE's PolyForm Noncommercial 1.0.0 text lacks its {section!r} section (#302)")
    for phrase in ["licensed under the PolyForm Noncommercial License 1.0.0",
                   "anyone may use, study, change and share them for any noncommercial purpose.",
                   "Selling them or using them for a commercial purpose is reserved to the copyright holder.",
                   "The EnergíaPR name and logo are not licensed under these terms.",
                   "Third-party components keep their own licenses and are not covered by this notice"]:
        if phrase not in lic_w:
            fails.append(f"[copyright] LICENSE no longer says {phrase!r}: update index.html's notice and this check together")
        elif phrase not in note:
            fails.append(f"[copyright] index.html's notice doesn't say {phrase!r}, as LICENSE does")
    if "LICENSE.txt" not in note:
        fails.append("[copyright] index.html's notice doesn't point to LICENSE.txt, the name LICENSE is served under")
    for part in NOTICE_THIRD_PARTY:
        if part not in note:
            fails.append(f"[copyright] index.html's notice doesn't name {part!r}")
    if 'cp LICENSE "$out/LICENSE.txt"' not in (ROOT / "tools" / "collect_app_files.sh").read_text(encoding="utf-8"):
        fails.append("[copyright] tools/collect_app_files.sh doesn't deploy LICENSE as LICENSE.txt")

# Wording that says the bills themselves are kept, when only the numbers read from them are (#206).
BILLS_KEPT = {
    "en": re.compile(r"\bbills?\b(?! data)[^.]{0,25}\b(saved|stored|kept)\b|\b(sav|stor|keep)\w*\s+(them|your bills|the bills|bills)\b", re.I),
    "es": re.compile(r"(?<!datos de )(?<!datos de tus )\bfacturas?\b[^.]{0,25}\b(guardad|almacenad|conservad)\w*|\b(guard|almacen|conserv)\w*\s+(las|tus|las facturas|tus facturas)\b|\blas (guarda|almacena|conserva)\b", re.I),
}
# Strings an open pull request already removes; drop each line once it has merged.
BILLS_KEPT_ALLOWED = {
    "shell.yoursTip.one", "shell.yoursTip.other",    # the data tag's tooltip, removed by #161
}


def check_bills_kept_wording(page, fails):
    """No translation says the bills (or the PDFs) are saved, stored or kept: the app keeps only their numbers (#206)."""
    d = page.evaluate("I18N.dict")
    for lang, rx in BILLS_KEPT.items():
        for key, text in sorted((d.get(lang) or {}).items()):
            if key in BILLS_KEPT_ALLOWED or not isinstance(text, str):
                continue
            m = rx.search(text)
            if m:
                fails.append(f"[bill data wording] {lang} {key}: {m.group(0)!r} says the bills are kept; say their data or numbers are (#206)")


def check_blocked_boot(browser, args, base, fails):
    """A blocked file (an ad blocker) shows the "didn't load" notice instead of a blank page (#146):
    in the visitor's language while the translations load, in both languages when they don't."""
    cases = [("**/js/bill-hash.js", "en-US", ["en"]), ("**/js/bill-hash.js", "es-PR", ["es"]),
             ("**/js/ui.js", "en-US", ["en"]), ("**/js/views-import.js", "es-PR", ["es"]),
             ("**/js/i18n/core.js", "es-PR", ["en", "es"]), ("**/js/core.js", "en-US", ["en", "es"])]
    for pattern, locale, langs in cases:
        name = pattern if isinstance(pattern, str) else "Chart.js"
        tag = f"[blocked {name} {locale}]"
        ctx, page = open_page(browser, args, [], locale=locale)     # the blocked file's console errors are expected
        ctx.route(pattern, lambda route: route.abort("blockedbyclient"))
        try:
            page.goto(base)
            page.wait_for_selector(".boot-blocked", timeout=10000)
        except PlaywrightError as e:
            fails.append(f"{tag} no notice ({first_line(e)}); main reads {page.inner_text('main')!r}")
            ctx.close()
            continue
        text = page.inner_text(".boot-blocked")
        for lang in ["en", "es"]:
            if (BLOCKED_TEXT[lang] in text) != (lang in langs):
                fails.append(f"{tag} the notice reads {text!r}")
                break
        if page.get_attribute(".boot-blocked", "role") != "alert":
            fails.append(f"{tag} the notice is not announced (role=alert)")
        ctx.close()

    # Chart.js alone missing: the app opens as usual, with the charts left out (ChartKit.make).
    tag = "[blocked Chart.js es-PR]"
    errors = []
    ctx, page = open_page(browser, args, errors, locale="es-PR")
    ctx.route(CDN_CHART, lambda route: route.abort("blockedbyclient"))    # the latest route wins over --chartjs
    try:
        load_samples(page, base)
        page.goto(f"{base}#/home")
        page.wait_for_selector("#main .card", timeout=10000)
        if page.query_selector(".boot-blocked"):
            fails.append(f"{tag} the notice shows; without Chart.js the app should open, without the charts")
        if not page.query_selector("#tabs a"):
            fails.append(f"{tag} no tabs")
        page_errors = [e for e in errors if e.startswith("pageerror")]
        if page_errors:
            fails.append(f"{tag} {page_errors[0]}")
    except PlaywrightError as e:
        fails.append(f"{tag} the app didn't open ({first_line(e)})")
    ctx.close()


def check_pr_label(page, base, size, fails):
    """Footer and Settings → About: "EnergíaPR vX.Y.Z" without data-pr; with it (#144, #187, #225), "Staging · PR #N · abc1234"
    when a staging deploy wrote data-commit, else "Local · PR #N" (no commit in a local checkout, #239), in both languages and levels. data-commit alone shows nothing; with data-live too (staging's copy of master, #183),
    "Staging · Live · abc1234"."""
    real = page.evaluate("document.documentElement.getAttribute('data-pr')")
    real_commit = page.evaluate("document.documentElement.getAttribute('data-commit')")
    real_live = page.evaluate("document.documentElement.getAttribute('data-live')")
    sha = "8643329aaaabbbbccccddddeeeeffff000011112"
    version = page.evaluate("appVersion()")
    page.goto(f"{base}#/settings")
    page.wait_for_selector("#set-level-btn")
    for pr, commit, live in [("", "", False), ("", sha, False), ("77", "", False), ("77", sha, False), ("77", "not-a-sha", False),
                             ("", sha, True), ("", "", True), ("", "not-a-sha", True), ("77", sha, True)]:
        page.evaluate("n => document.documentElement.setAttribute('data-pr', n)", pr)
        page.evaluate("c => document.documentElement.setAttribute('data-commit', c)", commit)
        page.evaluate("l => l ? document.documentElement.setAttribute('data-live', 'true') : document.documentElement.removeAttribute('data-live')", live)
        good_commit = commit.startswith("8643329")
        shows_live = live and good_commit and not pr
        for lang in ["en", "es"]:
            for level in ["simple", "detailed"]:
                page.evaluate(f"setLang('{lang}'); setDetailLevel('{level}')")
                page.wait_for_timeout(50)
                want = ((f"Staging · PR #{pr} · 8643329" if good_commit else f"Local · PR #{pr}")
                        if pr else "Staging · Live · 8643329" if shows_live else f"EnergíaPR v{version}")
                label = page.inner_text("#footer span:first-child").strip()
                foot = page.inner_text("#footer")
                about = page.inner_text("main")
                tag = f"[{size} {lang} {level} pr={pr or 'none'} commit={commit or 'none'} live={live}]"
                if label != want or (not pr and ("PR #" in foot or ("8643329" in foot and not shows_live))):
                    fails.append(f"{tag} footer reads {label!r}, not {want!r}")
                if ((pr or shows_live) and ("EnergíaPR v" in foot or f"v{version}" in label)):
                    fails.append(f"{tag} footer still shows a version on a branch: {foot!r}")
                about_lines = [l.strip() for l in about.splitlines()]
                if want not in about_lines or (not pr and "PR #" in about) or ((pr or shows_live) and any(l.startswith("EnergíaPR v") for l in about_lines)):
                    fails.append(f"{tag} Settings → About does not read exactly {want!r}")
    page.evaluate("n => n == null ? document.documentElement.removeAttribute('data-pr') : document.documentElement.setAttribute('data-pr', n)", real)
    page.evaluate("c => c == null ? document.documentElement.removeAttribute('data-commit') : document.documentElement.setAttribute('data-commit', c)", real_commit)
    page.evaluate("l => l == null ? document.documentElement.removeAttribute('data-live') : document.documentElement.setAttribute('data-live', l)", real_live)
    page.evaluate("setLang('en'); setDetailLevel('simple')")


ABOUT_CODE = {"en": "GitHub (opens in a new tab)", "es": "GitHub (se abre en una pestaña nueva)"}


def check_about_code(page, base, size, fails):
    """Settings → About links to the public repository (#304): one bold "GitHub" link under the note, opening
    https://github.com/gitluis/energiapr in a new tab (noopener), with a label that says so, in both languages and levels,
    an icon, and a hit area at least 44 px tall. The footer gains no link to it."""
    page.goto(f"{base}#/settings")
    page.wait_for_selector("#set-level-btn")
    for lang in ["en", "es"]:
        for level in ["simple", "detailed"]:
            page.evaluate(f"setLang('{lang}'); setDetailLevel('{level}')")
            page.wait_for_timeout(50)
            tag = f"[{size} {lang} {level} about]"
            links = page.evaluate("""[...document.querySelectorAll('main a[href*="github.com"]')].map(a => ({
              href: a.getAttribute('href'), target: a.target, rel: a.rel, text: a.textContent.trim(), label: a.getAttribute('aria-label'),
              icon: !!a.querySelector('svg.ico'), h: a.getBoundingClientRect().height, weight: getComputedStyle(a).fontWeight,
              last: a.closest('.set-card') === [...document.querySelectorAll('.set-card')].pop(),
              afterNote: !!a.closest('.set-card') && !!a.closest('.set-card').querySelector('.small.muted') &&
                (a.closest('.set-card').querySelector('.small.muted').compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING) > 0 }))""")
            if len(links) != 1:
                fails.append(f"{tag} expected one link to GitHub on Settings, found {len(links)}")
                continue
            a = links[0]
            if a["href"] != "https://github.com/gitluis/energiapr":
                fails.append(f"{tag} GitHub link goes to {a['href']!r}")
            if a["target"] != "_blank" or "noopener" not in a["rel"]:
                fails.append(f"{tag} GitHub link doesn't open in a new tab with noopener (target={a['target']!r}, rel={a['rel']!r})")
            if a["text"] != "GitHub" or a["label"] != ABOUT_CODE[lang]:
                fails.append(f"{tag} GitHub link reads {a['text']!r} / label {a['label']!r}, expected 'GitHub' / {ABOUT_CODE[lang]!r}")
            if not a["icon"] or a["h"] < 44 or int(a["weight"]) < 700:
                fails.append(f"{tag} GitHub link: icon={a['icon']}, height={a['h']:.0f}px, weight={a['weight']} (want an icon, 44 px, bold)")
            if not (a["last"] and a["afterNote"]):
                fails.append(f"{tag} GitHub link isn't in the About card under the not-affiliated note")
            # The link's text sits as close to the note as the note does to the version label (line boxes, not the tap area).
            gaps = page.evaluate("""(() => { const box = el => { const r = document.createRange(); r.selectNodeContents(el);
                const rs = [...r.getClientRects()]; return [Math.min(...rs.map(x => x.top)), Math.max(...rs.map(x => x.bottom))]; };
              const note = document.querySelector('.about-code').previousElementSibling.querySelector('.small.muted');
              const label = note.previousElementSibling, link = document.querySelector('.about-code a');
              return [box(note)[0] - box(label)[1], box(link)[0] - box(note)[1]]; })()""")
            if abs(gaps[0] - gaps[1]) > 2:
                fails.append(f"{tag} gap from the note to the GitHub link is {gaps[1]:.1f}px, from the label to the note {gaps[0]:.1f}px; want them equal")
            if page.evaluate("!!document.querySelector('#footer a[href*=\"github.com\"]')"):
                fails.append(f"{tag} the footer links to GitHub; it should stay as it is")
    page.evaluate("setLang('en'); setDetailLevel('simple')")


VISIBLE_TAG = "[...document.querySelectorAll('.data-tag')].find(e => e.getClientRects().length)"
# Position and size of everything in the header that is on screen, to prove a switch moves nothing (#155)
HEADER_BOXES = """[...document.querySelectorAll('.header .brand, .header .tab, .header .data-tag, .header .nav-sep, .header .actions .btn, .header .gear-btn')]
  .filter(e => e.getClientRects().length).map(e => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; })"""
VISIBLE_TAG_LABEL = f"(() => {{ const e = {VISIBLE_TAG}; return e ? e.childNodes[1].textContent : null; }})()"
TAG_TIP_BOX = f"""(() => {{ const e = {VISIBLE_TAG}; const t = e && e.querySelector('.tag-tip');
  if (!t || !t.getClientRects().length) return null; const b = t.getBoundingClientRect();
  return {{ left: b.left, right: b.right, text: t.textContent, vw: innerWidth }}; }})()"""


def check_whats_new(page, base, size, fails):
    """The Latest changes page, the footer link and the dot (#153, #196), in both languages. Leaves the sample bills loaded."""
    def bad(msg):
        fails.append(f"[{size} latest-changes] {msg}")

    version = page.evaluate("appVersion()")
    samples = page.evaluate("State.bills")   # put back at the end (the page reloads meanwhile)
    entries = page.evaluate("LatestChanges.entries.map(e => ({ v: e.version, d: e.date, n: e.lines.length }))")
    # listed: something visible, or the version in use (#253); the newest 15 of them, plus the rest of the 15th's day (#185)
    versioned = [e for e in entries if e["v"] and (e["n"] > 0 or e["v"] == version)]
    n_shown = min(15, len(versioned))
    while n_shown < len(versioned) and versioned[n_shown]["d"] == versioned[n_shown - 1]["d"]:
        n_shown += 1
    shown = versioned[:n_shown]
    # the data: newest versioned entry is the version in use (the unversioned one is this branch's preview); dates ISO; tags known
    if not entries:
        bad("no entries")
        return
    real = re.fullmatch(r"\d+\.\d+\.\d+", version) is not None   # a draft still says X.Y.Z (CONTRIBUTING.md §4)
    if real and shown[0]["v"] != version:
        bad(f"the newest entry is v{shown[0]['v']}, but the app is v{version}")
    # an unversioned entry left on master shows up above: the version commit bumps index.html, so the newest versioned entry no longer matches
    if any(not e["v"] for e in entries[1:]):
        bad("an unversioned entry that isn't the newest")
    tags = page.evaluate("[...new Set(LatestChanges.entries.flatMap(e => e.lines.map(l => l.tag)))]")
    if any(t not in ("new", "improved", "fixed", "removed") for t in tags):
        bad(f"unknown tags {tags}")
    if page.evaluate("LatestChanges.entries.filter(e => e.version).some(e => !/^\\d{4}-\\d{2}-\\d{2}$/.test(e.date || ''))"):
        bad("a versioned entry without an ISO date")
    if page.evaluate("LatestChanges.entries.some(e => 'quiet' in e)"):
        bad("an entry has its own behind-the-scenes note (quiet); every such version shows the one general line (#247)")
    if page.evaluate("LatestChanges.entries.some(e => 'summary' in e)"):
        bad("an entry still has a summary (it was only for the tip card, removed in #196)")
    if page.evaluate("LatestChanges.entries.some(e => e.lines.some(l => !l.en || !l.es))"):
        bad("a line without both languages")

    # the rule itself, on made-up entries (#185): 15, plus the rest of the 15th's day; fewer than 15 all show; one version, singular note
    got = page.evaluate("""() => {
        const keep = LatestChanges.entries;
        const mk = (v, d) => ({ version: v, date: d, lines: [{ tag: 'new', en: 'x', es: 'x' }] });
        const run = list => { LatestChanges.entries = list; const r = { n: LatestChanges.shown().length, days: LatestChanges.days().map(d => d.entries.length) }; return r; };
        const many = [];
        for (let i = 0; i < 20; i++) many.push(mk('0.0.' + (20 - i), i < 13 ? '2026-01-02' : '2026-01-01'));   // 15th falls on the second day, which has 7
        const out = { many: run(many), few: run(many.slice(0, 8)), exact: run(many.slice(0, 15)),
                      edge: run(many.slice(0, 13).concat([mk('0.0.7', '2026-01-01'), mk('0.0.6', '2026-01-01'), mk('0.0.5', '2025-12-31')])),
                      draft: run([{ version: null, date: null, lines: [] }].concat(many.slice(0, 3))) };
        LatestChanges.entries = keep;
        return out;
    }""")
    if got["many"] != {"n": 20, "days": [13, 7]}:
        bad(f"15 versions ending mid-day: {got['many']}, expected all 20 (the last day complete)")
    if got["few"] != {"n": 8, "days": [8]} or got["exact"]["n"] != 15:
        bad(f"fewer versions than 15: {got['few']}, exactly 15: {got['exact']}")
    if got["edge"] != {"n": 15, "days": [13, 2]}:
        bad(f"the 15th is the last of its day: {got['edge']}, expected 15 and nothing from the next day")
    if got["draft"]["n"] != 3:
        bad(f"the unversioned entry counts: {got['draft']}")
    check_listed_rule(page, base, size, bad)
    page.evaluate("setLang('en')")
    page.evaluate("LatestChanges._keep = LatestChanges.entries; LatestChanges.entries = LatestChanges.entries.filter(e => e.version && e.lines.length).slice(0, 1)")
    page.goto(f"{base}#/changes")
    page.wait_for_timeout(200)
    for lang, want in (("en", "1 version"), ("es", "1 versión")):
        page.evaluate("l => setLang(l)", lang)
        page.wait_for_timeout(150)
        if page.inner_text(".lc-title-count").strip() != want or page.inner_text(".lc-day-count").strip() != want:
            bad(f"[{lang}] one version: title count {page.inner_text('.lc-title-count').strip()!r}, day count {page.inner_text('.lc-day-count').strip()!r}")
    page.evaluate("LatestChanges.entries = LatestChanges._keep; delete LatestChanges._keep; setLang('en')")
    page.goto(f"{base}#/home")
    page.wait_for_timeout(200)

    served_pr = page.get_attribute("html", "data-pr") or ""   # this branch's own number, put back before the dot and card (#178)
    page.evaluate("document.documentElement.setAttribute('data-pr', '')")
    for lang in ["en", "es"]:
        page.evaluate(f"setLang('{lang}')")
        link_text = {"en": "Latest changes", "es": "Últimos cambios"}[lang]
        page.goto(f"{base}#/home")
        page.wait_for_timeout(200)
        # footer: label alone in the first span (#144), then the link, then the privacy line
        label = page.inner_text("#footer span:first-child").strip()
        if label != f"EnergíaPR v{version}":
            bad(f"[{lang}] footer label reads {label!r}")
        if page.inner_text("#footer .footer-link").strip() != link_text:
            bad(f"[{lang}] footer link reads {page.inner_text('#footer .footer-link').strip()!r}")
        if page.get_attribute("#footer .footer-link", "href") != "#/changes":
            bad(f"[{lang}] footer link goes to {page.get_attribute('#footer .footer-link', 'href')!r}")
        page.click("#footer .footer-link")
        page.wait_for_timeout(300)
        if page.evaluate("State.view") != "changes":
            bad(f"[{lang}] the footer link did not open the page")
        text = page.inner_text("main")
        rels = page.locator(".lc-rel:not(.lc-preview)").count()
        if rels != len(shown):
            bad(f"[{lang}] {rels} versions listed, expected {len(shown)} (15 and the rest of the last day)")
        for e in shown[:rels]:
            if f"v{e['v']}" not in text:
                bad(f"[{lang}] v{e['v']} missing from the page")
        # grouped by day (#185): one heading per date, newest first, each over that day's versions, with its count
        days = page.evaluate("""[...document.querySelectorAll('.lc-day')].map(d => ({
            iso: d.querySelector('.lc-day-head time').getAttribute('datetime'),
            label: d.querySelector('.lc-day-head time').textContent.trim(),
            count: d.querySelector('.lc-day-count').textContent.trim(),
            vers: [...d.querySelectorAll('.lc-rel .lc-ver')].map(v => v.textContent.trim().replace(/^v/, ''))
        }))""")
        want_days = []
        for e in shown:
            if want_days and want_days[-1][0] == e["d"]:
                want_days[-1][1].append(e["v"])
            else:
                want_days.append((e["d"], [e["v"]]))
        if [(d["iso"], d["vers"]) for d in days] != want_days:
            bad(f"[{lang}] days and their versions are {[(d['iso'], d['vers']) for d in days][:3]}…, expected {want_days[:3]}…")
        odd = [d["label"] for d in days if not re.fullmatch(r"[A-Z][a-z]{2} \d{1,2}, \d{4}", d["label"])]
        if odd:
            bad(f"[{lang}] day headings not written MMM D, YYYY: {odd[:3]}")
        if page.locator(".lc-date").count():
            bad(f"[{lang}] a version still shows its own date under the day's")
        for d in days:
            n = len(d["vers"])
            want = {"en": "1 version" if n == 1 else f"{n} versions", "es": "1 versión" if n == 1 else f"{n} versiones"}[lang]
            if d["count"] != want:
                bad(f"[{lang}] {d['iso']}: count reads {d['count']!r}, not {want!r}")
        # how many versions the page shows: beside the title, in muted text like a day's count; no note line under it (#202)
        count = page.inner_text(".lc-title .lc-title-count").strip() if page.locator(".lc-title .lc-title-count").count() else None
        want_count = {"en": "1 version" if rels == 1 else f"{rels} versions", "es": "1 versión" if rels == 1 else f"{rels} versiones"}[lang]
        if count != want_count:
            bad(f"[{lang}] the title's count reads {count!r}, not {want_count!r}")
        if page.evaluate("(h => !h.querySelector('.lc-title-count').classList.contains('muted') || getComputedStyle(h).display !== 'flex')(document.querySelector('.lc-title'))"):
            bad(f"[{lang}] the count is not muted text in the title's row")
        if page.locator(".lc-note").count() or any(s in text for s in ("Showing the last", "Se muestra")):
            bad(f"[{lang}] the note line under the title is still there")
        if page.locator(".lc-sub").count() or any(s in text for s in ("newest to oldest", "del más nuevo al más antiguo")):
            bad(f"[{lang}] the opening line is still on the page")
        cur = page.locator(".lc-rel:has(.lc-live) .lc-ver")
        if real and (cur.count() != 1 or cur.inner_text().strip() != f"v{version}"):
            bad(f"[{lang}] the Current version tag is not on v{version} alone")
        if not real and cur.count():
            bad(f"[{lang}] a Current version tag with the version still X.Y.Z")
        want = {"en": ("Current version", "Maintenance and minor fixes."),
                "es": ("Versión actual", "Mantenimiento y arreglos menores.")}[lang]
        for w in want:
            quiet = w.startswith(("Maintenance", "Mantenimiento")) and all(e["n"] for e in shown[:rels])
            current = w in ("Current version", "Versión actual") and not real
            if w not in text and not quiet and not current:
                bad(f"[{lang}] page is missing {w!r}")
        if page.locator(".lc-preview").count():
            bad(f"[{lang}] the preview card shows on master")
        if page.locator("#level-btn").count():
            bad(f"[{lang}] Explain shows on the page")
        if page.get_attribute("#footer .footer-link", "aria-current") != "page":
            bad(f"[{lang}] the footer link is not marked current on the page")
        if page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
            bad(f"[{lang}] page scrolls sideways")
        # every tag chip carries an icon and a label
        if page.evaluate("[...document.querySelectorAll('.lc-item .chip')].some(c => !c.querySelector('svg') || !c.textContent.trim())"):
            bad(f"[{lang}] a tag chip lacks its icon or label")
        # Explain comes back on the next page, as it was
        page.evaluate("setDetailLevel('detailed')")
        page.goto(f"{base}#/home")
        page.wait_for_timeout(200)
        if page.get_attribute("#level-btn", "aria-pressed") != "true":
            bad(f"[{lang}] Explain did not come back on, as it was")
        page.evaluate("setDetailLevel('simple')")
        # Back returns to the page the link was on
        page.goto(f"{base}#/readings")
        page.wait_for_timeout(200)
        page.click("#footer .footer-link")
        page.wait_for_timeout(200)
        page.click("[data-action=lc-back]")
        page.wait_for_timeout(300)
        if page.evaluate("State.view") != "readings":
            bad(f"[{lang}] Back went to {page.evaluate('State.view')!r}, not readings")

    # the dot: nothing for a first-time visitor or with example bills; once for someone with own bills and an older seen version.
    # They run with the number the page was served with, as a real visit does: a reload brings it back, and the seen key
    # (the version on master, pr#N on a branch) must be the same before and after it (#178)
    page.evaluate("pr => document.documentElement.setAttribute('data-pr', pr)", served_pr)
    page.evaluate("setLang('en')")
    page.goto(f"{base}#/home")
    page.wait_for_timeout(200)
    page.evaluate("localStorage.removeItem('utility-bills.changesSeen'); UI.renderFooter()")
    if page.locator("#footer .new-dot").count():
        bad("a first-time visitor (example bills) gets the dot")
    if page.evaluate("lsGet('changesSeen', null)") is not None:
        bad("a first-time visitor's seen version is written (Erase data would never leave storage empty)")
    # first bills added this session: still nothing to catch up on
    page.evaluate("() => UI.setBills(State.bills.slice(-3), 'user')")
    page.wait_for_selector(".data-tag.is-yours", state="attached")
    page.evaluate("UI.renderFooter()")
    if page.locator("#footer .new-dot").count():
        bad("someone who added their first bills this session gets the dot")
    # their next visit, same version: still nothing, since the version they started on counts as seen (#168)
    if page.evaluate("lsGet('changesSeen', null)") != page.evaluate("UI.changesKey()"):
        bad("first bills this session don't save the version as seen")
    page.reload()
    page.wait_for_function("State.loaded && State.bills.length === 3")
    page.wait_for_timeout(200)
    if page.locator("#footer .new-dot").count():
        bad("someone who added their first bills on this version gets the dot on their next visit")
    # bills already saved when the app opens, nothing seen yet (from before this feature): once
    page.evaluate("localStorage.removeItem('utility-bills.changesSeen')")
    page.reload()
    page.wait_for_function("State.loaded && State.bills.length === 3")
    page.wait_for_timeout(200)
    if not page.locator("#footer .new-dot").count():
        bad("someone with bills saved from before this feature gets no dot")
    page.evaluate("lsSet('changesSeen', '0.0.1'); UI.renderFooter()")
    if not page.locator("#footer .new-dot").count():
        bad("no dot for a returning visitor with an older seen version")
    if page.locator("#lc-tip").count() or page.evaluate("typeof UI.tipCard !== 'undefined' || typeof LatestChanges.announced !== 'undefined'"):
        bad("the tip card is still there (removed in #196)")
    # only releases with something visible light it (#196), on made-up entries: from the version in use down to the one seen
    got = page.evaluate("""() => {
        const keep = LatestChanges.entries, ver = document.documentElement.getAttribute('data-version');
        const mk = (v, n) => ({ version: v, date: '2026-01-01', lines: n ? [{ tag: 'new', en: 'x', es: 'x' }] : [] });
        const dot = () => { UI.renderFooter(); return document.querySelectorAll('#footer .new-dot').length > 0; };
        document.documentElement.setAttribute('data-version', '9.9.3');
        LatestChanges.entries = [mk('9.9.3', 0), mk('9.9.2', 0), mk('9.9.1', 1), mk('9.9.0', 0)];
        const out = {};
        for (const seen of ['9.9.2', '9.9.0', '0.0.1']) { lsSet('changesSeen', seen); out[seen] = dot(); }
        LatestChanges.entries = [mk('9.9.3', 0), mk('9.9.2', 0), mk('9.9.1', 0)];
        lsSet('changesSeen', '9.9.0'); out.allQuiet = dot();
        document.documentElement.setAttribute('data-version', '9.9.2');
        LatestChanges.entries = [mk('9.9.3', 1), mk('9.9.2', 1), mk('9.9.1', 1)];
        lsSet('changesSeen', '9.9.3'); out.newerSeen = dot();
        LatestChanges.entries = keep; document.documentElement.setAttribute('data-version', ver);
        lsSet('changesSeen', '0.0.1'); UI.renderFooter();
        return out;
    }""")
    if got != {"9.9.2": False, "9.9.0": True, "0.0.1": True, "allQuiet": False, "newerSeen": False}:
        bad(f"the dot with quiet and visible releases: {got}, expected only an unseen visible release to light it")
    # opening the page clears it
    page.evaluate("lsSet('changesSeen', '0.0.1'); UI.renderFooter()")
    page.click("#footer .footer-link")
    page.wait_for_timeout(300)
    # (the key is the version on master and pr#N on a draft, whose data-pr comes back with every reload)
    if page.evaluate("lsGet('changesSeen', null) === UI.changesKey()") is not True or page.locator("#footer .new-dot").count():
        bad("opening the page did not clear the dot")
    # a pull request's branch, served locally: "Local · PR #N · Latest changes", the preview card, and the dot keyed to the PR
    # a tester who saw the newest version on master
    page.evaluate("v => { document.documentElement.setAttribute('data-pr', '77'); lsSet('changesSeen', v); }", versioned[0]["v"])
    page.goto(f"{base}#/home")
    page.wait_for_timeout(200)
    want_label = "Local · PR #77"   # no commit in a local checkout (#239): nothing outside the app is read
    if page.inner_text("#footer span:first-child").strip() != want_label:
        bad(f"branch footer label is not {want_label!r}")
    if page.evaluate("typeof readLocalCommit !== 'undefined' || typeof appLocalCommit !== 'undefined'"):
        bad("the app still has code that reads a local checkout's .git (#239)")
    has_preview = any(not e["v"] for e in entries)
    want_dot = has_preview and entries[0]["n"] > 0   # a quiet preview lights nothing (#196)
    if bool(page.locator("#footer .new-dot").count()) != want_dot:
        bad(f"on a branch, for a tester who saw the master version, the dot shows={not want_dot}, expected {want_dot}")
    page.goto(f"{base}#/changes")
    page.wait_for_timeout(200)
    if bool(page.locator(".lc-preview").count()) != has_preview:
        bad(f"preview card on a branch: shown={bool(page.locator('.lc-preview').count())}, entry={has_preview}")
    if has_preview:
        for lang in ("en", "es"):
            page.evaluate("l => setLang(l)", lang)
            page.wait_for_timeout(150)
            got = page.inner_text(".lc-preview .lc-ver").strip()
            if got != "Preview of PR #77":
                bad(f"preview card title ({lang}) is {got!r}, not 'Preview of PR #77' (same in both languages)")
        page.evaluate("setLang('en')")
        page.wait_for_timeout(150)
    if page.locator(".lc-rel:not(.lc-preview)").count() != len(shown):
        bad("the preview card counts toward the 15")
    if has_preview and page.evaluate("(p => p && p.nextElementSibling && p.nextElementSibling.classList.contains('lc-day'))(document.querySelector('.lc-preview'))") is not True:
        bad("the preview card is not right above the first day")
    if has_preview and page.evaluate("parseFloat(getComputedStyle(document.querySelector('.lc-preview')).paddingLeft)") < 8:
        bad(f"preview card has no side padding at {size}")
    page.evaluate("document.documentElement.setAttribute('data-pr', ''); lsSet('changesSeen', appVersion())")
    page.evaluate("b => UI.setBills(b, 'sample')", samples)
    page.wait_for_function("n => State.bills.length === n", arg=len(BILLS))
    page.goto(f"{base}#/home")
    page.wait_for_timeout(200)


def check_listed_rule(page, base, size, bad):
    """#253: versions with nothing visible are left out, except the version in use, which shows with Live and the general
    line; a day left with none disappears; the counts, Last update and the footer follow. Leaves the real entries and version."""
    rule = page.evaluate("""() => {
        const keep = LatestChanges.entries, ver = document.documentElement.getAttribute('data-version');
        const mk = (v, d, n) => ({ version: v, date: d, lines: Array.from({ length: n }, () => ({ tag: 'improved', en: 'x', es: 'x' })) });
        const list = [mk('9.9.4', '2026-03-12', 0), mk('9.9.3', '2026-03-11', 1), mk('9.9.2', '2026-03-10', 0), mk('9.9.1', '2026-03-10', 1), mk('9.9.0', '2026-03-09', 0)];
        const run = v => { document.documentElement.setAttribute('data-version', v); return { vers: LatestChanges.shown().map(e => e.version),
            days: LatestChanges.days().map(d => d.entries.length), last: LatestChanges.stats(new Date('2026-03-12T16:00:00Z')).latest.version }; };
        try { LatestChanges.entries = list; return { quietLive: run('9.9.4'), visibleLive: run('9.9.3'), older: run('9.9.2') }; }
        finally { LatestChanges.entries = keep; document.documentElement.setAttribute('data-version', ver); }
    }""")
    if rule["quietLive"] != {"vers": ["9.9.4", "9.9.3", "9.9.1"], "days": [1, 1, 1], "last": "9.9.4"}:
        bad(f"a behind-the-scenes version in use: {rule['quietLive']}, expected it listed first (Last update), the older ones left out and their days gone")
    if rule["visibleLive"] != {"vers": ["9.9.3", "9.9.1"], "days": [1, 1], "last": "9.9.3"}:
        bad(f"a visible version in use: {rule['visibleLive']}, expected every behind-the-scenes version left out")
    if rule["older"] != {"vers": ["9.9.3", "9.9.2", "9.9.1"], "days": [1, 2], "last": "9.9.2"}:
        bad(f"an older behind-the-scenes version in use (a cached page): {rule['older']}, expected it listed in its place and on Last update")
    # on the page: the newest behind-the-scenes version as the one in use (as when such a version was the last to merge)
    quiet = page.evaluate("(e => e && e.version)(LatestChanges.entries.find(e => e.version && !e.lines.length))")
    if not quiet:
        return
    # the entries as they stood when it was the newest: it and the versions before it
    page.evaluate("""v => { document.documentElement.dataset.keepVersion = appVersion(); document.documentElement.setAttribute('data-version', v);
        LatestChanges._keep = LatestChanges.entries; LatestChanges.entries = LatestChanges.entries.slice(LatestChanges.entries.findIndex(e => e.version === v)); }""", quiet)
    page.goto(f"{base}#/changes")
    page.wait_for_timeout(200)
    for lang in ("en", "es"):
        page.evaluate("l => setLang(l)", lang)
        page.wait_for_timeout(150)
        got = page.evaluate("""() => ({
            quiet: [...document.querySelectorAll('.lc-rel.is-quiet .lc-ver')].map(v => v.textContent.trim()),
            live: [...document.querySelectorAll('.lc-live')].map(l => l.closest('.lc-rel').querySelector('.lc-ver').textContent.trim()),
            card: document.querySelector('.lc-card-last .lc-card-value').textContent.trim(),
            footer: document.querySelector('#footer span:first-child').textContent.trim(),
            empty: [...document.querySelectorAll('.lc-day')].filter(d => !d.querySelector('.lc-rel')).length,
            counts: [...document.querySelectorAll('.lc-day')].every(d => parseInt(d.querySelector('.lc-day-count').textContent, 10) === d.querySelectorAll('.lc-rel').length),
            title: parseInt(document.querySelector('.lc-title-count').textContent, 10) === document.querySelectorAll('.lc-rel:not(.lc-preview)').length })""")
        want = f"v{quiet}"
        if got["quiet"] != [want] or got["live"] != [want]:
            bad(f"[{lang}] v{quiet} in use: behind-the-scenes rows {got['quiet']}, Live on {got['live']}, expected {want} alone for both")
        if got["card"] != want or got["footer"] not in (f"EnergíaPR {want}", f"Local · PR #{page.get_attribute('html', 'data-pr')}"):
            bad(f"[{lang}] v{quiet} in use: Last update {got['card']!r}, footer {got['footer']!r}, expected {want} in both")
        if got["empty"] or not got["counts"] or not got["title"]:
            bad(f"[{lang}] v{quiet} in use: {got['empty']} empty days, day counts match: {got['counts']}, title count matches: {got['title']}")
    page.evaluate("() => { document.documentElement.setAttribute('data-version', document.documentElement.dataset.keepVersion); delete document.documentElement.dataset.keepVersion; LatestChanges.entries = LatestChanges._keep; delete LatestChanges._keep; setLang('en'); }")
    page.goto(f"{base}#/home")
    page.wait_for_timeout(200)


def check_scorecards(page, base, size, fails):
    """The scorecards above the Latest changes title and the current-version dot (#202), in both languages. Leaves the page on Home in English."""
    import datetime

    def bad(msg):
        fails.append(f"[{size} scorecards] {msg}")

    page.evaluate("setLang('en')")
    page.goto(f"{base}#/changes")
    page.wait_for_timeout(250)
    seen = page.evaluate("lsGet('changesSeen', null)")   # showing another version as the one in use marks it seen; put this back at the end

    # the counts, recounted here from the entries: the versions the list shows (newest 15, then the rest of that day), New, Improved and Fixed lines
    got = page.evaluate("(s => s && { v: s.latest.version, d: s.daysAgo, n: s.newCount, i: s.improvedCount, f: s.fixCount })(LatestChanges.stats())")
    rel = page.evaluate("LatestChanges.entries.filter(e => e.version && e.date && (e.lines.length || e.version === appVersion())).map(e => ({ v: e.version, d: e.date, tags: e.lines.map(l => l.tag) }))")   # what's listed (#253)
    today = datetime.date.fromisoformat(page.evaluate("LatestChanges.todayPR()"))
    k = min(15, len(rel))
    while k < len(rel) and rel[k]["d"] == rel[k - 1]["d"]:
        k += 1
    listed = rel[:k]
    if [e["v"] for e in listed] != page.evaluate("LatestChanges.shown().map(e => e.version)"):
        bad("the recount's versions differ from the list's")
    want = {"v": rel[0]["v"], "d": max(0, (today - datetime.date.fromisoformat(rel[0]["d"])).days),
            "n": sum(t == "new" for e in listed for t in e["tags"]), "i": sum(t == "improved" for e in listed for t in e["tags"]),
            "f": sum(t == "fixed" for e in listed for t in e["tags"])}
    if got != want:
        bad(f"stats are {got}, recounted {want}")

    # the rule on made-up entries: only the versions listed (the 15th's whole day in, the day before out; 0.9.8 has nothing visible
    # and isn't the one in use, so it isn't listed, #253), Removed / preview left out,
    # zero; and Last update on fixed clocks, by the Puerto Rico date
    rule = page.evaluate("""() => {
        const keep = LatestChanges.entries;
        const mk = (v, d, tags) => ({ version: v, date: d, lines: tags.map(t => ({ tag: t, en: 'x', es: 'x' })) });
        const list = [mk(null, null, ['new', 'improved', 'fixed']), mk('1.0.0', '2026-03-10', ['new', 'fixed', 'removed']), mk('0.9.9', '2026-03-10', ['improved']), mk('0.9.8', '2026-03-10', [])];
        for (let i = 0; i < 11; i++) list.push(mk('0.5.' + i, '2026-03-09', ['new']));   // versions 4 to 14
        list.push(mk('0.8.1', '2026-03-08', ['improved']), mk('0.8.0', '2026-03-08', ['fixed']));                    // the 14th and 15th (0.9.8 isn't listed), the last of their day
        list.push(mk('0.7.0', '2026-03-07', ['new', 'improved', 'fixed']));                                          // not listed
        try {
            LatestChanges.entries = list;
            const at = iso => { const s = LatestChanges.stats(new Date(iso)); return [s.latest.version, s.daysAgo, s.newCount, s.improvedCount, s.fixCount]; };
            const out = { shown: LatestChanges.shown().length, dates: LatestChanges.stats(new Date('2026-03-10T16:00:00Z')).dayCount, noon: at('2026-03-10T16:00:00Z'), lateNight: at('2026-03-11T03:30:00Z'),
                          afterMidnight: at('2026-03-11T04:30:00Z'), later: at('2026-03-15T16:00:00Z') };
            LatestChanges.entries = [mk('0.1.0', '2026-01-01', ['removed'])];
            out.zero = at('2026-01-02T16:00:00Z');
            return out;
        } finally {
            LatestChanges.entries = keep;   // the real entries back even when stats() throws, so later checks aren't run on made-up ones
        }
    }""")
    if rule["dates"] != 3:
        bad(f"made-up list spans {rule['dates']} dates, expected 3")
    if rule["shown"] != 15:
        bad(f"made-up list shows {rule['shown']} versions, expected 15 (0.9.8 not listed, so 0.8.0 is the 15th and the last of its day)")
    if rule["noon"] != ["1.0.0", 0, 12, 2, 2]:
        bad(f"same day: {rule['noon']}, expected v1.0.0, today, 12 new, 2 improved, 2 fixes (the unlisted 0.7.0 and the preview left out)")
    if rule["lateNight"] != ["1.0.0", 0, 12, 2, 2]:
        bad(f"11:30 PM in Puerto Rico (03:30 UTC next day) should still be the release day: {rule['lateNight']}")
    if rule["afterMidnight"][1] != 1:
        bad(f"12:30 AM in Puerto Rico is not yesterday's release: {rule['afterMidnight']}")
    if rule["later"] != ["1.0.0", 5, 12, 2, 2]:
        bad(f"five days later: {rule['later']}, expected 5 days and the same counts (they follow the list, not the clock)")
    if rule["zero"] != ["0.1.0", 1, 0, 0, 0]:
        bad(f"only a Removed line: {rule['zero']}, expected zeros")

    words = {
        "en": {"label": ["Last update", "New", "Improved", "Fixes"], "today": "Today", "yest": "Yesterday", "ago": "5 days ago", "win": "in the last {n} days", "win1": "in the last day",
               "tip": "Current version (live)", "live": "Live"},
        "es": {"label": ["Última actualización", "Nuevo", "Mejorado", "Arreglos"], "today": "Hoy", "yest": "Ayer", "ago": "Hace 5 días", "win": "en los últimos {n} días", "win1": "en el último día",
               "tip": "Versión actual (en vivo)", "live": "En vivo"},
    }
    for lang, w in words.items():
        page.evaluate(f"setLang('{lang}')")
        page.wait_for_timeout(200)
        # order: Back, the cards, then the title and its note
        order = page.evaluate("[...document.querySelector('.lc').children].slice(0, 4).map(e => e.className.split(' ')[0])")
        if order[:3] != ["lc-back", "lc-cards", "lc-title"] or "lc-note" in order:
            bad(f"[{lang}] the top of the page is {order}, expected Back, the cards, then the title with its count")
        cards = page.evaluate("""[...document.querySelectorAll('.lc-card')].map(c => ({
            label: c.querySelector('.lc-card-label').textContent.trim(), value: c.querySelector('.lc-card-value').textContent.trim(),
            sub: (c.querySelector('.lc-card-sub') || { textContent: '' }).textContent.trim(), icon: !!c.querySelector('.lc-card-label svg'),
            icons: c.querySelectorAll('.lc-card-label svg').length }))""")
        if [c["label"] for c in cards] != w["label"]:
            bad(f"[{lang}] card labels are {[c['label'] for c in cards]}")
        if [c["icons"] for c in cards] != [1, 1, 1, 1]:
            bad(f"[{lang}] card icons are {[c['icons'] for c in cards]}, expected one each")
        when = w["today"] if want["d"] == 0 else w["yest"] if want["d"] == 1 else w["ago"].replace("5", str(want["d"]))
        if len(cards) == 4 and (cards[0]["value"], cards[0]["sub"]) != (f"v{want['v']}", when):
            bad(f"[{lang}] Last update reads {cards[0]['value']!r} / {cards[0]['sub']!r}, expected v{want['v']} / {when!r}")
        ndates = len({e["d"] for e in listed})
        win = w["win1"] if ndates == 1 else w["win"].replace("{n}", str(ndates))
        if ndates != page.evaluate("document.querySelectorAll('.lc-day').length"):
            bad(f"[{lang}] {ndates} dates in the recount, {page.evaluate('document.querySelectorAll(`.lc-day`).length')} date sections on the page")
        if len(cards) == 4 and [(c["value"], c["sub"]) for c in cards[1:]] != [(str(want["n"]), win), (str(want["i"]), win), (str(want["f"]), win)]:
            bad(f"[{lang}] the count cards read {[(c['value'], c['sub']) for c in cards[1:]]}")
        # the wording for each case, and a zero, from the same card builder
        for days, word, nd in ((0, w["today"], 1), (1, w["yest"], 2), (5, w["ago"], 7)):
            html = page.evaluate("([d, n]) => ChangesView.cards({ latest: { version: '1.2.3' }, daysAgo: d, newCount: 0, improvedCount: 0, fixCount: 0, dayCount: n })", [days, nd])
            got_c = page.evaluate("h => { const d = document.createElement('div'); d.innerHTML = h; return [...d.querySelectorAll('.lc-card')].map(c => [c.querySelector('.lc-card-value').textContent.trim(), c.querySelector('.lc-card-sub').textContent.trim()]); }", html)
            sub = w["win1"] if nd == 1 else w["win"].replace("{n}", str(nd))
            exp = [["v1.2.3", word], ["0", sub], ["0", sub], ["0", sub]]
            if got_c != exp:
                bad(f"[{lang}] {days} days ago over {nd} dates reads {got_c}, expected {exp}")
        # layout: desktop one row of four; phones, one card with a row per scorecard
        boxes = page.evaluate("[...document.querySelectorAll('.lc-card')].map(c => { const b = c.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width)]; })")
        row = page.evaluate("(b => Math.round(b.width))(document.querySelector('.lc-cards').getBoundingClientRect())")
        if len(boxes) == 4:
            if size == "desktop" and not (boxes[0][1] == boxes[1][1] == boxes[2][1] == boxes[3][1]):
                bad(f"[{lang}] the cards are not in one row: {boxes}")
            if size != "desktop":
                # one card, a row per scorecard: full width, stacked, the value on the right of its label on the same row
                rows_ok = all(abs(b[2] - row) <= 2 for b in boxes) and boxes[0][1] < boxes[1][1] < boxes[2][1] < boxes[3][1]
                beside = page.evaluate("""[...document.querySelectorAll('.lc-card')].every(c => {
                    const l = c.querySelector('.lc-card-label').getBoundingClientRect(), v = c.querySelector('.lc-card-value').getBoundingClientRect();
                    return v.left >= l.right && v.top < l.bottom && v.bottom > l.top; })""")
                if not rows_ok or not beside:
                    bad(f"[{lang}] phone layout: {boxes} in a {row} px card; value beside its label: {beside}")
        if page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
            bad(f"[{lang}] the page scrolls sideways")

        # the version in use (#214): a green-dot "Live" tag before its pill, no tooltip; shown on the newest version whatever this branch's is
        page.evaluate("v => { document.documentElement.dataset.keepVersion = appVersion(); document.documentElement.setAttribute('data-version', v); UI.render(); }", rel[0]["v"])
        page.wait_for_timeout(200)
        dots = page.evaluate("[...document.querySelectorAll('.lc-live')].map(d => d.closest('.lc-rel').querySelector('.lc-ver').textContent.trim())")
        if dots != [f"v{rel[0]['v']}"]:
            bad(f"[{lang}] Live is on {dots}, expected v{rel[0]['v']} alone")
        else:
            live = page.evaluate("""(l => ({ text: [...l.childNodes].filter(n => !(n.classList && n.classList.contains('sr-only'))).map(n => n.textContent).join('').trim(),
                sr: (l.querySelector('.sr-only') || { textContent: '' }).textContent.trim(), tip: !!l.querySelector('.tag-tip'),
                focusable: l.hasAttribute('tabindex'), dot: !!l.querySelector('.dot') }))(document.querySelector('.lc-live'))""")
            if live["text"] != w["live"] or not live["dot"]:
                bad(f"[{lang}] Live reads {live['text']!r} (dot: {live['dot']}), expected a dot and {w['live']!r}")
            if live["sr"] != w["tip"]:
                bad(f"[{lang}] screen readers hear {live['sr']!r} for Live, expected {w['tip']!r}")
            if live["tip"] or live["focusable"]:
                bad(f"[{lang}] Live still has a tooltip or takes keyboard focus")
            page.hover(".lc-live")
            if page.evaluate("[...document.querySelectorAll('.tag-tip')].some(t => t.closest('.lc') && t.getClientRects().length)"):
                bad(f"[{lang}] pointing at Live shows a tooltip")
            page.mouse.move(5, page.viewport_size["height"] - 5)
        # every behind-the-scenes line is the one general line (#214, #247)
        end = {"en": "Maintenance and minor fixes. Nothing changes for you.", "es": "Mantenimiento y arreglos menores. No cambia nada para ti."}[lang]
        quiet_bad = page.evaluate("e => [...document.querySelectorAll('.lc-quiet')].map(q => q.textContent.trim()).filter(t => t !== e)", end)
        if quiet_bad:
            bad(f"[{lang}] behind-the-scenes lines that don't read {end!r}: {quiet_bad[:2]}")
        if page.evaluate("ChangesView.ICON.new") != "sparkles":
            bad(f"[{lang}] New doesn't use the sparkles icon")
        # the layout (#214, #267), at this width and, on phones, at 360 px too
        widths = [None] if size == "desktop" else [None, 360]
        for wpx in widths:
            if wpx:
                keep = page.viewport_size
                page.set_viewport_size({"width": wpx, "height": keep["height"]})
                page.wait_for_timeout(200)
            tag = f"[{lang}{' ' + str(wpx) + ' px' if wpx else ''}]"
            g = page.evaluate("""() => {
                const r = e => e.getBoundingClientRect(), list = r(document.querySelector('.lc'));
                const rels = [...document.querySelectorAll('.lc-rel:not(.lc-preview)')].map(s => {
                    const head = s.querySelector('.lc-head'), ver = s.querySelector('.lc-ver'), live = s.querySelector('.lc-live');
                    const chips = [...s.querySelectorAll('.lc-item .chip')], ps = [...s.querySelectorAll('.lc-item p, .lc-quiet')], rows = [...s.querySelectorAll('.lc-item, .lc-quiet')];
                    return { ver: ver.textContent.trim(), quiet: s.classList.contains('is-quiet'), head: r(head), verBox: r(ver), liveBox: live && r(live),
                        verFont: getComputedStyle(ver).fontSize, liveFont: live && getComputedStyle(live).fontSize,
                        chips: chips.map(c => ({ b: r(c), font: getComputedStyle(c).fontSize, over: c.scrollWidth > c.clientWidth + 1 })),
                        ps: ps.map(r), rows: rows.map(r), sec: r(s) };
                });
                return { list: { left: list.left, right: list.right }, rels };
            }""")
            rels_g = g["rels"]
            if not rels_g:
                bad(f"{tag} no versions to check the layout on")
            odd = [x["ver"] for x in rels_g if not re.fullmatch(r"v\d+\.\d+\.\d+", x["ver"])]
            if odd:
                bad(f"{tag} version pills that don't read vX.Y.Z: {odd[:3]}")
            chips = [c for x in rels_g for c in x["chips"]]
            ws = {round(c["b"]["width"]) for c in chips}
            if len(ws) > 1:
                bad(f"{tag} tags are not one width: {sorted(ws)}")
            if any(c["over"] for c in chips):
                bad(f"{tag} a tag's label doesn't fit its width")
            hs = [x["verBox"]["height"] for x in rels_g] + [c["b"]["height"] for c in chips] + [x["liveBox"]["height"] for x in rels_g if x["liveBox"]]
            if max(hs) - min(hs) > 0.5:
                bad(f"{tag} the version pill, Live and the tags are not one height: {min(hs):.1f}–{max(hs):.1f} px")
            fonts = {x["verFont"] for x in rels_g} | {c["font"] for c in chips} | {x["liveFont"] for x in rels_g if x["liveFont"]}
            if len(fonts) > 1:
                bad(f"{tag} the version pill, Live and the tags are not one text size: {sorted(fonts)}")
            for x in rels_g:
                if x["liveBox"] and not (x["liveBox"]["right"] <= x["verBox"]["left"] and abs((x["liveBox"]["top"] + x["liveBox"]["bottom"]) / 2 - (x["verBox"]["top"] + x["verBox"]["bottom"]) / 2) <= 1):
                    bad(f"{tag} {x['ver']}: Live is not just before its pill, on the same line")
                if abs(x["head"]["right"] - x["sec"]["right"]) > 1:
                    bad(f"{tag} {x['ver']}: the version is not on the right ({x['head']['right']:.0f} vs {x['sec']['right']:.0f})")
                # one layout on every screen (#267): the version on the first tag's row, to its right; each line's text
                # full width under its tag; a behind-the-scenes line under the version's row
                first = x["chips"][0]["b"] if x["chips"] else None
                if first and (abs((x["head"]["top"] + x["head"]["bottom"]) / 2 - (first["top"] + first["bottom"]) / 2) > 1 or first["right"] > x["head"]["left"]):
                    bad(f"{tag} {x['ver']}: the version is not on the first tag's row, to its right")
                if any(abs(p_["left"] - x["sec"]["left"]) > 1 or abs(p_["right"] - x["sec"]["right"]) > 1 for p_ in x["rows"]) or any(p_["left"] < x["sec"]["left"] - 1 or p_["right"] > x["sec"]["right"] + 1 for p_ in x["ps"]):
                    bad(f"{tag} {x['ver']}: a line's text is not full width")
                if x["chips"] and any(p_["top"] < c["b"]["bottom"] for c, p_ in zip(x["chips"], x["ps"])):
                    bad(f"{tag} {x['ver']}: a line's text is beside its tag, not under it")
                if x["quiet"] and x["ps"] and x["ps"][0]["top"] < x["head"]["bottom"]:
                    bad(f"{tag} {x['ver']}: the behind-the-scenes line runs into the version's row")
            if wpx:
                page.set_viewport_size(keep)
                page.wait_for_timeout(200)
        page.evaluate("() => { document.documentElement.setAttribute('data-version', document.documentElement.dataset.keepVersion); delete document.documentElement.dataset.keepVersion; UI.render(); }")
        page.wait_for_timeout(150)
    page.evaluate("setLang('en')")
    page.goto(f"{base}#/home")
    page.wait_for_timeout(200)
    page.evaluate("v => v == null ? localStorage.removeItem(LS_PREFIX + 'changesSeen') : lsSet('changesSeen', v)", seen)


def check_tag_tip(page, tag, fails, touch=False):
    """The data tag's count shows on hover (or tap, on a touch screen), stays inside the screen,
    and hides on a tap elsewhere and on Esc. Leaves the tooltip hidden."""
    sel = "#controls .data-tag"
    away = (5, page.viewport_size["height"] - 5)       # the page's side gutter, nothing to click there
    if not touch:
        page.hover(sel)
        box = page.evaluate(TAG_TIP_BOX)
        if not box or str(len(BILLS)) not in box["text"]:
            fails.append(f"{tag} hovering the data tag shows {box and box['text']!r}, not the count")
        elif box["left"] < 0 or box["right"] > box["vw"]:
            fails.append(f"{tag} the data tag's tooltip runs off the screen ({box['left']:.0f}–{box['right']:.0f} of {box['vw']} px)")
        page.mouse.move(*away)
        if page.evaluate(TAG_TIP_BOX):
            fails.append(f"{tag} the data tag's tooltip stays after the pointer leaves")
    (page.tap if touch else page.click)(sel)
    box = page.evaluate(TAG_TIP_BOX)
    if not box or (touch and (box["left"] < 0 or box["right"] > box["vw"])):
        fails.append(f"{tag} tapping the data tag shows {box!r}")
    if touch:
        page.touchscreen.tap(*away)
    else:
        page.mouse.click(*away)
    if page.evaluate(TAG_TIP_BOX):
        fails.append(f"{tag} the data tag's tooltip stays after a tap elsewhere")
    (page.tap if touch else page.click)(sel)
    page.keyboard.press("Escape")
    if not touch:
        page.mouse.move(*away)
    if page.evaluate(TAG_TIP_BOX):
        fails.append(f"{tag} Esc doesn't hide the data tag's tooltip")


def check_bar_labels(got, tag, fails, all_shown=True):
    """Bar value labels: at least ChartKit's 4 px apart, amber and newest bars labelled. With all_shown, every bar is
    labelled and each value fits inside its bar; without, some must be left out."""
    boxes, gap = got["labels"], 4
    touching = [(a["i"], b["i"]) for k, a in enumerate(boxes) for b in boxes[k + 1:]
                if a["x0"] < b["x1"] + gap and b["x0"] < a["x1"] + gap and a["y0"] < b["y1"] + gap and b["y0"] < a["y1"] + gap]
    if touching:
        fails.append(f"{tag} value labels touch on bars {touching}")
    shown = {b["i"] for b in boxes}
    bars = [i for i, v in enumerate(got["values"]) if v is not None]
    if got["highestAt"] not in shown or bars[-1] not in shown:
        fails.append(f"{tag} value labels: amber bar {got['highestAt']} or newest bar {bars[-1]} unlabelled ({sorted(shown)})")
    if all_shown:
        if len(shown) != len(bars):
            fails.append(f"{tag} only {len(shown)} of {len(bars)} bars labelled")
        wider = [b["i"] for b in boxes if b["x1"] - b["x0"] > got["barW"] + 0.01]
        if wider:
            fails.append(f"{tag} values wider than their {got['barW']:.1f} px bar on bars {wider}")
    elif len(shown) == len(bars):
        fails.append(f"{tag} every bar labelled: expected some left out")


# First-visit tips (#157): the step on screen, and whether its ring sits on its control (within a pixel).
TOUR_RING_JS = """() => {
  const box = document.querySelector('#tour');
  if (!box || Tour.step < 0) return null;
  const ring = box.querySelector('.tour-ring'), card = box.querySelector('.tour-card');
  const el = Tour.target(Tour.batch[Tour.step]);
  let off = null;
  if (el && !ring.hidden) {
    const a = ring.getBoundingClientRect(), b = el.getBoundingClientRect();
    off = Math.max(Math.abs(a.left - b.left), Math.abs(a.top - b.top), Math.abs(a.width - b.width), Math.abs(a.height - b.height));
  }
  const bar = document.querySelector('#bottom-bar');
  return { step: Tour.batch[Tour.step].id, count: box.querySelector('.tour-count').textContent, off, hidden: box.hidden,
           onCard: !!(el && el.closest('main .empty')), onBar: !!(el && el.id === 'bottom-bar'),
           sheet: card.classList.contains('is-sheet'), title: box.querySelector('#tour-title').textContent,
           overBar: bar.getClientRects().length ? card.getBoundingClientRect().bottom - bar.getBoundingClientRect().top : null };
}"""


def tour_steps(page, tag, fails, steps, size, lang, total=None):
    """Walks the steps on screen with Next, checking each one's ring, title, count and layout, then presses Done."""
    total = total or len(steps)
    for i, step in enumerate(steps):
        got = page.evaluate(TOUR_RING_JS)
        if not got or got["step"] != step:
            fails.append(f"{tag} step {i + 1}: expected {step}, got {got}")
            return False
        want_count = page.evaluate(f"t('tour.count', {{ i: {i + 1}, total: {total} }})")
        want_title = page.evaluate(f"t('tour.{step}.title')")
        if got["off"] is None or got["off"] > 1:
            fails.append(f"{tag} step {i + 1} ({step}): the ring isn't on its control ({got['off']})")
        if got["title"] != want_title or got["count"] != want_count:
            fails.append(f"{tag} step {i + 1}: {got['count']!r} {got['title']!r}, expected {want_count!r} {want_title!r}")
        if got["sheet"] != (size == "phone"):
            fails.append(f"{tag} step {i + 1}: {'no ' if size == 'phone' else ''}bottom sheet")
        if step == "add" and not got["onCard"] and page.query_selector("main .empty"):
            fails.append(f"{tag} the Add bills step doesn't ring the welcome card's button")
        if size == "phone" and step == "pages":
            if not got["onBar"]:
                fails.append(f"{tag} the pages step doesn't ring the bottom bar")
            page.evaluate("window.scrollTo(0, 400)")       # the bar is fixed: its ring stays on it as the page scrolls
            page.wait_for_timeout(100)
            moved = page.evaluate(TOUR_RING_JS)
            if moved["off"] is None or moved["off"] > 1:
                fails.append(f"{tag} the pages step's ring left the bar when the page scrolled ({moved['off']})")
            page.evaluate("window.scrollTo(0, 0)")
        if size == "phone" and (got["overBar"] is None or got["overBar"] > 0.5):
            fails.append(f"{tag} step {i + 1} ({step}): the card covers the bottom bar ({got['overBar']})")
        page.click("#tour [data-tour=next]")
        page.wait_for_timeout(150)
    return True


def check_tour(browser, args, base, fails):
    """First-visit tips: on a first visit (the welcome screen) Add bills, on phones the pages, and the gear; the first
    time bills are on screen, Explain and, on desktop, the data tag; a visit that already has bills, all four. Each
    step rings its control; on phones the card sits above the bottom bar. Only Done, Skip tips, × and Esc close it:
    clicks elsewhere and other pages don't. It never starts on the review page, the bill editor or the privacy pages, and
    hides there. Erase data clears it."""
    for size, opts in [("desktop", {"viewport": {"width": 1280, "height": 900}}),
                       ("phone", {"viewport": {"width": 390, "height": 844}, "has_touch": True, "is_mobile": True})]:
        for lang in ["en", "es"]:
            tag = f"[tour {size} {lang}]"
            errors = []
            ctx, page = open_page(browser, args, errors, tour=True, locale="es-PR" if lang == "es" else "en-US", **opts)
            try:
                page.goto(f"{base}#/home")
                page.wait_for_selector("#tour .tour-card", timeout=5000)
                page.wait_for_timeout(200)
                welcome = ["add", "pages", "gear"] if size == "phone" else ["add", "gear"]
                if tour_steps(page, f"{tag} welcome", fails, welcome, size, lang):
                    state = page.evaluate("[!!document.querySelector('#tour'), lsGet('tourSeen', [])]")
                    if state != [False, welcome]:
                        fails.append(f"{tag} after the welcome tips: shown, saved = {state}")
                page.click("main .empty [data-action=samples]")
                page.wait_for_selector("#tour .tour-card", timeout=5000)
                page.wait_for_timeout(200)
                later = ["explain"] if size == "phone" else ["explain", "tag"]
                if tour_steps(page, f"{tag} with bills", fails, later, size, lang):
                    state = page.evaluate("[!!document.querySelector('#tour'), lsGet('tourSeen', [])]")
                    want = ["add", "explain", "pages", "gear"] if size == "phone" else ["add", "explain", "tag", "gear"]
                    if state != [False, want]:
                        fails.append(f"{tag} after Done: shown, saved = {state}")
                page.reload()
                page.wait_for_function("State.loaded && State.bills.length > 0")
                page.wait_for_timeout(300)
                if page.query_selector("#tour"):
                    fails.append(f"{tag} shown again after Done")
                missing = page.evaluate("Array.from(I18N.missing)")
                if missing:
                    fails.append(f"{tag} missing translations: {', '.join(sorted(missing))}")
            except PlaywrightError as e:
                fails.append(f"{tag} could not be checked ({first_line(e)})")
            fails += [f"{tag} {e}" for e in errors]
            ctx.close()
    # A visit that already has bills: all four, not on the review page; a click elsewhere and another page keep it open.
    tag = "[tour desktop with bills]"
    errors = []
    ctx, page = open_page(browser, args, errors, tour=True, viewport={"width": 1280, "height": 900})
    try:
        page.goto(f"{base}#/import")
        page.wait_for_function("State.loaded")
        page.evaluate("b => UI.setBills(b, 'sample')", BILLS)
        page.wait_for_timeout(300)
        if page.query_selector("#tour"):
            fails.append(f"{tag} started on the review page")
        for away in ("edit", "bill-preview", "privacy-stored"):   # nor on the bill editor or a privacy page
            page.goto(f"{base}#/{away}")
            page.wait_for_timeout(250)
            if page.query_selector("#tour"):
                fails.append(f"{tag} started on #/{away}")
        page.goto(f"{base}#/home")
        page.wait_for_selector("#tour .tour-card", timeout=5000)
        page.mouse.click(40, 500)                           # the page, not the card
        page.goto(f"{base}#/consumption")
        page.wait_for_timeout(300)
        got = page.evaluate(TOUR_RING_JS)
        if not got or got["step"] != "add":
            fails.append(f"{tag} a click elsewhere or another page closed the tips ({got})")
        # hidden on the review page, the bill editor and the privacy pages, back on Home on the same card
        for away in ("import", "edit", "bill-preview", "privacy-use", "privacy-stored"):
            page.goto(f"{base}#/{away}")
            page.wait_for_timeout(200)
            if not page.evaluate("document.querySelector('#tour').hidden"):
                fails.append(f"{tag} shown on #/{away}")
        page.goto(f"{base}#/home")
        page.wait_for_timeout(300)
        tour_steps(page, tag, fails, ["add", "explain", "tag", "gear"], "desktop", "en")
        if page.query_selector("#tour"):
            fails.append(f"{tag} still shown after Done")
    except PlaywrightError as e:
        fails.append(f"{tag} could not be checked ({first_line(e)})")
    fails += [f"{tag} {e}" for e in errors]
    ctx.close()
    # The same on a phone: all four, the pages card ringing the bottom bar.
    tag = "[tour phone with bills]"
    errors = []
    ctx, page = open_page(browser, args, errors, tour=True, viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    try:
        page.goto(f"{base}#/import")
        page.wait_for_function("State.loaded")
        page.evaluate("b => UI.setBills(b, 'sample')", BILLS)
        page.goto(f"{base}#/home")
        page.wait_for_selector("#tour .tour-card", timeout=5000)
        page.wait_for_timeout(200)
        tour_steps(page, tag, fails, ["add", "explain", "pages", "gear"], "phone", "en")
        if page.query_selector("#tour"):
            fails.append(f"{tag} still shown after Done")
    except PlaywrightError as e:
        fails.append(f"{tag} could not be checked ({first_line(e)})")
    fails += [f"{tag} {e}" for e in errors]
    ctx.close()
    # The page moving under the tips without a render: a block above the app (like staging's bar) and a margin beside it
    # (like staging's Edit panel). The ring follows its control; on a phone the control isn't left under the sheet.
    for size, opts in [("desktop", {"viewport": {"width": 1280, "height": 800}}),
                       ("phone", {"viewport": {"width": 390, "height": 844}, "has_touch": True, "is_mobile": True})]:
        tag = f"[tour {size} page moves]"
        errors = []
        ctx, page = open_page(browser, args, errors, tour=True, **opts)
        try:
            page.add_init_script("""document.addEventListener('DOMContentLoaded', () => {
              const d = document.createElement('div'); d.id = 'check-above'; d.style.height = '240px';
              document.body.prepend(d); })""")
            page.goto(f"{base}#/home")
            page.wait_for_selector("#tour .tour-card", timeout=5000)
            page.wait_for_timeout(300)
            covered = page.evaluate("""() => { const el = Tour.target(Tour.batch[Tour.step]);
              const r = el.getBoundingClientRect(), c = document.querySelector('#tour .tour-card').getBoundingClientRect();
              return r.top < 0 || (r.bottom > c.top && r.top < c.bottom && r.right > c.left && r.left < c.right); }""")
            if covered:
                fails.append(f"{tag} the card covers the control it rings, or it is off screen")
            for move in ["document.getElementById('check-above').style.height = '60px'",
                         "document.body.style.marginRight = '380px'",
                         "document.body.style.marginRight = ''"]:
                page.evaluate(move)
                page.wait_for_timeout(200)
                got = page.evaluate(TOUR_RING_JS)
                if not got or got["off"] is None or got["off"] > 1:
                    fails.append(f"{tag} the ring didn't follow its control after `{move}` ({got})")
                if move.endswith("'380px'"):
                    page.click("#tour [data-tour=next]")    # the next step is placed while the page is moved too
                    page.wait_for_timeout(200)
                    if size == "desktop" and page.evaluate(
                            "document.querySelector('#tour .tour-card').getBoundingClientRect().right > document.body.getBoundingClientRect().right"):
                        fails.append(f"{tag} the card runs past the page's right edge, under what sits beside it")
        except PlaywrightError as e:
            fails.append(f"{tag} could not be checked ({first_line(e)})")
        fails += [f"{tag} {e}" for e in errors]
        ctx.close()
    # Skip tips, × and Esc on the welcome screen end every card, also the ones that would come with bills.
    for how in ["skip", "close", "esc"]:
        tag = f"[tour desktop {how}]"
        errors = []
        ctx, page = open_page(browser, args, errors, tour=True, viewport={"width": 1280, "height": 900})
        try:
            page.goto(f"{base}#/home")
            page.wait_for_selector("#tour .tour-card", timeout=5000)
            if how == "esc":
                page.keyboard.press("Escape")
            else:
                page.click(f"#tour [data-tour={how}]")
            page.wait_for_timeout(150)
            if page.query_selector("#tour") or page.evaluate("lsGet('tourSeen', []).length") != page.evaluate("Tour.STEPS.length"):
                fails.append(f"{tag} didn't end the tips for good")
            page.click("main .empty [data-action=samples]")
            page.wait_for_function("n => State.bills.length === n", arg=len(BILLS))
            page.wait_for_timeout(300)
            if page.query_selector("#tour"):
                fails.append(f"{tag} the tips came back with bills")
            clear_everything(page, base)                    # Erase data clears them, so the tips show again
            page.wait_for_function("State.bills.length === 0")
            page.wait_for_timeout(300)
            if page.evaluate("lsGet('tourSeen', null)") is not None:
                fails.append(f"{tag} Erase data left tourSeen")
        except PlaywrightError as e:
            fails.append(f"{tag} could not be checked ({first_line(e)})")
        fails += [f"{tag} {e}" for e in errors]
        ctx.close()
    # On the gear step, with the gear menu open: the menu sits over the card, and the first Esc closes the menu, not the
    # tips; the second ends them.
    tag = "[tour desktop gear menu]"
    errors = []
    ctx, page = open_page(browser, args, errors, tour=True, viewport={"width": 1280, "height": 900})
    try:
        page.goto(f"{base}#/home")
        page.wait_for_selector("#tour .tour-card", timeout=5000)
        page.click("#tour [data-tour=next]")
        page.click("#gear-btn")
        page.wait_for_function("UI._menuOpen")
        on_top = page.evaluate("""() => { const rows = [...document.querySelectorAll('.gear-menu .menu-row')]
            .filter(r => r.getBoundingClientRect().height > 0);
          return rows.length > 0 && rows.every(r => { const b = r.getBoundingClientRect();
            const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            return !!(hit && hit.closest('.gear-menu')); }); }""")
        if not on_top:
            fails.append(f"{tag} the tip card covers the gear menu's rows")
        page.keyboard.press("Escape")
        page.wait_for_timeout(150)
        got = page.evaluate("[UI._menuOpen, Tour.step >= 0 && Tour.batch[Tour.step].id, lsGet('tourSeen', null)]")
        if got != [False, "gear", None]:
            fails.append(f"{tag} the first Esc didn't just close the menu (menu open, step, saved = {got})")
        page.keyboard.press("Escape")
        page.wait_for_timeout(150)
        if page.query_selector("#tour"):
            fails.append(f"{tag} the second Esc didn't end the tips")
        # With no bills, the tips seen are listed with what's saved, and are enough to enable Erase data, which clears them.
        page.goto(f"{base}#/settings")
        page.wait_for_selector("[data-saved-now]")
        row = page.inner_text("[data-saved=settings] dd")
        if "Tips seen" not in row or page.is_disabled("[data-action=clear]"):
            fails.append(f"{tag} with only the tips seen saved: Settings row {row!r}, Erase data disabled = {page.is_disabled('[data-action=clear]')}")
        else:
            clear_everything(page, base)
            wait_toast(page, "set.data.cleared")
            if page.evaluate("lsGet('tourSeen', null)") is not None or "Tips seen" in page.inner_text("[data-saved=settings] dd"):
                fails.append(f"{tag} Erase data left the tips seen, or still lists them")
    except PlaywrightError as e:
        fails.append(f"{tag} could not be checked ({first_line(e)})")
    fails += [f"{tag} {e}" for e in errors]
    ctx.close()
    # Erase data while the tips are showing with bills (they stay open on Settings): they start afresh as on a first
    # visit, and nothing is saved for the cards of the run that was erased.
    tag = "[tour desktop erase mid-tour]"
    errors = []
    ctx, page = open_page(browser, args, errors, tour=True, viewport={"width": 1280, "height": 900})
    try:
        page.goto(f"{base}#/import")
        page.wait_for_function("State.loaded")
        page.evaluate("b => UI.setBills(b, 'sample')", BILLS)
        page.goto(f"{base}#/home")
        page.wait_for_selector("#tour .tour-card", timeout=5000)
        page.click("#tour [data-tour=next]")               # Explain
        clear_everything(page, base)
        wait_toast(page, "set.data.cleared")
        page.wait_for_timeout(300)
        got = page.evaluate("[Tour.batch.map(s => s.id), Tour.step, lsGet('tourSeen', null)]")
        if got != [["add", "gear"], 0, None]:
            fails.append(f"{tag} after Erase data: steps, step, saved = {got} (expected the welcome tips from the start, nothing saved)")
        page.goto(f"{base}#/home")
        page.wait_for_selector("#tour .tour-card", timeout=5000)
        page.wait_for_timeout(200)
        tour_steps(page, tag, fails, ["add", "gear"], "desktop", "en")
        if page.evaluate("lsGet('tourSeen', [])") != ["add", "gear"]:
            fails.append(f"{tag} Done after Erase data saved {page.evaluate('lsGet(\"tourSeen\", [])')} (expected add, gear)")
    except PlaywrightError as e:
        fails.append(f"{tag} could not be checked ({first_line(e)})")
    fails += [f"{tag} {e}" for e in errors]
    ctx.close()
def png_pixels(data):
    """Decodes an 8-bit RGB or RGBA PNG (what Playwright's screenshots are) into (width, height, rows of (r, g, b))."""
    import struct
    import zlib
    pos, idat = 8, b""
    while pos < len(data):
        n, kind = struct.unpack(">I4s", data[pos:pos + 8])
        chunk = data[pos + 8:pos + 8 + n]
        if kind == b"IHDR":
            w, h, depth, colour = struct.unpack(">IIBB", chunk[:10])
        elif kind == b"IDAT":
            idat += chunk
        pos += 12 + n
    assert depth == 8 and colour in (2, 6), f"unexpected PNG: depth {depth}, colour type {colour}"
    bpp = 3 if colour == 2 else 4
    raw, stride, rows, prev = zlib.decompress(idat), w * bpp, [], bytearray(w * bpp)
    for y in range(h):
        f, line = raw[y * (stride + 1)], bytearray(raw[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        for i in range(stride):
            a = line[i - bpp] if i >= bpp else 0
            b, c = prev[i], prev[i - bpp] if i >= bpp else 0
            if f == 1:
                line[i] = (line[i] + a) & 255
            elif f == 2:
                line[i] = (line[i] + b) & 255
            elif f == 3:
                line[i] = (line[i] + (a + b) // 2) & 255
            elif f == 4:
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                line[i] = (line[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        rows.append([tuple(line[x * bpp:x * bpp + 3]) for x in range(w)])
        prev = line
    return w, h, rows


def plus_offset(page, sel):
    """The plus's ink centre minus the first capital's ink centre, in device pixels (+ is low; #169, #175).
    Measured on the rendered pixels: the white ink inside the blue button, split into runs of columns,
    the first run being the plus and the second the label's first letter (A in both languages). Each run's
    top and bottom edges count anti-aliased rows by how much ink they hold, so the result is sub-pixel."""
    w, h, px = png_pixels(page.locator(sel).screenshot())
    x0, x1, y0, y1 = h // 4, w - h // 4, int(h * .15), int(h * .85)   # keep clear of the rounded ends
    bg = px[y0][x0][1]                                                 # the button's blue, green channel
    cover = lambda x, y: max(0.0, min(1.0, (px[y][x][1] - bg) / (255 - bg)))
    cols = [x for x in range(x0, x1) if any(cover(x, y) > .1 for y in range(y0, y1))]
    runs, start = [], cols[0] if cols else None
    for a, b in zip(cols, cols[1:] + [None]):
        if b is None or b > a + 1:
            runs.append((start, a))
            start = b
    if len(runs) < 2:
        return None                                                     # no plus and letter to compare: the caller fails
    def centre(run):
        row = [max(cover(x, y) for x in range(run[0], run[1] + 1)) for y in range(y0, y1)]
        ys = [i for i, c in enumerate(row) if c > .1]
        top, bottom = ys[0] + 1 - row[ys[0]], ys[-1] + row[ys[-1]]
        return (top + bottom) / 2
    return centre(runs[0]) - centre(runs[1])


def label_baseline(page, btn):
    """Where a button's first letter sits on its line, in page px: the bottom edge of its ink, sub-pixel (#175).
    The first run of ink columns after the icon, if the button has one. Ink is measured against the button's own
    background and scaled by the strongest ink in it, so white, dark and red labels compare alike."""
    w, h, px = png_pixels(btn.screenshot())
    x0, x1, y0, y1 = h // 4, w - h // 4, int(h * .15), int(h * .85)
    bg = px[y0][x0]
    dist = lambda x, y: sum(abs(px[y][x][i] - bg[i]) for i in range(3))
    full = max(dist(x, y) for x in range(x0, x1) for y in range(y0, y1)) or 1
    cover = lambda x, y: min(1.0, dist(x, y) / full)
    cols = [x for x in range(x0, x1) if any(cover(x, y) > .1 for y in range(y0, y1))]
    runs, start = [], cols[0] if cols else None
    for a, b in zip(cols, cols[1:] + [None]):
        if b is None or b > a + 1:
            runs.append((start, a))
            start = b
    first = 1 if btn.locator(".ico").count() else 0
    if len(runs) <= first:
        return None                                                     # no label ink found: the caller fails
    run = runs[first]
    row = [max(cover(x, y) for x in range(run[0], run[1] + 1)) for y in range(y0, y1)]
    last = max(i for i, c in enumerate(row) if c > .1)
    return btn.bounding_box()["y"] + y0 + last + row[last]


def check_row_baselines(page, sel, tag, fails):
    """Buttons side by side in a row put their labels on the same line (#175): Add bills is neither higher nor lower
    than the buttons next to it. Buttons that wrapped onto another line are compared only with their own line."""
    lines = {}
    for btn in page.locator(f"{sel} .btn").all():
        label, base = btn.inner_text().strip(), label_baseline(page, btn)
        if base is None:
            fails.append(f"{tag} no label ink found on the {label!r} button")
            return
        lines.setdefault(round(btn.bounding_box()["y"]), []).append((label, base))
    for found in lines.values():
        if len(found) > 1 and max(b for _, b in found) - min(b for _, b in found) > 0.5:
            fails.append(f"{tag} button labels in a row don't sit on one line: " + ", ".join(f"{l} {b - found[0][1]:+.2f} px" for l, b in found))


def check_plus_centred(page, sel, tag, fails):
    off = plus_offset(page, sel)
    if off is None:
        fails.append(f"{tag} the plus or the label on Add bills has no ink to measure (#175)")
    elif abs(off) > PLUS_TOLERANCE:
        fails.append(f"{tag} the plus on Add bills sits {off:+.1f} device px off the centre of its label's capitals (#175)")


PLUS_ZOOMS = (1, 1.25, 1.5, 1.75, 2, 3, 5)   # browser zoom, 100 % to 500 % (#175)
PLUS_TOLERANCE = 0.7   # CSS px: the plus and the letters each round to a screen pixel, so up to about half of one either way


HOLIDAY_DATES = [   # (visitor's local time in Puerto Rico, tree logo expected): the edges of the window (#190)
    ("2026-11-30T23:59:00-04:00", False),
    ("2026-12-01T00:01:00-04:00", True),
    ("2027-01-31T23:59:00-04:00", True),
    ("2027-02-01T00:01:00-04:00", False),
]


def check_holiday_logo(browser, args, base, fails):
    """Christmas logo (#190): the header shows the mark with a tree from December 1 to January 31 by the visitor's own
    date, and the regular mark the rest of the year. Same link, same name for assistive tech; nothing else changes.
    In the window the phone header still fits on one line at 390 and 320 px, with the site name (#213)."""
    for when, holiday in HOLIDAY_DATES:
        for width, height in ((1280, 900), (390, 844)):
            errors = []
            tag = f"[holiday logo {when[:10]} {width}px]"
            ctx = None
            try:
                ctx, page = open_page(browser, args, errors, viewport={"width": width, "height": height}, timezone_id="America/Puerto_Rico")
                page.clock.set_fixed_time(when)
                page.goto(base)
                page.wait_for_selector(".brand[aria-label]", state="attached")
                shown = page.evaluate("""() => ['.brand-mark', '.brand-holiday'].map(s => {
                    const e = document.querySelector('.brand ' + s); return !!(e && e.getClientRects().length); })""")
                if shown != [not holiday, holiday]:
                    fails.append(f"{tag} shows {'the tree logo' if shown[1] else 'the regular logo' if shown[0] else 'no logo'}, expected {'the tree logo' if holiday else 'the regular logo'}")
                if page.evaluate("isHolidaySeason()") != holiday:
                    fails.append(f"{tag} isHolidaySeason() is {not holiday}")
                if holiday:
                    box = page.evaluate("(() => { const b = document.querySelector('.brand .brand-holiday').getBoundingClientRect(); return [b.width, b.height]; })()")
                    if abs(box[1] - 30) > 0.5 or not 39 <= box[0] <= 42:
                        fails.append(f"{tag} the tree logo is {box[0]:.1f}×{box[1]:.1f} px, expected about 40×30")
                # the logo stays one link with the same name, in both languages
                for lang in ("en", "es"):
                    page.evaluate(f"setLang('{lang}')")
                    page.wait_for_timeout(50)
                    label = page.get_attribute(".brand", "aria-label")
                    if label != page.evaluate("t('shell.homeLink')") or page.get_attribute(".brand", "href") != "#/home":
                        fails.append(f"{tag} [{lang}] the logo link reads {label!r}")
                    if page.locator(".brand svg[aria-hidden=true]").count() != 2:
                        fails.append(f"{tag} [{lang}] a logo drawing is not hidden from assistive tech")
                page.evaluate("setLang('en')")
                if holiday and width == 390:
                    # phones with the example bills loaded: one line, with the site name and every button inside the screen
                    page.click("[data-action=samples]", timeout=10000)
                    page.wait_for_function("n => State.bills.length === n", arg=len(BILLS), timeout=10000)
                    for w in (390, 320):
                        page.set_viewport_size({"width": w, "height": height})
                        for lang in ("en", "es"):
                            page.evaluate(f"setLang('{lang}')")
                            page.wait_for_timeout(100)
                            tall = page.evaluate("document.querySelector('.header').getBoundingClientRect().height")
                            name = page.is_visible(".wordmark")
                            right = page.evaluate("Math.max(...['.brand', '#gear-btn'].map(s => document.querySelector(s).getBoundingClientRect().right))")
                            overlap = page.evaluate("document.querySelector('.wordmark').getBoundingClientRect().right > document.querySelector('#level-btn').getBoundingClientRect().left")
                            if tall > 60 or not name or overlap or right > w or not page.is_visible(".brand .brand-holiday"):
                                fails.append(f"{tag} [{w} px {lang}] header {tall:.0f} px tall, site name shown: {name}, overlapping: {overlap}, right edge {right:.0f}, tree logo shown: {page.is_visible('.brand .brand-holiday')}")
                            if page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
                                fails.append(f"{tag} [{w} px {lang}] the page scrolls sideways")
                    page.evaluate("setLang('en')")
            except PlaywrightError as e:
                fails.append(f"{tag} {first_line(e)}")
            finally:
                if ctx:
                    ctx.close()
            fails += [f"{tag} {e}" for e in errors]
    # every month: December and January only
    ctx, page = open_page(browser, args, [], viewport={"width": 1280, "height": 900})
    try:
        page.goto(base)
        got = page.evaluate("[...Array(12).keys()].map(m => isHolidaySeason(new Date(2026, m, 15)))")
        if got != [m in (0, 11) for m in range(12)]:
            fails.append(f"[holiday logo] isHolidaySeason by month is {got}, expected January and December only")
    finally:
        ctx.close()


def check_phone_bar(browser, args, base, fails):
    """Phones (#213): the page tabs sit in a bar at the bottom of the screen and the header keeps the site name. At 390, 360
    and 320 px, in English and Spanish: one header row (logo and name, Explain, Add bills, gear, in that order) with no data
    tag; a bar with one item per tab, icon over a name that isn't cut, the current page's icon in the dark circle and
    marked for assistive tech; tapping an item changes page and leaves the header where it was; a strip under the header
    only while example bills are loaded, whose link opens the file picker; Settings, Latest changes and the privacy pages
    keep the bar with no item marked (Settings' gear is dark), with the privacy pages' bottom sheet opening just above it
    and out of sight when shut; the review page and the bill editor hide it; the footer clears the bar. At desktop width there is no
    bar or strip and the tabs stay in the header. Nothing scrolls sideways."""
    errors = []
    BAR = """() => {
      const bar = document.querySelector('#bottom-bar');
      const shown = !!bar.getClientRects().length;
      const items = [...bar.querySelectorAll('.bar-tab')].map(a => {
        const n = a.querySelector('.bar-name'), i = a.querySelector('.bar-ico');
        return { href: a.getAttribute('href'), name: n.textContent, cut: n.scrollWidth > n.clientWidth + 1,
                 current: a.getAttribute('aria-current'), fill: getComputedStyle(i).backgroundColor, ico: !!i.querySelector('svg.ico') };
      });
      return { shown, top: shown ? bar.getBoundingClientRect().top : null, items };
    }"""
    ORDER = """['.brand', '#level-btn', '#controls [data-action=import]', '#gear-btn'].map(s => { const e = document.querySelector(s);
      return e && e.getClientRects().length ? Math.round(e.getBoundingClientRect().left) : null; })"""
    INK = "rgb(19, 32, 45)"
    for width in (390, 360, 320, 1280):
        ctx, page = open_page(browser, args, errors, viewport={"width": width, "height": 844})
        page.goto(base)
        page.evaluate("localStorage.clear(); indexedDB.deleteDatabase('utility_bills_db')")
        page.reload()
        page.click("[data-action=samples]", timeout=10000)
        page.wait_for_function("n => State.bills.length === n", arg=len(BILLS), timeout=10000)
        phone = width <= 760
        tabs = page.evaluate("TAB_ORDER.filter(id => Views[id] && Views[id].tab)")
        for lang in ("en", "es"):
            page.evaluate(f"setLang('{lang}')")
            page.goto(f"{base}#/home")
            page.wait_for_timeout(250)
            tag = f"[phone bar {width} px {lang}]"
            bar = page.evaluate(BAR)
            strip = page.is_visible("#data-strip")
            if not phone:
                if bar["shown"] or strip or not page.is_visible("#tabs") or not page.is_visible("#controls .data-tag"):
                    fails.append(f"{tag} desktop shows the bar ({bar['shown']}) or the strip ({strip}), or lost its tabs or tag")
                continue
            if page.evaluate("document.querySelector('.header').getBoundingClientRect().height") > 60 or not page.is_visible(".wordmark"):
                fails.append(f"{tag} the header is not one row with the site name")
            if page.is_visible("#tabs") or page.evaluate("[...document.querySelectorAll('.data-tag')].some(e => e.getClientRects().length)"):
                fails.append(f"{tag} the header still shows the tabs or a data tag")
            order = page.evaluate(ORDER)
            if None in order or order != sorted(order):
                fails.append(f"{tag} the header is not logo, Explain, Add bills, gear: {order}")
            names = [page.evaluate(f"t('tab.{i}')") for i in tabs]
            if not bar["shown"] or [b["href"] for b in bar["items"]] != [f"#/{i}" for i in tabs] or [b["name"] for b in bar["items"]] != names:
                fails.append(f"{tag} the bar is {bar}, expected {names}")
            for b in bar["items"]:
                if b["cut"] or not b["ico"]:
                    fails.append(f"{tag} the bar's {b['name']!r} is cut off or has no icon")
                if (b["current"] == "page") != (b["href"] == "#/home") or (b["fill"] == INK) != (b["href"] == "#/home"):
                    fails.append(f"{tag} the bar marks the wrong page: {b}")
            # tapping an item changes page; the header doesn't move
            before = page.evaluate(HEADER_BOXES)
            page.click("#bottom-bar a[href='#/consumption']")
            page.wait_for_timeout(250)
            bar = page.evaluate(BAR)
            cur = [b["href"] for b in bar["items"] if b["current"] == "page"]
            if page.evaluate("State.view") != "consumption" or cur != ["#/consumption"]:
                fails.append(f"{tag} tapping Consumption shows {page.evaluate('State.view')} with {cur} marked")
            if page.evaluate(HEADER_BOXES) != before:
                fails.append(f"{tag} the header moved when the page changed")
            # the strip: example bills only, its link opens the file picker
            want = {"en": "Example bills Add yours", "es": "Facturas de ejemplo Añade las tuyas"}[lang]
            got = " ".join(page.inner_text("#data-strip").split()) if strip else None
            if got != want:
                fails.append(f"{tag} the examples strip reads {got!r}, expected {want!r}")
            with page.expect_file_chooser(timeout=3000):
                page.click("#data-strip [data-action=import]")
            # the footer clears the bar
            page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
            page.wait_for_timeout(100)
            foot = page.evaluate("document.querySelector('#footer').getBoundingClientRect().bottom")
            if foot > page.evaluate(BAR)["top"] + 0.5:
                fails.append(f"{tag} the footer ends under the bar ({foot:.0f} > {page.evaluate(BAR)['top']:.0f})")
            # pages that aren't tabs: Settings, Latest changes and the privacy pages keep the bar with nothing marked; the
            # review page and the bill editor, each with its own pinned Save bar, have none
            for view, shown in (("settings", True), ("changes", True), ("bill-preview", True), ("privacy-use", True),
                                ("privacy-stored", True), ("edit", False), ("import", False)):
                if view not in page.evaluate("Object.keys(Views)"):
                    continue
                page.goto(f"{base}#/{view}")
                page.wait_for_timeout(250)
                bar = page.evaluate(BAR)
                if bar["shown"] != shown or any(b["current"] for b in bar["items"]):
                    fails.append(f"{tag} on {view} the bar is {'shown' if bar['shown'] else 'hidden'} with {[b['href'] for b in bar['items'] if b['current']]} marked")
                if view == "settings" and page.evaluate("getComputedStyle(document.querySelector('#gear-btn')).backgroundColor") != INK:
                    fails.append(f"{tag} the gear is not dark on Settings")
                if view == "import" and page.is_visible("#data-strip"):
                    fails.append(f"{tag} the examples strip shows on the review page")
                # the privacy pages' bottom sheet opens just above the bar, and shut it is out of sight (not over the bar)
                sheet = {"bill-preview": ("#bp-panel", "#bp-paper .bp-badge[data-field='reading']", "#bp-panel [data-action='sheet-close']"),
                         "privacy-stored": ("#ps-panel", "#ps-draw-phone .ps-hit[data-piece='3']", "#ps-panel .ps-close")}.get(view)
                if sheet:
                    box = f"(() => {{ const r = document.querySelector('{sheet[0]}').getBoundingClientRect(); return [r.top, r.bottom]; }})()"
                    page.click(sheet[1])
                    page.wait_for_timeout(350)
                    top, bottom = page.evaluate(box)
                    if abs(bottom - bar["top"]) > 1.5:
                        fails.append(f"{tag} on {view} the open sheet ends at {bottom:.0f}, not on the bar's top edge ({bar['top']:.0f})")
                    page.click(sheet[2])
                    page.wait_for_timeout(350)
                    top, _ = page.evaluate(box)
                    if top < page.evaluate("window.innerHeight") - 0.5:
                        fails.append(f"{tag} on {view} the shut sheet still shows from {top:.0f} px (covers the bar)")
            if page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
                fails.append(f"{tag} the page scrolls sideways")
        if phone:
            # five pages (Costs and Fuel Check, once on master): every name still whole, in both languages
            page.goto(f"{base}#/home")   # the page checks above end on the review page, which has no bar
            page.wait_for_timeout(200)
            page.evaluate("() => { for (const id of ['costs', 'fuel']) if (!Views[id]) registerView(id, { render: () => '' }); }")
            for lang in ("en", "es"):
                page.evaluate(f"setLang('{lang}'); UI.renderHeader()")
                cut = [b["name"] for b in page.evaluate(BAR)["items"] if b["cut"]]
                if len(page.evaluate(BAR)["items"]) != 5 or cut:
                    fails.append(f"[phone bar {width} px {lang}] with five pages, names cut off: {cut}")
            # the person's own bills: no strip
            page.evaluate("State.source = 'user'; UI.renderHeader()")
            if page.is_visible("#data-strip"):
                fails.append(f"[phone bar {width} px] the examples strip shows with the person's own bills")
        ctx.close()
    fails += [f"[phone bar] {e}" for e in errors]


# Tab and home-screen icons (#227): what index.html links, and the colours the tab icon draws in light and dark browsers.
ICONS = {"icon": ("icons/icon.svg", "image/svg+xml"), "icon ico": ("favicon.ico", None), "apple-touch-icon": ("icons/apple-touch-icon.png", None)}
ICON_FACE = {"light": (0x13, 0x20, 0x2D), "dark": (0xFF, 0xFF, 0xFF)}   # --ink face in light browsers, white in dark ones
ICON_NEEDLE = {"light": (0xFF, 0xFF, 0xFF), "dark": (0x13, 0x20, 0x2D)}
ICON_RING = ICON_NEEDLE   # the thin ring round the face is the face's opposite colour, like the needle


def check_icons(browser, args, base, fails):
    """The page links the logo mark as its tab icon (SVG, then .ico) and home-screen icon; each loads, the .ico holds
    16, 32 and 48 px, the PNG is 180 px square, and the SVG swaps face, needle and the ring round the face on a dark
    browser (#227). The SVG is drawn on a mid-grey page, so a ring in either colour shows against it."""
    root = base.rsplit("/", 1)[0]
    errors = []
    ctx, page = open_page(browser, args, errors, viewport={"width": 320, "height": 320})
    try:
        page.goto(base)
        links = page.evaluate("""[...document.querySelectorAll('link[rel=icon], link[rel=apple-touch-icon]')].map(l =>
            [l.rel, l.getAttribute('href'), l.getAttribute('type'), l.getAttribute('sizes')])""")
        got = [(rel, href) for rel, href, _, _ in links]
        want = [("icon", ICONS["icon"][0]), ("icon", ICONS["icon ico"][0]), ("apple-touch-icon", ICONS["apple-touch-icon"][0])]
        if got != want:
            fails.append(f"[icons] index.html links {got}, expected {want}")
        if links and links[0][2] != "image/svg+xml":
            fails.append(f"[icons] the SVG icon link has type {links[0][2]!r}, expected image/svg+xml")
        for href in [w[1] for w in want]:
            r = page.request.get(f"{root}/{href}")
            if r.status != 200:
                fails.append(f"[icons] {href} returns {r.status}")
        ico = (ROOT / "favicon.ico").read_bytes()
        count = int.from_bytes(ico[4:6], "little")
        sizes = sorted((ico[6 + 16 * i] or 256) for i in range(count))
        if ico[:4] != b"\x00\x00\x01\x00" or sizes != [16, 32, 48]:
            fails.append(f"[icons] favicon.ico holds sizes {sizes}, expected [16, 32, 48]")
        png = (ROOT / ICONS["apple-touch-icon"][0]).read_bytes()
        wh = (int.from_bytes(png[16:20], "big"), int.from_bytes(png[20:24], "big"))
        if wh != (180, 180):
            fails.append(f"[icons] apple-touch-icon.png is {wh}, expected (180, 180)")
        # the SVG drawn at 320 px on a grey page in each colour scheme: a face pixel below the needle, the needle's hub,
        # and the ring at the top edge (radius 15 of 16)
        for scheme in ("light", "dark"):
            page.emulate_media(color_scheme=scheme)
            page.goto(base)
            page.wait_for_function("State.loaded")   # the app's own first render is done before the page is replaced
            page.set_content(f'<style>html,body{{margin:0;background:#808080}}img{{display:block}}</style>'
                             f'<img src="{root}/{ICONS["icon"][0]}" width="320" height="320">')
            page.wait_for_function("document.images[0].complete && document.images[0].naturalWidth > 0")
            w, _, px = png_pixels(page.screenshot())
            face, hub, ring = px[int(w * 0.85)][w // 2], px[int(w * 17 / 32)][w // 2], px[int(w / 32)][w // 2]
            for what, have, expect in (("face", face, ICON_FACE[scheme]), ("needle", hub, ICON_NEEDLE[scheme]),
                                       ("ring", ring, ICON_RING[scheme])):
                if any(abs(a - b) > 8 for a, b in zip(have[:3], expect)):
                    fails.append(f"[icons] {scheme} browser: the tab icon's {what} is {have[:3]}, expected {expect}")
    except PlaywrightError as e:
        fails.append(f"[icons] {first_line(e)}")
    finally:
        ctx.close()
    fails += [f"[icons] {err}" for err in errors]


def check_phone_compact(browser, args, base, fails):
    """Phones use less room above the first chart (#208). At 390 and 360 px, in English and Spanish, Explain off and
    on: a page's tiles are one card, each label and number on one line (the number never wraps); Home's flags are one
    block; Total due puts its amount under the date; the bill card shows kWh a day and ¢ per kWh in two columns; next
    to a number, "kWh/day" with Explain off and "kWh a day" with it on. At desktop width the tiles stay in a row and the
    flags apart. Nothing scrolls sideways."""
    errors = []
    LAYOUT = """() => {
      const r = e => e.getBoundingClientRect();
      const out = {};
      const tiles = document.querySelector('main .tiles');
      if (tiles) {
        const cs = getComputedStyle(tiles);
        out.tiles = { gap: cs.rowGap, border: cs.borderTopWidth, rows: [...tiles.querySelectorAll('.tile')].map(t => {
          const l = r(t.querySelector('.tile-label')), v = r(t.querySelector('.tile-value'));
          const fs = parseFloat(getComputedStyle(t.querySelector('.tile-value')).fontSize);
          return { label: t.querySelector('.tile-label').textContent, sameLine: v.top < l.bottom && l.top < v.bottom,
                   oneLine: v.height < fs * 1.7, top: r(t).top, unit: (t.querySelector('.unit') || {}).textContent || '' };
        }) };
      }
      const flags = [...document.querySelectorAll('main .flags .flag')].map(f => r(f));
      out.flagGaps = flags.slice(1).map((f, i) => Math.round(f.top - flags[i].bottom));
      const side = document.querySelector('main .hero-side');
      if (side) out.side = { display: getComputedStyle(side).display, tops: [...side.children].map(c => Math.round(r(c).top)),
                             units: [...side.querySelectorAll('.muted')].map(m => m.textContent) };
      const card = document.querySelector('main .total-card');
      if (card) out.total = { eyebrowBottom: r(card.querySelector('.eyebrow')).bottom, figTop: r(card.querySelector('.total-fig')).top };
      out.sideways = document.documentElement.scrollWidth > window.innerWidth + 1;
      return out;
    }"""
    for width in (390, 360, 1280):
        ctx, page = open_page(browser, args, errors, viewport={"width": width, "height": 844})
        page.goto(base)
        page.evaluate("localStorage.clear(); indexedDB.deleteDatabase('utility_bills_db')")
        page.reload()
        page.click("[data-action=samples]", timeout=10000)
        page.wait_for_function("n => State.bills.length === n", arg=len(BILLS), timeout=10000)
        phone = width < 520
        for lang in ("en", "es"):
            for level in ("simple", "detailed"):
                page.evaluate(f"setLang('{lang}'); setDetailLevel('{level}')")
                short, full = ("kWh/day", "kWh a day") if lang == "en" else ("kWh/día", "kWh al día")
                for view in ("home", "consumption", "readings"):
                    page.goto(f"{base}#/{view}")
                    page.wait_for_timeout(300)
                    tag = f"[compact {width}px {lang} {level} {view}]"
                    got = page.evaluate(LAYOUT)
                    if got["sideways"]:
                        fails.append(f"{tag} page scrolls sideways")
                    t = got.get("tiles")
                    if t:
                        rows = t["rows"]
                        if phone:
                            if t["gap"] != "0px" or t["border"] in ("0px", ""):
                                fails.append(f"{tag} tiles are not one card (gap {t['gap']}, border {t['border']})")
                            for row in rows:
                                if not row["sameLine"] or not row["oneLine"]:
                                    fails.append(f"{tag} tile {row['label']!r}: label and number not on one line")
                        elif len({round(row['top']) for row in rows[:4]}) != 1:
                            fails.append(f"{tag} desktop tiles are not in one row")
                        if view == "consumption":
                            units = [row["unit"] for row in rows if "day" in row["unit"] or "día" in row["unit"]]
                            want = full if level == "detailed" else short
                            if not units or any(u != want for u in units):
                                fails.append(f"{tag} per-day units {units}, expected {want!r}")
                    gaps = got["flagGaps"]
                    if gaps and phone and any(abs(g) > 1 for g in gaps):
                        fails.append(f"{tag} flags are not one block (gaps {gaps})")
                    if gaps and not phone and all(abs(g) <= 1 for g in gaps) and level == "detailed":
                        fails.append(f"{tag} desktop flags lost their gaps")
                    side = got.get("side")
                    if side:
                        if side["units"][:1] != [short]:
                            fails.append(f"{tag} bill card unit {side['units'][:1]}, expected {short!r}")
                        if phone and (side["display"] != "grid" or len(set(side["tops"])) != 1):
                            fails.append(f"{tag} bill card's kWh a day and ¢ per kWh are not side by side ({side})")
                    tot = got.get("total")
                    if tot and phone and tot["figTop"] < tot["eyebrowBottom"] - 1:
                        fails.append(f"{tag} Total due's amount is not under its date")
        ctx.close()
    fails += [f"[compact] {e}" for e in errors]


def check_plus_zoom(browser, args, base, fails):
    """The plus on Add bills, on the welcome card and in Settings, at browser zoom from 100 % to 500 %, in English and
    Spanish, at desktop and phone width (#175): its ink centred on the label's capitals within PLUS_TOLERANCE.
    Zoom is CSS `zoom` on a 1x page, which rounds to screen pixels the way browser zoom does (device-scale emulation
    keeps rounding to the 100 % grid). The plus sits in the label's line (.btn-label), so where each language and
    width puts the button doesn't matter; checking both is what catches it if that ever changes."""
    errors = []
    for z in PLUS_ZOOMS:
        for lang in ("en", "es"):
            for width in (1280, 390):
                tag = f"[zoom {z:g}× {lang} {width}px"
                ctx = None
                try:
                    ctx, page = open_page(browser, args, errors, viewport={"width": int(width * z), "height": int(900 * z)},
                                          locale="es-PR" if lang == "es" else "en-US")
                    page.goto(f"{base}#/home")
                    page.wait_for_selector("main .empty [data-action=import] .ico")
                    page.evaluate(f"setLang('{lang}')")
                    page.wait_for_selector("main .empty [data-action=import] .ico")
                    zoom = f"document.documentElement.style.zoom = '{z}'"
                    page.evaluate(zoom)
                    page.wait_for_timeout(150)
                    offs = [("welcome", plus_offset(page, "main .empty [data-action=import]"))]
                    page.evaluate("document.documentElement.style.zoom = ''")
                    page.click("main .empty [data-action=samples]")
                    page.wait_for_selector(".data-tag", state="attached")
                    page.goto(f"{base}#/settings")
                    page.wait_for_selector(".set-card [data-action=import] .ico")
                    page.evaluate("$('#toast').hidden = true")   # the "example bills loaded" toast can cover the button
                    page.evaluate(zoom)
                    page.wait_for_timeout(150)
                    offs.append(("settings", plus_offset(page, ".set-card [data-action=import]")))
                except PlaywrightError as e:
                    fails.append(f"{tag}] the plus on Add bills could not be checked ({first_line(e)})")
                    continue
                finally:
                    if ctx:
                        ctx.close()
                for where, off in offs:
                    if off is None:
                        fails.append(f"{tag} {where}] the plus or the label on Add bills has no ink to measure (#175)")
                    elif abs(off / z) > PLUS_TOLERANCE:
                        fails.append(f"{tag} {where}] the plus on Add bills sits {off / z:+.2f} px off the centre of its label's capitals (#175)")
    fails.extend(f"[plus zoom] {e}" for e in errors)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chrome", help="path to a Chrome/Chromium binary (default: Playwright's)")
    ap.add_argument("--chartjs", help="local chart.umd.min.js to serve for the CDN URL")
    ap.add_argument("--pdfjs", help="local directory with pdf.min.js and pdf.worker.min.js to serve for the CDN URLs")
    ap.add_argument("--shots", help="directory for screenshots")
    args = ap.parse_args()

    httpd = serve()
    base = f"http://127.0.0.1:{httpd.server_address[1]}/index.html"
    fails = []
    shots = pathlib.Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    tmpdir = tempfile.mkdtemp(prefix="energiapr-check-")
    pdf_path = make_test_pdf(tmpdir)
    no_page4_path = make_no_page4_pdf(tmpdir)

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome) if args.chrome else p.chromium.launch()
        for width, height, size in [(1280, 900, "desktop"), (390, 844, "phone")]:
            errors = []
            ctx, page = open_page(browser, args, errors, viewport={"width": width, "height": height})

            page.goto(base)
            page.evaluate("localStorage.clear(); indexedDB.deleteDatabase('utility_bills_db')")
            page.reload()
            try:
                page.click("[data-action=samples]", timeout=10000)     # waits for the empty page's button
                page.wait_for_function("n => State.bills.length === n", arg=len(BILLS), timeout=10000)
            except PlaywrightError as e:
                fails.append(f"[{size}] the sample bills did not load ({first_line(e)})")
                fails += [f"[{size}] {err}" for err in errors]
                ctx.close()
                continue
            registered = page.evaluate("Object.keys(Views)")
            if size == "desktop":
                check_bills_kept_wording(page, fails)
            charts = page.evaluate("typeof Chart") == "function"
            if not charts:
                fails.append(f"[{size}] Chart.js did not load")
            if charts and size == "desktop":
                hover_test_chart(page, f"[{size}]", fails)
                check_swatch_rules(page, f"[{size}]", fails)

            for lang in ["en", "es"]:
                for level in ["simple", "detailed"]:
                    page.evaluate(f"setLang('{lang}'); setDetailLevel('{level}')")
                    for view in [v for v in VIEWS if v in registered] or ["shell"]:
                        page.goto(base if view == "shell" else f"{base}#/{view}")
                        page.wait_for_timeout(450)          # charts draw in setTimeout(…, 0) + animation
                        tag = f"[{size} {lang} {level} {view}]"
                        text = page.inner_text("main")
                        if not text.strip():
                            fails.append(f"{tag} empty page")
                        # every page with Detailed content follows the level; Settings and Latest changes (oneLevel) keep Simple (#128, #153),
                        # and the privacy pages (detailLocked) are always Detailed
                        want_level = "detailed" if page.evaluate("UI.levelLocked()") else level
                        if view not in ("settings", "changes") and f"level-{want_level}" not in (page.get_attribute("#main", "class") or "").split():
                            fails.append(f"{tag} the page does not use the {want_level} layout")
                        for bad in re.findall(r"\{\w+\}|\bNaN\b|\bundefined\b|\bnull\b|Infinity", text):
                            fails.append(f"{tag} shows {bad!r}")
                        for want in EXPECT.get(view, {}).get(lang, []):
                            if want not in text:
                                fails.append(f"{tag} missing {want!r}")
                        if page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
                            fails.append(f"{tag} page scrolls sideways")
                        shot = str(shots / f"{view}-{lang}-{level}-{size}.png") if shots else None
                        if charts:
                            check_page_charts(page, tag, fails, hover_them=size == "desktop", shot=shot)
                        elif shot:
                            page.screenshot(path=shot, full_page=True)
                    # whose data is on screen: on desktop exactly one tag; on phones no tag, and the examples strip under the header (#213)
                    shown_tags = page.evaluate("[...document.querySelectorAll('.data-tag')].filter(e => e.getClientRects().length).length")
                    if shown_tags != (1 if size == "desktop" else 0):
                        fails.append(f"[{size} {lang} {level}] {shown_tags} data tags visible, expected {1 if size == 'desktop' else 0}")
                    if size == "desktop":
                        # the full label, the count in a tooltip that shows on hover and tap
                        label = page.evaluate(VISIBLE_TAG_LABEL)
                        if label != {"en": "Example bills", "es": "Facturas de ejemplo"}[lang]:
                            fails.append(f"[{size} {lang} {level}] the data tag reads {label!r}")
                        if level == "simple":
                            check_tag_tip(page, f"[{size} {lang}]", fails)
                        # data tag: "Example bills" with an orange ring (a border, no fill), the count on hover
                        tip = page.text_content(".data-tag.is-example .tag-tip") or ""
                        if str(len(BILLS)) not in tip:
                            fails.append(f"[{size} {lang} {level}] example tag tooltip is {tip!r}")
                    if size == "phone":   # check the examples strip on Home, whichever page the loop ended on
                        page.goto(f"{base}#/home")
                        page.wait_for_timeout(200)
                    ring_of = "#data-strip" if size == "phone" else VISIBLE_TAG
                    ring = page.evaluate("""() => { const d = %s.querySelector('.dot'), c = getComputedStyle(d);
                        return { border: c.borderTopWidth, fill: c.backgroundColor }; }""" % (f"document.querySelector('{ring_of}')" if size == "phone" else ring_of))
                    if ring["border"] == "0px" or ring["fill"] not in ("rgba(0, 0, 0, 0)", "transparent"):
                        fails.append(f"[{size} {lang} {level}] the example-bills marker is not a hollow ring ({ring})")
                    if page.locator("#lang-btn, #banner").count():
                        fails.append(f"[{size} {lang} {level}] language button or sample banner still in the shell")
                    # tabs: every tab has an icon; inactive tabs show their name, the active one only its icon (name for assistive tech)
                    for a in page.query_selector_all("#tabs .tab"):
                        has_ico = a.query_selector(".ico") is not None
                        active = "is-active" in (a.get_attribute("class") or "")
                        vis = a.query_selector(".tab-label")
                        if not has_ico or (active and vis) or (not active and not vis) or (active and not a.query_selector(".sr-only")):
                            fails.append(f"[{size} {lang} {level}] tab {a.get_attribute('href')} is not icon + name / icon only when active")
                    # Consumption's tab is a plug, and no tab draws the bulb: the bulb is Explain's alone (#200)
                    tab_paths = page.evaluate("""() => Object.fromEntries([...document.querySelectorAll('#tabs .tab')].map(a =>
                        [a.getAttribute('href'), [...a.querySelectorAll('.ico path')].map(p => p.getAttribute('d'))]))""")
                    bulb_paths = set(page.evaluate("[...document.querySelectorAll('#level-btn .ico path')].map(p => p.getAttribute('d'))"))
                    if "M6 7h12v3.5a6 6 0 0 1-12 0z" not in tab_paths.get("#/consumption", []):
                        fails.append(f"[{size} {lang} {level}] the Consumption tab's icon is not the plug")
                    for href, ds in tab_paths.items():
                        if any("A6 6 0 1 1 15.5 14.5" in d for d in ds) or bulb_paths & set(ds):
                            fails.append(f"[{size} {lang} {level}] tab {href} draws a light bulb, which only Explain uses")
                    if not any("a6.3 6.3" in d for d in bulb_paths):
                        fails.append(f"[{size} {lang} {level}] the Explain button lost its bulb")
                    # Explain and Add bills: round icon buttons, Explain first, the names in their labels (#155); Explain reflects the level
                    # (pressed, lit bulb), toggles it, stays white in both states, and switching it moves nothing else in the header
                    # (the loop ends on a page that may lock it: leave it first)
                    if page.evaluate("UI.levelLocked()"):
                        page.goto(f"{base}#/settings")
                        page.wait_for_timeout(150)
                    want = "true" if level == "detailed" else "false"
                    other = "simple" if level == "detailed" else "detailed"
                    names = {"en": ("Explain", "Add bills"), "es": ("Explicar", "Añadir facturas")}[lang]
                    labels = page.evaluate("['#level-btn', '#controls [data-action=import]'].map(s => { const b = document.querySelector(s); return [b.getAttribute('aria-label'), b.textContent.trim()]; })")
                    if labels != [[names[0], names[0]], [names[1], names[1]]]:
                        fails.append(f"[{size} {lang} {level}] the round buttons' labels are {labels}, expected {names} (label and tooltip)")
                    order = page.evaluate("[...document.querySelectorAll('#controls .actions .btn')].map(b => b.id || b.dataset.action)")
                    if order != ["level-btn", "import"]:
                        fails.append(f"[{size} {lang} {level}] header actions are {order}, expected Explain then Add bills")
                    if page.get_attribute("#level-btn", "aria-pressed") != want:
                        fails.append(f"[{size} {lang} {level}] Explain does not show {level}")
                    boxes = page.evaluate("['#controls [data-action=import]', '#level-btn'].map(s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.width, b.height]; })")
                    if abs(boxes[0][1] - boxes[1][1]) > 0.5 or any(abs(w - h) > 0.5 for w, h in boxes):
                        fails.append(f"[{size} {lang} {level}] the round buttons are not equal circles: Add bills {boxes[0]}, Explain {boxes[1]}")
                    glass = page.evaluate("getComputedStyle(document.querySelector('#level-btn .glass')).fill")
                    if (glass == "rgb(255, 255, 255)") != (level == "simple"):
                        fails.append(f"[{size} {lang} {level}] the Explain bulb is {'lit' if level == 'simple' else 'off'} (fill {glass})")
                    if page.evaluate("getComputedStyle(document.querySelector('#level-btn')).backgroundColor") != "rgb(255, 255, 255)":
                        fails.append(f"[{size} {lang} {level}] Explain is not white when {level}")
                    before_boxes = page.evaluate(HEADER_BOXES)
                    page.click("#level-btn")
                    if page.evaluate("State.detailLevel") != other or page.get_attribute("#level-btn", "aria-pressed") == want:
                        fails.append(f"[{size} {lang} {level}] Explain did not change the level to {other}")
                    if page.evaluate(HEADER_BOXES) != before_boxes:
                        fails.append(f"[{size} {lang} {level}] switching Explain moved something in the header: {before_boxes} → {page.evaluate(HEADER_BOXES)}")
                    page.click("#level-btn")
                    if page.evaluate("State.detailLevel") != level:
                        fails.append(f"[{size} {lang} {level}] Explain did not change back")
                    if size == "desktop" and level == "simple":
                        # the name shows in a tooltip on hover (phones have no hover: the label alone). Explain still has the focus
                        # its clicks gave it, which shows the tooltip too; blur it so this checks the pointer alone
                        page.evaluate("document.activeElement && document.activeElement.blur()")
                        for sel, name in (("#level-btn", names[0]), ("#controls [data-action=import]", names[1])):
                            page.hover(sel)
                            tip = page.evaluate(f"(() => {{ const t = document.querySelector('{sel} .tag-tip'); return t && t.getClientRects().length ? t.textContent : null; }})()")
                            if tip != name:
                                fails.append(f"[{size} {lang}] hovering {name} shows {tip!r}")
                            # Esc hides it until the pointer leaves (WCAG 1.4.13, like the data tag's count)
                            page.keyboard.press("Escape")
                            if page.evaluate(f"document.querySelector('{sel} .tag-tip').getClientRects().length"):
                                fails.append(f"[{size} {lang}] Esc did not hide the {name} tooltip")
                            page.mouse.move(5, page.viewport_size["height"] - 5)
                            page.hover(sel)
                            if not page.evaluate(f"document.querySelector('{sel} .tag-tip').getClientRects().length"):
                                fails.append(f"[{size} {lang}] the {name} tooltip stays hidden after the pointer left and came back")
                        page.mouse.move(5, page.viewport_size["height"] - 5)
                    if size == "phone":
                        # phones: one header row, logo and name · Explain · Add bills · gear, each a 44 px circle (#213)
                        if page.evaluate("document.querySelector('.header').getBoundingClientRect().height") > 60:
                            fails.append(f"[{size} {lang} {level}] the phone header wraps onto a second line")
                        if not page.is_visible(".wordmark"):
                            fails.append(f"[{size} {lang} {level}] the site name is hidden on the phone header")
                        sizes = page.evaluate("['#level-btn', '#controls [data-action=import]', '#gear-btn'].map(s => { const b = document.querySelector(s).getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; })")
                        if any(w < 44 or h < 44 for w, h in sizes):
                            fails.append(f"[{size} {lang} {level}] the phone header's buttons are smaller than 44 px: {sizes}")
                    # gear menu: Language (EN | ES, the current one pressed), Word guide, Settings; from the gear on phones too (#213)
                    if not page.is_hidden("#gear-menu"):
                        fails.append(f"[{size} {lang} {level}] the gear menu is open before the gear is clicked")
                    page.click("#gear-btn")
                    if page.is_hidden("#gear-menu") or page.get_attribute("#gear-btn", "aria-expanded") != "true":
                        fails.append(f"[{size} {lang} {level}] the gear menu did not open")
                    if size == "phone":
                        # a sheet across the header's width, every row and the EN | ES switch inside it
                        box = page.evaluate("""(() => { const m = document.querySelector('#gear-menu').getBoundingClientRect();
                          const out = [...document.querySelectorAll('#gear-menu .menu-row, #gear-menu .seg')].some(e => e.getBoundingClientRect().right > m.right + 0.5);
                          return [m.left, m.right, innerWidth, out]; })()""")
                        if box[0] < 0 or box[1] > box[2] or box[1] - box[0] < box[2] * 0.8 or box[3]:
                            fails.append(f"[{size} {lang} {level}] the gear menu is not a sheet across the screen with its rows inside ({box})")
                    rows = page.evaluate("[...document.querySelectorAll('#gear-menu .menu-label')].map(e => e.textContent.trim())")
                    if rows != {"en": ["Language", "Word guide", "Settings"], "es": ["Idioma", "Guía de palabras", "Configuración"]}[lang]:
                        fails.append(f"[{size} {lang} {level}] gear menu rows are {rows}")
                    if page.get_attribute(f'#gear-menu [data-lang="{lang}"]', "aria-pressed") != "true":
                        fails.append(f"[{size} {lang} {level}] the gear menu does not show {lang} as the language")
                    flip = "es" if lang == "en" else "en"
                    page.click(f'#gear-menu [data-lang="{flip}"]')
                    if page.evaluate("State.lang") != flip or page.get_attribute("html", "lang") != flip:
                        fails.append(f"[{size} {lang} {level}] the gear menu did not switch to {flip}")
                    if page.is_hidden("#gear-menu"):
                        fails.append(f"[{size} {lang} {level}] the gear menu closed on a language switch")
                    page.click(f'#gear-menu [data-lang="{lang}"]')
                    if page.evaluate("State.lang") != lang:
                        fails.append(f"[{size} {lang} {level}] the gear menu did not switch back to {lang}")
                    page.keyboard.press("Escape")
                    if not page.is_hidden("#gear-menu"):
                        fails.append(f"[{size} {lang} {level}] Esc did not close the gear menu")
                    page.click("#gear-btn")
                    page.mouse.click(5, 400)
                    if not page.is_hidden("#gear-menu"):
                        fails.append(f"[{size} {lang} {level}] a click outside did not close the gear menu")
                    page.click("#gear-btn")
                    # Word guide: opens from the menu (which closes), titled "Word guide"; a click inside keeps it, a click outside fades it out, Esc closes it
                    page.click("#defs-btn")
                    if page.is_hidden("#defs-panel"):
                        fails.append(f"[{size} {lang} {level}] the Word guide did not open")
                    if not page.is_hidden("#gear-menu"):
                        fails.append(f"[{size} {lang} {level}] the gear menu stayed open behind the Word guide")
                    if page.text_content("#defs-title").strip() != {"en": "Word guide", "es": "Guía de palabras"}[lang]:
                        fails.append(f"[{size} {lang} {level}] the Word guide is titled {page.text_content('#defs-title').strip()!r}")
                    page.click("#defs-panel .def dt >> nth=1")
                    if page.is_hidden("#defs-panel"):
                        fails.append(f"[{size} {lang} {level}] a click inside closed the Word guide")
                    page.mouse.click(5, page.viewport_size["height"] - 100 if size == "phone" else page.viewport_size["height"] - 20)   # above the phones' bottom bar
                    if page.evaluate("UI._panelOpen"):
                        fails.append(f"[{size} {lang} {level}] a click outside did not close the Word guide")
                    if page.evaluate("!document.querySelector('#defs-panel').classList.contains('is-closing')"):
                        fails.append(f"[{size} {lang} {level}] the Word guide did not fade out on a click outside")
                    page.wait_for_timeout(250)
                    if not page.is_hidden("#defs-panel"):
                        fails.append(f"[{size} {lang} {level}] the Word guide is still shown after the fade")
                    # the gear menu closed behind the Word guide; reopen it to reach the row again
                    page.click("#gear-btn")
                    page.click("#defs-btn")
                    page.keyboard.press("Escape")
                    page.wait_for_timeout(250)   # it fades out
                    if not page.is_hidden("#defs-panel"):
                        fails.append(f"[{size} {lang} {level}] Esc did not close the Word guide")
                    # Word guide search (#191): a magnifier by the title opens a field under it; the list filters as you type
                    # (term or text, ignoring case and accents), matches are marked, × clears, Esc clears then hides, closing resets it
                    w = f"[{size} {lang} {level}] Word guide search:"
                    page.click("#gear-btn")
                    page.click("#defs-btn")
                    all_rows = page.locator("#defs-list .def").count()
                    if page.is_hidden("#defs-search-btn") or page.is_visible("#defs-q"):
                        fails.append(f"{w} the magnifier is missing or the field shows before it is clicked")
                    if page.get_attribute("#defs-search-btn", "aria-label") != {"en": "Search", "es": "Buscar"}[lang]:
                        fails.append(f"{w} the magnifier is labelled {page.get_attribute('#defs-search-btn', 'aria-label')!r}")
                    # the magnifier and the × are plain icons: no circle at rest, a light grey one on hover (desktop)
                    bg = "(s) => getComputedStyle(document.querySelector(s)).backgroundColor"
                    for sel in ("#defs-search-btn", "#defs-close"):
                        if page.evaluate(bg, sel) not in ("rgba(0, 0, 0, 0)", "transparent"):
                            fails.append(f"{w} {sel} has a circle at rest ({page.evaluate(bg, sel)})")
                        if size == "desktop":
                            page.hover(sel)
                            if page.evaluate(bg, sel) != "rgb(242, 245, 247)":
                                fails.append(f"{w} {sel} is not light grey on hover ({page.evaluate(bg, sel)})")
                    if size == "desktop":
                        page.mouse.move(5, 5)
                    page.click("#defs-search-btn")
                    if page.is_hidden("#defs-q") or page.get_attribute("#defs-search-btn", "aria-pressed") != "true":
                        fails.append(f"{w} the field did not open")
                    if not page.evaluate("document.activeElement && document.activeElement.id === 'defs-q'"):
                        fails.append(f"{w} the cursor is not in the field")
                    if page.get_attribute("#defs-q", "placeholder") != {"en": "Search words", "es": "Buscar palabras"}[lang]:
                        fails.append(f"{w} the field's placeholder is {page.get_attribute('#defs-q', 'placeholder')!r}")
                    if page.evaluate("document.querySelector('#defs-title').getBoundingClientRect().bottom > document.querySelector('#defs-q').getBoundingClientRect().top"):
                        fails.append(f"{w} the field is not under the title")
                    fold = "s => Array.from(s, c => c.normalize('NFD')[0].toLowerCase()).join('')"
                    for q in ({"en": ["rider", "KWH"], "es": ["clausula", "KWH"]}[lang]):
                        page.fill("#defs-q", "")
                        page.type("#defs-q", q)
                        n = page.locator("#defs-list .def").count()
                        ok = page.evaluate(f"(q) => {{ const f = {fold}; return [...document.querySelectorAll('#defs-list .def')].every(d => f(d.textContent).includes(f(q))); }}", q)
                        marks = page.locator("#defs-list mark").count()
                        count = page.text_content("#defs-list .defs-count") if page.locator("#defs-list .defs-count").count() else ""
                        if not (0 < n < all_rows) or not ok or not marks or not count.startswith(str(n) + " "):
                            fails.append(f"{w} typing {q!r} shows {n} of {all_rows} terms, all matching: {ok}, {marks} marks, count {count!r}")
                    if not page.is_visible("#defs-clear"):
                        fails.append(f"{w} the field's × did not show with text in it")
                    page.click("#defs-clear")
                    if page.input_value("#defs-q") != "" or page.locator("#defs-list .def").count() != all_rows or page.is_hidden("#defs-q"):
                        fails.append(f"{w} the field's × did not clear the search and keep the field open")
                    page.type("#defs-q", "xyzq")
                    none = page.text_content("#defs-list .defs-none-title") if page.locator("#defs-list .defs-none-title").count() else ""
                    if none != {"en": "No words match “xyzq”", "es": "Ninguna palabra coincide con “xyzq”"}[lang]:
                        fails.append(f"{w} no matches reads {none!r}")
                    page.click("#defs-list [data-action=defs-clear]")
                    if not page.evaluate("UI._panelOpen") or page.input_value("#defs-q") != "" or page.locator("#defs-list .def").count() != all_rows:
                        fails.append(f"{w} Clear search did not clear the search inside an open Word guide")
                    page.type("#defs-q", "kwh")
                    page.keyboard.press("Escape")
                    if page.input_value("#defs-q") != "" or page.is_hidden("#defs-q") or not page.evaluate("UI._panelOpen"):
                        fails.append(f"{w} the first Esc did not just clear the text")
                    page.keyboard.press("Escape")
                    if page.is_visible("#defs-q") or not page.evaluate("UI._panelOpen") or page.get_attribute("#defs-search-btn", "aria-pressed") != "false":
                        fails.append(f"{w} the second Esc did not just hide the field")
                    page.click("#defs-search-btn")
                    page.type("#defs-q", "kwh")
                    page.click("#defs-search-btn")
                    if page.is_visible("#defs-q") or page.locator("#defs-list .def").count() != all_rows:
                        fails.append(f"{w} the magnifier did not hide the field and clear the search")
                    page.click("#defs-search-btn")
                    page.type("#defs-q", "kwh")
                    page.keyboard.press("Escape"); page.keyboard.press("Escape"); page.keyboard.press("Escape")
                    page.wait_for_timeout(250)
                    if not page.is_hidden("#defs-panel"):
                        fails.append(f"{w} the third Esc did not close the Word guide")
                    page.click("#gear-btn")
                    page.click("#defs-btn")
                    if page.is_visible("#defs-q") or page.locator("#defs-list .def").count() != all_rows:
                        fails.append(f"{w} reopening the Word guide did not start with no search")
                    page.keyboard.press("Escape")
                    page.wait_for_timeout(250)

            if page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
                fails.append(f"[{size}] page scrolls sideways after the header checks")
            # Settings has the same Explain button, and its Language control follows the gear menu
            if "settings" in registered:
                page.goto(f"{base}#/settings")
                page.wait_for_selector("#set-level-btn")
                if page.text_content(".set-card h3 >> nth=1").strip() not in ("Explain", "Explicar"):
                    fails.append(f"[{size}] the Settings card is titled {page.text_content('.set-card h3 >> nth=1').strip()!r}, not Explain")
                before = page.evaluate("State.detailLevel")
                on_off = {"simple": ("Turn on", "Activar"), "detailed": ("Turn off", "Desactivar")}[before]
                if page.text_content("#set-level-btn").strip() not in on_off:
                    fails.append(f"[{size}] the Settings Explain button reads {page.text_content('#set-level-btn').strip()!r}, not {on_off}")
                # its bulb shows what the click gives: lit for Turn on, dark for Turn off
                if page.get_attribute("#set-level-btn", "data-lit") != ("true" if before == "simple" else "false"):
                    fails.append(f"[{size}] the Settings Explain button's bulb does not match its label")
                top = page.evaluate("document.querySelector('.set-card').getBoundingClientRect().top + scrollY")   # page position: refocusing the switch may scroll
                page.click("#set-level-btn")
                if abs(page.evaluate("document.querySelector('.set-card').getBoundingClientRect().top + scrollY") - top) > 0.5:
                    fails.append(f"[{size}] Settings moves when Explain is switched (#128)")
                if page.evaluate("State.detailLevel") == before or page.get_attribute("#level-btn", "aria-pressed") != ("true" if before == "simple" else "false"):
                    fails.append(f"[{size}] the Settings Explain button does not change the header's")
                if page.text_content("#set-level-btn").strip() in on_off:
                    fails.append(f"[{size}] the Settings Explain button still reads {page.text_content('#set-level-btn').strip()!r} after the switch")
                page.click("#set-level-btn")
                page.evaluate("document.querySelector('#gear-menu [data-lang=\"es\"]').click()")
                if page.get_attribute('[data-set-lang="es"]', "aria-pressed") != "true":
                    fails.append(f"[{size}] Settings → Language does not follow the gear menu")
                page.click('[data-set-lang="en"]')
                if page.get_attribute('#gear-menu [data-lang="en"]', "aria-pressed") != "true":
                    fails.append(f"[{size}] the gear menu does not follow Settings → Language")
                # the language control is styled (a pill, not bare browser buttons)
                if page.evaluate("getComputedStyle(document.querySelector('.seg [aria-pressed=true]')).borderTopLeftRadius") in ("0px", ""):
                    fails.append(f"[{size}] the Settings language control has lost its styles")
                # Settings → Your data: Add bills is the blue button and comes first (#154); with the example bills
                # loaded there is no Load example bills (#171), so Erase data follows
                row = page.evaluate("[...document.querySelectorAll('.set-card .btn-row .btn')].map(b => [b.dataset.action, b.classList.contains('primary')])")
                if row[:2] != [["import", True], ["clear", False]]:
                    fails.append(f"[{size}] Settings → Your data buttons are {row}, expected Add bills (blue) then Erase data")
                check_plus_centred(page, ".set-card [data-action=import]", f"[{size} settings]", fails)
                check_row_baselines(page, ".set-card .btn-row", f"[{size} settings]", fails)
            # pull request number (#121, #144): footer and Settings → About show "Local · PR #N" (or, on a staging preview, "Staging · PR #N · abc1234") only while data-pr holds a number
            if "settings" in registered:
                check_pr_label(page, base, size, fails)
                check_about_code(page, base, size, fails)
            if "changes" in registered:
                check_whats_new(page, base, size, fails)
                check_scorecards(page, base, size, fails)
            if size == "desktop" and charts:
                check_consumption_timeline(page, base, fails)
            if charts:
                check_history_months(page, base, size, fails)
            # the user's own bills: green "Your bills" tag; Add bills stays the blue button and keeps its label (#154); nothing loaded: no tag
            page.evaluate("setLang('en'); UI.setBills(State.bills.slice(-3), 'user')")
            page.wait_for_selector(".data-tag.is-yours", state="attached")
            tip = page.text_content(".data-tag.is-yours .tag-tip") or ""
            label = page.get_attribute("#controls [data-action=import]", "aria-label")
            cls = page.get_attribute("#controls [data-action=import]", "class")
            if "3 bills" not in tip or label != "Add bills" or "primary" not in cls:
                fails.append(f"[{size}] own-bills header: tip {tip!r}, button {label!r} ({cls})")
            page.evaluate("UI.setBills([], null)")
            page.wait_for_selector(".data-tag", state="detached")
            label = page.get_attribute("#controls [data-action=import]", "aria-label")
            if label != "Add bills" or "primary" not in page.get_attribute("#controls [data-action=import]", "class"):
                fails.append(f"[{size}] empty header: button {label!r}")
            # the welcome card: Add bills is the blue button and comes first, Try with example bills white and second (#154)
            page.goto(f"{base}#/home")
            page.wait_for_selector("main .empty .btn-row .btn")
            first = page.evaluate("[...document.querySelectorAll('main .empty .btn-row .btn')].map(b => [b.dataset.action, b.classList.contains('primary')])")
            if first != [["import", True], ["samples", False]]:
                fails.append(f"[{size}] welcome card buttons are {first}, expected Add bills (blue) then Try with example bills")
            check_plus_centred(page, "main .empty [data-action=import]", f"[{size} welcome]", fails)
            if page.locator("#level-btn").count():
                fails.append(f"[{size}] empty header shows Explain with nothing to explain")
            if size == "phone":   # no tag, so the wordmark stays even on a small phone
                page.set_viewport_size({"width": 320, "height": height})
                if not page.is_visible(".wordmark"):
                    fails.append("[320 px] the wordmark is hidden with no bills loaded")
                page.set_viewport_size({"width": width, "height": height})
            page.evaluate("setLang('en'); setDetailLevel('simple')")
            if "import" in registered:
                check_pdf_import(page, base, fails, f"[{size} pdf]", pdf_path, shots)
                if page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
                    fails.append(f"[{size} pdf] review page scrolls sideways")

            if "bill-preview" in registered:
                check_bill_preview(page, base, fails, f"[{size} bill-preview]", size)
            if "privacy-use" in registered:
                check_privacy_use(page, base, fails, f"[{size} privacy-use]", size)
            if "privacy-stored" in registered:
                check_privacy_stored(page, base, fails, f"[{size} privacy-stored]", size)
            if size == "desktop" and "privacy-stored" in registered:
                check_privacy_nav(page, base, fails, "[desktop privacy-nav]")
            if "bill-preview" in registered:
                check_saved_now(page, base, size, fails)
            if size == "desktop":
                if "import" in registered:
                    check_pdf_no_history(page, base, fails, no_page4_path)
                check_import(page, base, fails)
                check_sample_pdfs(page, base, fails)
                if "import" in registered:
                    check_picker(page, base, fails)
            check_delete(page, base, fails, f"[{size} delete]")
            check_edit(page, base, fails, f"[{size} edit]", shots)

            missing = page.evaluate("Array.from(I18N.missing)")
            if missing:
                fails.append(f"[{size}] missing translations: {', '.join(sorted(missing))}")
            fails += [f"[{size}] {e}" for e in errors]
            ctx.close()
        # A touch screen (no hover): tapping the data tag shows the count; a tap elsewhere or Esc hides it. A tablet, since
        # phones show no tag (#213).
        errors = []
        ctx, page = open_page(browser, args, errors, viewport={"width": 820, "height": 1180}, has_touch=True, is_mobile=True)
        load_samples(page, base)
        page.goto(f"{base}#/home")
        page.wait_for_timeout(300)
        check_tag_tip(page, "[touch 820 px]", fails, touch=True)
        fails += [f"[touch] {e}" for e in errors]
        ctx.close()
        # One bill: Readings speaks of "your only bill" in one sentence, never "1 bills", and the latest-bill line
        # doesn't repeat it: hidden, or for an estimate only when to send a reading (EN and ES, Detailed)
        if "readings" in registered:
            errors = []
            ctx, page = open_page(browser, args, errors, viewport={"width": 1280, "height": 900})
            try:
                load_samples(page, base)
                page.evaluate("window._allBills = State.bills.slice()")
                # (kind, {lang: (sentence, what the latest-bill line must say or None for no line)})
                one_bill = (
                    ("actual", {"en": ("Your only bill so far was based on a real reading.", None),
                                "es": ("Tu única factura hasta ahora se basó en una lectura real.", None)}),
                    ("estimated", {"en": ("Your only bill so far was estimated instead of read.", "Send your own reading before "),
                                   "es": ("Tu única factura hasta ahora fue estimada en vez de leída.", "Envía tu propia lectura antes del ")}),
                    ("unknown", {"en": ("We could not read whether your only bill so far was a real reading or an estimate.", None),
                                 "es": ("No pudimos leer si tu única factura hasta ahora fue una lectura real o un estimado.", None)}),
                )
                for kind, wants in one_bill:
                    # no sample has an unreadable reading type, so that one is an actual sample with its type cleared
                    page.evaluate(f"""UI.setBills([(() => {{ const b = JSON.parse(JSON.stringify(_allBills.find(b => b.meter.readingType === '{'actual' if kind == 'unknown' else kind}')));
                        if ('{kind}' === 'unknown') b.meter.readingType = 'unknown'; return b; }})()], 'sample')""")
                    page.wait_for_function("State.bills.length === 1")
                    for lang, (sentence, latest) in wants.items():
                        page.evaluate(f"setLang('{lang}'); setDetailLevel('detailed'); UI.go('readings')")
                        page.wait_for_selector(".read-head .lead")
                        lead = page.inner_text(".read-head .lead").strip()
                        lines = [e.strip() for e in page.locator(".read-head .read-latest").all_inner_texts()]
                        text = page.inner_text("main") + " " + (page.get_attribute(".tl-row", "aria-label") or "")
                        if lead != sentence or re.search(r"\b1 (bills|facturas)\b", text):
                            fails.append(f"[one {kind} bill {lang}] Readings reads {lead[:90]!r}")
                        if latest is None and lines:
                            fails.append(f"[one {kind} bill {lang}] the latest-bill line repeats the sentence: {lines[0][:80]!r}")
                        if latest and (len(lines) != 1 or not lines[0].startswith(latest)):
                            fails.append(f"[one {kind} bill {lang}] the latest-bill line should only say when to send a reading: {lines!r}")
            except PlaywrightError as e:
                fails.append(f"[one bill] Readings could not be checked ({first_line(e)})")
            fails += [f"[one bill] {e}" for e in errors]
            ctx.close()
        # First visit: the language follows the browser; a saved choice wins on later visits.
        for locale, want in [("es-PR", "es"), ("es-US", "es"), ("en-US", "en"), ("fr-FR", "en")]:
            ctx = browser.new_context(locale=locale)
            page = ctx.new_page()
            page.goto(base)
            got = page.evaluate("State.lang")
            if got != want or page.get_attribute("html", "lang") != want:
                fails.append(f"[first visit {locale}] language is {got!r}, expected {want!r}")
            if locale == "es-PR":
                page.evaluate("setLang('en')")
                page.reload()
                if page.evaluate("State.lang") != "en":
                    fails.append("[first visit es-PR] a saved language did not win over the browser's")
            ctx.close()

        # Reduced motion turns chart animations off; tooltips must still show, on the test chart and every page chart
        errors = []
        ctx, page = open_page(browser, args, errors, viewport={"width": 1280, "height": 900}, reduced_motion="reduce")
        page.goto(base)
        try:
            page.wait_for_function("typeof UI === 'object' && State.loaded", timeout=10000)   # boot finished
            booted = True
        except PlaywrightError as e:
            fails.append(f"[desktop reduced-motion] the app did not finish loading ({first_line(e)})")
            booted = False
        if booted and page.evaluate("typeof Chart") == "function":
            hover_test_chart(page, "[desktop reduced-motion]", fails)
            try:
                load_samples(page, base)
                views = [v for v in VIEWS if v in page.evaluate("Object.keys(Views)")]
            except PlaywrightError as e:
                fails.append(f"[desktop reduced-motion] the sample bills did not load ({first_line(e)})")
                views = []
            hovered = 0
            for view in views:
                tag = f"[desktop reduced-motion {view}]"
                try:
                    page.goto(f"{base}#/{view}")
                    page.wait_for_timeout(200)                  # charts draw in setTimeout(…, 0); no animation
                    hovered += check_page_charts(page, tag, fails, hover_them=True)
                except PlaywrightError as e:
                    fails.append(f"{tag} page charts could not be checked ({first_line(e)})")
            if views and not hovered:                          # so the pass can't succeed without hovering a page chart
                fails.append("[desktop reduced-motion] no page chart was hovered")
        fails += [f"[desktop reduced-motion] {e}" for e in errors]
        ctx.close()

        check_tour(browser, args, base, fails)
        check_phone_scroll(browser, args, base, fails)
        check_clear_everything(browser, args, base, fails)
        check_blocked_boot(browser, args, base, fails)
        check_plus_zoom(browser, args, base, fails)
        check_phone_compact(browser, args, base, fails)
        check_phone_bar(browser, args, base, fails)
        check_holiday_logo(browser, args, base, fails)
        check_icons(browser, args, base, fails)
        browser.close()
    httpd.shutdown()

    check_blocked_names(fails)
    check_copyright_notice(fails)
    for f in fails:
        print("FAIL", f)
    print(f"\n{len(fails)} problem(s)" if fails else "All app checks passed")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
