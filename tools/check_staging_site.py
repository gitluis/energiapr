#!/usr/bin/env python3
"""Checks the staging site's own parts (#183) in a headless browser: tools/make_staging_site.py on a site built from this
checkout, and Edit mode (tools/staging_edit.js).

Builds a throwaway site the way deploy-staging.yml does (tools/collect_app_files.sh into pr-999/<commit>/, then
make_staging_site.py --live), serves it locally and checks: the bar (Live | Previous | Current, the page kept, a pull request
with one commit, Live with no Edit and its own footer label, no Production link, its rows at desktop and phone widths, the PR
list showing numbers only on a phone), the footer label, the start page; in Edit mode, a text edit
matched to its English and its Spanish entry, an entry with {name} values and **bold**, text with no entry, a note, links not
acting, the copied comment and its closing check, Esc and Undo, the count, Clear; and that a production copy (--release) has
none of it. No network: the app's CDN
scripts aren't needed for these checks and are refused.

  python3 tools/check_staging_site.py [--chrome PATH]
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
A, B, C = "a" * 40, "b" * 40, "c" * 40   # Current, Previous, and master (Live)
failures = []


def bad(msg):
    failures.append(msg)
    print("FAIL:", msg)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def build(site):
    live = site.parent / "live-src"
    for folder in (site / ("pr-999/" + A[:7]), site / ("pr-999/" + B[:7]), site / ("pr-998/" + A[:7]), live):
        subprocess.run(["bash", str(ROOT / "tools/collect_app_files.sh"), str(folder)],
                       cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
        # As on master and on a commit from before the PR number was set: no number, so the deploy writes the PR's own.
        index = folder / "index.html"
        index.write_text(re.sub(r'data-pr="\d*"', 'data-pr=""', index.read_text(encoding="utf-8"), count=1), encoding="utf-8")
    prs = [{"number": 999, "title": "Check | the bar", "draft": False, "updated": "2026-11-23T12:00:00Z",
            "commits": [{"sha": A, "message": "After", "date": "2026-11-23T12:00:00Z"},
                        {"sha": B, "message": "Before", "date": "2026-11-22T12:00:00Z"}]},
           {"number": 998, "title": "One commit", "draft": True, "updated": "2026-11-21T12:00:00Z",
            "commits": [{"sha": A, "message": "Only", "date": "2026-11-21T12:00:00Z"}]}]
    subprocess.run([sys.executable, str(ROOT / "tools/make_staging_site.py"), str(site), "--live", str(live),
                    "--live-sha", C, "--live-message", "v9.9.9: What production has"], input=json.dumps(prs),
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
    if page.is_visible("#se-tools"):
        bad("the Edit row shows while Edit is off")
    page.click("#se-toggle")
    if page.get_attribute("#se-toggle", "aria-pressed") != "true" or page.is_hidden("#se-hint"):
        bad("Edit doesn't switch on, or its hint doesn't show")
    if page.text_content("#se-toggle").strip() != "Edit":
        bad(f"Edit on reads {page.text_content('#se-toggle')!r}: its label should stay 'Edit' (its colour shows it's on)")
    if page.text_content("#se-count") != "No changes yet" or not page.is_disabled("#se-copy") or not page.is_disabled("#se-clear"):
        bad("with no changes, the count isn't 'No changes yet' or Copy changes and Clear aren't greyed out")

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

    # Undo, under the text being edited, does the same; Keep and Add a note sit next to it.
    page.click("[data-check=en]")
    page.keyboard.press("Control+A")
    page.keyboard.type("Not kept either")
    if not (page.is_visible("#se-keep") and page.is_visible("#se-addnote")):
        bad("Keep and Add a note don't show under the text being edited")
    page.click("#se-undo")
    if page.text_content("[data-check=en]") != "Checked text" or page.is_visible("#se-undo"):
        bad("Undo doesn't undo an edit, or stays on screen")

    # Editing the same text again updates its one edit, still matched to its entry.
    page.click("[data-check=en]")
    page.keyboard.press("Control+A")
    page.keyboard.type("Checked text again")
    page.keyboard.press("Enter")
    edits = page.evaluate("StagingEdit.data().edits")
    if not (len(edits) == 1 and edits[0]["keys"] == [key] and edits[0]["after"] == "Checked text again"
            and edits[0]["before"] == page.evaluate("k => I18N.dict.en[k].trim()", key)):
        bad(f"editing a text twice doesn't update its one edit for {key}: {edits}")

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
                 "| ES |" if key_es else "**Text**", "**Before applying:** check each edit\u2019s Language."):
        if want not in md:
            bad(f"the copied comment has no {want!r}")
    if page.text_content("#se-count") != "5 changes":
        bad(f"the count reads {page.text_content('#se-count')!r}, expected '5 changes'")

    # Kept across a reload in this tab; Clear empties it.
    page.reload()
    page.wait_for_function("State.loaded")
    if len(page.evaluate("StagingEdit.data().edits")) != 4:
        bad("edits aren't kept across a reload")
    page.click("#se-toggle")
    if page.is_hidden("#se-tools") or page.is_disabled("#se-copy"):
        bad("Copy changes isn't there while Edit is on and there are changes")
    # A text edited now goes back to its own wording on Clear (#215), not only out of the list.
    was = page.evaluate("""() => {
        for (const el of document.querySelectorAll('#main *, #footer *'))
          if (!el.children.length && el.textContent.trim().length > 3 && el.offsetParent && !el.closest('#staging-bar')) {
            el.setAttribute('data-check', 'clear'); return el.innerHTML;
          }
        return null;
    }""")
    if was is None:
        bad("after the reload, no text on the page to edit before Clear")
    else:
        page.click("[data-check=clear]")
        page.keyboard.press("Control+A")
        page.keyboard.type("Cleared later")
        page.keyboard.press("Enter")
        if page.evaluate("document.querySelector('[data-check=clear]').textContent") != "Cleared later":
            bad("the text picked to check Clear wasn't edited")
    page.click("#se-clear")
    if was is not None and page.evaluate("document.querySelector('[data-check=clear]').innerHTML") != was:
        bad("Clear leaves the edited text on the page instead of its original wording")
    d = page.evaluate("StagingEdit.data()")
    if d["edits"] or d["notes"] or page.text_content("#se-count") != "No changes yet" or not page.is_disabled("#se-copy"):
        bad("Clear doesn't empty the list")
    page.click("#se-toggle")
    if page.evaluate("Object.keys(localStorage).some(k => k.indexOf('staging') >= 0)"):
        bad("Edit mode wrote to the app's saved data (localStorage)")


def commit_bar(page, here):
    """Live | Previous | Current: links, oldest first, labels only, the one shown marked, the page kept; no dropdown, no Show
    after, no Production."""
    names = page.evaluate("[...document.querySelectorAll('#staging-bar .sb-commit')].map(a => a.className + '|' + (a.getAttribute('aria-current') || '') + '|' + a.textContent)")
    want = [f"sb-commit sb-{w.lower()}|{'true' if w.lower() == here else ''}|{w}" for w in ("Live", "Previous", "Current")]
    if names != want:
        bad(f"on {here}, the commit buttons are {names}, expected {want}")
    for cls, path in ((".sb-live", "/pr-999/live/"), (".sb-previous", "/pr-999/bbbbbbb/"), (".sb-current", "/pr-999/aaaaaaa/")):
        if not page.evaluate(f"document.querySelector('{cls}').getAttribute('href') === '{path}' + location.hash"):
            bad(f"{cls} doesn't go to {path} keeping the page you're on")
    if "master, commit ccccccc" not in (page.get_attribute(".sb-live", "title") or ""):
        bad(f"Live's tooltip doesn't name master's commit: {page.get_attribute('.sb-live', 'title')!r}")
    for gone in ("#staging-commit", "#staging-latest", ".sb-prod", ".sb-old", ".sb-sha"):
        if page.query_selector(gone):
            bad(f"the bar still has {gone}")
    if "Production" in page.text_content("#staging-bar"):
        bad("the bar still has a Production link")


def boxes(page):
    return page.evaluate("""() => Object.fromEntries([['tag', '.sb-tag'], ['pr', '#staging-pr'], ['live', '.sb-live'],
        ['previous', '.sb-previous'], ['current', '.sb-current'], ['edit', '#se-toggle']].map(([k, s]) => { const r = document.querySelector(s).getBoundingClientRect();
        return [k, { top: Math.round(r.top + r.height / 2), left: r.left, right: r.right, h: r.height }]; }))""")


def desktop_rows(page):
    b = boxes(page)
    if len({b[k]["top"] for k in b}) != 1:
        bad(f"on desktop the bar isn't one row: {b}")
    if not b["live"]["right"] <= b["previous"]["left"] < b["previous"]["right"] <= b["current"]["left"] < b["edit"]["left"]:
        bad("on desktop the order isn't Live, Previous, Current, then Edit at the right")


def phone_rows(page, width):
    b = boxes(page)
    if not b["tag"]["top"] == b["pr"]["top"] == b["edit"]["top"]:
        bad(f"at {width} px the STAGING badge, the PR list and Edit aren't on one row")
    if not (b["live"]["top"] == b["previous"]["top"] == b["current"]["top"] > b["pr"]["top"]):
        bad(f"at {width} px Live, Previous and Current aren't side by side under the PR list")
    if min(b[k]["h"] for k in ("pr", "live", "previous", "current", "edit")) < 44:
        bad(f"at {width} px a control is under 44 px tall")
    if page.evaluate("document.documentElement.scrollWidth > innerWidth"):
        bad(f"at {width} px the page scrolls sideways")
    shown = page.evaluate("[...document.querySelectorAll('#staging-pr option')].map(o => o.textContent)")
    if shown != ["#999", "#998"] or page.get_attribute("#staging-pr", "title") != "#999 · Check | the bar":
        bad(f"at {width} px the PR list shows {shown} with the tooltip {page.get_attribute('#staging-pr', 'title')!r}")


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
            if page.query_selector("#se-toggle") or page.query_selector(".sb-commits") or page.query_selector(".sb-live"):
                bad("the start page has Edit mode or commit buttons")
            if page.locator(".card").count() != 2:
                bad("the start page doesn't show one card per pull request")
            if "one tap away in the bar" not in page.text_content("main"):
                bad("the start page still points to a Commit list")

            page.goto(base + "/pr-999/aaaaaaa/#/home")
            page.wait_for_function("State.loaded")
            page.evaluate("setLang('en')")
            label = page.text_content("#footer")
            if "Staging · Showing PR #999 · commit aaaaaaa" not in label:
                bad(f"the footer reads {label!r}")
            commit_bar(page, "current")
            desktop_rows(page)
            editing(page)

            page.goto(base + "/pr-999/bbbbbbb/#/consumption")
            page.wait_for_function("State.loaded")
            commit_bar(page, "previous")

            # Live: master, with the bar for the pull request you came from, no Edit, and its own footer label.
            page.goto(base + "/pr-999/live/#/consumption")
            page.wait_for_function("State.loaded")
            page.evaluate("setLang('en')")
            commit_bar(page, "live")
            if page.query_selector("#se-toggle") or page.query_selector("#se-tools") or page.evaluate("typeof StagingEdit") != "undefined":
                bad("Live has Edit mode")
            label = page.text_content("#footer")
            if "Staging · Showing Live · commit ccccccc" not in label:
                bad(f"Live's footer reads {label!r}")
            if page.get_attribute("html", "data-pr"):
                bad("Live's copy carries a PR number")

            page.goto(base + "/pr-998/aaaaaaa/#/home")
            page.wait_for_function("State.loaded")
            if page.query_selector(".sb-previous") or not page.query_selector(".sb-current[aria-current]") or not page.query_selector(".sb-live"):
                bad("a pull request with one commit shows Previous, or not Live | Current")
            page.goto(base + "/pr-998/live/#/home")
            page.wait_for_function("State.loaded")
            if not page.query_selector(".sb-live[aria-current]"):
                bad("a pull request with one commit has no Live of its own")

            for width in (390, 360):
                phone = browser.new_context(viewport={"width": width, "height": 844})
                phone.route("https://**/*", lambda r: r.abort())
                pp = phone.new_page()
                pp.on("pageerror", lambda e: errors.append(str(e)))
                pp.goto(base + "/pr-999/aaaaaaa/#/home")
                pp.wait_for_function("State.loaded")
                phone_rows(pp, width)
                phone.close()
            browser.close()
        httpd.shutdown()
        for e in errors:
            bad(f"page error: {e}")
    if failures:
        sys.exit(f"{len(failures)} staging check(s) failed")
    print("All staging checks passed")


if __name__ == "__main__":
    main()
