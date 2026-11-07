#!/usr/bin/env python3
"""Headless browser check of the app against samples/ (CLAUDE.md §8).

For every registered page, in English and Spanish, Simple and Detailed, at desktop and phone
width: loads the sample bills, opens the page and fails on any console error, page error,
missing translation key, unreplaced {placeholder}, "NaN"/"undefined" text, or a page that
scrolls sideways. Also checks the header (phone menu, data tag and Add bills in each data state, More detail switch,
definitions panel) and that a first visit opens in the browser's language. Page-specific expectations below run only when that page exists.

Hover: on desktop, hovers the middle bar of every chart on every page, and of a throwaway
test chart (so the check runs even before any page has a chart), with and without reduced
motion. The tooltip must show fully, with the bar listed first, and its swatches must be solid
(no white ring), visible on the dark tooltip, and different for series of different colours.

Needs Python Playwright and a Chromium/Chrome (maintainer tool, not a repo dependency):
    pip install playwright && playwright install chromium
    python3 tools/check_app.py [--chrome /usr/bin/google-chrome] [--chartjs PATH] [--shots DIR]

--chartjs serves a local copy of chart.umd.min.js for the pinned CDN URL (offline runs).
"""
import argparse
import functools
import http.server
import json
import pathlib
import re
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
CDN_CHART = re.compile(r"https://cdn\.jsdelivr\.net/npm/chart\.js@[^/]+/dist/chart\.umd\.min\.js")
VIEWS = ["home", "consumption", "readings", "costs", "fuel", "consumers", "settings"]

BILLS = json.loads((ROOT / "samples" / "bills.json").read_text(encoding="utf-8"))
LATEST = sorted(BILLS, key=lambda b: b["period"]["start"])[-1]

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


def open_page(browser, args, errors, **ctx_opts):
    """New context + page, with the local Chart.js route (if any) and error capture."""
    ctx = browser.new_context(**ctx_opts)
    if args.chartjs:
        body = pathlib.Path(args.chartjs).read_bytes()
        ctx.route(CDN_CHART, lambda route: route.fulfill(status=200, body=body,
                  headers={"content-type": "application/javascript", "access-control-allow-origin": "*"}))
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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chrome", help="path to a Chrome/Chromium binary (default: Playwright's)")
    ap.add_argument("--chartjs", help="local chart.umd.min.js to serve for the CDN URL")
    ap.add_argument("--shots", help="directory for screenshots")
    args = ap.parse_args()

    httpd = serve()
    base = f"http://127.0.0.1:{httpd.server_address[1]}/index.html"
    fails = []
    shots = pathlib.Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)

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
                    # header: on phones the controls sit under the menu button
                    if page.is_visible("#nav-toggle"):
                        if page.is_visible("#defs-btn"):
                            fails.append(f"[{size} {lang} {level}] header controls show before the phone menu is opened")
                        page.click("#nav-toggle")
                    elif size == "phone":
                        fails.append(f"[{size} {lang} {level}] no menu button")
                    # data tag: "Example bills" with an amber dot, the count on hover
                    tip = page.get_attribute(".data-tag.is-example", "title") or ""
                    if str(len(BILLS)) not in tip:
                        fails.append(f"[{size} {lang} {level}] example tag tooltip is {tip!r}")
                    if page.locator("#lang-btn, #banner").count():
                        fails.append(f"[{size} {lang} {level}] language button or sample banner still in the shell")
                    # tabs: every tab has an icon; inactive tabs show their name, the active one only its icon (name for assistive tech)
                    for a in page.query_selector_all("#tabs .tab"):
                        has_ico = a.query_selector(".ico") is not None
                        active = "is-active" in (a.get_attribute("class") or "")
                        vis = a.query_selector(".tab-label")
                        if not has_ico or (active and vis) or (not active and not vis) or (active and not a.query_selector(".sr-only")):
                            fails.append(f"[{size} {lang} {level}] tab {a.get_attribute('href')} is not icon + name / icon only when active")
                    # "More detail" switch: reflects the level and toggles it
                    want = "true" if level == "detailed" else "false"
                    other = "simple" if level == "detailed" else "detailed"
                    if page.get_attribute("#level-btn", "aria-checked") != want:
                        fails.append(f"[{size} {lang} {level}] More detail switch does not show {level}")
                    page.click("#level-btn")
                    if page.evaluate("State.detailLevel") != other or page.get_attribute("#level-btn", "aria-checked") == want:
                        fails.append(f"[{size} {lang} {level}] More detail switch did not change the level to {other}")
                    page.click("#level-btn")
                    if page.evaluate("State.detailLevel") != level:
                        fails.append(f"[{size} {lang} {level}] More detail switch did not change back")
                    # definitions panel opens and closes
                    page.click("#defs-btn")
                    if page.is_hidden("#defs-panel"):
                        fails.append(f"[{size} {lang} {level}] definitions panel did not open")
                    page.keyboard.press("Escape")
                    if not page.is_hidden("#defs-panel"):
                        fails.append(f"[{size} {lang} {level}] Esc did not close the definitions panel")

            if page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
                fails.append(f"[{size}] page scrolls sideways with the header menu open")
            # Settings has the same switch
            if "settings" in registered:
                page.goto(f"{base}#/settings")
                page.wait_for_selector("#set-level-btn")
                before = page.evaluate("State.detailLevel")
                page.click("#set-level-btn")
                if page.evaluate("State.detailLevel") == before or page.get_attribute("#set-level-btn", "aria-checked") != page.get_attribute("#level-btn", "aria-checked"):
                    fails.append(f"[{size}] the Settings More detail switch does not match the header's")
                page.click("#set-level-btn")
                # the language control is styled (a pill, not bare browser buttons)
                if page.evaluate("getComputedStyle(document.querySelector('.seg [aria-pressed=true]')).borderTopLeftRadius") in ("0px", ""):
                    fails.append(f"[{size}] the Settings language control has lost its styles")
            # the user's own bills: green "Your bills" tag and a quieter "Add more bills"; nothing loaded: no tag
            page.evaluate("setLang('en'); UI.setBills(State.bills.slice(-3), 'user')")
            page.wait_for_selector(".data-tag.is-yours", state="attached")
            tip = page.get_attribute(".data-tag.is-yours", "title") or ""
            label = page.text_content("#controls [data-action=import]").strip()
            cls = page.get_attribute("#controls [data-action=import]", "class")
            if "3 bills" not in tip or label != "Add more bills" or "primary" in cls:
                fails.append(f"[{size}] own-bills header: tip {tip!r}, button {label!r} ({cls})")
            page.evaluate("UI.setBills([], null)")
            page.wait_for_selector(".data-tag", state="detached")
            label = page.text_content("#controls [data-action=import]").strip()
            if label != "Add bills" or "primary" not in page.get_attribute("#controls [data-action=import]", "class"):
                fails.append(f"[{size}] empty header: button {label!r}")
            missing = page.evaluate("Array.from(I18N.missing)")
            if missing:
                fails.append(f"[{size}] missing translations: {', '.join(sorted(missing))}")
            fails += [f"[{size}] {e}" for e in errors]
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
