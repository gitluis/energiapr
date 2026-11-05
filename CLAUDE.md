# CLAUDE.md — EnergíaPR Architect Context

> Read this file at the start of every session. It says what this project is, how it is built, and the rules for any change. Functional design lives in `docs/DESIGN.md`; visual design (tokens, components, screen layouts) in `docs/VISUAL-DESIGN.md`; utility profiles (bill layouts, labels, public rates) in `docs/BILL-FORMATS.md`; decisions (and anything still open) in `docs/OPEN-QUESTIONS.md`.

**Current version:** v0.1.10 — design and scaffold only. **No application code exists yet.**

---

## 0. Workflow — Branches, Pull Requests and Approvals (read first)

Nothing reaches `master` except through a reviewed pull request. This is the owner's (Luis's) standing rule.

### One branch and one PR per change

- **New features, bug fixes and major feature changes each get their own branch and PR.** Don't bundle a bug fix into a feature PR.
- **Minor changes may be grouped** into one branch/PR — typos, doc wording, small refactors, version/changelog housekeeping.
- **Revisions requested in review go on that PR's own branch**, not into a new PR.
- **Never commit directly to `master`.** Never force-push a branch with an open PR.
- **Branch names:** short, kebab-case, describing the change: `feat-pdf-import`, `fix-tier-split-rounding`, `docs-fuel-sources`.

### What every PR includes

- `CHANGELOG.md` entry and version bump per §9: the next version after `master`'s at the time the PR is opened.
- **Title** in the form `vX.Y.Z: Short title` — the PR's version first, then a colon and a plain-language title (e.g. `v0.4.0: Home page`). The version appears only at the start; stacking and dependency notes go at the top of the description, not in the title.
- A description in the layout under **PR layout** below, including the automated check results.
- Tests run before opening (headless browser checks against `samples/`, §8). Report honestly, including what was not verified.
- **Labels** from the repo's existing set, added when the PR is opened (no need to ask).
- **Milestone**: consider whether the PR fits an open milestone; **ask the owner before assigning one**.

### PR layout

The description explains why the change exists, what caused it and what changed. Reproduction steps, check results and manual QA steps are collapsed so they stay out of the way. This applies to every PR, **drafts included**.

**Two kinds of testing, kept apart:**

- **Automated checks** — what Claude verified by script before opening the PR: headless-browser checks against `samples/` (§8). Reported in a collapsed section whose title is the status line.
- **Manual QA steps** — what only a person in a real browser can confirm: clicking through the change, reading the wording, both languages, phone width. Written as steps for the reviewer to follow before merging.

**Not verified** lists the gap between the two: what the automated checks couldn't cover and manual QA should look at.

**Description, in this order:**

1. **Summary** — what the PR does, in a few lines.
2. **Cause** — bug fixes only.
3. **What changed** — files and behavior.
4. **Other context** — trade-offs, related findings not fixed, notes for reviewers.
5. **Not verified** — what the automated checks couldn't cover (real devices or browsers, real data, external services).
6. **Automated checks** (collapsed): the section's title is the status line, so the pass count shows without expanding it:
   `Automated checks: <passed>/<total> passed · <code><short SHA></code> · <environment> · <date>`
   Use `<code>` for the SHA, not backticks: Markdown doesn't render inside `<summary>`.
   Inside: a table with one row per check, and long logs in a nested collapsed block below it (format below).
7. **How to reproduce the bug** (bug fixes only, collapsed): numbered steps, one action each, from a known state on the base branch (`master`, or the PR or version where the bug shows up), ending with **what goes wrong** and what should happen instead. Name the conditions it needs (language, level, phone width, a particular sample) and say if it doesn't happen every time.
8. **Manual QA steps** (collapsed): numbered steps, each one action plus **what you should see**, for the reviewer to follow before merging. Cover the main change first, then persistence (reload, Clear everything), then regressions. Start from setup: which branch to check out, how to open the app (`python3 -m http.server 8000` in the repo folder, then http://localhost:8000, in a private window so earlier data doesn't interfere) and which data to load. Name what to click by its on-screen label, use sample figures where they help, and cover Simple and Detailed, both languages and a phone-width check where the change touches them. For a bug fix, repeat the reproduction steps on the PR's branch and show the result is now correct. For a docs-only PR, list what to read and what to check in it instead. Anything odd found while following them is fixed in a later PR unless it blocks the merge.
9. **Please check before merging** — always last, right after the manual QA steps: the reviewer's checklist of decisions only Luis can make.

GitHub only renders the Markdown inside if there's a blank line after `</summary>` and before `</details>`:

```html
<details><summary><b>Manual QA steps</b></summary>

1. ...

</details>
```

When a new commit changes the steps, edit the section in place.

**Automated check results** stay in the description, inside the collapsed **Automated checks** section:

- A table with one row per check. Every failed or skipped check gets a reason in **Notes**.
- Long logs go in a nested collapsed block below the table.
- The section always shows the latest run. After a new commit, re-run the checks and replace the section in place, updating the SHA and date in its title. GitHub's edit history on the description keeps earlier runs.

```html
<details><summary><b>Automated checks: 3/4 passed · <code>abc1234</code> · headless Chromium · 2026-11-04</b></summary>

| # | Check | Area | Result | Notes |
|---|---|---|---|---|
| 1 | Sample loads and totals match | Import | ✅ Pass | |
| 2 | Spanish labels on every chart | Language | ✅ Pass | |
| 3 | Layout at 375px width | Phone | ❌ Fail | Legend overlaps the axis |
| 4 | PDF import | Import | ⏭️ Skipped | No PDF sample yet |

<details><summary>Logs</summary>

...

</details>

</details>
```

**Opening a PR:**

1. Run the automated checks and fill in the **Automated checks** section.
2. Create the PR — only after Luis has said to (drafts included).

### Independent PRs — no stacking without permission

- **Every new PR is independent.** Branch from the latest `master` and target `master`. Never base a new PR on another open PR's branch.
- **When a change needs code from an unmerged PR, wait for that PR to merge,** then branch from the updated `master`. Work can be prepared on a local branch meanwhile, but it is rebased onto `master` before it is pushed and opened.
- **If a change truly can't wait, stop and ask Luis first.** Name the PR it depends on and why it can't wait for that merge or be done on its own. Stack only after he confirms, and note his confirmation at the top of the PR description.
- **Stacks already open when this rule was added (2026-11-03) stay as they are.** Don't rebase, retarget or restructure an existing stack to fit this rule unless Luis asks.

### Stacked PRs (only when Luis has approved the stack)

- **Branch from the PR it depends on** and set that branch as the new PR's base. Say so at the top of the description.
- **When an earlier PR in the stack gets new commits,** merge it forward into every later branch so the stack stays consistent.
- **Merge in order.** After a base PR merges, retarget the next PR to `master` if GitHub doesn't do it automatically.

### Syncing with `master` and version numbers

Independent PRs can be merged in any order, so two open PRs may pick the same version number. Luis usually approves in a PR comment and merges himself. When GitHub won't merge a PR because it's out of date or conflicts with `master`, he asks Claude to fix it. Claude then:

1. **Merges the latest `master` into the PR's branch** and resolves conflicts. In `CHANGELOG.md`, keep `master`'s entries and put the PR's entry above them.
2. **Checks the PR's version.** If `master` already has that number or a higher one, renumber to the next version after `master`'s. Update the CHANGELOG heading and date and every spot listed in §9, in a new commit on the PR, and change the version at the start of the PR title to match.
3. **Comments on the PR** with what changed: the conflicts resolved and, if renumbered, the old and new version.

These new commits need Luis's fresh approval before merging (below).

### Approval before merging

A PR merges only after Luis approves, either **on GitHub** (he merges or comments approval) or **in chat** — in which case Claude first posts a PR comment recording who approved, the date, his exact words, and a link to the session. No recorded approval, no merge. New commits after an approval need a fresh approval.

### GitHub enforcement

This repository (`github.com/gitluis/energiapr`) is **public**, so protection is available on GitHub Free. Owner decision Q10 is **enforced** by the repository ruleset `master` (created by the owner on 2026-11-02, no bypass actors, so it applies to admins too):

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

## 2. Tech Stack (planned)

| Layer | Technology | Notes |
|---|---|---|
| Markup + CSS | Vanilla HTML5 / CSS custom properties | `index.html` only |
| JavaScript | Vanilla ES2020+ (global scope, no modules) | `js/*.js` |
| PDF text extraction | pdf.js (pdfjs-dist) | CDN, version pinned + SRI. Decided (Q1); no OCR in v1 |
| Charts | Chart.js | CDN, pinned |
| Dates | Day.js | CDN, pinned |
| Fonts | Atkinson Hyperlegible Next + Mono | Self-hosted `fonts/*.woff2` (SIL OFL), never loaded from Google at runtime (§7) |
| Persistence | IndexedDB (`energiapr_db`) mirrored to `localStorage` | Browser native |
| i18n | `js/i18n/en.json`, `js/i18n/es.json` via `t()` | English default |

**No build step, no npm, no server.** Hosted on **GitHub Pages from `master`**; opening `index.html` locally is a supported fallback (the pdf.js worker must work on `file://` or fall back to the main thread). Any CDN script added must be pinned and listed in this table.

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
│   ├── household-kwh.json ← Typical PR household monthly kWh
│   └── heat-rates.json   ← Generation heat-rate and fuel-cost assumptions
├── samples/
│   ├── README.md
│   ├── bills.json        ← All 24 synthetic bills (Oct 2024 → Oct 2026, both formats), one array
│   └── bills/*.json      ← One synthetic bill per month
├── tools/                ← Maintainer scripts (Python, not part of the app)
│   ├── make_samples.py   ← Generates samples/ deterministically
│   ├── check_samples.py  ← Verifies every sample's arithmetic
│   └── fetch_fuel_prices.py ← (to write) refreshes fuel-prices/eia-monthly.json from EIA
└── js/
    ├── core.js           ← State, helpers, lsGet/lsSet, formatting, t()
    ├── parser-luma.js    ← pdf.js text → bill model (§4 of DESIGN.md)
    ├── calc.js           ← Pure calculations: tiers, trends, estimation cost, fuel lag
    ├── db.js             ← IndexedDB layer
    ├── ui.js             ← View registry, tabs, chart helpers, language toggle
    ├── views-home.js     ← Home
    ├── views-consumption.js
    ├── views-readings.js
    ├── views-costs.js
    ├── views-fuel.js
    ├── views-consumers.js
    ├── views-settings.js
    └── init.js           ← Boot IIFE
```

Script load order (no bundler enforces it): `core → calc → parser-luma → db → ui → views-* → init`.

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
- **Simple first, Detailed on request** (Q18). Every view renders in two levels from the same data, following `docs/VISUAL-DESIGN.md` §2 and §8. **Simple** (the default) shows key numbers, one chart and short notes. **Detailed** shows the same sections in the same order with plain-language sentences, comparisons and method notes. The level is one app-wide setting: `lsGet/lsSet('detailLevel')`, `'simple' | 'detailed'`, reset by Clear everything. Jargon (kWh, rider, FCA) is defined in the **?** definitions panel; Detailed copy may also explain it inline.
- **Nothing leaves the browser.** No fetch at runtime except loading the app's own files. Fuel prices are committed to `fuel-prices/` and cited reference numbers to `reference/`; fuel prices are refreshed by a maintainer script, reference numbers by hand.
- **Privacy by default** (Q14). Store account last-4 and a hash of the service address; discard the customer name, full account number and address at parse time.
- **One account per workspace** (Q7); warn when a second account number appears.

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

- Views: `views-<tab>.js`, view ids `home | consumption | readings | costs | fuel | consumers | settings`.
- Clause codes: `FCA, PPCA, CILTA, SUBA_HH, SUBA_NHH, EE, PENSIONES, PROVISIONAL, OTHER` (open enum).
- Bill ids: `bill_<period start YYYY-MM-DD>`.
- i18n keys: `tab.home.title`, `clause.FCA.name`, `clause.FCA.meaning`, `flag.estimated`; per-level copy `home.simple.*` / `home.detailed.*`; definitions `def.<id>.term` / `def.<id>.text`.

---

## 7. What NOT to do

- No npm, bundler, build step, ES modules, TypeScript, framework.
- No runtime network calls (keeps the privacy promise and offline use).
- No real bills, real names, account numbers or addresses in the repo — real bills stay outside the repo, `*.pdf` is git-ignored as a safety net, and `samples/` is synthetic only.
- **No figures from a real bill, anywhere** — not in docs, code comments, samples, commit messages, PR descriptions or PR comments. That means no consumption, amounts, all-in $/kWh, billing periods or dates, meter readings, and no saying which months a real bill was estimated. Quote only published tariff rates; worked examples use illustrative round numbers. The repo is public and git history is permanent, so a slip means rewriting history.
- No AI/LLM features.
- No hard-coded rates, tiers or clause lists in code.
- No numbers in `reference/*.json` or in explainer copy without a cited source and date.
- No new place that stores data without updating the "Clear everything" path in Settings.

---

## 8. Testing

Headless browser checks (Playwright or Puppeteer, run by the maintainer — not a repo dependency) against `samples/`:
- load all 24 samples → every view renders without console errors;
- totals on Home match `samples/bills.json`;
- `tools/check_samples.py` passes (arithmetic);
- parser: run by the owner against his own bills locally (no synthetic PDFs, Q2). Every format in `docs/BILL-FORMATS.md` must parse and reconcile to the cent; report pass/fail per format without committing the bills or quoting any figure from them (§7).

---

## 9. Changelog discipline

**Every change gets a new version number and its own `CHANGELOG.md` entry — documentation, minor changes, bug fixes, major changes and new features alike. No exceptions.** Entries follow Keep a Changelog format:

```markdown
## [X.Y.Z] — YYYY-MM-DD

### Category (View affected, "Docs", or "Technical")
- **Feature name** — what changed and why, referencing affected files.
```

Bump the **patch** version for bug fixes, documentation and other minor changes, the **minor** version for new features, and the **major** version for architectural changes. A PR picks its number when it's opened; if `master` takes that number first, the PR is renumbered when it's synced (§0). On every bump update: `CHANGELOG.md`, the version in `index.html` (once it exists), `README.md`, and **Current version** at the top of this file.
