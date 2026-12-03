# R5 Generator — Audit report v0.11.4-rc.4 (2026-12-02) — DRAFT

Audit of the v0.11.4-rc.4 follow-up work: one confirmed defect
(R1) found by an external Word audit after the rc.3 freeze,
repaired and verified by the builder on the built HTML.
**Release classification: READY — RC PASS.** The fresh-clone
gate and the in-repo gate both passed with full counts; the
gate blocks are below. Office test stays OFFICE VERIFICATION
REQUIRED. Do not push. Do not tag.

## What was audited, and against what

- **Baseline:** the frozen v0.11.4-rc.3 build
  (`r5-generator.html`, SHA-256
  `09e72fae0dec6a63024eac330007b4a216195a8b87a41bf020d1e39cacc3b3ec`,
  1,351,469 bytes; main head `6eef49a`, tag `r5-v0.11.4-rc.3`).
  Its gates all passed: 645 unit tests, actuarial 106/106,
  E2E 836, DOCX 3950, `verify_all.sh` RC PASS (fresh clone
  and repo). The base was verified FIRST in this round (size
  + SHA match) before any change.
- **Final:** the v0.11.4-rc.4 built HTML (SHA-256
  `d39dcdd5272142d06e5e0c16387b67a88f6603bed90443b2d5ff0a1fc05ac488`,
  1,357,040 bytes), built twice from workspace scratch
  copies with `scripts/build_single_file.py --version
  v0.11.4-rc.4`, byte-identical, then copied into the repo.
  The shipped file's SHA matches both clean-copy builds
  exactly.
- **Fix in scope:** R1 only
  (`packages/module-1-r5/src/extract.js`: `stripXmlIllegalChars`
  + its two call sites + exports;
  `packages/module-1-r5/src/templateFill.js`:
  `tfStripXmlIllegalChars` / `tfStripChanged` / the
  `tfEscXml` guard + `noteStripped` plumbing in
  `fillDocumentXml` / `fillHeaderTable` / `fillRatesTable` /
  `fillProvisionsTable` + exports; the app wiring in
  `r5-generator.html` app code: `state.fillNotes`,
  `buildGeneratedDocx` `fillNotes` dep, Download-step note
  display; `scripts/verify_all.sh`: the new `DOCXCHECK`
  section). New tests: 3 extraction + 31 fill. No other
  source file changed: the only other tree changes are the
  version pins (`R5_PRODUCT_VERSION`,
  `contribution.test.ts`, `verify_pdf_pages.cjs`,
  `verify_contribution.cjs`, `verify_legacy_import.cjs`,
  `verify_all.sh` `VERSION`), the new "What's new —
  v0.11.4-rc.4" Help entry, and the new docs for this
  version. The README is untouched (FROZEN line names rc.3;
  no rc.4 history entry added — the fix prompt scoped
  version updates to the four listed places).
- **Expectation changes:** none. No test was removed or
  weakened. The 16 version pins follow the product version
  (see "First gate run" below) — the tests still pin the
  version, to the new value.

## The fix, as built

Root cause: `tfEscXml()` escaped `&` `<` `>` only, and
extraction kept whatever the document gave it. A PDF whose
font has no ToUnicode map yields C0 control codes in its
`Tj` strings; those codes went through the scraper into
provision values and raw into `word/document.xml`, which is
then not well-formed — Word cannot open the file at all.
`docxcheck.py` catches exactly this (`document.xml not
well-formed: PCDATA invalid Char value 1`), and the external
audit's 45 `.docx` files all passed only because none of
their values carried a control character.

The repair applies one rule in both places. Vertical tab
and form feed become a space (they separate words); other
C0 controls except tab, LF, CR are removed; U+FFFE/U+FFFF
are removed:

- Extraction: `stripXmlIllegalChars` in `extract.js`,
  applied to the PDF per-page text (in the `pageTexts`
  map) and to the DOCX text (in `extractDocx`). The
  structural form-feed page joiner (`'\n\f\n'`) is added
  AFTER the sanitizer in `extractPdf`, so page breaks
  survive — a two-text-page PDF still joins with `\f`, and
  the scraper still reads it as a page break.
- Fill: `tfStripXmlIllegalChars` in `templateFill.js`,
  called first inside `tfEscXml()` — the final guard, so
  imported JSON is safe too. `tfUnescXml()` is unchanged.
  All three XML text writers in the fill go through
  `tfEscXml()`, so no second writer needed one.
- Review note: when the guard cleans a value, one note per
  field+document is pushed to `deps.fillNotes` (`{ field,
  docIndex, note: 'invisible control characters removed' }`),
  deduplicated per cell, never blocking. The app passes a
  fresh array from `buildGeneratedDocx` and shows the notes
  on the Download step with the generated document. The
  note shows on Download, not in the step-2 review list,
  because generation happens after review — the note is
  recorded at fill time and shown where the reviewer checks
  the document before filing.

Boundaries, recorded not expanded:

- The `.txt` / `.md` extract path is not sanitized at
  extraction (PDF/DOCX only, per the fix prompt). The fill
  guard covers any text that reaches the fill, including
  pasted text and JSON imports — so no unguarded path
  writes into the `.docx`.
- The sanitizer keeps tab, LF, CR (all legal in XML 1.0
  content) and removes nothing else: U+007F and other
  Unicode noncharacters outside the listed set are left
  alone, as the audit listed only the stated code points.

## Failing before / passing after (builder evidence)

Failing-before evidence, recorded before the correction:

- Extraction tests
  (`packages/module-1-r5/src/extract.test.ts`, `-t "control
  characters"`): **3 failed, 0 passed** — the extracted text
  held `\u0002` and `\u000b` exactly as the audit reported
  (`"Normal retirement age\u0002 means age 65\u000b here"`);
  the words were present, the controls were not stripped.
- Fill tests
  (`packages/module-1-r5/src/templateFill.test.ts`, `-t
  "control characters"`): **31 failed, 0 passed** — one per
  listed code point; each `docxcheck.py` run failed on the
  illegal character in `document.xml`.

Passing-after evidence, on the final build:

- Unit tests: **679 passed, 0 failed** (`npm test`, exit 0);
  the R1 blocks are 3/3 (extraction) and 31/31 (fill).
- Actuarial suite: **106/106**, precision 1.000, recall
  1.000, dates 89/89, citation text 106/106, 0 abstentions,
  0 false positives, 42 fixtures. ALL GREEN, 0 FAIL lines.
- D1 / D3 / D3b / D4 probes: `verify_gate_parity.cjs` **7/7**
  (D1); `verify_review_mirror.cjs` **120/120** (TS and HTML
  gates agree); `verify_rates_roundtrip.cjs` **37/37** and
  `ratesCalc` unit tests **29/29** (D4);
  `verify_contribution.cjs` **65/65**;
  `verify_legacy_import.cjs` **27/27**;
  `verify_pdf_pages.cjs` **85/85**.
- DOCXCHECK: **44 files OK, 0 failed** (31 e2e drafts/finals
  + footnote draft, 8 placement, 3 rates, 2 template fill).
- Demo `.docx` vs rc.3: the demo document generated from
  the rc.4 HTML (`/tmp/template-fill-demo.docx`) is
  **byte-identical in content to the rc.3 demo** — all 31
  parts, including `word/document.xml` (327,912 bytes both).
  The rc.3 reference was generated from the rc.3 HTML before
  any change and kept at
  `~/workspace/r5-rc4-ref/template-fill-demo-rc3.docx`. No
  version text lives in the `.docx`, so "identical except
  version text" holds exactly.
- Build: **byte-identical on two clean-copy rebuilds**
  (SHA-256
  `d39dcdd5272142d06e5e0c16387b67a88f6603bed90443b2d5ff0a1fc05ac488`,
  1,357,040 bytes, 0 `fetch(`, v0.11.4-rc.4, CSP
  `connect-src 'none'`). Builds ran from workspace scratch
  copies (`~/workspace/r5-rc4-build1`,
  `~/workspace/r5-rc4-build2`) — never in the repo, never in
  `/tmp` (512 MB tmpfs). The new guard is in the built HTML
  (`tfStripXmlIllegalChars` ×5, `stripXmlIllegalChars` ×5,
  `fillNotes` ×13, version labels ×2).

## First gate run — RC FAIL on stale version pins

What happened: the first in-repo `verify_all.sh` run on the
final build printed **RC FAIL, TOTAL FAILURES: 10** —
UNIT TESTS FAIL, HTML E2E FAIL (835 passed, 1 failed),
IMPORT FAIL (86 passed, 1 failed). All 10 failures were
stale version pins (`0.11.4-rc.3`) after the
`R5_PRODUCT_VERSION` bump to rc.4, not the R1 fix: 8 FAIL
lines in `contribution.test.ts`, 1 in
`verify_contribution.cjs` ("demo contribution: productId
R5, productVersion 0.11.4-rc.3"), 1 in
`verify_legacy_import.cjs` ("product version is
0.11.4-rc.3 :: 0.11.4-rc.4").

Why it happened: `npm test` was last run green (679/679)
BEFORE the version bump; the bump landed after, and the
pins in the test/harness files still named rc.3. The fix
updated the 16 pins to rc.4 (`contribution.test.ts` ×9,
`verify_contribution.cjs` ×2, `verify_legacy_import.cjs`
×3, `verify_pdf_pages.cjs` ×2 — the last file's fallback
literal only). The D3c history comments in `scrape.js` /
`scrape.test.ts` are history and were not touched. `npm
test` re-run: 679/679. The gate was re-run in full (repo
and fresh clone): **RC PASS both times**, identical
counts. No test was weakened — the pins still assert the
product version, at the new value.

## Gate run — RC PASS (builder, 2026-12-02)

All runs by the builder, on the final build. No safety stop
fired on any run in this round.

### In-repo gate

- `npm test` — exit 0; **679 passed, 0 failed** (14 test
  files).
- `node scripts/verify_actuarial.cjs` — exit 0; **42
  fixtures, 106/106 TP, 0 FP, 0 abstentions, precision
  1.000, recall 1.000, dates 89/89, citation 106/106**,
  ALL GREEN.
- Probes, re-run by the builder: `verify_gate_parity.cjs`
  **7/7** (D1); `verify_review_mirror.cjs` **120/120**;
  `verify_rates_roundtrip.cjs` **37/37** and `ratesCalc`
  unit tests **29/29** (D4); `verify_contribution.cjs`
  **65/65**; `verify_legacy_import.cjs` **27/27**;
  `verify_pdf_pages.cjs` **85/85**.
- `bash scripts/verify_all.sh` — exit 0. Full output saved
  at `/tmp/r5-rc4-repo-verify.log`.

```
R5 RELEASE VERIFICATION — v0.11.4-rc.4
UNIT TESTS: PASS (679 passed, 0 failed)
TYPESCRIPT: PASS (0 errors)
ACTUARIAL: PASS (106 TP / 0 FP / 0 abstentions)
HTML E2E: PASS (836 passed, 0 failed)
DOCX: PASS (3950 passed, 0 failed)
DOCXCHECK: PASS (44 files OK, 0 failed (44 checked))
TEMPLATE: PASS (35 passed, 0 failed)
IMPORT: PASS (87 passed, 0 failed)
RATES: PASS (37 passed, 0 failed)
FINAL GATE: PASS (7 passed, 0 failed)
OFFLINE: PASS (10 passed, 0 failed)
BUILD: PASS (4 passed, 0 failed; size 1357040; sha d39dcdd5272142d06e5e0c16387b67a88f6603bed90443b2d5ff0a1fc05ac488)
OPTIONAL TESTS PASSED/SKIPPED/FAILED: 35/2/0
TOTAL FAILURES: 0
RC RESULT: PASS
```

### Fresh-clone gate

Fresh copy at `~/workspace/r5-rc4-clone` (rsync of the repo
excluding `node_modules`, `__pycache__`, and the vendor
binaries — `vendor/Plan_Summary_Shell.docx`,
`vendor/pbgc-rates-r5-header-v1.1.2.xlsx`; the `.b64`
copies stayed). Fresh copy 5.8 MB.

- `npm ci` — exit 0.
- `bash scripts/verify_all.sh` — exit 0, **first run**,
  counts identical to the repo run. Full output saved at
  `/tmp/r5-rc4-clone-verify.log`.

```
R5 RELEASE VERIFICATION — v0.11.4-rc.4
UNIT TESTS: PASS (679 passed, 0 failed)
TYPESCRIPT: PASS (0 errors)
ACTUARIAL: PASS (106 TP / 0 FP / 0 abstentions)
HTML E2E: PASS (836 passed, 0 failed)
DOCX: PASS (3950 passed, 0 failed)
DOCXCHECK: PASS (44 files OK, 0 failed (44 checked))
TEMPLATE: PASS (35 passed, 0 failed)
IMPORT: PASS (87 passed, 0 failed)
RATES: PASS (37 passed, 0 failed)
FINAL GATE: PASS (7 passed, 0 failed)
OFFLINE: PASS (10 passed, 0 failed)
BUILD: PASS (4 passed, 0 failed; size 1357040; sha d39dcdd5272142d06e5e0c16387b67a88f6603bed90443b2d5ff0a1fc05ac488)
OPTIONAL TESTS PASSED/SKIPPED/FAILED: 35/2/0
TOTAL FAILURES: 0
RC RESULT: PASS
```

### Built-file confirmation (builder, on the shipped file)

- `r5-generator.html`: **1,357,040 bytes**, SHA-256
  `d39dcdd5272142d06e5e0c16387b67a88f6603bed90443b2d5ff0a1fc05ac488`
  — matches both clean-copy builds exactly. Version string
  `v0.11.4-rc.4` present (footer + header = 2, "What's new
  — v0.11.4-rc.4" entry present). **0 `fetch(`**, CSP
  `connect-src 'none'`. Embedded Plan Summary shell decodes
  to 46,951 bytes, SHA-256
  `415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee`
  — matches the vendor file and the rc.3 claim (unchanged).
- The two rc.3 mentions left in the built HTML are history:
  a `scrape.js` D3c code comment and the "What's new —
  v0.11.4-rc.3" entry.

### RC decision

**PASS.** The fix is verified end to end: failing-before
tests (3 extraction + 31 fill) pass after, all earlier
probes pass, the demo `.docx` is identical to rc.3, the
double build is byte-identical, and the gate passes in the
repo and in a fresh clone with identical counts. No
condition failed; no safety stop blocked any run.

## Changed / new files vs the frozen rc.3 tree

No git repo exists locally, so there is no commit hash;
the working tree is the record. Base: the frozen rc.3 tree
(main head `6eef49a`, tag `r5-v0.11.4-rc.3`). Changed
(11 files):

- `r5-generator.html` (rebuilt, 1,357,040 bytes, SHA
  `d39dcdd5…`)
- `packages/module-1-r5/src/extract.js`
- `packages/module-1-r5/src/extract.test.ts`
- `packages/module-1-r5/src/templateFill.js`
- `packages/module-1-r5/src/templateFill.test.ts`
- `packages/module-1-r5/src/contribution.js` (version)
- `packages/module-1-r5/src/contribution.test.ts`
  (version pins)
- `scripts/verify_all.sh` (`VERSION` + `DOCXCHECK` section)
- `scripts/verify_contribution.cjs` (version pins)
- `scripts/verify_legacy_import.cjs` (version pins)
- `scripts/verify_pdf_pages.cjs` (version pins)

New (2 files):

- `docs/RELEASE_NOTES_v0.11.4-rc.4.md`
- `docs/AUDIT_v0.11.4-rc.4.md`

Not changed: `scripts/docxcheck.py` (saved in the repo
before this round, verbatim from the attached checker);
`README.md` (FROZEN line untouched, no rc.4 history entry
added — see release notes); `OPEN_ITEMS.md` (no new
findings); `docs/PERFORMANCE_v0.11.4.md` (timings not
re-run). Not pushed, not tagged, per the fix prompt.

## Open items carried forward

- Office test (Edge file:// load, DOCX in Word, final gate
  on a real case, office timings) — the only proof for the
  office.
- Merge registry.
- 4042 authorization date / UNGB as R5-side inputs — no R5
  JSON field — Herick's decision, no fields added.
- First-clone-run count gap (open observation, not a
  defect): the rc.2 first clone run under-counted TEMPLATE
  (0 vs 35), HTML E2E (835 vs 836), and OPTIONAL (27 vs 35)
  while passing with 0 failures; it did NOT recur in the
  rc.3 or rc.4 clone gates, which printed full counts on
  the first run.
- D3c boundary (recorded, not expanded): in the `rule.na`
  path the whitelist applies only when the field has removal
  phrases in `EXPLICIT_REMOVAL`; cash-balance / mandatory-EEC
  / top-heavy-detail N/A sentences keep their field-specific
  readings.
- R1 boundaries (recorded, not expanded): the `.txt` /
  `.md` extract path is not sanitized at extraction — the
  fill guard covers it; the fill note shows on the Download
  step, not in the step-2 review list, because generation
  happens after review.
