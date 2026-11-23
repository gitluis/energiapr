#!/usr/bin/env python3
"""Checks the staging site's own parts (#183) in a headless browser: tools/make_staging_site.py on a site built from this
checkout, and Edit mode (tools/staging_edit.js).

Builds a throwaway site the way deploy-staging.yml does (tools/collect_app_files.sh into pr-999/<commit>/, then
make_staging_site.py), serves it locally and checks: the bar, the footer label, the start page; in Edit mode, a text edit
matched to its English and its Spanish entry, an entry with {name} values and **bold**, text with no entry, a note, links not
acting, the copied comment, Esc, Clear; and that a production copy (--release) has none of it. No network: the app's CDN
scripts aren't needed for these checks and are refused.

  python3 tools/check_staging_site.py [--chrome PATH]
"""
import argparse
import functools
import http.server
import json
import pathlib
import subprocess
import sys
import tempfile
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
A, B = "a" * 40, "b" * 40
failures = []


def bad(msg):
    failures.append(msg)
    print("FAIL:", msg)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def build(site):
    for sha in (A, B):
        subprocess.run(["bash", str(ROOT / "tools/collect_app_files.sh"), str(site / "pr-999" / sha[:7])],
                       cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
    prs = [{"number": 999, "title": "Check | the bar", "draft": False, "updated": "2026-11-23T12:00:00Z",
            "commits": [{"sha": A, "message": "After", "date": "2026-11-23T12:00:00Z"},
                        {"sha": B, "message": "Before", "date": "2026-11-22T12:00:00Z"}]}]
    subprocess.run([sys.executable, str(ROOT / "tools/make_staging_site.py"), str(site)], input=json.dumps(prs),
                   text=True, check=True, stdout=subprocess.DEVNULL)


def check_production(tmp):
    """A production copy is the app as committed: no bar, no Edit mode, no commit."""
    out = tmp / "prod"
    r = subprocess.run(["bash", str(ROOT / "tools/collect_app_files.sh"), str(out), "--release"], cwd=ROOT,
                       capture_output=True, text=True)
    if r.returncode != 0:
        print("(production copy skipped: --release refuses this checkout's version or PR number, as it should on a draft)")
        return
    page = (out / "index.html").read_text(encoding="utf-8")
    for needle in ("staging-bar", "se-toggle", "StagingEdit", "data-commit"):
        if needle in page:
            bad(f"the production copy's index.html has {needle}")
    if (out / "index.html").read_bytes() != (ROOT / "index.html").read_bytes():
        bad("the production copy's index.html differs from the repository's")


def editing(page):
    """Edit mode on the PR copy, in English then in Spanish."""
    page.click("#se-toggle")
    if page.get_attribute("#se-toggle", "aria-pressed") != "true" or page.is_hidden("#se-hint"):
        bad("Edit doesn't switch on, or its hint doesn't show")

    # A fixed English text: tag the first leaf in the app whose text is exactly one entry.
    key = page.evaluate("""() => {
        const d = I18N.dict.en, byText = {};
        Object.keys(d).forEach(k => { if (typeof d[k] === 'string' && !/[{*]/.test(d[k])) (byText[d[k].trim()] = byText[d[k].trim()] || []).push(k); });
        for (const el of document.querySelectorAll('#main *, #footer *')) {
          if (el.children.length) continue;
          const keys = byText[el.textContent.trim()];
          if (keys && keys.length === 1 && el.offsetParent) { el.setAttribute('data-check', 'en'); return keys[0]; }
        }
        return null;
    }""")
    if not key:
        bad("no English text on the page matches one entry")
        return
    page.click("[data-check=en]")
    page.keyboard.press("Control+A")
    page.keyboard.type("Checked text")
    page.keyboard.press("Enter")
    edits = page.evaluate("StagingEdit.data().edits")
    if not (len(edits) == 1 and edits[0]["keys"] == [key] and edits[0]["lang"] == "en" and edits[0]["after"] == "Checked text"):
        bad(f"an English edit isn't matched to {key}: {edits}")

    # Esc undoes an edit in progress.
    page.click("[data-check=en]")
    page.keyboard.press("Control+A")
    page.keyboard.type("Not kept")
    page.keyboard.press("Escape")
    if page.text_content("[data-check=en]") != "Checked text" or len(page.evaluate("StagingEdit.data().edits")) != 1:
        bad("Esc doesn't undo an edit")

    # An entry with {name} values and **bold**: the new text comes back as an entry.
    page.evaluate("""() => {
        I18N.add({ en: { 'check.staging': 'Hello {name}, **you** have {n} bills' } });
        const p = document.createElement('p');
        p.id = 'check-vars';
        p.innerHTML = 'Hello Ana, <strong>you</strong> have 3 bills';
        document.querySelector('#main').appendChild(p);
        const q = document.createElement('p');
        q.id = 'check-loose';
        q.textContent = 'Account ending 0000 · 123 kWh';
        document.querySelector('#main').appendChild(q);
    }""")
    page.click("#check-vars")
    page.evaluate("document.querySelector('#check-vars').innerHTML = 'Hi Ana, <strong>you</strong> own 3 bills'")
    page.keyboard.press("Enter")
    e = [x for x in page.evaluate("StagingEdit.data().edits") if x["keys"] == ["check.staging"]]
    if not e or e[0]["after"] != "Hi {name}, **you** own {n} bills" or e[0]["before"] != "Hello {name}, **you** have {n} bills":
        bad(f"an entry with values and bold doesn't come back as an entry: {e}")

    # Text with no entry is kept, marked so.
    page.click("#check-loose")
    page.keyboard.press("Control+A")
    page.keyboard.type("Changed number")
    page.keyboard.press("Enter")
    loose = [x for x in page.evaluate("StagingEdit.data().edits") if not x["keys"]]
    if len(loose) != 1 or loose[0]["after"] != "Changed number":
        bad(f"text with no entry isn't kept: {loose}")

    # Links don't act while Edit is on.
    before = page.evaluate("location.href")
    link = page.query_selector("#footer a")
    if link:
        link.click()
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        if page.evaluate("location.href") != before:
            bad("a link acted while Edit was on")

    # A note, from Alt-click.
    page.click("[data-check=en]", modifiers=["Alt"])
    if not page.is_visible("#se-note"):
        bad("Alt-click doesn't open a note")
    else:
        page.fill("#se-note", "Shorter, please")
        page.click("#se-save")
        notes = page.evaluate("StagingEdit.data().notes")
        if len(notes) != 1 or notes[0]["text"] != "Shorter, please" or notes[0]["page"] != "#/home":
            bad(f"the note isn't kept: {notes}")

    # Spanish: the same kind of edit, matched in Spanish.
    page.click("#se-toggle")                      # off, so the language switch acts
    page.evaluate("setLang('es')")
    page.wait_for_timeout(300)
    page.click("#se-toggle")
    key_es = page.evaluate("""() => {
        const d = I18N.dict.es, byText = {};
        Object.keys(d).forEach(k => { if (typeof d[k] === 'string' && !/[{*]/.test(d[k])) (byText[d[k].trim()] = byText[d[k].trim()] || []).push(k); });
        for (const el of document.querySelectorAll('#main *, #footer *')) {
          if (el.children.length) continue;
          const keys = byText[el.textContent.trim()];
          if (keys && keys.length === 1 && el.offsetParent) { el.setAttribute('data-check', 'es'); return keys[0]; }
        }
        return null;
    }""")
    if not key_es:
        bad("no Spanish text on the page matches one entry")
    else:
        page.click("[data-check=es]")
        page.keyboard.press("Control+A")
        page.keyboard.type("Texto revisado")
        page.keyboard.press("Enter")
        es = [x for x in page.evaluate("StagingEdit.data().edits") if x["lang"] == "es"]
        if len(es) != 1 or es[0]["keys"] != [key_es] or es[0]["after"] != "Texto revisado":
            bad(f"a Spanish edit isn't matched to {key_es}: {es}")

    # The comment.
    md = page.evaluate("StagingEdit.markdown()")
    for want in ("### Staging edits · PR #999 · commit `aaaaaaa`", "| `" + key + "` | EN | ", "Checked text",
                 "Hi {name}, **you** own {n} bills", "**Text with no entry** (1", "**Notes** (1)", "Shorter, please",
                 "| ES |" if key_es else "**Text**"):
        if want not in md:
            bad(f"the copied comment has no {want!r}")
    if page.text_content("#se-count") != "5 changes":
        bad(f"the count reads {page.text_content('#se-count')!r}, expected '5 changes'")

    # Kept across a reload in this tab; Clear empties it.
    page.reload()
    page.wait_for_function("State.loaded")
    if len(page.evaluate("StagingEdit.data().edits")) != 4:
        bad("edits aren't kept across a reload")
    if page.is_hidden("#se-tools"):
        bad("Copy changes and Clear are hidden while there are changes")
    page.click("#se-clear")
    d = page.evaluate("StagingEdit.data()")
    if d["edits"] or d["notes"] or not page.is_hidden("#se-tools"):
        bad("Clear doesn't empty the list")
    if page.evaluate("Object.keys(localStorage).some(k => k.indexOf('staging') >= 0)"):
        bad("Edit mode wrote to the app's saved data (localStorage)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chrome", help="path to a Chrome/Chromium binary (default: Playwright's)")
    args = ap.parse_args()
    with tempfile.TemporaryDirectory() as t:
        tmp = pathlib.Path(t)
        site = tmp / "site"
        build(site)
        check_production(tmp)
        httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(site)))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{httpd.server_address[1]}"
        errors = []
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=args.chrome) if args.chrome else p.chromium.launch()
            ctx = browser.new_context(viewport={"width": 1280, "height": 900})
            ctx.route("https://**/*", lambda r: r.abort())   # nothing from another site
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))

            page.goto(base + "/")
            if page.query_selector("#se-toggle"):
                bad("the start page has Edit mode")
            if page.locator(".card").count() != 1:
                bad("the start page doesn't show one card")

            page.goto(base + "/pr-999/aaaaaaa/#/home")
            page.wait_for_function("State.loaded")
            page.evaluate("setLang('en')")
            label = page.text_content("#footer")
            if "Staging · Showing PR #999 · commit aaaaaaa" not in label:
                bad(f"the footer reads {label!r}")
            if page.get_attribute("#staging-commit", "disabled") is not None or page.is_visible("#staging-latest"):
                bad("After is not the commit shown, or Show after shows on After")
            editing(page)

            page.goto(base + "/pr-999/bbbbbbb/#/home")
            page.wait_for_function("State.loaded")
            if not page.is_visible("#staging-latest"):
                bad("Before has no Show after")
            browser.close()
        httpd.shutdown()
        for e in errors:
            bad(f"page error: {e}")
    if failures:
        sys.exit(f"{len(failures)} staging check(s) failed")
    print("All staging checks passed")


if __name__ == "__main__":
    main()
