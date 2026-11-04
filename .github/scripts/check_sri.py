#!/usr/bin/env python3
"""CI: CDN scripts and stylesheets are pinned with Subresource Integrity (standard library only).

For every <script src="https://..."> and <link rel="stylesheet" href="https://..."> in every
tracked .html file:
  - it must carry integrity= and crossorigin= (CLAUDE.md §2: "CDN, version pinned + SRI");
  - the integrity hash must match the file the CDN serves right now.

Exit 1 on any failure, including a CDN that can't be reached. Passes with a notice when
there is no HTML yet.

Offline / sandboxed runs: set CDN_MIRROR to a folder holding local copies, laid out as
<host>/<path> (e.g. cdn.jsdelivr.net/npm/chart.js@4.6.1/dist/chart.umd.min.js); the hash is
then computed from the local copy instead of the network.
"""
import base64
import hashlib
import os
import pathlib
import re
import subprocess
import sys
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
MISSING_IS_ERROR = True  # every CDN resource is already pinned; keep it that way
TAG = re.compile(r"<(script|link)\b([^>]*)>", re.I | re.S)
ATTR = re.compile(r"""([a-zA-Z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))""")


def attrs_of(s):
    return {m.group(1).lower(): next(g for g in m.groups()[1:] if g is not None) for m in ATTR.finditer(s)}


def tracked_html():
    out = subprocess.run(["git", "ls-files", "-z", "--", "*.html"], cwd=ROOT,
                         capture_output=True, text=True, check=True).stdout
    return [ROOT / p for p in out.split("\0") if p]


def fetch(url):
    mirror = os.environ.get("CDN_MIRROR")
    if mirror:
        u = urllib.parse.urlsplit(url)
        return (pathlib.Path(mirror) / u.netloc / u.path.lstrip("/")).read_bytes()
    req = urllib.request.Request(url, headers={"User-Agent": "energiapr-ci-sri-check"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def main():
    errors, checked = 0, 0
    files = tracked_html()
    for f in files:
        rel = f.relative_to(ROOT).as_posix()
        html = f.read_text(encoding="utf-8")
        for m in TAG.finditer(html):
            tag, a = m.group(1).lower(), attrs_of(m.group(2))
            if tag == "script":
                url = a.get("src", "")
            elif "stylesheet" in a.get("rel", "").lower().split():
                url = a.get("href", "")
            else:
                continue
            if not url.startswith(("https://", "http://", "//")):
                continue  # the app's own files
            checked += 1
            line = html.count("\n", 0, m.start()) + 1
            where = f"file={rel},line={line}"
            if url.startswith("http://"):
                print(f"::error {where}::Load {url} over https.")
                errors += 1
            integrity = a.get("integrity", "").strip()
            if not integrity:
                level = "error" if MISSING_IS_ERROR else "warning"
                print(f"::{level} {where}::{url} has no integrity= hash.")
                errors += MISSING_IS_ERROR
                continue
            if "crossorigin" not in a:
                print(f"::error {where}::{url} has integrity= but no crossorigin= (the browser will block it).")
                errors += 1
            try:
                body = fetch("https:" + url if url.startswith("//") else url)
            except Exception as e:  # noqa: BLE001 - any failure to fetch is a CI failure
                print(f"::error {where}::Could not fetch {url}: {e}")
                errors += 1
                continue
            ok = False
            for token in integrity.split():
                algo, _, want = token.partition("-")
                if algo in ("sha256", "sha384", "sha512"):
                    got = base64.b64encode(hashlib.new(algo, body).digest()).decode()
                    ok |= got == want
            if ok:
                print(f"ok  {url}")
            else:
                print(f"::error {where}::integrity= does not match the file served at {url}.")
                errors += 1
    if not files:
        print("::notice::No HTML in the repository yet; nothing to check.")
    else:
        print(f"{checked} CDN resource(s) checked, {errors} error(s).")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
