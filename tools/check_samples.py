#!/usr/bin/env python3
"""Verify every sample bill reconciles: line items = kWh x rate, subtotals, totals, tier split, meter delta,
and any "Ajuste de Factura" (cancelled = original bill's charges, rebilled charges reconcile, net feeds the balance)."""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOL = 0.011
bad = 0

def check(cond, msg):
    global bad
    if not cond:
        bad += 1
        print("FAIL", msg)

def check_charges(bid, c, kwh):
    check(c["consumption"]["kwh"] + c["consumptionAdd"]["kwh"] == kwh, f"{bid}: tier kWh != total")
    for key in ("consumption", "consumptionAdd"):
        x = c[key]
        check(abs(x["kwh"] * x["rate"] - x["amount"]) < TOL, f"{bid}: {key} amount")
    check(abs(c["customer"]["amount"] + c["consumption"]["amount"] + c["consumptionAdd"]["amount"] - c["serviceSubtotal"]) < TOL, f"{bid}: service subtotal")
    for cl in c["clauses"]:
        check(cl["kwh"] == kwh, f"{bid}: clause {cl['code']} kwh")
        check(abs(cl["kwh"] * cl["rate"] - cl["amount"]) < TOL, f"{bid}: clause {cl['code']} amount")
    check(abs(sum(cl["amount"] for cl in c["clauses"]) - c["clausesSubtotal"]) < TOL, f"{bid}: clauses subtotal")
    check(abs(c["serviceSubtotal"] + c["clausesSubtotal"] - c["current"]) < TOL, f"{bid}: current charges")

bills = json.loads((ROOT / "samples" / "bills.json").read_text(encoding="utf-8"))
by_id = {b["id"]: b for b in bills}
for b in bills:
    bid = b["id"]
    c = b["charges"]
    kwh = b["kwh"]
    check(b["meter"]["readingType"] in ("actual", "estimated", "unknown"), f"{bid}: readingType must be actual/estimated/unknown")
    adj_total = 0.0
    for a in b.get("adjustments", []):
        orig = by_id.get(a["replacesBillId"])
        check(orig is not None, f"{bid}: adjustment replaces unknown bill")
        if orig:
            check(abs(-a["cancelled"]["amount"] - orig["charges"]["current"]) < TOL, f"{bid}: cancelled != original current")
        check_charges(bid + " (rebilled)", a["rebilled"]["charges"], a["rebilled"]["kwh"])
        check(abs(a["rebilled"]["amount"] - a["rebilled"]["charges"]["current"]) < TOL, f"{bid}: rebilled amount")
        check(abs(a["rebilled"]["amount"] + a["cancelled"]["amount"] - a["net"]) < TOL, f"{bid}: adjustment net")
        adj_total += a["net"]
    check(abs(b["balance"].get("adjustments", 0.0) - adj_total) < TOL, f"{bid}: balance.adjustments")
    check_charges(bid, c, kwh)
    bal = b["balance"]
    check(abs(bal["previous"] + bal["payments"] + c["current"] + bal.get("adjustments", 0.0) - bal["total"]) < TOL, f"{bid}: balance total")
    m = b["meter"]
    check((m["curr"] - m["prev"]) * m["constant"] == kwh, f"{bid}: meter delta")
    check(b["history13"][-1]["kwh"] == kwh, f"{bid}: history13 last != kwh")
    check(len(b["history13"]) <= 13, f"{bid}: history13 too long")
    # file copy matches
    f = ROOT / "samples" / "bills" / (b["period"]["end"][:7] + ".json")
    check(f.exists() and json.loads(f.read_text(encoding="utf-8")) == b, f"{bid}: per-file copy differs")

# Example PDFs (#64): exactly one per bill, each byte for byte what tools/samplepdf.py writes, so nothing
# else (a real bill above all) can sit in samples/pdf/ unnoticed.
sys.path.insert(0, str(ROOT / "tools"))
import samplepdf
want = {samplepdf.name_of(b): b for b in bills}
have = {p.name for p in samplepdf.PDF_DIR.glob("*")} if samplepdf.PDF_DIR.exists() else set()
for extra in sorted(have - set(want)):
    check(False, f"samples/pdf/{extra}: not an example PDF the generator writes")
for name, b in want.items():
    f = samplepdf.PDF_DIR / name
    check(f.exists() and f.read_bytes() == samplepdf.build(b), f"samples/pdf/{name}: missing or differs from the generator")

print(f"{len(bills)} bills and {len(want)} example PDFs checked, {bad} failures")
sys.exit(1 if bad else 0)
