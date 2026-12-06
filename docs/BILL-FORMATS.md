# Bill formats by utility

The design (`docs/DESIGN.md`) describes a residential electricity bill in generic terms: a fixed charge, base energy charges (possibly tiered), riders, a meter reading with a reading type, a balance, and sometimes a printed consumption history. This file holds the **utility profiles**: everything specific to one utility's bill, so the parser and the explainer copy have a single source.

Each profile records: who sets the rates and the customer's rights; the bill layout and its labels; how the reading type is marked; every line item and rider with its meaning; one entry per observed format (rate period) with **public tariff rates only**; how corrected bills appear; and the generation mix the Fuel Check uses.

**Never** put figures from a real customer bill here: no names, accounts, addresses, meter numbers, consumption, amounts, all-in $/kWh, billing periods or dates, or which months a bill was estimated (`CLAUDE.md` §7). Real bills stay outside the repo, and `*.pdf` is git-ignored as a safety net. Worked examples use illustrative round numbers.

The parser must handle every format listed. When a new layout shows up, add an entry before changing the parser.

---

## Profile: LUMA Energy (Puerto Rico)

Tariff covered: **"Servicio Residencial General"** (GRS). Labels are Spanish and quoted exactly as printed.

### Who sets the rates, and the customer's rights

- **LUMA Energy** operates transmission and distribution and issues the bill. **Genera PR** runs the legacy generation fleet. **PREPA (AEE)** still owns the assets and the debt.
- The **Negociado de Energía de Puerto Rico (NEPR)** approves every rate and rider. LUMA cannot add a charge on its own.
- The base tariff (customer charge + consumption charges) was frozen for years. Costs that move month to month, such as fuel and purchased power, are recovered through NEPR-approved riders (*"cláusulas de reconciliación"*). They are pass-throughs, reconciled quarterly: over-collections are credited back and under-collections added.
- **Ley 57-2014:** a customer may object to a bill before its due date and request an investigation. Service cannot be cut while the objection is pending, provided the customer pays the average of their last six undisputed bills.
- **Channels:** submit a meter reading or request a re-read through Mi LUMA or 1-844-888-5862. Regulator: NEPR (energia.pr.gov). Consumer advocate: OIPC (oipc.pr.gov).

### Layout: common to all formats (verified on real bills of both formats; text layer checked on F1 and F2 bills)

Labels below are as the PDF's text layer gives them (what pdf.js reads), which is not always how they look on paper.

- Text PDF, 4 pages (more when a corrected period is attached, see below). Every page has a "PÁGINA n DE 4" marker; pages 2–4 start with a header line "Cantidad total adeudada al <d de mes de yyyy>: $<total>".
- **Page 1:**
  - "Su factura de electricidad" followed by the customer's name (never read), "Su número de cuenta: <digits>", then one line with the period and the issue date: "Para el periodo del <d de mes de yyyy> al <d de mes de yyyy> Fecha de expedición de esta factura: <d de mes de yyyy>", then "Ciclo de facturación: <nn>".
  - The boxed headings (total due, due date, kWh) are letter-spaced in the text layer ("C A N T I D A D  T O T A L …"), so they can't be used as labels; their values sit on the next line.
  - 3-bar comparison (same month last year / previous month / current, each with days and $/kWh); "Costo promedio por día", "Promedio de consumo diario", "Costo promedio de 12 meses por kWh". In the text layer these labels lose their spaces ("Costopromediopordía") and their values are scattered across lines. Legend "Lectura estimada / Lectura actual".
  - Payment stub at the bottom: "Cuenta: <digits>", "Cantidad adeudada: $…", "Fecha de vencimiento:" with the date ("d de mes de yyyy") on the next line, then the customer's name and mailing address (never read).
- **Page 2:** static explanation of charges, subsidies, reconciliation clauses and Ley 57-2014 objection rights (source text for the "Why can they charge this?" explainer). Its prose mentions "contadores" (meters), so a meter-heading search must not stop at the first match.
- **Page 3:**
  - *Detalle de la cuenta:* "Balance" (with "Pague Inmediatamente" when the previous amount is unpaid), "Cantidad adeudada del periodo anterior", "Pagos acreditados" (printed without a sign), "Cargos corrientes", "Cantidad Total Adeudada", then "Depósito(s) o bono(s) recibido(s): $…" below the box. "Balance" is the previous amount less the payments; the total is previous + payments + current charges.
  - *Desglose* pie: Tarifa Base – Cargo Variable / Cargo de Combustible / Compra de Energía / Subsidios, CILTA y Otros / Tarifa Base – Cargo Fijo. The parser doesn't read the pie; the Costs page (`docs/DESIGN.md` §5.4) mirrors it so users can reconcile with paper. In the text layer its labels and percentages interleave with the *Detalle de la cuenta* lines (two columns merged), so each amount is read right after its own label.
  - *Información del medidor y del servicio:* "Dirección del servicio" and "ID localidad" (never read); "Tarifa: <tariff> Periodo: <dd-mmm-yyyy> a <dd-mmm-yyyy> Próxima lectura: <dd-mmm>". Meter table columns, left to right: **Número de contador · Fecha de lectura · Lectura actual (the reading-type marker right after it) · Fecha de lectura anterior · Lectura anterior · Consumo kWh · Días · Constante**. Its header wraps over several text lines; the row reads, for example (illustrative): `000123456 1-sep 5100.00 L 1-ago 5000.00 1,000.00 31 10`. Reading dates are `d-mmm` with no year; readings and kWh print with two decimals; the constant is 10.
  - *Detalle de los cargos corrientes:* "DESCRIPCIÓN TARIFA CARGO", then "Cargos por Servicio" (Cargo por Cliente, the two Cargo por Consumo lines, "Subtotal"), "Cláusulas de Reconciliación" (one "Cláusula …" line each, "Subtotal") and "Total", which equals "Cargos corrientes".
- **Billing period and days:** the period runs **from the previous reading date to the current reading date**, and "Días" counts the days between them (one less than counting both ends). Consecutive bills share the boundary date: one bill's end is the next bill's start, and its current reading is the next bill's previous reading.
- **Reading type marker** (page 3, after the current reading): **`L` = actual (Lectura)**, **`E` = estimated (Estimado)**, both verified on real bills. On an estimated bill, page 1 also shades that month's bar with the *Lectura estimada* pattern. Any other letter → `readingType: 'unknown'`, shown to the user, never guessed. *Ajustado* is **not** a reading marker (see corrected bills).
- **Page 4:** 13-month kWh history bars (legend Lectura / Estimado / Ajustado; the type is shown by **colour only**, so text extraction cannot recover it, and page 3's marker is the reliable source for the current month) and, below it, a second 13-month chart, "Costo por kWh", plus "ID localidad". **Verified on real bills of both formats (text layer, 2026-11-18):** each chart has its own heading and its own row of 13 month labels on one baseline, the year only on the first and last ("mmm-yy mmm … mmm-yy"); the kWh bar values ("#,###" or "###") come out grouped by bar height, not in month order, between the heading and the labels; the kWh y-axis ticks sit left of the first label; the reading-type legend sits under the kWh labels; the cost chart prints "$#.##" (two decimals) near one height, with "#.##" ticks on its own y axis. Pairing a value with its month therefore needs each item's x position: the parser (`ParserLuma.history`) finds each heading, takes the nearest label row under it, reads the year from the labelled months and counts the bare ones from them, then pairs every value between that heading and that row with the nearest label's centre, skipping anything left of the first label (the ticks). `tools/check_history_local.js` runs it on real bills and reports pass/fail per file, plus whether months two bills' histories both cover agree, without quoting a figure.
- Line pattern: `<label>  <kWh> kWh x $<rate>  $<amount>`. Labels are stable Spanish strings. Parser anchors include "Cláusula FCA", "Cargo por Consumo Adicional", "Detalle de los cargos corrientes", "Información del medidor".

### Layout differences recorded

What a real bill showed that differed from what this profile assumed before. Each was recorded here before the parser changed. No figures from the bills.

| Date | Bills | Assumed | Real | Changed in |
|---|---|---|---|---|
| 2026-11-07 | 3 F2 bills (owner's) | Issue date labelled "Fecha de factura" / "Fecha de emisión" | "Fecha de expedición de esta factura", on the period line after the period's two dates | `js/profile-luma.js` (`issued`), `js/parser-luma.js` (`dateNear`: only a date after the label on its own line) |
| 2026-11-07 | same | Total labelled "Total a pagar" | "Cantidad Total Adeudada" | `js/profile-luma.js` (`total`) |
| 2026-11-07 | same | Previous amount labelled "Balance anterior" / "Balance Pague Inmediatamente" | "Cantidad adeudada del periodo anterior"; the "Balance" line is already net of payments | `js/profile-luma.js` (`previousOwed`, read first) |
| 2026-11-07 | same | Meter row: both readings, then the marker, then constant, kWh, days, whole numbers, under one "Consumo kWh Días" heading line | Current reading, marker, previous reading date, previous reading, kWh, days, constant; decimals; `d-mmm` dates without a year; header wrapped over several lines; page 2 says "contadores" first | `js/parser-luma.js` (`_meterRow`, `_nums`, `DAY_MONTH_RE`, every heading tried); `DATE_RE` years limited to 19xx/20xx |
| 2026-11-07 | same | Period starts the day after the previous reading; days counted inclusively | Period starts on the previous reading date; "Días" one less than inclusive; consecutive bills share a date | `js/parser-luma.js` (days check, reading-date fallback), `js/views-import.js` (days from edited dates). `docs/DESIGN.md` §4 and §10; then `samples/` (regenerated: every start one day earlier, no figure changed), the §4 example, and `js/calc.js` (days of a corrected period, missing days between bills) |
| 2026-11-07 | same | "Ciclo" followed by the number | "Ciclo de facturación: <nn>" | `js/parser-luma.js` |
| 2026-11-07 | 1 F1 bill (owner's) | F1 laid out like F2 | Same: every label, the meter table and the period convention match F2; all eight clauses itemised, including PAGO PENSIONES and PROVISIONAL | Nothing to change |

### What the parser assumes (v0.5.0; checked on the owner's F1 and F2 bills)

`js/parser-luma.js` works on lines of text rebuilt from pdf.js positions (items at the same height, left to right, joined with a space at each visible gap; two columns at one height merge into one line, so each figure is read right after its label). It assumes:

- **Charge lines** match `<label> <kWh> kWh x $<rate> $<amount>` on one line ("x", "×" or "*"; amounts as `$1,234.56`, `-$12.00`, `($12.00)` or `$12.00 CR`). "Cargo por Cliente" has an amount only. Lines after a "Detalle de los cargos corrientes" heading are this period's; after "Detalle de Cargos Cancelados" / "… Refacturados" they belong to a corrected period. Without that heading, every charge line counts as current.
- **"Cargos corrientes"** appears with its amount on the same line (page 3, account detail). If not, the sum of the lines is used and a warning is raised.
- **Meter row** (page 3, "Información del medidor y del servicio"): within a few lines after a heading line with "contador" or "Consumo kWh Días" (each such line is tried, because page 2's prose also says "contadores"), a line that starts with the meter number and has a capital single-letter marker (`L` / `E`), in the column order recorded above. The older test layout (both readings, then the marker, then constant, kWh and days) is still read. The printed days may be counted either way (between the dates, as LUMA does, or both ends included); a different count is a warning. Without a period line, the period runs from the previous reading date to the current one.
- **Dates**: `mm/dd/yyyy`, `dd/mm/yyyy`, `dd/mmm/yyyy` (Spanish or English month) or "d de mes de yyyy". The order of a numeric date is decided per bill: a day above 12 settles it; otherwise the order that makes period, bill date and due date consistent; otherwise month first. The period comes from a line with "Período" and two dates, else from the reading dates (the period starts on the previous reading date). The issue date is labelled "Fecha de expedición de esta factura" on F2 bills (also accepted: "Fecha de factura", "Fecha de emisión") and sits on the period line after the period's two dates, so on the label's own line only a date after the label counts. "Fecha de vencimiento" carries its date on the next line. A label's date may be on the same line or the next two. A four-digit year is 19xx or 20xx, so a `dd-mmm` reading date followed by a reading is not read as a date.
- **Account**: the digit run after "Número de cuenta", handed over in full only to make the account key (`docs/DESIGN.md` §3.3) and never stored. "Ciclo" (printed "Ciclo de facturación") and the tariff name are optional. The service address, the customer name and the meter number are not read into the model.
- **Balance** (page 3, "Detalle de la cuenta"): "Cantidad adeudada del periodo anterior" is the previous amount, read before "Balance (Pague Inmediatamente)" / "Balance anterior", which are already net of payments; then "Pagos acreditados", "Ajuste de Factura", "Cantidad Total Adeudada" (or "Total a pagar") and "Depósito(s) o bono(s) recibido(s)", each with the amount on the same line. A payment printed without its sign is made negative when that makes the total add up.

Every miss is a `parse:<field>` warning shown on the review page; the user fills the field in. When a real bill breaks one of these assumptions, record the real layout here first, then change the parser. Checked so far: one F1 and three F2 bills of the owner's, both reading markers, parsed with no warnings and reconciled to the cent (charges and balance); no corrected (cancelled and rebilled) bill yet.

### Line items and riders

Generic role in the design → LUMA label and code (codes as in `CLAUDE.md` §6).

| Generic role | Label / code | Plain name | One-line meaning |
|---|---|---|---|
| Fixed charge | Cargo por Cliente | Fixed service charge | Charged just for having the account |
| Base energy, tier 1 | Cargo por Consumo | Base energy, first 425 kWh | Cost of running the grid and plants (base tariff). The 425-kWh threshold is read from the bill |
| Base energy, tier 2 | Cargo por Consumo Adicional | Base energy above 425 kWh | Same; cost more per kWh in F1, same rate in F2 |
| Fuel rider | FCA (Cláusula FCA-Ajuste Cargo de Combustible) | Fuel | What PREPA/Genera paid for the oil, gas and coal burned to make the electricity; pass-through, changes quarterly |
| Purchased-power rider | PPCA (Cláusula PPCA-Ajuste por Compra de Energía) | Purchased power | Energy bought from private plants (EcoEléctrica, AES, solar farms); changes quarterly |
| Municipal rider | CILTA (Cláusula CILTA-CELI (Municipios)) | Municipal contribution | Paid to municipalities in place of the property taxes PREPA is exempt from |
| Subsidy rider | SUBA_HH (Cláusula SUBA-Subsidios HH) | Social subsidies | Funds statutory subsidies (public housing, low-income tariffs) |
| Subsidy rider | SUBA_NHH (Cláusula SUBA-Subsidios NHH) | Other subsidies | Life-support equipment, churches, rural aqueducts, seniors |
| Efficiency rider | EE (Cláusula EE-Cargo Eficiencia Energética) | Energy efficiency | Funds efficiency programs mandated by Act 17-2019 |
| Temporary rider | PENSIONES (Cláusula PAGO PENSIONES - Ajuste costos pensión) | Pensions | PREPA retiree pensions; NEPR order of July 2025, billed Sep 2025 → Jun 2026, removed by the final rate order |
| Temporary rider | PROVISIONAL (Cláusula PROVISIONAL - Ajuste Provisional) | Provisional | Temporary charge during the base-rate review; same order and dates as PENSIONES, removed |
| Any other rider | `Cláusula …` not listed → `OTHER` | — | Kept with its printed label so a new rider never silently drops money |

### F1: bills issued before Jul 1 2026 (verified on real bills)

| Line | Rate |
|---|---|
| Cargo por Cliente | $4.00 flat |
| Cargo por Consumo (first 425 kWh) | $0.04944/kWh |
| Cargo por Consumo Adicional (above 425) | $0.05564/kWh |
| FCA | varies; set quarterly by NEPR, read from each bill |
| PPCA | varies; set quarterly by NEPR, read from each bill |
| CILTA-CELI | $0.004417 |
| SUBA HH | $0.012558 |
| SUBA NHH | $0.001091 |
| EE | $0.000853 |
| PAGO PENSIONES | $0.019191 (from Sep 2025) |
| PROVISIONAL | $0.014931 (from Sep 2025) |

F1 bills from Sep 2025 on itemise all eight clauses, and Σ lines = "Cargos corrientes" to the cent.

### F2: bills issued from Jul 1 2026 (verified on real bills, with both actual and estimated readings)

Follows NEPR's final rate order of April 15, 2026 (docket NEPR-MI-2021-0008 model bill amendment), which replaced the provisional structure from July 1, 2026. Same layout, same labels.

| Line | Rate | Change vs F1 |
|---|---|---|
| Cargo por Cliente | **$8.00** | doubled |
| Cargo por Consumo (first 425 kWh) | **$0.08648** | +75% |
| Cargo por Consumo Adicional (above 425) | **$0.08648** | same rate as tier 1: no tier premium any more |
| FCA | varies; set quarterly by NEPR, read from each bill | still quarterly |
| PPCA | varies; set quarterly by NEPR, read from each bill | still quarterly |
| CILTA-CELI | **$0.007386** | +67% |
| SUBA HH | **$0.014338** | +14% |
| SUBA NHH | **$0.000865** | −21% |
| EE | $0.000853 | unchanged |
| PAGO PENSIONES, PROVISIONAL | — | **removed** |

Net effect, worked from the published rates for an **illustrative 1,000-kWh month**, leaving out FCA and PPCA because they move quarterly in both formats: everything else costs ≈ $110.05 in F1 and ≈ $117.92 in F2, so **+$7.88 a month (≈ +0.79¢/kWh)**. At that usage the base-rate increase (+$33.48) roughly cancels the two removed riders (−$34.12, 3.41¢/kWh together). The net increase comes from the doubled fixed charge (+$4.00) and the repriced CILTA/SUBA riders (+$4.52). The fixed charge makes the per-kWh change depend on usage: below 425 kWh the base-rate increase alone (+3.70¢/kWh) exceeds the removed riders.

**Implications:**
- Tier lines are still printed, so keep parsing them, but compute "tier premium" per rate period. In F2 it is $0.
- Rates change mid-history: every chart gets a rate-change marker at the first F2 bill.
- **Switchover: no proration (inferred from a real bill, Q15).** The all-in $/kWh that the following bill's page-1 comparison prints for the bill whose period spans Jul 1 2026 matches F2 rates applied to the **whole** period to four decimals; it matches neither a day-weighted F1/F2 split nor F1 throughout. So the new rates were applied to the entire period, including the days before Jul 1. This is consistent with LUMA's model-bill filing, which applies the new rates to bills issued from Jul 1 2026. **Rule for the app:** a bill's format follows its **issue date**, not its usage dates.
- The parser still accepts a label appearing twice with different rates (cheap insurance; LUMA could prorate in a future rate change).
- **App implication:** when a bill's period starts before a rate change's effective date but is billed wholly at the new rates, the rate-change card says so plainly and shows the difference against a day-weighted split, computed from the user's own bill. The card presents this as information, not an accusation, and cites the order's wording.

### Privacy pages field map (`js/billmap-luma.js`)

What privacy page 1 (`docs/DESIGN.md` §5.8) says about each printed field, and where it marks it. Numbers are the order on the page. Saved fields name model paths; never-read fields name the paths intake drops; `tools/check_bill_hash.js` keeps this list and `js/bill-hash.js` in step.

| # | Field | Pages | Status | Model |
|---|---|---|---|---|
| 1 | Customer name | 1 (header, stub) | never | `customer`, `customerName`, `name` |
| 2 | Mailing and service address, ID localidad | 1, 3, 4 | never | `address`, `serviceAddress`, `mailingAddress` |
| 3 | Account number | 1 (header, stub) | code | `account.number` → account key |
| 4 | Period, issue date, due date, cycle | 1 | saved | `period.start/end/issued/due`, `account.cycle` |
| 5 | Three-bar comparison | 1 | saved | `comparison` |
| 6 | 12-month averages | 1 | skip | — (derived by the app) |
| 7 | Explanation of charges | 2 | skip | — (static text) |
| 8 | Detalle de la cuenta, and the total-due line atop every page | 1–4 | saved | `balance` |
| 9 | Desglose pie | 3 | skip | — (derived by Costs) |
| 10 | Tarifa and Periodo line | 3 | saved | `account.tariff`, `account.tariffLabel` |
| 11 | Meter number | 3 | never | `meter.number` |
| 12 | Meter row: readings, dates, kWh, days, constant, marker | 3 (and the kWh box on 1) | saved | `meter.prev/curr/constant/readingType/marker`, `kwh`, `period.days` |
| 13 | Detalle de los cargos corrientes | 3 | saved | `charges` |
| 14 | 13-month history | 4 | saved | `history13` (kWh and cost per kWh per month; the reading type is colour only, so every month is `unknown`) |
| 15 | The PDF's file name | — | never | `source.file` |
| 16 | Bill codes (made by the app) | — | code | `fingerprint.id`, `fingerprint.content` |

The example drawn is the synthetic sample `samples/bills/2026-10.json` with an invented account number and salt (no real figures, CLAUDE.md §7).

### Generation mix (for the Fuel Check, `docs/DESIGN.md` §5.5)

- Fuel rider (FCA) ↔ oil and gas burned by PREPA/Genera units: **No. 6 residual** (steam units), **No. 2 diesel** (combustion turbines), **LNG** at San Juan 5&6 (proxy: Henry Hub).
- Purchased-power rider (PPCA) ↔ private plants: **EcoEléctrica** (gas-indexed, proxy: Henry Hub), **AES Guayama** (coal), solar farms.
- Default heat-rate assumptions live in `reference/heat-rates.js`.

Sourced detail (checked 2026-11-06; the Fuel Check's Detailed view quotes the island-wide shares from `js/profile-luma.js`):

| Fact | Source |
|---|---|
| Island-wide generation, fiscal year 2022 (Jul 2021 – Jun 2022): natural gas ≈ 43%, petroleum ≈ 37%, coal ≈ 17%, renewables ≈ 3%. The newest official shares found. | [EIA, Puerto Rico Territory Profile and Energy Estimates](https://www.eia.gov/state/analysis.php?sid=RQ), last updated 2023-01-19 |
| No. 6 fuel oil is bought for the Aguirre, Costa Sur, San Juan and Palo Seco steam plants; San Juan 7 & 9 burn heavy fuel oil, with a conversion to natural gas approved (No. 6 kept as backup); Palo Seco 3 & 4's gas conversion was approved in March 2026. | [NEPR Resolution and Order, NEPR-MI-2021-0002, 2026-03-20](https://energia.pr.gov/wp-content/uploads/sites/7/2026/03/20260320-MI20210002-Resolution-and-Order.pdf) |
| San Juan 5 & 6 (combined cycle) run on natural gas or diesel; Costa Sur 5 & 6 on natural gas, No. 6 fuel oil, or a mix. | [Genera PR motion, NEPR-MI-2020-0001, 2026-03-26](https://energia.pr.gov/wp-content/uploads/sites/7/2026/03/20260326-MI20200001-Genera-Motion-in-compliance.pdf) |
| Coal: Act 1-2025 (approved 2025-03-03) requires eliminating coal for generation on or before Dec 31, 2032. Earlier end dates (2027, 2028) appear only in secondary sources. | [Act 1-2025](https://bvirtualogp.pr.gov/ogp/Bvirtual/leyesreferencia/PDF/2-ingles/0001-2025.pdf) |
| EIA's No. 6 residual fuel oil prices stop at March 2022: the surveys behind them (EIA-782A/C) were suspended in 2023 after a June 2022 IT failure, and their elimination was proposed in Nov 2024. The Fuel Check prices residual fuel oil at Brent. | [EIA press release, 2023-05-16](https://www.eia.gov/pressroom/releases/press532.php); [Federal Register, 2024-11-20](https://govinfo.gov/content/pkg/FR-2024-11-20/pdf/2024-27071.pdf) |

### Corrected bills ("Ajustado"): from LUMA's filing, not yet seen on a real bill

Source: [LUMA filing, NEPR-MI-2021-0008, 2024-11-15](https://energia.pr.gov/wp-content/uploads/sites/7/2024/12/20241115-MI20210008-Request-for-Approval-of-Revisions-to-LUMA-Model-Bill-to-Incorporate-Bill-Correction-and-Adjustment-Information.pdf). Whether NEPR approved it, and the exact current wording, are unconfirmed. The owner has no corrected bill, and none was found published online.

"Ajustado" is **not a meter-reading type**. It marks a **past period that LUMA cancelled and rebilled** (e.g. a billing calculation error, or an estimate replaced by a real reading). Per the filing:

- **Page 3, Detalle de la cuenta**, under *Cargos corrientes*: an **"Ajuste de Factura"** line (formerly "Corrección de factura"), with sub-lines **"Cargos Cancelados"** and **"Cargos Refacturados"**. Each shows the premise ID and its date range, newest first.
- **Extra page(s) from page 5:** one meter-and-service section per affected period, titled **"Detalle de Cargos Cancelados"** / **"Detalle de Cargos Refacturados"**. A cancellation carries a **"Razón de cancelación:"** line (example given: "error en calcular la factura").
- **Page 4 history:** the corrected month is drawn as a **white bar with a black outline**, legend **"Ajustado"**.

**App implications:**
- Bills can have **more than 4 pages**; the parser must not assume 4.
- Cancelled/rebilled sections are parsed into `adjustments[]` on the bill that carries them (model in DESIGN.md §4).
- **Never double-count.** A rebilled period **replaces** the original bill for that period: consumption and cost charts use the rebilled figures, and the original stays visible as "corrected on <bill date>". If the original bill isn't uploaded, the rebilled section stands in for it.
- The "Ajuste de Factura" net amount goes to **total owed**, not to the carrying bill's *Cargos corrientes* or its averages.
- Readings tab: "Your utility corrected N past bills", with the reason and whether the corrected period had an estimated (`E`) reading.
- Sample: `samples/bills/2026-03.json` cancels and rebills `2026-01` (wrong FCA rate, net credit).
