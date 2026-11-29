"""Check the block boundaries in the .docx files written by
scripts/verify_placement_blocks.cjs, against expectations computed from
the input data under the documented cell contract (docs/TEMPLATE_FILL.md)
— never by calling the app's formatter:
  blocks hold at most 3 documents (D4-D6 in the second block, D7-D9 in
    the third); the first column of every block is full, never "same";
  "same" appears only inside a block, where the value equals the
    previous document's value;
  a minor amendment is a footnote, not a column;
  a case number with leading zeros stays '01234567'.

Usage:
  node scripts/verify_placement_blocks.cjs
  python3 scripts/verify_placement_blocks_docx.py
"""
import json
from pathlib import Path

from docx import Document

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
    # Same contract as verify_placement_counts_docx.py: "same" only when
    # the column is not the first of its block (d % 3 != 0) and the value
    # equals the previous document's value.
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


# H1 (v0.11.4-rc.2): the harness (verify_placement_blocks.cjs) always
# writes the expected JSON and every .docx below when it runs — it has
# no skip path — so a missing file means the harness crashed or never
# ran: fail, never skip.
EXPECTED = Path("/tmp/placement-blocks-expected.json")
if not EXPECTED.exists():
    print("FAIL  /tmp/placement-blocks-expected.json is missing (run node scripts/verify_placement_blocks.cjs first)")
    raise SystemExit(1)
try:
    expected = json.loads(EXPECTED.read_text())
except (ValueError, OSError) as exc:
    print(f"FAIL  /tmp/placement-blocks-expected.json cannot be read: {exc}")
    raise SystemExit(1)
rows = expected["rows"]
generic_rows = [(ri, pr) for ri, pr in enumerate(rows)
                if ri >= 8 and pr.get("kind") == "provision" and pr.get("field")]

for n in (4, 9):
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
    for b in range(nblocks):
        table = doc.tables[2 + b]
        check("%d-doc block %d: provisions 78x4" % (n, b),
              len(table.rows) == 78 and len(table.rows[0].cells) == 4)
        for k in range(3):
            d = b * 3 + k
            if d >= n:
                # No document in this slot: every generic cell is blank.
                for ri, pr in generic_rows:
                    check("%d-doc block %d col %d row %d blank" % (n, b, k, ri),
                          table.rows[ri].cells[1 + k].text == "",
                          repr(table.rows[ri].cells[1 + k].text))
                continue
            for ri, pr in generic_rows:
                want = provision_cell(data["provisions"][pr["field"]], d, docs)
                got = table.rows[ri].cells[1 + k].text
                check("%d-doc D%d row %d cell" % (n, d + 1, ri),
                      norm(got) == norm(want),
                      "want=%r got=%r" % (want, got))
                if k == 0:
                    check("%d-doc D%d row %d first column never 'same'" % (n, d + 1, ri),
                          not got.split("\n")[0].strip() == "same",
                          repr(got))
    # Block membership, read off the effective-date row (row 1): the
    # second block starts with D4, the third with D7.
    if n == 4:
        check("4-doc: D4 is the first column of the second block",
              "2024-01-01" in doc.tables[3].rows[1].cells[1].text,
              repr(doc.tables[3].rows[1].cells[1].text))
        check("4-doc: second block has no D5/D6 columns",
              all(doc.tables[3].rows[ri].cells[2].text == "" and
                  doc.tables[3].rows[ri].cells[3].text == ""
                  for ri, _ in generic_rows))
    if n == 9:
        check("9-doc: D4 is the first column of the second block",
              "2024-01-01" in doc.tables[3].rows[1].cells[1].text)
        check("9-doc: D7 is the first column of the third block",
              "2024-01-01" in doc.tables[4].rows[1].cells[1].text)
        check("9-doc: D6 is the last column of the second block",
              "2024-01-01" in doc.tables[3].rows[1].cells[3].text)
        check("9-doc: D9 is the last column of the third block",
              "2024-01-01" in doc.tables[4].rows[1].cells[3].text)

# Leading zeros: the case-number cell (table 0, row 1, col 1) is the
# string '01234567', never the number 1234567.
zero_path = Path("/tmp/placement-9-leading-zero.docx")
if zero_path.exists():
    zero = Document(str(zero_path))
    check("leading-zero: case-number cell is '01234567'",
          zero.tables[0].rows[1].cells[1].text == "01234567",
          repr(zero.tables[0].rows[1].cells[1].text))
else:
    check("leading-zero: .docx file exists", False, str(zero_path))

# Minor-amendment footnote: D2 is footnoted, so the kept columns are
# D1, D3, D4 in one block — RENUMBERED D1/D2/D3 in the .docx (the
# footnote removed the original D2). The expectation must use the
# effective indices and effective columns, exactly as the app's
# effectiveFillData remaps them — never the original indices.
foot = expected["variants"]["4-footnote"]
foot_path = Path("/tmp/placement-4-footnote.docx")
if not foot_path.exists():
    check("footnote: .docx file exists", False, str(foot_path))
else:
    foot_doc = Document(str(foot_path))
    full = "\n".join(p.text for p in foot_doc.paragraphs)
    tables_text = "\n".join(c.text for t in foot_doc.tables for r in t.rows for c in r.cells)
    check("footnote: footnote text names Amendment No. 1 with its summary",
          "Minor amendment: Amendment No. 1" in full + tables_text and
          "Corrects a typo in Section 2.1." in full + tables_text,
          repr((full + tables_text)[:400]))
    check("footnote: one provisions block (3 kept columns)",
          len(foot_doc.tables) == 3, "got %d tables" % len(foot_doc.tables))
    kept = [0, 2, 3]  # original D1, D3, D4 — original D2 (index 1) is the footnote
    eff_docs = [foot["documentColumns"][d] for d in kept]
    for slot, d in enumerate(kept):
        for ri, pr in generic_rows:
            eff_answers = [foot["provisions"][pr["field"]][k] for k in kept]
            want = provision_cell(eff_answers, slot, eff_docs)
            got = foot_doc.tables[2].rows[ri].cells[1 + slot].text
            check("footnote: kept D%d (slot %d) row %d cell" % (d + 1, slot, ri),
                  norm(got) == norm(want), "want=%r got=%r" % (want, got))
            if slot == 0:
                check("footnote: kept D%d row %d first column never 'same'" % (d + 1, ri),
                      not got.split("\n")[0].strip() == "same", repr(got))

print("\n%d passed, %d failed" % (passed, failed))
raise SystemExit(1 if failed else 0)
