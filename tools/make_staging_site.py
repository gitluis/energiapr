#!/usr/bin/env python3
"""Finishes the staging site, dev.mienergiapr.com (#183), after deploy-staging.yml has copied the app files of each open pull
request's last 2 commits that changed the app (Current, and Previous before it) into SITE/pr-<N>/<commit>/, and master's into a
folder of its own (tools/collect_app_files.sh, 7-character commit):

- in each copy's index.html: the commit on the <html> tag (data-commit) and the PR number (data-pr, when the commit didn't set
  it yet), so the footer reads "Staging · Showing PR #N · commit abc1234"; and, right after <body>, the staging bar: a PR
  dropdown that reloads the whole page as another pull request (its current commit), and three buttons, Live | Previous |
  Current, that reload it at master as production has it, at the commit before the latest, or at the latest, all keeping the
  page you're on (#/consumption stays #/consumption). A pull request with one commit has Live | Current;
  in each copy the bar also has Edit mode (tools/staging_edit.js, inlined): edit the pull request's text in place and leave
  notes, then copy them as one comment for the pull request;
- SITE/pr-<N>/live/: a copy of master (--live), one per pull request so its bar knows which pull request you came from; its
  <html> tag gets data-commit and data-live, so the footer reads "Staging · Showing Live · commit abc1234". No Edit mode there;
- SITE/pr-<N>/index.html: sends you to that pull request's current commit;
- SITE/index.html, the start page: the same bar with nothing chosen, and a card per pull request.

The bar is added here, at deploy time, never in the repository: the app's own code doesn't change and production never has it.
Input on stdin: a JSON array of the open pull requests that change the app, each {"number", "title", "draft", "updated"
(ISO 8601), "commits": [{"sha" (40 characters), "message", "date"}, ...] newest first}. Plain HTML, CSS and a few lines of
script; no request at runtime, nothing from another site.

  python3 tools/make_staging_site.py SITE [--live DIR --live-sha SHA --live-message TEXT] < prs.json
"""
import argparse
import html
import json
import os
import re
import shutil
import sys

STYLE = """<style>
#staging-bar{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:8px 16px 14px;background:#F2F5F7;color:#13202D;
  font:14px/1.3 'Atkinson Hyperlegible Next',system-ui,sans-serif}
#staging-bar::after{content:"";position:absolute;left:0;right:0;bottom:0;height:6px;
  background:repeating-linear-gradient(-45deg,#F4C77A 0 10px,#13202D 10px 20px)}
#staging-bar .sb-tag{order:0;font-weight:700;font-size:12px;letter-spacing:.04em;text-transform:uppercase;background:#FFFFFF;color:#1F5C9E;
  border:1px solid #1F5C9E;border-radius:999px;padding:1px 8px}
#staging-bar label{font-weight:700}
#staging-bar .sb-field{order:1;display:flex;align-items:center;gap:8px;min-width:0}
#staging-bar select{min-width:0;height:36px;padding:0 10px;font:inherit;color:#13202D;background:#FFFFFF;border:1px solid #C3CDD6;border-radius:8px}
#staging-bar #staging-pr{width:380px}
#staging-bar .sb-commits{order:1;display:flex;gap:4px}
#staging-bar .sb-commit{display:flex;align-items:center;justify-content:center;min-width:0;height:36px;box-sizing:border-box;padding:0 14px;
  font-weight:700;text-decoration:none;color:#13202D;background:#FFFFFF;border:1px solid #C3CDD6;border-radius:8px}
#staging-bar .sb-live[aria-current]{background:#2E7D4F;border-color:#2E7D4F;color:#FFFFFF}
#staging-bar .sb-previous[aria-current]{background:#F4C77A;border-color:#C98A1F}
#staging-bar .sb-current[aria-current]{background:#1F5C9E;border-color:#1F5C9E;color:#FFFFFF}
#staging-bar button{height:36px;padding:0 14px;font:inherit;font-weight:700;color:#13202D;background:#FFFFFF;border:1px solid #C3CDD6;border-radius:8px;cursor:pointer}
#staging-bar button:disabled{color:#8A99A8;cursor:default}
#staging-bar #se-toggle{order:1;margin-left:auto;display:flex;align-items:center;justify-content:center;gap:6px;min-width:0}
#staging-bar #se-toggle[aria-pressed="true"]{background:#13202D;border-color:#13202D;color:#FFFFFF}
#staging-bar select:focus-visible,#staging-bar a:focus-visible,#staging-bar button:focus-visible{outline:3px solid #8DB8E8;outline-offset:2px}
#staging-bar #se-tools{order:4;flex:1 1 100%;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding-top:8px;border-top:1px solid #D6DEE5}
#staging-bar #se-tools[hidden]{display:none}
#staging-bar #se-count{order:0;font-weight:700}
#staging-bar #se-hint{order:1;flex:1 1 480px;display:flex;flex-wrap:wrap;gap:4px 16px;color:#4A5866;font-size:13px}
#staging-bar #se-hint b{color:#13202D}
#staging-bar .se-btns{order:2;margin-left:auto;display:flex;gap:8px}
#staging-bar .sb-phone{display:none}
@media (max-width:760px){
  #staging-bar{padding:10px 12px 16px}
  #staging-bar select,#staging-bar .sb-commit,#staging-bar button{height:44px}
  #staging-bar .sb-field{flex:1 1 0}
  #staging-bar #staging-pr{width:auto;flex:1 1 auto}
  #staging-bar #se-toggle{order:1;margin-left:0;padding:0 10px}
  #staging-bar .sb-commits{order:2;flex:1 1 100%}
  #staging-bar .sb-commit{flex:1 1 0;padding:0 4px;font-size:13px}
  #staging-bar .sb-desk{display:none}
  #staging-bar .sb-phone{display:inline}
  #staging-bar #se-hint{order:0;flex:1 1 100%}
  #staging-bar #se-count{order:1}
}
</style>"""

SCRIPT = """<script>
(function () {
  var pr = document.getElementById('staging-pr');
  pr.addEventListener('change', function () { if (pr.value) location.href = '/pr-' + pr.value + '/' + location.hash; });
  // On a phone the list shows only each pull request's number; the full "#N · title" is the list's tooltip.
  var phone = window.matchMedia ? matchMedia('(max-width: 760px)') : null;
  function labels() {
    Array.prototype.forEach.call(pr.options, function (o) {
      if (!o.hasAttribute('data-full')) o.setAttribute('data-full', o.textContent);
      o.textContent = phone && phone.matches && o.value ? '#' + o.value : o.getAttribute('data-full');
    });
    pr.title = pr.options[pr.selectedIndex] ? pr.options[pr.selectedIndex].getAttribute('data-full') : '';
  }
  labels();
  if (phone && phone.addEventListener) phone.addEventListener('change', labels);
  // Live, Previous and Current keep the page you're on (#/consumption stays #/consumption).
  var links = document.querySelectorAll('#staging-bar .sb-commit');
  function keepPage() {
    Array.prototype.forEach.call(links, function (a) { a.href = a.getAttribute('href').split('#')[0] + location.hash; });
  }
  keepPage();
  window.addEventListener('hashchange', keepPage);
})();
</script>"""

PENCIL = ('<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
          'stroke-linecap="round" stroke-linejoin="round"><path d="M21.17 6.81a2.82 2.82 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83'
          'l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/></svg>')

HINT = ('<span id="se-hint">'
        '<span><b>1</b> <span class="sb-desk">Click</span><span class="sb-phone">Tap</span> text to change it.</span>'
        '<span><b>2</b> <span class="sb-desk">Alt-click anything</span><span class="sb-phone">Press and hold</span> to leave a note.</span>'
        '<span><b>3</b> Copy changes, then paste them in a PR comment.</span></span>')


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


def commit_link(href, which, here, title):
    current = ' aria-current="true"' if here else ""
    return f'<a class="sb-commit sb-{which.lower()}" href="{href}"{current} title="{html.escape(title)}">{which}</a>'


def bar(prs, pr=None, sha=None, live=None):
    """The staging bar. sha: the commit this copy shows; None on the start page and on Live. live: master's commit and message
    ({"sha", "message"}) when the site has Live; on_live is this copy being Live."""
    on_live = pr is not None and sha is None
    parts = [STYLE, '<div id="staging-bar" role="region" aria-label="Staging">', '<span class="sb-tag">Staging</span>']
    parts.append('<span class="sb-field"><label for="staging-pr">PR</label>')
    parts.append(f'<select id="staging-pr">\n{pr_options(prs, pr["number"] if pr else None)}\n</select></span>')
    if pr:
        n, commits = pr["number"], pr["commits"]
        links = []
        if live:
            links.append(commit_link(f"/pr-{n}/live/", "Live", on_live,
                                     f'Live: what mienergiapr.com shows right now (master, commit {live["sha"][:7]}). Compare this PR against it.'))
        if len(commits) > 1:   # Previous: the commit before the latest; a pull request with one commit has none
            c = commits[1]
            links.append(commit_link(f"/pr-{n}/{c['sha'][:7]}/", "Previous", c["sha"] == sha,
                                     f'Previous: PR #{n} one commit back ({c["sha"][:7]}: {short(c["message"], 60)})'))
        c = commits[0]
        links.append(commit_link(f"/pr-{n}/{c['sha'][:7]}/", "Current", c["sha"] == sha,
                                 f'Current: PR #{n} now, its latest commit ({c["sha"][:7]}: {short(c["message"], 60)})'))
        parts.append('<nav class="sb-commits" aria-label="Commit">' + "".join(links) + "</nav>")
        if not on_live:   # Edits become a comment on the pull request; Live isn't one
            parts.append(f'<button type="button" id="se-toggle" aria-pressed="false">{PENCIL}<span id="se-label">Edit</span></button>')
            parts.append('<div id="se-tools" hidden><span id="se-count">No changes yet</span>' + HINT +
                         '<span class="se-btns"><button type="button" id="se-copy">Copy changes</button>'
                         '<button type="button" id="se-clear">Clear</button></span></div>')
    parts.append(SCRIPT)
    if pr and not on_live:
        parts.append("<script>\n" + EDIT_JS + "</script>")
    parts.append("</div>")
    return "\n".join(parts)


def add_bar(path, tag_fix, bar_html):
    """Writes the <html> tag change and the bar right after <body> into the copy at path."""
    with open(path, encoding="utf-8") as f:
        page = f.read()
    m = re.search(r"<html\b[^>]*>", page)
    if not m:
        sys.exit(f"{path}: no <html> tag")
    page = page[: m.start()] + tag_fix(m.group(0)) + page[m.end():]
    page, n = re.subn(r"(<body\b[^>]*>)", lambda b: b.group(1) + "\n" + bar_html, page, count=1)
    if n != 1:
        sys.exit(f"{path}: no <body> tag")
    with open(path, "w", encoding="utf-8") as f:
        f.write(page)


def check_sha(sha, what):
    if not re.fullmatch(r"[0-9a-f]{40}", sha):
        sys.exit(f"{what}: not a commit hash: {sha!r}")


def finish_copy(site, pr, commit, prs, live):
    sha = commit["sha"]
    check_sha(sha, f"pr-{pr['number']}")

    def tag_fix(tag):
        if re.search(r'\bdata-pr="\d+"', tag) is None:   # a commit from before the PR number was set
            tag = re.sub(r'\s*\bdata-pr="[^"]*"', "", tag).replace("<html", f'<html data-pr="{pr["number"]}"', 1)
        return tag.replace("<html", f'<html data-commit="{sha}"', 1)
    add_bar(f"{site}/pr-{pr['number']}/{sha[:7]}/index.html", tag_fix, bar(prs, pr, sha, live))


def finish_live(site, pr, live_dir, live, prs):
    """A pull request's Live: a copy of master in SITE/pr-<N>/live/, marked as Live for the footer, with no PR number."""
    dest = f"{site}/pr-{pr['number']}/live"
    shutil.copytree(live_dir, dest)

    def tag_fix(tag):
        tag = re.sub(r'\s*\bdata-pr="[^"]*"', "", tag)
        return tag.replace("<html", f'<html data-commit="{live["sha"]}" data-live="true"', 1)
    add_bar(f"{dest}/index.html", tag_fix, bar(prs, pr, None, live))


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
<span class="meta">Current <span class="mono">{p["commits"][0]["sha"][:7]}</span> · {"with Previous" if n > 1 else "1 commit"}</span>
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
<p class="muted">Pick one in the bar above, or below. Each opens at its current commit. Its previous commit, and what’s live now, are one tap away in the bar.</p>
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
    ap = argparse.ArgumentParser(description="Finishes the staging site (#183).")
    ap.add_argument("site")
    ap.add_argument("--live", help="master's app files (tools/collect_app_files.sh), copied as each pull request's Live")
    ap.add_argument("--live-sha", help="master's commit, 40 characters")
    ap.add_argument("--live-message", default="", help="master's commit message")
    args = ap.parse_args()
    site = args.site.rstrip("/")
    live = None
    if args.live:
        if not os.path.isfile(os.path.join(args.live, "index.html")):
            sys.exit(f"--live {args.live}: no index.html")
        check_sha(args.live_sha or "", "--live-sha")
        live = {"sha": args.live_sha, "message": args.live_message}
    prs = [p for p in json.load(sys.stdin) if p.get("commits")]
    prs.sort(key=lambda p: p["updated"], reverse=True)
    for pr in prs:
        for c in pr["commits"]:
            finish_copy(site, pr, c, prs, live)
        if live:
            finish_live(site, pr, args.live, live, prs)
        latest = pr["commits"][0]["sha"][:7]
        with open(f"{site}/pr-{pr['number']}/index.html", "w", encoding="utf-8") as f:
            f.write(redirect_page(f"/pr-{pr['number']}/{latest}/", f"PR #{pr['number']}, current commit"))
    with open(f"{site}/index.html", "w", encoding="utf-8") as f:
        f.write(start_page(prs))
    print(f"{site}: " + (", ".join(f"#{p['number']} ({len(p['commits'])} commits)" for p in prs) or "no pull requests")
          + (f"; Live at {live['sha'][:7]}" if live else ""))


if __name__ == "__main__":
    main()
