"""Check every provision cell in the .docx files written by
scripts/verify_placement_counts.cjs, against expectations computed from
the input data under the documented cell contract (docs/TEMPLATE_FILL.md)
— never by calling the app's formatter:
  present/ambiguous: value (or "same" when identical to the previous
    document inside a block, never on a block's first column) +
    "[AMBIGUOUS: note]" when ambiguous + citation "Dn §x py";
  notApplicable: "N/A"; missing/absent: "— missing —".
Rows 1, 2, 5, 6 take the special date/anniversary/IV-number path.
Label column must equal the shell's labels; every ZIP part except
word/document.xml must be byte-identical to the shell.

Usage:
  node scripts/verify_placement_counts.cjs
  python3 scripts/verify_placement_counts_docx.py
"""
import hashlib
import io
import json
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
    else:
        failed += 1
        print("FAIL  " + name + (" :: " + extra if extra else ""))


def norm(text):
    # Compare line by line, ignoring trailing whitespace per line (the
    # empty phase-in renders as "Phase-In: " with a trailing space).
    return "\n".join(line.rstrip() for line in text.split("\n"))


def citation_code(cit, docs):
    if not cit or not cit.get("document"):
        return ""
    doc = cit["document"]
    for i, c in enumerate(docs):
        if c["documentName"] == doc:
            doc = "D%d" % (i + 1)
            break
    parts = [doc]
    if cit.get("section"):
        parts.append("§" + str(cit["section"]))
    if cit.get("page") is not None:
        parts.append("p" + str(cit["page"]))
    return " ".join(parts)


def provision_cell(answers, d, docs):
    ans = answers[d] if d < len(answers) else None
    if ans is None:
        return "— missing —"
    if ans.get("status") == "notApplicable":
        return "N/A"
    if ans.get("status") == "missing":
        return "— missing —"
    prev = answers[d - 1] if d > 0 else None
    prev_has = bool(prev) and prev.get("status") in ("present", "ambiguous") and prev.get("value") is not None
    same = (d % 3 != 0) and prev_has and str(ans.get("value")) == str(prev.get("value"))
    lines = ["same" if same else ("" if ans.get("value") is None else str(ans.get("value")))]
    if ans.get("status") == "ambiguous" and ans.get("note"):
        lines.append("[AMBIGUOUS: " + ans["note"] + "]")
    code = citation_code(ans.get("citation"), docs)
    if code:
        lines.append(code)
    return "\n".join(lines)


def format_phase_in(col):
    amount = col.get("phaseInAmount")
    percent = col.get("phaseInPercent")
    amt = ("$" + format(amount, ",")) if amount is not None else ""
    pct = (str(percent) + "%") if percent is not None else ""
    first = (amt + "/" + pct) if (amt and pct) else (amt or pct)
    lines = []
    if first:
        lines.append(first)
    note = col.get("phaseInNote")
    if note is not None and str(note).strip() != "":
        lines.append(str(note))
    return "\n".join(lines)


def adoption_date_for_doc(data, d):
    cols = data["documentColumns"]
    col = cols[d] if d < len(cols) else None
    if col and col.get("adoptionDate"):
        return col["adoptionDate"]
    ans = (data["provisions"].get("adoptionDate") or [])
    a = ans[d] if d < len(ans) else None
    if a and a.get("status") == "present" and a.get("value"):
        return a["value"]
    return None


def zip_parts(data):
    # A path (generated .docx on disk) or raw bytes (the vendored shell).
    if isinstance(data, (bytes, bytearray)):
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            return {n: z.read(n) for n in z.namelist()}
    with zipfile.ZipFile(data) as z:
        return {n: z.read(n) for n in z.namelist()}


# H1 (v0.11.4-rc.2): the harness (verify_placement_counts.cjs) always
# writes the expected JSON and every .docx below when it runs — it has
# no skip path — so a missing file means the harness crashed or never
# ran: fail, never skip.
EXPECTED = Path("/tmp/placement-expected.json")
if not EXPECTED.exists():
    print("FAIL  /tmp/placement-expected.json is missing (run node scripts/verify_placement_counts.cjs first)")
    raise SystemExit(1)
try:
    expected = json.loads(EXPECTED.read_text())
except (ValueError, OSError) as exc:
    print(f"FAIL  /tmp/placement-expected.json cannot be read: {exc}")
    raise SystemExit(1)
rows = expected["rows"]
# R2 (v0.11.4): the vendored shell, via the shared loader — the
# committed .b64 copy stands in when the binary is absent.
shell_bytes = load_shell_docx()
check("shell B SHA-256", hashlib.sha256(shell_bytes).hexdigest() == SHELL_SHA256)
shell = Document(io.BytesIO(shell_bytes))
shell_parts = zip_parts(shell_bytes)
shell_prov_labels = [c.text for c in shell.tables[2].rows[0].cells]  # unused; labels checked per row below

generic_total = special_total = blank_total = label_total = 0
generic_checks = {1: 0, 3: 0, 6: 0, 12: 0}

for n in (1, 3, 6, 12):
    data = expected["variants"][str(n)]
    docs = data["documentColumns"]
    docx_path = Path("/tmp/placement-%d.docx" % n)
    if not docx_path.exists():
        check("%d-doc: .docx file exists" % n, False, str(docx_path))
        continue
    doc = Document(str(docx_path))
    nblocks = (n + 2) // 3
    check("%d-doc: %d tables" % (n, 2 + nblocks), len(doc.tables) == 2 + nblocks,
          "got %d" % len(doc.tables))
    parts = zip_parts("/tmp/placement-%d.docx" % n)
    check("%d-doc: shell's 31 parts" % n, len(parts) == 31, "got %d" % len(parts))
    identical = [p for p in shell_parts if p != "word/document.xml" and parts.get(p) == shell_parts[p]]
    check("%d-doc: parts except document.xml byte-identical" % n,
          len(identical) == len(shell_parts) - 1, "%d of %d" % (len(identical), len(shell_parts) - 1))
    for b in range(nblocks):
        table = doc.tables[2 + b]
        check("%d-doc block %d: provisions 78x4" % (n, b),
              len(table.rows) == 78 and len(table.rows[0].cells) == 4)
        for ri, pr in enumerate(rows):
            # Label column equals the shell's label in every block.
            want_label = shell.tables[2].rows[ri].cells[0].text
            got_label = table.rows[ri].cells[0].text
            label_total += 1
            check("%d-doc block %d row %d label" % (n, b, ri), got_label == want_label,
                  "shell=%r got=%r" % (want_label, got_label))
        for k in range(3):
            d = b * 3 + k
            cell_col = 1 + k
            if d >= n:
                for ri in (1, 2, 5, 6):
                    blank_total += 1
                    check("%d-doc block %d col %d row %d blank" % (n, b, k, ri),
                          table.rows[ri].cells[cell_col].text == "",
                          repr(table.rows[ri].cells[cell_col].text))
                for ri, pr in enumerate(rows):
                    if ri >= 8 and pr.get("kind") == "provision" and pr.get("field"):
                        blank_total += 1
                        check("%d-doc block %d col %d row %d blank" % (n, b, k, ri),
                              table.rows[ri].cells[cell_col].text == "",
                              repr(table.rows[ri].cells[cell_col].text))
                continue
            col = docs[d]
            # Row 1: Effective Date + Phase-In.
            phase = format_phase_in(col)
            want_r1 = "Effective Date: %s\nPhase-In: %s" % (col.get("effectiveDate") or "", phase)
            special_total += 1
            check("%d-doc D%d row 1 effective/phase-in" % (n, d + 1),
                  norm(table.rows[1].cells[cell_col].text) == norm(want_r1),
                  repr(table.rows[1].cells[cell_col].text))
            # Row 2: Adoption Date.
            adop = adoption_date_for_doc(data, d)
            want_r2 = "" if adop is None else str(adop)
            special_total += 1
            check("%d-doc D%d row 2 adoption" % (n, d + 1),
                  table.rows[2].cells[cell_col].text == want_r2,
                  repr(table.rows[2].cells[cell_col].text))
            # Row 5: plan anniversary (provision rule).
            want_r5 = provision_cell(data["provisions"].get("planAnniversary") or [], d, docs)
            special_total += 1
            check("%d-doc D%d row 5 anniversary" % (n, d + 1),
                  norm(table.rows[5].cells[cell_col].text) == norm(want_r5),
                  repr(table.rows[5].cells[cell_col].text))
            # Row 6: Image Viewer numbers.
            want_r6 = ", ".join(col.get("imageViewerDocumentNumbers") or [])
            special_total += 1
            check("%d-doc D%d row 6 IV numbers" % (n, d + 1),
                  table.rows[6].cells[cell_col].text == want_r6,
                  repr(table.rows[6].cells[cell_col].text))
            # Generic provision rows.
            for ri, pr in enumerate(rows):
                if ri >= 8 and pr.get("kind") == "provision" and pr.get("field"):
                    want = provision_cell(data["provisions"].get(pr["field"]) or [], d, docs)
                    got = table.rows[ri].cells[cell_col].text
                    generic_total += 1
                    generic_checks[n] += 1
                    check("%d-doc D%d row %d %s" % (n, d + 1, ri, pr["field"]),
                          norm(got) == norm(want),
                          "want=%r got=%r" % (want, got))

print("generic provision-cell checks: 1-doc %d, 3-doc %d, 6-doc %d, 12-doc %d"
      % (generic_checks[1], generic_checks[3], generic_checks[6], generic_checks[12]))
print("special (rows 1,2,5,6): %d; blank: %d; labels: %d"
      % (special_total, blank_total, label_total))
print("%d passed, %d failed" % (passed, failed))
raise SystemExit(1 if failed else 0)
