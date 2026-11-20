#!/usr/bin/env python3
"""Check tools/tag_versions.py on throwaway git repositories (nothing touches this repo or GitHub)."""
import os, subprocess, sys, tempfile
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "tag_versions.py"
ENV = dict(os.environ, GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@example.com",
           GIT_COMMITTER_NAME="t", GIT_COMMITTER_EMAIL="t@example.com")
for k in ("GITHUB_REPOSITORY", "GH_TOKEN", "GITHUB_STEP_SUMMARY"):
    ENV.pop(k, None)
bad = total = 0


def check(cond, msg):
    global bad, total
    total += 1
    if not cond:
        bad += 1
        print("FAIL", msg)


def git(repo, *args):
    return subprocess.run(["git", "-C", repo, *args], capture_output=True, text=True, env=ENV, check=True).stdout


def repo_with(versions, html=None):
    """One commit per entry: (changelog version or None, index.html version or None, subject)."""
    d = tempfile.mkdtemp()
    git(d, "init", "-q", "-b", "master")
    for i, (v, h, subject) in enumerate(versions):
        if v is not None:
            Path(d, "CHANGELOG.md").write_text(f"# Changelog\n\n## [{v}] — 2026-11-0{i % 9 + 1}\n\n## [0.0.1] — 2026-01-01\n")
        if h is not None:
            Path(d, "index.html").write_text(f'<html data-version="{h}">\n')
        Path(d, "n.txt").write_text(str(i))
        git(d, "add", "-A")
        git(d, "commit", "-q", "-m", subject, "--date", f"2026-11-0{i % 9 + 1}T12:00:00-04:00")
    return d


def run(repo, *args):
    return subprocess.run([sys.executable, str(SCRIPT), "--repo", repo, *args], capture_output=True, text=True, env=ENV)


def tags(repo):
    return git(repo, "tag", "-l", "v*").split()


# 1. Normal history: initial commit skipped, three versions tagged on the right commits, PR title and date kept.
r = repo_with([(None, None, "Initial commit"), ("0.1.0", None, "Merge pull request #2 from x/y"),
               ("0.2.0", "0.2.0", "v0.2.0: Foundation (#4)"), ("0.2.1", "0.2.1", "v0.2.1: Fix (#5)")])
out = run(r)
check(out.returncode == 0, f"normal: exit {out.returncode} {out.stdout}{out.stderr}")
check(tags(r) == ["v0.1.0", "v0.2.0", "v0.2.1"], f"normal: tags {tags(r)}")
head = git(r, "rev-parse", "HEAD").strip()
check(git(r, "rev-parse", "v0.2.1^{commit}").strip() == head, "normal: v0.2.1 on HEAD")
check(git(r, "tag", "-l", "--format=%(contents:subject)", "v0.2.0").strip() == "v0.2.0: Foundation (#4)", "normal: message is the PR title")
check(git(r, "tag", "-l", "--format=%(contents:subject)", "v0.1.0").strip() == "v0.1.0: Merge pull request #2 from x/y", "normal: old merge gets the version in front")
check(git(r, "tag", "-l", "--format=%(objecttype)", "v0.2.0").strip() == "tag", "normal: annotated tag")
check(git(r, "tag", "-l", "--format=%(taggerdate:iso-strict)", "v0.2.0").strip()
      == git(r, "log", "-1", "--format=%cI", "HEAD~1").strip(), "normal: tag dated to its merge")

# 2. Re-run: nothing new, still succeeds.
out = run(r)
check(out.returncode == 0 and "already tagged" in out.stdout, f"rerun: {out.returncode} {out.stdout}")

# 3. A new merge after a run: only it is tagged.
Path(r, "CHANGELOG.md").write_text("## [0.3.0] — 2026-11-09\n")
Path(r, "index.html").write_text('<html data-version="0.3.0">\n')
git(r, "commit", "-qam", "v0.3.0: Page (#6)")
out = run(r)
check(out.returncode == 0 and tags(r)[-1] == "v0.3.0" and out.stdout.count("tag v") == 1, f"next merge: {out.stdout}")

# 4. Dry run creates nothing.
r2 = repo_with([("0.1.0", None, "a"), ("0.1.1", None, "b")])
out = run(r2, "--dry-run")
check(out.returncode == 0 and tags(r2) == [] and out.stdout.count("would tag") == 2, f"dry run: {out.stdout} {tags(r2)}")

# 5. Failures: nothing tagged, exit 1, reason named.
cases = {
    "placeholder": ([("0.1.0", None, "a"), ("X.Y.Z", "X.Y.Z", "draft merged")], "not X.Y.Z digits"),
    "html mismatch": ([("0.1.0", None, "a"), ("0.1.1", "0.1.0", "b")], "index.html says 0.1.0"),
    "no bump": ([("0.1.0", None, "a"), ("0.1.0", None, "b")], "no version bump"),
    "reused": ([("0.1.0", None, "a"), ("0.1.1", None, "b"), ("0.1.0", None, "c")], "also the version of"),
}
for name, (hist, reason) in cases.items():
    rr = repo_with(hist)
    out = run(rr)
    check(out.returncode == 1 and tags(rr) == [] and reason in out.stdout, f"{name}: {out.returncode} {out.stdout} {tags(rr)}")

# 5b. A pull request number left in index.html (#121) fails the run; an empty data-pr is fine.
r_pr = repo_with([("0.1.0", "0.1.0", "a"), ("0.1.1", "0.1.1", "b")])
Path(r_pr, "index.html").write_text('<html data-version="0.1.1" data-pr="12">\n')
git(r_pr, "commit", "-q", "--amend", "-am", "b")
out = run(r_pr)
check(out.returncode == 1 and tags(r_pr) == [] and "pull request number" in out.stdout, f"data-pr left: {out.returncode} {out.stdout} {tags(r_pr)}")
r_pr2 = repo_with([("0.1.0", "0.1.0", "a"), ("0.1.1", "0.1.1", "b")])
Path(r_pr2, "index.html").write_text('<html data-version="0.1.1" data-pr="">\n')
git(r_pr2, "commit", "-q", "--amend", "-am", "b")
out = run(r_pr2)
check(out.returncode == 0 and tags(r_pr2) == ["v0.1.0", "v0.1.1"], f"empty data-pr: {out.returncode} {out.stdout} {tags(r_pr2)}")

# 6. An older bad commit is skipped with a warning; the rest is still tagged.
r5 = repo_with([("0.1.0", None, "a"), ("X.Y.Z", None, "draft merged"), ("0.1.1", None, "fix")])
out = run(r5)
check(out.returncode == 0 and tags(r5) == ["v0.1.0", "v0.1.1"] and "skipped, not tagged" in out.stdout,
      f"old bad commit: {out.returncode} {out.stdout} {tags(r5)}")

# 7. A tag already on another commit blocks the run.
r3 = repo_with([("0.1.0", None, "a"), ("0.1.1", None, "b")])
git(r3, "tag", "v0.1.1", "HEAD~1")
out = run(r3)
check(out.returncode == 1 and "already exists on" in out.stdout and tags(r3) == ["v0.1.1"], f"taken tag: {out.stdout}")

# 8. A Windows console (cp1252) can print every line, even a PR title it has no character for.
r6 = repo_with([("0.1.0", None, "v0.1.0: Fuel → bill ✓ (#2)"), ("X.Y.Z", None, "draft")])
for case, extra in (("dry run", ["--dry-run"]), ("failure", [])):
    out = subprocess.run([sys.executable, str(SCRIPT), "--repo", r6, *extra], capture_output=True,
                         env=dict(ENV, PYTHONIOENCODING="cp1252"))
    check(b"Traceback" not in out.stderr, f"cp1252 {case}: {out.stderr.decode(errors='replace')[-200:]}")

# 9. Merges with no app change carry a dated entry, not a version: skipped quietly, never tagged.
def dated(repo, date, number, app=False):
    """A merge whose CHANGELOG starts with a dated entry above the latest version; app=True also edits js/."""
    text = Path(repo, "CHANGELOG.md").read_text()
    Path(repo, "CHANGELOG.md").write_text(text.replace("# Changelog\n\n", f"# Changelog\n\n## {date} · #{number}\n\n", 1)
                                          if text.startswith("# Changelog") else f"## {date} · #{number}\n\n" + text)
    Path(repo, "docs.md").write_text(f"{date} {number}\n")
    if app:
        Path(repo, "js").mkdir(exist_ok=True)
        Path(repo, "js", "a.js").write_text(f"// {number}\n")
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", f"Docs (#{number})")

r7 = repo_with([("0.1.0", "0.1.0", "a")])
dated(r7, "2026-11-17", 7)
dated(r7, "2026-11-17", 8)
out = run(r7)
check(out.returncode == 0 and tags(r7) == ["v0.1.0"] and "skipped" not in out.stdout, f"dated: {out.returncode} {out.stdout} {tags(r7)}")
Path(r7, "CHANGELOG.md").write_text("## [0.1.1] — 2026-11-18\n\n## 2026-11-17 · #8\n\n## [0.1.0] — 2026-11-01\n")
Path(r7, "index.html").write_text('<html data-version="0.1.1">\n')
git(r7, "commit", "-qam", "v0.1.1: Fix (#9)")
out = run(r7)
check(out.returncode == 0 and tags(r7) == ["v0.1.0", "v0.1.1"], f"version after dated: {out.returncode} {out.stdout} {tags(r7)}")

for name, (date, number, app, reason) in {
        "dated date placeholder": ("YYYY-MM-DD", 7, False, "YYYY-MM-DD placeholder"),
        "dated #N placeholder": ("2026-11-17", "N", False, "#N placeholder"),
        "dated app change": ("2026-11-17", 7, True, "changes app files without a version bump")}.items():
    rr = repo_with([("0.1.0", "0.1.0", "a")])
    dated(rr, date, number, app)
    out = run(rr)
    check(out.returncode == 1 and tags(rr) == [] and reason in out.stdout, f"{name}: {out.returncode} {out.stdout} {tags(rr)}")

# 10. --push sends the new tags to origin.
origin = tempfile.mkdtemp()
git(origin, "init", "-q", "--bare")
r4 = repo_with([("0.1.0", None, "a"), ("0.1.1", None, "b")])
git(r4, "remote", "add", "origin", origin)
out = run(r4, "--push")
check(out.returncode == 0 and git(origin, "tag", "-l").split() == ["v0.1.0", "v0.1.1"], f"push: {out.stdout}{out.stderr}")

# 11. -h and --help print the usage and stop: no tags, even with untagged versions.
for flag in ("-h", "--help"):
    r7 = repo_with([("0.1.0", None, "a"), ("0.1.1", None, "b")])
    out = run(r7, flag)
    check(out.returncode == 0 and "Usage:" in out.stdout and "--help" in out.stdout and tags(r7) == [],
          f"{flag}: {out.returncode} {out.stdout[-200:]} {tags(r7)}")

print(f"{total - bad}/{total} checks passed")
sys.exit(1 if bad else 0)
