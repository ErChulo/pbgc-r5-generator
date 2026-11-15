# R5 Generator — Audit report v0.10.0 (2026-11-15)

Audit of the v0.10.0 work: six final corrective actions from the
latest main at audited v0.9.0, assembled and verified by the
coordinator on the built HTML. **Release classification: OFFICE
ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION
REQUIRED.** Every automated gate passes; Microsoft Word compatibility
and office browser execution stay OFFICE VERIFICATION REQUIRED.

## What was audited, and against what

- **Baseline:** the audited v0.9.0 build (`r5-generator.html`, SHA-256
  `9aa428feaf715935d36d5d3f1ba19aee0a12d7628ba3c10151644aeeb4ba5051`,
  1,234,829 bytes; `docs/AUDIT_v0.9.0.md`). Its gates all passed.
- **Final:** the v0.10.0 built HTML (SHA-256
  `9945fec3faadaeb5de022a058d07805640e759fdafd2d9414c9841e8477ac5c8`,
  1,253,930 bytes), built twice from a /tmp copy with
  `scripts/build_single_file.py --version v0.10.0`, byte-identical.
- **Correction found during this audit:** the v0.9.0 audit's "St. Rose
  71 pages object/verified" was wrong. The St. Rose file has 71
  `/Type /Page` objects but NO `/Type /Pages` node, so its page map
  always came from the file-order scan fallback — which v0.9.0
  labelled verified. v0.10.0 labels it `scan`, verified false (defect
  5, gap B). Text, page count, and recall are unchanged.

## Gates

| Gate | Status | Evidence |
|---|---|---|
| Extraction | PASS (final) | Actuarial suite 25 fixtures, 98/98 TP, 0 FP, 0 abstentions, precision 1.000, recall 1.000, dates 55/55, citation text 98/98. Defects 1–3 fixed generally (anniversary-basis NRA, AND/OR eligibility with structured material conditions, EEC actor + negation). Sample-plan recall unchanged: St. Rose 39/15/7/0, Blond 41/19/1/0. |
| Reconciliation | PASS (final) | `verify_reconciliation_e2e.cjs` 47/47 on the built HTML. E01/E15 pass in the E2E suite. |
| N/A | PASS (final) | A document-search N/A (or legacy N/A with no structured basis) reaches final only when the source document column records `readComplete: true`; an explicit quoted sentence stands alone; a not-read N/A reconciles to missing. Proved through the built HTML: review mirror §10 (19 checks) — unconfirmed N/A blocked at final with the completeness reason, confirmed N/A passes; the Review checkbox records the confirmation in the audit log (`state.docEdits`). E2E 442/442. |
| PDF references | PASS (final) | `verify_pdf_pages.cjs` 56/56: indirect `/Contents` + `/Kids` resolved, inherited `/Contents`, scan fallback survives blank pages; scan-built maps report `pageNumbering: 'scan'`, `verified` / `pageVerified` false — only the page tree verifies a number. St. Rose 71 pages `scan`, verified false (see correction above); Blond pages unknown, text intact (244,264 chars). E04/E13 pass. |
| Dates | PASS (final) | E03 conflicting dates fully passes. P0-5 unchanged: `originalPlanEffectiveDate` separate from D1; demo paragraph blank by design (D1 not established as the original plan). |
| Document ordering | PASS (final) | E15 order checks pass. `orderDocuments` inlined (`R5Ordering`); governing docs by effective date, oldest first; unknown/conflicting dates keep input order and require confirmation. |
| Summaries | PASS (final) | E2E value checks 442/442; actuarial suite 98/98; placement counts 59/177/354/708 with 0 failures. |
| Word placement | PASS (structural) | `scripts/verify_e2e_docx.py`: 300 passed, 0 failed of 300 checks across 30 files. Placement counts (`verify_placement_counts_docx.py`): generic 59/177/354/708, special rows 88, blank 126, labels 624 — 2,156 checks, 0 failed. Actual Microsoft Word opening: OFFICE VERIFICATION REQUIRED. |
| Template | PASS (structural) | All files: 3 tables (header 11×5, rates 3×4, provisions 78×4) + clones per block; provisions label column equals the shell's labels; every ZIP part except `word/document.xml` byte-identical to the shell. Shell B SHA-256 `415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee` verified by the build script on every build. |
| Citations | PASS (final) | `citationIssues` exempts explicit-absence readings exactly as `pipeline.js` `verifyCitations` does; review mirror 109/109; E19 passes; E2E 442/442. |
| Review controls | PASS (final) | E05: generate blocked before citation verification, allowed after. E16: editing an approved value resets approval. E17: stale rates block final; fresh rates allow it. E19: final gate passes and a final .docx is produced. New: the per-document "I read this document in full" checkbox is the only way to confirm a document read; it records in `docEdits` and re-opens a final to draft. |
| Offline test | PASS | The built HTML has 0 fetch (grep), 0 `<script src`, 0 `<link`. CSP meta `connect-src 'none'` at line 6 of the static head. All harnesses run from local files only. |
| Accessibility | PASS | `scripts/verify_a11y.cjs` 10/10: 26/26 labels (including the new read-in-full checkbox), 44/44 buttons, tabindex, focus, 4 contrast pairs all ≥ 4.5:1, CSP meta present with `connect-src 'none'`. |
| Single-HTML build | PASS (final) | `r5-generator.html` 1,253,930 bytes, SHA-256 `9945fec3faadaeb5de022a058d07805640e759fdafd2d9414c9841e8477ac5c8`, byte-identical on rebuild (built twice in a /tmp copy, same SHA). 0 fetch, 0 external script/link, v0.10.0 (`R5_PRODUCT_VERSION = '0.10.0'`, footer + app marker v0.10.0). |
| Automated regression tests | PASS (final) | `npm test`: 13 files, **542 passed, 0 failed** (2026-11-15). All harnesses green (see coordinator re-verification below). |
| Performance report | PASS | `docs/PERFORMANCE_v0.10.0.md`: stage medians/min/max in seconds. Generation medians 1 doc 0.179 s, 3 docs 0.189 s, 6 docs 0.297 s, 12 docs 0.574 s — all faster than the references (0.282 / 0.301 / 0.448 / 0.731 s); the harness reports no regression. Realistic workloads match v0.9.0 within 1%: St. Rose total 4.768 s (v0.9.0: 4.759 s), Blond total 7.516 s (v0.9.0: 7.472 s), 12-doc total 0.974 s (v0.9.0: 0.989 s). An earlier run of this same final build measured 1-doc generation 0.282 s (vs 0.179 s here) — the swing between runs of the same build exceeds any difference from v0.9.0, and no v0.10.0 change touches the generation path — so small-set differences are shared-VM measurement noise, not a code regression. Office browser timings: OFFICE VERIFICATION REQUIRED. |
| Office instructions | PASS | README.md 15-step checklist (steps 9 and 14 now cover the read-in-full confirmation), Help region in the app ("What's new — v0.10.0"), `docs/OFFICE_CHECKLIST.md` printable record sheet (v0.10.0). Office execution of the steps: OFFICE VERIFICATION REQUIRED. |

## Coordinator re-verification (2026-11-15, final build)

The coordinator rebuilt `r5-generator.html` from the part workers'
sources (via a /tmp copy; byte-identical on rebuild, SHA-256
`9945fec3faadaeb5de022a058d07805640e759fdafd2d9414c9841e8477ac5c8`) and
re-ran every check itself on the built HTML's own code:

- `npm test`: 13 files, **542 passed, 0 failed**. (The version bump
  first produced 8 failures in `contribution.test.ts`, all pinned
  version assertions at `0.9.0`; all moved to `0.10.0` with the bump
  and pass. No test was weakened.)
- `verify_actuarial.cjs` ALL GREEN (25 fixtures, 98/98 TP, 0 FP,
  0 abstentions, precision 1.000, recall 1.000, dates 55/55,
  citation text 98/98); `verify_pdf_pages.cjs` 56/56;
  `verify_reconciliation_e2e.cjs` 47/47; `verify_review_mirror.cjs`
  109/109; `verify_template_fill.cjs` 35/35;
  `verify_template_fill_docx.py` 46/46; `verify_missing_items.cjs`
  60/60; `verify_missing_items_docx.py` 15/15;
  `verify_rates_roundtrip.cjs` 37/37; `verify_contribution.cjs` 65/65;
  `verify_e2e.cjs` **442/442**; `verify_e2e_docx.py` **300/300**;
  `verify_placement_counts.cjs` 9/9 +
  `verify_placement_counts_docx.py` **2,156/2,156** (generic
  provision-cell checks 59/177/354/708, special rows 88, blank 126,
  labels 624); `verify_a11y.cjs` 10/10.
- Sample-plan recall through the built HTML's own PDF extraction:
  St. Rose 39/15/7/0, Blond 41/19/1/0.
- Timing: `measure_timing.cjs` exit 0, "No regression vs reference
  measurements" (12-doc generation median 0.574 s vs reference
  0.731 s; 6-doc 0.297 s vs 0.448 s; 3-doc 0.189 s vs 0.301 s;
  1-doc 0.179 s vs 0.282 s). An earlier run of the same final build
  measured 1-doc generation 0.282 s — same build, different run —
  which is the noise evidence for the small-set variance. The timing
  harness had a filename bug
  (it hardcoded `docs/PERFORMANCE_v0.9.0.md` as its output and
  overwrote the v0.9.0 report with the new run's numbers); the
  v0.9.0 report was restored from the pre-run build copy and the
  harness now writes `docs/PERFORMANCE_v<built version>.md`.
- Two expectation changes were made during this integration, both
  corrections of wrong expectations, not concealments: the
  scan-fallback blank-page test (`'object'` → `'scan'`, verified
  false) and St. Rose in `verify_pdf_pages.cjs` check 8
  (`'object'` → `'scan'`, verified false). Both are the defect-5
  fix itself, recorded in `docs/SCRAPER_PATTERNS.md` and
  `docs/RELEASE_NOTES_v0.10.0.md`. No other expected result was
  changed to make a test pass.

## Release classification

**OFFICE ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE
VERIFICATION REQUIRED.** Every automated acceptance gate passes on
the final build. Do not claim Microsoft Word compatibility or office
browser execution has passed — both stay OFFICE VERIFICATION REQUIRED
until the office tests run.

## Still open

- Office test (Gate 3): Edge file:// load, the 15-step checklist,
  DOCX opened in Microsoft Word, final-publication gate on a real
  case (including the new read-in-full step), office performance
  timings.
- Minor-amendment footnote unreachable from the app: `runScraper`
  does not pass `minorChange` through to the columns.
- The demo carries no `originalPlanEffectiveDate`, so its Original
  Plan paragraph is blank by design (P0-5).
- Merge registry / source registry not built; SPARR-invalidation
  scope question still open; early-service rendering differs by
  section (residual parser gap).
