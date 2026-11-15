# R5 Generator — Release notes v0.11.0 (2026-11-15)

Targeted remediation: PDF citation pages, document classification,
minor-amendment footnotes, eligibility hours, plus integration of
the three builder parts. The office deliverable is
`r5-generator.html` (1,305,093 bytes, single file, file://, 0 fetch,
SHA-256
`094485c71b3af09b47e7d1eb8da42ddb549b8b590f44214fec0eb6bb0ebf2694`,
byte-identical on rebuild). **Release classification: OFFICE
ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION
REQUIRED.** Every automated gate passes (see
`docs/AUDIT_v0.11.0.md`); Microsoft Word compatibility and office
browser execution are office tests, not claimed here.

## What is in this release

### Per-defect resolutions (all verified by the integrator on the built HTML)

- **Defect 1 — PDF citation pages (NEW P0).** Root cause:
  `bindStep()` dropped `firstTextPage`, `pageNumbering`,
  `pageVerified`, and `pageTexts` from `R5Extract.extractFile()`,
  and `runScraper()` passed dead fields and no page metadata, so
  the scraper defaulted to page 1 or null. Implementation: the
  `PdfPageMetadata` shape is declared in `types.ts` (with
  `pdfPagesVerified()` / `normalizePdfPageMetadata()`);
  `pipeline.js` `identifyProvisions()` takes kind + pageMetadata,
  applies the verified `firstTextPage`, and nulls unverified pages;
  `bindStep` stores `d.pageMetadata`; `runScraper` passes kind +
  pageMetadata. No schema change. Changed:
  `packages/module-1-r5/src/types.ts`,
  `packages/module-1-r5/src/pipeline.js`,
  `packages/module-1-r5/src/pipeline.test.ts`,
  `scripts/verify_pdf_pages.cjs`, `r5-generator.html`.
  Regression test: `pipeline.test.ts` 8 new tests;
  `verify_pdf_pages.cjs` §14–16 through the built HTML's own code
  in a vm harness (one-page §3.01 PDF cites page 1; scan PDF page
  null, final blocked with citation-page-unknown; two-page PDF
  §3.01 on page 2 cites page 2). Result: `verify_pdf_pages.cjs`
  85/85; E2E 453/453.
- **Defect 2 — document classification (NEW P1).** Root cause: the
  document type came only from the filename classifier and was
  never correctable. Implementation: schema v1.6.0 (`types.ts` +
  `schema/r5.schema.json`) with a 10-value type enum and optional
  `DocumentColumn` fields (`minorChange`, `significantChange`,
  `materialityUncertain`, `materialityConfirmed`,
  `minorChangeSummary`, `affectsSeparatedVested`,
  `affectsMajorityOwner`); `classifyAmendmentMateriality` in
  `types.ts` with a twin in `ordering.js`; `ordering.js`
  `reclassifyDocument` is the ONE place a type change is made;
  `review.ts` `applyDocumentTypeChange` re-derives N/A bases,
  invalidates the approvals the change affects, and re-opens the
  case to draft; the HTML document editor has a type select,
  minor/significant checkboxes, summary + confirmation controls;
  `runScraper` passes all flags through. Changed: `types.ts`,
  `ordering.js`, `ordering.test.ts`, `review.ts`,
  `review.validation.test.ts`, `schema/r5.schema.json`,
  `scripts/verify_reconciliation_e2e.cjs`,
  `scripts/verify_e2e.cjs`, `r5-generator.html`. Regression test:
  targeted vitest 125 passed; `verify_reconciliation_e2e.cjs`
  77/77 (68 builder + 9 integration); a11y 10/10.
- **Defect 3 — minor-amendment footnotes (STILL_THERE P1).** Root
  cause: `runScraper` rebuilt `documentColumns` without
  `minorChange` / `significantChange`, so the footnote path was
  unreachable. Implementation: `templateFill.js` footnote
  rendering — footnote documents are removed from the columns and
  rendered as numbered footnote paragraphs after "Other relevant
  history…"; a minor amendment goes in a footnote with your
  summary, or none; an amendment whose materiality is uncertain
  keeps its column and blocks final until you confirm it. Changed:
  `packages/module-1-r5/src/templateFill.js`,
  `templateFill.test.ts`, `scripts/verify_e2e.cjs`,
  `r5-generator.html`. Regression test: 13 new footnote-DOCX
  checks in `verify_e2e_docx.py` (300/300); template fill 35/35
  and 46/46 (docx).
- **Defect 4 — eligibility hours (STILL_THERE P0).** Root cause:
  `hoursOfServiceMatch` required the literal words "hours of
  service" in both branches, so "with 1,000 hours" returned null
  and the hours condition was silently dropped. Implementation
  (all in `scrape.js`, general): `hoursOfServiceMatch` accepts
  bare "N hours" in digits and words with guards (a qualified
  reading wins; "N hours per week/day/month" is a schedule, never
  a threshold; word/digit disagreement returns conflict;
  longer-number fragments are never read); `yearsOfServiceMatch`
  takes the same conflict/fragment guards; `NUMBER_TOKEN` accepts
  teens in hundreds/thousands; connectors read symmetrically so
  hours-before-years keeps AND/OR. Changed:
  `packages/module-1-r5/src/scrape.js`, `scrape.test.ts`; added
  `tests/fixtures/f26-eligibility-hours.txt` +
  `.expected.json`. Regression test: 2 new tests in
  `scrape.test.ts` plus wording variations (hours before years,
  digit-only, word + parenthetical digits, "1,000 or more hours",
  "fifteen hundred hours", OR variants, schedule → no hours
  invented, conflicts → ambiguous, fragment → missing, mixed
  logic out of order → ambiguous). Result: actuarial suite
  103/103 TP, 0 FP, 0 abstentions (26 fixtures).

### Integration items (found and closed by the integrator)

- **E04 updated to the new expectation (legitimate correction).**
  E04 in `scripts/verify_e2e.cjs` asserted the old behaviour
  ("single-page PDF citation page is null, never invented") and
  passed only because the harness's `loadDocs` bypassed `bindStep`
  and set no `pageMetadata`. It now expects page 1 with no
  verification needed, and loads through `bindStep`: the harness's
  FileReader stub became a delivering stub (mirrors
  `verify_pdf_pages.cjs`), and a new `uploadViaBindStep` helper
  builds bytes per kind, fires `docFiles:change`, and stages
  `_extractInfo` so existing extract checks read the same fields.
  E04's `customAfterScrape` went from 2 checks to 3 (page 1,
  `citationVerificationRequired` false, `pageMetadata.pageVerified`
  true). No other expectation was weakened. E2E 453/453.
- **Version bump to v0.11.0.** `R5_PRODUCT_VERSION` in
  `contribution.js` 0.10.0 → 0.11.0; all 9 pins in
  `contribution.test.ts` moved; `verify_contribution.cjs` pins
  moved; `verify_pdf_pages.cjs` fallback pins moved; the
  "What's new — v0.11.0" body in the HTML rewritten (verified
  PDF pages, correctable document types, minor-amendment
  footnotes, bare-hours eligibility, ambiguous-not-missing,
  audit log kept across re-scrapes, five-year filter when
  BPD/DOPT are known); footer/header labels v0.11.0. History
  comments mentioning v0.10.0 left untouched.
- **Pipeline gap (i) — ordering options threaded.** `resolveOrdering`
  called ordering with no opts, so the BPD/DOPT five-year
  historical filter never reached ordering from the pipeline.
  `resolveOrdering(columns, opts)` now forwards `opts` to
  `R5Ordering.orderDocuments`, and `reconcileAllProvisions`
  forwards `opts.orderingOpts` when there is no confirmed order.
  The HTML gains `orderingOptsFor()`: it returns `{bpd, dopt}`
  from `state.data.coverPage` only when the loaded case's
  document names match `state.docs` in order (same case being
  re-scraped); a fresh upload after `loadDemo` never inherits the
  demo's DOPT. Regression test: `pipeline.test.ts` — opts
  forwarded (captured via stubbed `R5Ordering`); a reconciliation
  scenario with OLD (2005) / MID (2015) / NEW (2020) documents
  excludes OLD only on the second run, once DOPT 2025-06-30 is
  known. `verify_reconciliation_e2e.cjs` 77/77.
- **Pipeline gap (ii) — footnote documents reconciled.**
  `reconcileAllProvisions` only reconciled `order.ordered` docs,
  so footnote-only documents never got extraction records.
  It now returns full-length provision arrays (one answer per
  column): ordered docs first, then every remaining column in
  column order. A footnote doc gets its own extraction records
  via single-document `reconcileProvision` — a stated provision
  reads its own value with its own citation, a silent provision
  reads missing, with no carry-forward in or out. Any other
  non-ordered doc (excluded, non-governing, historical) gets the
  synthetic missing record the old padding made. Regression test:
  `pipeline.test.ts` (footnote doc's stated NRA reads present
  'Age 65' with its own citation, no `carriedForward`; a
  silent-about-formula footnote doc reads missing; an excluded
  non-footnote doc keeps synthetic missing) + a reconciliation
  harness check that provision arrays are full-length with the
  footnote document included. 48/48 pipeline tests.
- **Pipeline gap (iii) — audit log kept across re-scrapes.**
  `loadData` wiped `state.docEdits` on every re-scrape, so a
  reclassification audit entry did not survive a subsequent
  scraper re-run. It now keeps entries matched by document name
  (or old columns by `docIndex`), remaps `docIndex`,
  `orderedBefore` / `orderedAfter`, and invalidated pair keys to
  the new column order, and drops unmatched entries — a genuinely
  new case drops all entries, so no audit leaks across cases.
  Decisions, approvals, and verifications still reset; only the
  audit log is preserved. Regression test: reconciliation harness
  — reclassify a document, re-run `runScraper` without nulling
  `state.data`, and the reclassification entry survives at the
  remapped index with the corrected type intact.
  `verify_reconciliation_e2e.cjs` 77/77.
- **Build-script marker — no change needed.** The ordering
  builder restored the exact old first line of `ordering.js`
  (`/* Document ordering for the R5 Plan Summary (v0.9.0, P1-1).`),
  which matches the build script's marker expectation exactly, so
  the build passes from a clean copy (verified: byte-identical
  rebuild, SHA
  `094485c71b3af09b47e7d1eb8da42ddb549b8b590f44214fec0eb6bb0ebf2694`).
  The v0.11.0 note lives on line 2 of `ordering.js`. The build
  script was not changed.
- **Ambiguous, not missing (assignment requirement 4) — IMPLEMENTED.**
  The builder declined unresolvable sentences so the item became
  missing, arguing a single rule cannot emit merge-level ambiguous
  status. The integrator found a contained, general merge-level
  change that can: a rule test may return
  `{ declined: true, reason: '...' }` (no value); `scrapePlanText`
  records the first decline per field in a new `declined` map;
  at assembly, in the `cands.length === 0` branch, a decline emits
  `status: 'ambiguous', value: null`, with the declined sentence as
  the citation, the reason in the note, and the audit entry. A
  decline outranks a document-search N/A (provision wording was
  found) but never outranks a present value from another sentence.
  Decline sites converted (all after the eligibility gate, so
  non-eligibility sentences still return null): age word/digit
  disagreement, years conflict, hours conflict, unresolvable
  years/hours phrases, mixed AND/OR out of canonical order.
  Regression test: the 5 builder tests changed missing →
  ambiguous (value null, note carries the reason, citation holds
  the sentence) plus a new "clean sentence wins over a declined
  one" test; `scrape.test.ts` 122/122. This is a behaviour change
  per the assignment (same class of legitimate correction as E04).

## Verification (all re-run by the integrator on the final build)

- `npm test`: 13 files, **583 passed, 0 failed** (baseline before
  integration was 579; +4 new pipeline tests). Note: the builders
  reported 585/586 — the integrator's baseline re-run was 579, so
  the builder counts were claims, not established fact; 583 is the
  re-run number on the final build.
- `verify_actuarial.cjs`: **ALL GREEN** — 26 fixtures, 103/103 TP,
  0 FP, 0 abstentions, precision 1.000, recall 1.000, dates 57/57,
  citation text on true positives 103/103.
- `verify_pdf_pages.cjs`: **85/85**.
- `verify_reconciliation_e2e.cjs`: **77/77**.
- `verify_review_mirror.cjs`: **109/109**.
- `verify_template_fill.cjs`: **35/35**;
  `verify_template_fill_docx.py`: **46/46**.
- `verify_missing_items.cjs`: **60/60**;
  `verify_missing_items_docx.py`: **15/15**.
- `verify_rates_roundtrip.cjs`: **37/37**.
- `verify_contribution.cjs`: **65/65**.
- `verify_e2e.cjs`: **453/453**; `verify_e2e_docx.py`: **300/300**.
- `verify_placement_counts.cjs`: **9/9**;
  `verify_placement_counts_docx.py`: **2,156/2,156** (generic
  59/177/354/708, special 88, blank 126, labels 624).
- `verify_a11y.cjs`: **10/10**.
- Sample-plan recall through the built HTML's own PDF extraction:
  St. Rose 39/15/7/0 (71 pages, scan, 139,466 chars),
  Blond 41/19/1/0 (244,264 chars).
- Timing: `measure_timing.cjs` — "No regression vs reference
  measurements". Generation medians: 1 doc 0.183 s (ref 0.282 s),
  3 docs 0.186 s (ref 0.301 s), 6 docs 0.312 s (ref 0.448 s),
  12 docs 0.516 s (ref 0.731 s). Full detail:
  `docs/PERFORMANCE_v0.11.0.md` (run-to-run variance recorded
  there — see the audit note on VM noise).
- The embedded template shell SHA-256 is still
  `415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee`
  (verified by the build script on every build).
- The built HTML has 0 `fetch(`, 0 external script/link, and CSP
  `connect-src 'none'` present.

## Still open

- Office test (Edge file:// load, DOCX in Word, final gate on a
  real case) — OFFICE VERIFICATION REQUIRED.
- Merge registry not built; SPARR-invalidation scope question.
- The exact R1 F1–F7 footing identities and any $1/$2 rounding
  tolerance remain the user's ruling (outside this release).
- Pre-existing local drift found during the push-list check (NOT
  part of this release, NOT in the push list): the frozen
  `apps/r5-gui` reference files and `package-lock.json` /
  `packages/module-1-r5/package.json` differ from the remote
  v0.10.0 blobs (GUI class-name token differences; the local module
  package.json lists `compromise` as a dependency, the remote one
  does not). See `docs/AUDIT_v0.11.0.md` and `OPEN_ITEMS.md`.
