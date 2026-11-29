"""Check the template-filled .docx files written by
scripts/verify_template_fill.cjs, against the official shell B
(vendor/Plan_Summary_Shell.docx) and against the old from-scratch
generator (scripts/gen-old-demo.mts writes /tmp/old-demo.docx).

Usage:
  node scripts/verify_template_fill.cjs   # writes /tmp/template-fill-demo.docx
                                          # and /tmp/template-fill-six.docx
  npx tsx scripts/gen-old-demo.mts        # writes /tmp/old-demo.docx
  python3 scripts/verify_template_fill_docx.py
"""
import hashlib
import io
import subprocess
import sys
import zipfile
from pathlib import Path

from docx import Document
from vendor_binaries import SHELL_DOCX_SHA256 as SHELL_SHA256, load_shell_docx

ROOT = Path(__file__).resolve().parent.parent

passed = failed = 0


def check(name, cond, extra=""):
    global passed, failed
    if cond:
        passed += 1
        print("PASS  " + name)
    else:
        failed += 1
        print("FAIL  " + name + (" :: " + extra if extra else ""))


def zip_parts(data):
    # A path (generated .docx on disk) or raw bytes (the vendored shell).
    if isinstance(data, (bytes, bytearray)):
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            return {n: z.read(n) for n in z.namelist()}
    with zipfile.ZipFile(data) as z:
        return {n: z.read(n) for n in z.namelist()}


# --- the shell itself -------------------------------------------------------
# R2 (v0.11.4): the vendored shell, via the shared loader — the
# committed .b64 copy stands in when the binary is absent.
shell_bytes = load_shell_docx()
check("shell B SHA-256", hashlib.sha256(shell_bytes).hexdigest() == SHELL_SHA256)
shell_parts = zip_parts(shell_bytes)
shell = Document(io.BytesIO(shell_bytes))
check("shell has 3 tables", len(shell.tables) == 3)

# --- the filled demo --------------------------------------------------------
# H1 (v0.11.4-rc.2): the harness (verify_template_fill.cjs) always
# writes these two files when it runs — it has no skip path — so a
# missing file means the harness crashed or never ran: fail, never skip.
if not Path("/tmp/template-fill-demo.docx").exists():
    check("demo .docx file exists", False, "run node scripts/verify_template_fill.cjs first")
    print(f"\n{passed} passed, {failed} failed")
    raise SystemExit(1)
demo = Document("/tmp/template-fill-demo.docx")
check("demo: 3 tables", len(demo.tables) == 3, f"got {len(demo.tables)}")
header, rates, prov = demo.tables[0], demo.tables[1], demo.tables[2]
check("demo header is 11x5", len(header.rows) == 11 and len(header.rows[0].cells) == 5)
check("demo rates is 3x4", len(rates.rows) == 3 and len(rates.rows[0].cells) == 4)
check("demo provisions is 78x4", len(prov.rows) == 78 and len(prov.rows[0].cells) == 4)

# Header mapped cells.
check("header plan name + number", "Riverbend Manufacturing Pension Plan" in header.rows[0].cells[1].text and "001" in header.rows[0].cells[1].text, header.rows[0].cells[1].text)
check("header case number", header.rows[1].cells[1].text == "98765400", header.rows[1].cells[1].text)
check("header employer status", header.rows[7].cells[1].text == "Ongoing", header.rows[7].cells[1].text)
check("header successor plan", header.rows[8].cells[1].text == "None", header.rows[8].cells[1].text)
check("header SPARR", header.rows[9].cells[4].text == "20%", header.rows[9].cells[4].text)
check("header funding status", header.rows[10].cells[1].text == "Insufficient", header.rows[10].cells[1].text)
# Mapping gaps: untouched shell cells.
check("header R7 'Yes/No' prompt untouched", header.rows[7].cells[2].text == "Yes/No", header.rows[7].cells[2].text)

# Rates: no provenance in the demo, so every rate cell shows CALCULATED.
rates_text = "\n".join(c.text for r in rates.rows for c in r.cells)
check("rates cells show CALCULATED (no provenance)", "CALCULATED" in rates_text, rates_text[:200])
check("rates R0 keeps the Immediate Rate label", "Immediate Rate:" in rates.rows[0].cells[1].text, rates.rows[0].cells[1].text)

# Provisions rows 1-2: dates + phase-in (the v0.6.0 variety).
check("provisions R1 D1 phase-in $80/80% + note",
      prov.rows[1].cells[1].text == "Effective Date: 2011-01-01\nPhase-In: $80/80%\nqualifying service only",
      repr(prov.rows[1].cells[1].text))
check("provisions R1 D2 phase-in 100%",
      prov.rows[1].cells[2].text == "Effective Date: 2020-01-01\nPhase-In: 100%",
      repr(prov.rows[1].cells[2].text))
check("provisions R1 D3 phase-in $50",
      prov.rows[1].cells[3].text == "Effective Date: 2023-01-01\nPhase-In: $50",
      repr(prov.rows[1].cells[3].text))
check("provisions R2 adoption dates",
      [prov.rows[2].cells[i].text for i in (1, 2, 3)] == ["2010-12-15", "2019-11-01", "2022-12-01"],
      " | ".join(c.text for c in prov.rows[2].cells))
# "**" markers (row 4) untouched.
check("provisions R4 '**' markers untouched",
      prov.rows[4].cells[2].text == "**" and prov.rows[4].cells[3].text == "**")
# Label cells untouched.
check("provisions R29 label untouched", prov.rows[29].cells[0].text.strip() == "a. Accrual Factor:", repr(prov.rows[29].cells[0].text))
check("provisions R29 D1 accrual factor", prov.rows[29].cells[1].text == "1.5% per yr benefit svc\nD1 \u00a75.1 p9", repr(prov.rows[29].cells[1].text))
check("provisions R29 D2 accrual factor (Amendment 1 raises it)",
      prov.rows[29].cells[2].text == "2.0% per yr benefit svc\nD2 \u00a72 p2", repr(prov.rows[29].cells[2].text))
check("provisions R29 D3 accrual factor is 'same'",
      prov.rows[29].cells[3].text == "same\nD3 \u00a72 p2", repr(prov.rows[29].cells[3].text))

# Body paragraphs: title, footnote, Original Plan, "Other relevant history".
paras = [p.text for p in demo.paragraphs]
# P0-5: the paragraph reads ONLY planMetadata.originalPlanEffectiveDate.
# The demo carries no such value (D1 is not established as the original
# plan in the fixture), so the paragraph is blank — never filled from
# D1's date. The filled case is covered by templateFill.test.ts.
check("Original Plan paragraph blank (no originalPlanEffectiveDate in demo)", "Effective Date of Original Plan: " in paras, str(paras))
check("'Other relevant history' placeholder untouched", "Other relevant history of the plan could be placed here." in paras)
check("no 'Generated by the PBGC R5 Generator' paragraph", not any("Generated by the PBGC R5 Generator" in p for p in paras))
check("no 'Plan Provisions — Documents' heading paragraph", not any(p.startswith("Plan Provisions") and "Documents" in p for p in paras))

# Every part except word/document.xml is byte-identical to the shell.
demo_parts = zip_parts("/tmp/template-fill-demo.docx")
check("demo has the shell's 31 parts", len(demo_parts) == 31, f"got {len(demo_parts)}")
identical = [n for n in shell_parts if n != "word/document.xml" and demo_parts.get(n) == shell_parts[n]]
check("all parts except document.xml byte-identical", len(identical) == len(shell_parts) - 1,
      f"{len(identical)} of {len(shell_parts) - 1} identical")
check("document.xml differs (it was filled)", demo_parts["word/document.xml"] != shell_parts["word/document.xml"])

# --- the 6-document case ----------------------------------------------------
if not Path("/tmp/template-fill-six.docx").exists():
    check("6-doc .docx file exists", False, "run node scripts/verify_template_fill.cjs first")
    print(f"\n{passed} passed, {failed} failed")
    raise SystemExit(1)
six = Document("/tmp/template-fill-six.docx")
check("6-doc: 4 tables (3 shell + 1 clone)", len(six.tables) == 4, f"got {len(six.tables)}")
check("6-doc: cloned provisions table is 78x4", len(six.tables[3].rows) == 78 and len(six.tables[3].rows[0].cells) == 4)
six_paras = [p.text for p in six.paragraphs]
check("6-doc: continuation heading present",
      any("Plan Provisions (continued)" in p and "Documents 4" in p for p in six_paras), str(six_paras))
check("6-doc: D6 adoption date in the cloned table",
      six.tables[3].rows[2].cells[3].text == "2023-12-01", six.tables[3].rows[2].cells[3].text)

# --- old generator vs template fill, cell by cell ---------------------------
# The old .docx is built by the dev-reference TS generator (generate.ts);
# regenerate it so the comparison always uses the current demo.
r = subprocess.run(["npx", "tsx", "scripts/gen-old-demo.mts"], cwd=ROOT, capture_output=True, text=True)
check("old demo regenerates", r.returncode == 0 and Path("/tmp/old-demo.docx").exists(), r.stderr[-300:])
if not Path("/tmp/old-demo.docx").exists():
    # The "old demo regenerates" check above already failed; the
    # old-vs-new comparison cannot run without the file.
    print(f"\n{passed} passed, {failed} failed")
    raise SystemExit(1)
old = Document("/tmp/old-demo.docx")
check("old demo: 3 tables", len(old.tables) == 3, f"got {len(old.tables)}")

# Label column first: the fill never touches a label cell, so every label
# in the new .docx must equal the shell's own label — including where the
# shell's label differs from the old generator's (generate.ts carried its
# own label texts, e.g. "Effective Date / Phase-In" in row 1, and its own
# punctuation; the shell's labels win). Compare col 0 against the shell.
label_diffs = []
for ti, (st, nt) in enumerate(zip(shell.tables, demo.tables)):
    tname = ["header", "rates", "prov"][ti]
    for ri, (srow, nrow) in enumerate(zip(st.rows, nt.rows)):
        if srow.cells[0].text != nrow.cells[0].text:
            label_diffs.append(f"{tname} ({ri},0): shell={srow.cells[0].text!r} new={nrow.cells[0].text!r}")
check("label cells equal the shell's labels", not label_diffs, "; ".join(label_diffs[:6]))

# Value columns (1-3) against the old generator. A diff is expected only
# when it is one of:
#  - a gridSpan/vMerge display repeat: the new cell repeats the value of
#    the cell it spans from (left neighbour, or the cell above for the
#    merged annuity cell) while the old cell was empty;
#  - an explicit content change: the R7 "Yes/No" prompt the shell adds,
#    the "**" markers the shell adds, or the phase-in cells.
EXPECTED_CONTENT = {
    ("header", 7, 2): "Yes/No",
    ("prov", 4, 2): "**",
    ("prov", 4, 3): "**",
}
diffs = []
for ti, (ot, nt) in enumerate(zip(old.tables, demo.tables)):
    tname = ["header", "rates", "prov"][ti]
    for ri, (orow, nrow) in enumerate(zip(ot.rows, nt.rows)):
        # Col 0 is the label column — compared against the shell above.
        for ci, (oc, nc) in enumerate(zip(orow.cells, nrow.cells)):
            if ci == 0:
                continue
            if oc.text == nc.text:
                continue
            left = nrow.cells[ci - 1].text if ci > 0 else None
            new_above = nt.rows[ri - 1].cells[ci].text if ri > 0 else None
            span_repeat = (oc.text == "" and nc.text != "" and (nc.text == left or nc.text == new_above))
            content_ok = (tname, ri, ci) in EXPECTED_CONTENT and nc.text == EXPECTED_CONTENT[(tname, ri, ci)]
            phase_in = (tname == "prov" and ri == 1 and ci in (1, 3))
            if not (span_repeat or content_ok or phase_in):
                diffs.append(f"{tname} ({ri},{ci}): old={oc.text!r} new={nc.text!r}")
check("old-vs-new cell diffs are only the expected ones", not diffs, "; ".join(diffs[:8]))
for (tname, ri, ci), want in EXPECTED_CONTENT.items():
    t = demo.tables[["header", "rates", "prov"].index(tname)]
    check(f"expected content diff present: {tname} ({ri},{ci}) = {want!r}",
          t.rows[ri].cells[ci].text == want)
check("expected phase-in diff present: prov (1,1)",
      prov.rows[1].cells[1].text == "Effective Date: 2011-01-01\nPhase-In: $80/80%\nqualifying service only")
check("expected phase-in diff present: prov (1,3)",
      prov.rows[1].cells[3].text == "Effective Date: 2023-01-01\nPhase-In: $50")
# The dropped extra paragraphs: the old docx has them, the new one does not.
old_paras = [p.text for p in old.paragraphs]
check("old docx had the provenance paragraph (dropped in the new one)",
      any("PBGC rates" in p for p in old_paras))
check("old docx had the 'Generated by' paragraph (dropped in the new one)",
      any("Generated by the PBGC R5 Generator" in p for p in old_paras))

print(f"\n{passed} passed, {failed} failed")
raise SystemExit(1 if failed else 0)
