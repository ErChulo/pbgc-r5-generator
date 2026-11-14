# R5 WorkProductContribution export (v0.7.0)

Step 5 of the generator downloads `<caseNumber>R5.contribution.json` —
the R5 contribution to the shared ledger that feeds R1. One file, one
case, the reviewed state that generated the `.docx`. Nothing in the
`.docx` path changed.

Design record: `docs/CONTRIBUTION_DESIGN.md`. This document describes
what shipped. The design is the record of what was intended; where the
two differ, the deviations are listed below.

## Format

- Protocol `0.1.0`, the same version AMB publishes
  (`~/workspace/pbgc-pa-amb-analysis/src/contribution.ts`). One additive
  top-level field: `protocolVersion: "0.1.0"`.
- `productId "R5"`, `productVersion "0.7.0"`, `downstreamDependencies
  ["R1"]`, `calculationRunId null`, `publishedBy "system"`,
  `subjectScope "plan"`, `subjectIds []` on every finding.
- `fragments []` — the filled `.docx` is the narrative; v0.7.0 carries
  no narrative fragments.
- Status is `reviewed` iff every pair was reviewed, else `draft`. It is
  never `approved`. A rejected pair makes its finding `disputed`, and
  the package is refused (validator rule G13).
- `sourceSnapshotId` is `sha256:` + SHA-256 of the canonical reviewed
  state (data + decisions + same-marks, stable JSON). Recomputing it
  from the same reviewed state gives the same id; editing a provision
  after Generate clears `state.generated`, and the download refuses
  until the case is generated again.
- SHA-256 comes from `crypto.subtle`. If it is unavailable the download
  refuses with a plain-language error. There is no weak-hash fallback.

## Findings (demo case: 194)

| Group | Count | Id shape |
| --- | --- | --- |
| One per (field, document) pair | 183 (61 fields × 3 docs) | `r5:<field>:<docSlug>` |
| One per document column | 3 | `r5:document:<docSlug>` |
| One per non-null header date | 5 (`dopt`, `dotr`, `nodDate`, `noitDate`, `dobf`) | `r5:date:<field>` |
| Plan identity | 1 | `r5:header:identity` |
| Front-page facts | 1 | `r5:header:front-page-facts` |
| Rates | 1 (SPARR, exception — no SPARR provenance entry) | `r5:rates:sparr` |
| Rates | 0 (demo has no lump-sum / annuity rates) | `r5:rates:lump-sum-segments`, `r5:rates:annuity-schedule` |

Every finding has `materiality { material: true, rule: null }`,
`supersedes null`, `derivedFromFindingIds []`.

- Present → `fact`. Ambiguous → `interpretation`, statement ends with
  `— AMBIGUOUS: <note>.` (demo: `earlyRetirementAdjustment` D1).
- Missing → `exception`, value `"missing"`, a missing-evidence
  exception, and a blocking open issue.
- Not applicable → `fact`, value `"n/a"`, no issue.
- Uncitable (a present or ambiguous answer with no document + section)
  → `exception` with a missing-evidence exception, never a guessed
  citation. A citation naming a document that is not one of the
  reviewed columns is dropped, never cited (see deviation below).

## Evidence

- Citable only when the citation has a document AND a section, both
  non-empty strings. Page is null unless actually recorded.
- Citation text: `"Image Viewer Document #N"` plus `", page N"` when a
  page is known; `"Image Viewer document number pending"` when the
  number is unknown.
- Image Viewer number resolution, per document: the Review answer
  wins; else the column's single number wins; none or several numbers
  → a blocking open issue (`missing-image-viewer-number` /
  `multiple-image-viewer-numbers`). The number is flagged, never
  guessed.
- Rates evidence: file source = spreadsheet-cell on the Outputs sheet
  of `pbgc-rates-r5-header-v1.1.2.xlsx` (B3 lump-sum, E3 annuity, B8
  SPARR), `acquisition "imported"`, `sourceKind "work product"`. Paste
  source (inputs contain `"pasted from calculator Outputs"`) =
  user-entered location, `acquisition "user-entered"`,
  `documentId "pasted-calculator-outputs"`, `sourceKind "other"`.

## R1 placements used (design §8, sourced in the R1 shell / sample language)

| R1 topic | R5 fields |
| --- | --- |
| `retirement_rules` | 11 retirement fields + `consensualLumpSum` |
| `benefit_formula` | 27 fields: disability 2, benefit / other service, formula 7, cash-balance 6, supplemental 3, `formConversionBasis` + `defaultActuarialEquivalence`, top-heavy formula 5 |
| `vesting` | `topHeavyVesting`, `vestingService`, `vestingScheduleDeferred`, `oneYearBreakInService` |
| `preretirement_death` | `preRetirementDeathBenefit` |
| `annuity_forms` | `normalSingleForm`, `normalMarriedForm` |
| `additional_comments` | `postRetirementDeathBenefit`, `transferProvisions`, `cashOutDeferred` |
| `plan_documents` | `adoptionDate`, `additionalProvisions` (+ `interpretations` when the value contains freeze — see deviation) |
| `ownership_limit` | `majorityOwners` |
| `phase_in` | document findings, when any phase-in is non-null |
| `relevant_dates` | header dates, except `dobf` → `plan_documents` |
| `valuation_rates` | lump-sum and annuity rates findings |
| `data_issues` | added when a finding is missing |
| `interpretations` | added when a finding is ambiguous |

Overlays only add topics; they never remove the base topic. A finding
whose base topics are empty keeps the overlays and still gets an
`unplaced` open issue, because the conclusion itself has no sourced
destination.

## Open placements (design §9 — `intendedR1Topics []` + non-blocking `unplaced` issue)

9 provision fields: `planAnniversary`, `groupsCovered`,
`eligibilityRequirements`, `participationDate`,
`eligibilityParticipationService`, `mandatoryEECContributions`,
`mandatoryEECInterest`, `mandatoryEECWithdrawn`, `voluntaryEEC`.
Plus: plan identity, front-page facts, and the SPARR finding.

No topic key, section, or code was coined. The §8.3 excluded sections
(`participant_counts`, `benefit_offsets`, `expected_retirement`,
`accrued_at_normal`, `max_guarantee`, `asset_allocation`,
`allocation_4022c`, `pre_dopt_adjustments`, `post_dopt_retirees`,
`lump_sums`, `estimated_adjustments`, `post_nrd`, `qdros`, `bsrs`,
`expense_loading`, `liability_analysis`) carry no R5 finding.

## Validation (design §12.1, 14 rules)

The download validates the package before writing the file. On failure
it shows the errors and downloads nothing. Rules: protocol version,
product / case / producedAt / publishedBy / snapshot shape,
`calculationRunId` null, status draft-or-reviewed, schema required
lists, every finding has evidence or an exception, evidence linkage
both ways (every evidence id is cited, every cited id is present), no
duplicate ids, id shapes, no `approved` / `disputed` status,
`supersedes` null, `subjectIds []` + `subjectScope "plan"`, topics
within the 29 AMB keys, Image Viewer number null-or-non-empty-string,
and required follow-ups cover the open blocking issues (checked
against the log when the log is passed).

## Audit log

`buildAuditLog()` gains `contribution: state.contributionExport ||
null` — filename, protocol version, product version, source snapshot
id, produced at, status, finding count, citation count, warning count,
open issue count, actuary. The audit filename stays
`r5-audit-log.json`.

## Deviations from the design (closest faithful reading)

1. **Freeze substring (§8.1).** The design says `additionalProvisions`
   targets `interpretations` when the value contains `"freez"`, and
   says the demo D2 value `"Accruals frozen 2020-01-01; no COLA"`
   qualifies — but `"frozen"` does not contain `"freez"`. Implemented
   `/freez|froz/i` (freeze / frozen / freezing) to honor the design's
   own example.
2. **Dropped-citation exception text (§12.1).** The design says a
   dropped citation's finding "carries the §5.1 exception", but the
   §5.1 uncitable text falsely claims "no section". Implemented a
   distinct exception: `"Citation names <document>, which is not one
   of the reviewed document columns; the citation was dropped, never
   cited."` plus a blocking warning `dropped-evidence:<findingId>`
   and a blocking missing-evidence issue.
3. **Review edits clear `state.generated`.** The design assumes
   existing code clears it on edit; it did not for Review edits
   (save-edit, save-doc, decide, approve-field, bulkApprove). Added
   the clearing in those handlers and at every other `generated=null`
   site. This also makes the `.docx` button refuse a stale `.docx` —
   a fix, not a generation-path change.
4. **Step 5 handler uses the effective reviewed state**
   (`clone(state.data)` + `provisions()`, exactly as Generate builds
   it) instead of literal `state.data`, which is stale after a Review
   edit — contradicting §2 ("the reviewed state that generated the
   `.docx`"). It also calls `syncHeaderInputs()` first, as Generate
   does.
5. **Column-multiple Image Viewer numbers.** Only the blocking
   `"other"` issue (`multiple-image-viewer-numbers:<evidenceId>`), not
   also a missing-number issue — the numbers exist, they disagree.
6. **Divergence open issue.** An adoption-date divergence gets a
   blocking open issue (`adoption-date-divergence:D<n>`, kind
   `other`) in addition to the warning; §7.2 lists it among open
   issues.
7. **Non-pair findings' `reviewState` is `"reviewed"`** (§7.3 only
   maps pairs; the reviewed state as a whole passed the gate). Package
   status is derived from the findings, which is exactly equivalent
   to `remainingPairs` being empty (parity-tested).
8. **`buildEvidenceRefForRates` takes a 5th optional param**
   `{ publishedBy, producedAt }` — the §4.1 signature has no room for
   the paste-source `enteredBy` / `enteredDate` the design requires.
9. **Ambiguous statement double period.** The template
   `<value> — AMBIGUOUS: <note>.` applied literally; the demo note
   ends with `.`, so the demo statement ends `..`. Kept literal.
10. **Phase-in in the document finding.** `formatPhaseIn` output is
    split — first line + `". "` + note as a second sentence; empty →
    `"Phase-in: none recorded."`.
11. **Rates statement templates.** With provenance:
    `"PBGC lump-sum segment rates (PPALSRATE): <rate>% for <period>;
    …."`; without, the same lead minus the function name plus
    `" — no <FUNCTION> provenance entry is recorded; the rates are not
    certified as BCV-calculated."` SPARR: `"SPARR: <value>%."` (plus
    the suffix without provenance). `basis`: lump-sum / annuity
    `"lookup date <lookupDate from inputs or 'not recorded'>"`; SPARR
    `"TID <tid or 'not recorded'>"`.
12. **Acquisition always `"imported"` for provision refs** — the audit
    trail never says whether an answer came from reviewer entry, so no
    per-answer guess is made.

## Implementation decisions recorded for the next reader

- The module copies static tables inside itself (field list, shell
  labels, phase-in logic, review rule, rate-provenance lookup) because
  `publishR5Findings` takes no deps argument. Unit tests assert parity
  with `types.ts` / `provisionRows.ts` / `templateFill.js` /
  `review.ts`.
- `validateR5Contribution(pkg, log)` accepts an optional log for rule
  14 (required follow-ups cover the open blocking issues).
- `R5Contribution` is exposed on the `R5` export object so the E2E
  harness can call the module validator against the downloaded file.
- The build script gains a `contribution` region (between
  `templateFill` and the shell), same pattern as `templateFill`.

## Verification

- `npm test`: 320 pass (218 baseline + 102 new in
  `packages/module-1-r5/src/contribution.test.ts`).
- `scripts/verify_contribution.cjs`: 49 checks, 0 failed — demo case
  (194 findings, 126 citations, status `reviewed`, snapshot pins the
  reviewed state, filename `98765400R5.contribution.json`, audit-log
  entry, stale-state refusal) and St. Rose via the app's own PDF
  extraction + scraper (70 findings, 7 missing).
- Existing harnesses still pass: template-fill 35 + 46, missing-items
  60 + 15, rates round-trip 37.
- Build: `python3 scripts/build_single_file.py --version v0.7.0`,
  byte-identical on re-run; 0 fetch, 0 `<script src` / `<link`.

## Still open (design §15–§16)

- OACD / proposed-DOPT-in-NOIT: whether the OACD and the proposed DOPT
  in the NOIT count as header dates (they are not in the R1 shell
  relevant-dates list).
- Per-document `summarized` flag: whether the document findings
  should carry it.
- Date N/A vs unknown: a null header date is currently skipped (no
  finding); the design leaves open whether it should be an exception
  finding instead.
- §15 benefit-increase facts: the benefit-increase facts in the R1
  shell have no R5 source yet.
- §16 Customer IDs: findings carry none by construction (`subjectIds
  []`); whether R5 should ever carry a Customer ID is undecided.
- Weak placements (design §8.4): `oneYearBreakInService` in
  `vesting`, `dobf` in `plan_documents`, `cashOutDeferred` in
  `additional_comments`, and the `additionalProvisions` freeze rule
  are the design's weakest calls — all need his ruling.
- Front-page placements: plan identity and front-page facts are
  unplaced; whether they belong in `plan_documents` or elsewhere is
  open.
- Header / document facts are passage-uncited by construction (no
  citation object carries them); whether that is acceptable for R1 is
  open.
- The ledger, registry, and R1 assembly are NOT built — this export is
  the R5 side only.
