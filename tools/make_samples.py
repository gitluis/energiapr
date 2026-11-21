#!/usr/bin/env python3
"""Generate synthetic LUMA residential bills for EnergíaPR samples.

Deterministic (fixed seed). Everything identifying is fake. The structure and
arithmetic mirror a real "Servicio Residencial General" bill:

  current charges = customer charge
                  + min(kwh, 425) * tier1 + max(kwh-425, 0) * tier2
                  + sum(kwh * clause_rate for each clause)

Run:  python3 tools/make_samples.py        (writes samples/bills/*.json, samples/bills.json and samples/pdf/*.pdf)

The example PDFs (tools/samplepdf.py) are rendered from samples/bills.json through
`node tools/check_parser.js --print`, so Node is needed too.
"""
import json, random
from datetime import date, timedelta
from pathlib import Path

random.seed(20261102)
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "samples" / "bills"
OUT.mkdir(parents=True, exist_ok=True)

TIER_BOUNDARY = 425
METER_CONSTANT = 10

# Seasonal shape for a PR home with AC: kWh/day by calendar month (roughly summer-heavy).
SEASON = {1: 36, 2: 35, 3: 36, 4: 39, 5: 44, 6: 47, 7: 50, 8: 49, 9: 48, 10: 46, 11: 44, 12: 40}

# Two bill formats, as observed on real bills (see docs/BILL-FORMATS.md):
#   F1 (until Jun 2026): $4 customer charge, two base tiers at different rates, 6-8 clauses.
#   F2 (bills whose period ENDS on/after Jul 1 2026, NEPR final rate order of Apr 15 2026):
#       $8 customer charge, ONE flat base rate printed on both tier lines, 6 clauses (no PENSIONES/PROVISIONAL).
# The bill whose period spans Jul 1 2026 is billed ENTIRELY at F2 rates, with no proration: inferred from a real
# bill's page-1 comparison (OPEN-QUESTIONS Q15) and consistent with LUMA's filing applying the new
# rates to bills issued from Jul 1 2026.
NEW_TARIFF_FROM = date(2026, 7, 1)
TARIFF = {
    "F1": {"customer": 4.00, "tier1": 0.04944, "tier2": 0.05564},
    "F2": {"customer": 8.00, "tier1": 0.08648, "tier2": 0.08648},
}

def tariff_for(end):
    return "F2" if end >= NEW_TARIFF_FROM else "F1"

def clause_rates(fmt, end):
    """Ordered list of (code, label_es, rate) for a bill format and period-end date. FCA/PPCA drift quarterly."""
    y, m = end.year, end.month
    q = (y - 2024) * 4 + (m - 1) // 3  # quarter index from 2024-Q1
    fca = 0.0985 + 0.0025 * ((q * 7) % 5) + 0.0006 * q          # ~9.9¢ → ~11.5¢, wandering up
    ppca = 0.0398 + 0.0009 * q + 0.0006 * ((q * 3) % 4)
    if fmt == "F2":
        ppca += 0.002
    rates = [
        ("FCA", "Cláusula FCA-Ajuste Cargo de Combustible", round(fca, 6)),
        ("PPCA", "Cláusula PPCA-Ajuste por Compra de Energía", round(ppca, 6)),
    ]
    if fmt == "F1":
        rates += [
            ("CILTA", "Cláusula CILTA-CELI (Municipios)", 0.004417),
            ("SUBA_HH", "Cláusula SUBA-Subsidios HH", 0.012558 if y >= 2025 else 0.011902),
            ("SUBA_NHH", "Cláusula SUBA-Subsidios NHH", 0.001091),
            ("EE", "Cláusula EE-Cargo Eficiencia Energética", 0.000853),
        ]
        # Temporary riders (NEPR orders, from Sep 1 2025 until the final rate order took effect).
        if end >= date(2025, 9, 1):
            rates.append(("PENSIONES", "Cláusula PAGO PENSIONES - Ajuste costos pensión", 0.019191))
            rates.append(("PROVISIONAL", "Cláusula PROVISIONAL - Ajuste Provisional", 0.014931))
    else:
        rates += [
            ("CILTA", "Cláusula CILTA-CELI (Municipios)", 0.007386),
            ("SUBA_HH", "Cláusula SUBA-Subsidios HH", 0.014338),
            ("SUBA_NHH", "Cláusula SUBA-Subsidios NHH", 0.000865),
            ("EE", "Cláusula EE-Cargo Eficiencia Energética", 0.000853),
        ]
    return rates

def money(x):
    return round(x + 1e-9, 2)

# Billing periods: from one reading date (the 11th-ish) to the next, as LUMA prints them; 24 bills ending Nov 2024 → Oct 2026.
periods = []
start = date(2024, 10, 11)   # the reading date before the first period
for i in range(24):
    nxt_month = (start.month % 12) + 1
    nxt_year = start.year + (1 if start.month == 12 else 0)
    end = date(nxt_year, nxt_month, 11 + random.choice([0, 0, 1, -1]))
    periods.append((start, end))
    start = end   # LUMA: the next period starts on this one's reading date (docs/BILL-FORMATS.md)

# True (actual) consumption per period.
truth = []
for s, e in periods:
    days = (e - s).days   # LUMA counts the days between the two reading dates
    base = SEASON[e.month] * days
    kwh = int(round(base * random.uniform(0.9, 1.1) / 10.0) * 10)
    truth.append(kwh)

# Reading types. Two estimated-low months, each followed by an actual catch-up reading:
#   index 6  (bill ending May 2025, format F1)
#   index 22 (bill ending Sep 2026, format F2)
# "Ajustado" is NOT a reading type (see docs/BILL-FORMATS.md): it marks a period LUMA cancelled and rebilled.
# Here, bill 14 (ending Jan 2026) is first billed with a wrong FCA rate ("error en calcular la factura"),
# and bill 16 (ending Mar 2026) carries an "Ajuste de Factura" that cancels and rebills it.
ERROR_BILL, CORRECTING_BILL, ERROR_FCA_MULT = 14, 16, 1.12
reading_type = ["actual"] * 24
billed = truth[:]
for est, factor in ((6, 0.55), (22, 0.70)):
    reading_type[est] = "estimated"
    billed[est] = int(round(truth[est] * factor / 10) * 10)       # estimated too low
    billed[est + 1] = truth[est + 1] + (truth[est] - billed[est])  # next actual reading catches up

def compute_charges(kwh, fmt, end, fca_mult=1.0):
    T = TARIFF[fmt]
    t1 = min(kwh, TIER_BOUNDARY)
    t2 = max(kwh - TIER_BOUNDARY, 0)
    cons = money(t1 * T["tier1"])
    cons_add = money(t2 * T["tier2"])
    service_sub = money(T["customer"] + cons + cons_add)
    clauses = []
    for code, label, rate in clause_rates(fmt, end):
        if code == "FCA" and fca_mult != 1.0:
            rate = round(rate * fca_mult, 6)
        clauses.append({"code": code, "label": label, "kwh": kwh, "rate": rate, "amount": money(kwh * rate)})
    clause_sub = money(sum(c["amount"] for c in clauses))
    return {
        "customer": {"amount": T["customer"]},
        "consumption": {"kwh": t1, "rate": T["tier1"], "amount": cons},
        "consumptionAdd": {"kwh": t2, "rate": T["tier2"], "amount": cons_add},
        "serviceSubtotal": service_sub,
        "clauses": clauses,
        "clausesSubtotal": clause_sub,
        "current": money(service_sub + clause_sub),
    }

meter = 4210
bills = []
history = []  # (ym, kwh, type, cost_per_kwh) for page-4 reconstruction

# The 12 months before the first sample (Nov 2023 → Oct 2024), invented for the page-4 history only, so every
# sample prints 13 months as a real bill does (#141). Their own random stream leaves the 24 bills' figures unchanged.
pre = random.Random(20231111)
for k in range(12, 0, -1):
    y, m = (periods[0][1].year * 12 + periods[0][1].month - 1 - k) // 12, (periods[0][1].month - 1 - k) % 12 + 1
    pe = date(y, m, 11)
    pdays = (pe - date(y - (m == 1), (m - 2) % 12 + 1, 11)).days
    pkwh = int(round(SEASON[m] * pdays * pre.uniform(0.9, 1.1) / 10.0) * 10)
    history.append((f"{y}-{m:02d}", pkwh, "actual", round(compute_charges(pkwh, tariff_for(pe), pe)["current"] / pkwh, 4)))
prev_total = None

for i, (s, e) in enumerate(periods):
    days = (e - s).days   # LUMA counts the days between the two reading dates
    kwh = billed[i]
    fmt = tariff_for(e)
    charges = compute_charges(kwh, fmt, e, ERROR_FCA_MULT if i == ERROR_BILL else 1.0)
    current = charges["current"]

    # "Ajuste de Factura": cancel and rebill the erroneous earlier period.
    adjustments = []
    if i == CORRECTING_BILL:
        ob = bills[ERROR_BILL]
        oe = date.fromisoformat(ob["period"]["end"])
        rebilled = compute_charges(ob["kwh"], ob["source"]["billFormat"], oe)
        adjustments.append({
            "periodStart": ob["period"]["start"], "periodEnd": ob["period"]["end"],
            "replacesBillId": ob["id"],
            "reason": "error en calcular la factura",
            "cancelled": {"kwh": ob["kwh"], "amount": -ob["charges"]["current"]},
            "rebilled": {"kwh": ob["kwh"], "amount": rebilled["current"], "charges": rebilled},
            "net": money(rebilled["current"] - ob["charges"]["current"]),
        })
        # Page-4 history from now on shows that month as "adjusted" with the rebilled cost.
        for k, h in enumerate(history):
            if h[0] == oe.strftime("%Y-%m"):
                history[k] = (h[0], h[1], "adjusted", round(rebilled["current"] / ob["kwh"], 4))
    adj_net = money(sum(a["net"] for a in adjustments))

    prev_reading = meter
    meter += kwh // METER_CONSTANT
    issued = e
    due = issued + timedelta(days=33)

    # Account balance: most months paid in full; two months carry a balance forward.
    carry = i in (9, 20)  # bills ending Aug 2025 and Jul 2026
    previous_due = prev_total if prev_total is not None else 0.0
    payments = 0.0 if carry else -previous_due
    total = money(previous_due + payments + current + adj_net)
    prev_total = total

    cost_per_kwh = round(current / kwh, 4)
    history.append((f"{e.year}-{e.month:02d}", kwh, reading_type[i], cost_per_kwh))

    # Page-1 comparison: previous month and same month last year, from our own history.
    def find(ymstr):
        for h in history[:-1]:
            if h[0] == ymstr:
                return h
        return None
    prev = history[-2] if len(history) > 1 else None
    ly = find(f"{e.year-1}-{e.month:02d}")

    bill = {
        "id": f"bill_{s.isoformat()}",
        "source": {"parsedAt": "2026-11-02T00:00:00Z", "parserVersion": "sample-1.4", "billFormat": fmt},
        "account": {"tariff": "GRS", "tariffLabel": "Servicio Residencial General", "cycle": "09"},
        "period": {"start": s.isoformat(), "end": e.isoformat(), "days": days,
                   "issued": issued.isoformat(), "due": due.isoformat()},
        "meter": {"prev": prev_reading, "curr": meter, "constant": METER_CONSTANT,
                  "readingType": reading_type[i]},
        "kwh": kwh,
        "charges": charges,
        "adjustments": adjustments,
        "balance": {"previous": money(previous_due), "payments": money(payments), "adjustments": adj_net,
                    "total": total, "deposit": 150.00},
        "comparison": {
            "prevMonth": {"kwh": prev[1], "rate": prev[3], "readingType": prev[2]} if prev else None,
            "sameMonthLastYear": {"kwh": ly[1], "rate": ly[3], "readingType": ly[2]} if ly else None,
        },
        "history13": [{"ym": h[0], "kwh": h[1], "type": h[2], "costPerKwh": h[3]} for h in history[-13:]],
        "warnings": [],
    }
    bills.append(bill)

for old in OUT.glob("*.json"):
    old.unlink()
for b in bills:
    name = b["period"]["end"][:7] + ".json"
    (OUT / name).write_text(json.dumps(b, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
(ROOT / "samples" / "bills.json").write_text(json.dumps(bills, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"wrote {len(bills)} bills to {OUT} and samples/bills.json")

# Example bills as PDFs (#64), from the JSON just written. Watermarked "example" on every page.
import samplepdf
samplepdf.PDF_DIR.mkdir(parents=True, exist_ok=True)
for old in samplepdf.PDF_DIR.glob("*.pdf"):
    old.unlink()
for b in bills:
    (samplepdf.PDF_DIR / samplepdf.name_of(b)).write_bytes(samplepdf.build(b))
print(f"wrote {len(bills)} example PDFs to {samplepdf.PDF_DIR}")
