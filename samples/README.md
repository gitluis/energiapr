# Sample data

Synthetic residential bills for developing and testing EnergíaPR without real bills. **Everything here is fake**: no real name, account, address or meter. They are modelled on the **LUMA profile** in `docs/BILL-FORMATS.md`: its structure, labels and arithmetic (*Servicio Residencial General*: customer charge, the 425-kWh tier lines, per-kWh riders), and its public tariff rates for both observed formats. No figure comes from a real bill. FCA and PPCA rates are invented.

| File | What it holds |
|---|---|
| `bills.json` | All 24 bills in one array (what the app's **Try with example bills** and Settings → **Load example bills** buttons read, and the answer key for every check) |
| `bills/YYYY-MM.json` | One bill per file, named by the month the period **ends** (as the utility labels bills: the "February bill" covers Jan 11 – Feb 11, from one reading date to the next) |
| `pdf/YYYY-MM.pdf` | The same bill as an **example PDF**, for trying **Add bills** and the review page without a bill of your own. Every page says "EXAMPLE BILL - NOT A REAL BILL · FACTURA DE EJEMPLO" across the top and carries a large diagonal mark |

Coverage: 24 billing periods, **Oct 11 2024 → Oct 11 2026** (files `2024-11.json` … `2026-10.json`).

Periods follow LUMA's convention: each runs from the previous reading date to the current one, so consecutive bills share a date, and `days` counts the days between the two dates (`docs/BILL-FORMATS.md`, Layout differences recorded).

## What the set deliberately exercises

- **Both bill formats** (`source.billFormat`):
  - **F1**, bills ending Nov 2024 → Jun 2026: $4 customer charge, base tiers $0.04944 / $0.05564.
  - **F2**, bills ending Jul → Oct 2026: $8 customer charge, one flat base rate $0.08648 on both tier lines, no PENSIONES/PROVISIONAL. `2026-07` spans Jul 1 and is billed **wholly** at F2 rates, as recorded in the profile (format follows issue date).
  - The views must show the rate change as a marker, not as "you used more".
- **Clauses that come and go**: six clauses until Aug 2025; eight from the bill ending Sep 2025 (PENSIONES + PROVISIONAL); six again in F2, with new CILTA/SUBA rates.
- **Two estimated readings, each followed by a catch-up actual:**
  - `2025-05`: 790 kWh estimated, then `2025-06`: 2,080 actual.
  - `2026-09`: 1,150 kWh estimated, then `2026-10`: 1,780 actual. This exercises an estimated reading in an F2 bill.
- **One corrected bill ("Ajustado")**: `2026-01` was billed with a wrong FCA rate. `2026-03` carries an `adjustments[]` entry ("Ajuste de Factura", reason "error en calcular la factura") that cancels it and rebills it, a net credit included in `balance.adjustments`. From `2026-03` on, `history13` marks that month `adjusted`. Real bills don't print that: page 4 shows the reading type by colour only, so the parser reads every printed month as `unknown` (`docs/BILL-FORMATS.md`), and `adjusted` exists only in these samples. The app must use the rebilled figures for Jan 2026 and never count both.
- Realistic PR seasonality: 33–50 kWh/day, summer-heavy; 28–33-day periods.
- **Two unpaid months** (`2025-08`, `2026-07`), so the next bill's `balance.previous` includes a carried balance. Home must separate *this period's charges* from *total owed*.
- Each bill carries its own 13-month `history13` (page 4 of the real bill) and page-1 `comparison` block. Every bill prints all 13 months, as a real bill does: the 12 months before the first period (Nov 2023 → Oct 2024) are invented for the history only, from their own random stream, so the earlier bills' printed history and comparison reach back before the samples begin (#141). With all 24 bills loaded, those 12 months show as history months.

## Regenerate / verify

```
python3 tools/make_samples.py    # deterministic, fixed seed
python3 tools/check_samples.py   # every line = kWh × rate, subtotals, totals, meter delta
```

Do not hand-edit the JSON or the PDFs; change the generator and rerun both. `check_samples.py` fails on any PDF in `pdf/` that the generator didn't write, so a real bill can't be left there by mistake.

### The example PDFs

`make_samples.py` writes them after the JSON, through `tools/samplepdf.py`: each bill is rendered as text by `node tools/check_parser.js --print YYYY-MM` (the line layout `docs/BILL-FORMATS.md` records) and set as a plain text PDF on US Letter, with no logo or utility styling. Page 4's 13-month history is drawn at the positions `--items YYYY-MM` gives, the way the parser reads it, on all 24. They read back to the right bill, adding up to the cent, with that history (`tools/check_app.py`), but they are made from the project's own layout notes, so they don't prove that real bills look that way. The PDF import still reads them through pdf.js from its content network, so trying them needs a connection.
