# Open questions

Decisions are recorded here with date and source, then folded into `docs/DESIGN.md` and `CLAUDE.md`.

## Decided — 2026-11-02 (owner, in chat)

| # | Question | Decision |
|---|---|---|
| Q1 | How do bills get in? | **PDF upload parsed in-browser with pdf.js + editable review card** before saving. No OCR in v1. |
| Q2 | Synthetic sample PDFs? | **No.** Owner tests the parser locally against his own bills (never committed). JSON samples only. |
| Q3 | Fuel-check framing | **Keep "Fuel Check"** with explicit "what this can / cannot prove" copy. |
| Q4 | Market series | No preference, so the recommendation applies: **Brent, WTI, No. 6 residual, No. 2 diesel, Henry Hub**, plus **coal (off by default)**. EIA monthly, ~36 months, committed with provenance. |
| Q5 | Implied fuel cost band | **Include**, labelled "Estimate", with every assumption visible and editable. |
| Q6 | Reference numbers | **Island-average defaults**, each row cited, user-adjustable hours/day. |
| Q7 | Accounts per workspace | **One**, with a warning if a second account number appears. |
| Q8 | Post-July-2026 format | **Verified** on real bills issued after the change. See `docs/BILL-FORMATS.md` (F2). |
| Q9 | Hosting | No preference, so the recommendation applies: **GitHub Pages from `master` + local `index.html` fallback.** |
| Q10 | Workflow / protection | **Branch-and-PR workflow; protect `master` now.** Done 2026-11-02 by the owner: public repo (Free plan has no protection on private repos) with ruleset `master` — PR required (0 approvals), conversation resolution required, no force-push, no deletion, no bypass. |
| Q11 | Name & versions | **EnergíaPR**, hosted at `github.com/gitluis/energiapr`; 0.x until the first usable release, then 1.0.0. |
| Q12 | AI tab | **Never.** |
| Q13 | Net metering / solar | Not raised; stays **out of scope for v1**. |
| Q14 | Redaction | **Account last-4 + service-address hash**; never the name, full account number or address. |
| — | Samples | **Shift to Oct 2024 → Oct 2026** so both bill formats are covered, incl. an estimated reading in the new format followed by a catch-up. |

## Still open

| # | Question | Why it matters | Status |
|---|---|---|---|
| Q15 | **Does the utility prorate a bill whose period spans a rate change?** (LUMA profile: the Jul 1 2026 change) | Tells us whether one bill can mix two formats or applies one to the whole period. | **Answered by inference (2026-11-02):** the next bill's page-1 comparison prints that bill's all-in $/kWh, and it equals the new (F2) rates applied to the whole period to 4 decimals, not a prorated split. Format follows **issue date**. _The itemised bill would confirm it, but it isn't needed._ |
| Q16 | **How does a corrected bill look?** (LUMA profile: "Ajustado") | The owner has no corrected bill, and none was found online. Per the [LUMA filing, NEPR-MI-2021-0008, 2024-11-15](https://energia.pr.gov/wp-content/uploads/sites/7/2024/12/20241115-MI20210008-Request-for-Approval-of-Revisions-to-LUMA-Model-Bill-to-Incorporate-Bill-Correction-and-Adjustment-Information.pdf), "Ajustado" is not a meter letter: it marks a **cancelled-and-rebilled past period** ("Ajuste de Factura", with "Cargos Cancelados" / "Cargos Refacturados", extra pages, "Razón de cancelación"). Designed for in `docs/BILL-FORMATS.md` and modelled in the samples. | **Reframed 2026-11-02.** _A real corrected bill is still needed to test the parser; NEPR approval of the filing is unconfirmed._ |
