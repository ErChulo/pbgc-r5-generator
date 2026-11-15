# R5 Generator — Audit report v0.9.0 (2026-11-15)

Audit of the v0.9.0 work by Worker 3 (office instructions, performance,
end-to-end tests), with the coordinator's final re-verification appended
below. The baseline sections record the v0.8.0 HTML as it stood before
the parallel workers' edits; the final sections record the v0.9.0 built
HTML. **Release classification: OFFICE ACCEPTANCE CANDIDATE —
AUTOMATED GATES PASSED; OFFICE VERIFICATION REQUIRED.** Every automated
gate passes; Microsoft Word compatibility and office browser execution
stay OFFICE VERIFICATION REQUIRED.

## What was audited, and against what

- **Baseline:** the v0.8.0 HTML (`r5-generator.html`, commit a5fc3ae) as it
  stood before the parallel workers' edits. End-to-end harness
  `scripts/verify_e2e.cjs` + `scripts/verify_e2e_docx.py`, run against it.
- **Mid-integration state (superseded — preserved as a record):** while
  this audit was first written, Worker 2 rewrote the HTML `runScraper`
  region (file mtime 2026-11-15 18:32). The embedded `pipeline.js` did
  not yet provide the new API the rewritten `runScraper` calls
  (`R5Pipeline.reconcileAllProvisions`), so the HTML at that moment
  refused every scrape. The v0.8.0 baseline below was re-verified
  against a reconstruction of the v0.8.0 HTML built from the script
  snapshot taken at 18:20 (`/tmp/r5-check.js`, no
  `reconcileAllProvisions`, with the Worker 3 Help and performance
  edits). The reconstruction lives in `/tmp/r5-v080.html` and is NOT
  in the repo. The harness accepts `E2E_HTML=<path>` for that run.
  The coordinator has since rebuilt the HTML from the workers' sources
  (see "Coordinator re-verification" below); the mid-integration state
  no longer exists.

## Gates

| Gate | Status | Evidence |
|---|---|---|
| Extraction | PASS (final) | Actuarial suite 21 fixtures, 70/70 TP, 0 FP, 0 abstentions, precision 1.000, recall 1.000, dates 46/46, citation text 70/70. P0-1 wording variations pass (participation classes, NRA later-of vs bare 65, 3-condition eligibility, employer vs employee voluntary). Sample-plan recall restored: St. Rose 39/15/7/0, Blond 41/19/1/0. |
| Reconciliation | PASS (final) | `verify_reconciliation_e2e.cjs` 47/47 on the built HTML: D1 NRA 65 + 1.5% formula carried forward into D2 with D1 citation; D2 early age amended 55→57; supersession only for that provision; silence never a false missing/N/A; order confirmation blocks and records. E01/E15 pass in the E2E suite. |
| N/A | PASS (final) | E06: bare N/A refused with the affirmative-evidence error; evidenced N/A merges. Every N/A answer carries a documented `naBasis`; `hasDocumentedNaBasis` is the authority; a bare audit line never counts. Demo N/A answers carry structured `naBasis`; review mirror 89/89. |
| PDF references | PASS (final) | `verify_pdf_pages.cjs` 32/32: one page/two streams (plain + Flate) → exactly one page, no duplication; 3-page multi-stream with self-annotated "page 2" → page 2; Kids order beats file order; compressed structure → unknown page, text intact; St. Rose 71 pages object/verified; Blond pages unknown, text intact (244,264 chars). E04/E13 pass. |
| Dates | PASS (final) | E03 conflicting dates fully passes. P0-5: `originalPlanEffectiveDate` separate from D1 (regression 1984-02-01 vs 2011-01-01 in `templateFill.test.ts`); demo paragraph blank by design (D1 not established as the original plan). |
| Document ordering | PASS (final) | E15 order checks pass. `orderDocuments` inlined (`R5Ordering`); governing docs by effective date, oldest first; unknown/conflicting dates keep input order and require confirmation; excluded/kept documents never dropped. |
| Summaries | PASS (final) | E2E value checks 376/376; actuarial suite 70/70; placement counts 59/177/354/708 with 0 failures. Material conditions preserved (later-of alternatives, wording classes, service kinds, compensation qualifiers). |
| Word placement | PASS (structural) | `scripts/verify_e2e_docx.py`: 300 passed, 0 failed of 300 checks across 30 files. Placement counts (`verify_placement_counts_docx.py`): generic 59/177/354/708, special rows 88, blank 126, labels 624 — 2,156 checks, 0 failed. Actual Microsoft Word opening: OFFICE VERIFICATION REQUIRED. |
| Template | PASS (structural) | All files: 3 tables (header 11×5, rates 3×4, provisions 78×4) + clones per block; provisions label column equals the shell's labels; every ZIP part except `word/document.xml` byte-identical to the shell. Shell B SHA-256 verified. |
| Citations | PASS (final) | `citationIssues` exempts explicit-absence readings exactly as `pipeline.js` `verifyCitations` does; the Edit form gained a Citation section field (`adoptionDate` → "Preamble" repairs and clears). Review mirror 89/89; E19 passes; E2E 376/376. |
| Review controls | PASS (final) | E05: generate blocked before citation verification, allowed after. E16: editing an approved value resets approval. E17: stale rates block final; fresh rates allow it. E19: final gate passes and a final .docx is produced. Unsupported N/A blocked at final. |
| Offline test | PASS | The built HTML has 0 fetch (grep). All harnesses run from local files only. |
| Single-HTML build | PASS (final) | `r5-generator.html` 1,234,829 bytes, SHA-256 `9aa428feaf715935d36d5d3f1ba19aee0a12d7628ba3c10151644aeeb4ba5051`, byte-identical on rebuild (built twice in a /tmp copy, same SHA). 0 fetch, 0 external script/link, v0.9.0. |
| Automated regression tests | PASS (final) | `npm test`: 13 files, **506 passed, 0 failed** (2026-11-15). All harnesses green (see coordinator re-verification below). |
| Performance report | PASS | `docs/PERFORMANCE_v0.9.0.md`: stage medians/min/max in seconds (final run: generation 1 doc 0.174 s, 3 docs 0.182 s, 6 docs 0.330 s, 12 docs 0.520 s — all faster than the references; no regression). Office browser timings: OFFICE VERIFICATION REQUIRED. |
| Office instructions | PASS | README.md 15-step checklist, Help region in the app, `docs/OFFICE_CHECKLIST.md` printable record sheet. Office execution of the steps: OFFICE VERIFICATION REQUIRED. |

## End-to-end baseline (v0.8.0 HTML)

`scripts/verify_e2e.cjs`: **222 passed, 25 failed** of 247 checks, 19 cases
(E01–E19), 14 .docx files produced. `scripts/verify_e2e_docx.py`:
**142 passed, 1 failed** of 143 checks.

All 25 failures fall into three causes — nothing else failed:

1. **No carry-forward (5 checks + 1 Word cell).** E01 ×4, E15 ×1 (see
   Reconciliation gate). Design expectation is REVIEW_VALIDATION.md §A.
2. **Early-unreduced rule can never fire (2 checks).** The v0.8.0 HTML
   rule rejects any sentence matching `/reduced|reduction/i` before it
   checks `/unreduced/i`; "unreduced" contains "reduced". E02 D1
   ("unreduced Early Retirement Pension") reads missing instead of
   present; E02 D2 (explicit removal sentence) reads missing instead of
   notApplicable. Worker 1's file.
3. **Final gate unreachable from scraper output (18 checks).** Every
   standard case plus E05/E06/E16/E17 is blocked at generate-final by
   `adoptionDate` + `otherService` "Citation has no plan section" (see
   Citations gate). E19 proves the gate itself works when citations are
   complete.

Passed outright: E03 conflicting dates; E05 pre-verification block;
E06 bare-N/A refusal; E07 compensation definitions; E08 service
definitions; E09 retirement eligibility exceptions; E10 benefit
formulas + SSF; E11 survivor benefits; E12 contributions; E13
image-only PDF; E14 missing sections; E18 image-only PDF alone
(run-scraper refuses, no data built, error shown, document kept).

## Current hybrid HTML (not the baseline)

`scripts/verify_e2e.cjs` against the repo file as it stands now:
**22 passed, 32 failed, 0 .docx files.** `runScraper` refuses every
case: "The structured pipeline is not loaded (R5Pipeline) -
reconciliation cannot run, so nothing was scraped." The rewritten
`runScraper` requires `R5Pipeline.reconcileAllProvisions`, which the
embedded `pipeline.js` does not provide. E19 additionally fails on the
new "N/A has no documented basis" final-gate rule. This is the
mid-integration state, not a baseline. The coordinator rebuilds and
re-runs.

## Performance (Node v24.22.1, this VM — relative, not absolute)

`scripts/measure_timing.cjs` → `docs/PERFORMANCE_v0.9.0.md`. Computer
time only; human review time is not included. DOCX generation medians
vs the reference measurements (1 doc 0.282 s; 3 docs 0.301 s; 6 docs
0.448 s; 12 docs 0.731 s):

| Doc count | Generation median (s) | Min (s) | Max (s) | Reference (s) |
|---:|---:|---:|---:|---:|
| 1 | 0.191 | 0.178 | 0.242 | 0.282 |
| 3 | 0.215 | 0.193 | 0.257 | 0.301 |
| 6 | 0.516* | 0.350 | 1.206 | 0.448 |
| 12 | 0.560 | 0.534 | 0.694 | 0.731 |

\* 6-doc median re-measured: 11 fresh runs, median **0.327 s** (min
0.308 s, max 0.504 s) — below the reference. Cause of the first run's
+0.068 s: measurement noise on the shared VM, not a code regression
(`templateFill.js` untouched in v0.9.0).

Total computational time (medians): 1 doc 0.291 s; 3 docs 0.496 s;
6 docs 2.365 s (inflated by the same noise — above the 12-doc total);
12 docs 0.955 s. Sample PDFs: St. Rose (71 pp, 139,466 chars) 4.442 s
(identify 3.463 s, extract 0.745 s, generate 0.224 s); Blond (106 pp,
244,369 chars) 7.638 s (identify 6.231 s, extract 1.139 s, generate
0.262 s). Demo generation median 0.213 s. Provision identification
dominates on real PDFs; summarization, reconciliation, and citation
verification are ~0.000–0.002 s everywhere. Office browser timings:
OFFICE VERIFICATION REQUIRED (instructions in the performance report).

## Coordinator re-verification (2026-11-15, final build)

The coordinator rebuilt `r5-generator.html` from the workers' sources
(via a /tmp copy; byte-identical on rebuild, SHA-256
`9aa428feaf715935d36d5d3f1ba19aee0a12d7628ba3c10151644aeeb4ba5051`) and
re-ran every check itself on the built HTML's own code:

- `npm test`: 13 files, **506 passed, 0 failed**.
- `verify_actuarial.cjs` ALL GREEN (21 fixtures, 70/70 TP, 0 FP,
  0 abstentions, precision 1.000, recall 1.000, dates 46/46, citation
  text 70/70); `verify_pdf_pages.cjs` 32/32;
  `verify_reconciliation_e2e.cjs` 47/47; `verify_review_mirror.cjs`
  89/89; `verify_template_fill.cjs` 35/35;
  `verify_template_fill_docx.py` 46/46; `verify_missing_items.cjs`
  60/60; `verify_missing_items_docx.py` 15/15;
  `verify_rates_roundtrip.cjs` 37/37; `verify_contribution.cjs` 65/65;
  `verify_e2e.cjs` **376/376**; `verify_e2e_docx.py` **300/300**;
  `verify_placement_counts.cjs` 9/9 +
  `verify_placement_counts_docx.py` **2,156/2,156** (generic
  provision-cell checks 59/177/354/708, special rows 88, blank 126,
  labels 624).
- Sample-plan recall restored to the v0.8.0 baseline through the built
  HTML's own PDF extraction: St. Rose 39/15/7/0, Blond 41/19/1/0.
  (Mid-integration it had shifted to 38/8/14/1 and 40/15/5/1; root
  cause was Worker 1's P0-3 related-term guards matching bare word
  stems anywhere in the document — fixed generally by tightening
  guards to provision phrases tested against statements only, plus
  definition-sentence and top-heavy guards. Details in
  `docs/SCRAPER_PATTERNS.md`.)
- Timing: `measure_timing.cjs` exit 0, "No regression vs reference
  measurements" (12-doc generation median 0.520 s vs reference
  0.731 s; 6-doc 0.330 s vs 0.448 s). The earlier 12-doc flag
  (0.908–1.005 s) was investigated and shown to be shared-VM
  measurement noise, not a code regression.
- No expected result was changed to make a test pass.

## Release classification

**OFFICE ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE
VERIFICATION REQUIRED.** Every automated acceptance gate passes on
the final build. Do not claim Microsoft Word compatibility or office
browser execution has passed — both stay OFFICE VERIFICATION REQUIRED
until the office tests run.

## Still open

- Office test (Gate 3): Edge file:// load, the 15-step checklist,
  DOCX opened in Microsoft Word, final-publication gate on a real
  case, office performance timings.
- Minor-amendment footnote unreachable from the app: `runScraper`
  does not pass `minorChange` through to the columns.
- The demo carries no `originalPlanEffectiveDate`, so its Original
  Plan paragraph is blank by design (P0-5).
- Merge registry / source registry not built; SPARR-invalidation
  scope question still open; early-service rendering differs by
  section (residual parser gap).
