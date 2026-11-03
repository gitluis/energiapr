# EnergíaPR Changelog

All notable changes to EnergíaPR are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

---

## [0.6.0] — 2026-11-03

### Readings
- **Readings page** (`js/views-readings.js`, `js/i18n/readings.js`, Readings CSS slot in `index.html`), following `docs/VISUAL-DESIGN.md` §8.3 and `docs/DESIGN.md` §5.3, in Simple and Detailed:
  - **Stat tiles**: estimated readings (N of M), what estimates cost, bills corrected, and the latest reading. The latest-reading tile turns warn with "send a reading before <due date>" when the latest bill is estimated. Detailed: the same facts as sentences, plus an ok or warn line on the latest reading.
  - **Timeline**: one cell per bill with its kWh a day. Actual cells are plain; estimated cells are hatched; corrected bills get a dashed violet outline and a label. A curved "caught up" arrow joins each estimate to the next real reading. Cells flex to the card's width and scroll sideways on phones; arrows are placed from the measured cells and redrawn on resize.
  - **What happened**:
    - One card per estimate → catch-up pair, with mini bars (estimate hatched, catch-up solid, a dashed "usual" marker = mean of the 6 bills before), a "×N usual" chip and a cost chip. The cost uses the single even-daily-split method (`docs/DESIGN.md` §6): $0.00 and $2.42 in the samples.
    - One card per corrected bill: old → new amount, what changed (rate by rate) and the credit or extra charge. The reason is shown as printed, in the bill's language.
    - Detailed adds the story, why the cost arose (a pricier step vs higher rates on the later bill) and a method note.
    - An estimated latest bill that hasn't caught up yet is noted as pending.
  - **If a bill looks wrong**: send a reading (Mi LUMA, phone), object before the due date (Ley 57-2014), outside help (NEPR, OIPC). Everything comes from `js/profile-luma.js`, with full wording in Detailed.
  - **Show all readings**: every bill with its reading chip, including the printed marker letter, days, kWh, kWh a day and a note (caught up in…, catch-up after…, corrected on…).

## [0.2.0] — 2026-11-03

### Technical
- **App foundation** (`index.html`, `js/`): everything the pages share, so each page can land as its own independent PR.
  - **Shell** (`index.html`): every colour, type and shape token from `docs/VISUAL-DESIGN.md` §5 as CSS variables (light only, Q19); header with logo, tabs, **Simple | Detailed** switch, **?** button, language toggle and Settings gear; sample banner; footer with version and privacy line. One marked CSS slot and one script slot per page.
  - **Self-hosted fonts** (`fonts/`): Atkinson Hyperlegible Next and Mono, latin subset, variable weight, with their OFL licences. Taken from the Fontsource packages (v5.3.0); nothing is loaded from Google.
  - **Charts**: Chart.js 4.6.1 from jsDelivr, pinned with SRI. In-repo plugins (`ChartKit`) draw the rate-period line and band, column bands (AC season), dashed corrected outlines, end-of-line labels, bar values and a reference line. Also: the estimated hatch pattern and month ticks with the year under each January.
  - **Components** (`js/ui.js`): stat tile, chip, flag, chart card with legend, expander, table, status chip, toast, empty state.
  - **Definitions panel**: the 17 terms of `docs/VISUAL-DESIGN.md` §3 in both languages, with the reading markers and the regulator and consumer advocate taken from the profile (`js/profile-luma.js`). Closes with × or Esc.
  - **i18n** (`js/core.js`, `js/i18n/core.js`): `t()`, `tHtml()` (escapes, then `**bold**`), `tl()` for per-level copy, plurals via `Intl.PluralRules`, missing keys recorded for the checks. English default; the choice is persisted.
  - **Data in**: "Try with sample bills" and JSON import (a bill array or an EnergíaPR export). Imports are checked for shape, reconciled to the cent (mismatches are recorded as `warnings`, never fixed), replace the samples, dedupe by bill id, and refuse a second account number (Q7).
  - **Storage** (`js/db.js`): IndexedDB `energiapr_db` with a `localStorage` mirror; `DB.clearAll()` wipes both, for Settings → Clear everything.
  - **Calculations** (`js/calc.js`, pure, runs in Node):
    - corrected bills replace the original (never added);
    - rate periods and the tier threshold, both read from the bills;
    - pricing at a bill's own rates;
    - rate-change % with and without fuel and purchased power;
    - every estimate → catch-up pair, with its factor and estimation cost;
    - smoothed kWh a day, trend, KPIs, seasonality, year over year and tier split per rate period;
    - fuel share, gaps, comparisons with a fallback to the bill's printed ones, and total owed.
- **Checks** (`tools/`):
  - `check_calc.js` (Node) tests the calculations against the samples and every sample figure the docs quote: +4.8% / +0.3%, 1.75× / 1.36×, $0.00 / $2.42, 0.62¢ ≈ $5.47 a month, ↑ 55% / ↑ 26%.
  - `check_app.py` (Playwright) loads the samples and opens every page in both languages and both levels, at desktop and phone width. It fails on console errors, missing translations, raw placeholders, NaN or sideways page scroll.
- **Dropped Day.js** (owner, 2026-11-03).

### Docs
- **Estimation cost** (`docs/DESIGN.md` §6): the even split is rounded to whole kWh, as bills count them, and each line to the cent. This reproduces the sample figure of $2.42 (unrounded kWh gives $2.41).
- **Workflow** (`docs/OPEN-QUESTIONS.md`): one independent PR per feature replaces the single combined PR. Day.js is dropped, PDF import is deferred, light theme only for now (Q19), and the benchmark goes into the Consumption PR (Q21).
- **Architect context** (`CLAUDE.md`): the stack now lists Chart.js 4.6.1 + SRI, `Intl` dates and i18n in JS files (so `file://` works); the structure adds the profile, the i18n folder and the new checks; documents the load order, the page slots and the commands to run before a PR.
- **Visual design** (`docs/VISUAL-DESIGN.md` §4): a tab appears only once its page exists.
- **Visual design locked for Home, Consumption and Readings** (Q17): new `docs/VISUAL-DESIGN.md` covers
  - principles: charts first, numbers before sentences, white page;
  - the **Simple | Detailed** switch (Q18), one app-wide setting, default Simple;
  - the **?** definitions panel and its term list;
  - the app shell;
  - colour and type tokens, with Atkinson Hyperlegible Next + Mono self-hosted;
  - components and chart specs;
  - a per-tab section list for both views.
- **Functional design** (`docs/DESIGN.md`):
  - points to the visual design;
  - replaces "2–4 sentences first" with the Simple/Detailed model;
  - adds the detail level to Settings;
  - defines the rate-change flag % without the fuel and purchased-power riders;
  - spreads estimate → catch-up pairs evenly in seasonality and excludes them from highest/lowest;
  - shows every estimate → actual pair, dropping the 1.4× threshold that missed one sample pair;
  - replaces the estimation-cost formula with a single even-daily-split method priced at each bill's own rates (§5.1–5.3, §5.7, §6).
- **Decisions** (`docs/OPEN-QUESTIONS.md`): Q17 and Q18 decided 2026-11-03, plus the rules carried by the locked mockups. Q19 (dark palette), Q20 (visual design of the other tabs) and Q21 (benchmark figure) are open.
- **Architect context** (`CLAUDE.md`):
  - links the visual design;
  - adds the self-hosted fonts to the stack and a `fonts/` folder to the structure;
  - replaces the plain-language rule with the Simple/Detailed rule (`detailLevel` setting);
  - points colours at the token list;
  - adds the i18n key patterns for per-level copy and definitions.

## [0.1.0] — 2026-11-02

### Docs
- **Functional design**: `docs/DESIGN.md` covers purpose, constraints, how bills get in, the internal bill model, the six tabs (Home, Consumption, Readings, Costs, Fuel Check, Big Consumers) plus Settings, calculation formulas, the rider explainer, external data sources with provenance rules, i18n, samples and v1 scope. It is written for any residential electricity bill (fixed charge, base tiers, riders, reading type, corrections) and keeps the Puerto Rico context.
- **Utility profiles**: `docs/BILL-FORMATS.md` holds every utility-specific fact. v1 has one profile, **LUMA Energy (Puerto Rico)**, covering:
  - who sets the rates, and the customer's rights;
  - the 4-page layout and its labels, and the `L`/`E` reading markers;
  - the rider table;
  - both observed formats, with public tariff rates only. **F1** runs until Jun 2026. **F2** applies to bills issued from Jul 1 2026: customer charge $4 → $8, one flat base rate of $0.08648, PENSIONES/PROVISIONAL removed, CILTA/SUBA repriced, same layout and labels. A worked comparison on an illustrative 1,000-kWh month leaves out FCA/PPCA;
  - corrected bills ("Ajustado");
  - the generation mix used by the Fuel Check.
- **Open questions**: `docs/OPEN-QUESTIONS.md` records the dated owner decisions Q1–Q14:
  - pdf.js import with a review card, no OCR;
  - no synthetic PDFs;
  - Fuel Check with "can / cannot prove" framing plus an implied-fuel-cost estimate;
  - cited island-average reference numbers;
  - one account per workspace;
  - last-4 redaction;
  - GitHub Pages with a local fallback;
  - 0.x versions;
  - **no AI tab, ever**.

  Q15 is answered by inference: a bill whose period spans a rate change is billed wholly at the new rates (format follows issue date). Q16 is reframed from LUMA's 2024 model-bill filing: "Ajustado" is a cancelled-and-rebilled period, not a meter letter. The design handles it without double-counting; it still needs testing on a real corrected bill.
- **Design consequences of the rate change**:
  - rate periods, with averages per period and a rate-change marker on every time chart;
  - the tier premium read from the rates ($0 in F2);
  - estimation cost across rate changes;
  - a "What changed" before/after card with a switchover note;
  - a current-bill estimated alert;
  - Home separating *this period's charges* from *total owed*.
- **Architect context**: `CLAUDE.md` mirrors FinLens's workflow (a branch and PR per change, recorded approvals) and sets out the planned stack and structure, core rules, coding standards, naming, what not to do, testing and changelog discipline. It also has a rule that no figure from a real bill may appear anywhere in the repo, its commit messages or its PRs.
- **README**, MIT `LICENSE` and `.gitignore`. The `.gitignore` excludes any `*.pdf` and app state/export files; real bills are kept outside the repo.
- **`fuel-prices/` and `reference/`**: homes for committed public data, not yet written. `fuel-prices/eia-monthly.json` will hold the EIA series. `reference/appliances.json`, `household-kwh.json` and `heat-rates.json` will cite a source for every row.

### Samples
- **24 synthetic LUMA bills** (`samples/bills/2024-11.json` … `2026-10.json`, named by period-end month, combined in `samples/bills.json`), generated by `tools/make_samples.py` and verified by `tools/check_samples.py`.
  - They cover both bill formats: 20 × F1 and 4 × F2, with the bill spanning Jul 1 2026 billed wholly at F2 rates.
  - All identifying fields are fake, and the FCA/PPCA rates are invented.
  - They include two estimated months each followed by a catch-up (one per format), one corrected (cancelled-and-rebilled) bill, quarterly FCA/PPCA drift, PENSIONES/PROVISIONAL from Sep 2025 until the format change, and two carried balances.

### Technical
- Repository scaffold only. No application code yet.
- Project named **EnergíaPR** and hosted at `github.com/gitluis/energiapr`.
- `master` protected (Q10) by the repository ruleset `master`: PR required (0 approvals), conversation resolution required, force pushes and deletion blocked, no bypass actors.
