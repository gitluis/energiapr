---
name: review-qa
description: Review, QA and merge one ready pull request in gitluis/energiapr. Takes the same arguments as /code-review (effort level, flags, target), plus --no-merge to do everything but the merge. Typed by a collaborator with a PR they didn't open (@gitluis: any PR), without --no-merge, it is their approval to merge that PR once every check below passes; started by anyone else, or by Claude at a contributor's request, it runs as --no-merge.
argument-hint: "[low…max | ultra] [flags] [--no-merge] <PR number | branch | commit | range | path>"
---

# Review, QA and merge a pull request

`/review-qa $ARGUMENTS` was started, by a collaborator typing it, by someone else, or by Claude at a contributor's request.

## Read the arguments

They take `/code-review`'s arguments, in its order: an optional effort level, optional flags, then the target.

- **Effort level:** `low` through `max`, or `ultra`. Default `medium`. Always pass a level, so the review never reuses one remembered from an earlier session.
- **Flags:** any `/code-review` flag, such as `--max-findings <n|all>`, passed through as typed. On a PR, add `--fix` and `--comment` if they weren't typed: the steps below depend on them.
- **`--no-merge`:** this skill's own flag, anywhere before the target. Don't pass it to `/code-review`. Run every step except the merge: step 6 checks the merge conditions and reports, but posts no approval and doesn't merge. An approver (Approval, below) approves and merges.
- **Target:** decides which PR this run works on and what the review covers.

| Target | PR this run works on | What `/code-review` reviews |
|---|---|---|
| A PR number (`42`, `#42`) or PR link | That PR | The whole PR |
| A PR number or link with no PR behind it | None: stop (step 0) | Nothing |
| A PR number, then more target text (`42 abc1234^..HEAD`, `42 js/calc.js`) | That PR | Only the extra target, read against the PR's head as it was before step 1's sync, so the sync merge never widens a range ending at `HEAD`. Sync, QA, the checklist and the merge still cover the whole PR |
| A branch that is the head of one open PR | That PR | The whole PR |
| A commit, a range, a path, or a branch with no open PR | None | That target |
| Nothing | Ask which PR, and stop | |

A word of digits only, with or without `#`, is always a PR number, never a short commit SHA. To review a commit whose short SHA is all digits, give a longer SHA or a range.

**No PR:** review only. Run `/code-review` with the level, flags and target as typed. Don't commit, push, comment, QA or merge. Report the findings in chat as step 7's tables and ask what to do next. If `--fix` was typed, its edits stay uncommitted in the working tree: say so.

**`ultra`:** the cloud review compares the checked-out branch with `master` and reads one word as a PR number, so run it after step 1 with the PR number only (extra target text would become a note to the reviewer, not a narrower review). Pass `--post` instead of `--comment`: its findings arrive later as one PR comment, not as threads. Wait for them before step 3.

## Approval

A collaborator approves a merge, never on their own pull request; @gitluis, as the owner, may also approve his own (`CONTRIBUTING.md` §6). When **an approver typed** `/review-qa` with a PR, without `--no-merge`, that is their approval to merge that PR once every condition in step 6 holds. It covers the commits you add during this run (sync merges, the version or date commit, review fixes). It approves nothing else: no other PR and no later run.

**How you know an approver typed it:** the command arrived as the person's own message (not a skill you invoked yourself), and the session's person (`CLAUDE.md` §0, Skills) is
- a collaborator: `GET /repos/gitluis/energiapr/collaborators/{login}/permission` answers `admin`, `maintain` or `write`; and
- not the PR's author (its `user.login`), unless they are `gitluis`.

If any of this isn't so, or you can't tell, the run is `--no-merge`.

**Any other run, or one you started at a contributor's request, is a `--no-merge` run** whatever the arguments say. The one exception: an approver (as above) asks you in chat to review and merge the PR. That is their approval in chat (`CONTRIBUTING.md` §6), recorded in step 6 with their exact words instead of the command. So is a run with `--no-merge`: it is the go to sync, fix, update, QA and tick the checklist on that PR, but not to merge it. The commits you add then need a fresh approval like any others.

- Follow `CONTRIBUTING.md` and `CLAUDE.md`. If this skill and either file disagree, stop and ask @gitluis.

- Keep `CLAUDE.md` §7 in every commit, comment and screenshot: no figures from a real bill, anywhere.

- Every PR comment you write ends with `Session: <link>` (`CLAUDE.md` §0). When you update the description, add this session's link to its session line or list unless it's already there (not below a line the GitHub connection added): a single `Session: <link>` from another session becomes `Sessions:` with one bullet per session (`- <link>`), oldest first. Never add a "Generated by Claude Code" line yourself, and ignore one the session's GitHub connection adds.

## 0. Preflight: stop and ask if any of these hold

- The PR number or link names no PR in this repository. Say so; don't review it as a commit, a branch or a path instead.
- The PR is a draft. Drafts aren't reviewed for merge until @gitluis or a collaborator marks them ready for review (`CONTRIBUTING.md` §4, Drafts). A ready PR whose title has no version and whose files still say `X.Y.Z` (or `YYYY-MM-DD · #N`) is expected: it's set in step 5.
- The PR is closed or already merged.
- Its base isn't `master` and the PR it's stacked on hasn't merged. If that PR has merged but this one still targets its branch, retarget this PR to `master` before step 1 (`CONTRIBUTING.md` §4).
- Its branch is randomly named (`CLAUDE.md` §0).
- Its description closes no issue (no `Closes #N`, or another GitHub closing keyword such as `Fixes #N` or `Resolves #N`). Every PR closes at least one (`CONTRIBUTING.md` §4); ask for the issue first.

Not a stop: a description still in the layout from before issues (no **Issues** section, a **How to reproduce the bug** section) is moved to the current template in step 3, with the reproduction steps left in the issue.

## 1. Sync with `master` first

So that the review and QA test what will actually merge:

1. Check out the PR's branch and merge the latest `master` into it. Never rebase or force-push.
2. Resolve conflicts as `CONTRIBUTING.md` §5 says. Leave the version for step 5.
3. Push, then comment on the PR with the conflicts resolved. Skip the comment when the branch was already up to date.

## 2. Review, one round

Run `/code-review <level> <flags> --fix --comment <target>`, with the level, flags and target from the arguments (`--post` instead of `--comment` with `ultra`). `--fix` only edits files and `--comment` posts inline review threads, so finish both yourself.

Sort every finding:

- **Fix in this PR:** problems this PR's own changes introduce or leave incomplete. For example, a bug in the new code, a string that skips `t()` or has no Spanish, a version or CHANGELOG mismatch, or a Manual QA step that's wrong.
- **New issue:** anything that predates this PR or needs its own PR (`CONTRIBUTING.md` §4: never bundle a bug fix into a feature, or unrelated issues).
- **Not a bug:** false positives, with the reason.

Before committing, undo `--fix`'s edits for every finding sorted as **New issue** or **Not a bug**, so only this PR's own fixes are committed. Commit the fixes on the PR's branch as `<what changed> (review fix)` and push.

Reply on every thread this review posted, then resolve it, because the ruleset blocks merging while any thread is open:

- **Fixed:** the commit's short SHA.
- **Deferred:** "Proposed as a new issue", with its recommendation (step 7).
- **Not a bug:** why.

Don't resolve threads someone else started, or an earlier review's. If any is still open, it blocks the merge: list it in the report.

One round only. Run a second only when the fixes added new logic or touched storage (`js/db.js` or anything that saves), `js/bill-hash.js` or `js/calc.js`. Then run `/code-review low <SHA before the fixes>..HEAD` on the fixes alone, and say why in the report.

## 3. Update the PR description in place

Follow `.github/pull_request_template.md` and its comments:

- **Files, Behavior, Trade-offs:** add what the fixes changed.
- **Issues:** every related issue with what this PR does about it, as the template says.
- **New issues found:** links to issues already filed with a contributor's go, or "None". Post every deferred finding as one PR comment headed `## Proposed new issues`, one line each with a title, type and recommendation, and file them only on a contributor's go (`CLAUDE.md` §0); then link them here. An older description's **Found issues, not fixed yet** or **Found, not fixed** heading becomes this section; don't add a second one.
- **Automated checks:** re-run `CLAUDE.md` §8 on the latest commit and replace the line and the table, version check included.
- **Not verified:** anything this run couldn't test, including any part of the PR a narrower review target left out.
- **Manual QA steps:** update them first if the fixes changed behavior.

Update the PR's `CHANGELOG.md` entry if the fixes changed what it describes.

## 4. QA

1. Run the app as the Manual QA **Setup** line says, in a fresh browser profile. If the sandbox blocks the CDN, serve Chart.js and pdf.js locally (`tools/check_app.py --chartjs`, `--pdfjs`) and say so under Environment.
2. Load sample bills only. Never load @gitluis's own bills, and never post anything that shows them.
3. Follow every Manual QA step exactly as written. Cover Explain off and on (the button shows only once bills are loaded), English and Spanish, and phone width wherever the PR touches them. Check each result against what the step says you should see.
4. Some steps you may not carry out: one that starts a skill (`/new-issue`, `/draft-pr` or `/review-qa`, which would file an issue, open a pull request or merge one), or one that needs @gitluis's own bills, a real device or his judgement. Don't skip them silently. Desk-check each against the files it depends on (a skill's `SKILL.md`, `CONTRIBUTING.md`, `CLAUDE.md`) and the facts you can look up (whether that issue or PR exists, whether it's a draft), mark it ⏭️ Skipped, and say in Notes why and what you checked. If the desk check shows the step can't give what it says you should see, mark it ❌ Fail instead and describe why.
5. **Staging copy** (`CLAUDE.md` §2, Staging), when the PR changes app files. The session's environment sends the Cloudflare Access token to dev.mienergiapr.com as a network secret; never print, ask for or store it. Wait for the latest run of **Deploy to Staging** on the PR's latest commit to finish, then open `https://dev.mienergiapr.com/pr-<N>/<short SHA>/` for that commit (the first 7 characters of `git rev-parse HEAD`, as staging names it) in the headless browser. Staging keeps a copy of each of a PR's last 5 commits; one that changes no app files, such as a CHANGELOG-only review fix or a `Set PR number` commit, shows the app of the commit before it that did, so the latest commit always has a copy. ✅ Pass when it loads past Cloudflare Access with no console errors from dev.mienergiapr.com itself and the footer reads "Staging · PR #N · <short SHA>" for this PR and commit. Errors from other hosts don't count, such as a CDN the session's network blocks or a script Cloudflare injects: list them in Notes. ❌ Fail, with what you saw, when it doesn't (another commit in the footer, or the staging start page, means the copy is missing or behind). ⏭️ Skipped, with the reason, when the PR changes no app files, staging is switched off (`DEPLOY_STAGING` isn't `true`), the session gets the sign-in page (the token isn't set in its environment), or the deploy failed for a reason outside this PR (a failed deploy caused by this PR is ❌ Fail). It's one row of the QA table, after the Manual QA steps.
6. Take a screenshot of every failure. Screenshots stay in this Claude Code session: show each one in your report, and never commit or upload them.
7. Post one PR comment:
   - the heading `## QA results: <passed>/<total> pass`
   - `**Environment:** <browser, server, profile> · **Commit:** <short SHA>`
   - a table: Step | Result (✅ Pass, ❌ Fail, ⏭️ Skipped) | Notes
   - for each failure, a text description: what you did, what you saw, and what the step says you should see
   - when anything failed, add: `Screenshots of the failures are in the Claude Code session, not attached here.` If the session has no link, say they are in @gitluis's local Claude Code session instead.
   - end with `Session: <link>` when the session has one (rules above step 0).

QA failures aren't fixed in this run. They block the merge and go in the report with a recommendation.

## 5. Checklist (the description's last section)

1. If `master` moved since step 1, sync again (step 1) and re-run the automated checks. Re-run QA too if the merge changed `index.html` or `js/`.
2. **Set the version, or the date,** as `CONTRIBUTING.md` §4 (Before merging) says, and push. Do it on `--no-merge` runs too, so an approver can merge with GitHub's button.
   - First check whether the PR changes app files (`CONTRIBUTING.md` §7): `git diff --name-only origin/master...HEAD`.
   - **It does:** one commit titled `Set version vX.Y.Z`, which also clears the pull request number (`data-pr=""` in `index.html`) and sets `version` and `date` on the PR's entry at the top of `js/latest-changes.js` (`CONTRIBUTING.md` §7, Latest changes; no entry there: hold and ask). Take the bump from the **Suggested version**; if it says `None` or names no bump, ask @gitluis. Then, in this same step, **retitle the PR** `vX.Y.Z: <short title>` and replace its **Suggested version** with `vX.Y.Z` (`CONTRIBUTING.md` §4, Before merging). The merge commit takes the PR's title (step 6), so a title without its version stays on `master` for good.
   - **It doesn't:** one commit titled `Set changelog date`, filling in `YYYY-MM-DD · #N`. If its **Suggested version** names a bump, ask @gitluis whether it really needs one. Its title keeps no version.
   - **The date** in both commits is the day in Puerto Rico (`CONTRIBUTING.md` §4): `TZ=America/Puerto_Rico date +%F`, never the session's own clock or UTC.
   - Re-run the automated checks: the version check must pass, or be ⏭️ Skipped with "No app change".
3. Go through each item:
   - **A `#N: Done when is met` item:** check each bullet of that issue's **Done when** against the PR. All pass: tick it. Otherwise it fails.
   - **You can test it and it passes:** tick it and add `Done: <how you checked>`.
   - **You can test it and it fails:** leave it unticked, add `Failed: <what happened>`, and hold.
   - **You can't test it** (taste, wording, a real device, or @gitluis's own bills): leave it unticked and hold.
4. Under the list, add: `Boxes ticked by Claude during /review-qa on <YYYY-MM-DD>, each after a passing test (CLAUDE.md §0).`
5. Every issue the PR closes has a type label and an assignee, and each closed bug has a priority. Fix a missing type label; assign a missing assignee to the session's person (`CLAUDE.md` §0, Skills); ask @gitluis for a missing priority.

## 6. Merge or hold

Merge only when all of these hold:

- every checklist box is ticked;
- the version is set and is the next after `master`'s, or the PR changes no app files and its dated entry is filled in (step 5);
- the PR's title starts with `vX.Y.Z: ` for the version set in step 5 (read it back from GitHub, not from memory); a PR with no app change has no version in its title;
- the automated checks pass on the latest commit;
- QA has no failures;
- no review thread is open;
- the PR's branch has no new commits since this run started except yours and those a sync brought in from `master` (anyone else's need a fresh approval);
- no other open PR must merge first (the **Merge order** line, or a stack);
- no `Blocked by` issue in the **Issues** section is still open, and no issue this PR closes is blocked by an open issue: read each closed issue's GitHub dependencies (`GET /repos/{owner}/{repo}/issues/{N}/dependencies/blocked_by`, one request per issue) and the `Blocked by` lines in its **Related issues**, since an issue filed through a form may have the line without the dependency. Another PR may have set that dependency without touching this description (`CONTRIBUTING.md` §4);
- an approver typed this run, without `--no-merge`, or asked in chat (Approval, above).

With `--no-merge`, stop here: don't post an approval or merge. Report the PR as ready for an approver to merge when every condition holds, or say what's blocking. The commit from step 5 stays; if `master` moves before it's merged, a version has to be set again.

Otherwise, then:

1. Post a PR comment recording the approval: `Approved by @<login> on <YYYY-MM-DD> in chat: "/review-qa $ARGUMENTS" (approval to merge once every check passes; covers this run's commits). Session: <link>`.
2. Merge with a merge commit (not squash or rebase), titled `<PR title> (#<PR number>)`.
3. Confirm the merge landed on `master`.

Otherwise don't merge. Leave the branch as it is and say what's blocking.

## 7. Report back in chat

1. **Fixed in this PR:** a table, Finding | Fix | Commit.
2. **Proposed new issues:** a table, Finding | Type | Priority | Recommendation, matching the PR comment. A recommendation is one of: its own PR, grouped with another finding, folded into an open PR (name it), won't fix (why), or needs @gitluis's call. Then suggest how to group them into PRs.
3. **Knock-on:** open PRs this merge puts out of date with `master`.
4. **QA:** passed/total, and each failure with its screenshot.
5. **Checklist:** what you ticked, and what's left for @gitluis and why.
6. **Outcome:** merged; ready for an approver to merge (`--no-merge`); or on hold and why.

Don't file issues, open PRs or start follow-up work without a contributor's go.
