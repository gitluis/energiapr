#!/usr/bin/env python3
"""Check tools/release_versions.py on throwaway git repositories, with a stub `gh` (nothing touches GitHub)."""
import json, os, stat, subprocess, sys, tempfile
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "release_versions.py"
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


def repo_with(versions):
    """One commit and annotated tag per version, each CHANGELOG.md holding every entry so far, newest first."""
    d = tempfile.mkdtemp()
    git(d, "init", "-q", "-b", "master")
    entries = []
    for i, v in enumerate(versions):
        entries.insert(0, f"## [{v}] — 2026-12-0{i % 9 + 1}\n\n### Home\n- **Change {v}** — what changed.\n\n---\n")
        Path(d, "CHANGELOG.md").write_text("# Changelog\n\n---\n\n" + "\n".join(entries))
        git(d, "add", "-A")
        git(d, "commit", "-q", "-m", f"v{v}: Change (#{i + 1})")
        git(d, "tag", "-a", f"v{v}", "-m", f"v{v}: Change (#{i + 1})")
    return d


def stub(existing=(), fail=()):
    """A fake `gh` that lists `existing` Releases, fails to create the tags in `fail`, and records every
    `release create` call it accepts in calls.jsonl."""
    d = Path(tempfile.mkdtemp())
    log = d / "calls.jsonl"
    log.write_text("")
    gh = d / "gh"
    gh.write_text(f"""#!{sys.executable}
import json, sys
args = sys.argv[1:]
if args[:2] == ["release", "list"]:
    print("\\n".join({list(existing)!r}))
elif args[:2] == ["release", "create"] and args[2] in {list(fail)!r}:
    sys.exit("HTTP 502")
elif args[:2] == ["release", "create"]:
    notes = open(args[args.index("--notes-file") + 1], encoding="utf-8").read()
    with open({str(log)!r}, "a") as f:
        f.write(json.dumps({{"args": args, "notes": notes}}) + "\\n")
else:
    sys.exit(2)
""")
    gh.chmod(gh.stat().st_mode | stat.S_IEXEC)
    return str(gh), log


def calls(log):
    return [json.loads(line) for line in log.read_text().splitlines() if line.strip()]


def run(repo, gh, *args):
    return subprocess.run([sys.executable, str(SCRIPT), "--repo", repo, "--gh", gh, *args],
                          capture_output=True, text=True, env=ENV)


# 1. Only v0.x tags: no Release at all.
r = repo_with(["0.1.0", "0.18.3"])
gh, log = stub()
out = run(r, gh)
check(out.returncode == 0 and calls(log) == [] and "No version from v1.0.0 on" in out.stdout, f"v0 only: {out.stdout}{out.stderr}")

# 2. v1.0.0 after v0.x: one Release, titled with the tag's message, notes from its CHANGELOG entry, marked Latest.
r = repo_with(["0.18.3", "1.0.0"])
gh, log = stub()
out = run(r, gh)
c = calls(log)
check(out.returncode == 0 and len(c) == 1, f"v1: {out.returncode} {out.stdout}{out.stderr} {c}")
if c:
    a, notes = c[0]["args"], c[0]["notes"]
    check(a[2] == "v1.0.0" and "--verify-tag" in a, f"v1: tag {a}")
    check(a[a.index("--title") + 1] == "v1.0.0: Change (#2)", f"v1: title {a}")
    check("--latest=true" in a, f"v1: latest {a}")
    check("**Change 1.0.0**" in notes and "Change 0.18.3" not in notes and "## [" not in notes, f"v1: notes {notes!r}")
    check(not notes.rstrip().endswith("---") and "Live at https://mienergiapr.com" in notes, f"v1: notes end {notes!r}")

# 3. Re-run with the Release already there: nothing new.
gh, log = stub(["v1.0.0"])
out = run(r, gh)
check(out.returncode == 0 and calls(log) == [] and "already has a Release" in out.stdout, f"rerun: {out.stdout}")

# 4. Two new versions: both released, only the newest marked Latest, oldest first.
r = repo_with(["0.18.3", "1.0.0", "1.0.1"])
gh, log = stub()
out = run(r, gh)
c = calls(log)
check([x["args"][2] for x in c] == ["v1.0.0", "v1.0.1"], f"two: order {[x['args'][2] for x in c]}")
check(len(c) == 2 and "--latest=false" in c[0]["args"] and "--latest=true" in c[1]["args"], f"two: latest {c}")

# 5. Dry run creates nothing.
gh, log = stub()
out = run(r, gh, "--dry-run")
check(out.returncode == 0 and calls(log) == [] and out.stdout.count("would release") == 2, f"dry run: {out.stdout}")

# 6. A tag whose commit has no CHANGELOG entry for it: skipped, the run fails, the others still released.
r = repo_with(["1.0.0"])
Path(r, "x.txt").write_text("x")
git(r, "add", "-A")
git(r, "commit", "-q", "-m", "no entry")
git(r, "tag", "-a", "v1.0.1", "-m", "v1.0.1: No entry")
gh, log = stub()
out = run(r, gh)
check(out.returncode == 1 and [x["args"][2] for x in calls(log)] == ["v1.0.0"] and "v1.0.1" in out.stdout,
      f"no entry: {out.returncode} {out.stdout} {calls(log)}")

# 7. gh fails to create one Release: the next is still created, the run fails, no notes file is left behind.
r = repo_with(["1.0.0", "1.0.1"])
gh, log = stub(fail=["v1.0.0"])
tmp = tempfile.mkdtemp()
out = subprocess.run([sys.executable, str(SCRIPT), "--repo", r, "--gh", gh], capture_output=True, text=True,
                     env=dict(ENV, TMPDIR=tmp))
check(out.returncode == 1 and [x["args"][2] for x in calls(log)] == ["v1.0.1"] and "v1.0.0" in out.stdout
      and "HTTP 502" in out.stdout, f"gh fails: {out.returncode} {out.stdout}{out.stderr} {calls(log)}")
check(os.listdir(tmp) == [], f"gh fails: notes files left {os.listdir(tmp)}")

# 8. -h prints the usage and stops.
gh, log = stub()
out = run(r, gh, "-h")
check(out.returncode == 0 and "Usage:" in out.stdout and calls(log) == [], f"help: {out.stdout[-200:]}")

print(f"{total - bad}/{total} checks passed")
sys.exit(1 if bad else 0)
