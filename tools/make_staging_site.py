#!/usr/bin/env python3
"""Finishes the staging site, dev.mienergiapr.com (#183), after deploy-staging.yml has copied each open pull request's app
files into SITE/pr-<N>/ (tools/collect_app_files.sh):

- in each SITE/pr-<N>/index.html, writes the commit on the <html> tag (data-commit, so the footer reads
  "Staging · Showing PR #N · commit abc1234") and adds the staging bar right after <body>: a dropdown of the open pull
  requests that switches the whole page to another one, keeping the page you're on (#/consumption stays #/consumption);
- writes SITE/index.html, which sends you to the most recently updated pull request (or says there is none).

The bar is added here, at deploy time, never in the repository: the app's own code doesn't change and production never has it.
Input on stdin: a JSON array of the open pull requests that change the app, each {"number", "title", "draft", "sha",
"updated"} (ISO 8601). Plain HTML, CSS and a few lines of script; no request at runtime, nothing from another site.

  python3 tools/make_staging_site.py SITE < prs.json
"""
import html
import json
import re
import sys

BAR = """<div id="staging-bar" role="region" aria-label="Staging">
<style>
#staging-bar{{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:8px 16px;background:#13202D;color:#FFFFFF;
  font:14px/1.3 'Atkinson Hyperlegible Next',system-ui,sans-serif}}
#staging-bar .sb-tag{{font-weight:700;font-size:12px;letter-spacing:.04em;text-transform:uppercase;background:#FFFFFF;color:#13202D;
  border-radius:999px;padding:2px 9px}}
#staging-bar label{{font-weight:700}}
#staging-bar select{{flex:0 1 420px;min-width:0;height:36px;padding:0 10px;font:inherit;color:#13202D;background:#FFFFFF;
  border:0;border-radius:8px}}
#staging-bar select:focus-visible{{outline:3px solid #8DB8E8;outline-offset:2px}}
#staging-bar .sb-commit{{margin-left:auto;font-family:'Atkinson Hyperlegible Mono',ui-monospace,monospace;color:#C9D4DE}}
@media (max-width:600px){{#staging-bar .sb-commit{{display:none}}}}
</style>
<span class="sb-tag">Staging</span>
<label for="staging-pr">PR</label>
<select id="staging-pr">
{options}
</select>
<span class="sb-commit">commit {commit}</span>
<script>
(function () {{
  var sel = document.getElementById('staging-pr');
  sel.addEventListener('change', function () {{ location.href = '/pr-' + sel.value + '/' + location.hash; }});
}})();
</script>
</div>
"""

ROOT = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>EnergíaPR · Staging</title>
{redirect}
<style>
body{{margin:0;background:#FFFFFF;color:#13202D;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}}
main{{max-width:560px;margin:0 auto;padding:40px 20px}}
a{{color:#1F5C9E}}
</style>
</head>
<body>
<main>
<h1 style="font-size:22px">EnergíaPR · Staging</h1>
<p>{message}</p>
<p><a href="https://mienergiapr.com/">Production (mienergiapr.com)</a></p>
</main>
</body>
</html>
"""


def options(prs, current):
    out = []
    for p in prs:
        sel = ' selected' if p["number"] == current else ''
        draft = ' (draft)' if p["draft"] else ''
        out.append(f'<option value="{p["number"]}"{sel}>#{p["number"]} · {html.escape(p["title"])}{draft}</option>')
    return "\n".join(out)


def finish_pr(site, pr, prs):
    path = f"{site}/pr-{pr['number']}/index.html"
    with open(path, encoding="utf-8") as f:
        page = f.read()
    sha = pr["sha"]
    if not re.fullmatch(r"[0-9a-f]{40}", sha):
        sys.exit(f"pr-{pr['number']}: not a commit hash: {sha!r}")
    page, n_html = re.subn(r"<html\b", f'<html data-commit="{sha}"', page, count=1)
    bar = BAR.format(options=options(prs, pr["number"]), commit=sha[:7])
    page, n_body = re.subn(r"(<body\b[^>]*>)", lambda m: m.group(1) + "\n" + bar, page, count=1)
    if n_html != 1 or n_body != 1:
        sys.exit(f"pr-{pr['number']}: index.html has no <html> or <body> tag")
    with open(path, "w", encoding="utf-8") as f:
        f.write(page)


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: make_staging_site.py SITE < prs.json")
    site = sys.argv[1].rstrip("/")
    prs = sorted(json.load(sys.stdin), key=lambda p: -p["number"])
    for pr in prs:
        finish_pr(site, pr, prs)
    if prs:
        newest = max(prs, key=lambda p: p["updated"])["number"]
        redirect = f'<meta http-equiv="refresh" content="0; url=/pr-{newest}/">'
        message = f'Opening the most recently updated pull request, <a href="/pr-{newest}/">#{newest}</a>…'
    else:
        redirect = ""
        message = "No open pull request changes the app right now."
    with open(f"{site}/index.html", "w", encoding="utf-8") as f:
        f.write(ROOT.format(redirect=redirect, message=message))
    print(f"{site}: {len(prs)} pull request(s): " + ", ".join(f"#{p['number']}" for p in prs))


if __name__ == "__main__":
    main()
