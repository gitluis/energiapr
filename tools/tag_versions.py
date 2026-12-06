#!/usr/bin/env python3
"""Tag every version merged to master as vX.Y.Z on the merge commit that shipped it.

Walks the first-parent history of HEAD (each commit there is one merge to master), reads the version
from the top `## [X.Y.Z]` heading of CHANGELOG.md at that commit, and creates an annotated tag for each
version not tagged yet. Commits without a CHANGELOG version (the initial commit) are skipped.

A merge that changes no app files carries no version (CONTRIBUTING.md §7): its CHANGELOG.md entry is
headed with the merge date and the PR number, `## YYYY-MM-DD · #N`, above the latest version. Such a
merge is not tagged and is skipped quietly, unless it changes app files or still has the placeholder date.

It never guesses. Nothing is tagged, and the run fails, when the latest merge (HEAD) has:
  - a version that isn't X.Y.Z digits (e.g. a draft's literal X.Y.Z placeholder);
  - a version in index.html (data-version) that differs from CHANGELOG.md;
  - a pull request number left in index.html (data-pr="N", #121): the version commit clears it;
  - the same version as the commit before it (no bump), with no dated entry on top;
  - a dated entry on top that still has the YYYY-MM-DD or #N placeholder;
  - a dated entry on top while it changes app files (they need a version);
  - a version whose tag already points at a different commit, or that another commit in this run uses.
An older commit with one of these problems is listed and skipped, not tagged, since history can't be
fixed; the run carries on. Re-running is safe: a tag that already points at its own commit is left alone.

Each tag carries the PR title, e.g. "v0.7.8: Imports run one at a time (#42)", and a link to the PR,
and is dated to the merge, so tags list in the order versions shipped.

Usage:
  python3 tools/tag_versions.py [--dry-run] [--push] [--repo PATH] [-h | --help]
  --dry-run  print what would be tagged; create nothing
  --push     push the new tags to origin in one atomic push
  -h, --help print this help and stop; run nothing
GITHUB_REPOSITORY / GITHUB_SERVER_URL (set in GitHub Actions) add the PR link, and, with `gh` and
GH_TOKEN, the PR title for old "Merge pull request #N from …" merges. Without them the merge
commit's own subject is used.
"""
import os, re, subprocess, sys

SEMVER = re.compile(r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$")
HEADING = re.compile(r"^## \[([^\]]+)\]", re.M)
HTML_VERSION = re.compile(r'data-version="([^"]*)"')
HTML_PR = re.compile(r'data-pr="([^"]*)"')
MERGE_PR = re.compile(r"^Merge pull request #(\d+)\b")
TRAILING_PR = re.compile(r"\(#(\d+)\)\s*$")
TOP = re.compile(r"^## (.+?)\s*$", re.M)
DATED = re.compile(r"^(\d{4}-\d{2}-\d{2}|YYYY-MM-DD) · #(\d+|N)$")
# What the app loads; a change here needs a version (CONTRIBUTING.md §7).
APP_FILES = ("index.html", "favicon.ico", "LICENSE", "samples/bills.json")
APP_FOLDERS = ("js/", "fonts/", "icons/", "reference/", "fuel-prices/")


def git(repo, *args, check=True, env=None):
    r = subprocess.run(["git", "-C", repo, *args], capture_output=True, text=True, env=env)
    if check and r.returncode != 0:
        raise SystemExit(f"git {' '.join(args)} failed: {r.stderr.strip()}")
    return r


def show(repo, commit, path):
    r = git(repo, "show", f"{commit}:{path}", check=False)
    return r.stdout if r.returncode == 0 else None


def pr_title(number):
    repo = os.environ.get("GITHUB_REPOSITORY")
    if not repo or not os.environ.get("GH_TOKEN"):
        return None
    r = subprocess.run(["gh", "api", f"repos/{repo}/pulls/{number}", "--jq", ".title"],
                       capture_output=True, text=True)
    title = r.stdout.strip() if r.returncode == 0 else ""
    return title or None


def tag_message(subject, version):
    m = MERGE_PR.match(subject)
    t = TRAILING_PR.search(subject)
    number = m.group(1) if m else (t.group(1) if t else None)
    if m:
        title = pr_title(number)
        subject = f"{title} (#{number})" if title else subject
    if not subject.startswith(f"v{version}"):
        subject = f"v{version}: {subject}"
    server, repo = os.environ.get("GITHUB_SERVER_URL", "https://github.com"), os.environ.get("GITHUB_REPOSITORY")
    link = f"{server}/{repo}/pull/{number}" if repo and number else None
    return subject, link


def app_files(repo, before, commit):
    """App files the commit changes compared with the merge before it (everything, for the first one)."""
    args = ["diff", "--name-only", before, commit] if before else ["ls-tree", "-r", "--name-only", commit]
    names = git(repo, *args).stdout.split()
    return [n for n in names if n in APP_FILES or n.startswith(APP_FOLDERS)]


def plan(repo):
    """Returns (head_errors, warnings, todo). Only the newest merge (HEAD) can fail the run: an older
    commit with a problem is already in history for good, so it is reported and skipped, never tagged."""
    commits = git(repo, "rev-list", "--first-parent", "--reverse", "HEAD").stdout.split()
    head = commits[-1] if commits else None
    head_errors, warnings, todo, seen, prev, before = [], [], [], {}, None, None
    for c in commits:
        parent, before = before, c
        changelog = show(repo, c, "CHANGELOG.md")
        top = TOP.search(changelog or "")
        dated = DATED.match(top.group(1)) if top else None
        html_text = show(repo, c, "index.html") or ""
        pr = HTML_PR.search(html_text)
        pr_left = f"index.html still has a pull request number (data-pr=\"{pr.group(1)}\"); the version commit clears it" \
            if pr and pr.group(1).strip() else None
        if dated:
            problems = [pr_left] if pr_left else []
            if dated.group(1) == "YYYY-MM-DD":
                problems.append("CHANGELOG.md's dated entry still has the YYYY-MM-DD placeholder")
            if dated.group(2) == "N":
                problems.append("CHANGELOG.md's dated entry still has the #N placeholder")
            changed = app_files(repo, parent, c)
            if changed:
                problems.append("changes app files without a version bump (" + ", ".join(changed[:5])
                                + (", …" if len(changed) > 5 else "") + "): they need a version, not a dated entry")
            if problems:
                (head_errors if c == head else warnings).extend(f"{c[:7]}: {p}" for p in problems)
            continue
        m = HEADING.search(changelog or "")
        if not m:
            prev = None
            continue
        v, problems = m.group(1).strip(), []
        if not SEMVER.match(v):
            problems.append(f"CHANGELOG.md version '{v}' is not X.Y.Z digits (a draft placeholder left in?)")
        html = HTML_VERSION.search(html_text)
        if html and html.group(1) != v:
            problems.append(f"index.html says {html.group(1)}, CHANGELOG.md says {v}")
        if pr_left:
            problems.append(pr_left)
        if prev == v:
            problems.append(f"version {v} is the same as the commit before it (no version bump)")
        prev = v
        tag = f"v{v}"
        if not problems and tag in seen:
            problems.append(f"{tag} is also the version of {seen[tag][:7]}")
        existing = git(repo, "rev-parse", "-q", "--verify", f"refs/tags/{tag}^{{commit}}", check=False).stdout.strip()
        if not problems and existing and existing != c:
            problems.append(f"{tag} already exists on {existing[:7]}")
        if problems:
            (head_errors if c == head else warnings).extend(f"{c[:7]}: {p}" for p in problems)
            continue
        seen[tag] = c
        if not existing:
            todo.append((c, v))
    return head_errors, warnings, todo


def main(argv):
    # Windows consoles default to a code page that can't print every character in a PR title.
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(errors="replace")
        except (AttributeError, ValueError):
            pass
    if "-h" in argv or "--help" in argv:
        print(__doc__.strip())
        return 0
    dry, push = "--dry-run" in argv, "--push" in argv
    repo = argv[argv.index("--repo") + 1] if "--repo" in argv else "."
    errors, warnings, todo = plan(repo)
    for w in warnings:
        print("  ! skipped, not tagged:", w)
    if errors:
        print("The latest merge can't be tagged, so nothing was tagged:")
        for e in errors:
            print("  x", e)
        return 1
    if not todo:
        print("Every version is already tagged.")
        return 0
    created = []
    for c, v in todo:
        subject, link = tag_message(git(repo, "log", "-1", "--format=%s", c).stdout.strip(), v)
        print(f"{'would tag' if dry else 'tag'} v{v} -> {c[:7]}  {subject}")
        if dry:
            continue
        env = dict(os.environ, GIT_COMMITTER_DATE=git(repo, "log", "-1", "--format=%cI", c).stdout.strip())
        args = ["tag", "-a", f"v{v}", c, "-m", subject] + (["-m", link] if link else [])
        git(repo, *args, env=env)
        created.append(f"refs/tags/v{v}")
    if push and created:
        git(repo, "push", "--atomic", "origin", *created)
        print(f"Pushed {len(created)} tag(s).")
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary and created:
        with open(summary, "a", encoding="utf-8") as f:
            f.write("### Tagged\n" + "".join(f"- `{t.split('/')[-1]}`\n" for t in created))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
