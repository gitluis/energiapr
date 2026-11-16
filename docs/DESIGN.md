# EnergíaPR — Functional Design

> Status: **v0.1 — design only, nothing implemented.** Owner decisions of 2026-11-02 (Q1–Q14) are folded in; anything still open is in `docs/OPEN-QUESTIONS.md`.
>
> This document describes *what* the app does and *how it reasons about a bill*, in terms that hold for any residential electricity bill. Everything specific to one utility (page layout, printed labels, reading markers, rider names and rates, rate changes, corrections, contacts) lives in that utility's **profile** in `docs/BILL-FORMATS.md`. The first and, for v1, only profile is **LUMA Energy (Puerto Rico)**.
>
> Visual design (layout, colours, typography, the Simple | Detailed views and the definitions panel) is in `docs/VISUAL-DESIGN.md`, locked 2026-11-03 for Home, Consumption and Readings. The other tabs get their visual pass later.

---

## 1. Purpose

Puerto Rico households get a monthly electricity bill whose total is driven largely by riders: charges they did not choose and cannot easily audit. EnergíaPR lets a household drop in every bill they have (one or two years) and answers, in plain language:

1. **How much electricity do we use, and is it going up or down?**
2. **What exactly are we paying for, line by line, and why is the utility allowed to charge it?**
3. **Were any of our bills based on an *estimated* reading instead of a real one — and did that cost us money?**
4. **Does the fuel cost we are charged track what fuel actually cost on the market?**
5. **What in a typical Puerto Rico home eats the most electricity, and what does it cost *us* at *our* rate?**

The audience is a non-technical adult who does not know what a watt is. Every number on screen must either be self-explanatory or sit next to a one-sentence "what does this mean" explainer.

---

## 2. Constraints (non-negotiable)

| Constraint | Consequence |
|---|---|
| **Zero-install, browser-native** | `index.html` + `js/*.js`, CDN libraries only, no build step, no server. |
| **Nothing leaves the machine** | Bills contain name, address, account number. All parsing and storage is local (IndexedDB/localStorage). No analytics, no uploads, no runtime network calls; fuel prices are committed reference data (§8). **No AI tab, ever** (owner decision Q12). |
| **Bilingual** | Every visible string goes through `t(key)`. A first visit opens in Spanish when the browser's first language is Spanish and in English otherwise; the language is then changed in Settings and persisted. |
| **Hosting** | GitHub Pages from `master` once the owner switches it on (not yet; that site will be public even though the repository is private, and will serve every file on `master`, docs included; bills still never leave the browser), plus opening `index.html` locally, which is how the app runs until then and stays a supported fallback (pdf.js worker must load on `file://` or fall back to the main thread). |
| **Simple first, detail on demand** | Each tab opens in the **Simple** view: key numbers, one chart and short notes. A header switch labelled **More detail** (Simple \| Detailed, Q18) swaps in the descriptive version: plain sentences, comparisons and method notes. A definitions panel (book icon) defines every term, and tables live behind "Show …" expanders. Layout: `docs/VISUAL-DESIGN.md`. |
| **No real bill data is committed** | `samples/` is synthetic (see §10). Real bills stay outside the repo and `*.pdf` is git-ignored. No figure from a real bill (consumption, amounts, billing periods) appears in the docs either. `fuel-prices/` and `reference/` hold public, cited data only. |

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
| **C. CSV/JSON import** | Documented schema (§4), spreadsheet template | Power users, bulk | Not "average person" |

**Decision (Q1):** A is the primary path, with **every parsed bill shown in a review card the user confirms** (values pre-filled, editable). B is the fallback the review card already gives for free; C is the export/import of the internal model. OCR (Tesseract.js) is out of scope for v1. Synthetic PDFs are **not** built (Q2): the owner tests the parser against his own bills locally, which are never committed.

_Built in v0.5.0:_ `js/pdf-text.js` (pdf.js on demand, lines rebuilt by position), `js/parser-luma.js` (labels from the profile, every miss a `parse:<field>` warning), and the review page `#/import` (`js/views-import.js`): one editable card per PDF, an adds-up check, Save / Leave out / Cancel. Saving goes through the same intake and fingerprints as any import (§3.3): the account number is handed over once and never stored, a bill already here is skipped and a changed one asks first. The printed 13-month history is not parsed yet (page 4 shows the reading type by colour only, and its text layout is unverified).

### 3.3 Data hygiene the importer must do

- **Duplicate detection**: every bill gets two fingerprints (`js/fingerprint.js`), both SHA-256:
  - **Bill fingerprint** = utility profile + account key + period start + period end. It answers "is this the same bill?".
  - **Content fingerprint** = kWh + this period's charges + reading type. It answers "is it the same version of that bill?".
  - Same bill, same content → **skipped** ("You already added this bill"). Same bill, different content → the utility corrected or reissued it, so the user is **asked once per import** whether to replace it; "no" (or Esc) keeps what is stored. A bill that starts on the same day as a stored one but ends on another day counts as that bill reissued, never as a second bill for the month. Nothing is ever double counted.
  - Amounts stay out of the bill fingerprint on purpose: a corrected bill would otherwise look like a new bill.
- **Gap detection**: missing months in the sequence → flag on the Overview ("We have Feb and Apr but not Mar").
- **Overlap/inconsistency**: a bill's printed history disagreeing with another bill's itemised figure for the same month → flag, prefer the itemised (actually billed) figure.
- **Arithmetic check**: Σ line items must equal this period's charges; each line = kWh × rate within $0.01 rounding. Mismatch → warn (this is also how we catch parser errors).
- **Multiple accounts**: v1 supports **one account** per workspace and turns away bills whose account key differs from the one already there (Q7). A bill with no account number (a re-imported export, the samples) is taken as belonging to that account. Sample bills are never mixed into the user's own.
- **Redaction (Q14, revised Q24)**: nothing that identifies the customer is stored. At intake the customer name, addresses, account number (whole or in part), meter number and source file name are dropped; only a whitelist of account and meter fields survives (`Fingerprint.ACCOUNT_KEEP`, `METER_KEEP`), so a new identifying field can't be stored by accident.
  - **Account key**: the full account number is read in memory, turned into a key with PBKDF2-SHA-256 (200,000 iterations) and a random salt created in this browser, then discarded. The key only tells one account from another.
  - **It is a pseudonym, not anonymous data.** Someone holding both the key and the salt could still try every possible account number; the slow derivation makes that expensive, not impossible. So the key, the salt and the fingerprints stay in the browser: exports leave them out, and "Clear everything" deletes them.
  - A partial number (a last-4) is never keyed or stored: it has too few possibilities to protect.
  - Without Web Crypto (a page served over plain http) no key is derived; the number is still discarded and the bill is treated as having no account number.
- **Reading type** comes from the marker the bill prints next to the current meter reading (the profile defines the letters: actual, estimated, anything else `unknown`). If the printed history encodes reading type only visually (e.g. by colour), history months default to `unknown` unless another uploaded bill supplies that month's marker.

---

## 4. Internal bill model

One record per billed period. Money in USD, energy in kWh, rates in $/kWh. Field names are generic; rider `code`s and `label`s come from the utility profile (open enum).

```js
// Example values from the synthetic sample samples/bills/2026-02.json (LUMA profile, format F1)
{
  id: 'bill_2026-01-12',             // period start date — natural key
  source: { parsedAt: ISO, parserVersion: '1.0', billFormat: 'F1' },  // format = rate period in the profile; no file name
  account: { tariff: 'GRS', cycle: '09', key: '<64 hex>' },          // key: §3.3, absent when no account number was seen; never the number
  fingerprint: { v: 1, id: '<64 hex>', content: '<64 hex>' },        // §3.3: same bill? / same version of it?
  period: { start: '2026-01-12', end: '2026-02-11', days: 31, issued: '2026-02-11', due: '2026-03-16' },
                                     // LUMA: start = previous reading date, end = current reading date, days as printed (between
                                     // the two dates); consecutive bills share a date. The samples still count both ends (§10)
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
  history13: [ { ym: '2025-02', kwh: 1190, type: 'actual', costPerKwh: 0.2275 }, … ],  // printed history
  comparison: { sameMonthLastYear: { kwh: 1190, rate: 0.2275 }, prevMonth: { … } },  // printed comparison
  warnings: []                       // reconciliation / parse warnings, shown in the UI
}
```

Derived (never stored): effective all-in $/kWh = `current / kwh`; $/day; tier share; rider share; fuel share; **rate period** (bills grouped by identical fixed charge + base rates; the profile names them, e.g. F1/F2).

Rider codes are an **open enum** — the parser keeps any rider line it does not recognise with `code: 'OTHER'` and its printed label, so a new rider never silently drops money.

---

## 5. The tabs

Six tabs plus Settings. Each tab: key numbers → one chart → "Show …" expander. The quoted sentences below are the **Detailed** view's copy; the **Simple** view (the default) shows the same facts as stat tiles, chips and one-line flags. Both views share their sections, order, charts and colours (`docs/VISUAL-DESIGN.md` §2, §8). Every tab also has the definitions panel (`docs/VISUAL-DESIGN.md` §3).

### 5.1 Home (Overview)

- "You used **N kWh** last month (**about X kWh a day**). That is **↑/↓ Y% vs the previous month** and **↑/↓ Z% vs the same month last year**." Compared with the loaded bills, so a corrected month counts with its rebilled kWh (§4: the rebilled period replaces the original); the bill's printed comparison is used only when that bill isn't loaded. No % is given against a bill with no kWh.
- "This period's charges were **$T**, which works out to **$R per kWh** all-in." Always this period's charges, never the total due.
- **Total owed shown separately** when it differs: "You also have **$P** carried over from earlier bills, so the total due is **$D**." Plain, non-judgmental, with where to ask the utility for a payment plan: its customer line from the utility profile, as a phone link. A carried balance never feeds consumption or cost averages.
- **Plain-language flags**, only shown when true:
  - "⚠ One or more of your bills was *estimated*, not read." → links to Readings tab
  - "⚠ There is a gap in your bills (missing: …)."
  - "ℹ Fuel cost is **X%** of your bill — the single biggest piece."
  - "ℹ Your utility's prices changed in **<month>**: leaving fuel aside, the same kWh now costs ~**N%** more." (shown once a rate-period change exists in the data; only the latest change, since "new rates since <month>" holds until the next one). **N** prices the first new-period bill's kWh twice, with the last old-period bill's rates and with its own: fixed charge + base energy + every rider **except the fuel and purchased-power riders**. Those two move every quarter anyway, and in the samples a fuel drop hides almost the whole change (+0.3% all-in vs +4.8% without them). The Detailed view says that fuel moved too.
- Chart: 24-month kWh bars (actual vs estimated hatched, as on the bill) with the all-in $/kWh line on a second axis and a **vertical "rates changed" marker** at each rate-period boundary — so a price jump is never mistaken for using more.
- A tiny "What is a kWh?" explainer: *one kWh = running a 1,000-watt appliance (a hair dryer) for one hour.*

### 5.2 Consumption

- KPIs: average kWh/month, average kWh/day (days-normalised — bills are 29–32 days), highest and lowest month, 12-month trend (linear slope in kWh/month, shown as "rising / flat / falling"). Highest and lowest are by kWh/day and **leave out estimate → catch-up pairs**, which don't show a normal month.
- Seasonality: average kWh/day by calendar month across years (Puerto Rico summers are the AC peak; the AC season, Jun–Oct, is shaded). An **estimated bill and its catch-up both count as their combined kWh ÷ combined days**, so one guess doesn't make one month look too low and the next too high.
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

- Stacked bar per bill: Fixed charge · Base energy tier 1 · Base energy tier 2 · Fuel rider · Purchased-power rider · everything else.
- Pie for the selected bill matching the breakdown the bill itself prints (when it does), so users can reconcile with paper.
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

- Rate history: a small line chart per line-item rate over time (the bill prints the rate, so this is exact), with the rate-change marker. Line items absent from a bill show "—" and are annotated "charge started" / "charge ended".
- **"What changed"** card for each rate change (only when bills on both sides exist): a before/after table of every rate, and the same kWh priced both ways — "your <month> usage would have cost $X under the old prices vs $Y now".
- **Switchover note** on that card: when a bill's period started before the rate change but was billed wholly at the new rates, say so — "your <month> bill charged all <N> days at the new prices, including about <D> days before <effective date>; a day-by-day split would have been about $<diff> less" — computed from the user's own bill, citing the rate order's wording. Informational, not an accusation.

### 5.5 Fuel Check

Answers "does what we pay for fuel track the market?" — carefully, because **the bill never says how much fuel was bought or at what price**; it only prints the fuel rider's rate in $/kWh. So:

- Chart A: **fuel rider $/kWh** (from bills) vs an index of market prices, both normalised to 100 at the first month:
  - Brent and WTI crude (USD/bbl)
  - No. 6 residual fuel oil and No. 2 diesel / heating oil (USD/gal) — what oil-fired steam and combustion-turbine units burn
  - Henry Hub natural gas (USD/MMBtu) — proxy for imported LNG and gas-indexed contracts
  - Coal — **off by default**, toggle on
  - Which series map to which plants is part of the profile's generation-mix section.
  - _Decision (Q4): all four series groups are stored; the owner expressed no preference, so defaults follow the recommendation._
- Chart B: **purchased-power rider $/kWh** vs the same indices (private plants are often fuel-indexed).
- Readout: correlation and **lag** (fuel is bought and reconciled periodically, so the fuel rider follows the market with a delay of a few months; the app finds the best-fitting lag and says so in words: "Your fuel charge follows oil prices with about a 2-month delay").
- **Implied fuel cost estimate (Q5: included).** Market price × assumed heat rate → expected fuel $/kWh, drawn as a shaded band next to the fuel-rider line. Defaults: oil steam units ≈10,500 BTU/kWh, gas combined-cycle ≈7,500 BTU/kWh, a generation mix slider, and a delivery/logistics adder. Every assumption is visible and editable, sourced in `reference/heat-rates.json`, and the panel is labelled **"Estimate"**. A fuel rider persistently above the whole band is the strongest signal the app can give; it still is not proof.
- **What this can and cannot prove** (shown on the tab, not hidden): a divergence (fuel rider rising while fuel falls) is a reason to look at the regulator's fuel-reconciliation proceedings, not proof of overbuying. Link to the regulator and consumer advocate named in the profile.

Fuel data is **stored in the repo** (`fuel-prices/eia-monthly.json`, 36 months, monthly), sourced from EIA, with provenance fields; refreshed by a documented script, not by the app at runtime (see §8).

### 5.6 Big Consumers (separate tab)

Static reference table of the **top 10 electricity users in a Puerto Rico home**, computed at the **user's own all-in $/kWh** from their bills (falls back to the island average when no bills are loaded):

| Appliance | Typical watts | Typical hours/day (PR) | kWh/month | $/month at your rate | Share of your average bill |

Candidates (to be sourced, Q6): central AC / mini-splits, window AC units, electric water heater, refrigerator, clothes dryer, electric stove/oven, pool pump, washing machine, lighting, TV/entertainment, desktop computers. Each row has a one-line saving tip. Sort by $/month. A slider "hours per day" per row lets the user personalise.

### 5.7 Settings

Language (the only place to change it), More detail (on = Detailed, same setting as the header switch), theme (later: light only until a dark palette exists, Q19), data (import/export JSON, clear everything), fuel-data version (once the Fuel Check exists), privacy note ("your bills never leave this browser") with a link to the Bill Preview (§5.8).

### 5.8 Bill Preview (`#/bill-preview`; not a tab)

Shows, on an example bill, what the app does with every field it prints, and says plainly that EnergíaPR has no server: what it saves stays in this browser, on this device. Built 2026-11 (`js/views-bill-preview.js`); the owner agreed the design on a sketch first.

- **Ways in** (all labelled with the page's own title, "What we use from a bill"): Settings → Privacy; the welcome card's companion, a close-up of the top of page 1 (`BillPreview.peek`, drawn by the same code as page 1, so it can't drift: name as a black box, account number as a grey code, period, total and usage in green, each with its badge) that is one link, **See the whole example bill →**, opening the page on page 1 (#106; the text link that used to sit under the welcome card's buttons went with it); the footer's right side on every page, the PDF review page included (the link replaces the old "Your bills never leave this browser." line, which still shows if the page is ever missing). Leaving the review page for it keeps the bills being reviewed (they stay in memory until Save, Cancel or Clear everything). **← Back** returns to the page it was opened from in this tab, or to Settings when opened directly (`UI.backHref`).

- **The drawing.** The profile's bill, redrawn in HTML (not an image, not a PDF: Q2 stands) from a synthetic sample, with no utility logo and an "EXAMPLE · EJEMPLO" watermark on every page. Every field carries one of four marks: **saved** (green outline: saved on this device as printed), **code** (grey box with a lock: read once, turned into a one-way code, discarded), **never** (black box: never read; nothing is drawn underneath, not even placeholder text), **skip** (dimmed: not read, because the app works it out itself or can't read it yet). Printed labels stay in the utility's language; everything around them is translated.
- **Viewer.** The drawn page alone. Switching pages and zoom live at the top of the side column: one thumbnail per page, drawn from the field map (a bar per mark in its status colour), then zoom (− % + Fit); pinch and double-tap on touch screens, Ctrl + wheel and the keys + − 0 also zoom, and dragging pans. The page opens on page 1 the first time, with the account number in the panel; leaving and coming back in the same tab returns the reader to the page and field they left, and a reload or a new tab starts on page 1 again. The place is kept in memory only, never in storage or the address, so nothing about how someone moves around the app is saved. Side by side, the viewer card is exactly as tall as the side column and the bill scrolls inside it, so the page never runs far below the panel; once the side column drops below the viewer, the drawing has its own height again. On phones the thumbnails sit in a row above the drawing instead.
- **Panel.** Follows the mark being pointed at (hover, tap, or keyboard focus on its numbered badge): field name, status, one or two plain sentences, a link to its table row, and "How it works" for the two code fields. On phones it is a bottom sheet opened by a tap. A legend gives the page's counts per status; "Turned into a code ↓" is a link to the codes section only when that page has a code on it.
- **Below the bill, two sections, closed until opened** (so the first look is one picture and one panel): **Every field on the bill** and **How we hide your account number**, each a full-width row with a chevron, its title and a one-line summary, 48 px apart with a divider. A link that points into one ("Row n in the table", "How it works", the legend's "Turned into a code") opens it and scrolls there.
- **Every field** table: one row per field (number, where on the bill, what happens to it, how). Hovering a row selects it too, so the table and the drawing point at each other.
- **How we hide your account number.** The three codes the app makes (`js/fingerprint.js`): the account code (PBKDF2-SHA-256 of the full number with the browser's salt), "same bill?" and "same version?" (SHA-256), each with what it is made from, the method and the real result for an invented number and the example bill. Then what the codes can and can't do (a pseudonym, not anonymous: slow to guess, not impossible) and where they live (this browser only; Clear everything deletes them, salt included). The user's own account code is never shown.
- **More detail is always on here** (`detailLocked` on the view): the header switch shows on and locked without touching the saved setting, so the other pages come back as the person left them.
- **The field map** (`js/billmap-luma.js`, the utility profile's) is the single source for the marks, the counts and the table: each field names the model paths it keeps or drops, and `tools/check_fingerprint.js` fails when the map and `Fingerprint`'s whitelists disagree or when the codes shown are not what the app computes, so the page can't go stale quietly. Another utility profile would bring its own drawing and map.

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
| Seasonality | mean kWh/day per calendar month; an estimate and its catch-up both use `(kwh_est + kwh_next) / (days_est + days_next)` | |
| Rate-change % | `price_new(k) / price_old(k) − 1` over fixed + base + riders except fuel and purchased power, k = kWh of the first new-period bill | Home flag, §5.1 |
| Fuel lag | argmax over lag ∈ 0..4 of corr(fuelRider_t, index_{t−lag}) | Needs ≥ 12 bills to show |

---

## 7. "Why are they allowed to charge riders?" (explainer content)

Shown on the Costs tab (collapsed) and in Settings → About the bill. The structure is generic; the names, laws and contacts come from the profile.

1. **Who sets the rates.** Which company operates the grid, which runs generation, who owns the assets, and which **regulator** approves every rate. The utility cannot invent a charge.
2. **Base rate vs. riders.** The base tariff (fixed charge + energy charges) changes only through a rate case. Costs that move month to month — fuel, purchased power — are recovered through regulator-approved **riders**. They are *pass-throughs*: the utility is supposed to recover exactly what it spent, reconciled periodically (over-collections are credited back, under-collections added).
3. **Each rider has a law or order behind it**: municipal contributions, statutory subsidies, efficiency programs, temporary measures during a rate review.
4. **Your rights.** How to object to a bill before its due date and request an investigation, what protects service while an objection is pending, and who to contact.

### 7.3 The bill changes over time — design implication

Utilities change their rates and sometimes their bill layout; each observed format is recorded as a rate period in the profile. LUMA's switch on July 1, 2026 is the worked example: fixed charge doubled, two base tiers became one flat rate, two temporary riders were removed, the remaining riders were repriced, with the same layout and labels (details and rates in `docs/BILL-FORMATS.md`). Therefore:

- the parser is **label-driven and version-tolerant** (unknown riders → `OTHER`, never fatal; a label may appear twice with different rates if a period is ever prorated; a bill's format follows the rule the profile records — for LUMA, its issue date);
- every average involving rates is computed **per rate period**, and every time chart marks rate-period boundaries;
- the Costs tab shows line items that *exist in at least one bill*, with "—" where absent, and annotates "charge ended" / "charge started";
- `docs/BILL-FORMATS.md` keeps one entry per observed format per utility, with public rates only.

---

## 8. External data

| Dataset | Source | Stored where | Refresh |
|---|---|---|---|
| Crude (Brent, WTI), No. 2 diesel, No. 6 residual, Henry Hub, coal | EIA open data (monthly) | `fuel-prices/eia-monthly.json` (committed, with `source`, `series_id`, `fetched_at`) | `tools/fetch_fuel_prices.py` run by the maintainer; app never fetches at runtime (keeps it offline and privacy-clean). Optional "check for newer data" button later. |
| Typical Puerto Rico household kWh, appliance table | The utility's consumption calculator, EIA RECS, DOE | `reference/household-kwh.json`, `reference/appliances.json`, with citations per row | Manual |
| Line-item and rider explainers | Regulator orders, the bill's explanatory page, consumer-rights law (per profile) | `js/i18n/*.json` content | Manual, cite |

No fabricated numbers: every reference value carries a source URL and date, visible in the UI on hover/tap.

---

## 9. Internationalisation

- `js/i18n/en.json`, `js/i18n/es.json`; `t('key', {vars})` with ICU-style plurals for the few cases that need them.
- A first visit follows the browser (`es` when its first language is Spanish, `en` otherwise); the language is changed in Settings; the choice is stored in localStorage.
- Numbers/dates use `Intl.NumberFormat` / `Intl.DateTimeFormat` with the active locale (`en-PR` / `es-PR`); currency always USD.
- Bill labels stay in the bill's own language in the parser (that is what the PDF says) and are mapped to i18n keys for display.

---

## 10. Samples (synthetic)

`samples/bills/` holds **24 synthetic monthly bills** (periods Oct 2024 → Oct 2026, files `2024-11.json` … `2026-10.json`, named by period-end month as the utility labels them) in the §4 JSON model, generated by `tools/make_samples.py` against the LUMA profile. They follow that profile's structure, labels and arithmetic, **covering both of its formats** (20 × F1, 4 × F2; the bill spanning the rate change is billed wholly at the new rates, per the profile), but **everything in them is invented**. They include: two estimated months each followed by a catch-up actual (one per format), one corrected bill (Jan 2026 cancelled and rebilled by the Mar 2026 bill), quarterly fuel and purchased-power rider drift, two temporary riders that start and later end, and two unpaid months that carry a balance forward. Σ line items = current charges in every file (checked by `tools/check_samples.py`). Their periods still follow the assumption made before real bills were read: a period starts the day after the previous one ends and its days count both ends. Real LUMA bills start on the previous reading date, count the days between the two dates, and share the boundary date with the next bill (`docs/BILL-FORMATS.md`, Layout differences recorded); regenerating the samples to match is its own change.

A combined `samples/bills.json` (array) lets the app's "Load sample data" button work with one fetch. No synthetic PDFs (Q2): parser testing uses the owner's real bills locally.

---

## 11. Out of scope for v1

Net-metering (solar) bills, tariffs other than the profile's general residential one, utilities without a profile, OCR of photos, multi-account households, server sync. Each is a candidate for a later minor version.

**Never:** an AI analysis tab (owner decision Q12), runtime network calls, storing the customer name, address, account number (whole or in part) or meter number, committing real bill data.
