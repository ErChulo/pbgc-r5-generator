# R5 Generator — Release notes v0.11.4-rc.4 (2026-12-02)

Follow-up to the frozen v0.11.4-rc.3: one confirmed defect (R1)
found by an external Word audit after the rc.3 freeze, repaired,
with regression tests written before the fix. Schema stays
v1.6.1 — no repair changed a shape. No test was removed or
weakened. This is a reported-defect fix under the freeze
("FROZEN at r5-v0.11.4-rc.3. Changes only for a reported
defect."). Pushed, commit db26b7d. Tagged r5-v0.11.4-rc.4.

## What changed

**R1 — XML-illegal characters from plan documents made the R5
unreadable.** `tfEscXml()` handled `&` `<` `>` only. U+0000–
U+0008, U+000B, U+000C, U+000E–U+001F, U+FFFE, U+FFFF went raw
into `word/document.xml` → not well-formed → Word cannot open
the file. Both halves were proven real, not synthetic:

1. `R5Extract.extractFile()` on a 1-page PDF with text
   `(Normal retirement age\002 means age 65\013 here) Tj`
   returned `"Normal retirement age\u0002 means age 65\u000b
   here"` — the control characters were kept. PDFs with fonts
   without a ToUnicode map often give such codes.
2. `R5.fillTemplate()` on the demo JSON with
   `" \u0001\u000B\u001F"` added to free-text values gave
   `document.xml not well-formed: PCDATA invalid Char value 1`.

The fix applies the same rule in both places:

- Extraction (`packages/module-1-r5/src/extract.js`,
  `stripXmlIllegalChars`, exported for tests): U+000B, U+000C
  become a space; other C0 controls except tab, LF, CR are
  removed; U+FFFE/U+FFFF are removed. Applied to the PDF
  per-page text and to the DOCX text. The structural
  form-feed page joiner is added AFTER the sanitizer in
  `extractPdf`, so page breaks survive (proven by test).
- Fill (`packages/module-1-r5/src/templateFill.js`,
  `tfStripXmlIllegalChars` + `tfStripChanged`): `tfEscXml()`
  strips first, then escapes `&` `<` `>` — the final guard,
  so imported JSON is safe too. `tfUnescXml()` is unchanged.
  Every XML text writer in the fill goes through
  `tfEscXml()` (three call sites), so no second writer was
  needed.
- Review note: when the guard cleans a value, one note per
  field+document is recorded in `deps.fillNotes` (`{ field,
  docIndex, note: 'invisible control characters removed' }`)
  — header values, rate cells, provision cells (including
  plan anniversary, effective date, phase-in, adoption date),
  the original-plan date, and minor-amendment footnotes.
  The app passes a fresh array in `buildGeneratedDocx` and
  shows the notes on the Download step with the generated
  document, never blocking generation. The note shows on
  Download, not in the step-2 review list, because
  generation happens after review — the note is recorded at
  fill time and shown where the reviewer checks the document
  before filing.

**Strict .docx check in the gate.** `scripts/docxcheck.py`
(the attached strict checker: well-formed XML in every
part, content types, relationships, WordprocessingML
structure) now runs as a REQUIRED `DOCXCHECK` section in
`scripts/verify_all.sh`, after every harness that writes a
`.docx` (e2e drafts/finals, placement, rates, template
fill). Any FAIL fails the run; a run that wrote no `.docx`
at all fails too. 44 files checked, 44 OK.

**Version bump to v0.11.4-rc.4** (`R5_PRODUCT_VERSION`,
test / harness pins, "What's new — v0.11.4-rc.4" body,
footer / header labels, `scripts/verify_all.sh` `VERSION`
var). The README FROZEN line is untouched (it names frozen
rc.3; rc.4 is the permitted reported-defect fix). No README
history entry was added for rc.4.

## Verification (re-run on the final build)

- Unit tests: **679 passed, 0 failed** (`npm test`, exit 0).
  The 34 new tests are the R1 blocks: 3 in
  `packages/module-1-r5/src/extract.test.ts` (the PDF above
  keeps its words and drops its controls; the structural
  form-feed page joiner survives; `extractFile` returns the
  same cleaned text) and 31 in
  `packages/module-1-r5/src/templateFill.test.ts` (one per
  listed code point in a provision value: output passes
  `docxcheck.py`, the review note is present, the code point
  is gone from `document.xml`).
- Actuarial suite: **106/106**, precision 1.000, recall 1.000,
  dates 89/89, citation text 106/106, 0 abstentions, 0 false
  positives (42 fixtures, unchanged). ALL GREEN.
- Failing before / passing after: the extraction tests
  failed 3/3 before the fix (the extracted text held
  `\u0002` and `\u000b`, exactly as the audit reported);
  the fill tests failed 31/31 before the fix (each
  `docxcheck.py` run failed on the illegal character).
  After the fix: 3/3 and 31/31.
- The first in-repo `verify_all.sh` run on the final build
  printed **RC FAIL (TOTAL FAILURES: 10)** — all 10 were
  stale version pins (`0.11.4-rc.3` in
  `contribution.test.ts`, `verify_contribution.cjs`,
  `verify_legacy_import.cjs`, `verify_pdf_pages.cjs`)
  after the `R5_PRODUCT_VERSION` bump, not the R1 fix: 8
  FAIL lines in `contribution.test.ts`, 1 in
  `verify_contribution.cjs`, 1 in
  `verify_legacy_import.cjs`. The 16 pins were updated to
  rc.4 (the D3c history comments in `scrape.js` /
  `scrape.test.ts` are history and were not touched) and
  the gate was re-run: **RC PASS** in the repo and in a
  fresh clone, with identical counts.
- D1 / D3 / D3b / D4 probes on the final build:
  `verify_gate_parity.cjs` 7/7 (D1); the D3/D3b fixtures
  f27–f37 all pass in the actuarial run, 0 FAIL lines (D3/D3b);
  `ratesCalc` unit tests 29/29 and `verify_rates_roundtrip.cjs`
  37/37 (D4 rates presence); `verify_review_mirror.cjs`
  120/120 (TS and HTML gates agree); `verify_contribution.cjs`
  65/65; `verify_legacy_import.cjs` 27/27;
  `verify_pdf_pages.cjs` 85/85.
- Demo `.docx` vs rc.3: the demo document (`/tmp/template-fill-demo.docx`,
  generated from the rc.4 HTML) is **byte-identical in
  content to the rc.3 demo** — all 31 parts, including
  `word/document.xml` (327,912 bytes both). The reference was
  generated from the rc.3 HTML before any change and kept at
  `~/workspace/r5-rc4-ref/template-fill-demo-rc3.docx`. No
  version text lives in the `.docx`, so "identical except
  version text" holds exactly.
- Build byte-identical on two clean-copy rebuilds (SHA-256
  `d39dcdd5272142d06e5e0c16387b67a88f6603bed90443b2d5ff0a1fc05ac488`,
  1,357,040 bytes, 0 `fetch(`, v0.11.4-rc.4). Shell SHA-256
  unchanged
  (`415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee`).
  CSP `connect-src 'none'` preserved. Builds ran from
  workspace scratch copies (`~/workspace/r5-rc4-build1`,
  `~/workspace/r5-rc4-build2` — never in the repo, never in
  `/tmp`, which is a 512 MB tmpfs). See
  `docs/AUDIT_v0.11.4-rc.4.md`.
- Fresh-clone verification: **RUN — RC PASS.** Fresh copy by
  rsync excluding `node_modules`, `__pycache__`, and the
  vendor binaries (`.b64` copies stayed); `npm ci` exit 0;
  `verify_all.sh` RC PASS with counts identical to the
  repo run. See `docs/AUDIT_v0.11.4-rc.4.md` for both
  RC RESULT blocks.
- Performance: timings were NOT re-run for this build (R1
  adds one regex pass per extracted page and per filled
  value). `docs/PERFORMANCE_v0.11.4.md` is unchanged and
  still describes the rc.1 measurement.

## Release classification

**READY — RC PASS.** The fix is built and verified in the
repo (679 unit, actuarial ALL GREEN, probes pass, double
build byte-identical, demo `.docx` identical to rc.3), and
the fresh-clone gate and the full `verify_all.sh` run both
passed (see `docs/AUDIT_v0.11.4-rc.4.md`). Office test
(Edge file:// load, DOCX in Word, final gate on a real
case) is still the only proof for the office. Still open:
office test, merge registry, 4042 authorization date /
UNGB as R5-side inputs (no R5 JSON field exists — design
decision for Herick, recorded in OPEN_ITEMS.md, no fields
added). The `.txt` / `.md` extract path is not sanitized
at extraction (PDF/DOCX only, per the fix) — the fill
guard covers any text that reaches the fill, including
pasted text and JSON imports.
