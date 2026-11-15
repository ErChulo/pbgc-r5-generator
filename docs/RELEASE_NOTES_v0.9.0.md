# R5 Generator — Release notes v0.9.0 (2026-11-15)

Final remediation and office acceptance. The office deliverable is
`r5-generator.html` (1,234,829 bytes, single file, file://, 0 fetch,
SHA-256 `9aa428feaf715935d36d5d3f1ba19aee0a12d7628ba3c10151644aeeb4ba5051`,
byte-identical on rebuild). **Release classification: OFFICE
ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION
REQUIRED.** Every automated gate passes (see `docs/AUDIT_v0.9.0.md`);
Microsoft Word compatibility and office browser execution are office
tests, not claimed here.

## What is in this release

### Per-defect resolutions (all verified by the coordinator on the built HTML)

- **Worker 1 — scraper defects (P0-1, P0-3, P0-5, P1-1).** P0-1:
  NRA keeps both later-of alternatives; participation date keeps its
  wording class (coincident / nextFollowing / coincidentOrNextFollowing)
  as distinct kinds; eligibility service keeps all three conditions
  (age 21, one year of eligibility service, 1,000 hours) — number-words
  with parenthetical digits and service qualifiers read generally
  ("one (1) Year of Eligibility Service"); word-only percents read
  (digit wins when present); voluntary employee contributions never
  confused with voluntary employer contributions (noun + verb forms;
  employer-subject sentences refused). P0-3: every N/A answer carries
  a documented `naBasis` (explicit sentence, or document search on an
  established full-plan document type); amendment silence is never N/A;
  `hasDocumentedNaBasis` is the authority and a bare audit line never
  counts. P0-5: `planMetadata.originalPlanEffectiveDate` +
  source (schema v1.5.0) — the shell's "Effective Date of Original
  Plan" paragraph reads only that field, never D1's date by default;
  regression: original 1984-02-01 vs D1 2011-01-01, both shown in their
  proper locations. P1-1: `ordering.js` `orderDocuments` — governing
  documents sorted by effective date, oldest first; unknown/conflicting
  dates keep input order and require confirmation, never a silent sort.
  Tests: 47 new unit tests; actuarial suite 70/70 TP, 0 FP,
  0 abstentions, precision 1.000, recall 1.000, dates 46/46; sample-plan
  recall restored to baseline (St. Rose 39/15/7/0, Blond 41/19/1/0).
- **Worker 2 — pipeline defects (P0-2, P0-4).** P0-2: `runScraper()`
  now runs per-document pipeline then `reconcileAllProvisions`
  (governing rule from the oldest full plan, amendments in
  effective-date order, carry-forward with trace, supersession only
  for the amended provision, conflicts reported never auto-resolved,
  silence never a false missing/N/A); ordering via `resolveOrdering`
  with confirmation blocking; unsupported N/A blocked at final;
  per-stage timings in `state.performance`. P0-4: PDF extraction
  rebuilt on the page tree (`/Pages` `/Kids`, `/Contents` arrays) —
  streams found by object (no more `stream`-inside-`endstream`
  phantoms, no duplicated text); compressed structure with no visible
  tree returns unknown pages, never an inferred number presented as
  verified. Tests: reconciliation E2E 47/47 (including the D1/D2
  regression below); PDF acceptance 32/32 (one page/two streams →
  exactly one page, no duplication; 3-page multi-stream with a
  self-annotated "page 2" → page 2).
- **Carry-forward.** The mandatory regression runs through the actual
  single-HTML workflow: D1 states normal retirement age 65 and a 1.5%
  benefit formula; D2 changes only early retirement age from 55 to 57;
  D2 retains the governing NRA and formula (carried forward, citing
  D1) and shows the revised early retirement age 57. E01/E15 pass;
  end-to-end `verify_e2e.cjs` 376/376, `verify_e2e_docx.py` 300/300.
- **Citation-section repair.** HTML `citationIssues` now exempts
  explicit-absence readings exactly as `pipeline.js` `verifyCitations`
  does (fixes `otherService`); the Review Edit form gained a Citation
  section field, so a reviewer can repair a section-less citation
  (`adoptionDate` → "Preamble") and the save clears the issue under
  the existing approval-reset rules. Review mirror 89/89 (was 77/77);
  E19 passes.
- **Early-unreduced rule.** New general `hasReductionWord` helper
  strips unreduced-meaning phrases ("unreduced", "without reduction",
  "no reduction", "not reduced", "subsidized") before testing for
  "reduced"/"reduction": item 8 now fires on any unreduced phrasing,
  item 9 refuses unreduced sentences, and the item-6 NRA guard uses
  the same helper. Plus a general explicit-removal pre-pass
  ("provides no / does not provide / shall not provide / does not
  offer / no … is provided" + provision phrase) → notApplicable with
  documented basis (fixture f21). E02 passes.

### Office instructions (new)

- The 15-step office checklist is in the README, in the app's Help
  ("Office checklist — 15 steps"), and as a printable record sheet in
  `docs/OFFICE_CHECKLIST.md`: open the GitHub repo; download the raw
  `r5-generator.html`; confirm the `.html` extension; double-click in
  Windows 11; test with the fictional demo; import fictional plan
  documents; confirm document dates and chronological order; run
  extraction; review every material provision and source citation;
  correct unresolved or unsupported results; generate a draft R5;
  open the DOCX in Microsoft Word; check content and layout; test the
  final-publication gate; record the results.
- Draft vs Final is explained in the README and Help: a draft is for
  review; a final is published only when the header is complete, every
  present or ambiguous item is approved, and no citation defect is
  open. A final re-opens to draft when a value is edited or a rate
  input changes.
- The app has no OCR for image-only PDFs. Approved alternatives are
  documented (paste text; JSON upload from the office OCR app; the
  downloadable scraper prompt used with Microsoft Copilot under the
  PBGC license — copy-paste by hand, no API). Do NOT upload real PBGC
  documents to an unrestricted external LLM.
- A diagnostic checklist covers: file opens as text, not HTML;
  extraction returns no text (image-only PDF); rates refused (wrong
  lookup month / missing add-in values); generate locked (header
  incomplete or items pending); .docx will not open (download/share
  issue on iPhone vs desktop).

### Performance (new)

- `docs/PERFORMANCE_v0.9.0.md`: stage timings (file reading; text
  extraction; provision identification; summarization and
  normalization; amendment reconciliation; citation verification;
  DOCX generation; total computational time), median / min / max in
  seconds, from `scripts/measure_timing.cjs` (repeated runs, Node
  v24.22.1, this VM). Computer time only — human review time is not
  included. Final run: DOCX generation medians 1 doc 0.174 s;
  3 docs 0.182 s; 6 docs 0.330 s; 12 docs 0.520 s — all faster than
  the independent references (0.282 / 0.301 / 0.448 / 0.731 s); no
  regression. Totals: 1 doc 0.289 s; 3 docs 0.470 s; 6 docs 1.124 s;
  12 docs 0.944 s. Sample PDFs: St. Rose (71 pp) 4.774 s; Blond
  (106 pp) 7.712 s. Provision identification dominates on real PDFs.
  An earlier 12-doc flag (0.908–1.005 s) was investigated and shown
  to be shared-VM measurement noise, not a code regression: identical
  data measured the same across builds, and the re-run median is
  0.520 s. Office browser timings: OFFICE VERIFICATION REQUIRED
  (instructions in the performance report).
- The Download step now shows the run's stage times when the run
  records them (`state.performance`); a run that records nothing says
  so. Office browser timings: OFFICE VERIFICATION REQUIRED
  (instructions in the performance report).

### End-to-end tests (new)

- `scripts/verify_e2e.cjs` + `scripts/verify_e2e_docx.py` drive the
  complete sequence Upload → Extract → Summarize → Reconcile →
  Verify citations → Review → Generate → Open DOCX (python-docx
  structural verification; actual Microsoft Word opening stays an
  office test). Expected R5 values are hand-written in the harness,
  never generated by the scraper. 19 cases (E01–E19): multiple
  amendments; historical provisions; conflicting dates; multiple PDF
  streams per page; unverified citations; unsupported N/A; different
  compensation definitions; different service definitions; retirement
  eligibility exceptions; benefit formulas; survivor benefits;
  contributions; image-only PDFs; missing document sections;
  incorrect document order; editing a previously approved value;
  stale PBGC rates.
- **Baseline against the v0.8.0 HTML: 222 passed, 25 failed** of 247
  checks; DOCX companion **142 passed, 1 failed** of 143 checks. All
  25 failures fall into three causes: no carry-forward (5), the
  early-unreduced rule (2), and the final gate blocked by
  section-less citations (18). See `docs/AUDIT_v0.9.0.md`.
- **Final against the v0.9.0 HTML: 376 passed, 0 failed** of 376
  checks; DOCX companion **300 passed, 0 failed** of 300 checks
  (30 .docx files). Every baseline failure is fixed; no expected
  result was changed to make a test pass.
- Placement counts verified independently by the coordinator
  (`scripts/verify_placement_counts.cjs` + `.py`, new): generic
  provision-cell checks 1 doc 59, 3 docs 177, 6 docs 354,
  12 docs 708 — 0 failures; plus 88 special-row checks (rows 1, 2, 5,
  6), 126 blank-column checks, 624 label checks; 2,156 checks total,
  0 failed.

### Audit (new)

- `docs/AUDIT_v0.9.0.md`: gates table for every acceptance gate with
  PASS / FAIL / OFFICE VERIFICATION REQUIRED / PENDING, with
  evidence. **Release classification given: OFFICE ACCEPTANCE
  CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION
  REQUIRED** — every automated gate passes on the final build.
  `npm test`: 13 files, **506 passed, 0 failed**. The baseline
  sections of the audit are preserved as the pre-integration record.

## Whole verification (coordinator, 2026-11-15, Node, this VM)

- Unit tests: **506 pass, 0 fail** (`packages/module-1-r5`, vitest).
- Harnesses on the built HTML's own code, all green:
  `verify_actuarial.cjs` ALL GREEN (21 fixtures, 70/70 TP, 0 FP,
  0 abstentions, precision 1.000, recall 1.000, dates 46/46, citation
  text 70/70); `verify_pdf_pages.cjs` 32; `verify_reconciliation_e2e.cjs`
  47; `verify_review_mirror.cjs` 89; `verify_template_fill.cjs` 35;
  `verify_template_fill_docx.py` 46; `verify_missing_items.cjs` 60;
  `verify_missing_items_docx.py` 15; `verify_rates_roundtrip.cjs` 37;
  `verify_contribution.cjs` 65; `verify_e2e.cjs` 376;
  `verify_e2e_docx.py` 300; `verify_placement_counts.cjs` 9 +
  `verify_placement_counts_docx.py` 2,156.
- Recall unchanged: St. Rose 39/15/7/0, Blond 41/19/1/0.
- Offline: 0 `fetch(`, 0 `<script src`, 0 `<link`; build
  byte-identical on re-run (SHA-256
  `9aa428feaf715935d36d5d3f1ba19aee0a12d7628ba3c10151644aeeb4ba5051`).

## Still open

- Office test (Gate 3): Edge file:// load, the 15-step checklist,
  DOCX opened in Microsoft Word, final-publication gate on a real
  case, office performance timings. **Not claimed here.**
- Minor-amendment footnote unreachable from the app: `runScraper`
  does not pass `minorChange` through to the columns (`ordering.js`
  supports it; the app does not feed it).
- The demo carries no `originalPlanEffectiveDate` (D1 is not
  established as the original plan in the fixture), so its Original
  Plan paragraph is blank by design (P0-5).
- `OPEN_ITEMS.md` §15: merge registry / source registry not built;
  SPARR-invalidation scope question still open; 3 residual parser
  gaps from v0.8.0 were fixed in this release (eligibility
  parenthetical digits, word-only percents) except early-service
  rendering differences by section, which remain.
- No production readiness is declared. The audit's "not for
  production" verdict still stands until the office test (Gate 3)
  is done.
