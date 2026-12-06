#!/usr/bin/env python3
"""Create a GitHub Release for every version tag from v1.0.0 on that doesn't have one yet (#284).

Runs in `.github/workflows/tag-versions.yml` right after `tools/tag_versions.py` has tagged the new merges
to master, so a version ships with its tag and its Release and nobody does anything after the merge.

For each tag vX.Y.Z with X >= 1 and no Release, it creates one titled with the tag's own message
(e.g. "v1.0.0: First public release (#285)"), with that version's CHANGELOG.md entry, read at the tagged
commit, as its notes, plus a link to the live site. The newest version is marked Latest. Pre-release v0.x
tags never get a Release. Re-running is safe: a tag that already has a Release is left alone.

It never guesses: a tag whose commit has no CHANGELOG.md entry for its version, or whose Release `gh`
fails to create, is reported and skipped, and the run fails (exit 1) after creating the Releases it could.

Usage:
  python3 tools/release_versions.py [--dry-run] [--repo PATH] [--gh GH] [-h | --help]
  --dry-run  print what would be released; create nothing
  --repo     the git checkout to read tags and CHANGELOG.md from (default: .)
  --gh       the GitHub CLI to call (default: gh); the checks pass a stub
GITHUB_REPOSITORY and GH_TOKEN (set in GitHub Actions) name the repository and let `gh` create Releases.
"""
import os, re, subprocess, sys, tempfile

TAG = re.compile(r"^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$")
SITE = "https://mienergiapr.com"


def run(args, check=True):
    r = subprocess.run(args, capture_output=True, text=True)
    if check and r.returncode != 0:
        raise SystemExit(f"{' '.join(args[:3])} … failed: {r.stderr.strip()}")
    return r.stdout


def git(repo, *args):
    return run(["git", "-C", repo, *args])


def version_key(tag):
    return tuple(int(p) for p in TAG.match(tag).groups())


def release_tags(repo):
    """Every vX.Y.Z tag from v1.0.0 on, oldest first."""
    tags = [t for t in git(repo, "tag", "-l", "v*").split() if TAG.match(t) and version_key(t)[0] >= 1]
    return sorted(tags, key=version_key)


def notes(changelog, version):
    """The body of the `## [version]` entry, up to the next `## ` heading, without the `---` separator."""
    m = re.search(rf"^## \[{re.escape(version)}\][^\n]*\n(.*?)(?=^## |\Z)", changelog or "", re.M | re.S)
    if not m:
        return None
    body = re.sub(r"\n-{3,}\s*$", "", m.group(1).strip()).strip()
    return body or None


def released(gh):
    """Tag names that already have a Release."""
    out = run([gh, "release", "list", "--limit", "1000", "--json", "tagName", "--jq", ".[].tagName"])
    return set(out.split())


def main(argv):
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(errors="replace")
        except (AttributeError, ValueError):
            pass
    if "-h" in argv or "--help" in argv:
        print(__doc__.strip())
        return 0
    dry = "--dry-run" in argv
    repo = argv[argv.index("--repo") + 1] if "--repo" in argv else "."
    gh = argv[argv.index("--gh") + 1] if "--gh" in argv else "gh"
    tags = release_tags(repo)
    if not tags:
        print("No version from v1.0.0 on yet: no Release to create.")
        return 0
    have = released(gh)
    todo = [t for t in tags if t not in have]
    if not todo:
        print("Every version from v1.0.0 on already has a Release.")
        return 0
    newest, problems, created = tags[-1], [], []
    for tag in todo:
        changelog = run(["git", "-C", repo, "show", f"{tag}:CHANGELOG.md"], check=False)
        body = notes(changelog, tag[1:])
        if not body:
            problems.append(f"{tag}: its commit's CHANGELOG.md has no [{tag[1:]}] entry")
            continue
        title = git(repo, "tag", "-l", "--format=%(contents:subject)", tag).strip() or tag
        text = f"{body}\n\nLive at {SITE}"
        print(f"{'would release' if dry else 'release'} {tag}  {title}")
        if dry:
            continue
        with tempfile.NamedTemporaryFile("w", suffix=".md", delete=False, encoding="utf-8") as f:
            f.write(text)
        args = [gh, "release", "create", tag, "--verify-tag", "--title", title, "--notes-file", f.name,
                f"--latest={'true' if tag == newest else 'false'}"]
        try:
            r = subprocess.run(args, capture_output=True, text=True)
        finally:
            os.unlink(f.name)
        if r.returncode != 0:
            problems.append(f"{tag}: gh release create failed: {r.stderr.strip()}")
            continue
        created.append(tag)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary and created:
        with open(summary, "a", encoding="utf-8") as f:
            f.write("### Released\n" + "".join(f"- `{t}`\n" for t in created))
    for p in problems:
        print("  x skipped, no Release:", p)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
