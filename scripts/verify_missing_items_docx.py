"""Check /tmp/missing-filled.docx (written by scripts/verify_missing_items.cjs):
the 7 SIMULATED values the merge filled appear in the provisions table,
and the already-present accrual factor was NOT overwritten by the payload.
Usage: python3 scripts/verify_missing_items_docx.py
"""
from pathlib import Path

from docx import Document

# H1 (v0.11.4-rc.2): the harness (verify_missing_items.cjs) writes this
# marker only when it skips before it writes the .docx — the St. Rose
# PDF is not on this machine (R5_PLAN_DOCS unset). The harness clears
# the marker at the start of each run, so a marker means its latest
# run skipped. Check it first: a stale .docx from an earlier full run
# must not be checked when the latest run skipped.
MARKER = Path("/tmp/missing-filled.skipped")
DOCX = Path("/tmp/missing-filled.docx")
if MARKER.exists():
    reason = MARKER.read_text(encoding="utf-8").strip()
    print("SKIP  /tmp/missing-filled.docx: " + (reason or "the harness skipped and wrote no file"))
    raise SystemExit(0)
if not DOCX.exists():
    # The harness ran (no marker) and wrote no file: fail, never skip.
    print("FAIL  /tmp/missing-filled.docx is missing (the harness ran, so the file must be there)")
    raise SystemExit(1)

doc = Document(str(DOCX))

SIMULATED = [
    ("compensationUsed", "SIMULATED base pay"),
    ("lateRetirementAdjustment", "SIMULATED actuarial increase"),
    ("mandatoryEECContributions", "SIMULATED 3% of comp"),
    ("mandatoryEECInterest", "SIMULATED 5% per yr"),
    ("mandatoryEECWithdrawn", "SIMULATED refund on withdrawal"),
    ("topHeavyMinimumAppliesToKey", "SIMULATED yes"),
]
# NOTE: adoptionDate is NOT in the list above. The merge does fill
# provisions.adoptionDate[0] (checked in verify_missing_items.cjs), but
# the .docx "Adoption Date:" row renders the document column
# (documentColumns[0].adoptionDate) — the one authoritative value
# (v0.6.0). The merged provision value is "SIMULATED 1985-06-15", which
# is not a date, so the merge write-through correctly leaves the column
# alone at 1985-06-15; see docs/TEMPLATE_FILL.md.

passed = failed = 0


def check(name, cond, extra=""):
    global passed, failed
    if cond:
        passed += 1
        print("PASS  " + name)
    else:
        failed += 1
        print("FAIL  " + name + (" :: " + extra if extra else ""))


check("3 tables", len(doc.tables) == 3, f"got {len(doc.tables)}")
header, rates, prov = doc.tables[0], doc.tables[1], doc.tables[2]
check("header is 11x5", len(header.rows) == 11 and len(header.rows[0].cells) == 5)
check("rates is 3x4", len(rates.rows) == 3 and len(rates.rows[0].cells) == 4)
check("provisions is 78x4", len(prov.rows) == 78 and len(prov.rows[0].cells) == 4)

header_text = "\n".join(c.text for r in header.rows for c in r.cells)
check("header shows the St. Rose plan name", "College of St. Rose" in header_text)
check("header shows case 00000000", "00000000" in header_text)

prov_text = "\n".join(c.text for r in prov.rows for c in r.cells)
for field, value in SIMULATED:
    check(f"provisions table contains the filled value ({field})", value in prov_text, value)
check("provisions table has no SIMULATED 9.9% (ignored payload value)",
      "SIMULATED 9.9%" not in prov_text)
check("provisions table still has the real accrual factor (St. Rose: 1%)",
      "1% per yr benefit svc" in prov_text,
      "accrual factor cell changed")
adoption_row = " | ".join(c.text for c in prov.rows[2].cells)
check("Adoption Date row shows the document-column date (1985-06-15)",
      "1985-06-15" in adoption_row, adoption_row)

print(f"\n{passed} passed, {failed} failed")
raise SystemExit(1 if failed else 0)
