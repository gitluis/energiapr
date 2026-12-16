# Contributing to EnergíaPR

How work moves through this repository: issues, branches, pull requests, approvals and versions. It applies to everyone, people and Claude alike. Claude also follows the Claude-only rules in `CLAUDE.md` §0. How the app is built and tested is in `CLAUDE.md` §1–§8.

The owner is @gitluis. Nothing reaches `master` except through a pull request a collaborator approves (§6).

## 1. Before you start

- **Privacy.** Never put anything from a real bill in the repository: not in code, docs, samples, commits, issues, pull requests, comments or screenshots. That covers amounts, consumption, dates, readings and which months were estimated, and anything that identifies a person: a name, an address, an account, meter or phone number. Use the example bills in `samples/`, and quote only published tariff rates. The full rule is `CLAUDE.md` §7.
- **No issue and no pull request without a contributor's go.** Claude creates one only when a contributor has said to.
- **Your contributions.** Contributing means accepting the contribution terms below.
- **Everything is written in English:** issues, branches, pull requests and commits. The app itself is in English and Spanish.

### Contribution terms

EnergíaPR is licensed under the PolyForm Noncommercial License 1.0.0 (`LICENSE`). Contributing to it means accepting these terms. If you don't accept them, don't contribute.

By submitting a contribution (code, docs, designs, images, translations, or text in issues and pull requests), you agree that:

1. **It's yours to give.** You wrote it, or you have the right to submit it. Anything that isn't your own work is marked in the pull request with its source and license. Work made with help from an AI tool is fine once you have reviewed it and have the right to submit it.
2. **You keep ownership.** Your contribution stays yours, and you can use it however you like.
3. **The owner can use it freely.** You grant the project owner (@gitluis) a perpetual, worldwide, irrevocable, royalty-free license to use, modify, distribute, sell and relicense your contribution under any terms, commercial ones included.
4. **Everyone else gets the public license.** Your contribution is published with the project under its `LICENSE`. These terms give you no commercial rights to the project or to other people's contributions, and no right to the EnergíaPR name or logo.
5. **No payment or promise.** The owner doesn't have to use, keep or pay for a contribution.

## 2. Issues

Issues are the backlog. Every change starts as an issue, and every pull request closes at least one.

- **One goal per issue:** one bug, one feature, one finding. A pull request may close several.
- **Use a form.** **New issue** offers three: **Bug**, **Feature** and **Task**. Blank issues are turned off. A filed form writes each field's name as a `###` heading with the answer under it, and an empty optional field reads `_No response_`. An issue filed any other way (by Claude through `/new-issue`, for example) uses the same headings in the same order.
- **Related issues** is required in every form: `Blocked by #N` (must be done first), `Blocks #N`, `Related to #N`, or "None". Whoever files the issue also sets each `Blocked by` as a GitHub issue dependency, so it shows on the issue and in the list (`/new-issue` does it for you).
- **Title:** the problem or the goal, in plain words and sentence case, with no period and about 60 characters at most. A bug's title is the symptom a user sees (*Readings chart is empty on phones*), not the fix. No type prefix and no version.

### Labels

Every issue gets exactly one type label:

| Type label | Form | For |
|---|---|---|
| `bug` | Bug | Something in the app is wrong |
| `new-feature` | Feature | A new page or capability |
| `enhancement` | Feature | Improving something that already exists |
| `task` | Task | General work that isn't one of the others |
| `test` | Task | Test and check scripts only |
| `docs` | Task | `docs/`, the README and other documentation |
| `workflow` | Task | How we work: this file, `CLAUDE.md`, skills, templates |
| `data` | Task | Fuel prices and the numbers in `reference/` |

Plus, when they fit:

- **A page label:** `page: home`, `page: consumption`, `page: readings`, `page: costs`, `page: fuel`, `page: consumers`, `page: settings`. No page label means shared or core code.
- **Extras:** `design`, `accessibility`, `stacked`, and `idea` for an idea on the roadmap that isn't planned yet.
- **`screen: phone`:** when the work changes how the app looks or works on a phone, such as the phone menu, a layout that stacks or scrolls on narrow screens, touch sizes or the on-screen keyboard. Like a page label, it says what the work touches, not that it touches only phones. Testing at phone width alone doesn't call for it.
- **Priority:** `high`, `medium` or `low`. **Required on every bug**, and allowed on any other issue when it matters. For a bug it reflects the effect on the user, not on the code:
  - `high`: wrong figures shown, a bill lost or not saved, or the app unusable.
  - `medium`: something is broken but there is a workaround.
  - `low`: cosmetic, copy or wording.

  If it isn't clear which level fits, ask @gitluis.

Priority and milestone go on the issue only, never on its pull request.

### Assignee, milestone and closing

- **Assignee:** an issue stays unassigned until someone picks it up. Whoever starts the work assigns themselves, at the latest when the draft pull request is opened. When Claude opens the draft, it assigns the person in that session (`CLAUDE.md` §0).
- **Needs @gitluis's decision:** mention @gitluis in a comment on the issue, saying what needs deciding. The mention notifies him.
- **Milestone:** consider whether the issue fits an open milestone, and **ask @gitluis before assigning one**.
- **Won't fix:** close the issue as **not planned**, with the reason in the closing comment. A duplicate is closed as **duplicate**, linking the other issue.

## 3. Branches

- **Never commit directly to `master`,** and never force-push a branch that has a pull request. Every change is on its own branch.
- **Name:** short and kebab-case. When the work closes one issue, the issue number comes first: `61-fix-issue-date-format`. When it closes several, no number: `workflow-issues-structure`.
- **Prefix,** after the number when there is one: `fix-`, `feat-`, `enhance-`, `task-`, `test-`, `docs-`, `workflow-` or `data-`, usually matching the type label.
- **Never a random or auto-generated name.** If one slips through, stop and tell @gitluis before doing anything else on it.
- **Don't rename a branch that has a pull request:** GitHub closes the pull request. Existing branches keep their names.
- **`design-images` is the one exception:** it holds the images that pull requests show (§4, Images), has no history in common with `master` and never merges. A ruleset blocks deleting it and force-pushing to it. Never base another branch on it.

## 4. Pull requests

- **Every pull request closes at least one issue, and closes it fully.** Work that can't finish an issue means the issue is split first.
- **One pull request per goal.** It may close several issues when they are related, such as follow-ups to the same code. Don't bundle unrelated changes, and never a bug fix into a feature.
- **Revisions asked for in review go on the pull request's own branch,** not into a new pull request.
- **Description:** follow `.github/pull_request_template.md`, which GitHub fills in when a pull request is opened in the browser. It applies to drafts too. Sections are `##` headings with `###` subsections, with no `---` separators. Collapsed `<details>` blocks are fine for long content, such as tall images or many screenshots. Leave out any part that doesn't apply. A description written in a Claude session ends with its session link, or with `Sessions:` and one bullet per session, oldest first, when more than one worked on it; a session already listed isn't added again (`CLAUDE.md` §0).
- **Title:** the change, in plain words: `vX.Y.Z: Short title` once its version is set before merging (e.g. `v0.4.0: Home page`), the short title alone until then. No issue number in the title: the merge commit adds the pull request's own number.
- **Labels:** the type label and page label of the issues it closes, added when it's opened.
- **Tests:** run the checks in `CLAUDE.md` §8 before opening and after every new commit, and report the results honestly in the description, including what wasn't verified. GitHub also runs them on every push, as the **Checks** workflow (`.github/workflows/checks.yml`, #308): its job `checks` must pass on the latest commit before the pull request can merge (§6).
- **A `CHANGELOG.md` entry** from the start, finished just before merging with a version, or with the date for a change that needs no version (§7).
- **A Latest changes entry** from the start, for a pull request that changes the app (§7): what the person notices, in plain words, in `js/latest-changes.js`, unversioned until the version is set.

### Images: designs and screenshots

- **Designs come first.** A screen is sketched on a design canvas, and the issue and pull request follow once a design is agreed. The agreed boards go in the pull request's **Design** heading, under **What changed**, never in the issue.
- **Screenshots of the build** go under **Behavior**: before and after, Explain off and on, English and Spanish, desktop and phone where the change shows.
- **Where the images live:** on the `design-images` branch (§3), one folder per issue: `<issue number>/<board>.png` for the design, `<issue number>/screens/<name>.png` for screenshots. Nothing goes on `master`, so the repository and the Pages site don't grow.
- **Links point at a commit,** so they still work after the pull request's branch is deleted: `<img src="https://github.com/gitluis/energiapr/blob/<commit SHA>/<path>?raw=true" alt="<board>" width="720">` (260 for a phone board). The repository is public (§6), so anyone can see them.
- **Only the boards that were agreed,** compressed before they're committed. Synthetic data only (`CLAUDE.md` §7): git keeps every image for good, so check each one before committing it.
- **Without a way to export the images,** describe them in text instead and say why.

### Drafts

- **Every new pull request is opened as a draft** unless @gitluis or a collaborator (someone with write access to the repository) says to open it ready for review. A request to "create a PR" means a draft.
- **A draft has no version.** Its title is the short title alone. Its **Suggested version** is `vX.Y.Z`, written literally, followed by the bump it expects (§7): `vX.Y.Z (patch, Z)`, `vX.Y.Z (minor, Y)` or `vX.Y.Z (major, X)`. Change the bump if the work grows. On its branch, the `CHANGELOG.md` heading is `## [X.Y.Z] — YYYY-MM-DD` and the version in `index.html` is `X.Y.Z`; **Current version** in `CLAUDE.md` stays at `master`'s.
- **A pull request that changes no app files** (§7, No version) has no version at all. Its **Suggested version** is `None (no app change)`, its `CHANGELOG.md` heading is `## YYYY-MM-DD · #N`, and every version spot stays at `master`'s.
- **Its own number in the app** (#121): a draft that changes app files gets one more commit right after it's opened, setting `data-pr="N"` on the `<html>` tag in `index.html` to its own pull request number. While its branch is tested, the footer and Settings → About read "Local · PR #N" (the same in English and Spanish; no commit, #239), with no version; on its staging preview, "Staging · PR #N · abc1234", the commit the preview was built from, which the staging deploy writes into the copy it uploads (`data-commit`, never committed). A pull request with no app change doesn't set it, since that would change an app file. On `master`, `data-pr` is always empty.
- **When @gitluis or a collaborator marks it ready for review,** it keeps its `X.Y.Z` placeholders and its short title. It gets its number just before merging (below).
- Until its version is set, a pull request's automated checks mark the version check ⏭️ Skipped, with "No version yet" ("No app change" when it needs none).

### Before merging: the version or the date

- **One commit sets the version:** the next version after `master`'s for the pull request's bump (§7). Replace every `X.Y.Z`, clear the pull request number (`data-pr=""` in `index.html`), set the `CHANGELOG.md` date to that day, set the version and that day's date on the pull request's Latest changes entry in `js/latest-changes.js` (§7), update every spot listed in §7, put the version at the start of the title and replace the **Suggested version** with it.
- **"That day" is the day in Puerto Rico** (AST, UTC−4, no daylight saving), whoever runs the commit and wherever: `TZ=America/Puerto_Rico date +%F`. Latest changes groups versions by this date (#185), so a version set at 9 pm in Puerto Rico must not take the next day's date in UTC.
- **A pull request with no version gets its date instead:** the same commit replaces `YYYY-MM-DD` with that day and `#N` with the pull request's number. Its title keeps no version. First check it still changes no app files (§7); if it does, it needs a bump.
- **`/review-qa` adds this commit,** `--no-merge` runs included, so the pull request can then be merged with GitHub's button. Whoever merges without `/review-qa` adds it first.
- **If `master` takes that number before the merge,** set it again the same way.

### Independent pull requests and stacks

- **Every pull request is independent:** branch from the latest `master` and target `master`. Never base one on another open pull request's branch.
- **When a change needs code from an unmerged pull request,** wait for it to merge, then branch from the updated `master`. Work can be prepared locally meanwhile, then rebased onto `master` before it's pushed.
- **If it truly can't wait, ask @gitluis first,** naming the pull request it depends on and why. Stack only after he agrees, and record his OK in a comment on the stacked pull request: who, the date, his exact words and, when it was given in a Claude session, a link to it.
- **In an approved stack:** branch from the pull request it depends on and set that branch as the base; add the `stacked` label, the stacked note and the merge order at the top of the description; merge each earlier pull request's new commits forward into every later branch; merge in order, retargeting the next one to `master` after its base merges.
- **Merge order:** when one pull request must merge before another (a `Blocked by` issue whose pull request is still open, two pull requests touching the same section, or a stack), the description says so at the top: `**Merge order:** #NN → **#MM (this PR)** → #KK`.
- **A pull request explains its effect on other pull requests in its own description** (the Summary, plus the merge order or stacked note at the top). It never edits another pull request's description for it; mentioning `#N` puts the link in that pull request's timeline.
- **When it must merge before an existing pull request,** also set `Blocked by` on that pull request's issue, pointing to this pull request's issue (a GitHub issue dependency). The existing pull request then can't merge while this one's issue is open (§6), and nobody has to read its description to know.

## 5. Syncing with `master` and version numbers

Independent pull requests merge in any order. When GitHub won't merge one because it's out of date or conflicts with `master`:

1. **Merge the latest `master` into the pull request's branch** and resolve the conflicts. Never rebase or force-push a branch that has a pull request. In `CHANGELOG.md`, keep `master`'s entries and put this pull request's entry above them; the same in `js/latest-changes.js`, where this pull request's unversioned entry stays first.
2. **Keep its version placeholders.** Until its version is set before merging (§4), a pull request keeps its `X.Y.Z` placeholders and its own `data-pr` number, and takes `master`'s version in `CLAUDE.md`. If its version was already set and `master` now has that number or a higher one, set it again (§4, Before merging).
3. **Comment on the pull request** with the conflicts resolved and any version set again (old → new).

The **Protect master** ruleset also requires a pull request to be up to date with `master` before it merges (§6), so after each merge every other open pull request needs these steps once more. A branch made before the **Checks** workflow reached `master` (#308) gets it, and its first `checks` run, from that merge.

## 6. Approval and merging

- **A collaborator approves a merge** (anyone with write access, @gitluis included), **never on their own pull request;** @gitluis, as the owner, may also approve his own. Three ways: on GitHub (they merge, or comment their approval), in chat with Claude, or by running `/review-qa` on the pull request without `--no-merge`. A chat or `/review-qa` approval is recorded in a pull request comment before merging (`CLAUDE.md` §0). A pull request's author is the account that opened it, so one Claude opened from a contributor's session is that contributor's.
- **New commits after an approval need a fresh one,** except the commits added during the `/review-qa` run the approver started, as long as every check passes.
- **The checklist** (the description's last section) has one *Done when* item per closed issue plus decisions for @gitluis. An item may be ticked only after it was tested and passed, noting how it was checked. Anything that fails or can't be tested (taste, wording, a real device, the owner's own bills) stays for him.
- **No merge while a `Blocked by` issue is still open:** one listed in the pull request's **Issues** section, or one set as a GitHub dependency on any issue it closes (§4). Nor before the pull requests listed ahead of it in its merge order.
- **Merge with a merge commit** titled `<pull request title> (#N)`. GitHub then closes every issue the description lists with `Closes #N`, and deletes the branch.

**Who can take part.** The repository is public since 2026-12-13: anyone can read its code, issues and pull requests, but only invited collaborators open issues and pull requests and push work. Collaborators get write access, never the repository's settings. @gitluis set this on GitHub:

- **Settings → General:** Issues and Pull requests are open to **Collaborators only**.
- **Settings → Moderation options → Interaction limits:** limited to repository collaborators, so others can't comment either. GitHub allows 6 months at most, so @gitluis renews it by hand.
- **Pull request limits:** at most 5 open pull requests per user without write access, drafts counted (a backstop: they can't open any while pull requests are for collaborators only).

**GitHub enforcement.** The repository has four rulesets (enforced on it since it moved to @gitluis's GitHub Pro plan on 2026-11-06, while private), listed by their names under **Settings → Rules**:

- **`Protect master`** (named `Block force-push to master` until 2026-12-15; owner decision Q10, created 2026-11-02, no bypass actors, so it applies to admins too), on `master`:
  - A pull request is required before merging into `master`, with 0 required approvals (GitHub doesn't let an author approve their own pull request in a review; chat and `/review-qa` approvals are recorded as comments).
  - Every review conversation must be resolved before merging.
  - The status check `checks` must pass, reported by GitHub Actions only, and the branch must be up to date with `master` (both set 2026-12-15). The **Checks** workflow (`.github/workflows/checks.yml`, #308) reports it.
  - Force pushes and branch deletion are blocked.
  - Allowed merge methods: merge, squash, rebase. This repository uses merge commits.
- **`Protect design-images`**, on the `design-images` branch (§3): deletion and force pushes are blocked.
- **`Version tags`** (created 2026-11-09, no bypass actors), on tags matching `v*`: deletion, updates (moving a tag to another commit) and force pushes are blocked. Creating a new tag is allowed, so `.github/workflows/tag-versions.yml` can tag each merge (§7, Tags).
- **`Block Claude from pushing random branches`**, meant for Claude Code's auto-named `claude/…` working branches (`CLAUDE.md` §0). It targets `claude/**/*` (set 2026-11-15), so its rules apply to every such branch. GitHub shows it applying to 0 branches whenever none exist on the repository, which is the normal state.

Only @gitluis changes repository settings; any change to a ruleset is recorded here.

## 7. Versioning and the changelog

**Every change gets its own `CHANGELOG.md` entry. Only a change to the app gets a new version.** Entries follow Keep a Changelog:

```markdown
## [X.Y.Z] — YYYY-MM-DD

### Category (View affected, "Docs", or "Technical")
- **Feature name** — what changed and why, referencing affected files.
```

**App files:** what the app loads, and the `LICENSE` served with it as `LICENSE.txt` (#293): `index.html`, `favicon.ico`, `LICENSE`, `icons/`, `js/`, `fonts/`, `reference/`, `fuel-prices/` and `samples/bills.json`. A pull request that changes any of them gets a version, even when it changes other files too. `tools/collect_app_files.sh` copies exactly these for both deploys (production and staging), so a new file or folder the app loads is added to every list: here, in that script, in `APP_FILES` in `.github/workflows/deploy-staging.yml` (which decides whether a push changes the app), and in `APP_FILES` and `APP_FOLDERS` in `tools/tag_versions.py` (which decides whether a merge needs a version). Staging builds every open branch with `master`'s copy of the script, so a file added later must be optional there for branches made before it (as `favicon.ico` and `icons/` are, #232); `--release` still requires it.

**No version:** a pull request that changes no app files, such as docs, `CONTRIBUTING.md`, `CLAUDE.md`, `README.md`, skills, `.github/` (templates and workflows), `tools/` or samples the app doesn't load, gets no version and no tag. Its entry is headed with the merge date and its number instead, with no square brackets, so it's never read as a version:

```markdown
## YYYY-MM-DD · #N

### Docs (or "Technical")
- **What changed** — and why, referencing affected files.
```

Dated entries sit above the versions in the order they merged, like any entry.

Versions are `vX.Y.Z`. Pick the bump from the biggest app change in the pull request:

- **Patch (Z):** bug fixes and other minor changes, including refactors that touch less than 70% of the code. Example: v0.4.0 → v0.4.1.
- **Minor (Y):** new features, or a change to how the app stores data in the browser that migrates or clears data already saved. Resets Z. Example: v0.4.2 → v0.5.0.
- **Major (X):** a refactor of at least 70% of the code, a redesign, or a shift in the app's idea. Resets Y and Z. Example: v1.4.2 → v2.0.0.

The 70% counts only the app's own code, `index.html` and `js/`: the lines the pull request changes or deletes there, divided by the lines those files have on `master`. The first number is the sum of the second column of `git diff --numstat origin/master...HEAD -- index.html js/`, run right after `git fetch origin master`. Git counts an edited line as one deletion plus one addition, so this never goes over 100%, and new lines alone don't count. Docs, samples, `reference/`, `fuel-prices/` and `tools/` don't count.

**1.0.0 — first usable release** (Q11). 1.0.0 ships when all of these are on `master`: the app is hosted at its own domain; PDF import works for the supported utility; every built page is complete in English and Spanish; the privacy pages are live. The pull request that completes the last item takes 1.0.0, whatever its own change would bump. When the last item isn't a pull request (a setting changed outside the repository), a release pull request that closes its issue takes 1.0.0 instead, and merges once that setting is in place. Until then, versions stay 0.x, and a major change bumps the minor version instead. Example: v0.6.3 → v0.7.0.

A pull request gets its version just before merging (§4, Before merging): the next version after `master`'s for its bump. A number a pull request had before this rule is replaced the same way when it merges. On every bump, update `CHANGELOG.md`, the version in `index.html`, **Current version** at the top of `CLAUDE.md`, and the pull request's entry in `js/latest-changes.js`.

**Latest changes** (`js/latest-changes.js`, `docs/DESIGN.md` §5.5): the app's own, plain-language version history, shown on the Latest changes page. A pull request that changes the app adds one entry at the top from the start: `version` and `date` null, the lines the person notices (each tagged `new`, `improved`, `fixed` or `removed`, in English and Spanish), which light the footer's dot. Nothing visible changed: just `lines: []` (no dot); the page leaves the version out, unless it's the version in use, which shows the one general line (#253), "Maintenance and minor fixes. Nothing changes for you." / "Mantenimiento y arreglos menores. No cambia nada para ti." (`lc.quiet`, #247), and an entry adds no note of its own. Written for the person using the app: no file names, issue numbers or code. The version commit sets `version` and `date`; `tools/check_app.py` fails when the newest versioned entry doesn't match `index.html`. A pull request with no app change adds no entry.

**Tags.** Every version merged to `master` gets an annotated git tag `vX.Y.Z` on the merge commit that shipped it, so a GitHub Release can be made from any of them. The workflow `.github/workflows/tag-versions.yml` runs `tools/tag_versions.py` on every push to `master` (and on demand from the Actions tab). It reads the version from the top `CHANGELOG.md` heading, checks it against `index.html`, and tags every first-parent commit on `master` that isn't tagged yet, dated to its merge, with the pull request title as the message. A merge whose top entry is dated is skipped, not tagged. It tags nothing and fails the run when the latest merge's version is still the `X.Y.Z` placeholder, differs from `index.html`, still has a pull request number in `index.html` (`data-pr`), wasn't bumped, or already belongs to another commit, or when its dated entry still has a placeholder or it changes app files; fix it in a new pull request, whose merge is then tagged. The bad merge itself stays untagged, and later runs list it as skipped. Tags are never made by hand, never moved and never deleted (the `Version tags` ruleset, §6). Actions the workflow uses are pinned to a full commit SHA, with the version in a comment beside it (`actions/checkout@<sha> # v7.0.1`); updating one is its own pull request. From v1.0.0 on, the same workflow then creates a GitHub Release for each new tag that has none (`tools/release_versions.py`, #284): titled with the tag's message, with that version's `CHANGELOG.md` entry as its notes, the newest marked Latest. Pre-release v0.x tags never get one. Nobody creates Releases by hand.
