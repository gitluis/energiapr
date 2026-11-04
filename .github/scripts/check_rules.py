#!/usr/bin/env python3
"""CI: house rules from CLAUDE.md §7 and §9 (standard library only).

1. Nothing git-ignored is tracked. .gitignore is the safety net for real bills (*.pdf) and
   app exports; a file force-added past it fails the run.
2. No banned word (.github/banned-words.txt) in any tracked file or file name, matched as a
   whole word, case-insensitive. Only the newest CHANGELOG entry is scanned.
3. Version: the newest CHANGELOG version has a valid date and appears everywhere §9 lists
   (README.md twice, "Current version" in CLAUDE.md, data-version in index.html once it exists).
   On a pull request it must also be newer than the base branch's, and not the version of
   another open PR (read from each PR's head through the REST API).

What it can't check: figures from a real bill (CLAUDE.md §7). Those still need a human read.

Local run: python3 .github/scripts/check_rules.py
CI sets BASE_REF, PR_NUMBER, GH_TOKEN and GITHUB_REPOSITORY for the pull-request checks.
"""
import base64
import datetime
import json
import os
import pathlib
import re
import subprocess
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
BANNED_FILE = ".github/banned-words.txt"
HEADING = re.compile(r"^## \[(\d+)\.(\d+)\.(\d+)\] — (\d{4}-\d{2}-\d{2})\s*$", re.M)
errors = 0


def fail(msg, file=None, line=None):
    global errors
    errors += 1
    where = f" file={file}" + (f",line={line}" if line else "") if file else ""
    print(f"::error{where}::{msg}")


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout


def newest_version(changelog):
    m = HEADING.search(changelog)
    return (tuple(int(x) for x in m.group(1, 2, 3)), m.group(4), m) if m else (None, None, None)


def vstr(v):
    return ".".join(map(str, v))


def check_ignored():
    leaked = [p for p in git("ls-files", "-z", "-ci", "--exclude-standard").split("\0") if p]
    for p in leaked:
        fail(f"{p} is tracked but .gitignore excludes it (real bills and app exports never go in the repo). "
             "Remove it with `git rm --cached`.", p)
    print(f"git-ignored files tracked: {len(leaked)}")


def check_banned():
    words = [w.strip() for w in (ROOT / BANNED_FILE).read_text(encoding="utf-8").splitlines()
             if w.strip() and not w.lstrip().startswith("#")]
    if not words:
        return
    pat = re.compile(r"(?<![\w])(" + "|".join(map(re.escape, words)) + r")(?![\w])", re.I)
    hits = 0
    for rel in [p for p in git("ls-files", "-z").split("\0") if p]:
        if rel == BANNED_FILE:
            continue
        if m := pat.search(rel):
            fail(f"File name contains the banned word {m.group(1)!r}.", rel)
            hits += 1
        try:
            text = (ROOT / rel).read_text(encoding="utf-8")
        except (UnicodeDecodeError, IsADirectoryError):
            continue  # binary (fonts, images)
        start, end = 0, len(text)
        if rel == "CHANGELOG.md":
            heads = list(HEADING.finditer(text))
            if heads:  # newest entry only; older entries stay as written
                start = heads[0].start()
                end = heads[1].start() if len(heads) > 1 else len(text)
        for m in pat.finditer(text, start, end):
            line = text.count("\n", 0, m.start()) + 1
            fail(f"Banned word {m.group(1)!r} (see {BANNED_FILE}).", rel, line)
            hits += 1
    print(f"banned words: {len(words)} checked, {hits} found")


def check_version():
    changelog = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    v, date, m = newest_version(changelog)
    if not v:
        fail("No '## [X.Y.Z] — YYYY-MM-DD' heading found.", "CHANGELOG.md")
        return None
    s = vstr(v)
    print(f"newest CHANGELOG version: {s} ({date})")
    try:
        datetime.date.fromisoformat(date)
    except ValueError:
        fail(f"Bad date {date!r} on version {s}.", "CHANGELOG.md", changelog.count("\n", 0, m.start()) + 1)
    places = [
        ("README.md", f"**Version:** v{s}"),
        ("README.md", f"EnergíaPR v{s}"),
        ("CLAUDE.md", f"**Current version:** v{s}"),
    ]
    if (ROOT / "index.html").exists():
        places.append(("index.html", f'data-version="{s}"'))
    for file, want in places:
        if want not in (ROOT / file).read_text(encoding="utf-8"):
            fail(f"Version {s} missing: expected {want!r} (CLAUDE.md §9).", file)
    return v


def api(path):
    req = urllib.request.Request(f"https://api.github.com{path}", headers={
        "Accept": "application/vnd.github+json",
        "Authorization": f"Bearer {os.environ['GH_TOKEN']}",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "energiapr-ci-rules",
    })
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def check_pr(v):
    base, number = os.environ.get("BASE_REF"), os.environ.get("PR_NUMBER")
    if not base:
        print("not a pull request: base and open-PR version checks skipped")
        return
    try:
        base_log = git("show", f"origin/{base}:CHANGELOG.md")
    except subprocess.CalledProcessError:
        base_log = ""
    bv = newest_version(base_log)[0]
    if bv and v <= bv:
        fail(f"Version {vstr(v)} is not newer than {base}'s {vstr(bv)}. Renumber to the next version after "
             f"{vstr(bv)} (CLAUDE.md §0, Syncing).", "CHANGELOG.md")
    else:
        print(f"base {base}: {vstr(bv) if bv else 'no version'}; this PR: {vstr(v)}")
    repo, token = os.environ.get("GITHUB_REPOSITORY"), os.environ.get("GH_TOKEN")
    if not (repo and token):
        print("no GH_TOKEN/GITHUB_REPOSITORY: open-PR version check skipped")
        return
    page, clashes = 1, 0
    while True:
        prs = api(f"/repos/{repo}/pulls?state=open&per_page=100&page={page}")
        for pr in prs:
            if str(pr["number"]) == str(number) or not pr["head"].get("repo"):
                continue
            src = pr["head"]["repo"]["full_name"]
            try:
                doc = api(f"/repos/{src}/contents/CHANGELOG.md?ref={pr['head']['sha']}")
                other = newest_version(base64.b64decode(doc["content"]).decode("utf-8"))[0]
            except Exception as e:  # noqa: BLE001
                print(f"::warning::Could not read the version of #{pr['number']}: {e}")
                continue
            if other == v:
                fail(f"Version {vstr(v)} is also used by open PR #{pr['number']} ({pr['title']}). "
                     "Pick the next free version.", "CHANGELOG.md")
                clashes += 1
        if len(prs) < 100:
            break
        page += 1
    print(f"open PRs with the same version: {clashes}")


def main():
    check_ignored()
    check_banned()
    v = check_version()
    if v:
        check_pr(v)
    print("All house rules pass" if not errors else f"{errors} problem(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
