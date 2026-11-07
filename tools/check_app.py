#!/usr/bin/env python3
"""Headless browser check of the app against samples/ (CLAUDE.md §8).

For every registered page, in English and Spanish, Simple and Detailed, at desktop and phone
width: loads the sample bills, opens the page and fails on any console error, page error,
missing translation key, unreplaced {placeholder}, "NaN"/"undefined" text, or a page that
scrolls sideways. Page-specific expectations below run only when that page exists.

Hover: on desktop, hovers the middle bar, point or doughnut slice (or the nearest one with a
value) of every chart on every page, and of a throwaway test chart (so the check runs even before any page has
a chart), with and without reduced motion. The tooltip must show fully, with at least one row
and the bar listed first, and its swatches must be solid (no white ring), visible on the dark tooltip, and
different for series of different colours. A chart on screen that can't be hovered (no chart on
the canvas, no bars or points with a value) fails. One that isn't on screen, or has nothing to
paint (below), is skipped, and one that already failed the draw check isn't hovered, so a
problem is reported once.

Draw: every chart on every page, at both widths, must actually draw: something on its canvas,
and no animation still going 1.5 s after Chart.js planned it to end (bar heights, point
positions, pie slice angles), so a chart with a longer animation isn't failed; looping
animations don't count. A chart with nothing to paint (no axes shown, every value 0 or empty,
like a doughnut of zeros) may be blank. The wait checks every 100 ms, and reads a chart's
pixels only once it has stopped animating. A
canvas that isn't on screen (hidden, or no size) is skipped, but a page whose charts are all
hidden fails; one no longer on the page fails. After the hover, a second test chart must draw
too, so a hover that breaks every later chart is caught. Both test charts must be on screen and
checked, so this can't pass without testing anything. They're built with new Chart, not
UI.chart, so no page render can destroy them while they're checked.

A step that times out (the samples never load, boot never finishes) or a test chart that
can't be built is reported as a failure, and the run goes on.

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

from playwright.sync_api import Error as PlaywrightError, sync_playwright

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

# Shared by the draw and hover checks: a canvas is on screen when it's on the page, not hidden (it has an
# offsetParent), and has a size both in pixels and on the page.
ON_SCREEN_JS = """(cv => cv.isConnected && !!cv.offsetParent && cv.width > 0 && cv.height > 0
  && cv.getBoundingClientRect().width > 0 && cv.getBoundingClientRect().height > 0)"""

# Where a canvas is: 'gone' (no longer on the page), 'hidden' (not on screen) or 'shown'.
SCREEN_JS = "(cv) => !cv.isConnected ? 'gone' : __ON_SCREEN__(cv) ? 'shown' : 'hidden'".replace(
    "__ON_SCREEN__", ON_SCREEN_JS)

# EMPTY: a chart with nothing to paint, so a blank canvas is right for it: no axes shown, and every value in its
# visible datasets 0 or empty (a doughnut of zeros, a line of gaps). Values given as objects count as something.
EMPTY_JS = """(c => !Object.values(c.scales).some(s => s.options.display !== false)
  && c.data.datasets.every((ds, i) => !c.isDatasetVisible(i) || ds.data.every(v => v == null || v === 0)))"""
# RUNNING: when each animation still going on a chart's lines, bars, points and slices is due to end, by Chart.js's
# own timing (start + duration, delay included). Looping animations never end, so they aren't counted.
RUNNING_JS = """(c => c.getSortedVisibleDatasetMetas().flatMap(m => [m.dataset, ...m.data]).filter(Boolean)
  .flatMap(el => Object.values(el.$animations || {})).filter(a => a.active() && !a._loop)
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
    && m.data[i].circumference !== 0;                       // a doughnut slice of 0 has nothing to hover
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
  return { opacity: t.opacity, first: types[0] || null, hasBar: types.includes('bar'), swatch };
}"""

# A bar + two lines: Chart.js would list a line first on its own (lower order is drawn on top), and one line
# is drawn in the tooltip's own colour (ink) while the other has its own. Built with new Chart, not UI.chart, so
# the app doesn't track it and no page render destroys it; it still gets ChartKit's defaults, which are global.
TEST_CHART_JS = """() => {
  const box = document.createElement('div');
  box.id = 'hover-test';
  box.style.cssText = 'position:fixed;left:0;top:0;width:360px;height:240px;z-index:9999;background:var(--bg)';
  box.innerHTML = '<canvas id="hover-test-chart"></canvas>';
  document.body.appendChild(box);
  new Chart(box.firstChild, {
    type: 'bar',
    data: { labels: ['A', 'B', 'C'], datasets: [
      { type: 'bar', label: 'bar', data: [3, 5, 4], backgroundColor: ChartKit.css('--bar'), order: 2 },
      { type: 'line', label: 'line', data: [2, 3, 2], borderColor: ChartKit.css('--ink'), order: 1 },
      { type: 'line', label: 'line 2', data: [1, 2, 1], borderColor: ChartKit.css('--est-line'), order: 0 }
    ] },
    options: { interaction: { mode: 'index', intersect: false } }
  });
}"""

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
# pie slice angles. While waiting (final false), a chart still animating returns at once, without reading its
# pixels; the final answer reports a blank canvas first.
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


def first_line(e):
    """First non-empty line of a Playwright error's message, or the error's type if it has none."""
    return next((ln for ln in (e.message or str(e)).splitlines() if ln.strip()), type(e).__name__)


def hover(page, canvas, tag, fails, must_show=False):
    """Hovers the canvas's middle bar (or the nearest one with a value); the tooltip must fully show, with the bar
    listed first and good swatches. A canvas that isn't on screen is skipped, unless must_show; anything else that
    can't be hovered fails. Returns True once hovered, False if it couldn't be (recorded in fails), None if skipped."""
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


def hover_test_chart(page, tag, fails):
    """Hover check on a throwaway chart, then a second one must still draw; both removed afterwards.
    Both must be on screen and checked, so this can't pass without testing anything. A test chart that can't be
    built (a chart bug that throws while one is created, say) is reported, and the run goes on."""
    try:
        page.evaluate(TEST_CHART_JS)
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
            try:
                page.click("[data-action=samples]", timeout=10000)     # waits for the empty page's button
                page.wait_for_function("n => State.bills.length === n", arg=len(BILLS), timeout=10000)
            except PlaywrightError as e:
                fails.append(f"[{size}] the sample bills did not load ({first_line(e)})")
                fails += [f"[{size}] {err}" for err in errors]
                ctx.close()
                continue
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
                        canvases = page.query_selector_all("main canvas") if charts else []
                        drawn = [check_drawn(page, cv, f"{tag} chart {i + 1}", fails) for i, cv in enumerate(canvases)]
                        if canvases and all(d is None for d in drawn):
                            fails.append(f"{tag} no chart is on screen ({len(canvases)} hidden), so none was checked")
                        if shots:
                            page.screenshot(path=str(shots / f"{view}-{lang}-{level}-{size}.png"), full_page=True)
                        if size == "desktop":
                            for i, canvas in enumerate(canvases):
                                if drawn[i]:                # hidden, or already reported by the draw check
                                    hover(page, canvas, f"{tag} chart {i + 1}", fails)
                    # definitions panel opens and closes
                    page.click("#defs-btn")
                    if page.is_hidden("#defs-panel"):
                        fails.append(f"[{size} {lang} {level}] definitions panel did not open")
                    page.keyboard.press("Escape")
                    if not page.is_hidden("#defs-panel"):
                        fails.append(f"[{size} {lang} {level}] Esc did not close the definitions panel")

            missing = page.evaluate("Array.from(I18N.missing)")
            if missing:
                fails.append(f"[{size}] missing translations: {', '.join(sorted(missing))}")
            fails += [f"[{size}] {e}" for e in errors]
            ctx.close()

        # Reduced motion turns chart animations off; the tooltip must still show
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
