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
| Q10 | Workflow / protection | **Branch-and-PR workflow; protect `master` now.** Done 2026-11-02 by the owner with the ruleset `Block force-push to master` — PR required (0 approvals), conversation resolution required, no force-push, no deletion, no bypass. The repository is **private** on GitHub Pro, which enforces the ruleset on a private repository (since 2026-11-06; see **Decided — 2026-11-06**). |
| Q11 | Name & versions | **EnergíaPR**, hosted at `github.com/gitluis/energiapr`; 0.x until the first usable release, then 1.0.0. Owner 2026-11-05: until then, a major change bumps the minor version (`CONTRIBUTING.md` §7). Owner 2026-11-16: what 1.0.0 needs is listed in `CONTRIBUTING.md` §7. |
| Q12 | AI tab | **Never.** |
| Q13 | Net metering / solar | Not raised; stays **out of scope for v1**. |
| Q14 | Redaction | **Account last-4 + service-address hash**; never the name, full account number or address. _Revised 2026-11-06, see Q24._ |
| — | Samples | **Shift to Oct 2024 → Oct 2026** so both bill formats are covered, incl. an estimated reading in the new format followed by a catch-up. |

## Decided — 2026-11-03 (owner, in chat)

| # | Question | Decision |
|---|---|---|
| Q17 | Visual design | **Locked for Home, Consumption and Readings** (mockup page V2): white background, minimal text, charts carry the story, and the relevant notes and comparisons stay. Recorded in `docs/VISUAL-DESIGN.md`. The other tabs follow later. |
| Q18 | How much text? | **Simple by default.** A header **Simple \| Detailed** switch swaps the whole tab to a more descriptive version (sentences, comparisons, method notes), and a **?** panel holds the definitions. |
| — | Rules shown in the locked mockups | Proposed while designing and carried by the locked design; the owner can still revise them. **Rate-change flag** % leaves out the fuel and purchased-power riders. **Seasonality** spreads an estimate and its catch-up evenly. **Every estimate → actual pair** is shown, with no 1.4× threshold. **Estimation cost** uses one method: an even daily split priced at each bill's own rates. Folded into `docs/DESIGN.md` §5.1–5.3 and §6. |
| — | Workflow | _Superseded the same day:_ the visual-design docs first waited on branch `feat-home-consumption-readings` for one combined PR. **Now one independent PR per feature**: a foundation PR (shell, data, calculations), then Settings, Home, Consumption and Readings, each branched from `master`. The visual-design docs went in first as their own PRs, one per tab (#10, #11, #12). **No stacked PRs** without the owner's explicit OK (`CONTRIBUTING.md` §4). |
| — | Stack | **Day.js dropped**; dates use `Intl`. **PDF import deferred** to its own later PR: until then bills come from the samples or a JSON import. _Done in v0.5.0 (2026-11-06): pdf.js 3.11.174 pinned + SRI, loaded on demand; LUMA parser; review page before saving (Q1). The layout assumptions in `docs/BILL-FORMATS.md` wait on the owner's real bills; page-4 history (`history13`) is not parsed yet. Owner, 2026-11-07: pdf.js loads only when a PDF is chosen; the 13-month history waits for a later PR (no PR or draft for it yet, but keep it in mind). It needs each text item's x position to pair values with months (`docs/BILL-FORMATS.md`, page 4), and its reading type can only be "unknown" (colour only)._ |

## Decided — 2026-11-05 (owner, in chat)

| # | Question | Decision |
|---|---|---|
| Q22 | Header, width and chart room | **Revises Q17 and Q18.** Page 1400 px wide. Compact header: active-tab pill as tall as the logo; the level control is an on/off switch labelled **More detail** ("Más detalle"), so the default view has no name and Detailed is an extra; the definitions button is a book icon beside Settings; the sample banner is gone: the header carries a data tag (**Example bills**, amber dot / **Your bills**, green dot; the count on hover) and an **Add bills** button that becomes **Add more bills** once the user's own bills are loaded; the samples are called "example bills" in all visible text; a menu button on phones; tabs are icon + name, the active one collapsing to its icon; the highest month on Consumption is amber. Charts on Home, Consumption and Readings get more room, and the "New rates" legend swatch is redrawn. Recorded in `docs/VISUAL-DESIGN.md` §4 and §7. |
| Q23 | Where is the language set, and what is the default? | **In Settings only** (no header toggle). **A first visit follows the browser**: Spanish when its first language is Spanish, English otherwise. A saved choice wins afterwards; Clear everything goes back to the browser's language. |

## Decided — 2026-11-06 (owner, in chat)

| # | Question | Decision |
|---|---|---|
| — | Repository visibility (updates Q9, Q10) | **Private repository on GitHub Pro.** Pro enforces the `master` ruleset on a private repository and allows GitHub Pages from it. Pages isn't switched on yet; once it is, the site will be public and serve every file on `master`, and bills never reach it. Q9 (Pages from `master`) and Q10 (protected `master`) stand. |
| Q24 | Duplicates and what identifies a bill | **Fingerprints, and nothing identifying stored.** A bill fingerprint (utility profile + account key + period start + period end) recognises a bill already added; a content fingerprint (kWh, this period's charges, reading type) tells a corrected or reissued bill from a plain duplicate, and the user is asked before a changed bill replaces the stored one. The account key is derived from the **full account number** (owner's choice over the last 4 digits) with a per-browser salt; the number is discarded. This **replaces Q14**: no last-4, no address hash, no meter number, no file name. The key is a pseudonym, not anonymous, so it never leaves the browser. See `docs/DESIGN.md` §3.3. |
| Q25 | Bill Preview (2026-11-09) | **A page under Settings → Privacy that shows, on a redrawn example bill, what the app keeps, turns into a code, never reads or skips, field by field, plus how the account number becomes a code.** Owner decisions: a redrawn bill from a synthetic sample, never a scan of a real one (even redacted); four marks, not black boxes for everything unsaved; the page is always Detailed (switch shown on and locked, setting untouched); one page mixing the marked bill, a hover panel, the full field table and the codes section (tiles dropped); the section is titled "How we hide your account number" (not "encrypted": the code is one-way, nothing unlocks it); the user's own code is never shown; text runs full width. Added 2026-11-10: two more ways in (welcome card, footer; a link next to Save on the PDF review page was tried and dropped the same day, the footer covers that page), and "← Back" to wherever it was opened from instead of "← Settings". Revised 2026-11-11: "What we use from a bill" instead of "keep" (the site keeps nothing; the browser does), with "EnergíaPR has no server" in the intro and the blue note; page thumbnails and zoom moved into the side column (no toolbar); the field table and the codes section closed by default below the bill (chosen over three pages, plain spacing and tabs), with the bill card as tall as the side column and the bill scrolling inside it (option 3.1); table column "What happens to it"; the legend's code row a link only when the page has a code. What is stored for the visitor goes to Settings (#99), not this page. Milestone "Privacy & trust"; issue #68. See `docs/DESIGN.md` §5.5. |

## Decided — 2026-11-10 (owner, in chat)

| # | Question | Decision |
|---|---|---|
| — | Backlog and workflow | **Issues are the backlog; pull requests are the work.** One goal per issue, filed through the Bug, Feature or Task form (blank issues off); every pull request closes at least one issue, fully, and may close several related ones. The issue holds the what and why (including a bug's reproduction steps); the pull request holds the how and the proof. Type, page and priority are labels (priority required on bugs, allowed on any issue); an issue stays unassigned until someone picks it up and assigns themselves (decided 2026-11-11, replacing "@gitluis by default"); when a skill assigns an issue, it assigns the session's person, the GitHub account the session acts as (decided 2026-11-15), and a decision for @gitluis is asked for with a mention in a comment. Won't fix = closed as not planned. The workflow rules moved from `CLAUDE.md` §0 and §9 to `CONTRIBUTING.md`; `CLAUDE.md` §0 keeps the Claude-only rules. Ideas stay in the owner's private ideas backlog until he promotes them. |

## Still open

| # | Question | Why it matters | Status |
|---|---|---|---|
| Q15 | **Does the utility prorate a bill whose period spans a rate change?** (LUMA profile: the Jul 1 2026 change) | Tells us whether one bill can mix two formats or applies one to the whole period. | **Answered by inference (2026-11-02):** the next bill's page-1 comparison prints that bill's all-in $/kWh, and it equals the new (F2) rates applied to the whole period to 4 decimals, not a prorated split. Format follows **issue date**. _The itemised bill would confirm it, but it isn't needed._ |
| Q16 | **How does a corrected bill look?** (LUMA profile: "Ajustado") | The owner has no corrected bill, and none was found online. Per the [LUMA filing, NEPR-MI-2021-0008, 2024-11-15](https://energia.pr.gov/wp-content/uploads/sites/7/2024/12/20241115-MI20210008-Request-for-Approval-of-Revisions-to-LUMA-Model-Bill-to-Incorporate-Bill-Correction-and-Adjustment-Information.pdf), "Ajustado" is not a meter letter: it marks a **cancelled-and-rebilled past period** ("Ajuste de Factura", with "Cargos Cancelados" / "Cargos Refacturados", extra pages, "Razón de cancelación"). Designed for in `docs/BILL-FORMATS.md` and modelled in the samples. | **Reframed 2026-11-02.** _A real corrected bill is still needed to test the parser; NEPR approval of the filing is unconfirmed._ |
| Q19 | **Dark theme palette** | Only the light palette is designed (`docs/VISUAL-DESIGN.md` §5.1), so Settings has no theme control. | **Open.** Owner 2026-11-03: **light only for now**. No theme control is shown until a dark palette is designed and approved. |
| Q20 | **Visual design for Costs, Fuel Check, Big Consumers and Settings** | Q17 covers three tabs only. | **Open.** Reuse the Q17 system; mock up and approve before building. _Settings was built 2026-11-03 at the owner's request from the existing system (cards, segmented controls, pill buttons) without a mockup; its look is approved or revised in its PR._ |
| Q21 | **Benchmark figure** for the Consumption chart (typical Puerto Rico home, kWh a day) | Q6 decided island-average defaults with a cited source; no figure has been sourced yet. | **Decided 2026-11-06 (owner, in chat): the EIA average of 2023 and 2024.** EIA Electric Power Annual, Puerto Rico tables 12.2 (residential sales: 7,402,045 MWh in 2023, 7,853,014 MWh in 2024) and 12.1 (residential customers: 1,379,341 and 1,383,774) give ≈447 and ≈473 kWh a month per customer; averaged, **≈460 kWh a month, ≈15.1 kWh a day**, labelled "Typical PR home (EIA)". Caveats on screen: billed sales (rooftop solar pulls it down), every account counts, a year-round average. _Earlier (2026-11-03): NEPR's 800-kWh reference home from its orders, replaced because it is a regulatory example, not a measured average._ |
