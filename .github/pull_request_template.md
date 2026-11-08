<!-- Title: vX.Y.Z: Short title. Rules: CLAUDE.md §0, PR layout. Delete any part that doesn't apply.
     New PRs are drafts unless @gitluis says otherwise. A draft's title is the short title alone, with no version; its Suggested version stays vX.Y.Z, literally, until ready for review (CLAUDE.md §0, Draft PRs). -->

**Merge order:** #NN → **#MM (this PR)** → #KK
<!-- Only when the order matters; otherwise omit -->

> **Stacked on #NN**
<!-- Only when stacked; otherwise omit -->

## Summary
What the PR does, in a few lines.
<!-- Add "Closes #N" when the PR resolves an issue -->

**Suggested version:** vX.Y.Z

## Root cause
<!-- Bug fixes only -->

## What changed

### Files
Files touched and what changed in each.

### Behavior
What the user sees or what the app does differently.
<!-- UI PRs: before/after screenshots, Simple + Detailed, EN + ES -->
<!-- Storage changes: what happens to data already saved (kept, migrated, cleared) -->

### Trade-offs
Choices made and what they cost.

### Found issues, not fixed yet
Related problems noticed but left for a later PR.

## Testing

### Automated checks
**Environment:** <runner> · **Commit:** `<short SHA>` · **Passed:** <passed>/<total>

| Check | Result | Notes |
|---|---|---|
| Version matches CHANGELOG, CLAUDE.md and is next after master | ✅ Pass | |
| ... | | |

### Not verified
What the tests couldn't cover (real devices or browsers, real data, external services).

### How to reproduce the bug
<!-- Bug fixes only -->
1. One action per step, from a known state on master (or the affected PR/version)
2. ...

**What goes wrong:** ...
**What should happen:** ...

### Manual QA steps
**Setup:** check out `<branch>`, run `python3 -m http.server 8000` in the repo folder, open http://localhost:8000 in a private window, load `<sample>`.

1. Click **<label>** → you should see ...
2. ...
<!-- Main change first, then persistence (reload, Clear everything), then regressions.
     Cover Simple/Detailed, EN/ES and phone width where touched.
     Bug fixes: repeat the reproduction steps and show the result is now correct.
     Docs-only: list what to read and what to check. -->

## Checklist before merge
- [ ] Decisions for @gitluis
<!-- Claude ticks an item only when it can test it and the test passes, adding "Done:" and how it checked (CLAUDE.md §0, Approval before merging) -->
