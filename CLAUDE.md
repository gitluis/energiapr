# CLAUDE.md — EnergíaPR Architect Context

> Read this file at the start of every session. It says what this project is, how it is built, and the rules for any change. Functional design lives in `docs/DESIGN.md`; visual design (tokens, components, screen layouts) in `docs/VISUAL-DESIGN.md`; utility profiles (bill layouts, labels, public rates) in `docs/BILL-FORMATS.md`; decisions (and anything still open) in `docs/OPEN-QUESTIONS.md`.

**Current version:** v0.2.0 — foundation: app shell, data layer, calculations, Simple/Detailed and the definitions panel. **The pages (Settings, Home, Consumption, Readings) land next, one independent PR each.**

---

## 0. Workflow — Branches, Pull Requests and Approvals (read first)

Nothing reaches `master` except through a reviewed pull request. This is the owner's (Luis's) standing rule, carried over from FinLens.

### One branch and one PR per change

- **New features, bug fixes and major feature changes each get their own branch and PR.** Don't bundle a bug fix into a feature PR.
- **Minor changes may be grouped** into one branch/PR — typos, doc wording, small refactors, version/changelog housekeeping.
- **Revisions requested in review go on that PR's own branch**, not into a new PR.
- **Never commit directly to `master`.** Never force-push a branch with an open PR.
- **Branch names:** short, kebab-case, describing the change: `feat-pdf-import`, `fix-tier-split-rounding`, `docs-fuel-sources`.

### What every PR includes

- `CHANGELOG.md` entry and version bump per §9.
- A description: summary, cause (for bugs), what changed, how it was tested, and a "please check before merging" list.
- Tests run before opening (headless browser checks against `samples/`). Report honestly, including what was not verified.

### Stacked PRs

- A change that depends on an unmerged PR branches from that PR's branch and uses it as base; say so at the top of the description.
- When an earlier PR gets new commits, merge it forward into every later branch. Merge in order; retarget to `master` after the base merges.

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

## 2. Tech Stack

| Layer | Technology | Notes |
|---|---|---|
| Markup + CSS | Vanilla HTML5 / CSS custom properties | `index.html` only |
| JavaScript | Vanilla ES2020+ (global scope, no modules) | `js/*.js` |
| PDF text extraction | pdf.js (pdfjs-dist) | CDN, version pinned + SRI. Decided (Q1); no OCR in v1 |
| Charts | Chart.js 4.6.1 (`chart.umd.min.js`) | jsDelivr, pinned + SRI. Rate-period lines and bands, the AC-season band, outlines and labels are small in-repo plugins (`ChartKit` in `js/ui.js`); no annotation plugin |
| Dates | `Intl.DateTimeFormat` + helpers in `js/core.js` | Day.js dropped (owner, 2026-11-03): nothing it adds is needed |
| Fonts | Atkinson Hyperlegible Next + Mono | Self-hosted `fonts/*.woff2` (SIL OFL), never loaded from Google at runtime (§7) |
| Persistence | IndexedDB (`energiapr_db`) mirrored to `localStorage` | Browser native |
| i18n | `js/i18n/<area>.js` via `t()` / `tHtml()` | English default. One file per area (`core`, then one per page), each `I18N.add({ en: {…}, es: {…} })`. JavaScript rather than JSON so the app also runs from `file://`, where browsers block `fetch` |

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
├── tools/                ← Maintainer scripts (not part of the app)
│   ├── make_samples.py   ← Generates samples/ deterministically
│   ├── check_samples.py  ← Verifies every sample's arithmetic
│   ├── check_calc.js     ← Node: js/calc.js against samples and the figures quoted in the docs
│   ├── check_app.py      ← Playwright: every page, both languages, both levels, desktop + phone
│   └── fetch_fuel_prices.py ← (to write) refreshes fuel-prices/eia-monthly.json from EIA
└── js/
    ├── core.js           ← State, helpers, lsGet/lsSet, formatting, t()/tHtml()/tl()
    ├── i18n/             ← core.js (shell, definitions) + one file per page
    ├── profile-luma.js   ← Display facts from the LUMA profile: markers, regulator, channels (no rates)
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

Script load order (no bundler enforces it): `core → i18n/core → profile → calc → (parser) → db → ui → [i18n/<page> → views-<page>]… → init`.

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
- **Simple first, Detailed on request** (Q18). Every view renders in two levels from the same data, following `docs/VISUAL-DESIGN.md` §2 and §8. **Simple** (the default) shows key numbers, one chart and short notes. **Detailed** shows the same sections in the same order with plain-language sentences, comparisons and method notes. The level is one app-wide setting: `lsGet/lsSet('detailLevel')`, `'simple' | 'detailed'`, reset by Clear everything. Jargon (kWh, rider, FCA) is defined in the **?** definitions panel; Detailed copy may also explain it inline.
- **Nothing leaves the browser.** No fetch at runtime except loading the app's own files. Fuel prices are committed to `fuel-prices/` and cited reference numbers to `reference/`; fuel prices are refreshed by a maintainer script, reference numbers by hand.
- **Privacy by default** (Q14). Store account last-4 and a hash of the service address; discard the customer name, full account number and address at parse time.
- **One account per workspace** (Q7); warn when a second account number appears.

---

## 5. Coding standards (same as FinLens)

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

Run before every PR:

```
python3 tools/check_samples.py   # sample arithmetic
node tools/check_calc.js         # calculations vs samples and the figures quoted in the docs
python3 tools/check_app.py       # headless browser; --chrome PATH, --chartjs PATH for offline runs, --shots DIR
```

Headless browser checks (Playwright, run by the maintainer — not a repo dependency) against `samples/`:
- load all 24 samples → every view renders without console errors;
- totals on Home match `samples/bills.json`;
- `tools/check_samples.py` passes (arithmetic);
- parser: run by the owner against his own bills locally (no synthetic PDFs, Q2). Every format in `docs/BILL-FORMATS.md` must parse and reconcile to the cent; report pass/fail per format without committing the bills or quoting any figure from them (§7).

---

## 9. Changelog discipline

Every change gets an entry in `CHANGELOG.md` (Keep a Changelog format):

```markdown
## [X.Y.Z] — YYYY-MM-DD

### Category (View affected, "Docs", or "Technical")
- **Feature name** — what changed and why, referencing affected files.
```

Patch for fixes, minor for features, major for architecture. On every bump update: `CHANGELOG.md`, the version in `index.html` (once it exists), `README.md`, and **Current version** at the top of this file.
