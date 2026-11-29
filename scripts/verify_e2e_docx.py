"""python-docx structural checks for the .docx files written by
scripts/verify_e2e.cjs (the end-to-end harness).

Usage:
  node scripts/verify_e2e.cjs              # writes /tmp/e2e-*.docx
                                           # and /tmp/e2e-manifest.json
  python3 scripts/verify_e2e_docx.py

Reads /tmp/e2e-manifest.json: one entry per generated .docx, each with
cell checks (table, row, col, mode, text) written by hand in the .cjs
harness. Modes: 'contains' (cell text contains the text), 'equals'
(cell text equals the text exactly), 'absent' (cell text must not
contain the text).

Also checks, for every file: it opens as a Word document; it has the
shell's table shapes (header 11x5, rates 3x4, provisions 78x4); the
provisions label column equals the official shell's labels (the fill
never touches a label cell); every ZIP part except word/document.xml
is byte-identical to the shell.

This is structural verification only. Opening the file in Microsoft
Word stays an office test.
"""
import hashlib
import io
import json
import sys
import zipfile
from pathlib import Path

from docx import Document
from vendor_binaries import SHELL_DOCX_SHA256 as SHELL_SHA256, load_shell_docx

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = Path("/tmp/e2e-manifest.json")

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


if not MANIFEST.exists():
    # H1 (v0.11.4-rc.2): the harness (verify_e2e.cjs) always writes the
    # manifest when it runs — it has no skip path — so a missing
    # manifest means the harness crashed or never ran: fail, never skip.
    print("FAIL  /tmp/e2e-manifest.json is missing (run node scripts/verify_e2e.cjs first)")
    sys.exit(1)

try:
    manifest = json.loads(MANIFEST.read_text())
except (ValueError, OSError) as exc:
    print(f"FAIL  /tmp/e2e-manifest.json cannot be read: {exc}")
    sys.exit(1)

# R2 (v0.11.4): the vendored shell, via the shared loader — the
# committed .b64 copy stands in when the binary is absent.
shell_bytes = load_shell_docx()
check("shell B SHA-256", hashlib.sha256(shell_bytes).hexdigest() == SHELL_SHA256)
shell_parts = zip_parts(shell_bytes)
shell = Document(io.BytesIO(shell_bytes))
shell_prov_labels = [row.cells[0].text for row in shell.tables[2].rows]

cases = manifest.get("cases", [])
check("manifest has cases", len(cases) > 0, f"got {len(cases)}")

for case in cases:
    cid = case["id"]
    docx_path = Path(case["docx"])
    if not docx_path.exists():
        check(f"{cid}: .docx file exists", False, str(docx_path))
        continue
    try:
        doc = Document(str(docx_path))
    except Exception as exc:  # noqa: BLE001 - report and continue
        check(f"{cid}: .docx opens", False, str(exc))
        continue
    check(f"{cid}: .docx opens", True)
    n_tables = len(doc.tables)
    check(f"{cid}: 3 tables", n_tables == 3, f"got {n_tables}")
    if n_tables < 3:
        continue
    header, rates, prov = doc.tables[0], doc.tables[1], doc.tables[2]
    check(f"{cid}: header is 11x5", len(header.rows) == 11 and len(header.rows[0].cells) == 5,
          f"got {len(header.rows)}x{len(header.rows[0].cells)}")
    check(f"{cid}: rates is 3x4", len(rates.rows) == 3 and len(rates.rows[0].cells) == 4,
          f"got {len(rates.rows)}x{len(rates.rows[0].cells)}")
    check(f"{cid}: provisions is 78x4", len(prov.rows) == 78 and len(prov.rows[0].cells) == 4,
          f"got {len(prov.rows)}x{len(prov.rows[0].cells)}")
    label_diffs = [
        f"row {i}: shell={s!r} new={c!r}"
        for i, (s, c) in enumerate(zip(shell_prov_labels, [r.cells[0].text for r in prov.rows]))
        if s != c
    ]
    check(f"{cid}: provisions label cells equal the shell's labels", not label_diffs,
          "; ".join(label_diffs[:4]))
    parts = zip_parts(docx_path)
    identical = [n for n in shell_parts if n != "word/document.xml" and parts.get(n) == shell_parts[n]]
    check(f"{cid}: all parts except document.xml byte-identical to the shell",
          len(identical) == len(shell_parts) - 1,
          f"{len(identical)} of {len(shell_parts) - 1} identical")
    for chk in case.get("checks", []):
        table = doc.tables[chk["table"]]
        try:
            cell_text = table.rows[chk["row"]].cells[chk["col"]].text
        except IndexError:
            check(f"{cid}: cell ({chk['table']},{chk['row']},{chk['col']}) exists", False)
            continue
        name = f"{cid}: cell ({chk['table']},{chk['row']},{chk['col']}) {chk['mode']} {chk['text']!r}"
        if chk["mode"] == "contains":
            check(name, chk["text"] in cell_text, repr(cell_text))
        elif chk["mode"] == "equals":
            check(name, cell_text == chk["text"], repr(cell_text))
        elif chk["mode"] == "absent":
            check(name, chk["text"] not in cell_text, repr(cell_text))
        else:
            check(name + " (unknown mode)", False, chk["mode"])

print(f"\n{passed} passed, {failed} failed")
raise SystemExit(1 if failed else 0)
