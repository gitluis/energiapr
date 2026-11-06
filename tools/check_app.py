#!/usr/bin/env python3
"""Headless browser check of the app against samples/ (CLAUDE.md §8).

For every registered page, in English and Spanish, Simple and Detailed, at desktop and phone
width: loads the sample bills, opens the page and fails on any console error, page error,
missing translation key, unreplaced {placeholder}, "NaN"/"undefined" text, or a page that
scrolls sideways. Also checks the header (phone menu, data tag and Add bills in each data state, More detail switch,
definitions panel) and that a first visit opens in the browser's language. Page-specific expectations below run only when that page exists.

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


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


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
            ctx = browser.new_context(viewport={"width": width, "height": height})
            if args.chartjs:
                body = pathlib.Path(args.chartjs).read_bytes()
                ctx.route(CDN_CHART, lambda route: route.fulfill(status=200, body=body,
                          headers={"content-type": "application/javascript", "access-control-allow-origin": "*"}))
            page = ctx.new_page()
            errors = []
            page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))

            page.goto(base)
            page.evaluate("localStorage.clear(); indexedDB.deleteDatabase('utility_bills_db')")
            page.reload()
            page.wait_for_selector("[data-action=samples]")
            page.click("[data-action=samples]")
            page.wait_for_function("State.bills.length === %d" % len(BILLS))
            registered = page.evaluate("Object.keys(Views)")
            if page.evaluate("typeof Chart") != "function":
                fails.append(f"[{size}] Chart.js did not load")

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
        browser.close()
    httpd.shutdown()

    for f in fails:
        print("FAIL", f)
    print(f"\n{len(fails)} problem(s)" if fails else "All app checks passed")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
