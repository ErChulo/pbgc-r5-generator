# R5 Generator — Release notes v0.10.0 (2026-11-15)

Final corrective actions: six defects from the latest main at audited
v0.9.0. The office deliverable is `r5-generator.html` (1,253,930
bytes, single file, file://, 0 fetch, SHA-256
`9945fec3faadaeb5de022a058d07805640e759fdafd2d9414c9841e8477ac5c8`,
byte-identical on rebuild). **Release classification: OFFICE
ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION
REQUIRED.** Every automated gate passes (see `docs/AUDIT_v0.10.0.md`);
Microsoft Word compatibility and office browser execution are office
tests, not claimed here.

## What is in this release

### Per-defect resolutions (all verified by the coordinator on the built HTML)

- **Defect 1 — NRA anniversary basis (Part 1).** Root cause: the
  anniversary-basis reader only knew a few fixed wordings, so "age
  65 or 5th anniversary of participation, if later" could read as a
  bare 65. Implementation: the reader is generalized
  (`ordinalWordValue`, compound ordinals, basis phrases) — the
  later-of alternative is kept, never collapsed. Changed:
  `packages/module-1-r5/src/scrape.js`,
  `scrape.test.ts`. Regression test: fixture f22 (NRA anniversary
  basis / participation commencement). Result: actuarial suite
  98/98 TP, 0 FP, 0 abstentions.
- **Defect 2 — eligibility AND/OR (Part 1).** Root cause:
  eligibility conditions were read without their connectors, so
  "age 21 OR 1 yr service" could collapse to AND. Implementation:
  every condition is extracted (age 21, 1 yr service, 1,000 hrs)
  and the connectors are preserved with structured
  `materialConditions`. Changed: `scrape.js`, `scrape.test.ts`.
  Regression test: fixture f23 (eligibility OR). Result: 98/98 TP.
- **Defect 3 — employee contributions (Part 1).** Root cause: the
  reader could take the word "voluntary" alone, so "not permitted
  to make voluntary contributions" could read as permission, and
  employer contributions could read as employee ones.
  Implementation: contribution types are distinguished by actor
  with a general negation test. Changed: `scrape.js`,
  `scrape.test.ts`. Regression test: fixture f24 (EEC negation).
  Result: 98/98 TP.
- **Defect 4 — N/A needs a complete document (Part 2 + coordinator
  gap A).** Root cause (Part 2): a document-search N/A (or a legacy
  N/A with no structured basis) could reach final on the basis
  alone, with no proof the reviewer read the document. Part 2
  added the optional `DocumentColumn.readComplete` flag and the
  column parameter on `hasDocumentedNaBasis`; a not-read N/A
  reconciles to missing, and the gate distinguishes the two
  blocks. Gap A (found and closed by the coordinator): the strict
  gate lived only in the TS `pairReadyForFinal`/`finalBlockers`
  path — the built HTML's `naBasisSupported(answer)` took no column
  and Review had no control to set `readComplete`, so the real
  app's final gate was basis-only. Implementation: the HTML's
  `naBasisSupported(answer, documentColumn)` passes the column to
  every delegate (the `scrape.js` / `ordering.js`
  `hasDocumentedNaBasis` twins gained the same optional column
  param for parity, and the pipeline fallback), `pairReadyForFinal`
  / `pairBlockerReason` pass it through with a distinct "Document
  not confirmed as read in full" reason, and Review gained a
  per-document "I read this document in full" checkbox in the
  document editor — saved with the document, recorded in the audit
  log (`state.docEdits`), re-opening a final to draft. An explicit
  quoted sentence stands on its own; with no column the v0.9.0
  basis-only rule applies. The gate is not weakened. The HTML
  demo's three columns now carry `readComplete: true` (Part 2 set
  it only in `demo.ts`; the HTML's own `DEMO_R5_JSON` copy lacked
  it — the review-mirror harness caught it). Changed: `types.ts`,
  `review.ts`, `generate.ts`, `scrape.js`, `ordering.js`,
  `pipeline.js`, `r5-generator.html` (gate + control + demo),
  `review.validation.test.ts`, `ordering.test.ts`, `scrape.test.ts`,
  `verify_review_mirror.cjs`, `verify_e2e.cjs`. Regression test:
  fixture f25; `verify_review_mirror.cjs` §10 (19 checks through
  the built HTML's own code — unconfirmed N/A blocked at final
  with the completeness reason, confirmed N/A passes, the checkbox
  records the confirmation in `docEdits`); the E2E suite drives the
  control for every final-bound case. Result: review mirror
  109/109; E2E 442/442 (was 344/442 with 18 final-bound failures
  before the harness drove the control — all "Document not
  confirmed as read in full").
- **Defect 5 — PDF page numbers (Part 2 + coordinator gap B).**
  Root cause (Part 2): indirect `/Contents` and `/Kids` were not
  resolved, inherited `/Contents` was missed, and a blank page in
  the scan fallback lost the whole map. Part 2 fixed all three.
  Gap B (found and closed by the coordinator): `extractPdf`
  labelled scan-fallback results `verified: true` — it set
  `pageNumbering === 'object'` whenever every text stream mapped,
  regardless of `via: 'scan'`. Implementation: scan-built maps now
  report `pageNumbering: 'scan'` with `verified` / `pageVerified`
  false; only the page tree verifies a number. Correction this
  exposed: the v0.9.0 audit's "St. Rose 71 pages object/verified"
  was the same mislabelling — the St. Rose file has 71 `/Type /Page`
  objects but NO `/Type /Pages` node, so its map always came from
  the scan; it is now honestly `scan`, verified false. Text
  (139,466 chars), page count (71), and recall are unchanged.
  Changed: `extract.js`, `extract.test.ts`,
  `verify_pdf_pages.cjs`, `docs/SCRAPER_PATTERNS.md`. Regression
  test: the `extract.test.ts` scan-fallback blank-page test and
  `verify_pdf_pages.cjs` checks 8 and 13 now assert the corrected
  expectation (`'scan'`, `pageVerified` false) — the old
  expectation was the bug, not the test. Result: PDF pages 56/56.
- **Defect 6 — CSP, accessibility, performance (Part 3).** Root
  cause: the file made no network promise, and two controls had no
  accessible label. Implementation: CSP meta
  `<meta http-equiv="Content-Security-Policy" content="connect-src 'none'">`
  at line 6 of the built HTML's static head; `aria-label` added to
  the header source picker (`headerSourceSelect`) and the rates
  paste box (`#ratesPaste`); new `scripts/verify_a11y.cjs`
  (10 checks, including 2 CSP checks). The a11y fixes live in the
  app-code region the build preserves byte-for-byte, and the
  coordinator verified they survive the rebuild (CSP line 6, both
  labels present, 0 `fetch(`). Changed: `r5-generator.html`,
  `scripts/verify_a11y.cjs`, `docs/PERFORMANCE_v0.10.0.md`.
  Result: a11y 10/10; performance — no regression (see below).

### Version bump

- Product version `0.9.0` → `0.10.0`: `R5_PRODUCT_VERSION` in
  `packages/module-1-r5/src/contribution.js` (the HTML value is
  built from it — an edit to the HTML alone is reverted by the
  rebuild), footer and app marker via
  `scripts/build_single_file.py --version v0.10.0`, README, docs,
  Help ("What's new — v0.10.0"). The version is pinned in
  `contribution.test.ts` (9 places) and `verify_contribution.cjs`
  (2 places); all moved to `0.10.0` with the bump — no test was
  weakened (the 8 failures the bump first produced were all
  version assertions, and all pass at `0.10.0`).
- The timing harness had a filename bug: `measure_timing.cjs`
  hardcoded `docs/PERFORMANCE_v0.9.0.md` as its output, so a run
  overwrote the v0.9.0 report with new numbers under the old title.
  The v0.9.0 report was restored from the pre-run build copy and
  the harness now writes `docs/PERFORMANCE_v<built version>.md`.

### Office instructions (updated)

- README 15-step checklist, step 9: for each document, tick **I
  read this document in full** in the document editor — an N/A
  that rests on a document search cannot reach final until you
  confirm you read that document in full. Step 14: try the gate
  with an unconfirmed N/A — it must refuse, and pass once you tick
  the box. The printable sheet `docs/OFFICE_CHECKLIST.md` (now
  v0.10.0) carries the same steps, and the Final definition now
  includes "every document that an N/A rests on confirmed read in
  full".
- CSP note: the file carries `connect-src 'none'` — it makes no
  network connection. Offline: 0 `fetch(`, 0 `<script src`,
  0 `<link`.

### Performance (updated)

- `docs/PERFORMANCE_v0.10.0.md`: final run on the v0.10.0 build
  (SHA-256 `9945fec3…`, 1,253,930 bytes). DOCX generation medians
  1 doc 0.179 s; 3 docs 0.189 s; 6 docs 0.297 s; 12 docs 0.574 s —
  all faster than the independent references (0.282 / 0.301 / 0.448 /
  0.731 s); the harness reports no regression. Totals: 1 doc
  0.303 s; 3 docs 0.420 s; 6 docs 0.630 s; 12 docs 0.974 s.
  Sample PDFs: St. Rose (71 pp, scan numbering) 4.768 s; Blond
  7.516 s — the realistic workloads match v0.9.0 within 1%
  (4.759 s / 7.472 s). Note: an earlier run of this same final
  build measured 1-doc generation 0.282 s (vs 0.179 s here), so
  small-set differences between runs are shared-VM measurement
  noise, not a code regression. Office browser timings: OFFICE
  VERIFICATION REQUIRED (instructions in the performance report).

### Fixtures

- `tests/fixtures/README.md`: rows added for f22 (NRA
  anniversary-basis, defect 1), f23 (eligibility OR, defect 2),
  f24 (EEC negation, defect 3), f25 (N/A completeness gate, defect
  4), and f21 (explicit removal — was missing from the table).
  Actuarial suite now 25 fixtures: 98/98 TP, 0 FP, 0 abstentions,
  precision 1.000, recall 1.000, dates 55/55, citation text 98/98.

### Audit (new)

- `docs/AUDIT_v0.10.0.md`: gates table for every acceptance gate
  with PASS / FAIL / OFFICE VERIFICATION REQUIRED, with evidence.
  **Release classification given: OFFICE ACCEPTANCE CANDIDATE —
  AUTOMATED GATES PASSED; OFFICE VERIFICATION REQUIRED** — every
  automated gate passes on the final build. `npm test`: 13 files,
  **542 passed, 0 failed**.

## Whole verification (coordinator, 2026-11-15, Node, this VM)

- Unit tests: **542 pass, 0 fail** (`packages/module-1-r5`, vitest).
- Harnesses on the built HTML's own code, all green:
  `verify_actuarial.cjs` ALL GREEN (25 fixtures, 98/98 TP, 0 FP,
  0 abstentions, precision 1.000, recall 1.000, dates 55/55,
  citation text 98/98); `verify_pdf_pages.cjs` 56;
  `verify_reconciliation_e2e.cjs` 47; `verify_review_mirror.cjs`
  109; `verify_template_fill.cjs` 35;
  `verify_template_fill_docx.py` 46; `verify_missing_items.cjs` 60;
  `verify_missing_items_docx.py` 15; `verify_rates_roundtrip.cjs`
  37; `verify_contribution.cjs` 65; `verify_e2e.cjs` 442;
  `verify_e2e_docx.py` 300; `verify_placement_counts.cjs` 9 +
  `verify_placement_counts_docx.py` 2,156;
  `verify_a11y.cjs` 10.
- Recall unchanged: St. Rose 39/15/7/0, Blond 41/19/1/0.
- Template shell: SHA-256
  `415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee`
  (copy B, "Version as of 03/30/2023"), verified by the build
  script on every build.
- Offline: 0 `fetch(`, 0 `<script src`, 0 `<link`; build
  byte-identical on re-run (SHA-256
  `9945fec3faadaeb5de022a058d07805640e759fdafd2d9414c9841e8477ac5c8`).

## Still open

- Office test (Gate 3): Edge file:// load, the 15-step checklist,
  DOCX opened in Microsoft Word, final-publication gate on a real
  case (including the new read-in-full step), office performance
  timings. **Not claimed here.**
- Minor-amendment footnote unreachable from the app: `runScraper`
  does not pass `minorChange` through to the columns (`ordering.js`
  supports it; the app does not feed it).
- The demo carries no `originalPlanEffectiveDate` (D1 is not
  established as the original plan in the fixture), so its Original
  Plan paragraph is blank by design (P0-5).
- `OPEN_ITEMS.md` §15: merge registry / source registry not built;
  SPARR-invalidation scope question still open; early-service
  rendering differs by section.
- No production readiness is declared. The audit's "not for
  production" verdict still stands until the office test (Gate 3)
  is done.
