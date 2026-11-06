# EnergíaPR Changelog

All notable changes to EnergíaPR are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

---

## [0.8.0] — 2026-11-06

### Fuel Check
- **Fuel Check page** (`js/views-fuel.js`, `js/i18n/fuel.js`, Fuel Check CSS and script slots in `index.html`), following `docs/DESIGN.md` §5.5 and the new `docs/VISUAL-DESIGN.md` §8.5, in Simple and Detailed:
  - **Key numbers**: the latest fuel charge, its change since the first bill, Brent's change over the same months, and whether the charge follows oil prices (the delay 0–4 months that matches best, in words; needs 12 bills).
  - **Your fuel charge vs fuel prices**: every line indexed to 100 at the first bill. The fuel charge and Brent by default; "Compare with" toggles add the purchased-power charge, natural gas (Henry Hub), diesel (No. 2) and WTI. A "Why Brent crude?" note under the chart, in Simple and Detailed, says Brent stands in for the residual fuel oil the plants burn.
  - **What the fuel would cost at market prices** ("Estimate"): the fuel charge over a range between an efficient gas plant and an oil plant at each month's prices, with counts of bills inside, above and below it. Every assumption is shown, sourced and editable, with a reset.
  - **What this can and can't prove**, with links to the regulator and the consumer advocate; **Show the monthly figures**.
- **Settings**: a "Fuel price data" card with the months covered and when they were checked (`js/views-settings.js`).

### Technical
- **Fuel prices** (`fuel-prices/eia-monthly.js`): 36 months (Nov 2023 → Oct 2026) of EIA monthly averages for Brent, WTI, New York Harbor No. 2 heating oil and Henry Hub, with provenance; diesel is published through Aug 2026. JavaScript rather than JSON, so the page also works when opened from disk.
- **Refresh script** (`tools/fetch_fuel_prices.py`): rebuilds that file from FRED, which republishes the EIA series as plain CSV with no key.
- **Assumptions** (`reference/heat-rates.js`): EIA 2025 tested heat rates (oil steam 10,319, gas combined cycle 7,535 Btu/kWh), residual fuel oil's heat content (6.287 MMBtu/bbl), and why Brent stands in for residual fuel oil, each with its source.
- **Calculations** (`js/calc.js`): `billMonth`, `riderRate`, `marketAt`, `indexed`, `corr`, `fuelLag` and `impliedFuelCost`, checked in `tools/check_calc.js` (including a rider built two months behind Brent, which must come out as a 2-month delay).
- **Profile** (`js/profile-luma.js`): Puerto Rico's generation by fuel, fiscal year 2022 (EIA).
- **Charge-group colours** (`index.html`): the same tokens as Costs, for the fuel and purchased-power lines.

### Docs
- **`docs/DESIGN.md` §5.5, §5.7, §6, §8**: one chart with toggles instead of two, Brent for residual fuel oil, coal not yet sourced, the estimate as a range, the delay thresholds, fuel data as JavaScript.
- **`docs/BILL-FORMATS.md`** (LUMA profile, generation mix): sourced shares, which plants burn what, the coal deadline, and why there is no residual price.
- **`docs/VISUAL-DESIGN.md`**: §8.5 Fuel Check, two charts in §7, the charge-group colours in §5.1. **`CLAUDE.md` §3**: the data files' names.
- **`docs/OPEN-QUESTIONS.md`**: Q4 (residual and coal) and Q20.

---

## [0.6.1] — 2026-11-05

### Shell
- **Wider page** — content width 1168 → 1400 px for the header, pages and footer (`--page` in `index.html`); cards get slightly more padding.
- **Compact header** (`index.html`, `js/ui.js`) — about 52 px tall instead of 68. The active tab's pill is as tall as the logo (30 px) while each tab keeps a 44 px hit area. Controls are 36 px with a mouse and 44 px on touch screens.
- **More detail switch** — the Simple | Detailed control is now one on/off switch labelled **More detail** ("Más detalle"), off by default; the default view no longer has a name. Settings shows the same switch (`UI.levelSwitch` in `js/ui.js`).
- **Sample banner removed; data tag** — the header now says whose data is on screen with a quiet tag and a status dot: **Example bills** (amber) while the samples are loaded, **Your bills** (green, `--ok-dot`) once your own are. Hovering shows the count. Nothing loaded: no tag.
- **Add bills** — the button moves into the header with a plus icon and shows at all times. It is solid blue until your own bills are loaded, then reads **Add more bills** and is outlined.
- **"Example bills"** — the samples are called example bills in every visible text ("Try with example bills", "Load example bills", messages), and "uploading" becomes "adding" (`js/i18n/core.js`, `js/i18n/settings.js`).
- **Definitions button** — a book icon next to Settings replaces the round "?"; the panel is placed from the header's real height.
- **Language** — the header toggle is gone; Settings is the only place to change it. A first visit opens in Spanish when the browser's first language is Spanish and in English otherwise (`browserLang()` in `js/core.js`); a saved choice wins afterwards, and Clear everything returns to the browser's language.
- **Phone menu** — at 760 px and narrower the tabs and controls fold under a menu button.

### Charts
- **More room** — Home's *Last 24 bills* and Consumption's *kWh a day, by month* are 380 px tall with wider bars; the 425-kWh bars are 44 px tall with more space between rows; Readings' timeline cells are 64 px tall with larger figures; the catch-up mini bars are 20 px tall. Legends are 14 px (`js/views-home.js`, `js/views-consumption.js`, `js/views-readings.js`, `index.html`).
- **"New rates" legend swatch** — redrawn as a dashed line with the shaded band beside it, matching the chart.

### Docs
- `docs/VISUAL-DESIGN.md` §2–§4, §7 and §9, `docs/DESIGN.md` and `docs/OPEN-QUESTIONS.md` (Q22, Q23) record the revised header, width, chart sizes and language rule.

### Technical
- `tools/check_app.py` — checks the phone menu, the data tag and Add bills button in each data state, the More detail switch (header and Settings), the Settings language control's styling and the first-visit language (es-PR, es-US, en-US, fr-FR).
- Text keys: `banner.*` and `shell.langSwitch` removed; `shell.example`, `shell.exampleTip`, `shell.yours`, `shell.yoursTip`, `shell.add`, `shell.addMore`, `shell.menu`, `shell.moreDetail`, `shell.moreDetailTip`, `set.level.text` added; `shell.level`, `shell.simple`, `shell.detailed`, `set.level.simpleText`, `set.level.detailedText` removed (`js/i18n/core.js`).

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

---

## [0.5.0] — 2026-11-03

### Consumption
- **Consumption page** (`js/views-consumption.js`, `js/i18n/consumption.js`, Consumption CSS slot in `index.html`), following `docs/VISUAL-DESIGN.md` §8.2 and `docs/DESIGN.md` §5.2, in Simple and Detailed:
  - **Header**: date range, bill count and a trend chip (rising / steady / falling over the last 12 bills, from kWh a day with estimate → catch-up pairs smoothed). Detailed: the average and trend as sentences, plus why per-day comparisons are fairer.
  - **Stat tiles**: average a month, average a day, highest and lowest (kWh a day, leaving out estimate/catch-up pairs). Detailed adds a trend tile and a note on what was left out.
  - **kWh a day, by month**: one bar per calendar month (the bill named for it), averaged across years. An estimate and its catch-up are spread evenly over both. The peak month is darker, the AC season (Jun–Oct) is shaded, and each bar shows its value. A dashed benchmark line carries a labelled backing.
  - **First <threshold> kWh vs the rest**: one stacked bar per rate period on a shared scale, with the tier premium ("+0.62¢ above 425 · ≈ $5.47/mo") or "Same price for every kWh". The threshold and rates are read from the bills. Detailed: one card per rate period with a kWh / cost / price table and a sentence, plus a note that riders are flat per kWh.
  - **Show year over year**: each bill vs the bill a year earlier, with chips for estimated, catch-up or corrected bills. Detailed adds kWh a day and compares per day.
- **Benchmark** (`reference/household-kwh.js`, Q21): a typical Puerto Rico home, ≈460 kWh a month (≈15.1 kWh a day): EIA's residential sales ÷ residential customers for 2023 and 2024, averaged (owner, 2026-11-06; replaces NEPR's 800-kWh reference home). Labelled "Typical PR home (EIA)", with its caveats in the Detailed note.

### Docs
- `docs/OPEN-QUESTIONS.md` Q21 decided (EIA 2023–24 average); `docs/DESIGN.md` §5.2 benchmark wording; `CLAUDE.md` §3 and §7 now say `reference/*` (JS files, so `file://` works).

---

## [0.4.1] — 2026-11-05

### Technical
- **Chart tooltips show on hover again** (`js/ui.js`): `ChartKit.applyDefaults` replaced Chart.js's whole animation settings with `{ duration: 300 }`, which dropped the setting that tells Chart.js a value is a colour. Hovering a bar starts a colour fade, which threw (`this._fn is not a function`) and froze every animation on the page, so the tooltip stuck almost invisible. Only the duration is changed now; reduced motion still turns animations off.
- **Tooltip order and swatches** (`js/ui.js`): every chart's tooltip lists bars before lines, then in dataset order, so on Home the hovered bar comes first. Each row's swatch is a solid square in the colour the series shows on the chart: a line's stroke (dash included), or its fill when it has no visible stroke, like a shaded band; a bar's fill (hatch included) and border; a pie slice's fill, without its white separator. See-through colours are flattened onto the chart's background. A colour too dark to see on the dark tooltip (contrast under 1.6:1, like Home's ink price line or `--ink-2`) gets a white square instead, so it doesn't vanish. Before, lines showed an outlined box, and Chart.js left a thin white ring inside every swatch. A 3 px border in the swatch's own colour now covers it; a bar with a border of its own, like an estimated bar, keeps that border, as in the legend.
- **Hover check** (`tools/check_app.py`): on desktop, hovers the middle bar of every chart on every page and of a throwaway test chart, with and without reduced motion. Fails if the tooltip doesn't fully show, doesn't list the bar first, or has a swatch with a white ring, in the tooltip's own colour, or shared by series of different colours (the test chart has two lines of different colours). A swatch-rules check builds throwaway pie, band and line charts to check the rules above for kinds of series no page draws yet.

---

## [0.4.0] — 2026-11-03

### Home
- **Home page** (`js/views-home.js`, `js/i18n/home.js`, Home CSS slot in `index.html`), following `docs/VISUAL-DESIGN.md` §8.1 and `docs/DESIGN.md` §5.1, in Simple and Detailed:
  - **Latest bill**:
    - Simple: kWh as the large figure, plus kWh a day and the all-in ¢ per kWh, with chips vs the previous bill and vs the same month last year. When the previous bill was estimated, its chip turns warn and links to Readings (once that page exists).
    - Detailed: the same facts as sentences. "This one includes whatever that estimate missed" only when the latest bill is an actual reading.
    - Comparisons come from the loaded bills (a corrected month counts with its rebilled kWh); there is no % against a bill with no kWh, and a bill with no kWh shows "—" for its ¢ per kWh instead of 0.
  - **Total-due card**: due date and amount. Then either "Nothing carried over", a carried balance (warn) together with this period's charges and where to ask the utility for a payment plan (its customer line from `js/profile-luma.js`, as a phone link), or a credit. A carried balance never enters an average. A bill with no balance shows this period's charges, still with its due date.
  - **Flags**, shown only when true, in the `docs/VISUAL-DESIGN.md` §8.1 order: latest bill estimated (send a reading before the due date), N of M bills estimated, missing bills, fuel share when fuel is the single biggest line, and new rates for the latest rate change only (% for the same kWh leaving out fuel and purchased power, with the all-in % in Detailed).
  - **Last 24 bills** chart: kWh bars with estimated bills hatched and corrected bills outlined; the all-in ¢/kWh line with a halo and a labelled endpoint; the rate-change line and band. Detailed adds a subtitle and two notes ("What is a kWh?", "Why the shaded area?", which names every rate change on the chart). A bill with no kWh leaves a gap in the price line.
  - **Show all bills**: every bill, newest first, with its reading status and a "Doesn't add up" chip on any bill that fails reconciliation (not on other warnings).

### Technical
- **Formatting** (`js/core.js`): `Fmt.num`, `Fmt.pct` and `Fmt.cents` show "—" for a missing value (null, or a division by zero) instead of a made-up 0, ∞ or NaN. New `Fmt.dir(v)` holds the up/down/same rule that `Fmt.delta`'s arrow and Home's sentences share.
- **Calculations** (`js/calc.js`): `Calc.comparisons` gives no % change (null) against a bill with no kWh. New `Calc.failsReconcile(warnings)` tells reconciliation failures from other warnings. Both checked in `tools/check_calc.js`.

### Docs
- **`docs/DESIGN.md` §5.1**: comparisons come from the loaded bills, falling back to the printed comparison; a carried balance points to the utility's customer line for a payment plan; the new-rates flag shows only the latest change.

---

## [0.3.0] — 2026-11-03

### Settings
- **Settings page** (`js/views-settings.js`, `js/i18n/settings.js`, Settings CSS slot in `index.html`), opened from the header gear (`docs/DESIGN.md` §5.7). Built from the existing visual system without a mockup (Q20):
  - **Language**: English / Español, the same setting as the header toggle.
  - **Detail level**: Simple / Detailed, the same setting as the header switch, with a one-line description of the current level.
  - **Your data**:
    - what is loaded (sample or your own, with its range);
    - load the sample bills, or import a file (an EnergíaPR export or a bill list);
    - **Export** to `utility-bills-export-YYYY-MM-DD.json` (marked `format: 'utility-bills'`, generic names per `CLAUDE.md` §6), git-ignored and re-importable;
    - **Clear everything** behind an inline confirmation. It deletes the IndexedDB database and every `utility-bills.*` localStorage key, resets the language and level to their defaults, and clears in-memory state.
  - **Privacy** note (nothing leaves the browser; account last-4 only) and **About** (version, source link, not-affiliated line).
  - Theme is left out until a dark palette exists (Q19). Fuel-data version comes with the Fuel Check.

### Docs
- `docs/OPEN-QUESTIONS.md` Q20: Settings was built from the existing system; its look is approved in its PR.

---

## [0.2.0] — 2026-11-03

### Technical
- **App foundation** (`index.html`, `js/`): everything the pages share, so each page can land as its own independent PR.
  - **Shell** (`index.html`): every colour, type and shape token from `docs/VISUAL-DESIGN.md` §5 as CSS variables (light only, Q19); header with logo, tabs, **Simple | Detailed** switch, **?** button, language toggle and Settings gear; sample banner; footer with version and privacy line. One marked CSS slot and one script slot per page.
  - **Self-hosted fonts** (`fonts/`): Atkinson Hyperlegible Next and Mono, latin subset, variable weight, with their OFL licences. Taken from the Fontsource packages (v5.3.0); nothing is loaded from Google.
  - **Charts**: Chart.js 4.6.1 from jsDelivr, pinned with SRI. In-repo plugins (`ChartKit`) draw the rate-period line and band, column bands (AC season), dashed corrected outlines, end-of-line labels, bar values and a reference line. Also: the estimated hatch pattern and month ticks with the year under each January.
  - **Components** (`js/ui.js`): stat tile, chip, flag, chart card with legend, expander, table, status chip, toast, empty state.
  - **Definitions panel**: the 17 terms of `docs/VISUAL-DESIGN.md` §3 in both languages, with the reading markers and the regulator and consumer advocate taken from the profile (`js/profile-luma.js`). Closes with × or Esc.
  - **i18n** (`js/core.js`, `js/i18n/core.js`): `t()`, `tHtml()` (escapes, then `**bold**`), `tl()` for per-level copy, plurals via `Intl.PluralRules`, missing keys recorded for the checks. English default; the choice is persisted.
  - **Data in**: "Try with sample bills" and JSON import (a bill array or an app export). Imports are checked for shape, reconciled to the cent (mismatches are recorded as `warnings`, never fixed), replace the samples, dedupe by bill id, and refuse a second account number (Q7).
  - **Storage** (`js/db.js`): IndexedDB `utility_bills_db` with a `localStorage` mirror under `utility-bills.*` keys; `DB.clearAll()` wipes both, for Settings → Clear everything. Storage names are generic, not the app's name, so a future rename never strands saved data (`CLAUDE.md` §6).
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
- **Workflow** (`docs/OPEN-QUESTIONS.md`): one independent PR per feature replaces the single combined PR. Day.js is dropped, PDF import is deferred, light theme only for now (Q19), and the benchmark goes into the Consumption PR (Q21).
- **Generic storage names** (`CLAUDE.md` §6, `.gitignore`): the naming rule for the database, localStorage keys and export files; the `.gitignore` safety net matches the new export and backup names.
- **Architect context** (`CLAUDE.md`): the stack now lists Chart.js 4.6.1 + SRI, `Intl` dates and i18n in JS files (so `file://` works); the structure adds the profile, the i18n folder and the new checks; documents the load order, the page slots and the commands to run before a PR.

---

## [0.1.10] — 2026-11-05

### Workflow
- **New PR layout** (`CLAUDE.md` §0, drafts included): Summary (ending with the suggested version), Root cause (bug fixes), What changed (Files, Behavior, Trade-offs, Found, not fixed), Testing (Automated checks, Not verified, How to reproduce the bug, Manual QA steps) and Check before merging. Sections are `##` headings with `###` subsections, with no `---` separators and no collapsed `<details>` blocks. Merge order (when it matters) and the stacked note (when stacked) go before the Summary. Replaces the 0.1.8 layout.
- **Test results in the description**: Automated checks opens with the environment, short SHA and passed/total, then a Check / Result / Notes table, replaced in place on each new run. Every PR checks that its version matches `CHANGELOG.md` and `CLAUDE.md` and is next after `master`. The separate `## Test results` comment is dropped.
- **Behavior notes**: UI PRs include before/after screenshots (Simple and Detailed, both languages); PRs that change what the app stores in the browser say what happens to data already saved.
- **PR template** `.github/pull_request_template.md`, so GitHub pre-fills the layout.
- **Owner named as @gitluis** throughout `CLAUDE.md`.

---

## [0.1.9] — 2026-11-04

### Workflow
- **PR title format** (`CLAUDE.md` §0): every PR title is `vX.Y.Z: Short title`, version first (e.g. `v0.4.0: Home page`). Stacking notes go at the top of the description, not in the title. When a PR is renumbered on sync, the version at the start of its title is updated with the rest.

---

## [0.1.8] — 2026-11-04

### Workflow
- **PR layout** (`CLAUDE.md` §0, drafts included): the description keeps only why the change exists and what changed — Summary, Cause (bug fixes), What changed, Other context, Not verified, a one-line **Tested:** status linking to the latest results comment, then How to reproduce the bug (bug fixes) and How to test (step by step) as collapsed `<details>` sections, and Please check before merging last. Test results move out of the description into one `## Test results` PR comment per run; old results comments aren't edited. Replaces the 0.1.6 and 0.1.7 section rules.

---

## [0.1.7] — 2026-11-04

### Workflow
- **Reproduction steps before the testing instructions on bug-fix PRs** (`CLAUDE.md` §0, drafts included): a `## How to reproduce (before this fix)` section, starting from code that still has the bug, with numbered steps that trigger it and what you see versus what you should see. The testing instructions then repeat the same steps on the PR's branch.

---

## [0.1.6] — 2026-11-04

### Workflow
- **Step-by-step testing instructions in every PR** (`CLAUDE.md` §0, drafts included): a `## How to test (step by step)` section for the owner's review, starting from setup (branch, local server, private window, data to load), then numbered steps naming what to click and what to expect, covering Simple/Detailed, both languages, phone width and the edge cases the change touches. Docs-only PRs list what to read instead. Kept separate from "How it was tested" and "Please check before merging".

---

## [0.1.5] — 2026-11-03

### Docs
- **Readings visual design locked** (Q17): `docs/VISUAL-DESIGN.md` §8.3 lays out Readings in both views: four stat tiles, the readings timeline, one case card per estimate → catch-up pair and per corrected bill, the "If a bill looks wrong" one-liners and the readings table. When the latest bill is estimated, its tile turns warn and Home adds a first flag.
- **Readings rules** (`docs/DESIGN.md` §5.3):
  - every estimated bill followed by an actual one is shown as a pair, with its factor over the usual daily use. The 1.4× threshold is dropped: it missed one sample pair (1.36×).
  - Estimation cost uses one method: the pair's kWh split by days, priced at each bill's own tiers and riders. That covers tier, rider and rate-change effects ($0.00 and $2.42 in the samples).

---

## [0.1.4] — 2026-11-03

### Docs
- **Consumption visual design locked** (Q17): `docs/VISUAL-DESIGN.md` §8.2 lays out Consumption in both views: the trend chip, four stat tiles, the "kWh a day, by month" chart with the AC-season band, the tier card with one stacked bar per rate period, and the year-over-year table. Detailed adds the sentences, a fifth tile, comparison cards with tables and the method notes.
- **Consumption rules** (`docs/DESIGN.md` §5.2): highest and lowest are by kWh a day and leave out estimate → catch-up pairs; seasonality spreads an estimate and its catch-up evenly over both periods, so one guess doesn't make one month look too low and the next too high.

---

## [0.1.3] — 2026-11-03

### Docs
- **Home visual design locked** (Q17): `docs/VISUAL-DESIGN.md` §8.1 lays out Home in both views: the hero (kWh, kWh a day, all-in ¢ per kWh, comparison chips) with the total-due card, one-line flags, the "Last 24 bills" chart and the "Show all bills" table. Detailed swaps in the sentences, full-sentence flags and chart notes.
- **Rate-change flag** (`docs/DESIGN.md` §5.1): the % prices the first new-period bill's kWh at old and new rates, leaving out the fuel and purchased-power riders. Those move every quarter, and in the samples a fuel drop hides almost the whole change (+4.8% vs +0.3% all-in).
- **Shared visual design** (also in the Consumption and Readings design PRs; whichever merges first brings it):
  - `docs/VISUAL-DESIGN.md`: principles (charts first, numbers before sentences, white page), the **Simple | Detailed** switch (Q18, one app-wide setting, default Simple), the **?** definitions panel, the app shell (a tab appears only once its page exists), colour and type tokens (Atkinson Hyperlegible Next + Mono, self-hosted), components and chart specs;
  - `docs/DESIGN.md`: points to the visual design; Simple/Detailed replaces "2–4 sentences first"; detail level in Settings (light theme only, Q19); calculation rows for estimation cost (even daily split in whole kWh, each line to the cent), catch-up pairs, seasonality and the rate-change %;
  - `docs/OPEN-QUESTIONS.md`: Q17 (design locked) and Q18 (Simple/Detailed and **?**) decided 2026-11-03, with the rules the locked mockups carry; Q19 (dark palette), Q20 (other tabs) and Q21 (benchmark) open;
  - `CLAUDE.md` and `README.md`: link the visual design; self-hosted fonts and a `fonts/` folder; the Simple/Detailed rule (`detailLevel`); colours from the token list; i18n key patterns for per-level copy and definitions.

---

## [0.1.2] — 2026-11-03

### Docs
- **Standalone wording**: removed references to another project from `CLAUDE.md` (workflow intro, §5 heading), `docs/DESIGN.md` (zero-install constraint), `docs/OPEN-QUESTIONS.md` (Q10) and the 0.1.0 entry below. Rules and decisions are unchanged; they now stand on their own.

### Workflow
- **PR labels and milestones**: `CLAUDE.md` §0 now requires labels on every new PR (added without asking) and asks the owner before assigning a milestone.

---

## [0.1.1] — 2026-11-03

### Docs
- **PRs are independent by default (`CLAUDE.md` §0).** Every new PR branches from `master` and targets `master`, so PRs can be merged in any order. A change that needs an unmerged PR waits for it to merge (work can be prepared locally meanwhile); stacking needs Luis's confirmation first. Stacks already open when the rule was added stay as they are.
- **Syncing with `master` renumbers a taken version (§0).** When a PR is out of date or conflicts with `master`, Claude merges `master` in. If the PR's version is already on `master`, Claude renumbers it to the next free version in a new commit, and comments on the PR.
- **Every change gets a version and a changelog entry (§9)**, documentation included. Documentation counts as a patch.

---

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
- **Architect context**: `CLAUDE.md` sets out the workflow (a branch and PR per change, recorded approvals), plus the planned stack and structure, core rules, coding standards, naming, what not to do, testing and changelog discipline. It also has a rule that no figure from a real bill may appear anywhere in the repo, its commit messages or its PRs.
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
