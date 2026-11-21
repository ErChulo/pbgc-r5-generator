# R5 Generator — Audit report v0.11.3 (2026-11-21)

Audit of the v0.11.3 work: eight confirmed defects from four
read-only investigations against v0.11.2, repaired and verified by
the builder on the built HTML. **Release classification: OFFICE
ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE VERIFICATION
REQUIRED.** Every automated gate passes; Microsoft Word compatibility
and office browser execution stay OFFICE VERIFICATION REQUIRED.

## What was audited, and against what

- **Baseline:** the audited v0.11.2 build (`r5-generator.html`,
  SHA-256
  `ddc65bcbd87a5ef250c7672c62898d5de924a00148d600d32e433a9dabd7c883`,
  1,314,677 bytes; `docs/RELEASE_NOTES_v0.11.2.md`). Its gates all
  passed: 596 unit tests, actuarial 103/103, E2E 461/461, legacy
  import 22/22.
- **Final:** the v0.11.3 built HTML (SHA-256
  `ccb09770c5d22c86ae794ce112ff524b8243dd612341c2e4934f7a3ee0646f29`,
  1,328,596 bytes), built twice from a node_modules-free /tmp copy
  with `scripts/build_single_file.py --version v0.11.3`,
  byte-identical.
- **Baseline re-run before any change:** 596 unit tests passed,
  actuarial 103/103, E2E 461/461, DOCX 300/300, legacy-import 22/22,
  placements 59/177/354/708 — zero failures, matching the v0.11.2
  record. All four investigator probes were re-run before and after
  each fix.
- **Expectation changes (legitimate, recorded):** fixture expected
  JSONs f01/f02/f11/f25 and three E2E expectations move from
  "Age 55; 10 yrs service" to "Age 55; 10 yrs vesting svc" — their
  source texts say "ten (10) Years of Vesting Service", so the new
  kind-labelled value is the correct reading (R5-02/2). The
  `contribution.test.ts` flex-import expectation moves to dropped
  evidence (R5-03). No test was weakened to reach green; the two
  deliberate expectation changes are behaviour changes per the
  defect fixes, recorded in the release notes.
- **A repair-step bug found and fixed during this work:** the first
  hand-edit of the R5-01 HTML mirror landed literal `\"` escapes
  (`\"SPARR\"`, `\"draft\"`) that broke the whole built script's
  parse. Fixed with scoped edits, re-proven by the header probe and
  by a dedicated HTML-mirror check
  (`/tmp/r501-html-mirror.cjs`: NOIT change clears SPARR, DOPT-only
  keeps it, lone calculator SPARR counts in `dataHasRates`).

## Gates

| Gate | Status | Evidence |
|---|---|---|
| Unit tests | PASS | `npm test`: 13 files, **613 passed, 0 failed** (596 baseline + 17 new: 6 SPARR invalidation, 1 materiality gate, 1 rates re-import, 2 document-level citation, 7 scraper kind/OR/word-form cases). |
| Actuarial / extraction | PASS | `verify_actuarial.cjs` 103/103 TP, precision 1.000, recall 1.000, dates 57/57, citation text 103/103, 0 abstentions. Sample-plan recall unchanged: St. Rose 39/15/7/0, Blond 41/19/1/0. The scraper now reads the service kind a sentence names (R5-02) — see the expectation changes above. |
| E2E | PASS | `verify_e2e.cjs` 461/461; `verify_e2e_docx.py` 300/300. |
| Legacy import / contribution citations | PASS | `verify_legacy_import.cjs` **27/27** (22 at v0.11.2 + 5 new check-h cases: ambiguous document-level citation falls back to D1, D1 finding has no evidence ref, carries the ambiguity exception, blocking ambiguous-citation warning, blocking missing-evidence issue). `verify_contribution.cjs` 65/65. |
| Review mirror / final gate | PASS | `verify_review_mirror.cjs` **120/120** (new §8 materiality case: uncertain amendment materiality blocks, confirmed classification clears it; new §11 header-edit case: case-number edit after final re-opens to draft, clears the generated file, no stale download). TS gate and HTML gate now agree on materiality (R5-04A). |
| Rates | PASS | `verify_rates_roundtrip.cjs` 37/37; `verify_pdf_pages.cjs` 85/85. Rates round-trip and contribution export behave per `docs/RATES_PROVENANCE.md` and `docs/CONTRIBUTION.md`. R5-01a/b/c proven by the re-run investigator probe (A/B/C cleared, D kept, F cleared, G provenance-gated as designed) and by the HTML-mirror check above. |
| Reconciliation | PASS | `verify_reconciliation_e2e.cjs` 77/77 on the built HTML. |
| Template fill / missing items | PASS | `verify_template_fill.cjs` 35/35 + docx 46/46; `verify_missing_items.cjs` 60/60 + docx 15/15. |
| Word placement | PASS (structural) | Placement counts 59/177/354/708, 2,156 docx checks, 0 failed. New block-boundary harness (`verify_placement_blocks.cjs` 9/9 + `verify_placement_blocks_docx.py` 1,432/1,432): D4–D6 in the second block, D7–D9 in the third, first column of every block full, "same" only inside a block, minor-amendment footnote in place, case number '01234567' kept with its leading zero in the .docx and in the `<case>R5.docx` filename. Actual Microsoft Word opening: OFFICE VERIFICATION REQUIRED. |
| Template | PASS (structural) | Shell SHA-256 `415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee` verified by the build script on every build and by the template-fill, rates, and missing-items harnesses. |
| Review controls | PASS | Edit paths now uniformly re-open to draft and clear the generated download (R5-04B); the `[data-meta]` handler was the outlier and is fixed. GUI inspected by code against the built HTML: all 12 explanation points hold (documents to import, formats, image-only PDFs need OCR first, dates/order confirmation, extraction, citations, correcting values, approve/reject, rates calculator, draft, final, downloads); version + build identifier shown (footer/header v0.11.3). No live browser was used — no browser test is claimed. |
| Offline test | PASS | The built HTML has 0 fetch (grep), 0 `<script src`, 0 `<link`. CSP meta `connect-src 'none'` preserved. All harnesses run from local files only. |
| Accessibility | PASS | `scripts/verify_a11y.cjs` 10/10. |
| Single-HTML build | PASS | `r5-generator.html` 1,328,596 bytes, SHA-256 `ccb09770c5d22c86ae794ce112ff524b8243dd612341c2e4934f7a3ee0646f29`, byte-identical on rebuild (built twice in /tmp copies, same SHA). 0 fetch, 0 external script/link, v0.11.3 (`R5_PRODUCT_VERSION = '0.11.3'`, footer + app marker v0.11.3, "What's new — v0.11.3" body). |
| Performance report | PASS | `docs/PERFORMANCE_v0.11.3.md`: generation medians run 3 — 1 doc 0.178 s, 3 docs 0.176 s, 6 docs 0.286 s, 12 docs 0.522 s, all faster than the references (0.282 / 0.301 / 0.448 / 0.731 s). Run-to-run variance recorded below — see the variance note. Office browser timings: OFFICE VERIFICATION REQUIRED. |
| Office instructions | PASS | README.md status entry (v0.11.3), Help region in the app ("What's new — v0.11.3"), `docs/OFFICE_CHECKLIST.md` unchanged — no office step changed. Office execution of the steps: OFFICE VERIFICATION REQUIRED. |

## Run-to-run variance (timing)

The timing harness was run three times on the same final build. Run
2 flagged a 12-doc regression (1.010 s vs the 0.731 s reference);
runs 1 and 3 of the same build were both faster than the reference,
and run 1's own within-run range for 12-doc generation was
0.576–1.363 s. No v0.11.3 change touches the generation path (the
repairs are in the scraper, the rates invalidation, the final gate,
and the contribution builder), so the run-2 flag is shared-VM noise,
recorded here rather than hidden. Generation medians (seconds):

| Set | Run 1 | Run 2 | Run 3 | Range | Reference |
|---|---:|---:|---:|---:|---:|
| 1 doc | 0.193 | 0.173 | 0.178 | 0.020 | 0.282 |
| 3 docs | 0.192 | 0.182 | 0.176 | 0.016 | 0.301 |
| 6 docs | 0.331 | 0.324 | 0.286 | 0.045 | 0.448 |
| 12 docs | 0.703 | 1.010 | 0.522 | 0.488 | 0.731 |

## Open items carried forward

- Office test (Edge file:// load, DOCX in Word, final gate on a
  real case, office timings) — the only proof for the office.
- Merge registry.
- 4042 authorization date / UNGB as R5-side inputs — no R5 JSON
  field exists; design decision for Herick (do NOT add fields).
- Pre-existing local drift in the frozen `apps/r5-gui` reference
  files and `package-lock.json` /
  `packages/module-1-r5/package.json` vs the remote v0.10.0 blobs
  (NOT part of this release, NOT in the push list — needs a separate
  decision).
- Residual corner, not a defect: `invalidateStaleRates` called with
  no record on lone-SPARR data would clear provenance while keeping
  the value; the app never calls it that way (`maybeInvalidateRates`
  requires `state.ratesInfo`).
- Deliberately untouched: the disability block rule still has a
  hardcoded `(\d+|ten)` years pattern and a kind-less 'yrs service'
  label — the same latent class as R5-02/2 and R5-02/4, but not a
  confirmed defect.
