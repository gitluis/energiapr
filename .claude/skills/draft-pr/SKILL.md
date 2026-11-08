---
name: draft-pr
description: Open a branch's work as a draft pull request in gitluis/energiapr, laid out with .github/pull_request_template.md. Only @gitluis starts it; typing it is his go to open that one draft.
argument-hint: "[branch] [short title]"
disable-model-invocation: true
---

# Open a draft PR

@gitluis typed `/draft-pr $ARGUMENTS`. That is his go to open one draft PR (`CLAUDE.md` §0, Opening a PR). It doesn't approve marking it ready for review, assigning a milestone, stacking it on another PR, or merging.

- Follow `CLAUDE.md` throughout. If this skill and `CLAUDE.md` disagree, stop and ask @gitluis.
- Keep `CLAUDE.md` §7 in every commit and in the description: no figures from a real bill, anywhere.

## Read the arguments

- **Branch:** the first word, if it names a local or remote branch. Otherwise the current branch.
- **Title:** the rest, as a short plain-language title. If there's none, write one from the change.

## 0. Preflight: stop and ask if any of these hold

- The branch is `master`, or has no commits ahead of `master`.
- The branch already has an open PR. Offer to update that PR's description instead.
- The branch is based on another open PR's branch. Stacking needs @gitluis's OK first (`CLAUDE.md` §0, Independent PRs).
- The change bundles a bug fix into a feature, or mixes unrelated changes (`CLAUDE.md` §0, One branch and one PR per change). Propose how to split it.
- The branch is randomly named (`CLAUDE.md` §0, Branch names) and already pushed. If it isn't pushed yet, rename it to the convention (`feat-…`, `fix-…`, `docs-…`, `chore-…`) instead, and say so in the report.

## 1. Bring the branch up to date

Fetch `master`. If the branch is behind it, rebase onto `master` when the branch was never pushed, or merge `master` into it when it was. Never force-push.

## 2. Version placeholders

A draft has no version yet (`CLAUDE.md` §0, Draft PRs):

- `CHANGELOG.md`: this change's entry, above `master`'s, headed `## [X.Y.Z] — YYYY-MM-DD` with `X.Y.Z` written literally and today's date, in the §9 format.
- `index.html`: `data-version="X.Y.Z"`.
- `README.md` and **Current version** in `CLAUDE.md` stay at `master`'s version.

Commit these on the branch if they're missing.

## 3. Run the automated checks

Run `CLAUDE.md` §8 on the branch's latest commit. If the sandbox blocks the CDN, serve Chart.js locally (`tools/check_app.py --chartjs`) and say so under Environment. Note the environment, the short SHA and passed/total. The version check is ⏭️ Skipped, with "Draft: no version yet" in its Notes.

If a check fails because of this branch, fix it before opening. If it fails for another reason, open anyway and spell it out in the table and the report.

## 4. Write the description

Fill `.github/pull_request_template.md` as `CLAUDE.md` §0 (PR layout) says:

- **Merge order** and **Stacked** lines: only when they apply.
- **Summary:** what the PR does, in a few lines, with `Closes #N` when it resolves an issue, ending `**Suggested version:** vX.Y.Z`, written literally.
- **Root cause** and **How to reproduce the bug:** bug fixes only. The reproduction steps come before Manual QA steps.
- **Files, Behavior, Trade-offs, Found issues, not fixed yet** (or "None").
  - UI changes need before/after screenshots in Simple and Detailed, English and Spanish. Images can't be attached from here, so describe the change in text and add: `Screenshots are in the Claude Code session, not attached here: <session link>`.
  - Storage changes say what happens to data already saved: kept, migrated or cleared.
- **Automated checks:** the line and table from step 3.
- **Not verified:** what the checks couldn't cover.
- **Manual QA steps:** the **Setup** line, then numbered steps, each one action and what you should see. Main change first, then persistence (reload, Clear everything), then regressions, covering Simple and Detailed, both languages and phone width where the change touches them. Bug fixes repeat the reproduction steps and show the result is now correct. Docs-only PRs list what to read and what to check.
- **Checklist** (always last): decisions for @gitluis, each phrased as something he can answer or check. `/review-qa` later ticks the ones it can test and that pass.

Remove every part that doesn't apply and every template comment. No `---` separators and no `<details>` blocks.

## 5. Open the draft

1. Push the branch.
2. Open the PR as a **draft** against `master`, titled `<short title>` alone, with no version or placeholder.
3. Add labels from the repo's existing set (`CLAUDE.md` §0: no need to ask). A bug PR gets exactly one `priority:` label (`CLAUDE.md` §0, Priority); if the level isn't clear, ask @gitluis first.
4. Don't assign a milestone. If one fits, name it in the report and ask.

## 6. Report back in chat

1. The PR's link and title.
2. Labels added, and the milestone that fits, if any.
3. Automated checks: passed/total, and anything failed or skipped.
4. Not verified.
5. The checklist questions for @gitluis.

When @gitluis says it's ready for review, it gets its version then (`CLAUDE.md` §0, Draft PRs). Don't mark it ready, or start other work, without his go.
