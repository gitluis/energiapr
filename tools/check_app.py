#!/usr/bin/env python3
"""Headless browser check of the app against samples/ (CLAUDE.md §8).

For every registered page, in English and Spanish, Simple and Detailed, at desktop and phone
width: loads the sample bills, opens the page and fails on any console error, page error,
missing translation key, unreplaced {placeholder}, "NaN"/"undefined" text, or a page that
scrolls sideways. Page-specific expectations below run only when that page exists.

PDF import: a throwaway text PDF is written from one sample (its text comes from
`node tools/check_parser.js --print`, the layout docs/BILL-FORMATS.md records) and fed through
the real flow: file picker → pdf.js → parser → review page → Save → Home → reload. It is a
plumbing check, not a synthetic bill (Q2): the owner's real bills are the parser's real test.

Hover: on desktop, hovers the middle bar of every chart on every page, and of a throwaway
test chart (so the check runs even before any page has a chart), with and without reduced
motion. The tooltip must show fully, with the bar listed first, and its swatches must be solid
(no white ring), visible on the dark tooltip, and different for series of different colours.

Then the import flow (check_import): a bill added twice, a changed bill (keep and replace), a
second account, samples kept apart from own bills, nothing identifying in storage or exports,
bills saved by an earlier version, and Clear everything. Every account number, name and address
used is invented.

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
import subprocess
import sys
import tempfile
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
CDN_CHART = re.compile(r"https://cdn\.jsdelivr\.net/npm/chart\.js@[^/]+/dist/chart\.umd\.min\.js")
CDN_PDF = re.compile(r"https://cdn\.jsdelivr\.net/npm/pdfjs-dist@[^/]+/build/(pdf(?:\.worker)?\.min\.js)")
VIEWS = ["home", "consumption", "readings", "costs", "fuel", "consumers", "settings", "import"]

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

# Viewport point over the middle bar of a chart (or the middle point if it has no bars); null if none.
HOVER_POINT_JS = """(cv) => {
  const c = Chart.getChart(cv);
  if (!c) return null;
  const metas = c.getSortedVisibleDatasetMetas();
  const m = metas.find(x => x.type === 'bar') || metas[0];
  if (!m || !m.data.length) return null;
  cv.scrollIntoView({ block: 'center', inline: 'center' });
  const r = cv.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const el = m.data[Math.floor(m.data.length / 2)];
  return { x: r.left + el.x, y: r.top + (m.type === 'bar' ? (el.y + el.base) / 2 : el.y) };
}"""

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
  return { opacity: t.opacity, first: types[0] || null, hasBar: types.includes('bar'), swatch };
}"""

# A bar + two lines: Chart.js would list a line first on its own (lower order is drawn on top), and one line
# is drawn in the tooltip's own colour (ink) while the other has its own.
TEST_CHART_JS = """() => {
  const box = document.createElement('div');
  box.id = 'hover-test';
  box.style.cssText = 'position:fixed;left:0;top:0;width:360px;height:240px;z-index:9999;background:var(--bg)';
  box.innerHTML = '<canvas id="hover-test-chart"></canvas>';
  document.body.appendChild(box);
  UI.chart('hover-test-chart', {
    type: 'bar',
    data: { labels: ['A', 'B', 'C'], datasets: [
      { type: 'bar', label: 'bar', data: [3, 5, 4], backgroundColor: ChartKit.css('--bar'), order: 2 },
      { type: 'line', label: 'line', data: [2, 3, 2], borderColor: ChartKit.css('--ink'), order: 1 },
      { type: 'line', label: 'line 2', data: [1, 2, 1], borderColor: ChartKit.css('--est-line'), order: 0 }
    ] },
    options: { interaction: { mode: 'index', intersect: false } }
  });
}"""


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def text_pdf(pages):
    """A minimal text-only PDF (Helvetica, WinAnsi), one line per text row. Enough for pdf.js."""
    objs = []

    def add(body):
        objs.append(body)
        return len(objs)

    font = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
    page_ids = []
    kids_placeholder = add(b"")   # pages tree, filled below
    for lines in pages:
        ops = [b"BT /F1 9 Tf 40 800 Td 12 TL"]
        for line in lines:
            esc = line.encode("cp1252", "replace").replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")
            ops.append(b"(" + esc + b") Tj T*")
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
    path = pathlib.Path(tmpdir) / "test-bill.pdf"
    path.write_bytes(text_pdf(pages))
    return path


def check_pdf_import(page, base, fails, tag, pdf_path, shots):
    """Picker → review page → Save → Home shows the bill → survives a reload."""
    page.goto(f"{base}#/settings")
    page.wait_for_selector("[data-action=import]")
    with page.expect_file_chooser() as fc:
        page.click("[data-action=import]")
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
    for lang in ["en", "es"]:
        for level in ["simple", "detailed"]:
            page.evaluate(f"setLang('{lang}'); setDetailLevel('{level}')")
            page.wait_for_timeout(100)
            t = page.inner_text("main")
            for bad in re.findall(r"\{\w+\}|\bNaN\b|\bundefined\b|\bnull\b", t):
                fails.append(f"{tag} review page ({lang} {level}) shows {bad!r}")
            if shots:
                page.screenshot(path=str(shots / f"import-{lang}-{level}-{tag.strip('[]').split()[0]}.png"), full_page=True)
    page.evaluate("setLang('en'); setDetailLevel('simple')")
    # An edit is reflected: change the fixed charge and the bill stops adding up; change it back
    page.fill("[data-f='charges.customer.amount']", "5.00")
    page.locator("[data-f='charges.customer.amount']").dispatch_event("change")
    page.wait_for_timeout(100)
    if "Doesn't add up" not in page.inner_text("main"):
        fails.append(f"{tag} editing a line did not update the adds-up check")
    page.fill("[data-f='charges.customer.amount']", str(PDF_BILL["charges"]["customer"]["amount"]))
    page.locator("[data-f='charges.customer.amount']").dispatch_event("change")
    page.wait_for_timeout(100)
    page.click("[data-action=save]")
    page.wait_for_function("State.source === 'user' && State.bills.length === 1", timeout=5000)
    page.wait_for_timeout(300)
    saved = page.evaluate("State.bills[0]")
    if saved["id"] != PDF_BILL["id"] or saved["charges"]["current"] != PDF_BILL["charges"]["current"] or saved.get("warnings"):
        fails.append(f"{tag} saved bill differs from the sample: id={saved['id']} current={saved['charges']['current']} warnings={saved.get('warnings')}")
    if not saved["adjustments"] or saved["adjustments"][0]["replacesBillId"] != PDF_BILL["adjustments"][0]["replacesBillId"]:
        fails.append(f"{tag} saved bill lost its corrected-period section")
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
    page.wait_for_selector("[data-action=import]")
    with page.expect_file_chooser() as fc:
        page.click("[data-action=import]")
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
    junk = pathlib.Path(pdf_path).with_name("junk.pdf")
    junk.write_bytes(text_pdf([["Hello", "Total a pagar $12.00"]]))
    with page.expect_file_chooser() as fc:
        page.click("[data-action=import]")
    fc.value.set_files(str(junk))
    page.wait_for_selector(".imp-card", timeout=20000)
    if "doesn't look like" not in page.inner_text("main"):
        fails.append(f"{tag} a PDF with no charge lines was not refused with a message")
    if not page.locator("[data-action=save]").is_disabled():
        fails.append(f"{tag} Save is enabled with nothing to save")
    page.click("[data-action=cancel]")


def open_page(browser, args, errors, **ctx_opts):
    """New context + page, with the local Chart.js route (if any) and error capture."""
    ctx = browser.new_context(**ctx_opts)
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
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    return ctx, page


# What ChartKit.tooltipSwatch gives kinds of series no page draws yet, on throwaway charts: a pie slice shows its fill,
# not its white separator border; a band with no visible stroke shows its fill, flattened to one even colour; a line
# too dark for the tooltip (--ink-2) shows in --on-dark, while a dark colour with a hue (--bar-strong) keeps it;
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
      { data: [3], backgroundColor: css('--bar-strong') },
      { data: [2], backgroundColor: css('--est-fill'), borderColor: css('--est-line'), borderWidth: 1.5 }
    ] } });
    s = sw(bars, 0);
    if (lc(s.backgroundColor) !== lc(css('--bar-strong'))) bad.push('--bar-strong bar lost its colour');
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


def hover(page, canvas, tag, fails):
    """Hovers the canvas's middle bar; the tooltip must fully show, with the bar listed first and good swatches."""
    pt = canvas.evaluate(HOVER_POINT_JS)
    if not pt:
        return
    page.evaluate("() => { const t = $('#toast'); if (t) t.hidden = true; }")   # a toast must not cover the bar
    page.mouse.move(pt["x"], pt["y"])
    page.wait_for_timeout(700)                                  # tooltip fade + move
    tip = canvas.evaluate(TOOLTIP_JS)
    page.mouse.move(1, 1)
    if tip["opacity"] < 0.99:
        fails.append(f"{tag} tooltip did not show on hover (opacity {tip['opacity']:.2f})")
    elif tip["hasBar"] and tip["first"] != "bar":
        fails.append(f"{tag} tooltip lists the {tip['first']} before the bar")
    fails += [f"{tag} tooltip swatch {why}" for why in tip["swatch"]]


def hover_test_chart(page, tag, fails):
    """Hover check on a throwaway chart, removed afterwards."""
    page.evaluate(TEST_CHART_JS)
    page.wait_for_timeout(400)                                  # first-draw animation
    hover(page, page.query_selector("#hover-test-chart"), f"{tag} test chart", fails)
    page.evaluate("() => { UI.destroyCharts(); $('#hover-test').remove(); }")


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
    """Duplicates, changed bills, accounts and what gets stored (js/fingerprint.js, UI.importText)."""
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
        page.evaluate("b => { window.__imp = UI.importText(JSON.stringify(b)); }", bills)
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

    # Own bills replace the samples; the same file again adds nothing.
    mine = [own(b) for b in BILLS[:6]]
    toast = imp(mine)
    if count() != 6 or page.evaluate("State.source") != "user" or "Loaded 6 bills" not in toast:
        bad(f"own bills: {count()} bills, source {page.evaluate('State.source')}, toast {toast!r}")
    toast = imp(mine)
    if count() != 6 or "already added these 6 bills" not in toast:
        bad(f"same file twice: {count()} bills, toast {toast!r}")
    toast = imp([own(b) for b in BILLS[4:9]])
    if count() != 9 or "Loaded 3 bills" not in toast or "2 were already here" not in toast:
        bad(f"overlapping file: {count()} bills, toast {toast!r}")

    # Nothing identifying is stored, in either store, and nothing identifying is exported.
    stored = page.evaluate(STORAGE_JS)
    for secret in [ACCOUNT, ACCOUNT[-4:], NAME, "000111222", ".pdf", "numberLast4", "serviceAddressHash"]:
        if secret in stored:
            bad(f"storage contains {secret!r}")
    key = page.evaluate("Fingerprint.keys(State.bills)")
    if len(key) != 1 or not re.fullmatch(r"[0-9a-f]{64}", key[0]) or not page.evaluate("/^[0-9a-f]{32}$/.test(State.salt)"):
        bad("own bills have no account key or salt")
    exported = page.evaluate("JSON.stringify(State.bills.map(Fingerprint.forExport))")
    if key and key[0] in exported or "fingerprint" in exported:
        bad("the export carries an account key or fingerprint")

    # A changed bill asks first: keep, then replace. Esc keeps.
    changed = own(BILLS[2])
    changed["meter"]["readingType"] = "estimated" if BILLS[2]["meter"]["readingType"] == "actual" else "actual"
    was = BILLS[2]["meter"]["readingType"]
    now = "State.bills.find(b => b.id === %s).meter.readingType" % json.dumps(BILLS[2]["id"])
    toast = imp([changed], answer="no")
    if count() != 9 or page.evaluate(now) != was or "left as it was" not in toast:
        bad(f"changed bill, keep: {page.evaluate(now)}, toast {toast!r}")
    page.evaluate("b => { window.__imp = UI.importText(JSON.stringify(b)); }", [changed])
    page.wait_for_selector("#ask[open]")
    question = page.inner_text("#ask")
    if "has changed since you added it" not in question or re.search(r"\{\w+\}", question):
        bad(f"question reads {question!r}")
    page.keyboard.press("Escape")
    page.evaluate("window.__imp")
    if page.evaluate(now) != was:
        bad("Esc on the question replaced the bill")
    toast = imp([changed], answer="yes")
    if count() != 9 or page.evaluate(now) == was or "was replaced" not in toast:
        bad(f"changed bill, replace: {page.evaluate(now)}, toast {toast!r}")
    page.evaluate("setLang('es')")
    page.evaluate("b => { window.__imp = UI.importText(JSON.stringify(b)); }", [own(BILLS[2]), own(BILLS[3], kwh=1)])
    page.wait_for_selector("#ask[open]")
    question = page.inner_text("#ask")
    if "2 facturas cambiaron" not in question or "Reemplazar" not in question:
        bad(f"Spanish question reads {question!r}")
    page.click("#ask [data-ask=no]")
    page.evaluate("window.__imp")
    page.evaluate("setLang('en')")

    # A second account and sample bills are both turned away.
    toast = imp([own(BILLS[10], account=OTHER_ACCOUNT)])
    if count() != 9 or "different account" not in toast or OTHER_ACCOUNT[-4:] in toast:
        bad(f"second account: {count()} bills, toast {toast!r}")
    toast = imp([BILLS[12]])
    if count() != 9 or "sample bills" not in toast:
        bad(f"sample into own bills: {count()} bills, toast {toast!r}")
    # A bill with no account number (an export) belongs to the account already here.
    toast = imp(json.loads(exported)[:2] + [dict(own(BILLS[11]), account=BILLS[11]["account"])])
    if count() != 10 or "Loaded 1 bill" not in toast or "2 were already here" not in toast:
        bad(f"re-importing an export: {count()} bills, toast {toast!r}")

    # Reload: bills, account key and salt survive, and the same file is still recognised.
    salt = page.evaluate("State.salt")
    page.reload()
    page.wait_for_function("State.loaded")
    if count() != 10 or page.evaluate("State.salt") != salt or page.evaluate("Fingerprint.keys(State.bills)") != key:
        bad("bills, account key or salt did not survive a reload")
    toast = imp(mine[:1])
    if count() != 10 or "already added this bill" not in toast:
        bad(f"after reload: {count()} bills, toast {toast!r}")

    # Clear everything removes the salt too.
    page.goto(f"{base}#/settings")
    page.click("[data-action=clear]")
    page.click("[data-action=clear-yes]")
    page.wait_for_function("State.bills.length === 0")
    left = json.loads(page.evaluate("JSON.stringify(Object.assign({}, localStorage))"))
    if page.evaluate("State.salt") is not None or left:
        bad(f"Clear everything left salt or storage behind: {left}")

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
    page.evaluate("DB.clearAll()")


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

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome) if args.chrome else p.chromium.launch()
        for width, height, size in [(1280, 900, "desktop"), (390, 844, "phone")]:
            errors = []
            ctx, page = open_page(browser, args, errors, viewport={"width": width, "height": height})

            page.goto(base)
            page.evaluate("localStorage.clear(); indexedDB.deleteDatabase('utility_bills_db')")
            page.reload()
            page.wait_for_selector("[data-action=samples]")
            page.click("[data-action=samples]")
            page.wait_for_function("State.bills.length === %d" % len(BILLS))
            registered = page.evaluate("Object.keys(Views)")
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
                        for bad in re.findall(r"\{\w+\}|\bNaN\b|\bundefined\b|\bnull\b|Infinity", text):
                            fails.append(f"{tag} shows {bad!r}")
                        for want in EXPECT.get(view, {}).get(lang, []):
                            if want not in text:
                                fails.append(f"{tag} missing {want!r}")
                        if page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
                            fails.append(f"{tag} page scrolls sideways")
                        if shots:
                            page.screenshot(path=str(shots / f"{view}-{lang}-{level}-{size}.png"), full_page=True)
                        if charts and size == "desktop":
                            for i, canvas in enumerate(page.query_selector_all("main canvas")):
                                hover(page, canvas, f"{tag} chart {i + 1}", fails)
                    # definitions panel opens and closes
                    page.click("#defs-btn")
                    if page.is_hidden("#defs-panel"):
                        fails.append(f"[{size} {lang} {level}] definitions panel did not open")
                    page.keyboard.press("Escape")
                    if not page.is_hidden("#defs-panel"):
                        fails.append(f"[{size} {lang} {level}] Esc did not close the definitions panel")

            page.evaluate("setLang('en'); setDetailLevel('simple')")
            if "import" in registered:
                check_pdf_import(page, base, fails, f"[{size} pdf]", pdf_path, shots)
                if page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
                    fails.append(f"[{size} pdf] review page scrolls sideways")

            if size == "desktop":
                check_import(page, base, fails)

            missing = page.evaluate("Array.from(I18N.missing)")
            if missing:
                fails.append(f"[{size}] missing translations: {', '.join(sorted(missing))}")
            fails += [f"[{size}] {e}" for e in errors]
            ctx.close()

        # Reduced motion turns chart animations off; the tooltip must still show
        errors = []
        ctx, page = open_page(browser, args, errors, viewport={"width": 1280, "height": 900}, reduced_motion="reduce")
        page.goto(base)
        page.wait_for_function("typeof UI === 'object'")
        if page.evaluate("typeof Chart") == "function":
            hover_test_chart(page, "[desktop reduced-motion]", fails)
        fails += [f"[desktop reduced-motion] {e}" for e in errors]
        ctx.close()
        browser.close()
    httpd.shutdown()

    for f in fails:
        print("FAIL", f)
    print(f"\n{len(fails)} problem(s)" if fails else "All app checks passed")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
