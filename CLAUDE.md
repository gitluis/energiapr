# CLAUDE.md — EnergíaPR Architect Context

> Read this file at the start of every session. It says what this project is, how it is built, and the rules for any change. Functional design lives in `docs/DESIGN.md`; visual design (tokens, components, screen layouts) in `docs/VISUAL-DESIGN.md`; utility profiles (bill layouts, labels, public rates) in `docs/BILL-FORMATS.md`; decisions (and anything still open) in `docs/OPEN-QUESTIONS.md`.

**Current version:** v0.7.7 — foundation + **Settings**, **Home**, **bill fingerprints**, **PDF import**, **Consumption** and **Readings**, with the compact header and wider page.

---

## 0. Workflow — Branches, Pull Requests and Approvals (read first)

Nothing reaches `master` except through a reviewed pull request. This is the owner's (@gitluis's) standing rule.

### One branch and one PR per change

- **New features, bug fixes and major feature changes each get their own branch and PR.** Don't bundle a bug fix into a feature PR.
- **Minor changes may be grouped** into one branch/PR — typos, doc wording, small refactors, version/changelog housekeeping.
- **Revisions requested in review go on that PR's own branch**, not into a new PR.
- **Never commit directly to `master`.** Never force-push a branch with an open PR.
- **Branch names:** short, kebab-case, describing the change: `feat-pdf-import`, `fix-tier-split-rounding`, `docs-fuel-sources`. **Never an auto-generated or random name**, such as a Claude Code session's `claude/<adjective>-<name>-<id>` working branch. Create the branch, or rename the session's branch, to the convention before the first push, and never open a PR from a randomly named branch. If one slips through, stop and tell @gitluis before doing anything else on it. #30 (`claude/confident-brahmagupta-gqvfcc`) predates this rule and @gitluis already knows about it, so work on #30 goes ahead without stopping.

### What every PR includes

- `CHANGELOG.md` entry and version bump per §9: the next version after `master`'s that no other open, non-draft PR already uses, at the time the PR is marked ready for review (drafts: see **Draft PRs** below).
- **Title** in the form `vX.Y.Z: Short title` — the PR's version first, then a colon and a plain-language title (e.g. `v0.4.0: Home page`). A draft's title is the short title alone, with no version or placeholder (e.g. `Home page`), until it is ready for review. The version appears only at the start; merge-order and stacking notes go at the top of the description, not in the title.
- A description in the layout under **PR layout** below, test results included.
- Tests run before opening (headless browser checks against `samples/`, §8). Report honestly, including what was not verified.
- **Labels** from the repo's existing set, added when the PR is opened (no need to ask).
- **Priority** — every bug PR, and every bug issue, carries exactly one priority label, judged by the effect on the user, not on the code. If it isn't clear which level fits, ask @gitluis before labelling:
  - `priority: high` — wrong figures shown, a bill lost or not saved, or the app unusable.
  - `priority: medium` — something is broken but there is a workaround.
  - `priority: low` — cosmetic, copy or wording.
- **Milestone**: consider whether the PR fits an open milestone; **ask the owner before assigning one**.

### PR layout

Every PR description follows `.github/pull_request_template.md`, which GitHub pre-fills when a PR is opened in the browser. This applies to every PR, **drafts included**. Sections are `##` headings with `###` subsections. Don't add `---` separators (GitHub already underlines `##` headings) or collapsed `<details>` blocks. Leave out any part marked as conditional when it doesn't apply.

**Before the Summary, only when they apply:**

- **Merge order** — only when this PR must merge before or after other PRs (e.g. two open PRs that touch the same section, or consecutive versions): `**Merge order:** #NN → **#MM (this PR)** → #KK`.
- **Stacked note** — only for a stack @gitluis approved (below): `> **Stacked on #NN**`, kept short because the merge order already shows the chain.

**Description, in this order:**

1. **Summary** — what the PR does, in a few lines. Add `Closes #N` when it resolves an issue. End with `**Suggested version:** vX.Y.Z` (suggested, because a sync can renumber it). A draft leaves it as `vX.Y.Z`, literally, until it is ready for review.
2. **Root cause** — bug fixes only.
3. **What changed**
   - **Files** — files touched and what changed in each.
   - **Behavior** — what the user sees or what the app does differently. UI changes include before/after screenshots in Simple and Detailed and in both languages; when Claude writes the description, it can't attach images, so it describes them in text and links the Claude Code session that holds them. Changes to what the app stores in the browser say what happens to data already saved: kept, migrated or cleared.
   - **Trade-offs** — choices made and what they cost.
   - **Found issues, not fixed yet** — related problems noticed but left for a later PR (or "None").
4. **Testing**
   - **Automated checks** — one line, `` **Environment:** <runner> · **Commit:** `<short SHA>` · **Passed:** <passed>/<total> ``, then a table with columns Check, Result (✅ Pass, ❌ Fail, ⏭️ Skipped) and Notes. Spell out anything failed or skipped in its Notes cell, one line each; leave raw logs out. Every PR includes a check that the version matches `CHANGELOG.md` and **Current version** in this file and is the next version after `master`'s that no other open, non-draft PR already uses; on a draft that check is ⏭️ Skipped (Draft PRs, below). When a new commit is tested, replace the line and the table in place so they always show the latest run; earlier runs stay in the description's edit history.
   - **Not verified** — what the tests couldn't cover (real devices or browsers, real data, external services).
   - **How to reproduce the bug** — bug fixes only: numbered steps, one action each, from a known state on the base branch (`master`, or the PR or version where the bug shows up), ending with **What goes wrong** and **What should happen**. Name the conditions it needs (language, level, phone width, a particular sample) and say if it doesn't happen every time.
   - **Manual QA steps** — numbered steps, each one action plus **what you should see**, written for @gitluis to follow when reviewing before merging. Start with a **Setup** line: which branch to check out, how to open the app (`python3 -m http.server 8000` in the repo folder, then http://localhost:8000, in a private window so earlier data doesn't interfere) and which data to load. Cover the main change first, then persistence (reload, Clear everything), then regressions. Name what to click by its on-screen label, use sample figures where they help, and cover Simple and Detailed, both languages and a phone-width check where the change touches them. For a bug fix, repeat the reproduction steps on the PR's branch and show the result is now correct. For a docs-only PR, list what to read and what to check in it instead. Anything odd @gitluis finds while following them is fixed in a later PR unless it blocks the merge.
5. **Checklist before merge** — always last: the reviewer's checklist for @gitluis. Claude may tick an item only when it can test it and the test passes, adding how it checked; an item that fails or can't be tested stays unticked for @gitluis (Approval before merging, below).

When a new commit changes the steps or results, edit those sections in place.

**Opening a PR:** create it only after @gitluis has said to (drafts included), with the test results already in the description. **Every new PR is opened as a draft, no exceptions,** unless @gitluis explicitly says to open it ready for review; it carries the `X.Y.Z` placeholders in `CHANGELOG.md` and `index.html`, `vX.Y.Z` as its **Suggested version** and no version in its title (Draft PRs, below) until he says it's ready. Typing `/draft-pr` (Skills, below) is his go for one draft.

### Draft PRs — no version until ready for review

- **Every new PR starts as a draft** unless @gitluis explicitly says otherwise. A request to "create a PR" means a draft.
- **A draft PR has no version.** Its title is the short title alone, with no version or placeholder, and its **Suggested version** in the Summary is `vX.Y.Z`, written literally. On its branch, the `CHANGELOG.md` heading is `## [X.Y.Z] — YYYY-MM-DD` and the version in `index.html` is `X.Y.Z`. **Current version** in this file and the version in `README.md` stay at `master`'s.
- **When it is marked ready for review** (only when @gitluis says so), the version is picked per §9: the next version after `master`'s at that moment, skipping any number another open, non-draft PR already uses. In a new commit on the PR, replace every `X.Y.Z` above, set the `CHANGELOG.md` heading's date to that day, and update every spot listed in §9, then put the version at the start of the PR title (`vX.Y.Z: Short title`) and update the **Suggested version** in the description to match. The automated checks then include the version check like any other PR.
- **Draft automated checks** mark the version check ⏭️ Skipped, with "Draft: no version yet" in its Notes cell.

### Independent PRs — no stacking without permission

- **Every new PR is independent.** Branch from the latest `master` and target `master`. Never base a new PR on another open PR's branch.
- **When a change needs code from an unmerged PR, wait for that PR to merge,** then branch from the updated `master`. Work can be prepared on a local branch meanwhile, but it is rebased onto `master` before it is pushed and opened.
- **If a change truly can't wait, stop and ask @gitluis first.** Name the PR it depends on and why it can't wait for that merge or be done on its own. Stack only after he confirms, then add the stacked note and the merge order at the top of the PR description. If he confirms in chat, also record it in a PR comment once the PR is open: who approved, the date, his exact words and a link to the session, as for a chat approval to merge (below).
- **Stacks already open when this rule was added (2026-11-03) stay as they are.** Don't rebase, retarget or restructure an existing stack to fit this rule unless @gitluis asks.

### Stacked PRs (only when @gitluis has approved the stack)

- **Branch from the PR it depends on** and set that branch as the new PR's base. Add the stacked note and the merge order at the top of the description (PR layout, above).
- **When an earlier PR in the stack gets new commits,** merge it forward into every later branch so the stack stays consistent.
- **Merge in order.** After a base PR merges, retarget the next PR to `master` if GitHub doesn't do it automatically.

### Syncing with `master` and version numbers

Independent PRs can be merged in any order, so two open PRs may pick the same version number. @gitluis usually approves in a PR comment and merges himself. When GitHub won't merge a PR because it's out of date or conflicts with `master`, he asks Claude to fix it. Claude then:

1. **Merges the latest `master` into the PR's branch** and resolves conflicts. In `CHANGELOG.md`, keep `master`'s entries and put the PR's entry above them.
2. **Checks the PR's version.** If `master` already has that number or a higher one, renumber to the next version after `master`'s that no other open, non-draft PR already uses. Update the CHANGELOG heading and date and every spot listed in §9, in a new commit on the PR, and change the version at the start of the PR title to match. A draft has no version to check: keep its `X.Y.Z` placeholders (the `CHANGELOG.md` heading and `index.html`) and its title without a version, and take `master`'s version in `README.md` and **Current version** (Draft PRs, above).
3. **Comments on the PR** with what changed: the conflicts resolved and, if renumbered, the old and new version.

These new commits need @gitluis's fresh approval before merging (below), unless they were made during a `/review-qa` run without `--no-merge`, whose approval covers them.

### Approval before merging

A PR merges only after @gitluis approves, either **on GitHub** (he merges or comments approval), **in chat**, or **by running `/review-qa` on the PR without `--no-merge`** (below). For a chat or `/review-qa` approval, Claude first posts a PR comment recording who approved, the date, his exact words, and a link to the session. No recorded approval, no merge. New commits after an approval need a fresh approval, except the commits Claude adds during such a `/review-qa` run (syncs, renumbering, review fixes): that run's approval covers them as long as every check passes.

**The checklist** (the description's last section) holds decisions for @gitluis. Claude may tick an item when it can test it and the test passes, adding `Done:` and how it checked. An item whose test fails, or that can't be tested (taste, wording, a real device, the owner's own bills), stays unticked, and Claude holds the merge and asks him.

### Skills: `/draft-pr` and `/review-qa`

Two project skills in `.claude/skills/` carry out this section's rules. Only @gitluis starts them, by typing the command; Claude never runs them on its own. They load in Claude Code sessions in this repository (terminal, desktop or web), but not in a claude.ai Project's cloud thread, which doesn't read a repository's skills.

**`/draft-pr [branch] [short title]`** opens one draft PR from a branch (the current one by default). It stops on `master`, a branch that already has a PR, a stack he hasn't approved, a bundled bug fix or an already-pushed random branch name. Otherwise it brings the branch up to date, sets the draft version placeholders (Draft PRs), runs the automated checks, fills the PR template, opens the draft against `master` with labels, and asks before any milestone.

**`/review-qa [effort] [flags] [--no-merge] <target>`** reviews, tests and merges one ready PR. It takes `/code-review`'s arguments and passes them on: an effort level (`low` through `max`, or `ultra`; `medium` by default), flags such as `--max-findings`, and a target. A PR number, a PR link or a PR's branch is the PR the run works on; a bare number is always a PR number, never a commit. A PR number followed by a commit, range or path narrows the review to that part, while the sync, QA, checklist and merge still cover the whole PR. A target with no open PR is reviewed only, with nothing committed, posted or merged. **`--no-merge`** is its own flag, not passed on: the run does every step but the merge, reports whether the PR is ready, and @gitluis approves and merges himself, so the commits it added need his approval like any others. With a PR, in order:

1. Stop on a PR number or link with no PR behind it, a draft, a closed or merged PR, a stacked PR whose base hasn't merged, or a randomly named branch (except #30, Branch names above).
2. Sync with `master` (above).
3. One `/code-review` round. Claude fixes what this PR's own changes got wrong, lists the rest under **Found issues, not fixed yet**, and replies to and resolves every thread it posted.
4. Update the description and re-run the automated checks.
5. QA every Manual QA step with sample bills only, and post the results in one PR comment. Failures are described in text there; their screenshots stay in the Claude Code session, which the comment links and says so.
6. Tick the checklist (above).
7. Merge with a merge commit titled `<PR title> (#N)`, or hold and say why. With `--no-merge`, report the PR as ready to merge, or what's blocking, and don't merge.
8. Report back in chat, with **Found issues, not fixed yet** as a table of recommendations.

It does one review round; a second only when the fixes added new logic or touched storage, `js/fingerprint.js` or `js/calc.js`.

### GitHub enforcement

This repository (`github.com/gitluis/energiapr`) is **private**, on the owner's **GitHub Pro** plan (since 2026-11-06), which enforces rulesets on private repositories. Owner decision Q10 is **enforced** by the repository ruleset `master` (created by the owner on 2026-11-02, no bypass actors, so it applies to admins too):

- **Pull request required** before merging into `master` — 0 required approvals (the author cannot approve their own PR; chat approvals are recorded as PR comments, see above).
- **Conversation resolution required**: every review thread must be resolved before merging.
- **Force pushes blocked** (non-fast-forward) and **branch deletion blocked**.
- Allowed merge methods: merge, squash, rebase.

Claude does not change repository settings; any change to the ruleset is made by the owner and recorded here.

---

## 1. What Is EnergíaPR

EnergíaPR is a **single-origin, zero-build, vanilla JavaScript dashboard** that reads a household's LUMA (Puerto Rico) electricity bills and explains, for a non-technical person, how much electricity they use, what every charge on the bill is, whether readings were estimated, and whether the fuel charge tracks market prices. It runs entirely in the browser; bills never leave the machine.

The full functional design is in `docs/DESIGN.md`. Read it before touching any view.

---

## 2. Tech Stack

| Layer | Technology | Notes |
|---|---|---|
| Markup + CSS | Vanilla HTML5 / CSS custom properties | `index.html` only |
| JavaScript | Vanilla ES2020+ (global scope, no modules) | `js/*.js` |
| PDF text extraction | pdf.js (pdfjs-dist) 3.11.174 (`build/pdf.min.js` + worker) | jsDelivr, pinned + SRI on both files in `js/pdf-text.js` (the worker is fetched with its hash and run from a blob URL), loaded only when a PDF is chosen. Decided (Q1); no OCR in v1 |
| Charts | Chart.js 4.6.1 (`chart.umd.min.js`) | jsDelivr, pinned + SRI. Rate-period lines and bands, the AC-season band, outlines and labels are small in-repo plugins (`ChartKit` in `js/ui.js`); no annotation plugin |
| Dates | `Intl.DateTimeFormat` + helpers in `js/core.js` | Day.js dropped (owner, 2026-11-03): nothing it adds is needed |
| Fonts | Atkinson Hyperlegible Next + Mono | Self-hosted `fonts/*.woff2` (SIL OFL), never loaded from Google at runtime (§7) |
| Persistence | IndexedDB (`utility_bills_db`) mirrored to `localStorage` | Browser native |
| i18n | `js/i18n/<area>.js` via `t()` / `tHtml()` | A first visit opens in Spanish when the browser's first language is Spanish, in English otherwise (`browserLang()` in `js/core.js`); the choice made in Settings is saved and wins after that. One file per area (`core`, then one per page), each `I18N.add({ en: {…}, es: {…} })`. JavaScript rather than JSON so the app also runs from `file://`, where browsers block `fetch` |

**No build step, no npm, no server.** To be hosted on **GitHub Pages from `master`** once the owner switches Pages on (it isn't yet; GitHub Pro allows Pages from a private repository). That site will be public even though the repository is private, and Pages will serve every file on `master` (docs included), not only the app; that is fine, because bills are loaded in the visitor's browser and never reach the site. Until then the app runs by opening `index.html` locally, which stays a supported fallback afterwards (the pdf.js worker must work on `file://` or fall back to the main thread). Any CDN script added must be pinned and listed in this table.

**No AI features, ever** (owner decision Q12). Do not add an Anthropic/LLM integration.

---

## 3. Project Structure (planned)

```
energiapr/
├── index.html            ← Single entry point: all CSS + HTML shell
├── CLAUDE.md             ← This file
├── CHANGELOG.md          ← Version history (update on every change)
├── README.md
├── LICENSE               ← MIT
├── .gitignore
├── .github/
│   └── pull_request_template.md ← PR description layout (§0)
├── .claude/
│   └── skills/           ← Project skills (§0, Skills)
│       ├── draft-pr/SKILL.md  ← /draft-pr: open a draft PR with the template
│       └── review-qa/SKILL.md ← /review-qa: review, QA and merge one PR
├── docs/
│   ├── DESIGN.md         ← Functional design (what/how), utility-generic
│   ├── VISUAL-DESIGN.md  ← Visual design: tokens, components, charts, Simple/Detailed screen layouts
│   ├── OPEN-QUESTIONS.md ← Owner decisions (dated) + what is still open
│   └── BILL-FORMATS.md   ← Utility profiles (v1: LUMA, formats F1/F2), public tariff rates only
├── fonts/                ← Self-hosted Atkinson Hyperlegible Next + Mono (woff2, OFL licence file)
├── fuel-prices/
│   └── eia-monthly.json  ← EIA monthly fuel series, 36 months (source, series_id, fetched_at)
├── reference/            ← Cited reference numbers (each row has source + date)
│   ├── appliances.json   ← PR appliance table (typical watts, hours)
│   ├── household-kwh.js  ← Benchmark consumption: EIA 2023–24 average per PR home, ≈460 kWh a month (JS so `file://` works)
│   └── heat-rates.json   ← Generation heat-rate and fuel-cost assumptions
├── samples/
│   ├── README.md
│   ├── bills.json        ← All 24 synthetic bills (Oct 2024 → Oct 2026, both formats), one array
│   └── bills/*.json      ← One synthetic bill per month
├── tools/                ← Maintainer scripts (not part of the app)
│   ├── make_samples.py   ← Generates samples/ deterministically
│   ├── check_samples.py  ← Verifies every sample's arithmetic
│   ├── check_calc.js     ← Node: js/calc.js against samples and the figures quoted in the docs
│   ├── check_parser.js   ← Node: js/parser-luma.js against the samples rendered as text (also prints that text)
│   ├── check_fingerprint.js ← Node: js/fingerprint.js (hashing, account keys, intake, duplicates)
│   ├── check_app.py      ← Playwright: every page, both languages, both levels, desktop + phone, import flow (JSON and PDF)
│   └── fetch_fuel_prices.py ← (to write) refreshes fuel-prices/eia-monthly.json from EIA
└── js/
    ├── core.js           ← State, helpers, lsGet/lsSet, formatting, t()/tHtml()/tl()
    ├── i18n/             ← core.js (shell, definitions) + one file per page
    ├── profile-luma.js   ← Facts from the LUMA profile: markers, regulator, channels, printed labels, format dates (no rates)
    ├── pdf-text.js       ← Loads pdf.js on demand (pinned + SRI) and turns a PDF into lines of text per page
    ├── parser-luma.js    ← Lines of text → bill model (§4 of DESIGN.md); pure, runs in Node
    ├── calc.js           ← Pure calculations: tiers, trends, estimation cost, fuel lag
    ├── fingerprint.js    ← Account key, bill and content fingerprints, intake (drops identifying fields)
    ├── db.js             ← IndexedDB layer
    ├── ui.js             ← View registry, header (tabs, More detail switch, phone menu), chart helpers
    ├── views-home.js     ← Home
    ├── views-consumption.js
    ├── views-readings.js
    ├── views-costs.js
    ├── views-fuel.js
    ├── views-consumers.js
    ├── views-settings.js
    ├── views-import.js   ← Review page for bills read from PDFs (#/import, not a tab)
    └── init.js           ← Boot IIFE
```

Script load order (no bundler enforces it): `core → i18n/core → profile → calc → fingerprint → pdf-text → parser → db → ui → [i18n/<page> → views-<page>]… → init`.

**Page slots.** `index.html` has one slot per page for its CSS (between `/* [view-css:<page>] */` and `/* [/view-css:<page>] */`) and one for its scripts (between `<!-- [view:<page>] -->` and `<!-- [/view:<page>] -->`). A page PR writes only between its own markers, so page code never conflicts between page PRs. The CHANGELOG entry and the version lines still conflict between parallel PRs; resolve them when merging `master` forward. The header shows a tab only for pages that exist.

---

## 4. Core rules

- **The bill model** in `docs/DESIGN.md §4` is the single source of truth. Parsed bills are immutable; user corrections go in `State.billOverrides[billId]`.
- **Derived numbers are never stored** — all-in $/kWh, tier splits, trends are computed by `calc.js` from the model on every render.
- **Rates come from the bill**, never from constants in code. The 425-kWh tier boundary, every clause rate, and every clause label are read from the PDF. Unknown `Cláusula …` lines are kept as `code: 'OTHER'`, never dropped. A label may appear twice with different rates (a future prorated period). The bill **format follows the issue date**: the Jul 2026 switchover billed the whole period at new rates.
- **Rates change over time** (Jul 2026: F1 → F2, see `docs/BILL-FORMATS.md`). Group bills into **rate periods** by identical customer charge + base rates; compute rate-dependent averages per period; mark period boundaries on every time chart.
- **This period's charges ≠ total owed.** Costs and averages use *Cargos corrientes* only; carried balances are shown separately and never enter averages.
- **Reading type** comes from the page-3 meter marker (`L` actual, `E` estimated, anything else `unknown`). Page 4 encodes it by colour only, so do not infer it from text there. "Ajustado" is not a reading type: it is a cancelled-and-rebilled period (`adjustments[]`), whose rebilled figures **replace** the original bill and are never added to it.
- **Arithmetic must reconcile.** Σ line items = current charges (±$0.01). A bill that does not reconcile is saved with `warnings[]` and flagged in the UI; it is never silently "fixed".
- **Every visible string goes through `t()`.** No hard-coded English or Spanish in views.
- **Simple first, Detailed on request** (Q18). Every view renders in two levels from the same data, following `docs/VISUAL-DESIGN.md` §2 and §8. **Simple** (the default) shows key numbers, one chart and short notes. **Detailed** shows the same sections in the same order with plain-language sentences, comparisons and method notes. The level is one app-wide setting: `lsGet/lsSet('detailLevel')`, `'simple' | 'detailed'`, reset by Clear everything. The user sees it as an on/off switch labelled **More detail**; "Simple" and "Detailed" are internal names only. Jargon (kWh, rider, FCA) is defined in the definitions panel (book icon in the header); Detailed copy may also explain it inline.
- **Nothing leaves the browser.** No fetch at runtime except loading the app's own files. Fuel prices are committed to `fuel-prices/` and cited reference numbers to `reference/`; fuel prices are refreshed by a maintainer script, reference numbers by hand.
- **Privacy by default** (Q24, replacing Q14). Nothing that identifies the customer is stored: no name, address, account number (whole or in part), meter number or source file name. **Every bill enters through `Fingerprint.intake`** (`UI.intake` / `UI.seal`), which keeps only whitelisted account and meter fields; a parser hands over `account.number` once and never stores it itself. The account is told apart by an **account key** (salted PBKDF2 of the full number). The key is a pseudonym, not anonymous data: don't call it anonymous in copy or docs, and keep it, the salt and the fingerprints out of exports.
- **Duplicates by fingerprint** (`docs/DESIGN.md` §3.3). Same bill fingerprint and same content → skip. Same bill, different content → ask before replacing. Never put amounts in the bill fingerprint.
- **One account per workspace** (Q7); bills with a different account key are turned away. Sample bills never mix with the user's own.

---

## 5. Coding standards

- Template literals for HTML; `escapeHtml()` on any string that came from a PDF or the user; `escapeAttr()` in attributes.
- Wire events after DOM insertion; prefer `data-*` + `addEventListener` over inline handlers.
- `$()`/`$$()` helpers, never `document.getElementById`.
- Charts always inside `setTimeout(…, 0)` after the view renders; destroy on re-render.
- `lsSet`/`lsGet` for persistence; never `localStorage` directly.
- No `async/await` inside `registerView` callbacks; async work (pdf.js, IndexedDB) lives in handlers.
- No `eval`, no `new Function`, no CSS files (CSS lives in `index.html`), no hard-coded colors: use the CSS variables listed in `docs/VISUAL-DESIGN.md` §5.1.

---

## 6. Naming conventions

- Views: `views-<tab>.js`, view ids `home | consumption | readings | costs | fuel | consumers | settings | import` (the last two are not tabs).
- Clause codes: `FCA, PPCA, CILTA, SUBA_HH, SUBA_NHH, EE, PENSIONES, PROVISIONAL, OTHER` (open enum).
- Bill ids: `bill_<period start YYYY-MM-DD>` (what views and `adjustments[].replacesBillId` refer to). Whether two records are the same bill is decided by `fingerprint.id`, not by this id.
- Storage names are **generic, never the app's name**, so a rename never strands saved data: IndexedDB `utility_bills_db`, localStorage keys `utility-bills.<key>` (via `lsGet`/`lsSet`), export files `utility-bills-export-<YYYY-MM-DD>.json` with `format: 'utility-bills'`. They stay specific enough not to collide with other apps on the same origin (GitHub Pages serves every `gitluis.github.io` project from one origin).
- i18n keys: `tab.home.title`, `clause.FCA.name`, `clause.FCA.meaning`, `flag.estimated`; per-level copy `home.simple.*` / `home.detailed.*`; definitions `def.<id>.term` / `def.<id>.text`.

---

## 7. What NOT to do

- No npm, bundler, build step, ES modules, TypeScript, framework.
- No runtime network calls (keeps the privacy promise and offline use).
- No real bills, real names, account numbers or addresses in the repo — real bills stay outside the repo, `*.pdf` is git-ignored as a safety net, and `samples/` is synthetic only.
- **No figures from a real bill, anywhere** — not in docs, code comments, samples, commit messages, PR descriptions or PR comments. That means no consumption, amounts, all-in $/kWh, billing periods or dates, meter readings, and no saying which months a real bill was estimated. Quote only published tariff rates; worked examples use illustrative round numbers. The repository is private, but once GitHub Pages is switched on every file on `master` is published on the public site, git history is permanent, and the repository may be shared or made public later, so treat every commit as public: a slip means rewriting history.
- No AI/LLM features.
- No hard-coded rates, tiers or clause lists in code.
- No numbers in `reference/*` or in explainer copy without a cited source and date.
- No new place that stores data without updating the "Clear everything" path in Settings.

---

## 8. Testing

Run before every PR:

```
python3 tools/check_samples.py   # sample arithmetic
node tools/check_calc.js         # calculations vs samples and the figures quoted in the docs
node tools/check_parser.js       # parser vs the samples rendered as text (layout per docs/BILL-FORMATS.md)
node tools/check_fingerprint.js  # hashing, account keys, what intake drops, duplicates
python3 tools/check_app.py       # headless browser; --chrome PATH, --chartjs PATH and --pdfjs DIR for offline runs, --shots DIR
```

Headless browser checks (Playwright, run by the maintainer — not a repo dependency) against `samples/`:
- load all 24 samples → every view renders without console errors;
- totals on Home match `samples/bills.json`;
- `tools/check_samples.py` passes (arithmetic);
- the import flow: a bill added twice, a changed bill (keep and replace), a second account, nothing identifying in storage or exports, bills saved by an earlier version;
- parser: `tools/check_parser.js` proves the parser is self-consistent on the samples rendered as text, and `check_app.py` pushes a throwaway text PDF through the whole flow; neither proves the layout. That is done by the owner against his own bills locally (no synthetic PDFs, Q2). Every format in `docs/BILL-FORMATS.md` must parse and reconcile to the cent; report pass/fail per format without committing the bills or quoting any figure from them (§7).

---

## 9. Changelog discipline

**Every change gets a new version number and its own `CHANGELOG.md` entry — documentation, minor changes, bug fixes, major changes and new features alike. No exceptions.** Entries follow Keep a Changelog format:

```markdown
## [X.Y.Z] — YYYY-MM-DD

### Category (View affected, "Docs", or "Technical")
- **Feature name** — what changed and why, referencing affected files.
```

Versions are `vX.Y.Z`. Pick the bump from the biggest change in the PR:

- **Patch (Z)** — bug fixes, documentation and other minor changes, including refactors that touch less than 70% of the code. Example: v0.4.0 → v0.4.1.
- **Minor (Y)** — new features, or a change to how the app stores data in the browser that migrates or clears data already saved. Resets Z. Example: v0.4.2 → v0.5.0.
- **Major (X)** — major changes: a refactor of at least 70% of the code, a redesign, or a shift in the app's idea. Resets Y and Z. Example: v1.4.2 → v2.0.0.

The 70% counts only the app's own code, `index.html` and `js/`: the lines the PR changes or deletes there, divided by the lines those files have on `master`. The first number is the sum of the second column of `git diff --numstat origin/master...HEAD -- index.html js/`, run right after `git fetch origin master` so it compares against the current `master`, not a stale local copy. Git counts an edited line as one deletion plus one addition, so this never goes over 100%, and new lines alone don't count. Docs, samples, `reference/`, `fuel-prices/` and `tools/` don't count.

**Before 1.0.0:** 1.0.0 is reserved for the first usable release (Q11). Until then, a major change bumps the minor version instead. Example: v0.6.3 → v0.7.0.

A PR picks its number when it's opened, or when it is marked ready for review if it was opened as a draft (§0, Draft PRs); if `master` takes that number first, the PR is renumbered when it's synced (§0). On every bump update: `CHANGELOG.md`, the version in `index.html` (once it exists), `README.md`, and **Current version** at the top of this file.
