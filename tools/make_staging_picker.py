#!/usr/bin/env python3
"""Writes the staging picker, dev.mienergiapr.com (#183): one page with a dropdown of the open pull requests that have a
staging preview, each opening pr-<N>.energiapr-staging.pages.dev, plus a link to production.

Input: a JSON array of open pull requests on stdin, each {"number", "title", "draft", "app"} ("app": true when the pull
request changes app files, so it has a preview). Output: OUTPUT_DIR/index.html. Run by .github/workflows/deploy-staging.yml;
never part of the app. Plain HTML and CSS, no script from anywhere else, no request at runtime.

  gh api ... | python3 tools/make_staging_picker.py OUTPUT_DIR
"""
import html
import json
import sys
from datetime import datetime, timezone

PREVIEW = "https://pr-{n}.energiapr-staging.pages.dev/"
PRODUCTION = "https://mienergiapr.com/"


def page(prs, built):
    with_preview = sorted((p for p in prs if p["app"]), key=lambda p: -p["number"])
    without = sorted((p for p in prs if not p["app"]), key=lambda p: -p["number"])
    options = "\n".join(
        f'        <option value="{PREVIEW.format(n=p["number"])}">#{p["number"]} · {html.escape(p["title"])}'
        f'{" (draft)" if p["draft"] else ""}</option>'
        for p in with_preview)
    picker = f"""      <form action="#" onsubmit="return false">
        <label for="pr">Pull request</label>
        <div class="row">
          <select id="pr">
{options}
          </select>
          <a class="btn" id="open" href="{PREVIEW.format(n=with_preview[0]["number"])}">Open</a>
        </div>
      </form>
      <script>
        const sel = document.querySelector('#pr'), open = document.querySelector('#open');
        sel.addEventListener('change', () => {{ open.href = sel.value; }});
      </script>""" if with_preview else '      <p class="muted">No open pull request changes the app right now.</p>'
    others = ""
    if without:
        items = "\n".join(f'        <li>#{p["number"]} · {html.escape(p["title"])}</li>' for p in without)
        others = f"""
      <h2>No preview (no app changes)</h2>
      <ul class="muted">
{items}
      </ul>"""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>EnergíaPR · Staging</title>
  <style>
    body {{ margin: 0; background: #fff; color: #1f2328; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }}
    main {{ max-width: 560px; margin: 0 auto; padding: 32px 20px; }}
    h1 {{ font-size: 22px; margin: 0 0 4px; }}
    h2 {{ font-size: 15px; margin: 28px 0 6px; }}
    label {{ display: block; font-weight: 600; margin: 20px 0 6px; }}
    .row {{ display: flex; gap: 8px; }}
    select {{ flex: 1; min-width: 0; font: inherit; padding: 10px; border: 1px solid #d0d7de; border-radius: 8px; background: #fff; }}
    .btn {{ background: #0969da; color: #fff; text-decoration: none; padding: 10px 18px; border-radius: 8px; font-weight: 600; }}
    .muted {{ color: #59636e; font-size: 14px; }}
    ul {{ padding-left: 18px; margin: 0; }}
    footer {{ margin-top: 32px; }}
    a {{ color: #0969da; }}
  </style>
</head>
<body>
  <main>
    <h1>EnergíaPR · Staging</h1>
    <p class="muted">Each open pull request that changes the app, updated on every push. The footer of a preview shows its commit.</p>
{picker}{others}
    <footer class="muted">
      <a href="{PRODUCTION}">Production (mienergiapr.com)</a> · List updated {built}
    </footer>
  </main>
</body>
</html>
"""


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: make_staging_picker.py OUTPUT_DIR < prs.json")
    prs = json.load(sys.stdin)
    built = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    out = sys.argv[1].rstrip("/") + "/index.html"
    with open(out, "w", encoding="utf-8") as f:
        f.write(page(prs, built))
    print(f"{out}: {sum(p['app'] for p in prs)} with a preview, {sum(not p['app'] for p in prs)} without")


if __name__ == "__main__":
    main()
