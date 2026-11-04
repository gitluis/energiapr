#!/usr/bin/env python3
"""CI: JavaScript syntax check (no npm, standard library only).

Runs `node --check` on every tracked .js file, and on every inline <script> block in
every tracked .html file (each written to a temporary file first). Script blocks with a
src= attribute or a non-JavaScript type (e.g. application/json) are skipped.

Exit 1 on any syntax error. Passes with a notice when there is nothing to check yet.
"""
import pathlib
import re
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
JS_TYPES = {"", "text/javascript", "application/javascript", "module"}
SCRIPT = re.compile(r"<script\b([^>]*)>(.*?)</script\s*>", re.I | re.S)
ATTR_SRC = re.compile(r"\bsrc\s*=", re.I)
ATTR_TYPE = re.compile(r"""\btype\s*=\s*["']?([^"'\s>]+)""", re.I)


def tracked(*patterns):
    out = subprocess.run(["git", "ls-files", "-z", "--", *patterns], cwd=ROOT,
                         capture_output=True, text=True, check=True).stdout
    return [ROOT / p for p in out.split("\0") if p]


def node_check(path, label):
    r = subprocess.run(["node", "--check", str(path)], capture_output=True, text=True)
    if r.returncode != 0:
        msg = (r.stderr or r.stdout).strip().replace(str(path), label)
        print(f"::error file={label}::JavaScript syntax error\n{msg}")
        return False
    return True


def main():
    ok = True
    checked = 0
    for f in tracked("*.js"):
        rel = f.relative_to(ROOT).as_posix()
        ok &= node_check(f, rel)
        checked += 1
    for f in tracked("*.html"):
        rel = f.relative_to(ROOT).as_posix()
        html = f.read_text(encoding="utf-8")
        for i, m in enumerate(SCRIPT.finditer(html), 1):
            attrs, body = m.group(1), m.group(2)
            t = ATTR_TYPE.search(attrs)
            if ATTR_SRC.search(attrs) or (t and t.group(1).lower() not in JS_TYPES):
                continue
            if not body.strip():
                continue
            line = html.count("\n", 0, m.start(2)) + 1
            with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tmp:
                tmp.write("\n" * (line - 1) + body)  # keep line numbers matching the HTML file
            ok &= node_check(pathlib.Path(tmp.name), f"{rel} (inline script {i})")
            pathlib.Path(tmp.name).unlink()
            checked += 1
    if checked == 0:
        print("::notice::No JavaScript in the repository yet; nothing to check.")
    else:
        print(f"{checked} script(s) checked, {'no errors' if ok else 'errors above'}.")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
