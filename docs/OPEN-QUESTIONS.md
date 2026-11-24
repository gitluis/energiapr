# Open questions

Decisions are recorded here with date and source, then folded into `docs/DESIGN.md` and `CLAUDE.md`.

## Decided — 2026-11-02 (owner, in chat)

| # | Question | Decision |
|---|---|---|
| Q1 | How do bills get in? | **PDF upload parsed in-browser with pdf.js + editable review card** before saving. No OCR in v1. _Owner, 2026-11-09 (#63): PDFs only. The `.json` import and Export (.json) are removed; a file that isn't a PDF is named and turned away._ |
| Q2 | Synthetic sample PDFs? | **Yes, as example PDFs** (owner, 2026-11-09, #64; was "No, JSON samples only"): the 24 example bills also exist as watermarked synthetic PDFs in `samples/pdf/`, so people can try Add your bills without a bill of their own now that `.json` import is gone (#63). "Try with example bills" still loads `samples/bills.json`. The owner still tests the parser locally against his own bills (never committed). |
| Q3 | Fuel-check framing | **Keep "Fuel Check"** with explicit "what this can / cannot prove" copy. |
| Q4 | Market series | No preference, so the recommendation applies: **Brent, WTI, No. 6 residual, No. 2 diesel, Henry Hub**, plus **coal (off by default)**. EIA monthly, ~36 months, committed with provenance. _2026-11-06 (Fuel Check, v0.14.0): No. 6 residual has no current EIA series (surveys suspended since 2022), so Brent stands in for it; coal is not sourced yet and is left out until it is._ |
| Q5 | Implied fuel cost band | **Include**, labelled "Estimate", with every assumption visible and editable. |
| Q6 | Reference numbers | **Island-average defaults**, each row cited, user-adjustable hours/day. |
| Q7 | Accounts per workspace | **One**, with a warning if a second account number appears. |
| Q8 | Post-July-2026 format | **Verified** on real bills issued after the change. See `docs/BILL-FORMATS.md` (F2). |
| Q9 | Hosting | No preference, so the recommendation applies: **GitHub Pages from `master` + local `index.html` fallback.** Owner (#116), recorded 2026-11-17: at its **own domain**, so the app has its own origin; owner, 2026-11-18: **mienergiapr.com** is the address, and **mienergiapr.app** (also registered) redirects to it from Cloudflare, since a Pages site takes one custom domain; owner, 2026-11-18: the site sits behind **Cloudflare Access** (email one-time code, allowed emails only) until it is opened to everyone, a gate rather than secrecy since GitHub's servers can be reached directly; published by `.github/workflows/deploy-production.yml` (named `deploy-pages.yml` until #183) on every merge, **app files only** (no docs, tools or per-month samples). Switched on 2026-11-19: live at mienergiapr.com behind the sign-in, deployed on every merge while `DEPLOY_PRODUCTION` (`DEPLOY_PAGES` until #183) is `true` (`README.md`, Hosting). Every open pull request that changes the app can be tested at dev.mienergiapr.com, always behind its own sign-in (#183). |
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
| Q22 | Header, width and chart room | **Revises Q17 and Q18; the level control, the definitions button and the data tag's marker revised again 2026-11-17, and Add bills 2026-11-19 (below).** Page 1400 px wide. Compact header: active-tab pill as tall as the logo; the level control is an on/off switch labelled **More detail** ("Más detalle"), so the default view has no name and Detailed is an extra; the definitions button is a book icon beside Settings; the sample banner is gone: the header carries a data tag (**Example bills**, amber dot / **Your bills**, green dot; the count on hover) and an **Add bills** button that becomes **Add more bills** once the user's own bills are loaded; the samples are called "example bills" in all visible text; a menu button on phones; tabs are icon + name, the active one collapsing to its icon; the highest month on Consumption is amber. Charts on Home, Consumption and Readings get more room, and the "New rates" legend swatch is redrawn. Recorded in `docs/VISUAL-DESIGN.md` §4 and §7. |
| Q23 | Where is the language set, and what is the default? | **In the header's gear menu and in Settings** (revised 2026-11-17, below; was "In Settings only, no header toggle"). **A first visit follows the browser**: Spanish when its first language is Spanish, English otherwise. A saved choice wins afterwards; Erase data deletes it and the next visit goes back to the browser's language (the tab keeps the language in use until then: revised 2026-11-20, below). |

## Decided — 2026-11-06 (owner, in chat)

| # | Question | Decision |
|---|---|---|
| — | Repository visibility (updates Q9, Q10) | **Private repository on GitHub Pro.** Pro enforces the `master` ruleset on a private repository and allows GitHub Pages from it. Pages is on since 2026-11-19: the site is public and serves the app files on `master` (Q9, updated 2026-11-17; behind a Cloudflare Access sign-in for now, Q9 2026-11-18), and bills never reach it. Q9 (Pages from `master`) and Q10 (protected `master`) stand. |
| Q24 | Duplicates and what identifies a bill | **Fingerprints, and nothing identifying stored.** A bill fingerprint (utility profile + account key + period start + period end) recognises a bill already added; a content fingerprint (kWh, this period's charges, reading type) tells a corrected or reissued bill from a plain duplicate, and the user is asked before a changed bill replaces the stored one. The account key is derived from the **full account number** (owner's choice over the last 4 digits) with a per-browser salt; the number is discarded. This **replaces Q14**: no last-4, no address hash, no meter number, no file name. The key is a pseudonym, not anonymous, so it never leaves the browser. See `docs/DESIGN.md` §3.3. |

## Decided — 2026-11-10 (owner, in chat)

| # | Question | Decision |
|---|---|---|
| — | Backlog and workflow | **Issues are the backlog; pull requests are the work.** One goal per issue, filed through the Bug, Feature or Task form (blank issues off); every pull request closes at least one issue, fully, and may close several related ones. The issue holds the what and why (including a bug's reproduction steps); the pull request holds the how and the proof. Type, page and priority are labels (priority required on bugs, allowed on any issue); an issue stays unassigned until someone picks it up and assigns themselves (decided 2026-11-11, replacing "@gitluis by default"); when a skill assigns an issue, it assigns the session's person, the GitHub account the session acts as (decided 2026-11-15), and a decision for @gitluis is asked for with a mention in a comment. Won't fix = closed as not planned. The workflow rules moved from `CLAUDE.md` §0 and §9 to `CONTRIBUTING.md`; `CLAUDE.md` §0 keeps the Claude-only rules. Ideas stay in the owner's private ideas backlog until he promotes them. |

## Decided — 2026-11-17 (owner, in chat, after design review on a Claude Design canvas)

| # | Question | Decision |
|---|---|---|
| — | The level control (revises Q22) | An **Explain** button ("Explicar") replaces the More detail switch, in the header after Add bills, in the phone menu and in Settings: the size, shape and type of Add bills, white with a grey outline, a light bulb before the label that is an outline when off and lit yellow when on, the button turning the data tag's grey when on (V4 on the canvas). The label stays the same in both states; in Settings, where the card is titled Explain, the button reads Turn on / Turn off with the bulb showing what the click gives (a changing label, "Explained", was considered and dropped: it reads as "already done" and "Explicado" is awkward alone). Chosen over a switch, which is easy to miss and doesn't say what it does. #125. |
| — | Where the language, the definitions and Settings live (revises Q22 and Q23) | One **gear menu** in the header: **Language** (EN \| ES, the same setting as Settings → Language), **Word guide** and **Settings**. The book button leaves the header. Closes on a choice, Esc or a click outside. On phones the rows sit at the end of the open menu. Chosen over an EN \| ES pill in the header (dropped) and over folding Explain into the menu too (people wouldn't find it). First-visit rule unchanged. Spanish for Settings is **Configuración** (was "Ajustes"). #122. |
| — | The definitions panel | Titled **Word guide** ("Guía de palabras"; was "What the words mean"), to match its menu row; "Bill terms" and "Glossary" were considered. A click outside closes it with a short fade. #127. |
| — | The data tag | Example bills get an **orange ring** instead of the filled amber dot; Your bills keep the green dot. The tag is as tall as the buttons. #126. |

## Decided — 2026-11-19 (owner, in chat, after design review on a Claude Design canvas)

| # | Question | Decision |
|---|---|---|
| — | Add bills (revises Q22) | **Add bills is the primary (solid blue) button in every data state** and always reads **Add bills** ("Añadir facturas"); the outlined **Add more bills** is dropped. Wherever else the app offers it (the welcome card, Settings → Your data), Add bills is the primary button and comes first in its row, with the buttons beside it plain. Canvas *EnergíaPR header: round Add bills and Explain*, page *Add bills always blue*. #154. |

## Decided — 2026-11-20 (owner, in chat, during the review of #43)

| # | Question | Decision |
|---|---|---|
| — | The language after Erase data (revises Q23) | **The page stays in the language in use**, held in memory only: Erase data still deletes the saved language, so the next visit opens in the browser's language. The "data erased" message is in that language too, so the page doesn't switch under it. Replaces "Erase data goes back to the browser's language" and #89's "the page then goes back to English". Explain still goes back to off. |

## Still open

| # | Question | Why it matters | Status |
|---|---|---|---|
| Q15 | **Does the utility prorate a bill whose period spans a rate change?** (LUMA profile: the Jul 1 2026 change) | Tells us whether one bill can mix two formats or applies one to the whole period. | **Answered by inference (2026-11-02):** the next bill's page-1 comparison prints that bill's all-in $/kWh, and it equals the new (F2) rates applied to the whole period to 4 decimals, not a prorated split. Format follows **issue date**. _The itemised bill would confirm it, but it isn't needed._ |
| Q16 | **How does a corrected bill look?** (LUMA profile: "Ajustado") | The owner has no corrected bill, and none was found online. Per the [LUMA filing, NEPR-MI-2021-0008, 2024-11-15](https://energia.pr.gov/wp-content/uploads/sites/7/2024/12/20241115-MI20210008-Request-for-Approval-of-Revisions-to-LUMA-Model-Bill-to-Incorporate-Bill-Correction-and-Adjustment-Information.pdf), "Ajustado" is not a meter letter: it marks a **cancelled-and-rebilled past period** ("Ajuste de Factura", with "Cargos Cancelados" / "Cargos Refacturados", extra pages, "Razón de cancelación"). Designed for in `docs/BILL-FORMATS.md` and modelled in the samples. | **Reframed 2026-11-02.** _A real corrected bill is still needed to test the parser; NEPR approval of the filing is unconfirmed._ |
| Q19 | **Dark theme palette** | Only the light palette is designed (`docs/VISUAL-DESIGN.md` §5.1), so Settings has no theme control. | **Open.** Owner 2026-11-03: **light only for now**. No theme control is shown until a dark palette is designed and approved. |
| Q20 | **Visual design for Costs, Fuel Check, Big Consumers and Settings** | Q17 covers three tabs only. | **Open.** Reuse the Q17 system; mock up and approve before building. _Settings was built 2026-11-03 at the owner's request from the existing system (cards, segmented controls, pill buttons) without a mockup; its look is approved or revised in its PR._ _Owner 2026-11-06: build Costs, Fuel Check and Big Consumers straight from the existing system, compared against Home, one draft PR each under the "New screens" milestone (after v0.7.1); each look is approved or revised in its PR. Costs: `docs/VISUAL-DESIGN.md` §8.4. Fuel Check: `docs/VISUAL-DESIGN.md` §8.5._ _Owner 2026-11-09: **Costs design locked** after reviewing a clickable mock of the built page; one change: the stacked bars' tooltip lists every piece's $ and %, and the "Show every bill's charges" table is removed._ |
| Q21 | **Benchmark figure** for the Consumption chart (typical Puerto Rico home, kWh a day) | Q6 decided island-average defaults with a cited source; no figure has been sourced yet. | **Decided 2026-11-06 (owner, in chat): the EIA average of 2023 and 2024.** EIA Electric Power Annual, Puerto Rico tables 12.2 (residential sales: 7,402,045 MWh in 2023, 7,853,014 MWh in 2024) and 12.1 (residential customers: 1,379,341 and 1,383,774) give ≈447 and ≈473 kWh a month per customer; averaged, **≈460 kWh a month, ≈15.1 kWh a day**, labelled "Typical PR home (EIA)". Caveats on screen: billed sales (rooftop solar pulls it down), every account counts, a year-round average. _Earlier (2026-11-03): NEPR's 800-kWh reference home from its orders, replaced because it is a regulatory example, not a measured average._ |
