#!/usr/bin/env python3
"""Finishes the staging site, dev.mienergiapr.com (#183), after deploy-staging.yml has copied the app files of each open pull
request's last 2 commits that changed the app (After, and Before it) into SITE/pr-<N>/<commit>/ (tools/collect_app_files.sh, 7-character commit):

- in each copy's index.html: the commit on the <html> tag (data-commit) and the PR number (data-pr, when the commit didn't set
  it yet), so the footer reads "Staging · Showing PR #N · commit abc1234"; and, right after <body>, the staging bar: a PR
  dropdown and a Commit dropdown that reload the whole page as another pull request (its latest commit) or another commit,
  keeping the page you're on (#/consumption stays #/consumption), labelled After (the latest) and Before (the one before it), with a way back to After from Before;
  In each copy the bar also has Edit mode (tools/staging_edit.js, inlined): edit the pull request's text in place and leave
  notes, then copy them as one comment for the pull request;
- SITE/pr-<N>/index.html: sends you to that pull request's latest commit;
- SITE/index.html, the start page: the same bar with nothing chosen, and a card per pull request.

The bar is added here, at deploy time, never in the repository: the app's own code doesn't change and production never has it.
Input on stdin: a JSON array of the open pull requests that change the app, each {"number", "title", "draft", "updated"
(ISO 8601), "commits": [{"sha" (40 characters), "message", "date"}, ...] newest first}. Plain HTML, CSS and a few lines of
script; no request at runtime, nothing from another site.

  python3 tools/make_staging_site.py SITE < prs.json
"""
import html
import json
import os
import re
import sys

STYLE = """<style>
#staging-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:8px 16px;background:#13202D;color:#FFFFFF;
  font:14px/1.3 'Atkinson Hyperlegible Next',system-ui,sans-serif}
#staging-bar .sb-tag{font-weight:700;font-size:12px;letter-spacing:.04em;text-transform:uppercase;background:#FFFFFF;color:#13202D;
  border-radius:999px;padding:2px 9px}
#staging-bar .sb-old{font-weight:700;font-size:12px;background:#F4C77A;color:#13202D;border-radius:999px;padding:2px 9px}
#staging-bar label{font-weight:700}
#staging-bar .sb-field{display:flex;align-items:center;gap:8px;min-width:0}
#staging-bar select{min-width:0;height:36px;padding:0 10px;font:inherit;color:#13202D;background:#FFFFFF;border:0;border-radius:8px}
#staging-bar #staging-pr{width:380px}
#staging-bar #staging-commit{width:320px}
#staging-bar select:disabled{background:#2C3B49;color:#8A99A8}
#staging-bar select:focus-visible,#staging-bar a:focus-visible{outline:3px solid #8DB8E8;outline-offset:2px}
#staging-bar a{color:#FFFFFF;font-weight:700}
#staging-bar .sb-prod{margin-left:auto;color:#C9D4DE;font-weight:400}
#staging-bar button{height:36px;padding:0 14px;font:inherit;font-weight:700;color:#13202D;background:#FFFFFF;border:0;border-radius:8px;cursor:pointer}
#staging-bar button[aria-pressed="true"]{background:#F4C77A}
#staging-bar button:focus-visible{outline:3px solid #8DB8E8;outline-offset:2px}
#staging-bar .sb-edit{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
#staging-bar #se-tools{display:flex;align-items:center;gap:8px}
#staging-bar #se-tools[hidden],#staging-bar #se-hint[hidden]{display:none}
#staging-bar #se-count{color:#C9D4DE}
#staging-bar #se-hint{flex:1 1 100%;color:#C9D4DE;font-size:13px}
@media (max-width:760px){#staging-bar .sb-field{flex:1 1 100%}#staging-bar label{flex:0 0 58px}#staging-bar #staging-pr,#staging-bar #staging-commit{width:auto;flex:1 1 auto}}
</style>"""

SCRIPT = """<script>
(function () {
  var pr = document.getElementById('staging-pr'), commit = document.getElementById('staging-commit');
  pr.addEventListener('change', function () { if (pr.value) location.href = '/pr-' + pr.value + '/' + location.hash; });
  if (!commit.disabled) commit.addEventListener('change', function () {
    location.href = '/pr-' + pr.value + '/' + commit.value + '/' + location.hash;
  });
  var latest = document.getElementById('staging-latest');
  if (latest) latest.href += location.hash;
})();
</script>"""


with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "staging_edit.js"), encoding="utf-8") as _f:
    EDIT_JS = _f.read()
if "</script" in EDIT_JS.lower():
    sys.exit("staging_edit.js must not contain </script")


def short(text, n=48):
    text = text.split("\n", 1)[0].strip()
    return text if len(text) <= n else text[: n - 1] + "…"


def pr_options(prs, current):
    out = [] if current else ['<option value="" selected>Choose a pull request…</option>']
    for p in prs:
        sel = " selected" if p["number"] == current else ""
        draft = " (draft)" if p["draft"] else ""
        out.append(f'<option value="{p["number"]}"{sel}>#{p["number"]} · {html.escape(p["title"])}{draft}</option>')
    return "\n".join(out)


def bar(prs, pr=None, sha=None):
    parts = [STYLE, '<div id="staging-bar" role="region" aria-label="Staging">', '<span class="sb-tag">Staging</span>']
    if pr and sha != pr["commits"][0]["sha"]:
        parts.append('<span class="sb-old">Before</span>')
        parts.append(f'<a href="/pr-{pr["number"]}/{pr["commits"][0]["sha"][:7]}/" id="staging-latest">Show after</a>')
    parts.append('<span class="sb-field"><label for="staging-pr">PR</label>')
    parts.append(f'<select id="staging-pr">\n{pr_options(prs, pr["number"] if pr else None)}\n</select></span>')
    parts.append('<span class="sb-field"><label for="staging-commit">Commit</label>')
    if pr:
        opts = []
        for i, c in enumerate(pr["commits"]):
            sel = " selected" if c["sha"] == sha else ""
            label = "After (latest)" if i == 0 else "Before"
            opts.append(f'<option value="{c["sha"][:7]}"{sel}>{label} · {c["sha"][:7]} · {html.escape(short(c["message"], 40))}</option>')
        parts.append('<select id="staging-commit">\n' + "\n".join(opts) + "\n</select></span>")
    else:
        parts.append('<select id="staging-commit" disabled><option>Choose a PR first</option></select></span>')
    if pr:
        parts.append('<span class="sb-edit"><button type="button" id="se-toggle" aria-pressed="false">Edit</button>'
                     '<span id="se-tools" hidden><span id="se-count">0 changes</span>'
                     '<button type="button" id="se-copy">Copy changes</button><button type="button" id="se-clear">Clear</button></span></span>')
    parts.append('<a class="sb-prod" href="https://mienergiapr.com/">Production</a>')
    if pr:
        parts.append('<span id="se-hint" hidden>Click text to change it (Enter keeps it, Esc undoes it). '
                     'Alt-click, or press and hold on a phone, to add a note. Links and buttons don\'t act while Edit is on.</span>')
    parts.append(SCRIPT)
    if pr:
        parts.append("<script>\n" + EDIT_JS + "</script>")
    parts.append("</div>")
    return "\n".join(parts)


def finish_copy(site, pr, commit, prs):
    sha = commit["sha"]
    if not re.fullmatch(r"[0-9a-f]{40}", sha):
        sys.exit(f"pr-{pr['number']}: not a commit hash: {sha!r}")
    path = f"{site}/pr-{pr['number']}/{sha[:7]}/index.html"
    with open(path, encoding="utf-8") as f:
        page = f.read()
    m = re.search(r"<html\b[^>]*>", page)
    if not m:
        sys.exit(f"{path}: no <html> tag")
    tag = m.group(0)
    if re.search(r'\bdata-pr="\d+"', tag) is None:   # a commit from before the PR number was set
        tag = re.sub(r'\s*\bdata-pr="[^"]*"', "", tag).replace("<html", f'<html data-pr="{pr["number"]}"', 1)
    tag = tag.replace("<html", f'<html data-commit="{sha}"', 1)
    page = page[: m.start()] + tag + page[m.end():]
    page, n = re.subn(r"(<body\b[^>]*>)", lambda b: b.group(1) + "\n" + bar(prs, pr, sha), page, count=1)
    if n != 1:
        sys.exit(f"{path}: no <body> tag")
    with open(path, "w", encoding="utf-8") as f:
        f.write(page)


def redirect_page(target, title):
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow">
<title>{html.escape(title)}</title>
<script>location.replace('{target}' + location.hash);</script>
<meta http-equiv="refresh" content="0; url={target}">
</head><body><p><a href="{target}">{html.escape(title)}</a></p></body></html>
"""


def start_page(prs):
    cards = []
    for p in prs:
        status = '<span class="st draft">Draft</span>' if p["draft"] else '<span class="st ready">Ready</span>'
        n = len(p["commits"])
        cards.append(f"""<a class="card" href="/pr-{p["number"]}/">
<span class="top"><span class="num">#{p["number"]}</span>{status}<span class="when" data-when="{html.escape(p["updated"])}"></span></span>
<span class="title">{html.escape(p["title"])}</span>
<span class="meta">Latest <span class="mono">{p["commits"][0]["sha"][:7]}</span> · {"before and after" if n > 1 else "1 commit"}</span>
</a>""")
    body = ('<div class="cards">\n' + "\n".join(cards) + "\n</div>") if prs else '<p class="muted">No open pull request changes the app right now.</p>'
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>EnergíaPR · Staging</title>
<style>
body{{margin:0;background:#F7F9FA;color:#13202D;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}}
main{{max-width:760px;margin:0 auto;padding:56px 20px 40px;display:flex;flex-direction:column;align-items:center;gap:24px;text-align:center}}
h1{{margin:0;font-size:28px}}
.muted{{margin:0;color:#4A5866}}
.cards{{width:100%;display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px;text-align:left}}
.card{{display:flex;flex-direction:column;gap:8px;padding:18px 20px;background:#FFFFFF;border:1px solid #D6DEE5;border-radius:12px;
  text-decoration:none;color:#13202D}}
.card:hover,.card:focus-visible{{border-color:#1F5C9E;outline:none}}
.top{{display:flex;align-items:center;gap:8px;font-size:13px;color:#4A5866}}
.num,.mono{{font-family:ui-monospace,monospace}}
.num{{font-size:14px}}
.st{{font-size:12px;font-weight:600;border-radius:999px;padding:1px 8px}}
.draft{{color:#4A5866;border:1px solid #D6DEE5}}
.ready{{color:#FFFFFF;background:#1F5C9E}}
.when{{margin-left:auto}}
.title{{font-size:17px;font-weight:700}}
.meta{{font-size:13px;color:#4A5866}}
</style>
</head>
<body>
{bar(prs)}
<main>
<div>
<h1>Choose a pull request to test</h1>
<p class="muted">Pick one in the bar above, or below. Each opens at its latest commit (After); the commit before it (Before) is in the Commit list.</p>
</div>
{body}
<p class="muted" style="font-size:13px">Only pull requests that change the app are listed. Saved data carries over between them.</p>
</main>
<script>
document.querySelectorAll('[data-when]').forEach(function (el) {{
  var d = new Date(el.getAttribute('data-when'));
  if (!isNaN(d)) el.textContent = 'Updated ' + d.toLocaleString(undefined, {{ month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }});
}});
</script>
</body>
</html>
"""


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: make_staging_site.py SITE < prs.json")
    site = sys.argv[1].rstrip("/")
    prs = [p for p in json.load(sys.stdin) if p.get("commits")]
    prs.sort(key=lambda p: p["updated"], reverse=True)
    for pr in prs:
        for c in pr["commits"]:
            finish_copy(site, pr, c, prs)
        latest = pr["commits"][0]["sha"][:7]
        with open(f"{site}/pr-{pr['number']}/index.html", "w", encoding="utf-8") as f:
            f.write(redirect_page(f"/pr-{pr['number']}/{latest}/", f"PR #{pr['number']}, latest commit"))
    with open(f"{site}/index.html", "w", encoding="utf-8") as f:
        f.write(start_page(prs))
    print(f"{site}: " + (", ".join(f"#{p['number']} ({len(p['commits'])} commits)" for p in prs) or "no pull requests"))


if __name__ == "__main__":
    main()
