#!/usr/bin/env python3
"""Lists what the staging site shows (#225), for deploy-staging.yml: every open pull request with its last 5 commits, newest
first, and which of them change the app. Writes the JSON that tools/make_staging_site.py reads to stdout, and to BUILDS the
commits whose app files must be built, one 40-character commit per line.

For each pull request: whether it changes app files at all ("app"), and when it doesn't, the files it changes ("files",
#261); whether it changes the staging tools ("tools":
tools/make_staging_site.py or tools/staging_edit.js, so deploy-staging.yml builds its folders with its own copy, #250,
unless master has changed them since the branch last took master in: then its copy is out of date and master's is used) and
its latest commit ("head"); how many commits it is behind master ("behind", from
GitHub's compare) and whether merging it would conflict ("conflict", from GitHub's mergeable flag: null while GitHub hasn't
worked it out yet); and for each commit, whether it changes the app ("app": its files match APP_FILES, and it isn't a
"Set PR number" commit, which only labels the draft) and, for one that doesn't, which commit's app it shows ("same": the
newest older commit of the pull request that changes the app, even one older than the 5 listed, or null when none does:
Live then) and the files it changes ("files", #261; only in a pull request that changes the app: otherwise the pull
request's own "files" say it).

For the start page's cards (#272), from the pull request itself (no extra request): its link on GitHub ("url"), the first
paragraph of its description's Summary as plain text ("summary", "" when it has none) and the issues it closes ("closes",
from its "Closes #N" lines, the issue written as #N, a link to it or its URL, #283).

Needs the GitHub CLI (gh) and GH_TOKEN; reads APP_FILES, REPO and MASTER from the environment.

  python3 tools/staging_prs.py BUILDS > prs.json
"""
import json
import os
import re
import subprocess
import sys

KEEP = 5
STAGING_TOOLS = re.compile(r'^tools/(make_staging_site\.py|staging_edit\.js)$')   # #250


def api(path, jq=None, paginate=False):
    cmd = ["gh", "api"] + (["--paginate"] if paginate else []) + [path] + (["--jq", jq] if jq else [])
    out = subprocess.run(cmd, check=True, capture_output=True, text=True).stdout
    return out


def lines(text):
    return [line for line in text.splitlines() if line.strip()]


def plain(md):
    """Markdown to plain text, for a card: links keep their words, and emphasis, code and HTML comments go."""
    md = re.sub(r"<!--.*?-->", "", md, flags=re.S)
    md = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", md)
    md = re.sub(r"</?[A-Za-z][^>]*>", "", md)   # real tags only: "a < b and c > d" keeps its words
    md = re.sub(r"^[ \t]*(?:[-*+]|\d+[.)])[ \t]+", "", md, flags=re.M)   # list markers, so a bulleted Summary reads as text
    md = re.sub(r"(\*\*|__|`)", "", md)
    md = re.sub(r"(?<!\w)[*_](\S(?:.*?\S)?)[*_](?!\w)", r"\1", md)
    return " ".join(md.split())


def section(body, name):
    """The lines under a pull request description's "## <name>" heading, up to the next heading of that level or higher."""
    m = re.search(rf"^##\s+{name}\s*$(.*?)(?=^#{{1,2}}\s|\Z)", body or "", flags=re.M | re.S | re.I)
    return m.group(1) if m else ""


def summary(body):
    """The first paragraph under ## Summary, as plain text (#272)."""
    for para in re.split(r"\n\s*\n", re.sub(r"<!--.*?-->", "", section(body, "Summary"), flags=re.S)):
        text = plain(para)
        if text and not text.startswith("Suggested version:"):
            return text
    return ""


def closes(body):
    """The issues a pull request closes: the lines that start with "Closes #N" (or Fixes, Resolves), as the template writes one
    per issue, in order, on a line of its own or a list item ("-", "*", "+", "1."). After the keyword the issue may be "#N",
    "gitluis/energiapr#N", a link "[#N](...)" to it on GitHub (#283; its URL names the issue) or its full URL. A "close #N"
    in the middle of a sentence (a decision about another PR, say) doesn't count, and neither does a link or URL to another
    repository's issue."""
    found = []
    text = re.sub(r"<!--.*?-->", "", body or "", flags=re.S)
    repo = re.escape(os.environ.get("REPO") or "gitluis/energiapr")   # "Closes gitluis/energiapr#N" is this repository's too
    url = rf"https://github\.com/{repo}/(?:issues|pull)/(\d+)\b"
    ref = rf"(?:\[(?:{repo})?#\d+\]\({url}\)|<?{url}>?|(?:{repo})?#(\d+)\b)"   # a link counts by its URL
    for m in re.finditer(rf"^[ \t]*(?:(?:[-*+]|\d+[.)])[ \t]+)?(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?[ \t]+{ref}", text, flags=re.I | re.M):
        n = int(next(g for g in m.groups() if g))
        if n not in found:
            found.append(n)
    return found


def main():
    builds_file = sys.argv[1]
    repo, master = os.environ["REPO"], os.environ["MASTER"]
    app_files = re.compile(os.environ["APP_FILES"])
    changes_app = lambda files: any(app_files.search(f) for f in files)
    builds, prs = [], []
    for n in lines(api(f"repos/{repo}/pulls?state=open&per_page=100", ".[].number", paginate=True)):
        pr = json.loads(api(f"repos/{repo}/pulls/{n}"))
        files = lines(api(f"repos/{repo}/pulls/{n}/files?per_page=100", ".[].filename", paginate=True))
        pr_app, pr_tools = changes_app(files), any(STAGING_TOOLS.search(f) for f in files)
        stale = False
        if pr_tools:   # its own tools only if master hasn't changed them since the branch last took master in
            try:
                since = lines(api(f"repos/{repo}/compare/{pr['head']['sha']}...{master}", ".files[].filename"))
                stale = any(STAGING_TOOLS.search(f) for f in since)
            except subprocess.CalledProcessError:
                stale = True
            pr_tools = not stale
        try:
            behind = int(api(f"repos/{repo}/compare/{master}...{pr['head']['sha']}", ".behind_by").strip())
        except (subprocess.CalledProcessError, ValueError):
            behind = None
        mergeable = pr.get("mergeable")
        everything = [json.loads(x) for x in lines(api(f"repos/{repo}/pulls/{n}/commits?per_page=100",
                                                         ".[] | {sha, message: .commit.message, date: .commit.committer.date} | tojson",
                                                         paginate=True))]
        everything.reverse()   # newest first
        commits, waiting = [], []
        for c in everything:
            if len(commits) >= KEEP and not waiting:
                break
            # In a PR that changes the app, every commit's files: whether it changes the app, and for one that doesn't, what it
            # changes, for the blue note (#261). A "Set PR number" commit only labels the draft, so it never counts as an app change.
            files_c = lines(api(f"repos/{repo}/commits/{c['sha']}", ".files[].filename")) if pr_app else []
            app = pr_app and not c["message"].startswith("Set PR number") and changes_app(files_c)
            if app:
                for w in waiting:   # the commits with no app change above it show this one's app
                    w["same"] = c["sha"]
                waiting = []
                if c["sha"] not in builds:
                    builds.append(c["sha"])
            if len(commits) < KEEP:
                entry = {"sha": c["sha"], "message": c["message"], "date": c["date"], "app": app, "same": None}
                if pr_app and not app:
                    entry["files"] = files_c
                commits.append(entry)
                if not app and pr_app:
                    waiting.append(entry)
            if not pr_app and len(commits) >= KEEP:
                break
        prs.append({"number": pr["number"], "title": pr["title"], "draft": pr["draft"], "updated": pr["updated_at"],
                    "url": pr["html_url"], "summary": summary(pr.get("body")), "closes": closes(pr.get("body")),
                    "app": pr_app, "tools": pr_tools, **({} if pr_app else {"files": files}), "head": pr["head"]["sha"], "behind": behind, "conflict": None if mergeable is None else not mergeable,
                    "commits": commits})
        print(f"#{pr['number']}: " + " ".join(c["sha"][:7] + ("" if c["app"] else "~") for c in commits)
              + ("" if pr_app else " (no app change)") + (" (own staging tools)" if pr_tools else " (its staging tools are behind master's: master's used)" if stale else "") + f", behind {behind}, mergeable {mergeable}", file=sys.stderr)
    with open(builds_file, "w") as f:
        f.write("".join(s + "\n" for s in builds))
    json.dump(prs, sys.stdout)


if __name__ == "__main__":
    main()
