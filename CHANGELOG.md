# EnergíaPR Changelog

All notable changes to EnergíaPR are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

---

## [Unreleased]

Version number assigned when the Home, Consumption and Readings implementation opens its PR (Q18 workflow note).

### Docs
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
