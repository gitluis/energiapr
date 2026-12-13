#!/usr/bin/env python3
"""Checks the staging site's own parts (#183, #225) in a headless browser: tools/make_staging_site.py on a site built from this
checkout, and Edit mode (tools/staging_edit.js).

Builds a throwaway site the way deploy-staging.yml does (tools/collect_app_files.sh into BUILDS/<commit>/ for each commit
that changes the app, then make_staging_site.py --builds --live), serves it locally and checks: the start page (a card per
pull request, lowest number first, with Ready or a soft blue Draft, a pull request with no app change greyed, #273; its
number linking to GitHub, its title to staging, its Summary and the issues it closes, a list from before #272 without
them; #272; staging_prs.py's Closes and Summary, however a description writes its Closes lines, #283); the All PRs button (#274: back to the start page from a pull request and Live, marked and not a link on
the start page, at the bar's left on desktop and on its own row on a phone); on a phone with the Edit panel open, the bar
showing only its button (#275); the PR box (every pull request on focus, a number
matching the start of PR numbers, a word matching titles, no match, Enter opening a pull request on the page you're on, the
number only on a phone; "PR" and "Commit" inside their boxes, #262); the Commit list (the last commits, newest first, greyed when they change no app files, Latest and
behind · N or conflicts on the latest only, the commit shown ticked, the page kept); a pull request opening at its newest
commit that changes the app; a commit with no app change (its own footer, the blue note: the app it shares, what it changes
and a link to it on GitHub, #261), also one before any app change in its pull request (production's app); a pull request
with no app change (no Edit, the note naming production and what the pull request changes, with a link to its files); Live (the last row of the Commit list: master's commit and the Live pill in the picker, the PR box empty, Edit greyed
out, its own footer); commits whose app code is older than the commit in the footer (#259: "Preview · PR #N" and a bare
version, both reading "Staging · PR #N · abc1234" in the footer and Settings → About, after a page change and in Spanish); the bar's rows at desktop and phone widths; in Edit mode, a text edit matched to its English and its Spanish
entry, an entry with {name} values and **bold**, text with no entry, a note, links not acting, the copied comment and its
closing check, Esc and Undo, the count, Clear; the Chart section (#210) on Home's and Consumption's charts, with the example
bills: the search, the closed groups, each kind of setting applied to the drawn chart, the Charts table in the copy, settings
kept through Explain and a reload, Undo and Reset, and the Chart tab on a phone; and that a production copy (--release) has
none of it. No network: the app's CDN scripts are refused, except Chart.js for the chart checks, served from --chartjs
when given (offline runs), else fetched from its pinned CDN address.

  python3 tools/check_staging_site.py [--chrome PATH] [--chartjs PATH]
"""
import argparse
import functools
import http.server
import json
import os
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
# with no app change, and G changes no app files and comes before any app change in its pull request (it shares Live's).
A, B, C, D, E, F, G = ("a" * 40, "b" * 40, "c" * 40, "d" * 40, "e" * 40, "f" * 40, "1" * 40)
# OLD_P and OLD_V change the app with older app code (#259): OLD_P's label has no commit, OLD_V's has no PR either.
OLD_P, OLD_V = "2" * 40, "3" * 40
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
        # Settings → About read the version through its own string then, 'set.about.version' ("EnergíaPR v{v}").
        edit("views-settings.js", r"escapeHtml\(appLabel\(\)\)", "escapeHtml(t('set.about.version', { v: appVersion() }))")
        edit("i18n/settings.js", r"(    'set\.about\.title': 'About',\n)", "\\1    'set.about.version': 'EnergíaPR v{v}',\n", 1)
        edit("i18n/settings.js", r"(    'set\.about\.title': 'Acerca de',\n)", "\\1    'set.about.version': 'EnergíaPR v{v}',\n", 1)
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
    def c(sha, msg, day, app, same=None, files=None):
        out = {"sha": sha, "message": msg, "date": f"2026-11-{day}T16:00:00Z", "app": app, "same": same}
        if files is not None:   # what a commit with no app change changes (#261)
            out["files"] = files
        return out
    prs = [{"number": 999, "title": "Check | the bar", "draft": False, "updated": "2026-11-23T12:00:00Z", "app": True,
            "behind": 3, "conflict": False, "url": "https://github.com/gitluis/energiapr/pull/999",
            "summary": "The bar <b>checks</b> & every card", "closes": [12, 34],
            "commits": [c(D, "Set PR number #999", 23, False, A, ["index.html"]), c(A, "After", 23, True), c(B, "Before", 22, True)]},
           {"number": 998, "title": "One commit", "draft": True, "updated": "2026-11-21T12:00:00Z", "app": True,
            "behind": 0, "conflict": True,
            "commits": [c(A, "Only", 21, True), c(G, "Docs first", 21, False, None, ["docs/DESIGN.md", "CHANGELOG.md"])]},
           {"number": 997, "title": "Docs only", "draft": False, "updated": "2026-11-20T12:00:00Z", "app": False,
            "behind": None, "conflict": None,
            "files": ["docs/DESIGN.md", "README.md", ".claude/skills/review-qa/SKILL.md", "tools/check_staging_site.py", "CHANGELOG.md"],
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
        old_label_build(folder / OLD_P[:7], False)
        old_label_build(folder / OLD_V[:7], True)
    def add_pr(prs):
        prs.append({"number": 996, "title": "Old app code", "draft": False, "updated": "2026-11-18T12:00:00Z", "app": True,
                    "behind": 40, "conflict": False,
                    "commits": [{"sha": OLD_P, "message": "Preview label", "date": "2026-11-18T16:00:00Z", "app": True, "same": None},
                                {"sha": OLD_V, "message": "Version label", "date": "2026-11-12T16:00:00Z", "app": True, "same": None}]})
    build(site, add_pr, builds)
    for path, want in ((site / "pr-996" / OLD_P[:7], True), (site / "pr-996" / OLD_V[:7], True),
                       (site / "pr-999" / A[:7], False), (site / "pr-999" / "live", False)):
        if ("Staging only (#259)" in (path / "index.html").read_text(encoding="utf-8")) != want:
            bad(f"{path.relative_to(site)}: the old-label fix is {'missing' if want else 'there, though its app code is current'}")
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(site)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{httpd.server_address[1]}"
    page = browser.new_page()
    page.route("https://**/*", lambda r: r.abort())
    page.on("pageerror", lambda e: errors.append(str(e)))
    for sha, kind in ((OLD_P, "Preview · PR #N"), (OLD_V, "EnergíaPR vX.Y.Z")):
        want, where = f"Staging · PR #996 · {sha[:7]}", f"a commit with the old {kind} label"
        page.goto(f"{base}/pr-996/{sha[:7]}/#/home")
        wait(page)
        footer(page, want, where)
        page.goto(f"{base}/pr-996/{sha[:7]}/#/settings")
        page.wait_for_function("location.hash === '#/settings' && !!document.querySelector('#footer span')")
        footer(page, want, f"{where}, after a page change")
        if want not in (page.text_content("#main") or "") or "EnergíaPR v" in (page.text_content("#main") or ""):
            bad(f"{where}: Settings → About doesn't read {want!r}")
        page.evaluate("setLang('es')")
        footer(page, want, f"{where}, in Spanish")
        if want not in (page.text_content("#main") or ""):
            bad(f"{where}: Settings → About doesn't read {want!r} in Spanish")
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
    # #293: LICENSE is optional the same way (served as LICENSE.txt), and a release must have it.
    if (b / "LICENSE.txt").exists():
        bad("the copy built from a branch without LICENSE has a LICENSE.txt")
    shutil.copy2(ROOT / "favicon.ico", tmp / "old-branch")
    shutil.copytree(ROOT / "icons", tmp / "old-branch" / "icons")
    r = subprocess.run(["bash", str(ROOT / "tools/collect_app_files.sh"), str(tmp / "old-release-2"), "--release"],
                       cwd=tmp / "old-branch", capture_output=True, text=True)
    shutil.rmtree(tmp / "old-branch" / "icons")
    (tmp / "old-branch" / "favicon.ico").unlink()
    if r.returncode == 0 or "LICENSE is missing" not in r.stdout:
        bad("a release from a branch without LICENSE isn't refused")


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


def find_text(page, lang, tag):
    """Tag the first leaf in the app whose text is exactly one entry in that language; its key."""
    return page.evaluate("""([l, tag]) => {
        const d = I18N.dict[l], byText = {};
        Object.keys(d).forEach(k => { if (typeof d[k] === 'string' && !/[{*]/.test(d[k])) (byText[d[k].trim()] = byText[d[k].trim()] || []).push(k); });
        for (const el of document.querySelectorAll('#main *, #footer *')) {
          if (el.children.length) continue;
          const keys = byText[el.textContent.trim()];
          if (keys && keys.length === 1 && el.offsetParent) { el.setAttribute('data-check', tag); return keys[0]; }
        }
        return null;
    }""", [lang, tag])


def color(page, sel):
    return page.evaluate("s => getComputedStyle(document.querySelector(s)).color", sel)


def editing(page):
    """The Edit panel (#246) on the PR copy, desktop: text, style, notes, copy, undo, reset, in English then Spanish."""
    if page.is_visible("#se-panel"):
        bad("the Edit panel shows while Edit is off")
    page.click("#se-toggle")
    page.mouse.move(0, 400)                       # off the button, so its hover doesn't count
    edit_button(page, True)
    box = page.evaluate("""() => { const r = document.querySelector('#se-panel').getBoundingClientRect();
        return [Math.round(r.left), Math.round(r.width), Math.round(r.top), getComputedStyle(document.body).marginRight, innerWidth]; }""")
    if page.is_hidden("#se-panel") or box[1] != 380 or box[0] != box[4] - 380 or box[2] != 0 or box[3] != "380px":
        bad(f"the Edit panel isn't a 380 px panel on the right that pushes the page aside: {box}")
    if "anything on the page to change it" not in (page.text_content("#se-panel") or ""):
        bad("the open panel doesn't say to click anything on the page")
    if page.text_content("#se-count") != "No changes yet" or not (page.is_disabled("#se-copy") and page.is_disabled("#se-reset") and page.is_disabled("#se-undo")):
        bad("with no changes, the footer doesn't read 'No changes yet' with Undo, Reset and Copy greyed out")

    # Text: a fixed English text, matched to its entry; Put back.
    key = find_text(page, "en", "en")
    if not key:
        bad("no English text on the page matches one entry")
        return
    was = page.text_content("[data-check=en]")
    page.click("[data-check=en]")
    if page.input_value("#se-text") != was or key not in (page.text_content("#se-panel .se-entry") or ""):
        bad(f"picking a text doesn't show it and its entry {key} in the panel")
    page.fill("#se-text", "Checked text")
    edits = page.evaluate("StagingEdit.data().edits")
    if page.text_content("[data-check=en]") != "Checked text" or not (len(edits) == 1 and edits[0]["keys"] == [key] and edits[0]["lang"] == "en" and edits[0]["after"] == "Checked text"):
        bad(f"an English edit isn't shown on the page or matched to {key}: {edits}")
    page.click("#se-putback")
    if page.text_content("[data-check=en]") != was or page.evaluate("StagingEdit.data().edits").__len__():
        bad("Put back doesn't bring back the text's own words")
    page.fill("#se-text", "Checked text again")
    edits = page.evaluate("StagingEdit.data().edits")
    if not (len(edits) == 1 and edits[0]["after"] == "Checked text again" and edits[0]["before"] == page.evaluate("k => I18N.dict.en[k].trim()", key)):
        bad(f"editing a text again doesn't keep one edit for {key}: {edits}")

    # An entry with {name} values and **bold**; a number from the bills; text with no entry; a chart; two of one kind.
    page.evaluate("""() => {
        I18N.add({ en: { 'check.staging': 'Hello {name}, **you** have {n} bills' } });
        const add = (tag, id, html, cls) => { const e = document.createElement(tag); e.id = id; e.innerHTML = html; if (cls) e.className = cls;
          document.querySelector('#main').appendChild(e); return e; };
        add('p', 'check-vars', 'Hello Ana, <strong>you</strong> have 3 bills');
        add('p', 'check-number', 'Account ending 0000 · 123 kWh');
        add('p', 'check-loose', 'Words with no entry');
        add('canvas', 'check-chart', '');
        add('span', 'check-a', 'First of a kind', 'check-kind');
        add('span', 'check-b', 'Second of a kind', 'check-kind').style.color = '#2C3B49';   // a kind that doesn't all look alike
    }""")
    page.click("#check-vars")
    page.fill("#se-text", "Hi Ana, **you** own 3 bills")
    e = [x for x in page.evaluate("StagingEdit.data().edits") if x["keys"] == ["check.staging"]]
    if not e or e[0]["after"] != "Hi {name}, **you** own {n} bills" or e[0]["before"] != "Hello {name}, **you** have {n} bills" \
            or page.inner_html("#check-vars") != "Hi Ana, <strong>you</strong> own 3 bills":
        bad(f"an entry with values and bold doesn't come back as an entry, or isn't shown in bold: {e}")
    page.click("#check-number")
    if page.query_selector("#se-text") or "comes from the bills" not in (page.text_content("#se-panel") or ""):
        bad("a number from the bills can be edited, or the panel doesn't say why not")
    page.click("#check-loose")
    page.fill("#se-text", "Changed words")
    loose = [x for x in page.evaluate("StagingEdit.data().edits") if not x["keys"]]
    if len(loose) != 1 or loose[0]["after"] != "Changed words" or "No entry" not in (page.text_content("#se-panel .se-entry") or ""):
        bad(f"text with no entry isn't kept, or isn't marked as having none: {loose}")
    page.click("#check-chart")
    if page.query_selector("#se-text") or "hasn\u2019t drawn" not in (page.text_content("#se-panel") or ""):
        bad("a chart has a text box, or a chart that didn't draw doesn't say it has no settings")

    # Style, All like this: one rule for the kind, everywhere; Before is what it showed.
    page.click("#check-a")
    if page.input_value("#se-scope") != "all" or "All “check-kind” elements (2 on this page)" not in (page.text_content("#se-scope") or ""):
        bad(f"Applies to doesn't default to All like this with its count: {page.text_content('#se-scope')!r}")
    if not page.evaluate("document.querySelector('#check-b').classList.contains('se-like')"):
        bad("the others of its kind aren't outlined")
    mixed = page.text_content("#se-panel .se-mixed") or ""
    if "These 2 don\u2019t all use the same text colour now (2 different)" not in mixed:
        bad(f"a kind whose elements don't all look alike isn't flagged before the change: {mixed!r}")
    page.click("#se-panel .se-sw[data-p=color][data-v='#1F5C9E']")
    if "These 2 didn\u2019t all use the same text colour (2 different)" not in (page.text_content("#se-panel") or ""):
        bad("after the change, the panel no longer says they didn't all look alike")
    if "All like this (they had 2 different)" not in page.evaluate("StagingEdit.markdown()"):
        bad("the copied comment doesn't say the kind didn't all look alike")
    if color(page, "#check-a") != "rgb(31, 92, 158)" or color(page, "#check-b") != "rgb(31, 92, 158)":
        bad("All like this doesn't change every element of the kind")
    if not page.query_selector("#se-panel #se-l-color .se-dot"):
        bad("a changed property isn't marked")
    page.click("#se-panel [data-step=size][data-d='1']")
    g = page.evaluate("StagingEdit.data().groups['.check-kind']")
    if not g or g["after"].get("color") != "#1F5C9E" or g["after"].get("size") != g["before"].get("size", 0) + 1:
        bad(f"the kind's change isn't kept as Before and After: {g}")
    # This one only: an exception on that element alone, which follows it when the page renders again.
    page.select_option("#se-scope", "one")
    if "An exception" not in (page.text_content("#se-panel .se-scope") or ""):
        bad("This one only doesn't say it's an exception")
    page.click("#se-panel .se-sw[data-p=color][data-v='#B5474B']")
    if color(page, "#check-a") != "rgb(181, 71, 75)" or color(page, "#check-b") != "rgb(31, 92, 158)":
        bad("This one only doesn't change that element alone")
    page.evaluate("""() => { const m = document.querySelector('#main'), a = m.querySelector('#check-a'), b = m.querySelector('#check-b');
        const a2 = a.cloneNode(true), b2 = b.cloneNode(true); a2.removeAttribute('style'); a2.removeAttribute('data-se-one');
        a.remove(); b.remove(); m.appendChild(a2); m.appendChild(b2); }""")
    page.wait_for_timeout(150)
    if color(page, "#check-a") != "rgb(181, 71, 75)":
        bad("an exception is lost when the page renders again")
    # Any colour: a # code, checked; one that isn't the app's is a New colour.
    page.click("#check-a")
    page.click("#se-panel [data-pickfor=color]")
    page.fill("#se-hex-color", "#12")
    page.dispatch_event("#se-hex-color", "change")
    if page.is_hidden("#se-err-color"):
        bad("a wrong # code doesn't say how to write one")
    page.fill("#se-hex-color", "#123456")
    page.dispatch_event("#se-hex-color", "change")
    if color(page, "#check-a") != "rgb(18, 52, 86)" or page.is_hidden("#se-panel .se-new"):
        bad("a # code isn't applied, or isn't marked New colour")
    if "#123456 (new colour)" not in page.evaluate("StagingEdit.markdown()"):
        bad("the copied comment doesn't flag a colour that isn't the app's as new colour")
    # Hard to read: white text on white.
    page.click("#se-panel .se-sw[data-p=color][data-v='#FFFFFF']")
    if not page.query_selector("#se-panel .se-warn"):
        bad("white text on white gives no warning that it's hard to read")
    # A see-through colour (#269): shown with how opaque it is, matched to no circle, and blended for the readability check.
    page.evaluate("""() => { const e = document.createElement('p'); e.id = 'check-see'; e.className = 'check-see'; e.textContent = 'See-through';
        const r = document.createElement('style'); r.textContent = '.check-see{background:rgba(31, 92, 158, 0.5);color:#FFFFFF}';
        document.head.appendChild(r); document.querySelector('#main').appendChild(e); }""")
    page.click("#check-see")
    now = page.text_content("#se-panel #se-l-bg .se-now") or ""
    if now != "accent at 50%" or page.query_selector("#se-panel .se-sw[data-p=bg][aria-checked=true]"):
        bad(f"a see-through background doesn't read 'accent at 50%', or a circle looks selected: {now!r}")
    if not page.query_selector("#se-panel .se-warn"):
        bad("white text on a see-through blue over white gives no warning: the check didn't blend it")
    page.click("#se-panel .se-sw[data-p=bg][data-v='#13202D']")
    if "accent #1F5C9E at 50%" not in page.evaluate("StagingEdit.markdown()"):
        bad("Before in the copied comment doesn't keep the colour's transparency")
    if page.query_selector("#se-panel .se-warn"):
        bad("white text on ink still warns after the background is solid")
    page.click("#check-a")

    # A note.
    page.fill("#se-note", "Shorter, please")
    notes = page.evaluate("StagingEdit.data().notes")
    if len(notes) != 1 or notes[0]["text"] != "Shorter, please" or notes[0]["page"] != "#/home" or \
            not page.evaluate("document.querySelector('#check-a').classList.contains('se-noted')"):
        bad(f"the note isn't kept or marked: {notes}")

    # Undo takes back the last change; links don't act while the panel is open.
    n = page.evaluate("StagingEdit.count()")
    page.click("#se-undo")
    if page.evaluate("StagingEdit.count()") != n - 1:
        bad("Undo doesn't take back the last change")
    page.fill("#se-note", "Shorter, please")
    before = page.evaluate("location.href")
    link = page.query_selector("#footer a")
    if link:
        link.click()
        page.wait_for_timeout(200)
        if page.evaluate("location.href") != before:
            bad("a link acted while the Edit panel was open")

    # Spanish: the same kind of edit, matched in Spanish.
    page.click("#se-toggle")                      # closed, so the language switch acts
    page.evaluate("setLang('es')")
    page.wait_for_timeout(300)
    page.click("#se-toggle")
    key_es = find_text(page, "es", "es")
    if not key_es:
        bad("no Spanish text on the page matches one entry")
    else:
        page.click("[data-check=es]")
        if "ES" not in (page.text_content("#se-panel .se-lang") or ""):
            bad("a Spanish text isn't marked ES in the panel")
        page.fill("#se-text", "Texto revisado")
        es = [x for x in page.evaluate("StagingEdit.data().edits") if x["lang"] == "es"]
        if len(es) != 1 or es[0]["keys"] != [key_es] or es[0]["after"] != "Texto revisado":
            bad(f"a Spanish edit isn't matched to {key_es}: {es}")

    # Copy: the comment, with Text, Style and Notes.
    page.click("#se-copy")
    md = page.input_value("#se-out")
    for want in ("### Staging edits · PR #999 · commit `aaaaaaa`", "| `" + key + "` | EN | ", "Checked text again",
                 "Hi {name}, **you** own {n} bills", "**Text with no entry** (1", "| Element | Property | Before | After | Applies to |",
                 "(`.check-kind`) | Text colour | ", "accent #1F5C9E | All like this (they had 2 different) |", "| Size | ", "This one only (exception)",
                 "**Notes** (1)", "Shorter, please", "| ES |" if key_es else "**Text**",
                 "**Before applying:** check each text edit\u2019s Language.", "ask before building it"):
        if want not in md:
            bad(f"the copied comment has no {want!r}")
    if "Paste it as a comment on the PR." not in (page.text_content("#se-panel") or ""):
        bad("Copy doesn't say to paste it as a comment")
    page.click("#se-closecopy")
    if page.text_content("#se-count") != f"{page.evaluate('StagingEdit.count()')} changes":
        bad(f"the count reads {page.text_content('#se-count')!r}")

    # Kept across a reload in this tab, with the kind's style back on the page; Reset puts everything back.
    page.reload()
    page.wait_for_function("State.loaded")
    d = page.evaluate("StagingEdit.data()")
    if len(d["edits"]) != 4 or ".check-kind" not in d["groups"] or len(d["notes"]) != 1:
        bad(f"changes aren't kept across a reload: {d}")
    page.evaluate("setLang('en')")
    page.wait_for_timeout(200)
    page.click("#se-toggle")
    was = page.evaluate("""() => {
        for (const el of document.querySelectorAll('#main *, #footer *'))
          if (!el.children.length && el.textContent.trim().length > 3 && el.offsetParent && !/\\d/.test(el.textContent)) {
            el.setAttribute('data-check', 'clear'); return el.innerHTML;
          }
        return null;
    }""")
    eyebrow = page.query_selector("#main .eyebrow")
    if eyebrow:
        eyebrow.click()
        page.click("#se-panel .se-sw[data-p=color][data-v='#1F5C9E']")
        if color(page, "#main .eyebrow") != "rgb(31, 92, 158)":
            bad("a kind's colour isn't applied after a reload")
    if was is not None:
        page.click("[data-check=clear]")
        if page.query_selector("#se-text"):
            page.fill("#se-text", "Reset later")
    page.click("#se-reset")
    d = page.evaluate("StagingEdit.data()")
    if d["edits"] or d["notes"] or d["groups"] or d["ones"] or page.text_content("#se-count") != "No changes yet":
        bad(f"Reset doesn't put everything back: {d}")
    if was is not None and page.evaluate("document.querySelector('[data-check=clear]').innerHTML") != was:
        bad("Reset leaves an edited text on the page instead of its own words")
    if eyebrow and color(page, "#main .eyebrow") == "rgb(31, 92, 158)":
        bad("Reset leaves a kind's colour on the page")
    page.click("#se-undo")
    if not page.evaluate("StagingEdit.count()"):
        bad("Undo doesn't bring back what Reset put back")
    page.click("#se-reset")

    # The button: closed, its tooltip and hover; Esc closes the panel, but not while typing in it.
    page.click("#se-toggle")
    page.mouse.move(0, 400)
    edit_button(page, False)
    if page.is_visible("#se-panel") or page.evaluate("getComputedStyle(document.body).marginRight") != "0px":
        bad("closing the panel doesn't hide it, or leaves the page pushed aside")
    page.hover("#se-toggle")
    tipbox = page.evaluate("""() => { const s = getComputedStyle(document.querySelector('#se-toggle'), '::after');
        const r = document.querySelector('#se-toggle').getBoundingClientRect();
        return { content: s.content, right: r.right, width: parseFloat(s.width) + parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) }; }""")
    if tipbox["content"] != '"Open edit panel"' or tipbox["right"] - tipbox["width"] < 0:
        bad(f"hovering Edit doesn't show 'Open edit panel' inside the window: {tipbox}")
    if page.evaluate("getComputedStyle(document.querySelector('#se-toggle')).backgroundColor") != "rgb(242, 245, 247)":
        bad("hovering Edit doesn't turn it light grey")
    page.click("#se-toggle")
    page.mouse.move(0, 400)
    find_text(page, "en", "esc")
    page.click("[data-check=esc]")
    page.focus("#se-text")
    page.keyboard.press("Escape")
    if page.get_attribute("#se-toggle", "aria-pressed") != "true":
        bad("Esc while typing in the panel closes it")
    page.click("#se-count")
    page.keyboard.press("Escape")
    if page.get_attribute("#se-toggle", "aria-pressed") != "false" or page.is_visible("#se-panel"):
        bad("Esc doesn't close the panel")
    # Esc closes the app's own Word guide and leaves the panel open; the next Esc closes the panel.
    page.click("#se-toggle")
    page.evaluate("UI.togglePanel(true)")
    page.keyboard.press("Escape")
    if page.evaluate("UI._panelOpen") or page.get_attribute("#se-toggle", "aria-pressed") != "true":
        bad("Esc with the Word guide open doesn't close only the guide, leaving Edit on")
    page.keyboard.press("Escape")
    if page.get_attribute("#se-toggle", "aria-pressed") != "false":
        bad("Esc after closing the Word guide doesn't turn Edit off")
    # The same for a round header button showing its name (js/init.js hides that tooltip).
    page.click("#se-toggle")
    page.mouse.move(0, 400)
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
        bad("the Edit panel wrote to the app's saved data (localStorage)")


CDN_CHART = re.compile(r"https://cdn\.jsdelivr\.net/npm/chart\.js@[^/]+/dist/chart\.umd\.min\.js")


def chart_context(browser, args, **opts):
    """A context with no network but Chart.js: a local copy with --chartjs, else the pinned CDN file."""
    ctx = browser.new_context(**opts)
    if args.chartjs:
        body = pathlib.Path(args.chartjs).read_bytes()
        ctx.route(CDN_CHART, lambda r: r.fulfill(status=200, body=body, headers={"content-type": "application/javascript",
                                                                                "access-control-allow-origin": "*"}))
    ctx.route(re.compile(r"https://(?!cdn\.jsdelivr\.net/npm/chart\.js@).*"), lambda r: r.abort())
    return ctx


def with_samples(page, base, path):
    """Opens a PR copy with the example bills loaded, on path."""
    page.goto(base + "/pr-999/aaaaaaa/#/settings")
    page.wait_for_function("State.loaded")
    if not page.evaluate("State.bills.length"):
        page.click("[data-action=samples]")
        page.wait_for_function("State.bills.length > 0")
    page.goto(base + "/pr-999/aaaaaaa/" + path)
    page.wait_for_function("State.loaded")


def drawn(page, canvas):
    """Waits for a chart to draw, and gives what the panel changes on it."""
    page.wait_for_function("c => typeof Chart !== 'undefined' && document.querySelector(c) && Chart.getChart(document.querySelector(c))", arg=canvas)
    return page.evaluate("""c => { const el = document.querySelector(c), ch = Chart.getChart(el), o = ch.options, d = ch.config.data.datasets;
        return { h: el.parentElement.style.height, grid: o.scales.y.grid.display, title: o.scales.y.title.display, zero: o.scales.y.beginAtZero,
                 rot: o.scales.x.ticks.maxRotation, legend: !!(o.plugins.legend && o.plugins.legend.display), tip: o.plugins.tooltip.enabled,
                 end: o.plugins.epEndLabel, values: o.plugins.epBarValues, colours: Array.isArray(d[0].backgroundColor) ? d[0].backgroundColor.filter(x => typeof x === 'string') : [d[0].backgroundColor],
                 hidden: d.map(x => !!x.hidden), id: ch.id }; }""", canvas)


def charts(browser, args, base, errors):
    """The Chart section (#210): search, closed groups, each kind of setting on the drawn chart, copy, kept, Undo, Reset."""
    ctx = chart_context(browser, args, viewport={"width": 1280, "height": 900})
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    with_samples(page, base, "#/home")
    try:
        built = drawn(page, "#home-chart")
    except Exception:
        bad("Home's chart didn't draw: is Chart.js reachable (or given with --chartjs)?")
        ctx.close()
        return
    if not page.evaluate("StagingEdit.hooked()"):
        bad("the Edit panel's Chart.js plugin isn't registered")
    page.click("#se-toggle")
    page.click("#home-chart")
    head = page.text_content("#se-panel .se-head") or ""
    if page.query_selector("#se-scope") or page.text_content("#se-panel .se-kind") != "chart" or page.text_content("#se-panel .se-head .se-h") != "Last 24 bills chart":
        bad(f"a chart shows Applies to, or its head doesn't name it: {head!r}")
    if page.evaluate("[...document.querySelectorAll('#se-panel .se-h3')].map(h => h.textContent)") != ["Note"]:
        bad("a chart shows a Text or Chart title under the panel's head on desktop")
    if page.evaluate("getComputedStyle(document.querySelector('#se-panel .se-h3')).fontSize + ' ' + getComputedStyle(document.querySelector('#se-panel .se-h3')).fontWeight") != "16px 800":
        bad("the panel's section titles (Text, Style, Note) aren't 16 px extra bold")
    if page.get_attribute("#se-cq", "placeholder") != "Try \u201cgridlines\u201d, \u201ccolour\u201d or \u201clegend\u201d":
        bad(f"the chart search's example reads {page.get_attribute('#se-cq', 'placeholder')!r}")
    groups = page.evaluate("[...document.querySelectorAll('#se-panel .se-cgh')].map(b => b.querySelector('.se-cgn').textContent + ':' + b.getAttribute('aria-expanded'))")
    if groups != [g + ":false" for g in ("Size", "Y axis", "X axis", "Series", "Bars", "Labels", "Tooltip")] or page.query_selector("#se-panel .se-crow"):
        bad(f"the Chart section's groups don't all start closed: {groups}")
    # Search: a setting by name, by one of its options, and no match.
    for q, want in (("grid", ["Gridlines"]), ("tilt", ["Label angle"]), ("y axis", ["Left axis", "Right axis", "Starts at", "Headroom", "Ticks", "Gridlines", "Title"])):
        page.fill("#se-cq", q)
        rows = page.evaluate("[...document.querySelectorAll('#se-panel .se-crow .se-plabel')].map(x => x.textContent)")
        if rows != want or page.evaluate("document.activeElement.id") != "se-cq":
            bad(f"searching {q!r} shows {rows}, not {want}, or the field lost the cursor")
    page.fill("#se-cq", "zzz")
    if "No setting matches \u201czzz\u201d" not in (page.text_content("#se-panel .se-none-found") or ""):
        bad("a search with no match doesn't say so")
    page.click("#se-cqclear2")
    if page.input_value("#se-cq") or page.query_selector("#se-panel .se-crow"):
        bad("Clear search doesn't empty the search and close the groups")
    # One group open at a time; each kind of setting changes the drawn chart.
    page.click("#se-panel [data-cgroup=y]")
    page.click("#se-panel [data-cgroup=x]")
    if page.evaluate("[...document.querySelectorAll('#se-panel .se-cgh[aria-expanded=true]')].map(b => b.dataset.cgroup)") != ["x"]:
        bad("opening a group doesn't close the one that was open")
    page.click("#se-panel [data-ck=xAngle][data-cv=tilt]")
    page.click("#se-panel [data-cgroup=y]")
    page.click("#se-panel [data-ck=yGrid][data-cv=off]")
    page.click("#se-panel [data-cgroup=size]")
    page.click("#se-panel [data-ck=height][data-cstep='1']")
    page.click("#se-panel [data-cgroup=series]")
    page.click("#se-panel [data-ck=color0][data-cv='#1F5C9E']")
    page.click("#se-panel [data-cgroup=labels]")
    page.click("#se-panel [data-ck=legend][data-cv=top]")
    page.click("#se-panel [data-ck='pl:epEndLabel'][data-cv=off]")
    page.click("#se-panel [data-cgroup=tooltip]")
    page.click("#se-panel [data-ck=tooltip][data-cv=off]")
    now = drawn(page, "#home-chart")
    want_h = str(int(built["h"].replace("px", "")) + 20) + "px"
    if not (now["h"] == want_h and now["grid"] is False and now["rot"] == 45 and now["legend"] and now["tip"] is False and now["end"] is False
            and "#1F5C9E" in now["colours"] and "#2F6DB0" not in now["colours"] and now["id"] == built["id"]):
        bad(f"the settings aren't all on the drawn chart: {now} (built {built})")
    if page.text_content("#se-count") != "7 changes" or "1 changed" not in (page.text_content("#se-panel [data-cgroup=y]") or ""):
        bad(f"the footer or a group's head doesn't count the chart's changes: {page.text_content('#se-count')!r}")
    md = page.evaluate("StagingEdit.markdown()")
    if "**Charts** (7)" not in md or "| `#/home` | Last 24 bills (`#home-chart`) | Y axis · Gridlines | On | Off |" not in md \
            or "Series · kWh (bars) · Colour | bar #2F6DB0 | accent #1F5C9E |" not in md:
        bad("the copied comment's Charts table is wrong:\n" + md)
    # Kept when the page draws the chart again (Explain) and after a reload.
    page.click("#se-toggle")
    page.click("#level-btn")
    page.wait_for_function("id => Chart.getChart(document.querySelector('#home-chart')).id !== id", arg=now["id"])
    again = drawn(page, "#home-chart")
    if again["grid"] is not False or again["h"] != want_h or again["legend"] is not True:
        bad(f"the chart's settings are lost when Explain draws it again: {again}")
    page.reload()
    page.wait_for_function("State.loaded")
    again = drawn(page, "#home-chart")
    if again["grid"] is not False or again["h"] != want_h:
        bad(f"the chart's settings are lost after a reload: {again}")
    # Undo takes back one; Reset this element puts the chart back as built.
    page.click("#se-toggle")
    page.click("#home-chart")
    page.click("#se-panel [data-cgroup=size]")
    page.click("#se-panel [data-ck=height][data-cstep='1']")
    page.click("#se-undo")
    if drawn(page, "#home-chart")["h"] != want_h or page.text_content("#se-count") != "7 changes":
        bad("Undo doesn't take back a chart setting")
    page.click("#se-reset-el")
    back = drawn(page, "#home-chart")
    if back["h"] != built["h"] or back["grid"] is False or back["legend"] or back["tip"] is False or "#2F6DB0" not in back["colours"]:
        bad(f"Reset this element doesn't put the chart back as built: {back}")
    # Consumption's chart: its own labels (bar values, season band), and hiding its bars.
    page.click("#se-toggle")
    page.goto(base + "/pr-999/aaaaaaa/#/consumption")
    page.wait_for_function("State.loaded")
    drawn(page, "#cons-season")
    page.click("#se-toggle")
    page.click("#cons-season")
    page.click("#se-panel [data-cgroup=labels]")
    labels = page.evaluate("[...document.querySelectorAll('#se-panel .se-crow .se-plabel')].map(x => x.textContent)")
    if "Bar values" not in labels or "Season band" not in labels:
        bad(f"Consumption's chart doesn't offer its own labels: {labels}")
    page.click("#se-panel [data-ck='pl:epBarValues'][data-cv=off]")
    page.click("#se-panel [data-cgroup=series]")
    page.click("#se-panel [data-ck=show0][data-cv=off]")
    c = drawn(page, "#cons-season")
    if c["values"] is not False or c["hidden"][0] is not True:
        bad(f"Consumption's bar values or bars don't turn off: {c}")
    if "`#/consumption`" not in page.evaluate("StagingEdit.markdown()"):
        bad("the Charts table doesn't name the chart's page")
    if page.evaluate("getComputedStyle(document.querySelector('#se-panel .se-cgh')).fontSize") != "14px":
        bad("a group's head isn't 14 px")
    page.click("#se-reset")
    page.click("#se-toggle")
    ctx.close()

    # Phone: the Chart tab, with the search.
    ctx = chart_context(browser, args, viewport={"width": 390, "height": 844})
    pp = ctx.new_page()
    pp.on("pageerror", lambda e: errors.append(str(e)))
    with_samples(pp, base, "#/home")
    drawn(pp, "#home-chart")
    pp.click("#se-toggle")
    pp.click("#home-chart")
    tabs = pp.evaluate("[...document.querySelectorAll('#se-panel .se-tab')].map(t => t.textContent + ':' + t.getAttribute('aria-selected') + ':' + t.disabled)")
    if tabs != ["Text:false:true", "Chart:true:false", "Note:false:false"] or pp.is_hidden("#se-cq"):
        bad(f"on a phone a chart doesn't open on its Chart tab with the search: {tabs}")
    if pp.evaluate("document.documentElement.scrollWidth > innerWidth"):
        bad("on a phone the Chart tab makes the page scroll sideways")
    ctx.close()


def editing_phone(page, width):
    """The Edit panel on a phone: a bottom sheet with Text | Style | Note tabs."""
    page.click("#se-toggle")
    sheet = page.evaluate("""() => { const r = document.querySelector('#se-panel').getBoundingClientRect();
        return [Math.round(r.left), Math.round(r.right), Math.round(r.bottom), innerWidth, innerHeight, Math.round(r.height)]; }""")
    if sheet[0] != 0 or sheet[1] != sheet[3] or sheet[2] != sheet[4] or not (0.4 * sheet[4] < sheet[5] < 0.7 * sheet[4]):
        bad(f"at {width} px the Edit panel isn't a bottom sheet: {sheet}")
    if "Tap anything" not in (page.text_content("#se-panel") or ""):
        bad(f"at {width} px the panel doesn't say to tap anything")
    key = find_text(page, "en", "ph")
    if key:
        page.click("[data-check=ph]")
        tabs = page.evaluate("[...document.querySelectorAll('#se-panel .se-tab')].map(t => t.textContent + ':' + t.getAttribute('aria-selected'))")
        if tabs != ["Text:true", "Style:false", "Note:false"] or page.is_hidden("#se-text") or page.query_selector("#se-note"):
            bad(f"at {width} px a text opens with Text | Style | Note tabs on Text: {tabs}")
        page.click("#se-panel .se-tab[data-tab=style]")
        if page.query_selector("#se-text") or not page.query_selector("#se-panel .se-sw[data-p=color]"):
            bad(f"at {width} px the Style tab doesn't show the colours alone")
        page.click("#se-panel .se-tab[data-tab=note]")
        if page.is_hidden("#se-note"):
            bad(f"at {width} px the Note tab has no note")
        if page.is_hidden("#se-copy") or page.evaluate("document.documentElement.scrollWidth > innerWidth"):
            bad(f"at {width} px the footer is hidden or the page scrolls sideways")
    page.click("#se-toggle")
    if page.is_visible("#se-panel"):
        bad(f"at {width} px the panel doesn't close")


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
    want = ["#997|Ready|true", "#998|Draft|false", "#999|Ready|false"]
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


def the_note(page, first, label, want, href, link, what):
    """The blue note (#261): its first line, then the label, the areas (each naming its files on hover) and the link to GitHub."""
    got = page.evaluate("""() => { const n = document.querySelector('#staging-bar .sb-note'); if (!n) return null;
        const t = n.querySelector('.sb-note-text > span'), ch = n.querySelector('.sb-changes'), a = ch && ch.querySelector('a.sb-gh');
        return { first: t && t.textContent, label: ch && ch.querySelector('b').textContent,
                 areas: ch ? [...ch.querySelectorAll('.sb-area')].map(s => [s.textContent, s.title]) : [],
                 href: a && a.getAttribute('href'), target: a && a.target, link: a && a.innerText.trim() }; }""")
    if not got:
        bad(f"{what}: no blue note")
        return
    if got["first"] != first:
        bad(f"{what}: the note's first line reads {got['first']!r}")
    if got["label"] != label or got["areas"] != [list(x) for x in want]:
        bad(f"{what}: the note's second line is {got['label']!r} {got['areas']}, expected {label!r} {want}")
    if got["href"] != href or got["target"] != "_blank" or got["link"] != link:
        bad(f"{what}: the note's link is {got['link']!r} → {got['href']!r} ({got['target']!r})")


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
    return page.evaluate("""() => Object.fromEntries([['home', '#sb-home'], ['pr', '#staging-pr'], ['commit', '#staging-commit'],
        ['edit', '#se-toggle']].filter(([k, s]) => document.querySelector(s)).map(([k, s]) => { const r = document.querySelector(s).getBoundingClientRect();
        return [k, { top: Math.round(r.top + r.height / 2), left: r.left, right: r.right, h: r.height }]; }))""")


def labels_inside(page, where):
    """#262: "PR" and "Commit" sit inside their boxes, and still name them."""
    got = page.evaluate("""() => { const inside = (a, b) => a && b && a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;
        const r = (el) => el && el.getBoundingClientRect(), input = document.querySelector('#staging-pr'), lab = document.querySelector('label[for="staging-pr"]');
        const cbtn = document.querySelector('#staging-commit'), word = cbtn && cbtn.querySelector('.sb-word');
        const text = lab && input ? r(lab).right <= r(input).left + parseFloat(getComputedStyle(input).paddingLeft) : false;
        return { pr: inside(r(lab), r(input)) && text && lab.textContent === 'PR' && input.labels.length === 1,
                 commit: cbtn ? !!(inside(r(word), r(cbtn)) && cbtn.textContent.trim().startsWith('Commit') && !cbtn.hasAttribute('aria-labelledby')) : null,
                 outside: [...document.querySelectorAll('#staging-bar .sb-word, #staging-bar label')].filter(e => !e.closest('.sb-box, #staging-commit')).length }; }""")
    if not got["pr"] or got["commit"] is False or got["outside"]:
        bad(f"{where}: \"PR\" and \"Commit\" aren't inside their boxes, or don't name them: {got}")


def desktop_rows(page):
    labels_inside(page, "on desktop")
    b = rows_at(page)
    if len({b[k]["top"] for k in b}) != 1:
        bad(f"on desktop the bar isn't one row: {b}")
    if not b["home"]["right"] < b["pr"]["left"] < b["pr"]["right"] < b["commit"]["left"] < b["commit"]["right"] < b["edit"]["left"]:
        bad("on desktop the order isn't All PRs, PR, Commit, then Edit at the right")
    if b["home"]["right"] - b["home"]["left"] != 36 or b["home"]["h"] != 36 or page.inner_text("#sb-home").strip():
        bad(f"on desktop All PRs isn't a 36 px icon-only button: {b['home']}")
    if page.query_selector("#staging-bar .sb-tag") or "STAGING" in page.text_content("#staging-bar").upper().split("PR")[0]:
        bad("the bar still has a Staging badge")


def phone_rows(page, width):
    labels_inside(page, f"at {width} px")
    b = rows_at(page)
    if not (b["edit"]["top"] > b["commit"]["top"] > b["pr"]["top"] > b["home"]["top"]):
        bad(f"at {width} px the rows aren't All PRs, PR, then Commit, then Edit on its own row: {b}")
    if b["home"]["right"] - b["home"]["left"] < width - 2 * 12 - 1 or page.inner_text("#sb-home").strip() != "All PRs":
        bad(f"at {width} px All PRs doesn't fill its row with its words: {b['home']}, {page.inner_text('#sb-home')!r}")
    if b["edit"]["right"] - b["edit"]["left"] < width - 2 * 12 - 1 or b["commit"]["right"] - b["commit"]["left"] < width / 2:
        bad(f"at {width} px Edit doesn't fill its row, or Commit doesn't widen to its own: {b}")
    if min(b[k]["h"] for k in b) < 44:
        bad(f"at {width} px a control is under 44 px tall")
    if page.evaluate("document.documentElement.scrollWidth > innerWidth"):
        bad(f"at {width} px the page scrolls sideways")
    if page.input_value("#staging-pr") != "#999" or page.get_attribute("#staging-pr", "title") != "#999 · Check | the bar":
        bad(f"at {width} px the PR box reads {page.input_value('#staging-pr')!r}")


def card_fields():
    """tools/staging_prs.py's card fields, without GitHub: the issues a pull request closes, however its Closes lines write
    them (#283), and the Summary as plain text (#272)."""
    sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
    import staging_prs
    body = """## Summary
- **One** thing, a < b and c > d
- Two [link](https://example.com)

**Suggested version:** None (no app change)

## Issues
- Closes #5
- Closes gitluis/energiapr#6
- Closes [#151](https://github.com/gitluis/energiapr/issues/151)
- Fixes https://github.com/gitluis/energiapr/issues/7
- resolves: <https://github.com/gitluis/energiapr/issues/8>
- Closes #5
- Closes [#9](https://github.com/other/repo/issues/9)
- Closes https://github.com/other/repo/issues/10
- Related to [#225](https://github.com/gitluis/energiapr/issues/225)
<!-- - Closes #12 -->
We'll close #11 once the other PR merges.
- Closes #12abc
- Closes [#13](https://github.com/gitluis/energiapr/issues/14)
1. Closes #15
+ Fixes #16
"""
    repo = os.environ.pop("REPO", None)   # the lines above are gitluis/energiapr's, closes()'s default
    try:
        _card_fields(staging_prs, body)
    finally:
        if repo is not None:
            os.environ["REPO"] = repo


def _card_fields(staging_prs, body):
    if staging_prs.closes(body) != [5, 6, 151, 7, 8, 14, 15, 16]:
        bad(f"staging_prs.closes reads {staging_prs.closes(body)}, expected [5, 6, 151, 7, 8, 14, 15, 16] (#283)")
    if staging_prs.summary(body) != "One thing, a < b and c > d Two link":
        bad(f"staging_prs.summary reads {staging_prs.summary(body)!r}")
    if staging_prs.closes(None) != [] or staging_prs.summary(None) != "":
        bad("staging_prs reads Closes or a Summary from a pull request with no description")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chrome", help="path to a Chrome/Chromium binary (default: Playwright's)")
    ap.add_argument("--chartjs", help="local chart.umd.min.js for the chart checks (default: its pinned CDN address)")
    args = ap.parse_args()
    with tempfile.TemporaryDirectory() as t:
        tmp = pathlib.Path(t)
        site = tmp / "site"
        build(site)
        card_fields()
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
            labels_inside(page, "on the start page")
            cards = page.evaluate("[...document.querySelectorAll('.card')].map(c => c.querySelector('.num').textContent + '|' + c.querySelector('.sb-pill').textContent + '|' + c.classList.contains('grey'))")
            if cards != ["#997|Ready|true", "#998|Draft|false", "#999|Ready|false"] or page.query_selector(".sb-noapp-pill"):
                bad(f"the start page's cards are {cards}, or a No app change pill is left (#273)")
            draft = page.evaluate("(() => { const s = getComputedStyle(document.querySelector('.card .sb-draft')); return [s.color, s.backgroundColor, s.borderTopColor]; })()")
            if draft != ["rgb(23, 63, 102)", "rgb(231, 240, 249)", "rgb(127, 166, 209)"]:
                bad(f"the Draft pill isn't soft blue: {draft}")
            # #272: the number links to GitHub, the title to staging; the Summary and the issues it closes; none of it from a list before #272.
            got = page.evaluate("""() => [...document.querySelectorAll('.card')].map(c => { const n = c.querySelector('a.num'), t = c.querySelector('a.title');
                return { num: n && [n.getAttribute('href'), n.target], title: t && t.getAttribute('href'),
                         summary: c.querySelector('.summary') && c.querySelector('.summary').textContent,
                         closes: c.querySelector('.closes') && [c.querySelector('.closes').textContent, [...c.querySelectorAll('.closes a')].map(a => a.getAttribute('href'))],
                         opens: c.textContent.includes('Opens at') || c.textContent.includes('opens') }; })""")
            want = [{"num": ["https://github.com/gitluis/energiapr/pull/997", "_blank"], "title": "/pr-997/", "summary": None, "closes": None, "opens": False},
                    {"num": ["https://github.com/gitluis/energiapr/pull/998", "_blank"], "title": "/pr-998/", "summary": None, "closes": None, "opens": False},
                    {"num": ["https://github.com/gitluis/energiapr/pull/999", "_blank"], "title": "/pr-999/",
                     "summary": "The bar <b>checks</b> & every card",
                     "closes": ["Closes: #12 #34", ["https://github.com/gitluis/energiapr/issues/12", "https://github.com/gitluis/energiapr/issues/34"]],
                     "opens": False}]
            if got != want:
                bad(f"the start page's cards read {got}, expected {want}")
            # All PRs on the start page: marked as the page you're on, not a link.
            if page.get_attribute("#sb-home", "aria-current") != "page" or page.get_attribute("#sb-home", "href") is not None:
                bad("on the start page All PRs isn't marked as the page you're on, or is a link")
            if page.evaluate("getComputedStyle(document.querySelector('#sb-home')).borderTopColor") != "rgb(31, 92, 158)":
                bad("on the start page All PRs has no blue border")
            # A click anywhere on a card (here its summary) opens the pull request on staging.
            page.click(".card:last-child .summary", force=True)   # the title's link covers the card
            page.wait_for_url("**/pr-999/aaaaaaa/")
            wait(page)
            if page.get_attribute("#sb-home", "href") != "/" or page.get_attribute("#sb-home", "aria-current"):
                bad("on a pull request All PRs isn't a link to the start page")
            page.click("#sb-home")
            page.wait_for_url(base + "/")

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
            charts(browser, args, base, errors)

            # A commit with no app change: its own footer, greyed in the list, the blue note naming the app it shares.
            page.goto(base + "/pr-999/ddddddd/#/consumption")
            wait(page)
            footer(page, "Staging · PR #999 · ddddddd", "a commit with no app change")
            the_note(page, "Commit ddddddd doesn’t change app files. The app is the same as the last app change, commit aaaaaaa.",
                     "This commit changes:", [("PR number", "index.html")], f"https://github.com/gitluis/energiapr/commit/{D}",
                     "View commit", "a commit with no app change")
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
            if not page.is_disabled("#se-toggle") or page.query_selector("#se-panel") or page.evaluate("typeof StagingEdit") != "undefined":
                bad("on Live Edit isn't greyed out, or Edit mode is there")
            if page.get_attribute("#se-toggle", "data-tip") != "Edit panel isn’t available on Live" \
                    or page.evaluate("getComputedStyle(document.querySelector('#se-toggle')).color") != "rgb(169, 182, 194)":
                bad("on Live the Edit button's tooltip or greyed icon is wrong")
            footer(page, "Staging · Live · ccccccc", "Live")
            labels_inside(page, "on Live")
            if page.get_attribute("#sb-home", "href") != "/":
                bad("on Live All PRs isn't a link to the start page")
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
            if got != [["/pr-998/aaaaaaa/#/consumption", False, True, "Latest,conflicts"], ["/pr-998/1111111/#/consumption", True, False, ""],
                       ["/pr-998/live/#/consumption", False, False, "Live"]]:
                bad(f"#998's Commit list is {got}")
            # A commit with no app change before any app change in its PR: production's app, and what it changes.
            page.goto(base + "/pr-998/1111111/#/consumption")
            wait(page)
            footer(page, "Staging · PR #998 · 1111111", "a commit before any app change")
            the_note(page, "Commit 1111111 doesn’t change app files. The app is the same as production, live at ccccccc.",
                     "This commit changes:", [("Docs", "docs/DESIGN.md"), ("Changelog", "CHANGELOG.md")],
                     f"https://github.com/gitluis/energiapr/commit/{G}", "View commit", "a commit before any app change")

            # A pull request with no app change: listed, no Edit, the note naming Live.
            page.goto(base + "/pr-997/#/home")
            page.wait_for_url("**/pr-997/eeeeeee/#/home")
            wait(page)
            footer(page, "Staging · PR #997 · eeeeeee", "a PR with no app change")
            if page.query_selector("#se-toggle") or page.evaluate("typeof StagingEdit") != "undefined":
                bad("a PR with no app change has Edit mode")
            the_note(page, "This PR doesn’t change app files. The app is the same as production, live at ccccccc.", "Changes:",
                     [("Docs", "docs/DESIGN.md\nREADME.md"), ("Skills", ".claude/skills/review-qa/SKILL.md"),
                      ("Tools", "tools/check_staging_site.py"), ("Changelog", "CHANGELOG.md")],
                     "https://github.com/gitluis/energiapr/pull/997/files", "Files changed", "a PR with no app change")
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
                shown = lambda: pp.evaluate("['#sb-home', '#staging-pr', '#staging-commit', '#se-toggle'].map(s => !!document.querySelector(s).offsetParent)")
                if shown() != [False, False, False, True]:
                    bad(f"at {width} px with the Edit panel open the bar shows more than its button (#275): {shown()}")
                pp.click("#se-toggle")
                if shown() != [True, True, True, True]:
                    bad(f"at {width} px closing the Edit panel doesn't bring the bar back: {shown()}")
                editing_phone(pp, width)
                pp.click("#staging-commit")
                box = pp.evaluate("(() => { const r = document.querySelector('#staging-commits').getBoundingClientRect(); return [r.left, r.right, innerWidth]; })()")
                if not (box[0] >= 0 and box[1] <= box[2]):
                    bad(f"at {width} px the Commit list runs off the screen: {box}")
                # The note's links on a phone: shorter words, and nothing runs off the screen.
                for path, want in (("/pr-997/eeeeeee/#/home", "Files"), ("/pr-999/ddddddd/#/home", "Commit")):
                    pp.goto(base + path)
                    pp.wait_for_function("State.loaded")
                    if pp.inner_text("#staging-bar .sb-gh").strip() != want:
                        bad(f"at {width} px the note's link on {path} reads {pp.inner_text('#staging-bar .sb-gh')!r}, not {want!r}")
                    if pp.evaluate("document.documentElement.scrollWidth > innerWidth"):
                        bad(f"at {width} px {path} scrolls sideways with the note")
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
