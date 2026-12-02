#!/usr/bin/env python3
"""Checks the staging site's own parts (#183, #225) in a headless browser: tools/make_staging_site.py on a site built from this
checkout, and Edit mode (tools/staging_edit.js).

Builds a throwaway site the way deploy-staging.yml does (tools/collect_app_files.sh into BUILDS/<commit>/ for each commit
that changes the app, then make_staging_site.py --builds --live), serves it locally and checks: the start page (a card per
pull request, lowest number first, with Ready, Draft or No app change); the PR box (every pull request on focus, a number
matching the start of PR numbers, a word matching titles, no match, Enter opening a pull request on the page you're on, the
number only on a phone); the Commit list (the last commits, newest first, greyed when they change no app files, Latest and
behind · N or conflicts on the latest only, the commit shown ticked, the page kept); a pull request opening at its newest
commit that changes the app; a commit with no app change (its own footer, the blue note, the app it shares); a pull request
with no app change (no Edit, the note naming Live); Live (the last row of the Commit list: master's commit and the Live pill in the picker, the PR box empty, Edit greyed
out, its own footer); commits whose app code is older than the commit in the footer (#259: "Preview · PR #N" and a bare
version, both reading "Staging · PR #N · abc1234" in the footer and Settings → About, after a page change and in Spanish); the bar's rows at desktop and phone widths; in Edit mode, a text edit matched to its English and its Spanish
entry, an entry with {name} values and **bold**, text with no entry, a note, links not acting, the copied comment and its
closing check, Esc and Undo, the count, Clear; and that a production copy (--release) has none of it. No network: the app's
CDN scripts aren't needed for these checks and are refused.

  python3 tools/check_staging_site.py [--chrome PATH]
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

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
# A and B change the app, C is master (Live), D changes no app files (it shares A's app), E and F belong to a pull request
# with no app change.
A, B, C, D, E, F = ("a" * 40, "b" * 40, "c" * 40, "d" * 40, "e" * 40, "f" * 40)
# G and H change the app with older app code (#259): G's label has no commit, H's has no PR either.
G, H = "1" * 40, "2" * 40
failures = []


def bad(msg):
    failures.append(msg)
    print("FAIL:", msg)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def old_branch(tmp):
    """A checkout of a branch from before the icon files (#227): this checkout's app files without favicon.ico, icons/ or
    their links, so B's build is what staging gets from such a branch (#232)."""
    tree = tmp / "old-branch"
    (tree / "samples").mkdir(parents=True)
    (tree / "tools").mkdir()
    for d in ("js", "fonts", "reference", "fuel-prices"):
        shutil.copytree(ROOT / d, tree / d)
    shutil.copy2(ROOT / "samples" / "bills.json", tree / "samples")
    shutil.copy2(ROOT / "tools" / "collect_app_files.sh", tree / "tools")
    index = (ROOT / "index.html").read_text(encoding="utf-8")
    index = re.sub(r'<link rel="(?:icon|apple-touch-icon)"[^>]*>\n', "", index)
    # a released version and no PR number, so a --release copy gets as far as the icon files
    index = re.sub(r'data-version="[^"]*"', 'data-version="9.9.9"', re.sub(r'data-pr="[^"]*"', 'data-pr=""', index, count=1), count=1)
    (tree / "index.html").write_text(index, encoding="utf-8")
    return tree


def old_label_build(folder, before_pr_label):
    """#259: this checkout's build with the footer label as older app code had it. before_pr_label False: appLabel() with no
    commit, "Preview · PR #N" (before #187). True: no appLabel() at all, the footer and Settings → About writing the version
    straight in (before #121)."""
    subprocess.run(["bash", str(ROOT / "tools/collect_app_files.sh"), str(folder)], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
    def edit(name, old, new, count=0):
        f = folder / "js" / name
        text, n = re.subn(old, new, f.read_text(encoding="utf-8"), count=count, flags=re.S)
        if not n:
            sys.exit(f"old_label_build: {name} no longer matches {old!r}; update this check")
        f.write_text(text, encoding="utf-8")
    label = "" if before_pr_label else \
        "function appLabel() { const pr = appPr(); return pr ? 'Preview · PR #' + pr : 'EnergíaPR v' + appVersion(); }\n"
    edit("core.js", r"/\*\* The commit a staging preview.*?\nfunction appLabel\(\) \{.*?\n\}\n", label, 1)
    if before_pr_label:
        edit("ui.js", r"escapeHtml\(appLabel\(\)\)", "'EnergíaPR v' + escapeHtml(appVersion())")
        edit("views-settings.js", r"escapeHtml\(appLabel\(\)\)", "'EnergíaPR v' + escapeHtml(appVersion())")
    index = folder / "index.html"
    index.write_text(re.sub(r'data-pr="\d*"', 'data-pr=""', index.read_text(encoding="utf-8"), count=1), encoding="utf-8")


def build(site, tweak=None, extra=None):
    builds, live = site.parent / "builds", site.parent / "live-src"
    if extra:
        extra(builds)
    old = old_branch(site.parent)
    for folder, src in ((builds / A[:7], ROOT), (builds / B[:7], old), (live, ROOT)):
        subprocess.run(["bash", str(ROOT / "tools/collect_app_files.sh"), str(folder)],
                       cwd=src, check=True, stdout=subprocess.DEVNULL)
        # As on master and on a commit from before the PR number was set: no number, so the deploy writes the PR's own.
        index = folder / "index.html"
        index.write_text(re.sub(r'data-pr="\d*"', 'data-pr=""', index.read_text(encoding="utf-8"), count=1), encoding="utf-8")
    c = lambda sha, msg, day, app, same=None: {"sha": sha, "message": msg, "date": f"2026-11-{day}T16:00:00Z", "app": app, "same": same}
    prs = [{"number": 999, "title": "Check | the bar", "draft": False, "updated": "2026-11-23T12:00:00Z", "app": True,
            "behind": 3, "conflict": False,
            "commits": [c(D, "Set PR number #999", 23, False, A), c(A, "After", 23, True), c(B, "Before", 22, True)]},
           {"number": 998, "title": "One commit", "draft": True, "updated": "2026-11-21T12:00:00Z", "app": True,
            "behind": 0, "conflict": True, "commits": [c(A, "Only", 21, True)]},
           {"number": 997, "title": "Docs only", "draft": False, "updated": "2026-11-20T12:00:00Z", "app": False,
            "behind": None, "conflict": None,
            "commits": [c(E, "CHANGELOG entry", 20, False), c(F, "Docs", 19, False)]}]
    if tweak:
        tweak(prs)
    subprocess.run([sys.executable, str(ROOT / "tools/make_staging_site.py"), str(site), "--builds", str(builds),
                    "--live", str(live), "--live-sha", C, "--live-message", "v9.9.9: What production has"],
                   input=json.dumps(prs), text=True, check=True, stdout=subprocess.DEVNULL)
    return builds, live, prs


def own_tools(tmp):
    """#250: a PR that changes the staging tools has Edit even with no app change, and tools/staging_own_tools.sh puts its
    own build of its folder in place of master's; when its own tools fail, master's folder stays."""
    site = tmp / "own" / "site"
    site.parent.mkdir()
    def tools_pr(prs):
        prs[2].update(tools=True, head=E)   # #997: no app change, but it changes the staging tools
    builds, live, prs = build(site, tools_pr)
    page = lambda n, sha: (site / f"pr-{n}" / sha[:7] / "index.html").read_text(encoding="utf-8")
    if 'id="se-toggle"' not in page(997, E) or "StagingEdit" not in page(997, E):
        bad("a PR that changes the staging tools has no Edit, though it changes no app files")
    run = lambda n, src: subprocess.run(["bash", str(ROOT / "tools/staging_own_tools.sh"), str(site), str(n), str(src), str(builds),
                                         str(live), C, "v9.9.9: What production has"], input=json.dumps(prs), text=True,
                                        capture_output=True)
    # Its own tools: a copy of these with a mark in the Edit panel's script.
    own = tmp / "own" / "pr"
    shutil.copytree(ROOT / "tools", own / "tools")
    edit = own / "tools" / "staging_edit.js"
    edit.write_text("/* own staging tools */\n" + edit.read_text(encoding="utf-8"), encoding="utf-8")
    r = run(997, own)
    if r.returncode or "#997: shown with its own staging tools" not in r.stdout:
        bad(f"staging_own_tools.sh didn't build #997 with its own tools: {r.stdout}{r.stderr}")
    if "/* own staging tools */" not in page(997, E) or "/* own staging tools */" in page(999, A):
        bad("#997's folder doesn't hold its own tools, or another PR's does")
    # Tools that fail: master's folder stays, and the deploy goes on.
    broken = tmp / "own" / "broken"
    (broken / "tools").mkdir(parents=True)
    (broken / "tools" / "make_staging_site.py").write_text("raise SystemExit('broken on purpose')\n", encoding="utf-8")
    before = page(998, A)
    r = run(998, broken)
    if r.returncode or "keeps master's" not in r.stdout or "broken on purpose" not in r.stdout or page(998, A) != before:
        bad(f"when a PR's own tools fail, its folder doesn't keep master's, or the deploy stops: {r.stdout}{r.stderr}")


def old_labels(tmp, browser, errors):
    """#259: a commit whose app code is older than the commit in its label still reads "Staging · PR #N · abc1234", in the
    footer and Settings → About, after a page change and in Spanish; a copy with today's code doesn't get the fix."""
    site = tmp / "labels" / "site"
    site.parent.mkdir()
    def builds(folder):
        old_label_build(folder / G[:7], False)
        old_label_build(folder / H[:7], True)
    def add_pr(prs):
        prs.append({"number": 996, "title": "Old app code", "draft": False, "updated": "2026-11-18T12:00:00Z", "app": True,
                    "behind": 40, "conflict": False,
                    "commits": [{"sha": G, "message": "Preview label", "date": "2026-11-18T16:00:00Z", "app": True, "same": None},
                                {"sha": H, "message": "Version label", "date": "2026-11-12T16:00:00Z", "app": True, "same": None}]})
    build(site, add_pr, builds)
    for path, want in ((site / "pr-996" / G[:7], True), (site / "pr-996" / H[:7], True),
                       (site / "pr-999" / A[:7], False), (site / "pr-999" / "live", False)):
        if ("Staging only (#259)" in (path / "index.html").read_text(encoding="utf-8")) != want:
            bad(f"{path.relative_to(site)}: the old-label fix is {'missing' if want else 'there, though its app code is current'}")
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(site)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{httpd.server_address[1]}"
    page = browser.new_page()
    page.route("https://**/*", lambda r: r.abort())
    page.on("pageerror", lambda e: errors.append(str(e)))
    for sha, kind, about in ((G, "Preview · PR #N", True), (H, "EnergíaPR vX.Y.Z", False)):
        want, where = f"Staging · PR #996 · {sha[:7]}", f"a commit with the old {kind} label"
        page.goto(f"{base}/pr-996/{sha[:7]}/#/home")
        wait(page)
        footer(page, want, where)
        page.goto(f"{base}/pr-996/{sha[:7]}/#/settings")
        page.wait_for_function("location.hash === '#/settings' && !!document.querySelector('#footer span')")
        footer(page, want, f"{where}, after a page change")
        if about and want not in (page.text_content("#main") or ""):
            bad(f"{where}: Settings → About doesn't read {want!r}")
        page.evaluate("setLang('es')")
        footer(page, want, f"{where}, in Spanish")
        page.evaluate("setLang('en')")
        if "Preview" in page.text_content("#footer") or "EnergíaPR v" in page.text_content("#footer"):
            bad(f"{where}: the footer still has the old label: {page.text_content('#footer')!r}")
    page.close()
    httpd.shutdown()


def check_icons(site, tmp, page, base):
    """#232: a branch without the icon files still builds (B) and its copy has none; the site root has master's icon files,
    and the start page and the redirect pages link them; a release from such a branch is refused."""
    b = site / "pr-999" / B[:7]
    if (b / "favicon.ico").exists() or (b / "icons").exists():
        bad("the copy built from a branch without the icon files has some")
    for f in ("favicon.ico", "icons/icon.svg", "icons/apple-touch-icon.png"):
        if not (site / f).is_file():
            bad(f"the site root has no {f}")
        elif (site / f).read_bytes() != (ROOT / f).read_bytes():
            bad(f"the site root's {f} isn't master's (Live's)")
    want = ["/icons/icon.svg", "/favicon.ico", "/icons/apple-touch-icon.png"]
    for path in ("/", "/pr-999/index.html"):
        html_ = page.request.get(base + path).text()
        got = re.findall(r'<link rel="(?:icon|apple-touch-icon)" href="([^"]+)"', html_)
        if got != want:
            bad(f"{path} links the icons {got}, expected {want}")
    for href in want:
        r = page.request.get(base + href)
        if r.status != 200:
            bad(f"{href} returns {r.status} on the staging site")
    r = subprocess.run(["bash", str(ROOT / "tools/collect_app_files.sh"), str(tmp / "old-release"), "--release"],
                       cwd=tmp / "old-branch", capture_output=True, text=True)
    if r.returncode == 0 or "favicon.ico is missing" not in r.stdout:
        bad("a release from a branch without the icon files isn't refused")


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
    page.mouse.move(0, 400)                       # off the button, so its hover doesn't count
    edit_button(page, True)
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
    page.mouse.move(0, 400)
    edit_button(page, False)
    page.hover("#se-toggle")
    tipbox = page.evaluate("""() => { const s = getComputedStyle(document.querySelector('#se-toggle'), '::after');
        const r = document.querySelector('#se-toggle').getBoundingClientRect();
        return { content: s.content, right: r.right, width: parseFloat(s.width) + parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) }; }""")
    if tipbox["content"] != '"Open edit panel"' or tipbox["right"] - tipbox["width"] < 0:
        bad(f"hovering Edit doesn't show 'Open edit panel' inside the window: {tipbox}")
    if page.evaluate("getComputedStyle(document.querySelector('#se-toggle')).backgroundColor") != "rgb(242, 245, 247)":
        bad("hovering Edit doesn't turn it light grey")
    # Esc turns Edit off, but only once no text is being edited.
    page.click("#se-toggle")
    page.mouse.move(0, 400)
    page.keyboard.press("Escape")
    if page.get_attribute("#se-toggle", "aria-pressed") != "false" or page.is_visible("#se-tools"):
        bad("Esc doesn't turn Edit off")
    page.click("#se-toggle")
    leaf = page.evaluate("""() => { for (const el of document.querySelectorAll('#main *'))
        if (!el.children.length && el.textContent.trim().length > 3 && el.offsetParent) { el.setAttribute('data-check', 'esc'); return true; }
        return false; }""")
    if leaf:
        page.click("[data-check=esc]")
        page.keyboard.press("Escape")
        if page.get_attribute("#se-toggle", "aria-pressed") != "true":
            bad("Esc while editing text turns Edit off instead of undoing that edit first")
        page.keyboard.press("Escape")
        if page.get_attribute("#se-toggle", "aria-pressed") != "false":
            bad("a second Esc after undoing a text edit doesn't turn Edit off")
    else:
        bad("no text on the page to check Esc with")
        page.click("#se-toggle")
    # Esc closes the app's own Word guide, or a note being typed, and leaves Edit on; the next Esc turns it off.
    page.click("#se-toggle")
    page.evaluate("UI.togglePanel(true)")
    page.keyboard.press("Escape")
    if page.evaluate("UI._panelOpen") or page.get_attribute("#se-toggle", "aria-pressed") != "true":
        bad("Esc with the Word guide open doesn't close only the guide, leaving Edit on")
    page.keyboard.press("Escape")
    if page.get_attribute("#se-toggle", "aria-pressed") != "false":
        bad("Esc after closing the Word guide doesn't turn Edit off")
    page.click("#se-toggle")
    page.click("#main h1, #main h2", modifiers=["Alt"])
    page.focus("#se-pop textarea")
    page.keyboard.type("x")
    page.keyboard.press("Escape")
    if page.query_selector("#se-pop") or page.get_attribute("#se-toggle", "aria-pressed") != "true":
        bad("Esc while typing a note doesn't close only the note, leaving Edit on")
    page.keyboard.press("Escape")
    if page.get_attribute("#se-toggle", "aria-pressed") != "false":
        bad("Esc after closing a note doesn't turn Edit off")
    # The same for a round header button showing its name (js/init.js hides that tooltip).
    page.click("#se-toggle")
    page.hover(".header .btn.round")
    if not page.evaluate("[...document.querySelectorAll('.header .btn.round .tag-tip')].some(t => t.getClientRects().length)"):
        bad("no round header button's name shows on hover, to check Esc with")
    page.keyboard.press("Escape")
    if page.get_attribute("#se-toggle", "aria-pressed") != "true":
        bad("Esc with a round header button's name showing turns Edit off instead of hiding only the name")
    page.keyboard.press("Escape")
    if page.get_attribute("#se-toggle", "aria-pressed") != "false":
        bad("Esc after hiding a round header button's name doesn't turn Edit off")
    page.mouse.move(0, 400)
    if page.evaluate("Object.keys(localStorage).some(k => k.indexOf('staging') >= 0)"):
        bad("Edit mode wrote to the app's saved data (localStorage)")


def edit_button(page, on, phone=False):
    """The Edit panel button (#244): icon only (on a phone, with its words beside it), white with a grey border, its arrow and tooltip following the state."""
    tip = "Close edit panel" if on else "Open edit panel"
    b = page.evaluate("""() => { const b = document.querySelector('#se-toggle'), s = getComputedStyle(b),
        svgs = [...b.querySelectorAll('svg')].filter(v => getComputedStyle(v).display !== 'none'),
        a = svgs[0] && svgs[0].querySelector('[class^=se-arrow]');
        const l = b.querySelector('.se-tlabel');
        return { text: l && getComputedStyle(l).display !== 'none' ? l.textContent : '', hidden: b.textContent.replace(l ? l.textContent : '', '').trim(), label: b.getAttribute('aria-label'), tip: b.dataset.tip, bg: s.backgroundColor,
                 border: s.borderTopColor, color: s.color, w: b.offsetWidth, h: b.offsetHeight, svgs: svgs.length,
                 phone: svgs[0] && svgs[0].classList.contains('sb-phone'), flip: a && getComputedStyle(a).transform }; }""")
    if b["hidden"] or b["svgs"] != 1:
        bad(f"the Edit button doesn't hold one icon and only its label: {b}")
    if not phone and (b["text"] or b["w"] != b["h"]):
        bad(f"on desktop the Edit button isn't one square icon with no words: {b}")
    if phone and b["text"] != tip:
        bad(f"on a phone the Edit button's words read {b['text']!r}, not {tip!r}")
    if b["label"] != tip or b["tip"] != tip:
        bad(f"with Edit {'on' if on else 'off'} the button's label and tooltip read {b['label']!r} / {b['tip']!r}, not {tip!r}")
    if b["bg"] != "rgb(255, 255, 255)" or b["border"] != "rgb(195, 205, 214)":
        bad(f"the Edit button isn't white with a grey border while {'on' if on else 'off'}: {b}")
    if b["color"] != "rgb(31, 92, 158)":
        bad(f"the Edit icon's colour while {'on' if on else 'off'} is {b['color']}")
    if b["phone"] != phone:
        bad(f"the Edit icon shown is the {'phone' if b['phone'] else 'desktop'} one")
    if (b["flip"] not in (None, "none")) != on:
        state, verb = ("on", "isn't") if on else ("off", "is")
        bad(f"the Edit icon's arrow {verb} flipped while Edit is {state}: {b['flip']}")


def bar_line(page, where):
    """The bar's bottom edge is a plain 4 px blue line, not the work-zone stripe (#243)."""
    after = page.evaluate("""() => { const s = getComputedStyle(document.querySelector('#staging-bar'), '::after');
        return [s.height, s.backgroundColor, s.backgroundImage]; }""")
    if after != ["4px", "rgb(31, 92, 158)", "none"]:
        bad(f"{where} the bar's bottom line is {after}, not a 4 px blue line")


def wait(page):
    page.wait_for_function("State.loaded")
    page.evaluate("setLang('en')")


def footer(page, want, where):
    label = page.text_content("#footer")
    if want not in label:
        bad(f"{where}: the footer reads {label!r}, expected {want!r}")


def pr_box(page, base):
    """The PR box: every pull request on focus, numbers matching the start of PR numbers, words matching titles."""
    rows = lambda: page.evaluate("[...document.querySelectorAll('#staging-prs .sb-row')].map(r => r.querySelector('.sb-num').textContent + '|' + r.querySelector('.sb-pill').textContent + '|' + r.className.includes('sb-grey'))")
    if page.input_value("#staging-pr") != "#999 · Check | the bar":
        bad(f"the closed PR box reads {page.input_value('#staging-pr')!r}")
    page.click("#staging-pr")
    want = ["#997|No app change|true", "#998|Draft|false", "#999|Ready|false"]
    if page.is_hidden("#staging-prs") or rows() != want:
        bad(f"on focus the PR list shows {rows()}, expected {want}")
    if "3 open PRs" not in page.text_content("#staging-prs .sb-head"):
        bad("the PR list doesn't count the open PRs")
    if not page.query_selector("#sb-pr-999 .sb-tick svg"):
        bad("the PR you're on isn't ticked")
    page.fill("#staging-pr", "998")
    if [r.split("|")[0] for r in rows()] != ["#998"]:
        bad(f"typing 998 shows {rows()}")
    page.fill("#staging-pr", "#99")
    if len(rows()) != 3:
        bad(f"typing #99 doesn't match the start of every PR number: {rows()}")
    page.fill("#staging-pr", "commit")
    if [r.split("|")[0] for r in rows()] != ["#998"] or not page.query_selector("#staging-prs mark"):
        bad(f"typing a word from a title shows {rows()}, or doesn't mark it")
    page.fill("#staging-pr", "xyz")
    if "No open PR matches" not in page.text_content("#staging-prs"):
        bad("no match doesn't say so")
    page.keyboard.press("Escape")
    if page.is_visible("#staging-prs") or page.input_value("#staging-pr") != "#999 · Check | the bar":
        bad("Esc doesn't close the PR list and put the PR back")
    page.click("#staging-pr")
    page.keyboard.type("998")
    page.keyboard.press("Enter")
    page.wait_for_url("**/pr-998/aaaaaaa/#/consumption")
    wait(page)


def commit_list(page, here, n=999):
    """The Commit list: the last commits as links, newest first, greyed when they change no app files, the one shown ticked."""
    page.click("#staging-commit")
    if page.is_hidden("#staging-commits"):
        bad("the Commit list doesn't open")
    got = page.evaluate("""() => [...document.querySelectorAll('#staging-commits a')].map(a => [a.getAttribute('href'),
        a.className.includes('sb-grey'), a.hasAttribute('aria-current'), [...a.querySelectorAll('.sb-pill, .sb-livepill')].map(p => p.textContent).join(',')])""")
    page.keyboard.press("Escape")
    return got


def rows_at(page):
    return page.evaluate("""() => Object.fromEntries([['pr', '#staging-pr'], ['commit', '#staging-commit'],
        ['edit', '#se-toggle']].filter(([k, s]) => document.querySelector(s)).map(([k, s]) => { const r = document.querySelector(s).getBoundingClientRect();
        return [k, { top: Math.round(r.top + r.height / 2), left: r.left, right: r.right, h: r.height }]; }))""")


def desktop_rows(page):
    b = rows_at(page)
    if len({b[k]["top"] for k in b}) != 1:
        bad(f"on desktop the bar isn't one row: {b}")
    if not b["pr"]["right"] < b["commit"]["left"] < b["commit"]["right"] < b["edit"]["left"]:
        bad("on desktop the order isn't PR, Commit, then Edit at the right")
    if page.query_selector("#staging-bar .sb-tag") or "STAGING" in page.text_content("#staging-bar").upper().split("PR")[0]:
        bad("the bar still has a Staging badge")


def phone_rows(page, width):
    b = rows_at(page)
    if not (b["edit"]["top"] > b["commit"]["top"] > b["pr"]["top"]):
        bad(f"at {width} px the rows aren't PR, then Commit, then Edit on its own row: {b}")
    if b["edit"]["right"] - b["edit"]["left"] < width - 2 * 12 - 1 or b["commit"]["right"] - b["commit"]["left"] < width / 2:
        bad(f"at {width} px Edit doesn't fill its row, or Commit doesn't widen to its own: {b}")
    if min(b[k]["h"] for k in b) < 44:
        bad(f"at {width} px a control is under 44 px tall")
    if page.evaluate("document.documentElement.scrollWidth > innerWidth"):
        bad(f"at {width} px the page scrolls sideways")
    if page.input_value("#staging-pr") != "#999" or page.get_attribute("#staging-pr", "title") != "#999 · Check | the bar":
        bad(f"at {width} px the PR box reads {page.input_value('#staging-pr')!r}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chrome", help="path to a Chrome/Chromium binary (default: Playwright's)")
    args = ap.parse_args()
    with tempfile.TemporaryDirectory() as t:
        tmp = pathlib.Path(t)
        site = tmp / "site"
        build(site)
        check_production(tmp)
        own_tools(tmp)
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

            check_icons(site, tmp, page, base)
            old_labels(tmp, browser, errors)
            page.goto(base + "/")
            if page.query_selector("#se-toggle") or page.query_selector("#staging-commit"):
                bad("the start page has Edit mode, a Commit list or Live")
            cards = page.evaluate("[...document.querySelectorAll('.card')].map(c => c.querySelector('.num').textContent + '|' + c.querySelector('.sb-pill').textContent)")
            if cards != ["#997|No app change", "#998|Draft", "#999|Ready"]:
                bad(f"the start page's cards are {cards}")

            # A pull request opens at its newest commit that changes the app, on the page you asked for.
            page.goto(base + "/pr-999/#/home")
            page.wait_for_url("**/pr-999/aaaaaaa/#/home")
            wait(page)
            footer(page, "Staging · PR #999 · aaaaaaa", "PR #999")
            got = commit_list(page, "aaaaaaa")
            want = [["/pr-999/ddddddd/#/home", True, False, "Latest,behind · 3"], ["/pr-999/aaaaaaa/#/home", False, True, ""],
                    ["/pr-999/bbbbbbb/#/home", False, False, ""], ["/pr-999/live/#/home", False, False, "Live"]]
            if got != want:
                bad(f"the Commit list is {got}, expected {want}")
            if page.query_selector(".sb-note"):
                bad("a commit that changes the app shows the no-app-change note")
            if page.text_content("#staging-commits .sb-head") != "Last 3 commits + live (master)":
                bad(f"the Commit list's top line reads {page.text_content('#staging-commits .sb-head')!r}")
            if not page.query_selector("#staging-commits .sb-sep + a[href^='/pr-999/live/']") or page.query_selector(".sb-live, .sb-foot"):
                bad("Live isn't the last row of the Commit list, under a line, or there's still a Live button or a bottom line")
            desktop_rows(page)
            bar_line(page, "on desktop")
            edit_button(page, False)
            editing(page)

            # A commit with no app change: its own footer, greyed in the list, the blue note naming the app it shares.
            page.goto(base + "/pr-999/ddddddd/#/consumption")
            wait(page)
            footer(page, "Staging · PR #999 · ddddddd", "a commit with no app change")
            note = page.text_content(".sb-note") or ""
            if "ddddddd changes no app files, so this is the same app as aaaaaaa." not in note:
                bad(f"the note on a commit with no app change reads {note!r}")
            if "sb-grey" not in (page.get_attribute("#staging-commit", "class") or "") or not page.query_selector("#se-toggle"):
                bad("a commit with no app change isn't greyed in the Commit button, or has no Edit")
            if page.get_attribute("html", "data-pr") != "999":
                bad("a commit with no app change doesn't carry the PR's number")

            # Live, picked from the Commit list: master's commit in the picker with the Live pill, the PR box empty, Edit greyed out.
            page.click("#staging-commit")
            page.click("#staging-commits a[href^='/pr-999/live/']")
            page.wait_for_url("**/pr-999/live/#/consumption")
            wait(page)
            face = page.text_content("#staging-commit") or ""
            if not ("ccccccc" in face and "master" in face and "Live" in face):
                bad(f"on Live the Commit picker reads {face!r}")
            if page.input_value("#staging-pr") != "" or "sb-has-pr" in (page.get_attribute("#staging-bar", "class") or ""):
                bad(f"on Live the PR box reads {page.input_value('#staging-pr')!r}, not its placeholder")
            if not page.is_disabled("#se-toggle") or page.query_selector("#se-tools") or page.evaluate("typeof StagingEdit") != "undefined":
                bad("on Live Edit isn't greyed out, or Edit mode is there")
            if page.get_attribute("#se-toggle", "data-tip") != "Edit panel isn’t available on Live" \
                    or page.evaluate("getComputedStyle(document.querySelector('#se-toggle')).color") != "rgb(169, 182, 194)":
                bad("on Live the Edit button's tooltip or greyed icon is wrong")
            footer(page, "Staging · Live · ccccccc", "Live")
            if page.get_attribute("html", "data-pr"):
                bad("Live's copy carries a PR number")
            got = commit_list(page, "", 999)
            if [g[2] for g in got] != [False, False, False, True]:
                bad(f"on Live the Live row isn't the one ticked: {got}")
            page.click("#staging-commit")
            page.click("#staging-commits a[href^='/pr-999/ddddddd/']")
            page.wait_for_url("**/pr-999/ddddddd/#/consumption")
            wait(page)

            # The PR box, ending on #998: a pull request with one commit, which conflicts with master.
            page.goto(base + "/pr-999/aaaaaaa/#/consumption")
            wait(page)
            pr_box(page, base)
            got = commit_list(page, "aaaaaaa", 998)
            if got != [["/pr-998/aaaaaaa/#/consumption", False, True, "Latest,conflicts"], ["/pr-998/live/#/consumption", False, False, "Live"]]:
                bad(f"#998's Commit list is {got}")

            # A pull request with no app change: listed, no Edit, the note naming Live.
            page.goto(base + "/pr-997/#/home")
            page.wait_for_url("**/pr-997/eeeeeee/#/home")
            wait(page)
            footer(page, "Staging · PR #997 · eeeeeee", "a PR with no app change")
            if page.query_selector("#se-toggle") or page.evaluate("typeof StagingEdit") != "undefined":
                bad("a PR with no app change has Edit mode")
            if "same app as Live (ccccccc)" not in (page.text_content(".sb-note") or ""):
                bad(f"a PR with no app change's note reads {page.text_content('.sb-note')!r}")
            got = commit_list(page, "eeeeeee", 997)
            if [g[1] for g in got] != [True, True, False]:
                bad(f"a PR with no app change's commits aren't all greyed: {got}")

            for width in (390, 360):
                phone = browser.new_context(viewport={"width": width, "height": 844})
                phone.route("https://**/*", lambda r: r.abort())
                pp = phone.new_page()
                pp.on("pageerror", lambda e: errors.append(str(e)))
                pp.goto(base + "/pr-999/aaaaaaa/#/home")
                pp.wait_for_function("State.loaded")
                phone_rows(pp, width)
                bar_line(pp, f"at {width} px")
                edit_button(pp, False, phone=True)
                pp.click("#se-toggle")
                pp.mouse.move(0, 600)
                edit_button(pp, True, phone=True)
                pp.click("#se-toggle")
                pp.click("#staging-commit")
                box = pp.evaluate("(() => { const r = document.querySelector('#staging-commits').getBoundingClientRect(); return [r.left, r.right, innerWidth]; })()")
                if not (box[0] >= 0 and box[1] <= box[2]):
                    bad(f"at {width} px the Commit list runs off the screen: {box}")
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
