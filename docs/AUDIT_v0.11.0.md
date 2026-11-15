# R5 Generator — Audit report v0.11.0 (2026-11-15)

Audit of the v0.11.0 work: targeted remediation (PDF citation pages,
document classification, minor-amendment footnotes, eligibility
hours) from three builders, integrated and verified by the
integrator on the built HTML. **Release classification: OFFICE
ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION
REQUIRED.** Every automated gate passes; Microsoft Word compatibility
and office browser execution stay OFFICE VERIFICATION REQUIRED.

## What was audited, and against what

- **Baseline:** the audited v0.10.0 build (`r5-generator.html`, SHA-256
  `9945fec3faadaeb5de022a058d07805640e759fdafd2d9414c9841e8477ac5c8`,
  1,253,930 bytes; `docs/AUDIT_v0.10.0.md`). Its gates all passed.
- **Final:** the v0.11.0 built HTML (SHA-256
  `094485c71b3af09b47e7d1eb8da42ddb549b8b590f44214fec0eb6bb0ebf2694`,
  1,305,093 bytes), built twice from a node_modules-free /tmp copy
  with `scripts/build_single_file.py --version v0.11.0`,
  byte-identical.
- **Baseline discrepancy found during this audit:** the builders
  reported vitest counts of 585/586 passed; the integrator's
  baseline re-run (before any integration edit) was **579 passed,
  0 failed**. The builder counts were claims, not established fact.
  The final count on the built sources is **583 passed, 0 failed**
  (579 baseline + 4 new pipeline tests). No test was weakened to
  reach it; the two legitimate expectation changes (E04 page 1,
  5 scrape tests missing → ambiguous) are behaviour changes per
  the assignment, recorded explicitly in the release notes.
- **Correction found during this audit:** none to the v0.10.0
  numbers. St. Rose remains 71 pages, `scan`, verified false;
  recall unchanged.

## Gates

| Gate | Status | Evidence |
|---|---|---|
| Extraction | PASS (final) | Actuarial suite 26 fixtures, 103/103 TP, 0 FP, 0 abstentions, precision 1.000, recall 1.000, dates 57/57, citation text 103/103. Defects fixed generally (bare "N hours" eligibility with schedule/conflict/fragment guards; unresolvable sentences read ambiguous, never a partial value). Sample-plan recall unchanged: St. Rose 39/15/7/0, Blond 41/19/1/0. |
| Reconciliation | PASS (final) | `verify_reconciliation_e2e.cjs` 77/77 on the built HTML (68 builder + 9 integration: footnote full-length arrays, docEdits survival across re-scrapes, ordering-opts five-year filter). E01/E15 pass in the E2E suite. |
| N/A | PASS (final) | Unchanged from v0.10.0: a document-search N/A reaches final only when the source document column records `readComplete: true`; a not-read N/A reconciles to missing. `verify_review_mirror.cjs` 109/109; `verify_missing_items.cjs` 60/60 + docx 15/15; E2E 453/453. |
| PDF references | PASS (final) | `verify_pdf_pages.cjs` 85/85: verified page-tree pages carried into citations (one-page PDF cites page 1, two-page PDF cites page 2 for §3.01 on page 2), scan PDFs cite no page until verified, final blocked with citation-page-unknown. St. Rose 71 pages `scan`, verified false; Blond pages unknown, text intact (244,264 chars). E04 now expects page 1 through bindStep (legitimate correction, recorded in the release notes). |
| Dates | PASS (final) | E03 conflicting dates fully passes. P0-5 unchanged: `originalPlanEffectiveDate` separate from D1. |
| Document ordering | PASS (final) | E15 order checks pass. Five-year historical filtering now reaches ordering from the pipeline when BPD/DOPT are known (integration gap i), proved by the OLD/MID/NEW reconciliation scenario. `orderingOptsFor()` guards against inheriting the demo's DOPT on a fresh upload. |
| Document classification | PASS (final) | Schema v1.6.0, 10-value type enum; `reclassifyDocument` is the one place a type change is made; a correction re-derives N/A bases, invalidates affected approvals, re-opens to draft, and the audit entry survives a subsequent re-scrape (integration gap iii). Targeted vitest 125 passed; reconciliation 77/77. |
| Minor-amendment footnotes | PASS (final) | Footnote documents removed from columns, rendered as numbered footnote paragraphs after "Other relevant history…", with the reviewer's summary or none; uncertain materiality keeps its column and blocks final. 13 new footnote-DOCX checks in `verify_e2e_docx.py` (300/300); template fill 35/35 and 46/46 (docx). |
| Summaries | PASS (final) | E2E value checks 453/453; actuarial suite 103/103; placement counts 59/177/354/708 with 0 failures. |
| Word placement | PASS (structural) | `scripts/verify_e2e_docx.py`: 300 passed, 0 failed of 300 checks across 30 files. Placement counts (`verify_placement_counts_docx.py`): generic 59/177/354/708, special rows 88, blank 126, labels 624 — 2,156 checks, 0 failed. Actual Microsoft Word opening: OFFICE VERIFICATION REQUIRED. |
| Template | PASS (structural) | All files: 3 tables (header 11×5, rates 3×4, provisions 78×4) + clones per block; provisions label column equals the shell's labels; every ZIP part except `word/document.xml` byte-identical to the shell. Shell B SHA-256 `415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee` verified by the build script on every build. |
| Citations | PASS (final) | `citationIssues` exempts explicit-absence readings exactly as `pipeline.js` `verifyCitations` does; review mirror 109/109; E19 passes; E2E 453/453. |
| Review controls | PASS (final) | E05: generate blocked before citation verification, allowed after. E16: editing an approved value resets approval. E17: stale rates block final; fresh rates allow it. E19: final gate passes and a final .docx is produced. New: document-type editor (type select, minor/significant checkboxes, summary + confirmation) in Review; reclassification recorded in `state.docEdits`. |
| Offline test | PASS | The built HTML has 0 fetch (grep), 0 `<script src`, 0 `<link`. CSP meta `connect-src 'none'` at line 6 of the static head. All harnesses run from local files only. |
| Accessibility | PASS | `scripts/verify_a11y.cjs` 10/10: 26/26 labels, 44/44 buttons, tabindex, focus, 4 contrast pairs all ≥ 4.5:1, CSP meta present with `connect-src 'none'`. |
| Single-HTML build | PASS (final) | `r5-generator.html` 1,305,093 bytes, SHA-256 `094485c71b3af09b47e7d1eb8da42ddb549b8b590f44214fec0eb6bb0ebf2694`, byte-identical on rebuild (built twice in a /tmp copy, same SHA). 0 fetch, 0 external script/link, v0.11.0 (`R5_PRODUCT_VERSION = '0.11.0'`, footer + app marker v0.11.0, "What's new — v0.11.0" body). Build marker: `ordering.js` line 1 already matched the build script's expectation, so no script change was needed. |
| Automated regression tests | PASS (final) | `npm test`: 13 files, **583 passed, 0 failed** (2026-11-15). All harnesses green (see integrator re-verification below). |
| Performance report | PASS | `docs/PERFORMANCE_v0.11.0.md`: stage medians/min/max in seconds. Generation medians 1 doc 0.183 s, 3 docs 0.186 s, 6 docs 0.312 s, 12 docs 0.516 s — all faster than the references (0.282 / 0.301 / 0.448 / 0.731 s); the harness reports no regression. St. Rose total 4.925 s, Blond total 7.894 s. Run-to-run variance (three runs of the same final build) recorded in the performance report — see the variance note below. Office browser timings: OFFICE VERIFICATION REQUIRED. |
| Office instructions | PASS | README.md 15-step checklist (step 9 now covers PDF pages and document-type correction; step 13 now covers the minor-amendment footnote), Help region in the app ("What's new — v0.11.0"), `docs/OFFICE_CHECKLIST.md` printable record sheet (v0.11.0). Office execution of the steps: OFFICE VERIFICATION REQUIRED. |

## Run-to-run variance (timing)

The timing harness was run three times on the same final build
(the v0.10.0 audit showed a single run can flag REGRESSION from VM
noise alone). All three runs report "No regression vs reference
measurements". Generation medians (seconds):

| Set | Run 1 | Run 2 | Run 3 | Range | Reference |
|---|---:|---:|---:|---:|---:|
| 1 doc | 0.183 | 0.172 | 0.176 | 0.011 | 0.282 |
| 3 docs | 0.186 | 0.186 | 0.186 | 0.000 | 0.301 |
| 6 docs | 0.312 | 0.285 | 0.293 | 0.027 | 0.448 |
| 12 docs | 0.516 | 0.513 | 0.519 | 0.006 | 0.731 |
| St. Rose total | 4.925 | 4.767 | 4.740 | 0.185 | — |
| Blond total | 7.894 | 7.623 | 7.799 | 0.271 | — |

The spread between runs of the same build (up to 0.185 s on
St. Rose, 0.271 s on Blond) is larger than the gap to any reference
measurement, so small differences between builds are measurement
noise, not code regression. No v0.11.0 change touches the
generation path.

## Integrator re-verification (2026-11-15, final build)

The integrator rebuilt `r5-generator.html` from the builders'
sources (via a node_modules-free /tmp copy; byte-identical on
rebuild, SHA-256
`094485c71b3af09b47e7d1eb8da42ddb549b8b590f44214fec0eb6bb0ebf2694`)
and re-ran every check itself on the built HTML's own code:

- `npm test`: 13 files, **583 passed, 0 failed**. (Baseline before
  integration edits was 579; +4 new pipeline tests. The two
  legitimate expectation changes — E04 page 1, 5 scrape tests
  missing → ambiguous — are behaviour changes per the assignment,
  recorded in the release notes. No test was weakened.)
- `verify_actuarial.cjs` ALL GREEN (26 fixtures, 103/103 TP, 0 FP,
  0 abstentions, precision 1.000, recall 1.000, dates 57/57,
  citation text 103/103); `verify_pdf_pages.cjs` 85/85;
  `verify_reconciliation_e2e.cjs` 77/77; `verify_review_mirror.cjs`
  109/109; `verify_template_fill.cjs` 35/35;
  `verify_template_fill_docx.py` 46/46; `verify_missing_items.cjs`
  60/60; `verify_missing_items_docx.py` 15/15;
  `verify_rates_roundtrip.cjs` 37/37; `verify_contribution.cjs` 65/65;
  `verify_e2e.cjs` **453/453**; `verify_e2e_docx.py` **300/300**;
  `verify_placement_counts.cjs` 9/9 +
  `verify_placement_counts_docx.py` **2,156/2,156** (generic
  provision-cell checks 59/177/354/708, special rows 88, blank 126,
  labels 624); `verify_a11y.cjs` 10/10.
- Sample-plan recall through the built HTML's own PDF extraction:
  St. Rose 39/15/7/0, Blond 41/19/1/0.
- Timing: `measure_timing.cjs` exit 0, "No regression vs reference
  measurements" (12-doc generation median 0.516 s vs reference
  0.731 s; 6-doc 0.312 s vs 0.448 s; 3-doc 0.186 s vs 0.301 s;
  1-doc 0.183 s vs 0.282 s). Runs 2–3 of the same build recorded in
  `docs/PERFORMANCE_v0.11.0.md` for the variance note.

## Pre-existing local drift (not part of this release)

While computing the push-ready file list (local `git hash-object`
vs the remote v0.10.0 blobs at commit
`28133e1827b5ab6e42d33d0fe81fb2e683e9d84a`), the integrator found
files that differ from remote but were NOT touched by any builder
or by the integration work, and are therefore NOT in the push list:

- `apps/r5-gui/src/components/GenerateButton.tsx`,
  `HeaderForm.tsx`, `Onboarding.tsx`, `ProvisionRow.tsx`,
  `Stepper.tsx`, `apps/r5-gui/src/index.css`,
  `apps/r5-gui/tailwind.config.js` — class-name token differences
  (e.g. `font-semibold` / `text-pbgc-blue-900` /
  `text-pbgc-red-700` remote vs `font-bold` /
  `text-pbgc-blue-700` / `text-pbgc-error-600` local). The GUI is
  the frozen v0.1.0 reference; these differences predate v0.11.0
  and need a separate decision — pushing them would ship
  unreviewed, unrelated changes.
- `package-lock.json`, `packages/module-1-r5/package.json` — the
  local module package.json lists `compromise` as a dependency;
  the remote v0.10.0 one does not. Same treatment: not this
  release's change, not pushed.
- `apps/r5-gui/src/assets/vite.svg` — local-only, not in the remote
  tree (Vite template asset, never pushed). Not pushed.
- `vendor/Plan_Summary_Shell.docx`,
  `vendor/pbgc-rates-r5-header-v1.1.2.xlsx` — local-only binaries;
  the remote carries only their `.b64` text copies (identical).
  Binaries cannot go through the snapshot push (UTF-8 only). Not
  pushed.

Nothing else differs from remote. Every file in the push list was
changed by this release's builders, the integrator, or is a new
v0.11.0 document.
