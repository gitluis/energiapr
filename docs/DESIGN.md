# EnergíaPR — Functional Design

> Status: describes what is built on `master`: PDF import, **Home**, **Consumption**, **Readings**, **Costs**, **Fuel Check** and **Settings**. Pages and features that are designed but not built yet (Big Consumers and a few smaller pieces) are kept apart in **§12 Not built yet**, so nothing above it describes something the app doesn't do. Owner decisions are folded in; anything still open is in `docs/OPEN-QUESTIONS.md`.
>
> This document describes *what* the app does and *how it reasons about a bill*, in terms that hold for any residential electricity bill. Everything specific to one utility (page layout, printed labels, reading markers, rider names and rates, rate changes, corrections, contacts) lives in that utility's **profile** in `docs/BILL-FORMATS.md`. The first and, for v1, only profile is **LUMA Energy (Puerto Rico)**.
>
> Visual design (layout, colours, typography, the Simple | Detailed views and the Word guide) is in `docs/VISUAL-DESIGN.md`, locked 2026-11-03 for Home, Consumption and Readings. Costs was designed from the same system and locked 2026-11-09; Fuel Check was designed from the same system and approved in its PR.

---

## 1. Purpose

Puerto Rico households get a monthly electricity bill whose total is driven largely by riders: charges they did not choose and cannot easily audit. EnergíaPR lets a household drop in every bill they have (one or two years) and answers, in plain language:

1. **How much electricity do we use, and is it going up or down?**
2. **What did our last bill charge, and did the utility's prices change?**
3. **Were any of our bills based on an *estimated* reading instead of a real one — and did that cost us money?**

Costs answers what each line of the bill pays for (§5.4). Two more questions are designed but not built yet (§12): whether the fuel charge tracks the market, and what each appliance costs at the household's own rate.

The audience is a non-technical adult who does not know what a watt is. Every number on screen must either be self-explanatory or sit next to a one-sentence "what does this mean" explainer.

---

## 2. Constraints (non-negotiable)

| Constraint | Consequence |
|---|---|
| **Zero-install, browser-native** | `index.html` + `js/*.js`, CDN libraries only, no build step, no server. |
| **Nothing leaves the machine** | Bills contain name, address, account number. All parsing and storage is local (IndexedDB/localStorage). No analytics, no uploads, no runtime network calls; reference numbers are committed, cited data (§8). **No AI tab, ever** (owner decision Q12). |
| **Bilingual** | Every visible string goes through `t(key)`. A first visit opens in Spanish when the browser's first language is Spanish and in English otherwise; the language is then changed in Settings and persisted. |
| **Hosting** | GitHub Pages at the app's own domain, published from `master` on every merge, live at mienergiapr.com since 2026-11-19, with every open pull request that changes the app shown at dev.mienergiapr.com, always behind a sign-in. Only the files the app loads are published, never docs, tools or per-month samples; the site is public even though the repository is private (open to everyone since v1.0.0; before that, a Cloudflare Access sign-in, a gate rather than secrecy), and bills still never leave the browser. Plus opening `index.html` locally, which stays a supported fallback (pdf.js worker must load on `file://` or fall back to the main thread). |
| **Simple first, detail on demand** | Each tab opens in the **Simple** view: key numbers, one chart and short notes. A header button labelled **Explain** (Simple \| Detailed, Q18) swaps in the descriptive version: plain sentences, comparisons and method notes. The **Word guide** (a row in the gear menu) defines every term and can be searched, and tables live behind "Show …" expanders. On phones the tabs sit in a bar at the bottom of the screen, one tap from any page, and a strip under the header says when example bills are loaded (#213). Layout: `docs/VISUAL-DESIGN.md`. |
| **No real bill data is committed** | `samples/` is synthetic (see §10). Real bills stay outside the repo and `*.pdf` is git-ignored. No figure from a real bill (consumption, amounts, billing periods) appears in the docs either. `reference/` holds public, cited data only. |

---

## 3. Input: how bills get in

### 3.1 What a bill gives us

A residential bill is expected to be a **text-based PDF** (not a scan) with a stable layout per utility and format. Across utilities it carries the same kinds of information; the profile says on which page and under which label each one appears:

| Information | Fields we extract |
|---|---|
| Summary | Period start/end, issue date, due date, total due, kWh, reading-type flag, any printed comparison (e.g. same month last year / previous month), any printed averages (cost per day, kWh per day, 12-month $/kWh) |
| Explanatory text | Nothing (but it is the source text for the "Why can they charge this?" explainer, §7) |
| Account detail | Previous balance, payments credited, this period's charges; meter number, reading dates, current/previous reading + reading-type marker, consumption kWh, days, meter constant; **every line item with its kWh × rate = charge**; any printed breakdown percentages |
| History | Multi-month kWh history and cost per kWh, when the bill prints one |

A printed history is valuable: **one bill can give a year or more of consumption history**, so even a single uploaded bill produces a useful chart, and overlapping bills let us cross-check each other. (The LUMA bill prints 13 months.)

### 3.2 Ingestion options (decided — Q1)

| Option | How | Pros | Cons |
|---|---|---|---|
| **A. PDF upload + client-side text extraction** (recommended) | `pdf.js` from CDN, extract positioned text, regex/anchor parser keyed on the labels defined in the utility's profile | Zero effort for the user; works offline; bills are text PDFs | Parser is coupled to each utility's layout and breaks when the utility changes its bill (it has happened, §7.3); scanned/photographed bills fail |
| **B. Guided manual entry** | A form mirroring the account-detail section (kWh, days, each rider rate) | Layout-proof; works for any bill | Tedious for 24 bills; typo risk |
| **C. CSV/JSON import** (removed, #63) | Documented schema (§4), spreadsheet template | Power users, bulk | Not "average person" |

**Decision (Q1):** A is the primary path, with **every parsed bill shown in a review card the user confirms** (values pre-filled, editable). B is the fallback the review card already gives for free. C was the export and re-import of the internal model and was removed (#63): bills come in only as PDFs, the user's PDFs are the copy, and adding them again goes through the review card. A file that isn't a PDF is named and turned away. OCR (Tesseract.js) is out of scope for v1. The example bills also exist as synthetic PDFs (Q2, revised 2026-11-09) so people can try this path without a bill of their own; the owner still tests the parser against his own bills locally, which are never committed.

_Built in v0.5.0:_ `js/pdf-text.js` (pdf.js on demand, lines rebuilt by position), `js/parser-luma.js` (labels from the profile, every miss a `parse:<field>` warning), and the review page `#/import` (`js/views-import.js`): one editable card per PDF, an adds-up check, Save / Leave out / Cancel. Saving goes through the same intake and fingerprints as any import (§3.3): the account number is handed over once and never stored, a bill already here is skipped and a changed one asks first. The printed 13-month history (`history13`) is read from the page that carries it, using each text item's position: the page holds two charts (kWh bars, and cost per kWh under them), each with its own row of month labels; the values come out of the text layer grouped by height, so each is paired with the month label nearest to it on the x axis, within its own chart. Its reading type is `unknown` (shown by colour only). When the page can't be read in full, the months that were read are kept and a `parse:history` warning says so; a PDF without that page (a print that leaves it out) gets the same warning and saves without a history.

**What Add keeps.** The button that stores the checked bills says **Add N bills**, not "Save", so it matches the way the flow starts ("Add your bills") and doesn't suggest the PDF itself is stored; the page title, the validation toasts, the Cancel toast ("Nothing was added.") and the toast afterwards ("Added N bills.") use the same verb. Add / Cancel sit in a bar pinned to the bottom of the review page, with one note directly above the buttons: only the numbers shown on the page are saved, in this browser; the PDFs were discarded (each one is read, then let go, before the page opens). On a computer the note stays on one line. The note is the same with Explain on or off, because it answers a doubt everyone has at the moment of adding. On phones the bar steps aside while a field is being typed in, so the keyboard doesn't hide the field.

### 3.3 Data hygiene the importer must do

- **Duplicate detection**: every bill gets two fingerprints (`js/bill-hash.js`), both SHA-256:
  - **Bill fingerprint** = utility profile + account key + period start + period end. It answers "is this the same bill?".
  - **Content fingerprint** = kWh + this period's charges + reading type. It answers "is it the same version of that bill?".
  - Same bill, same content → **skipped** ("You already added this bill"). Same bill, different content → the utility corrected or reissued it, so the user is **asked once per import** whether to replace it; "no" (or Esc) keeps what is stored. A bill that starts on the same day as a stored one but ends on another day counts as that bill reissued, never as a second bill for the month. Nothing is ever double counted.
  - Amounts stay out of the bill fingerprint on purpose: a corrected bill would otherwise look like a new bill.
  - **On the review page, before anything is saved:** a PDF whose bill is already waiting there (same period, same account number as read, same content, compared with the figures as read, not as edited), or picked twice in one go, is dropped as it is added, so each bill has one card and the title and **Add N bills** count it once. A toast says so: "This bill is already on this page." when other bills were added, "You are already reviewing this bill." when every PDF was a repeat. A fix made on the card stays. The same period with different figures still gets its own card and is handled at Add as above.
- **Gap detection**: a gap of more than a week between one bill's end and the next bill's start → a flag on Home naming the missing month(s).
- **Arithmetic check**: Σ line items must equal this period's charges; each line = kWh × rate within $0.01 rounding. Mismatch → warn (this is also how we catch parser errors).
- **Multiple accounts**: v1 supports **one account** per workspace and turns away bills whose account key differs from the one already there (Q7). A bill with no account number (none read from its PDF, the samples) is taken as belonging to that account. Sample bills are never mixed into the user's own.
- **Redaction (Q14, revised Q24)**: nothing that identifies the customer is stored. At intake the customer name, addresses, account number (whole or in part), meter number and source file name are dropped; only a whitelist of account and meter fields survives (`Fingerprint.ACCOUNT_KEEP`, `METER_KEEP`), so a new identifying field can't be stored by accident.
  - **Account key**: the full account number is read in memory, turned into a key with PBKDF2-SHA-256 (200,000 iterations) and a random salt created in this browser, then discarded. The key only tells one account from another.
  - **It is a pseudonym, not anonymous data.** Someone holding both the key and the salt could still try every possible account number; the slow derivation makes that expensive, not impossible. So the key, the salt and the fingerprints never leave the browser, and "Erase data" deletes them.
  - A partial number (a last-4) is never keyed or stored: it has too few possibilities to protect.
  - Without Web Crypto (a page served over plain http) no key is derived; the number is still discarded and the bill is treated as having no account number.
- **Reading type** comes from the marker the bill prints next to the current meter reading (the profile defines the letters: actual, estimated, anything else `unknown`). If the printed history encodes reading type only visually (e.g. by colour), history months default to `unknown` unless another uploaded bill supplies that month's marker.
- **Printed history vs added bills** (`Calc.history`): a month with its own added bill always uses that bill; another bill's printed history only fills months with no bill of their own, and those months carry kWh and cost per kWh only (no charges, reading type or estimate), so pages that need those (Readings, Costs) leave them out. When the printed histories of two or more bills disagree about a month with no bill of its own, the newest bill whose history covers that month wins, month by month: an older bill still fills the months only its history reaches. A printed history that disagrees with a month's own bill, or with a newer history, is listed and said in the Detailed view; nothing is averaged or guessed. The history goes with its bill: deleting the bill, or Erase data, removes it.

---

## 4. Internal bill model

One record per billed period. Money in USD, energy in kWh, rates in $/kWh. Field names are generic; rider `code`s and `label`s come from the utility profile (open enum).

```js
// Example values from the synthetic sample samples/bills/2026-02.json (LUMA profile, format F1)
{
  id: 'bill_2026-01-11',             // period start date — natural key
  source: { parsedAt: ISO, parserVersion: '1.0', billFormat: 'F1' },  // format = rate period in the profile; no file name
  account: { tariff: 'GRS', cycle: '09', key: '<64 hex>' },          // key: §3.3, absent when no account number was seen; never the number
  fingerprint: { v: 1, id: '<64 hex>', content: '<64 hex>' },        // §3.3: same bill? / same version of it?
  period: { start: '2026-01-11', end: '2026-02-11', days: 31, issued: '2026-02-11', due: '2026-03-16' },
                                     // LUMA: start = previous reading date, end = current reading date, days as printed (between
                                     // the two dates); consecutive bills share a date, as the samples do (§10)
  meter: { prev: 6192, curr: 6310, constant: 10, readingType: 'actual' | 'estimated' | 'unknown' },  // from the printed marker
  kwh: 1180,
  charges: {
    customer:        { amount: 4.00 },                              // fixed charge
    consumption:     { kwh: 425, rate: 0.04944, amount: 21.01 },   // base energy, tier 1 (up to the threshold)
    consumptionAdd:  { kwh: 755, rate: 0.05564, amount: 42.01 },   // base energy, tier 2 (above the threshold)
    serviceSubtotal: 67.02,
    clauses: [                                                      // riders, each with its printed label
      { code: 'FCA',  label: '<printed label>', kwh: 1180, rate: 0.1058, amount: 124.84 },  // fuel rider
      { code: 'PPCA', label: '<printed label>', kwh: 1180, rate: 0.047,  amount: 55.46 },   // purchased-power rider
      { code: 'CILTA', … }, { code: 'SUBA_HH', … }, { code: 'SUBA_NHH', … },
      { code: 'EE', … }, { code: 'PENSIONES', … }, { code: 'PROVISIONAL', … }
    ],
    clausesSubtotal: 242.90,
    current: 309.92                   // this period's charges
  },
  adjustments: [],                   // corrected past periods: each { periodStart, periodEnd, replacesBillId, reason,
                                     //   cancelled: { kwh, amount<0 }, rebilled: { kwh, amount, charges }, net }
                                     //   — the rebilled period REPLACES the original bill; never double-count
  balance: { previous: 322.15, payments: -322.15, adjustments: 0, total: 309.92, deposit: 150.00 },  // total owed, shown separately
  history13: [ { ym: '2025-02', kwh: 1190, type: 'actual', costPerKwh: 0.2275 }, … ],  // printed history (§3.2, §3.3): kWh and cost
                                     //   per kWh for 13 months; type 'unknown' from a PDF (colour only), set in the samples
  comparison: { sameMonthLastYear: { kwh: 1190, rate: 0.2275 }, prevMonth: { … } },  // printed comparison
  warnings: []                       // reconciliation / parse warnings, shown in the UI
}
```

Derived (never stored): effective all-in $/kWh = `current / kwh`; $/day; tier share; rider share; fuel share; **rate period** (bills grouped by identical fixed charge + base rates; the profile names them, e.g. F1/F2).

Rider codes are an **open enum** — the parser keeps any rider line it does not recognise with `code: 'OTHER'` and its printed label, so a new rider never silently drops money.

**The user's edits** (#79). A saved bill is never changed. When the user edits one (Home → **Edit** by the month), only the fields that differ from the bill as read are stored, by bill id, as `{ path: value }` (`State.billOverrides`; IndexedDB `meta` record `overrides`, mirrored to `localStorage`). Paths are those of the review card except the period start and end, which tell the bill apart and are locked; the rider lines and the second tier are stored whole when changed (`Calc.EDIT_PATHS`). Every page reads the bills through `Calc.editedBills`, which applies the edits to a copy, recomputes the subtotals and works out the adds-up warnings again; the bill's own warnings and fingerprints stay as read. A month a later bill corrected (`adjustments[]`) takes its kWh and charges from that correction, which replaces them, so the editor locks those with a note naming the correcting bill, and `Calc.editedBills` ignores stored edits to them (`Calc.correctedBy`, `Calc.liveEdits`); its other fields can still be edited. Deleting the correcting bill unlocks them, and edits saved before apply again. So a re-added PDF is compared with the bill as read: the same one is skipped and the edits stay; a reissued one that replaces it comes in clean, and the question says the edits will be lost. Deleting a bill, **Reset to original** and Clear everything remove its edits.

---

## 5. The tabs

Four tabs (Home, Consumption, Readings, Costs) plus Settings, which opens from the gear menu, and the PDF review page (§3.2). Each tab: key numbers → one chart → "Show …" expander. The quoted sentences below are the **Detailed** view's copy; the **Simple** view (the default) shows the same facts as stat tiles, chips and one-line flags. Both views share their sections, order, charts and colours (`docs/VISUAL-DESIGN.md` §2, §8). Every tab also has the Word guide (`docs/VISUAL-DESIGN.md` §3).

### 5.1 Home (Overview)

- "You used **N kWh** last month (**about X kWh a day**). That is **↑/↓ Y% vs the previous month** and **↑/↓ Z% vs the same month last year**." Compared with the loaded bills, so a corrected month counts with its rebilled kWh (§4: the rebilled period replaces the original); the bill's printed comparison is used only when that bill isn't loaded. No % is given against a bill with no kWh.
- "This period's charges were **$T**, which works out to **$R per kWh** all-in." Always this period's charges, never the total due.
- **Total owed shown separately** when it differs: "You also have **$P** carried over from earlier bills, so the total due is **$D**." Plain, non-judgmental, with where to ask the utility for a payment plan: its customer line from the utility profile, as a phone link. A carried balance never feeds consumption or cost averages.
- **Plain-language flags**, only shown when true:
  - "⚠ One or more of your bills was *estimated*, not read." → links to Readings tab
  - "⚠ There is a gap in your bills (missing: …)."
  - "ℹ Fuel cost is **X%** of your bill — the single biggest piece."
  - "ℹ Your utility's prices changed in **<month>**: leaving fuel aside, the same kWh now costs ~**N%** more." (shown once a rate-period change exists in the data; only the latest change, since "new rates since <month>" holds until the next one). **N** prices the first new-period bill's kWh twice, with the last old-period bill's rates and with its own: fixed charge + base energy + every rider **except the fuel and purchased-power riders**. Those two move every quarter anyway, and in the samples a fuel drop hides almost the whole change (+0.3% all-in vs +4.8% without them). The Detailed view says that fuel moved too.
- Chart: 24-month kWh bars (actual vs estimated hatched, as on the bill) with the all-in $/kWh line on a second axis and a **vertical "rates changed" marker** at each rate-period boundary — so a price jump is never mistaken for using more. Months with no bill of their own that a bill's printed history covers (§3.3) are drawn as lighter bars, **From your bill's history** in the legend and tooltip, with the printed cost per kWh on the line; the title counts bills only. Simple says so in the footnote; Detailed adds a note saying which bill they come from and any month a history disagrees about.
- **All bills** (expander): one row per bill. With the user's own bills loaded, each row has a small **Edit** button right after the bill's month; it reads **Edited** once the bill has edits (§4), and both open the editor (`#/edit?bill=<id>`, not a tab). The editor is the review page's card: period dates locked ("To fix a date, delete this bill and add it again."), a changed field shows what the bill says under it, an edited bill shows an **Edited** chip and "You changed N figures." with **Reset to original** (asks first: **Reset** / **Keep my changes**), and **Save changes** / **Cancel** are pinned at the bottom. A total that doesn't add up can be saved and keeps its warning. With More detail on, the table and the chart say when they use edited figures.
  - **Delete this bill** sits at the bottom of the editor and deletes that one bill after a confirmation ("Delete your <month> bill? This can't be undone." — **Cancel**, then **Delete** in red, with no blue button so nothing invites the delete; Esc or closing counts as Cancel). Keeping it out of the table means Edit and Delete can't be mis-tapped for each other. The question says what else changes: deleting a bill that corrects an earlier month sends that month back to its original figures; deleting a month a later bill corrected keeps the corrected figures, because they live in the later bill (§4). Once that month's own bill is gone, deleting the later bill says the month goes too, since it has no original figures left. A month shown only from a later bill's correction has no Edit button: there is no separate bill to edit or delete. Example bills have no Edit buttons; they are replaced as a set. Deleting the last bill returns to the first screen and resets the account key's salt, so another account can be added; language and detail level stay.
- A tiny "What is a kWh?" explainer: *one kWh = running a 1,000-watt appliance (a hair dryer) for one hour.*

### 5.2 Consumption

- KPIs: average kWh/month, average kWh/day (days-normalised — bills are 29–32 days), highest and lowest month, 12-month trend (linear slope in kWh/month, shown as "rising / flat / falling"). Highest and lowest are by kWh/day and **leave out estimate → catch-up pairs**, which don't show a normal month.
- kWh a day by bill: one bar per bill, oldest on the left and newest on the right, for the latest 24 months at most (a missing bill keeps an empty slot for each month it leaves out; two bills that end in the same month both get a bar). When older bills are left out, the chart says so (the footnote in Simple, a note in Detailed). Puerto Rico summers are the AC peak, so each AC season (Jun–Oct) shown is shaded. An **estimated bill and its catch-up both count as their combined kWh ÷ combined days**, so one guess doesn't make one month look too low and the next too high. The bar for the Highest bill is highlighted. Months known only from a bill's printed history (§3.3) fill the empty slots and the months before the first bill, as lighter bars at the printed kWh ÷ the calendar month's days (a printed month has no reading dates); they never enter the KPIs, the trend or the year-over-year table.
- Year-over-year table: each month vs the same month a year earlier.
- **Tier split (required when the bill prints tiers):** base energy up to the tier threshold vs above it. Show for each bill and as averages **per rate period** (mixing periods would average two different prices):
  - avg kWh in tier 1, avg kWh in tier 2, avg total;
  - avg $ in tier 1, avg $ in tier 2, avg $ both;
  - the tier-2 premium in plain words, read from the rates: e.g. "every kWh above <threshold> cost ~0.6¢ more in the base charge", or, when both tiers share one rate, "there is no extra price above <threshold> kWh: every kWh costs the same base rate". The split stays visible as long as the bill prints it.
- Benchmark line: a cited reference consumption for a Puerto Rico home (Q6, Q21), drawn in kWh a day. v1 uses EIA's 2023–24 average per residential customer, ≈460 kWh a month (≈15.1 kWh a day): each year's residential sales ÷ residential customers, the two years averaged, labelled "Typical PR home (EIA)" with its caveats (billed sales, so rooftop solar pulls it down; every account counts) (`reference/household-kwh.js`).

### 5.3 Readings (estimated vs actual)

- Timeline of every month marked **Actual / Estimated / Corrected**. Actual and estimated come from the printed reading-type marker. *Corrected* is **not** a reading type: it comes from a later bill's correction section, and the rebilled figures **replace** the original period rather than adding to it (see the profile's corrected-bills section).
- Count and share: "7 of 24 bills were estimated."
- **Catch-up pairs:** **every** estimated bill followed by an actual one is shown as a pair, with the catch-up's kWh/day as a multiple of the usual (the trailing 6-bill mean), e.g. in the samples 790 estimated → 2,080 actual, "1.75× usual". A fixed threshold is not used to decide whether to show it: the 1.4× rule first proposed would have missed the second sample pair (1.36×). Explain: *when the utility guesses low, the real usage lands in the next bill.*
- **Estimation cost:** split the pair's combined kWh across the two bills **in proportion to their days** (even daily use), price that split with **each bill's own rates** (tiers and riders), and compare with what was actually charged. This one method covers every case:
  - when tier rates differ, piling usage into one bill can push more kWh into the pricier tier;
  - when a quarterly rider change or a rate change falls between the two bills, the moved kWh are priced differently.

  When neither applies, the cost is **$0**; say so plainly. Samples: $0.00 for the pair with the same rates; $2.42 for the pair whose second bill had higher fuel and purchased-power rates.
- **Current-bill alert:** if the most recent bill is estimated, Home and Readings say so and suggest submitting a meter reading before the due date.
- Plain-language guidance: how to submit your own reading or request a re-read, and the right to object to a bill before the due date — using the channels and law named in the profile.

### 5.4 Costs (where the money goes)

- **Five pieces, everywhere on the tab:** base energy · fuel rider · purchased-power rider · subsidies and other riders · fixed charge. They are the five pieces the bill's own breakdown pie prints (when it prints one), so users can reconcile with paper, and each keeps one colour on every chart. Both base-energy tiers are one piece here: the tier split lives on Consumption (§5.2), and a sixth colour would add little (in the samples' second rate period both tiers cost the same).
- Doughnut for the selected bill (the latest by default; a bill picker, or a tap on a bar, selects another), with the total in the middle and each piece's $ and % beside it. Next to it, the share of the bill that goes to the two riders reset every quarter (fuel + purchased power).
- Stacked bar per bill (the last 24) in the same five pieces, with the rate-change marker and the corrected outline around the whole bar. Hovering (or tapping) a bar shows that bill's total and every piece's $ and %, so there is no separate per-bill table.
- **Every line item explained**, one card each, in both languages, with: what it is, who gets the money, how often the rate changes (fuel and purchased-power riders typically quarterly; others per rate order), and its average rate and $ over the uploaded bills. The generic roles are:

  | Role | Plain meaning |
  |---|---|
  | Fixed charge | Charged just for having the account |
  | Base energy (tier 1 / tier 2) | Cost of running the grid and plants (base tariff), possibly priced differently above a threshold |
  | Fuel rider | What was paid for the fuel burned to make your electricity — pass-through |
  | Purchased-power rider | Energy bought from private plants |
  | Municipal, subsidy and efficiency riders | Contributions and programs set by law or regulatory order |
  | Temporary riders | Charges a regulator adds for a limited time, e.g. during a rate review |

  The per-utility label, code and wording for each card come from the profile's line-item table.

- Rate history: a small line (sparkline) on each line-item card, the rate on every bill (the bill prints the rate, so this is exact), with the rate-change marker and a gap where a bill doesn't have the line. Line items absent from some bills get "Since <month>" / "Ended · <month>" chips and a flag at the top of the tab.
- **"What changed"** card for the latest rate change (only when bills on both sides exist; the same change Home's flag names): the first new-period bill's kWh priced with the last old-period bill's rates and with its own — "your <month> usage would have cost $X under the old prices vs $Y now" — with the same two %s as Home (leaving out fuel and purchased power, and with every charge), and a before/after table of every rate behind "Show …".
- **Switchover note** on that card: when a bill's period started before the rate change's effective date (from the profile) but was billed wholly at the new rates, say so — "your <month> bill charged all <N> days at the new prices, including <D> days before <effective date>; a day-by-day split would have been about $<diff> less" — computed from the user's own bill. The split prices the days before the effective date at the previous bill's rates and the rest at this bill's: fixed charge, base energy (its threshold prorated by days too) and the riders that don't move quarterly; fuel and purchased power are left as billed. Samples: 20 of 30 days, about $5.75 less. Informational, not an accusation.
- "Why can they charge this?" (§7) sits collapsed at the end of the tab, with links to the regulator and the consumer advocate.

### 5.5 Fuel Check

Answers "does what we pay for fuel track the market?" — carefully, because **the bill never says how much fuel was bought or at what price**; it only prints the fuel rider's rate in $/kWh. So:

- **Key numbers** (Simple: four tiles; Detailed: sentences): the latest fuel rider, its change since the first bill, Brent's change over the same months, and whether the rider follows oil prices.
- **One chart, every line indexed to 100 at the first bill**: the fuel rider (charge-group colour) and Brent by default. "Compare with" toggles add the purchased-power rider (its charge-group colour), Henry Hub natural gas, No. 2 diesel and WTI. Market lines are ink lines told apart by dash pattern and labelled at their ends, so the two riders are the only colours. This replaces the two charts first planned (fuel rider and purchased-power rider each against the indices): one chart with toggles is simpler, and the purchased-power rider is one tap away.
  - Market series and what they stand for (the profile's generation-mix section maps them to plants): **Brent** stands in for No. 6 residual fuel oil, which oil-fired steam units burn — EIA suspended its residual fuel oil prices in 2022 (surveys EIA-782A/C), so there is no current monthly series; **No. 2 diesel** (New York Harbor heating oil) for combustion turbines; **Henry Hub** as the proxy for LNG and gas-indexed contracts; **WTI** as a second crude reference.
  - **Coal** (Q4, off by default) is not included yet: no monthly coal price series has been sourced. It is added when one is.
  - No rate-period band on this chart: rate periods are defined by the fixed charge and base rates, which the fuel and purchased-power riders are not part of, so a "New rates" band here would suggest the fuel price changed with the rate order.
  - _Decision (Q4): the series groups are stored; the owner expressed no preference, so defaults follow the recommendation._
- **Delay** (needs ≥ 12 bills): the lag 0–4 months with the highest correlation between the rider and Brent (§6), said in words — "follows closely, about 2 months behind" (r ≥ 0.7), "loosely" (r ≥ 0.4), or "no clear pattern" below that, with the reason (fuel bought ahead, charge reset quarterly). Detailed also gives the correlation.
- **Implied fuel cost estimate (Q5: included)**, labelled **"Estimate"**: a shaded range per bill between an efficient gas plant at the bottom (Henry Hub + an optional shipping adder, × the combined-cycle heat rate) and an oil plant at the top (Brent per barrel ÷ residual fuel oil's heat content, × the oil steam heat rate), with the fuel rider drawn over it. Chips count the bills inside, above and below the range. A range rather than a generation-mix slider, because no official split of the public plants' oil and gas use was found, and the range needs none. Defaults (EIA 2025 tested heat rates: oil steam 10,319 and gas combined cycle 7,535 Btu/kWh; residual fuel oil 6.287 MMBtu/bbl; shipping $0 because no official figure was found) live in `reference/heat-rates.js` with their sources; every one is shown and editable under "Show the assumptions", with a reset. Edits stay in memory for the visit. A fuel rider persistently above the whole range is the strongest signal the app can give; it still is not proof.
- **What this can and cannot prove** (shown on the tab, not hidden): a divergence (fuel rider rising while fuel falls) is a reason to look at the regulator's fuel-reconciliation proceedings, not proof of overbuying. Link to the regulator and consumer advocate named in the profile.
- **Show the monthly figures**: each bill's fuel rider next to the market prices of its month (Detailed adds the market month, the purchased-power rider, WTI and diesel).

Each bill is compared with the market month its period's midpoint falls in. Fuel data is **stored in the repo** (`fuel-prices/eia-monthly.js`, 36 months, monthly), sourced from EIA, with provenance fields; refreshed by a documented script, not by the app at runtime (see §8). Settings shows which months it covers and when they were checked.

### 5.6 Settings

Opened from the gear icon, not a tab. Sections, in order:

- **Language**: English or Español, the same setting as the header's gear menu (a first visit follows the browser).
- **Explain**: on = Detailed, the same setting as the header's Explain button; the card's button reads **Turn on** / **Turn off** (the bulb lit for Turn on), and its text says what each state shows.
- **Your data**: what is loaded (example bills or the user's own, with the count); **Load example bills**, offered only while nothing is saved (they would replace the user's own bills, and once loaded they are already there; the loader itself refuses with any bills saved, #171); **Add bills** (PDFs only, each reviewed before it is added; any other file is named and turned away, #63); **Erase data**, after a confirmation. Above the buttons, **In this browser right now** (#99) lists what is saved for this visitor, as counts and names only, never a figure, date or code value: **Bill data** ("From 24 bills", "Numbers only, PDF files discarded."; "From 24 example bills", "Invented, not yours"), **Account code** (how many account keys: 1 for the user's own bills, 0 for example bills), **A random code** (the salt: 1 once the user's own bills were added, 0 otherwise), **Settings** (Language, Explain and Tips seen, each when saved) or **None** for each when nothing is saved. It is read from what is stored, so it follows adding bills and Erase data; it ends with **See where it's kept →** (privacy page 3). Privacy page 1's blue note ends with **See what's saved →**, which opens Settings at Your data. The Word guide defines **Random code**.
- **Fuel price data**: which months the fuel prices cover and when they were checked.
- **Privacy**: "Your bill information never leaves your browser", then the three privacy pages as numbered links joined by a line (§5.8). The copy says the bills' data or numbers are kept, never the bills themselves (#206).
- **About**: the version and the not-affiliated note.

### 5.7 Latest changes

Opened from the **Latest changes** link in the footer, right after the version (`EnergíaPR vX.Y.Z · Latest changes`), not a tab. It needs no bills and reads the same with Explain on or off, so the header shows no Explain button on it (the setting is untouched and the button returns on the next page). Spanish: **Últimos cambios**. Its address is `#/changes` (it was **What's new**, at `#/whatsnew`, before #185).

- **The list**, grouped by the day the versions came out (#185): one heading per day, newest first, with its date ("Nov 19, 2026", the same order in Spanish: "Ene 5, 2026") and how many versions came out that day ("5 versions", "1 version"). Under it, that day's versions, newest first, each with what the person notices, every line tagged **New**, **Improved**, **Fixed** or **Removed** (icon and label, so colour is never the only signal), and its number (`vX.Y.Z`) in a grey pill on the right (#214). The pill sits on the right of the first tag's row, and each line's text runs full width under its tag, on a computer and on a phone alike (#267; on a computer the pill had its own column and every line wrapped before it). The version in use shows a green dot and **Live** (**En vivo**) before its pill, with no tooltip; screen readers hear **Current version (live)** (**Versión actual (en vivo)**) (#214; it was a dot with that tooltip in #202). A version with nothing visible is left out, so the numbers can jump (v0.15.0 → v0.16.0), and a day left with none has no heading (#253). The one exception is the version in use: it always shows, with **Live**, so Live, the **Last update** card and the footer always show the same version; when it has nothing visible it shows one general line, the same for every such version: "Maintenance and minor fixes. Nothing changes for you." ("Mantenimiento y arreglos menores. No cambia nada para ti.", #247), with the pill on its own row above it, and it drops out once a newer version is in use. Changes with no version (docs, workflows, tools) never appear. It shows the newest 15 of the versions it lists, plus any more from the same day as the 15th, so the last day is always complete. A version's date is the day it was set in Puerto Rico (AST, UTC−4; `CONTRIBUTING.md` §4); no time is shown, and there is no "Today" or "Yesterday". Beside the title, in muted text like a day's count, the number of versions shown: "18 versions" ("1 version" for one; Spanish "18 versiones", "1 versión"); there is no note line under it (#202).
- **Scorecards** (#202), four cards between **Back** and the title: **Last update** (the newest version the list shows, on the live site the version in use (#253), with "Today", "Yesterday" or "N days ago" under it, from its date against today in Puerto Rico; no date, since the list has it), **New** (the New lines), **Improved** (the Improved lines) and **Fixes** (the Fixed lines), each with its tag's icon (sparkles for New, #214), each counted over the versions the list shows (the newest 15 and the rest of that day), so every number can be found by scrolling, with "in the last N days" under each ("in the last day" for one), N being the dates the list shows (counting a fixed 30 days was tried and dropped: it reached versions the page doesn't list). Removed lines and a branch's preview don't count; a zero shows "0". Counted from `js/latest-changes.js` only: nothing is fetched (counts from GitHub were considered and decided against).
- **Entries** live in `js/latest-changes.js`, one per version, in both languages. Every pull request that changes the app adds its entry at the top, unversioned; the version commit before merging sets its version and date (`CONTRIBUTING.md` §4 and §7). On a pull request's branch the unversioned entry shows above the list as **Preview of PR #N · Not released yet** (the title is the same in Spanish), outside the 15; `tools/check_app.py` fails when the newest versioned entry doesn't match `index.html`.
- **After a release**: a blue dot after the footer link, only when a version the person hasn't seen has something they can see (a **New**, **Improved**, **Fixed** or **Removed** line, #196); a release with only behind-the-scenes work lights nothing, but a visible one released before it still does. Opening the page clears it until the next such release. There is no pop-up card (it was removed in #196). Only with the person's own bills loaded: with example bills there is nothing to catch up on. The version someone adds their first bills on counts as seen, so it isn't announced to them then or on later visits; the next release is. Someone whose bills were saved before Latest changes existed sees it once.
- **Saved**: one value, the last version seen (`changesSeen`; on a branch, the pull request's number), written with the first own bills and when the page is opened, in the browser only, removed by Erase data.

### 5.8 Privacy pages (`#/bill-preview`, `#/privacy-use`, `#/privacy-stored`; not tabs)

Three short pages that show, on an example bill, what the app reads, how and where it uses each number, and where everything is kept. Built 2026-11 (`js/views-bill-preview.js`, `js/views-privacy-use.js`, `js/views-privacy-stored.js`); the owner agreed the design in the "Privacy pages final" canvas (2026-11-17, desktop and phone, English and Spanish), replacing the single Bill Preview page agreed on 2026-11-09.

- **Ways in.** Settings → Privacy: "Your bill information never leaves your browser. Read more in the following pages for a full explanation on how data is handled through this website:", then the three pages as numbered links joined by a vertical line. Settings → **Your data** adds "See where they're kept →" (page 3) to its summary line. The welcome card's companion, under it, is a close-up of the top of page 1 (`BillPreview.peek`, drawn by the same code as page 1, so it can't drift: name as a black box, account number as a grey code, period, total and usage in green; no badge numbers) with a key in the order the marks appear (Never read, Turned into a code, Saved in this browser): pointing at a row or focusing it lights only its marks, a tap toggles it on phones; **See the whole example bill →** under the key opens page 1 (#106, reworked in #107). The footer's right side on every page, the PDF review page included, links to page 1 as "Privacy" ("Privacidad"). Leaving the review page keeps the bills being reviewed (in memory until Save, Cancel or Clear everything).
- **Moving between them.** Each page opens with **← Back** (to the page the reader came from before entering the three pages, in this tab, or Settings when opened directly; moving between the pages keeps it, so Back never swaps between two of them; `PrivacyNav.back`), "Privacy · n of 3" and its title, and ends with the previous page on the left and "Next: …" on the right (`PrivacyNav`).
- **Explain is always on** on all three (`detailLocked`): the header's Explain button shows on, lit and locked ("Always on for this page") without touching the saved setting.

**1 · What do we read from a bill?** (`#/bill-preview`)
- **The drawing.** The profile's bill, redrawn in HTML (not an image, not a PDF: Q2 stands) from a synthetic sample, with no utility logo and an "EXAMPLE · EJEMPLO" watermark on every page. Every field carries one of four marks with a numbered badge: **saved** (green outline: saved on this device as printed), **code** (grey box with a lock: read once, turned into a one-way code, discarded), **never** (black box: never read; nothing is drawn underneath), **skip** (dimmed: not read, because the app works it out itself or can't read it yet). Printed labels stay in the utility's language; everything around them is translated.
- **Viewer.** The whole drawn page shows, with no scroll bar inside the card; Fit fills the width, and on phones the viewer runs edge to edge. Thumbnails (a bar per mark in its status colour) and zoom (− % + Fit) sit at the top of the side column, in a row above the drawing on phones; pinch, double-tap, Ctrl + wheel and the keys + − 0 also zoom, and dragging pans. Page 1 with the account number the first time; leaving and coming back in the same tab returns to the page and field left, and a reload or a new tab starts on page 1. The place is kept in memory only, never in storage or the address.
- **Panel**, sized to its content, follows the mark being pointed at (hover once the pointer has moved on the page, so a pointer resting where the link to the page was selects nothing; tap, or keyboard focus on its badge): a grey line with only the pages the field is on ("Page 1", "Pages 1 and 3", "Pages 1, 2, 3 and 4"; "Not on the bill" or "Made by the app" for the two fields not printed), the number and name, a status pill, one or two plain sentences, "How it works, on page 2 →" for the code fields, and ‹ n of 16 › through every field (turning the page when the next field is on another). On phones it is a bottom sheet opened by a tap. Then the page's counts per status, and **Not printed on the bill** (the PDF's file name, the bill codes) as numbered rows that open the panel too.

**2 · How and where do we use the data from a bill?** (`#/privacy-use`)
- **From your bill to the pages.** Desktop: each number the app keeps on the left, joined by lines to the pages that use it on the right. The 13-month history (field 14) goes to Home and Consumption. Pointing at a number (hover, focus, tap) draws its lines 4 px in the accent colour on top of the 1.5 px grey ones; the page boxes are opaque plates over every line, and pages not released yet show their content faded with "Not released yet" and dashed lines. Phones: a grid with one row per number, one column per page (icons, with a key underneath) and a dot where the page uses it. A blue note says what the selected number is for.
- **The three codes**: Account code (PBKDF2-SHA-256 of the full number with the browser's salt), Bill code ("same bill?", SHA-256) and Information code ("same version?", SHA-256), each as made from → scrambled → saved, with the real result for an invented account number and the example bill (`js/bill-hash.js`). The user's own account code is never shown.
- **Your data is…** never sent anywhere, never used to identify you, never mixed with anything else, never kept longer than the pages need.

**3 · Where is the data stored?** (`#/privacy-stored`)
- **The whole picture.** A flat SVG diagram of eight numbered pieces: GitHub Pages ①, your device ②, your PDF ③ (read once, then discarded), your browser ④, EnergíaPR running ⑤, this site's storage ⑥ (locked), the database ⑦ (IndexedDB `utility_bills_db`) and the notepad ⑧ (localStorage `utility-bills.*`). Redrawn top to bottom on phones. Pointing at a piece fills a panel beside it (number, name, one line, "What that means for you", ‹ n of 8 ›); moving off the picture clears the highlight and keeps the panel. On phones the panel is a bottom sheet with ‹ › and Close, closed until a tap.
- **Where your data goes when you…** add a bill, look at a page, change a setting, close the tab, erase data: a table that refers to the picture's numbers, then "Nothing reaches the internet ①."
- **Check it yourself**: where to look in the browser's developer tools (Application → IndexedDB → `utility_bills_db` → `bills`, Local storage, Network), next to a drawing of that window with the example bill as the first record. On phones, one line says to do it on a computer.
- **How to erase your data**: Erase data (in Settings), or clear this site's data in the browser.

**The field map** (`js/billmap-luma.js`, the utility profile's) is the single source for page 1's marks and counts and page 2's codes: each field names the model paths it keeps or drops, and `tools/check_bill_hash.js` fails when the map and `Fingerprint`'s whitelists disagree or when the codes shown are not what the app computes, so the pages can't go stale quietly. Another utility profile would bring its own drawing and map.

### 5.9 First-visit tips

A short tour of the controls, one card per control, each with a title, one or two sentences, a count ("1 of 2"), × (close), **Skip tips**, **Back** (from the second card) and **Next** (**Done** on the last):

1. **Add bills**: what to add, and that bills are read on the device and nothing is uploaded.
2. **Explain**: the light bulb shows and hides the explanations.
3. On desktop, **the data tag**: what "Example bills" or "Your bills" means (the card says whichever the tag shows). On phones, which show no tag (#213), **the pages**: the bar at the bottom of the screen moves between them, and the page you're on is in the dark circle.
4. **The gear menu**: language, Word guide and Settings.

A card shows only once its control can be on screen. A **first visit** opens on the welcome screen, where there are no bills yet, so the tour shows **Add bills** (on the welcome card's blue button), on phones **the pages**, and the **gear**. The first time bills are on screen (example or the user's own), it picks up with **Explain** and, on desktop, the **data tag**. A visit that already has bills, such as someone who added bills before the tips existed, sees all four at once. Someone who finished the tips at one width and comes back at the other sees only the card they haven't seen (the pages on a phone, the tag on desktop).

The tour stays open while the person uses the app: clicks elsewhere and other pages don't close it, and adding bills mid-tour is fine. It never starts on the PDF review page, the bill editor or the privacy pages, and hides there, coming back after them: the first two have their own pinned Save bar where the phone sheet would go, and on the privacy pages Explain is locked on, so its card would explain a button that can't be switched there (`Tour.away()`). Only **Done**, **Skip tips**, **×** and **Esc** close it. Done saves the cards just shown (so the cards that need bills still come with the first bills). Skip tips, × and Esc save them all, so no more tips show. Saved as one setting, `tourSeen` (`lsSet`, the ids of the cards seen), listed as **Tips seen** under Settings → Your data → **In this browser right now** (and enough on its own to enable **Erase data**), which removes it with the rest, so the tips show again after it, also when the tips are open at the time; an Erase data that fails puts it back. Explain on or off doesn't change the tour. It doesn't start while a "What's new" tip is on screen (#153). Look and placement: `docs/VISUAL-DESIGN.md` §4.

---

## 6. Calculations reference

| Metric | Formula | Notes |
|---|---|---|
| kWh/day | `kwh / days` | Always compare per-day; bill lengths vary 29–32 days |
| All-in $/kWh | `charges.current / kwh` | Matches the bill's printed average $/kWh within rounding, when printed |
| Tier-1 kWh | `min(kwh, threshold)` | Threshold is read from the bill, not hard-coded |
| Tier-2 kWh | `max(kwh − threshold, 0)` | |
| Rider share | `clause.amount / charges.current` | |
| Trend | OLS slope over last 12 months of kWh/day | Report as words, not numbers, unless "details" is open |
| YoY | `(kwh_m − kwh_{m−12}) / kwh_{m−12}` | Also cross-check against the bill's own printed % |
| Estimation cost | `Σ charged(pair) − Σ price_b(kwhEven_b)`, with `kwhEven_b = (kwh_est + kwh_next) × days_b / (days_est + days_next)` rounded to whole kWh (as bills count them; the other bill gets the rest) and each bill b priced at its own tiers and riders, each line rounded to the cent | Covers tier, rider and rate-change effects in one formula |
| Catch-up pair | every estimated bill whose next bill is actual; `factor = kwhDay_next / mean(kwhDay over the 6 bills before the estimate)` | Always shown; the factor is displayed, not used as a filter |
| kWh a day by bill | each bill's kWh/day, oldest to newest, latest 24 months, with an empty slot for each month a gap (Calc.gaps) leaves out; an estimate and its catch-up both use `(kwh_est + kwh_next) / (days_est + days_next)` | `Calc.timeline` |
| Rate-change % | `price_new(k) / price_old(k) − 1` over fixed + base + riders except fuel and purchased power, k = kWh of the first new-period bill | Home flag, §5.1 |
| Cost pieces | Σ line amounts per piece (base, fuel, purchased power, subsidies and other, fixed); shares over this period's charges | Costs, §5.4. Pieces add up to the charges |
| Switchover split | days before the effective date `d`; `k_old = round(kwh × d / days)`; each part priced at its own rates with the fixed charge and threshold × `d / days`, fuel and purchased power left out; `diff = charged − split` | Costs, §5.4 |
| Bill's market month | the month containing `start + floor((days − 1) / 2)` | Fuel Check, §5.5 |
| Fuel lag | argmax over lag ∈ 0..4 of corr(fuelRider_t, index_{t−lag}); "closely" r ≥ 0.7, "loosely" r ≥ 0.4, else "no clear pattern" | Needs ≥ 12 bills to show |
| Implied fuel cost | oil: `brent / 6.287 × heatRate_oil / 10⁶`; gas: `(henryHub + shipping) × heatRate_gas / 10⁶` ($/kWh generated) | Fuel Check "Estimate", §5.5. Assumptions in `reference/heat-rates.js` |

---

## 7. "Why are they allowed to charge riders?" (explainer content)

The structure is generic; the names, laws and contacts come from the profile. It reaches the user in full on the Costs page, collapsed at the end (§5.4), and in part in two other places: the Word guide (regulator, rider, fuel and purchased-power charges, consumer advocate) and Readings' help card (how to send a reading, and how to object to a bill before its due date).

1. **Who sets the rates.** Which company operates the grid, which runs generation, who owns the assets, and which **regulator** approves every rate. The utility cannot invent a charge.
2. **Base rate vs. riders.** The base tariff (fixed charge + energy charges) changes only through a rate case. Costs that move month to month — fuel, purchased power — are recovered through regulator-approved **riders**. They are *pass-throughs*: the utility is supposed to recover exactly what it spent, reconciled periodically (over-collections are credited back, under-collections added).
3. **Each rider has a law or order behind it**: municipal contributions, statutory subsidies, efficiency programs, temporary measures during a rate review.
4. **Your rights.** How to object to a bill before its due date and request an investigation, what protects service while an objection is pending, and who to contact.

### 7.3 The bill changes over time — design implication

Utilities change their rates and sometimes their bill layout; each observed format is recorded as a rate period in the profile. LUMA's switch on July 1, 2026 is the worked example: fixed charge doubled, two base tiers became one flat rate, two temporary riders were removed, the remaining riders were repriced, with the same layout and labels (details and rates in `docs/BILL-FORMATS.md`). Therefore:

- the parser is **label-driven and version-tolerant** (unknown riders → `OTHER`, never fatal; a label may appear twice with different rates if a period is ever prorated; a bill's format follows the rule the profile records — for LUMA, its issue date);
- every average involving rates is computed **per rate period**, and every time chart marks rate-period boundaries;
- the Costs tab shows line items that *exist in at least one bill*, with a gap in the rate line where a bill doesn't have one, and annotates "charge ended" / "charge started";
- `docs/BILL-FORMATS.md` keeps one entry per observed format per utility, with public rates only.

---

## 8. External data

| Dataset | Source | Stored where | Refresh |
|---|---|---|---|
| Crude (Brent, WTI), No. 2 diesel, Henry Hub | EIA monthly averages, read from FRED (which republishes the EIA series as plain CSV, no key) | `fuel-prices/eia-monthly.js` (committed, with `source`, `eia_series`, `fetched_at`; JavaScript, not JSON, so the app also works from disk) | `tools/fetch_fuel_prices.py` run by the maintainer; app never fetches at runtime (keeps it offline and privacy-clean). Optional "check for newer data" button later. No. 6 residual: EIA suspended its prices in 2022 (Brent stands in). Coal: not sourced yet. |
| Heat rates, fuel heat content | EIA Electric Power Annual Table 8.2; EIA Monthly Energy Review Appendix A; EIA Units and calculators | `reference/heat-rates.js`, each value with its source and year | Manual |
| Typical Puerto Rico household kWh (the Consumption benchmark, Q21) | EIA Electric Power Annual, Puerto Rico residential sales and customers, 2023 and 2024 | `reference/household-kwh.js` (JS so `file://` works), with source, date and retrieval date per row | Manual |
| Definitions and the readings help card | Regulator orders, the bill's explanatory page, consumer-rights law (per profile) | `js/i18n/*.js` | Manual, cite |

No fabricated numbers: every reference value carries a source URL and date in `reference/`, and the UI names the source next to the figure (the benchmark's note says EIA and the years). Fuel prices and heat rates are stored with their sources (`fuel-prices/eia-monthly.js`, `reference/heat-rates.js`); appliance figures are not stored yet (§12.2).

---

## 9. Internationalisation

- `js/i18n/<area>.js`: `core.js` (shell, shared labels, definitions) and one file per page, each `I18N.add({ en: {…}, es: {…} })`. JavaScript rather than JSON so the app also runs from `file://`. `t('key', {vars})` and `tHtml()` (which allows `**bold**`); plurals are separate `.one` / `.other` keys.
- A first visit follows the browser (`es` when its first language is Spanish, `en` otherwise); the language is changed in Settings; the choice is stored in localStorage.
- Numbers/dates use `Intl.NumberFormat` / `Intl.DateTimeFormat` with the active locale (`en-PR` / `es-PR`); currency always USD.
- Bill labels stay in the bill's own language in the parser (that is what the PDF says) and are mapped to i18n keys for display.

---

## 10. Samples (synthetic)

`samples/bills/` holds **24 synthetic monthly bills** (periods Oct 2024 → Oct 2026, files `2024-11.json` … `2026-10.json`, named by period-end month as the utility labels them) in the §4 JSON model, generated by `tools/make_samples.py` against the LUMA profile. They follow that profile's structure, labels and arithmetic, **covering both of its formats** (20 × F1, 4 × F2; the bill spanning the rate change is billed wholly at the new rates, per the profile), but **everything in them is invented**. They include: two estimated months each followed by a catch-up actual (one per format), one corrected bill (Jan 2026 cancelled and rebilled by the Mar 2026 bill), quarterly fuel and purchased-power rider drift, two temporary riders that start and later end, and two unpaid months that carry a balance forward. Σ line items = current charges in every file (checked by `tools/check_samples.py`). Their periods follow LUMA's convention: each starts on the previous bill's reading date (so consecutive bills share a date) and `days` counts the days between the two dates (`docs/BILL-FORMATS.md`, Layout differences recorded).

A combined `samples/bills.json` (array) lets the app's **Try with example bills** button (and Settings → **Load example bills**, while nothing is saved) load them with one fetch; it stays the answer key every check compares against.

`samples/pdf/` holds the same 24 bills as **example PDFs** (Q2, revised 2026-11-09, #64), so anyone can try **Add your bills** and the review page without a bill of their own. `tools/make_samples.py` writes them from `samples/bills.json` through the text layout `tools/check_parser.js --print` renders, with page 4's 13-month history drawn from the positioned items `--items` gives (`tools/samplepdf.py`; every sample prints 13 months, the 12 before the first period invented for the history only, #141): plain text PDFs on US Letter with no logo or utility styling, an invented name, account and meter, and **"EXAMPLE BILL - NOT A REAL BILL · FACTURA DE EJEMPLO"** across the top of every page plus a large diagonal mark. `tools/check_samples.py` checks that every file there is byte for byte one the generator writes (so a real bill can't sit there unnoticed), and `tools/check_app.py` reads each back in the browser and parses it to its sample, history included. The example PDFs are made from the same samples, so they prove only that the parser reads the layout the project wrote down, not that real bills look that way. The button keeps loading the JSON: instant and offline, where reading 24 PDFs needs pdf.js from its content network.

---

## 11. Out of scope for v1

Net-metering (solar) bills, tariffs other than the profile's general residential one, utilities without a profile, OCR of photos, multi-account households, server sync. Each is a candidate for a later minor version.

**Never:** an AI analysis tab (owner decision Q12), runtime network calls, storing the customer name, address, account number (whole or in part) or meter number, committing real bill data.

---

## 12. Not built yet

Designed and decided, **not in the app**. §1–§11 describe only what is built. Each page here is built in its own PR (Big Consumers is shelved), and when one merges, its part moves up into §5 and the other sections it touches. Visual design for these pages is still open (`docs/OPEN-QUESTIONS.md` Q20).

### 12.1 Big Consumers (separate tab)

Static reference table of the **top 10 electricity users in a Puerto Rico home**, computed at the **user's own all-in $/kWh** from their bills (falls back to the island average when no bills are loaded):

| Appliance | Typical watts | Typical hours/day (PR) | kWh/month | $/month at your rate | Share of your average bill |

Candidates (to be sourced, Q6): central AC / mini-splits, window AC units, electric water heater, refrigerator, clothes dryer, electric stove/oven, pool pump, washing machine, lighting, TV/entertainment, desktop computers. Each row has a one-line saving tip. Sort by $/month. A slider "hours per day" per row lets the user personalise.

### 12.2 Smaller pieces

- **Reference data** for Big Consumers:

  | Dataset | Source | Stored where | Refresh |
  |---|---|---|---|
  | Appliance table | The utility's consumption calculator, EIA RECS, DOE | `reference/appliances.json`, with citations per row | Manual |

- **Settings**: a theme choice (only once a dark palette is designed, Q19).
