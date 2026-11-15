# Review + validation — R5 v0.8.0, Part 2 of 2 (defects A–D)

Schema **v1.4.0**. All v1.4.0 fields are optional: v1.3.0 files still
validate and read as before (a v1.3.0 file normalizes exactly as
before — no `dates` key and no `documentStatus` are invented for it).
Pure modules only; the single-file `r5-generator.html` is **not**
rebuilt here. The HTML mirror notes at the end say what the rebuild
must wire.

Rule over everything here: **a missing value is safer than an
incorrect value**. When the source is insufficient, the answer is
missing or ambiguous — never invented.

## A. Carry-forward model — amendment silence is never N/A

Root cause: document columns were independent extractions. An
amendment that said nothing about a provision left a "— missing —"
cell (or a bare N/A claim), even though the provision still governed
from the earlier document. And N/A could be claimed with no evidence.

### Statuses (per provision, per document)

| Lifecycle | Meaning |
|---|---|
| `notApplicable` | The plan has no such provision — **only with affirmative evidence** (below). |
| `missing` | This document says nothing usable, and no earlier document governs it either. |
| `unchanged` | The operative rule here is the governing rule: first stated here, same as the governing rule, or carried forward from an earlier governing document. |
| `amended` | This document states a different operative rule — it governs from here on. |
| `superseded` | This document's rule (or N/A claim) governed until a later document replaced it. The value is still shown; only the lifecycle records the replacement. |

### Transitions

- The first document that states a provision sets the governing rule
  (`unchanged`).
- Same operative rule + conditions in a later document: `unchanged`.
- Different rule: `amended`; every earlier answer carrying the old
  rule becomes `superseded`.
- Later document silent (`missing`): the governing rule carries
  forward — status `present`, the governing value, `unchanged`, and
  `carriedForward: { fromDocumentIndex, fromDocument, value }` tracing
  to the governing document. Its citation traces to that document too.
- Later document silent while the governing state is N/A: the N/A
  carries forward the same way (`carriedForward`, value `'N/A'`).
- A document that **adds** a provision the plan did not have, or
  **removes** one it had (evidenced N/A): `amended` /
  `notApplicable`, and the earlier state becomes `superseded`.
- `ambiguous` stays ambiguous, lifecycle `missing` (no established
  rule from this document), and never changes the governing rule.
  Ambiguity is within one document only.

### Comparison input

`comparisonKey` in `review.ts`: the extraction's
`normalized.operativeRule` + sorted `normalized.conditions`, falling
back to `operativeText`, then the value. Two documents state the same
rule when their keys are equal. No usable rule, text, or value at
all → the answer is `missing`, never a guessed sameness.

### N/A — affirmative evidence only (contract for the extraction builder)

`reconcileProvision` (review.ts) consumes the builder's per-document
output (`PerDocumentExtraction` in types.ts). A `notApplicable` claim
counts only when it carries affirmative evidence:

- `normalized.affirmativeEvidence` — the builder's statement of what
  shows the absence (e.g. "No cash-balance formula in the §5
  benefit-formula list"), **or**
- quoted supporting text: `operativeText`, `sourceText`, or
  `citation.text` saying what shows the absence.

A bare N/A claim with no evidence is **downgraded**: when a governing
rule exists the claim is ignored and the rule carries forward; when
none exists the answer becomes `missing` with a note saying why.
The same rule is enforced at the partial-merge boundary
(`validatePartialAnswer` in flexImport.js refuses a bare N/A).

Plan-summary-rules.txt (2023-08-03) is the authority: the first
column is the oldest full plan document, later columns are amendments
with significant changes, and "N/A" is for when the **plan** does not
contain a provision — an amendment's silence about a provision does
not make it N/A.

## B. Citations — enforced, never invented

Every **present or ambiguous** answer must have all five, checked by
`citationIssues` (validate.ts):

1. source document (`citation.document`),
2. plan section (`citation.section`),
3. source page number (`citation.page`),
4. extracted supporting text (`citation.text`, v1.4.0),
5. effective-date applicability (`citation.effectiveDate`, falling
   back to the document column's `effectiveDate`).

Page numbers and DOCX pagination are never invented. `citation.page`
null is reported, not filled in.

### "Citation verification required" — the distinct state

`citationVerificationRequired(answer)`: present/ambiguous, page
unknown, and no reviewer has verified it yet. It blocks final
publication until the page is supplied by an edit **or** the reviewer
checks the document and marks the citation verified
(`citationVerified: true`).

What clears what:

- Page unknown → cleared by verification **or** by an edit that
  supplies the page.
- Missing document, section, supporting text, or effective date →
  must be fixed by an edit. Verification does not wave these through.
- `notApplicable` / `missing` answers carry no citation requirement.

`validateCitations(data)` lists every citable pair with an issue.
The partial merge reports filled answers with an unknown page in
`verificationNeeded` (flexImport.js / .d.ts). The Review row message
is `citationVerificationMessage` (uiHelpers.ts, STE 100).

Note: pre-v1.4.0 data (including the demo) carries no supporting
text, so it cannot reach final until the text is filled in. That is
the enforcement working, not a bug.

## C. Approval controls

### Approval provenance

Every approval records its source (`ApprovalSource`): `'bulk'` or
`'explicit'`. An approval with no recorded source counts as
non-explicit — fail closed.

### "Approve all" — safe version

`bulkApproveSafe` (review.ts) is the button's function. It approves
**only** present pairs with a complete citation, and **skips**:

- missing pairs,
- ambiguous pairs,
- unsupported pairs (any citation issue, including page-unknown),
- pairs with an already-recorded decision (an explicit reject is
  kept, never overwritten).

It returns `{ decisions, approvalSource, approved, skipped }` with a
short reason per skipped pair, so the UI can list what still needs
review. `notApplicable` pairs are left unmarked (they need no
decision). `bulkApproveFound` is unchanged.

`bulkApproveAll` (legacy, v0.4.9 semantics) is kept unchanged for
backward compatibility — **do not wire the button to it**. The final
gate treats its approvals as non-explicit for materially unresolved
pairs, so a legacy bulk approval can never smuggle an unresolved
item into a final.

### Explicit review

`approvePairExplicitly` records source `'explicit'`. Only an explicit
per-item approval clears a **materially unresolved** pair for final
(`isMateriallyUnresolved`: missing, ambiguous, lifecycle `missing`,
or any citation issue). Explicit approval is the documented exception
for missing/ambiguous content; a hard citation defect still blocks
final even after explicit approval (see §B).

### Stale approvals — editing resets

`resetApprovalOnEdit` / `applyAnswerEdit` (review.ts): editing a
value or its evidence resets that pair's approval to `pending` and
drops its approval source. `applyAnswerEdit` also re-opens the
document to draft, and keeps the one authoritative adoption date
(an ISO-date adoptionDate edit writes through to the document
column; a non-date value leaves the column alone — OPEN_ITEMS.md
§14).

### Draft vs final

`documentStatus`: `'draft'` (absent means draft) or `'final'`.
State machine:

```
draft --publishFinal (gate passes)--> final
final --any edit (applyAnswerEdit / invalidateStaleRates)--> draft
```

Only `publishFinal` (generate.ts) sets `'final'`, and only when the
gate passes. `reopenDraft` sets `'draft'`.

### Final-publication gate

`finalBlockers(data, decisions, opts)` / `canPublishFinal` /
`publishFinal` (generate.ts). Final Generate/Download is blocked when:

- the header is incomplete (plan name, case number, DOPT);
- any provision pair is not ready for final (unreviewed, or
  materially unresolved without explicit per-item review, or with a
  hard citation defect);
- any document date has a conflict, or a classifier date whose
  meaning the source does not establish (see §D);
- imported rates are stale or unverifiable (below).

A working draft is never blocked by this gate — it guards only the
final .docx. `publishFinal` returns the data unchanged with the
blockers listed when the gate fails.

### Stale imported rates (audit P0)

Rates depend on: **DOPT** (lookup date = first day of the month
after DOPT), **plan anniversary**, **NOIT date**, **NOD date**
(TID), and **termination type** (4041(c)/4042). Stability (M) and
lookback (1) are fixed (docs/RATES_PROVENANCE.md).

- `ratesInputsFor(data, terminationType)` (validate.ts) reads the
  current inputs.
- `checkRatesFreshness(data, record, terminationType)` compares them
  with the inputs recorded at import time (`RatesRecord`). No record
  → unverifiable → not fresh (fail closed).
- `invalidateStaleRates(data, record, terminationType)` clears every
  rate and its provenance when stale, and re-opens to draft. When
  nothing is stale — or the data carries no rates — the data is
  returned unchanged.

The app must record `ratesInfo.inputs` at import time (see HTML
mirror notes) and run the invalidation when a header date or the
plan anniversary changes afterwards.

### Open: source registry / conflict-aware merge

A new **full** JSON import still replaces existing case data and
review state. No source registry or conflict-aware merge for full
imports was built here — that stays open (audit P1, OPEN_ITEMS.md
§15 Phase 3). The partial (missing-items) merge is unchanged:
fills only missing slots, never overwrites, refuses the whole
payload on a column mismatch or one invalid answer.

## D. Document dates — one date per role, never the first found

Root cause: `classifyFile` (HTML-embedded) took the **first** date
found anywhere in the text or file name as the effective date, and
left the adoption date always null. No execution, freeze, or
termination date was extracted at all.

### Per-date model

`DocumentDates` (types.ts, schema v1.4.0 `documentDateEntry`):
`adoption`, `effective`, `execution`, `freeze`, `termination` —
each a `{ value, meaning, source, confirmed, conflict? }` entry,
plus `unlabelledDates`. Meanings: adoption = "Date the plan or
amendment was adopted"; effective = "Date the provisions take
effect"; execution = "Date the document was signed"; freeze = "Date
benefit accruals ceased"; termination = "Date the plan terminated".
Unknown is null, never a made-up date.

### Classifier

`classifyDocumentDates(name, text)` (uiHelpers.ts) replaces the old
date behaviour:

- A date is assigned to a role **only** when it sits next to a label
  that says what it is ("Effective Date: January 1, 2011",
  "Adopted: December 15, 2010", "Signed on March 3, 2011",
  "Benefit Freeze Date: …", "Plan Termination Date: …"). The label
  is what establishes the meaning, so a labelled date is
  `confirmed: true` with the matched snippet as its source.
- A date with no label is listed in `unlabelledDates` for the
  reviewer to place — **never assigned to a role**, and never taken
  as the effective date.
- The date must come before the next sentence boundary after the
  label (a period followed by whitespace); a date in a later
  sentence belongs to that sentence. A date up to 40 characters
  before the label is accepted when nothing follows it.
- Two different dates claiming one role give a conflict (value
  null, `conflict` naming both) instead of a pick.
- Forms read: ISO, MM/DD/YYYY, "Month D, YYYY", "D Month YYYY".

`dateNeedsConfirmation(entry)`: a value that was never confirmed
and whose source does not establish what the date is (no source, or
a source marked as an unlabelled classifier guess). A value typed
under a labelled field, or found next to an explicit label, needs
nothing. Date conflicts and unconfirmed dates block final
publication (see §C).

### Single-entry rule

`applyClassifiedDates(column, classified)` (uiHelpers.ts) fills
**only** values the column does not already have. A value the
actuary already entered (by JSON upload or GUI typing) is never
overwritten and never asked for again; a classifier date that
disagrees with an entered value is reported as a conflict and the
entered value is kept. Classifier conflicts are carried onto the
dates entries so the final gate sees them.

`normalizeR5Json` keeps the flat `effectiveDate` / `adoptionDate`
(the authoritative rendered values) in step with
`dates.effective` / `dates.adoption` — but only when a column
already carries `dates`. Columns without `dates` pass through
unchanged. The freeze date in `dates` is per-document evidence;
the case-level DOBF stays `coverPage.dobf`.

## HTML mirror notes (for the rebuild — not done here)

`r5-generator.html` is not rebuilt in this part. On rebuild, wire:

1. **Classify**: replace the `classifyFile` date logic with
   `classifyDocumentDates` + `applyClassifiedDates` (uiHelpers.ts
   mirror). Never take the first date as the effective date.
2. **Approve all** button → `bulkApproveSafe`; record
   `state.approvalSource`; per-item Approve → `approvePairExplicitly`.
   The bulk-approval count line must list the skipped pairs and why.
3. **Edit save** (provision + header) → `resetApprovalOnEdit` /
   `applyAnswerEdit`; any edit re-opens to draft.
4. **Generate (final)** → `canPublishFinal` / `publishFinal` before
   template fill; show `finalBlockers` reasons. Draft generation
   stays ungated.
5. **Citation verify**: a per-pair control that sets
   `citationVerified: true` after the reviewer checks the document;
   show `citationVerificationMessage` on page-unknown rows.
6. **Rates**: record `state.ratesInfo.inputs = ratesInputsFor(data,
   state.ratesTermType)` at import; on any header-date / plan
   anniversary / termination-type edit, run `invalidateStaleRates`
   and report cleared rates.
7. **Dates editor**: save each date with `confirmed: true` and
   source `'document column'` (the labelled field establishes the
   meaning); surface classifier conflicts and `unlabelledDates` for
   confirmation.

## Tests

- `src/review.validation.test.ts` (30 tests): false-N/A-from-silence,
  carry-forward with trace, amended/superseded, evidenced-N/A
  carry-forward, ambiguous isolation, citation gate incl.
  unknown-page blocking and verification, bulk-safe skipping,
  explicit-vs-bulk final readiness, edit reset, draft-vs-final
  block, legacy-bulk block, rates freshness/invalidation, schema
  v1.4.0 + backward compatibility.
- `src/dates.validation.test.ts` (14 tests): adoption-vs-effective,
  first-date-is-not-effective, freeze vs termination, execution from
  signature, unlabelled listing, two-dates conflict, apply
  fill-only-empty + conflict-keep, confirmation rule, normalize
  sync, schema + gate on a date conflict, verification message.
