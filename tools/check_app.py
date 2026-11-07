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
the canvas, no bars or points with a value) fails. One that isn't on screen is skipped, and one
that already failed the draw check isn't hovered, so a problem is reported once.

Draw: every chart on every page, at both widths, must actually draw: something on its canvas,
and no animation still going after 1.5 s (bar heights, point positions, pie slice angles). A
canvas that isn't on screen (hidden, or no size) is skipped, but a page whose charts are all
hidden fails; one no longer on the page fails. After the hover, a second test chart must draw
too, so a hover that breaks every later chart is caught. Both test charts must be on screen and
checked, so this can't pass without testing anything. They're built with new Chart, not
UI.chart, so no page render can destroy them while they're checked.

Clear everything (Settings): deletes utility_bills_db and every utility-bills.* localStorage key,
and a reload starts again with 0 bills, both alone and with a second tab open (which must let go
of the database and show the cleared state). When a tab won't let go (an older EnergíaPR), it must
say to close the other tabs instead of reporting success, lock Load sample bills, Import and
Clear everything so nothing is saved meanwhile, and finish once that tab closes.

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

# Viewport point over the middle bar of a chart (or the middle point if it has no bars), or the nearest one with a
# value: a gap (a bill with no kWh) shows no tooltip. Otherwise { why } it can't be hovered; skip is set when it's
# only because the canvas isn't on screen, which isn't a failure for a page chart.
HOVER_POINT_JS = """(cv) => {
  if (!cv.isConnected) return { why: 'no longer on the page' };
  cv.scrollIntoView({ block: 'center', inline: 'center' });
  if (!__ON_SCREEN__(cv)) return { why: 'not on screen', skip: true };
  const c = Chart.getChart(cv);
  if (!c) return { why: 'no chart on it' };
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
}""".replace("__ON_SCREEN__", ON_SCREEN_JS)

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
# here one that isn't (or is no longer on the page) fails. "Stuck" means an animation on any property is still
# going: bar heights and point positions, pie slice angles.
# Returns what went wrong instead of throwing, so the rest of the run still reports.
NOT_DRAWN_JS = """(cv) => {
  try {
    if (!cv.isConnected) return 'is no longer on the page';
    if (!__ON_SCREEN__(cv)) return 'is not on screen';
    const c = Chart.getChart(cv);
    if (!c) return 'has no chart';
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let painted = false;
    for (let i = 3; i < d.length; i += 4) if (d[i]) { painted = true; break; }
    if (!painted) return 'is blank';
    const animating = el => Object.values(el.$animations || {}).some(a => a.active());
    if (Chart.animator.running(c) || c.getSortedVisibleDatasetMetas().some(m => m.data.some(animating))) return 'is stuck mid-animation';
    return null;
  } catch (e) {
    return `could not be checked (${e.message})`;
  }
}""".replace("__ON_SCREEN__", ON_SCREEN_JS)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def watch(page, errors):
    """Records the page's console errors and page errors in errors."""
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    return page


def open_page(browser, args, errors, **ctx_opts):
    """New context + page, with the local Chart.js route (if any) and error capture."""
    ctx = browser.new_context(**ctx_opts)
    if args.chartjs:
        body = pathlib.Path(args.chartjs).read_bytes()
        ctx.route(CDN_CHART, lambda route: route.fulfill(status=200, body=body,
                  headers={"content-type": "application/javascript", "access-control-allow-origin": "*"}))
    return ctx, watch(ctx.new_page(), errors)


# Clear everything (Settings): what's left in this browser. The database is listed while it exists; every
# utility-bills.* localStorage key counts.
STORED_JS = """() => indexedDB.databases().then(dbs => ({
  db: dbs.some(d => d.name === 'utility_bills_db'),
  keys: Object.keys(localStorage).filter(k => k.indexOf('utility-bills.') === 0)
}))"""

# A connection that ignores another tab's request to delete the database, like a tab still running an
# EnergíaPR from before v0.4.7: Clear everything is blocked until it closes.
HOLD_DB_JS = """() => new Promise((resolve, reject) => {
  const req = indexedDB.open('utility_bills_db');
  req.onsuccess = () => { window.__heldDb = req.result; resolve(true); };
  req.onerror = () => reject(req.error);
})"""


def load_samples(page, base, timeout=10000):
    """Opens Settings on a page and loads the sample bills (all of them stored once State has them)."""
    page.goto(f"{base}#/settings")
    page.wait_for_function("State.loaded", timeout=timeout)
    page.click("[data-action=samples]", timeout=timeout)
    page.wait_for_function("n => State.bills.length === n", arg=len(BILLS), timeout=timeout)


def clear_everything(page, base):
    """Clicks Clear everything, then Delete everything, on the page's Settings."""
    if "#/settings" not in page.url:
        page.goto(f"{base}#/settings")
    page.click("[data-action=clear]", timeout=5000)
    page.click("[data-action=clear-yes]", timeout=5000)


def wait_toast(page, key, timeout=5000):
    """Waits for the toast to show t(key), in the page's language."""
    page.wait_for_function("k => !$('#toast').hidden && $('#toast').textContent === t(k)", arg=key, timeout=timeout)


def check_reload_empty(page, tag, fails):
    """After Clear everything, a reload must finish loading with no bills and an empty database again."""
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
    """Clear everything deletes the database and every utility-bills.* key, in one tab and with a second one open.

    One tab: deleted, and a reload recreates an empty database with 0 bills. Two tabs: the second tab lets go
    of the database so the delete isn't blocked, and shows the cleared state, so it can't write the old bills
    back; the first tab then reloads with 0 bills. A tab that won't let go (an older EnergíaPR, simulated by a
    connection that ignores the request): the first tab says to close it and doesn't report the delete as done
    or show the cleared state, then finishes once it closes."""
    errors = []
    ctx, page = open_page(browser, args, errors, viewport={"width": 1280, "height": 900})
    try:
        tag = "[clear everything, one tab]"
        page.goto(base)
        page.evaluate("localStorage.clear(); indexedDB.deleteDatabase('utility_bills_db')")
        load_samples(page, base)
        page.evaluate("setLang('es'); setDetailLevel('detailed')")      # settings are stored too
        clear_everything(page, base)
        try:
            wait_toast(page, "set.data.cleared")
        except PlaywrightError:
            fails.append(f"{tag} no 'Everything was deleted' toast")
        left = page.evaluate(STORED_JS)
        if left["db"]:
            fails.append(f"{tag} utility_bills_db is still listed after Clear everything")
        if left["keys"]:
            fails.append(f"{tag} localStorage keys left: {', '.join(left['keys'])}")
        if page.evaluate("State.bills.length || State.lang !== 'en' || State.detailLevel !== 'simple'"):
            fails.append(f"{tag} the page doesn't show the cleared state (bills, language or level kept)")
        check_reload_empty(page, tag, fails)

        tag = "[clear everything, second tab open]"
        load_samples(page, base)
        other = watch(ctx.new_page(), errors)
        other.goto(base)
        other.wait_for_function("n => State.loaded && State.bills.length === n", arg=len(BILLS), timeout=10000)
        clear_everything(page, base)
        try:
            wait_toast(page, "set.data.cleared")
        except PlaywrightError:
            fails.append(f"{tag} no 'Everything was deleted' toast (the delete is blocked by the other tab)")
        if page.evaluate(STORED_JS)["db"]:
            fails.append(f"{tag} utility_bills_db is still listed after Clear everything")
        try:
            other.wait_for_function("State.bills.length === 0", timeout=5000)
            if not other.evaluate("!$('#toast').hidden && $('#toast').textContent === t('set.data.clearedElsewhere')"):
                fails.append(f"{tag} the other tab doesn't say everything was deleted in another tab")
        except PlaywrightError:
            fails.append(f"{tag} the other tab still shows {other.evaluate('State.bills.length')} bills")
        check_reload_empty(page, tag, fails)
        other.close()

        tag = "[clear everything, blocked by a tab that won't close]"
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
            fails.append(f"{tag} reports 'Everything was deleted' while the delete is still blocked")
        if page.evaluate("State.bills.length") != len(BILLS):
            fails.append(f"{tag} shows the cleared state while the bills are still stored")
        enabled = [a for a in ("samples", "import", "clear") if not page.is_disabled(f"#main [data-action={a}]")]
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
    except PlaywrightError as e:
        fails.append(f"{tag} could not be checked ({first_line(e)})")
    fails += [f"[clear everything] {e}" for e in errors]
    ctx.close()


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
    """The chart must be drawn once its animation is over; waits up to 1.5 s for it. A canvas that isn't on screen
    is skipped, unless must_show; one no longer on the page fails, since its replacement isn't being checked.
    Returns True if drawn, False if it failed (recorded in fails), None if skipped."""
    try:
        where = canvas.evaluate(SCREEN_JS)
        if where == "hidden" and not must_show:
            return None
        if where == "shown":
            page.wait_for_function(f"cv => !({NOT_DRAWN_JS})(cv)", arg=canvas, timeout=1500)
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

        check_clear_everything(browser, args, base, fails)
        browser.close()
    httpd.shutdown()

    for f in fails:
        print("FAIL", f)
    print(f"\n{len(fails)} problem(s)" if fails else "All app checks passed")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
