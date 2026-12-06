---
name: draft-pr
description: Open a branch's work as a draft pull request in gitluis/energiapr that closes its issue(s), laid out with .github/pull_request_template.md. Typing it, or a contributor asking for it, is the go to open that one draft. Stops when the work has no issue.
argument-hint: "[branch] [short title]"
---

# Open a draft PR

A contributor asked for `/draft-pr $ARGUMENTS`. That is the go to open **one** draft pull request (`CLAUDE.md` §0). It doesn't approve filing an issue, marking the draft ready for review, a milestone, a stack, or a merge. If no contributor asked for a draft, don't run this (`CLAUDE.md` §0, Go and approval).

- Follow `CONTRIBUTING.md` §3–§5 and §7, and `CLAUDE.md`. If this skill and either file disagree, stop and ask @gitluis.
- Keep `CLAUDE.md` §7 in every commit and in the description: nothing from a real bill, anywhere.

## Read the arguments

- **Branch:** the first word, if it names a local or remote branch. Otherwise the current branch.
- **Title:** the rest, as a short plain-language title naming the change. If there's none, write one from the change.

## 0. Preflight: stop and ask if any of these hold

- **The work has no issue.** Every pull request closes at least one (`CONTRIBUTING.md` §4). Say which issue(s) it would need and ask for `/new-issue` first. Never file an issue from this skill.
- **It doesn't fully close its issue(s).** Propose splitting the issue instead.
- **Its issues aren't related,** or it bundles a bug fix into a feature. Propose how to split it.
- The branch is `master`, or has no commits ahead of `master`.
- The branch already has an open pull request. Offer to update that one's description instead.
- The branch is based on another open pull request's branch, and @gitluis hasn't approved the stack (`CONTRIBUTING.md` §4).
- The branch name is random or auto-generated (`CLAUDE.md` §0). If it isn't pushed yet, create a branch named as `CONTRIBUTING.md` §3 says (the issue number first when it closes one issue) and move the work there, and say so in the report. If it's already pushed, stop.

## 1. Bring the branch up to date

Fetch `master`. If the branch is behind it, rebase onto `master` when the branch was never pushed, or merge `master` into it when it was. Never force-push.

## 2. Version placeholders

First check whether the branch changes any app files (`CONTRIBUTING.md` §7): `git diff --name-only origin/master...HEAD`.

- **It does:** a draft has no version yet (`CONTRIBUTING.md` §4, Drafts). Add this change's `CHANGELOG.md` entry above `master`'s, headed `## [X.Y.Z] — YYYY-MM-DD` with today's date in Puerto Rico (`TZ=America/Puerto_Rico date +%F`; the version commit sets it again before merging), in the §7 format, and set `data-version="X.Y.Z"` in `index.html`. Add its Latest changes entry at the top of `js/latest-changes.js` (§7, Latest changes): `version` and `date` null, the lines the person notices in both languages; nothing visible changed: just `lines: []` (the page shows the one general line; no note of its own).
- **It doesn't:** it gets no version (§7, No version). Add the entry headed `## YYYY-MM-DD · #N`, written literally, and leave `index.html` alone.

Either way, `README.md` and **Current version** in `CLAUDE.md` stay at `master`'s. Commit these if they're missing.

## 3. Run the automated checks

Run `CLAUDE.md` §8 on the branch's latest commit. If the sandbox blocks the CDN, serve Chart.js and pdf.js locally (`tools/check_app.py --chartjs`, `--pdfjs`) and say so under Environment. The version check is ⏭️ Skipped, with "No version yet" ("No app change" for a pull request that gets no version).

If a check fails because of this branch, fix it before opening. If it fails for another reason, open anyway and spell it out in the table and the report.

## 4. Add the images

When the work came from a design canvas, or changes what the user sees, follow `CLAUDE.md` §0 (Design images and screenshots) and `CONTRIBUTING.md` §4 (Images):

1. If the contributor's Downloads folder isn't connected to the session, ask for access to it yourself (a folder-access request they approve); don't wait for them to add it.
2. **Design:** export only the boards agreed in chat from the canvas with Claude in Chrome; desktop and phone, English and Spanish where the canvas has them.
3. **Screenshots:** take them of this branch with `tools/check_app.py --shots DIR` or a headless browser, at the states listed under **Behavior**.
4. Compress them, look at each one for anything from a real bill (`CLAUDE.md` §7), and commit them to `design-images` under `<issue number>/` (screenshots under `<issue number>/screens/`). Push; never force-push.
5. Keep that commit's SHA for the links in the description.

If the images can't be made, say why in the report and describe them in text in the description.

## 5. Write the description

Fill `.github/pull_request_template.md`, following its comments. Remove every part that doesn't apply and every comment.

- **Summary:** the change, not the problem (that's in the issue), ending `**Suggested version:** vX.Y.Z (<bump>, <letter>)`, with `X.Y.Z` written literally and the bump it expects: `(patch, Z)`, `(minor, Y)` or `(major, X)` (`CONTRIBUTING.md` §4, §7), or `**Suggested version:** None (no app change)` when it changes no app files.
- **Issues:** one `Closes #N` line per issue it closes; `Blocked by #N` (open or closed) and `Related to #N` with why it's left, from each issue's **Related issues**. Add the **Merge order** line while a `Blocked by` issue's pull request is still open.
- **Effect on other open pull requests** goes in this description only (Summary, merge order); never edit theirs. When this one must merge before an existing pull request, set `Blocked by` on that pull request's issue, pointing to this one's issue, as a GitHub issue dependency, and say so in the report (`CONTRIBUTING.md` §4).
- **Root cause:** bugs only, one line per issue.
- **Design:** only when a design was agreed: the canvas link, one line on what was chosen, and the agreed boards from step 4, linked by commit. Otherwise delete the heading.
- **Behavior:** UI changes are described with Explain off and on, English and Spanish, with the screenshots from step 4 and where the build differs from the Design. Storage changes say what happens to data already saved.
- **New issues found:** links to issues filed with a contributor's go, or "None". Propose new ones in the report, not here.
- **Manual QA steps:** for each closed bug, a step that follows its issue's **Steps to reproduce** on this branch and expects its **What should happen**; then the main change, persistence and regressions.
- **Checklist before merge:** one `#N: *Done when* is met` item per closed issue, then decisions for @gitluis.
- End with `Session: <link>`, or `Sessions:` with one bullet per session (`- <link>`, oldest first) when more than one different session worked on it (`CLAUDE.md` §0).

## 6. Open the draft

1. Push the branch.
2. Open the pull request as a **draft** against `master`, titled with the short title alone: no version, no issue number.
3. Add the type and page labels of the issues it closes. Priority and milestone stay on the issues.
4. **Its number in the app** (`CONTRIBUTING.md` §4, Drafts): if the branch changes app files (step 2), set `data-pr="<this pull request's number>"` on the `<html>` tag in `index.html` in one commit titled `Set PR number #N`, and push. Skip it for a pull request with no app change.
5. Assign each issue it closes to the session's person (`CLAUDE.md` §0, Skills), if it isn't assigned yet: opening the draft is when the issue is picked up (`CONTRIBUTING.md` §2).

## 7. Report back

1. The pull request's link and title, and the issues it closes.
2. Labels added.
3. Automated checks: passed/total, and anything failed or skipped.
4. Images added to `design-images` (the commit), or why there are none.
5. Not verified.
6. The checklist questions for @gitluis.
7. Issues worth filing that came up, as proposals.

It keeps `X.Y.Z` until its version is set just before merging (`CONTRIBUTING.md` §4, Before merging). Don't mark it ready, or start other work, without the go of @gitluis or a collaborator.
