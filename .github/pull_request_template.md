<!-- Title: vX.Y.Z: Short title, naming the change. A draft's title is the short title alone, with no version. No issue number in the title.
     Rules: CONTRIBUTING.md. Delete any part that doesn't apply and every comment. -->

**Merge order:** #NN → **#MM (this PR)** → #KK
<!-- Required while a Blocked by issue's PR is still open, or when the order matters for another reason; otherwise omit -->

> **Stacked on #NN**
<!-- Only for a stack @gitluis approved; otherwise omit -->

## Summary
What the change is, in a few lines. The problem is described in the issue.

**Suggested version:** vX.Y.Z (patch, Z)
<!-- Keep X.Y.Z until the version is set before merging; name the bump: (patch, Z), (minor, Y) or (major, X). No app files changed: None (no app change) -->

## Issues
- Closes #N
- Blocked by #N (open / closed)
- Related to #N: why it's left out
<!-- Every related issue, with what this PR does about it. A PR closes an issue fully or not at all. One "Closes" line per issue so GitHub closes each one. -->

## Root cause
<!-- Bugs only. One line per issue when this PR closes several. -->

## What changed

### Files
Files touched and what changed in each.

### Design
The design agreed on a canvas: its link, one line on what was chosen, and the chosen boards.
<!-- Only when a design was made or agreed for this work; otherwise delete. Desktop and phone, EN and ES where the canvas has them. Fold tall or many images into <details> blocks. Images live on the design-images branch, linked to their commit (CONTRIBUTING.md §4, Images) -->

### Behavior
What the user sees or what the app does differently, and where the build differs from the Design above.
<!-- UI PRs: screenshots of the build, before/after, Explain off + on, EN + ES, from the design-images branch (CONTRIBUTING.md §4, Images) -->
<!-- Storage changes: what happens to data already saved (kept, migrated, cleared) -->

### Trade-offs
Choices made and what they cost.

### New issues found
Links to issues filed with a contributor's go, or "None".
<!-- Proposals wait for that go in one PR comment (or in chat) and are linked here once filed -->

## Testing

### Automated checks
**Environment:** <runner> · **Commit:** `<short SHA>` · **Passed:** <passed>/<total>

| Check | Result | Notes |
|---|---|---|
| Version matches CHANGELOG, index.html, README and CLAUDE.md, and is next after master | ✅ Pass | |
| ... | | |
<!-- Re-run on every new commit and replace the line and the table in place (earlier runs stay in the edit history). Spell out anything failed or skipped in its Notes cell, one line each; no raw logs. Until the version is set before merging, mark the version check ⏭️ Skipped: "No version yet" ("No app change" when it needs none). -->

### Not verified
What the tests couldn't cover (real devices or browsers, real data, external services).

### Manual QA steps
**Setup:** check out `<branch>`, run `python3 -m http.server 8000` in the repo folder, open http://localhost:8000 in a private window, load `<sample>`.

1. Follow the steps in #N on this branch → you should see *What should happen* from #N.
2. Click **<label>** → you should see ...
<!-- Bugs first: one step per closed bug, repeating its issue's steps.
     Then the main change, persistence (reload, Erase data), and regressions.
     Cover Explain off/on (shown only with bills loaded), EN/ES and phone width where touched.
     Docs-only: list what to read and what to check. -->

## Checklist before merge
- [ ] #N: *Done when* is met
- [ ] Latest changes entry in `js/latest-changes.js` (app change only; just `lines: []` when nothing visible changed)
- [ ] Decisions for @gitluis
<!-- One "Done when" item per closed issue. Claude ticks an item only when it can test it and the test passes, adding "Done:" and how it checked -->

Session: <link>
<!-- Claude sessions only (CLAUDE.md §0); otherwise delete. More than one different session: "Sessions:" and one "- <link>" bullet each, oldest first; a session already listed isn't added again -->
