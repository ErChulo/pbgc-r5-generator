# R5 Generator — Release notes v0.11.2 (2026-11-19)

Legacy-import citation misattribution, found by the adapt436 program
(Gate 2 v0.7.7, N13-FA): the restated-document answers in FA case
24680135 all read 'missing'.

## What changed

**Cause — two defects, one root.** (1) `normalizeProvisions` (app
code) read a legacy v1.0.0 single-object answer as the D1 answer
whatever it cited, so the restated "January 1" plan-anniversary answer
landed on the Original plan document (D1) and the restated column (D4)
read missing. (2) The contribution builder matched
`citation.document` against column names by exact equality only, so a
citation using the short name "Restated Plan Document" was dropped
when the column reads "Restated Plan Document (2019) — Cedar Falls …".

**Fix — one citation rule everywhere.** Exact match wins; a short name
must match exactly one column, otherwise no match — never guessed.
New helpers in `contribution.js` (`resolveCitationColumn` /
`findCitationColumnMatches` / `citationMatchesColumnName`), used by the
dropped-citation gate, the passage and document-level column lookups,
the missing-evidence issue gate, and the header-source kind check.
`normalizeProvisions` places a legacy single answer at the column its
citation names (D1 when there is no citation, no match, or an
ambiguous match — the ambiguity is written to the answer's audit
trail). `citationCode` in `columns.ts` and its HTML mirror render the
same short name as the D-code. A short name matching more than one
column is dropped with a distinct blocking warning
`ambiguous-citation:<findingId>`, never guessed. Schema text updated
(no validation change, still v1.6.1); `docs/CONTRIBUTION.md` and
`docs/CONTRIBUTION_DESIGN.md` now state the rule. The N13 expectation
and the R1-O-23 routing do NOT change.

## Verification (all re-run on the final build)

- Unit tests: **596 passed, 0 failed** (590 at v0.11.1 + 6 new: 5
  citation short-name cases in `contribution.test.ts`, 1
  `citationCode` case in `r5.test.ts`).
- New harness `scripts/verify_legacy_import.cjs`: **22/22** (restated
  citation at D4, citation survives the contribution builder,
  ambiguous → D1 with audit note, no-citation → D1, unknown citation
  → D1 with audit note, citationCode D4/ambiguous/exact, array form
  untouched).
- Actuarial suite: **103/103**, precision 1.000, recall 1.000,
  dates 57/57, citation text 103/103, 0 abstentions.
- E2E: **461/461**; E2E docx **300/300**.
- Review mirror 109/109; PDF pages 85/85; reconciliation 77/77;
  template fill 35/35 + 46/46 docx; missing items 60/60 + 15/15
  docx; rates 37/37; contribution 65/65.
- Placement counts 59/177/354/708, 0 failures, 2,156 docx checks.
- Accessibility 10/10. Recall St. Rose 39/15/7/0, Blond 41/19/1/0.
- Build byte-identical on rebuild from a clean copy (SHA-256
  `ddc65bcbd87a5ef250c7672c62898d5de924a00148d600d32e433a9dabd7c883`,
  1,314,677 bytes, 0 `fetch(`, v0.11.2).

## Release classification

OFFICE ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE
VERIFICATION REQUIRED. No production readiness declared. Office test
still pending: Edge file:// load, DOCX in Word, final gate on a real
case, office timings.

## Still open (not in this release)

- Office test (Edge file://, Word, office timings).
- Merge registry / source registry not built.
- SPARR-invalidation scope question.
- Early-service rendering differs by section.
- Pre-existing local drift in the frozen `apps/r5-gui` reference
  files and `package-lock.json` /
  `packages/module-1-r5/package.json` vs the remote v0.10.0 blobs
  (needs a separate decision; not in the push list).
