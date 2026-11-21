# R5 Generator — Release notes v0.11.3 (2026-11-21)

Eight confirmed defects, found by four read-only investigations
against v0.11.2. All eight are repaired, each with regression tests,
and the build is rebuilt as v0.11.3. Schema stays v1.6.1 — no repair
changed a shape.

## What changed

**R5-01 — SPARR and stale rates (three parts).** `invalidateStaleRates`
cleared cover-page rates and all provenance but left
`planMetadata.sparr` untouched, so a SPARR calculated under an old
termination date survived a NOIT/NOD/termination-type change with no
provenance behind it.
(a) The invalidation now clears the SPARR per-rate: only when a
changed input is one of the SPARR inputs (NOIT date, NOD date,
termination type) and only when the SPARR is calculator-derived (a
SPARR provenance entry exists, or the record's `sparrAccepted` is
true). DOPT-only and plan-anniversary-only changes keep it — SPARR is
SPARR(TID, UNGB), neither is an input. A provenance-less SPARR (flex
import, actuary entry) has no recorded TID/UNGB basis, so it is left
to reviewer judgment.
(b) `dataHasRates` now counts a lone calculator-derived SPARR, so the
final gate freshness-checks it (a JSON loaded already-stale, where no
UI edit ever fires the invalidation).
(c) A re-import whose SPARR was refused (TID Status not OK, UNGB
missing — `parseRatesXlsx` returns `sparr: null` + warning) now
clears the old calculator-derived SPARR instead of keeping it while
replacing the provenance wholesale; a provenance-less SPARR is left
alone. All three repairs are mirrored in the single-file HTML.

**R5-02 — the scraper read the wrong service kind (four parts).**
(1) The eligibility rule read years with no qualifier, so a
Vesting-Service or Credited-Service sentence was read as an
eligibility-service rule. It now reads with the
`eligibility|participation` qualifier and declines when the years
attach to another named kind; the kind is carried into
`structured.materialConditions` as `serviceKind`. A reader bug found
while fixing this is also fixed: the qualifier alternation was
un-grouped, so a two-word qualifier never matched
("Year of Eligibility Service" went ambiguous).
(2) The disability age-40 branch labelled any service years
"vesting svc". It now reads the years qualified for vesting and uses
the generic "yrs service" label for any other kind.
(3) An early-reduced list now reads the same in a paragraph and in a
section: the sentence rule collects every "N Years of X Service"
alternative with its kind and joins them with "or", as the block rule
already did; the block rule is no longer hardcoded to §4.02/§4.2 — it
keys on a section whose heading contains "early retirement", so a plan
numbering it §3.2 gets the same reading. A single-sentence section
stays the sentence rule's job (a list-form guard keeps the block rule
from stealing unreduced/reduction sentences).
(4) The block rule's hardcoded number alternation (digits, "fifteen",
"ten") is replaced with the shared NUMBER_TOKEN reader, so word-form
years ("thirty", "twenty-five") now read; the sentence path preserves
the OR connector instead of flattening it to ';'.

**R5-03 — ambiguous/no-match citation accepted as verified evidence
(document-level contribution path only).** The document-level branch
used a null column match only to set `sourceKind: 'other'` and always
set `accessStatus: 'verified'`. It now calls
`findCitationColumnMatches` first: more than one match → the ref is
not built, the passage branch's ambiguity exception text is set, a
blocking `ambiguous-citation:<findingId>` warning is added, and a
blocking missing-evidence issue is added explicitly (the existing
issue-adding condition requires a citable answer, which is false
here); no match → the same treatment with the dropped-evidence
warning/exception; exactly one match → unchanged (ref with
`sourceKind: 'plan document'`, Image Viewer number from the column).
The branch comment claiming the drop rule does not apply is updated.
The passage-level path and the v0.11.2 correction are untouched.

**R5-04A — TS final gate ignored uncertain amendment materiality.**
`generate.ts` `finalBlockers` never called
`materialityUncertainBlockers` (the HTML final gate inlined it). It
now does, after the dates loop. A fully-approved case with D2's
materiality uncertain now blocks final in the TS gate exactly as in
the HTML gate; confirming the classification clears it.

**R5-04B — header edit after final generation left the stale final
downloadable.** The `[data-meta]` handler only cleared the generated
blob when rates actually went stale. When `syncMeta` actually changes
a value it now sets `documentStatus = 'draft'` and clears
`generated`, `generatedName`, `downloaded`, `contributionExport`,
`contributionDownloaded` — the same five-line clear every other edit
handler uses. The `[data-header-source]` change handler, which
cleared the blob but left the status final, gets the same draft reset.

## Verification (all re-run on the final build)

- Unit tests: **613 passed, 0 failed** (596 at v0.11.2 + 17 new: 6
  SPARR invalidation, 1 materiality gate, 1 rates re-import, 2
  document-level citation, 7 scraper kind/OR/word-form cases).
- Actuarial suite: **103/103**, precision 1.000, recall 1.000,
  dates 57/57, citation text 103/103, 0 abstentions.
- E2E: **461/461**; E2E docx **300/300**. Three E2E expectations
  updated to the corrected label (E01 texts say "Years of Vesting
  Service", so "10 yrs vesting svc" — a behaviour change per the
  defect fix, recorded here; no test was weakened).
- Legacy import: **27/27** (22 at v0.11.2 + 5 new check-h cases for
  the ambiguous document-level citation).
- Review mirror: **120/120** (new §8 materiality case and §11
  header-edit case).
- PDF pages 85/85; rates round-trip 37/37; contribution 65/65;
  reconciliation 77/77; template fill 35/35 + 46/46 docx; missing
  items 60/60 + 15/15 docx; a11y 10/10.
- Placement counts 59/177/354/708, 0 failures, 2,156 docx checks.
  New block-boundary harness
  (`scripts/verify_placement_blocks.cjs` +
  `verify_placement_blocks_docx.py`): **9/9 + 1,432/1,432** — D4–D6
  in the second block, D7–D9 in the third, first column of every
  block full, "same" only inside a block, minor-amendment footnote in
  place, case number '01234567' kept with its leading zero in the
  .docx and in the `<case>R5.docx` filename.
- Performance: generation medians 1 doc 0.193 s, 3 docs 0.192 s,
  6 docs 0.331 s, 12 docs 0.703 s — all faster than the references
  (0.282 / 0.301 / 0.448 / 0.731 s); no regression.
  `docs/PERFORMANCE_v0.11.3.md`.
- Build byte-identical on rebuild from a clean copy (SHA-256
  `ccb09770c5d22c86ae794ce112ff524b8243dd612341c2e4934f7a3ee0646f29`,
  1,328,596 bytes, 0 `fetch(`, v0.11.3). Shell SHA-256 unchanged
  (`415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee`).
  CSP `connect-src 'none'` preserved.

## Release classification

OFFICE ACCEPTANCE CANDIDATE — AUTOMATED GATES PASSED; OFFICE
VERIFICATION REQUIRED. No production readiness declared. Office test
(Edge file:// load, DOCX in Word, final gate on a real case) is still
the only proof for the office. Still open: office test, merge
registry, 4042 authorization date / UNGB as R5-side inputs (no R5
JSON field exists — design decision for Herick, recorded in
OPEN_ITEMS.md, no fields added).
