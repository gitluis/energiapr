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
            ctx = browser.new_context(viewport={"width": width, "height": height})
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

            page.evaluate("setLang('en'); setDetailLevel('simple')")
            if "import" in registered:
                check_pdf_import(page, base, fails, f"[{size} pdf]", pdf_path, shots)
                if page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
                    fails.append(f"[{size} pdf] review page scrolls sideways")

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
