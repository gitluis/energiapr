#!/usr/bin/env python3
"""Headless browser check of the app against samples/ (CLAUDE.md §8).

For every registered page, in English and Spanish, Simple and Detailed, at desktop and phone
width: loads the sample bills, opens the page and fails on any console error, page error,
missing translation key, unreplaced {placeholder}, "NaN"/"undefined" text, or a page that
scrolls sideways. Page-specific expectations below run only when that page exists.

Then the import flow (check_import): a bill added twice, a changed bill (keep and replace), a
second account, samples kept apart from own bills, nothing identifying in storage or exports,
bills saved by an earlier version, and Clear everything. Every account number, name and address
used is invented.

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
                    # definitions panel opens and closes
                    page.click("#defs-btn")
                    if page.is_hidden("#defs-panel"):
                        fails.append(f"[{size} {lang} {level}] definitions panel did not open")
                    page.keyboard.press("Escape")
                    if not page.is_hidden("#defs-panel"):
                        fails.append(f"[{size} {lang} {level}] Esc did not close the definitions panel")

            if size == "desktop":
                check_import(page, base, fails)

            missing = page.evaluate("Array.from(I18N.missing)")
            if missing:
                fails.append(f"[{size}] missing translations: {', '.join(sorted(missing))}")
            fails += [f"[{size}] {e}" for e in errors]
            ctx.close()
        browser.close()
    httpd.shutdown()

    for f in fails:
        print("FAIL", f)
    print(f"\n{len(fails)} problem(s)" if fails else "All app checks passed")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
