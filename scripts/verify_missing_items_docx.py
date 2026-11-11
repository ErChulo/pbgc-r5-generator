"""Check /tmp/missing-filled.docx (written by scripts/verify_missing_items.cjs):
the 7 SIMULATED values the merge filled appear in the provisions table,
and the already-present accrual factor was NOT overwritten by the payload.
Usage: python3 scripts/verify_missing_items_docx.py
"""
from docx import Document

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
# the .docx "Adoption Date:" header row renders from
# documentColumns[0].adoptionDate, not from the provision — so the filled
# provision value does not appear in that row. That is pre-existing
# generator behaviour (the row is a document-column header), not a merge
# failure; see docs/MISSING_ITEMS_PROMPT.md "Open items".

doc = Document("/tmp/missing-filled.docx")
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
