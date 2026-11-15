# Amendment reconciliation (v0.9.0, P0-2)

How the effective R5 summary is built from a full plan document plus
its amendments, inside the single-file app. The structured module
exists in two places: the TypeScript source of truth
(`packages/module-1-r5/src/review.ts`, `reconcileProvision`) and the
plain-JS port in `packages/module-1-r5/src/pipeline.js`, which is what
the HTML actually runs (review.ts is not inlined). `pipeline.test.ts`
cross-checks the port against review.ts on identical inputs.

## The rules (plan-summary-rules.txt, 2023-08-03)

1. The governing provision is the one in the oldest applicable full
   plan document.
2. Later amendments apply in effective-date order.
3. An unchanged provision carries forward (`lifecycle: 'unchanged'`,
   with `carriedForward: {fromDocumentIndex, fromDocument, value}`).
4. An applicable amendment that expressly changes a provision replaces
   it: the new answer is `lifecycle: 'amended'`, earlier answers for
   that provision become `lifecycle: 'superseded'` (still shown).
5. Prior versions stay visible where they remain relevant
   (superseded answers are kept, with their own citations).
6. Every change records source evidence and the effective date (the
   answer's citation + the document column's effective date).
7. An unresolved conflict (ambiguous in one document) is reported in
   `state.reconciliation.conflicts`, never resolved by choosing a rule
   automatically.
8. An amendment that says nothing about a provision NEVER creates a
   false missing or N/A in the effective summary: the governing rule
   carries forward with a trace to its source document. (A document
   that states an explicit removal — "The Plan provides no unreduced
   Early Retirement Pension" — is not silence; the scraper must read
   it as N/A. It currently does not for early-unreduced: see
   "Open follow-ups" below.)

## Where it runs

`runScraper()` in `r5-generator.html` (only the runScraper region
was edited for this):

- plan columns are built from `state.docs`, then
  `R5Pipeline.resolveOrdering(planColumns)` decides the
  reconciliation order (below);
- per document: `identifyProvisions` ("extraction") then
  `buildRecord` per field ("provision identification");
- `reconcileAllProvisions(fields, planRecords, planCols,
  {confirmedOrder, excluded, footnoteDocuments})` produces the
  effective provisions; pasted text is appended raw afterwards — it
  is not a plan document, so no rule is carried into or out of it;
- `verifyCitations` per document ("citation verification");
- stats are computed AFTER reconciliation, from the reconciled
  provisions (what Review shows), then `loadData(skel)`.

`state.reconciliation = {ordered:[names], needsConfirmation,
confirmed, reasons, excluded, footnoteDocuments, conflicts,
summary, citationIssues}`. `summary` counts carriedForward,
amended, superseded, missing, ambiguous, notApplicable.

## Ordering and confirmation

`resolveOrdering` prefers Worker 1's `orderDocuments`
(`globalThis.R5Ordering.orderDocuments`, else a bare global), else
the pipeline fallback in `pipeline.js`. Both return
`{ordered, needsConfirmation, reasons, excluded,
footnoteDocuments}` — `resolveOrdering` passes `excluded` and
`footnoteDocuments` through instead of dropping them.

- `ordered` is a list of input indexes, oldest effective date first.
- `needsConfirmation` is true when the order is not established:
  a missing or conflicting effective date, two documents sharing an
  effective date, any reordering of the input, no full plan document
  among the columns, or an amendment effective before the oldest
  full plan.
- When `needsConfirmation` is true and the run has not been
  confirmed, `runScraper()` BLOCKS before scraping: it sets
  `state.orderConfirmation = {at, ordered:[names], reasons}`,
  puts the reasons plus a "confirm before the scraper runs" error in
  `state.errors`, records partial `state.performance`, and returns.
  Nothing is sorted silently.
- `confirmDocumentOrder()` (same region) records the confirmation
  (`state.orderConfirmedFor`, `state.docOrderConfirmations[]` with
  timestamp + ordered names + reasons) and re-runs the scraper. The
  confirmation covers the exact document set (names + effective
  dates); any added document or changed date voids it. The UI button
  that calls it is coordinator / Worker 3 work (`render()` is not in
  the runScraper region).
- **Undated documents keep input order** (coordinator decision,
  v0.9.0 integration, matching Worker 1): sorting them last would
  be a silent sort of documents whose place is not established.
  Either way `needsConfirmation` is true.
- Documents Worker 1's ordering leaves out of `ordered`
  (excluded non-governing documents, footnote-only minor
  amendments) are never dropped from `state.docs`: they keep their
  columns after the ordered documents, with missing answers unless
  the scraper found a rule. What an excluded document's column
  should show long-term is a coordinator decision; the lists are
  visible in `state.reconciliation.excluded` /
  `footnoteDocuments`.
- NOTE: `ordering.js` is not currently inlined into the built HTML
  (the build script's regions do not include it), so the built app
  always runs the pipeline fallback for ordering. The fallback
  matches Worker 1's rules for the cases the harnesses cover
  (effective-date order, missing/conflicting/duplicate dates,
  reordering); the richer classification (document types, the
  five-year historical window, minor-amendment footnotes) only runs
  once the coordinator adds `ordering.js` to
  `scripts/build_single_file.py`.

## The N/A-basis contract (Worker 1, authoritative)

An N/A answer carries its basis on `naBasis`
(`scrape.js`, P0-3):

```
{ kind: 'explicit' | 'documentSearch',
  text: quoted sentence (explicit) or search statement (documentSearch),
  section: plan section of the explicit sentence, else null,
  documentTypeEstablished: true when the source is established as a
    full plan document / restatement (or the basis is explicit) }
```

`hasDocumentedNaBasis` (Worker 1's helper, in `scrape.js`, inlined
as a bare global; `ordering.js` when the app carries it) is the
gate:

- `naBasis` with non-empty text: `'explicit'` → sufficient;
  `'documentSearch'` + `documentTypeEstablished` → sufficient;
  `'documentSearch'` without it → NOT sufficient (recorded, but the
  reviewer must confirm the document type first).
- Legacy / imported answers without `naBasis`: a builder
  affirmative-evidence statement, quoted supporting text, or the
  reconciled evidence statement in the note counts.
- **A bare audit line ("D1: no provision") is never a basis.**

`pipeline.js` carries `naBasis` through the whole chain so the
gate can see it: `buildRecord` copies `provision.naBasis` onto the
record, `extractionFromRecord` carries it into the reconciliation
input, and the `reconcileProvision` port keeps it on every answer
(including carried-forward N/A answers, which inherit the
governing answer's `naBasis`). `pipeline.js` never synthesizes
affirmative evidence from the audit trail — an unestablished
document search stays unestablished, so reconciliation downgrades
it to missing and the final gate blocks it. The pipeline fallback
`hasDocumentedNaBasis` mirrors Worker 1's rules exactly and decides
only when no Worker 1 helper is present; `resolveNaBasis` and the
HTML's `naBasisSupported` both prefer the Worker 1 helper.

For an N/A basis to be established end-to-end, `runScraper()`
passes the column's `documentType` into `identifyProvisions`
(the scraper establishes the type only from
`opts.documentType`: 'full plan document', 'restatement',
'adoption agreement', 'prototype plan document'). Amendments never
get an N/A from silence (Worker 1's rule in `scrape.js`): an
amendment states only what it changes.

## The final-publication N/A gate

`pairReadyForFinal` (HTML, same region): an N/A pair is ready for
final only when `naBasisSupported(answer)` is true — even when it
was never rejected. `pairBlockerReason` reports
"N/A has no documented basis — say what shows the plan has no such
provision." A bare N/A blocks; an evidenced N/A passes. The
TypeScript `generate.ts` `finalBlockers` does not yet block
unsupported N/A — coordinator follow-up.

## Explicit-absence readings and the citation gate

A `present` answer whose value is `'None'` or `'N/A'` with no
section is document-level negative evidence: there is no section,
quote, or page to cite, and inventing one would be fabrication.
HTML `citationIssues` exempts it from the section / text / page
checks (document + effective-date checks still apply), exactly as
`pipeline.js` `verifyCitations` does. This is what makes the final
gate reachable for provisions like `otherService` ("None") from
scraper output.

A real value with no section is still blocked: e.g. `adoptionDate`
(a date in the document preamble, which has no section number).
Both citation layers agree it is an issue, and the designed repair
is an edit (`validate.ts`: a missing section "must be fixed by an
edit") — but the Edit form has only a value field, no
citation-section field. That is Worker 3's region; see "Open
follow-ups".

## Per-stage timings

`state.performance = {stages: [{name, ms}], totalMs, documents,
pages}`, stage names exactly in this order:

`file reading`, `extraction`, `provision identification`,
`summarization`, `reconciliation`, `citation verification`,
`DOCX generation`

Summarization genuinely runs after reconciliation (its counts come
from the reconciled provisions), so `finishPerf()` re-orders the
recorded stages into the canonical order instead of mis-timing
them. `totalMs` is the sum of the numeric stages. `documents` is
the number of texts processed. `pages` is the sum of known
`extractedPages`, or `null` when none is known — never guessed.
`DOCX generation` is `ms: null` until generation runs; that hook
lives in `handleAction` / `buildGeneratedDocx`, outside the
runScraper region (coordinator follow-up). Worker 3 renders the
timings in the UI.

## Port divergences from review.ts (deliberate, tested)

1. An evidenced N/A keeps its affirmative-evidence statement in
   `note` on the port (review.ts leaves it null), so the final gate
   can check the basis from the answer alone.
2. Every answer carries `naBasis` through (review.ts has no
   `naBasis` — it predates Worker 1's N/A-basis contract).
3. `reconcileAllProvisions` returns `order` from `resolveOrdering`
   (or the confirmed order), including `excluded` /
   `footnoteDocuments`; review.ts has no ordering step.

`pipeline.test.ts` cross-checks the port against review.ts on
status / value / lifecycle / carriedForward / citation.

## Open follow-ups (not Worker 2's to fix)

- **Demo data has no `naBasis`.** The demo N/A answers carry their
  basis only in the audit entry (`audit: ['D1: no provision']`),
  which is never a basis under the authoritative rule. The demo
  therefore cannot reach final: `verify_review_mirror.cjs` fails 5
  checks (clean synthetic case) and `verify_e2e.cjs` E19 fails 2,
  all on N/A-basis blockers. Fix: give the demo N/A answers a
  structured `naBasis` — in `demo.ts` AND in the hand-written
  `DEMO_R5_JSON` literal in `r5-generator.html` (the build does not
  generate it from demo.ts), or have the harnesses supply one.
  Coordinator / Worker 3.
- **Edit form has no citation-section field.** `adoptionDate` (and
  any real value whose citation has no section) blocks final and
  cannot be repaired in the UI. Worker 3 (`render()` region).
- **`scrape.js:3143` reads stale `naHits[field]._docAudit`.**
  `naHits` is now `{sentence, basis, auditText}`; the richer
  full-document-search basis text is dropped. Worker 1's file.
- **E02 scraper gap:** the explicit-removal sentence ("The Plan
  provides no unreduced Early Retirement Pension") has no rule
  reading it as N/A, so reconciliation carries the governing
  present value forward. Worker 1's file (`scrape.js`).
- **E03/E13 order-confirmation flow:** cases whose documents have
  unknown/conflicting effective dates block in `runScraper()` per
  spec, and the E2E harness does not drive confirmation, so those
  cases error instead of reaching the date-conflict blocker. Worker
  3's harness (or a coordinator decision on single-document
  blocking).
- **Upload handler** (`bindStep`) does not store
  `res.firstTextPage` / `res.pageNumbering` / `res.pages` on the
  doc, so `runScraper()` cannot pass the real `firstPage` /
  `pageNumbering` for PDFs (it currently passes `firstPage` from
  `d.firstPage`, which the upload handler never sets).
  Coordinator follow-up.
- **DOCX-generation timing hook** in `handleAction` /
  `buildGeneratedDocx`, and the **confirm-order button wiring** in
  `render()` / Help. Coordinator / Worker 3.
- **TS mirror:** `validate.ts` `citationIssues` has no
  explicit-absence exemption yet (the HTML gate has one, matching
  `pipeline.js`); `generate.ts` `finalBlockers` does not yet block
  unsupported N/A. Coordinator.
- **Ordering.js not inlined:** see "Ordering and confirmation"
  above — the coordinator must add it to the build regions for the
  full classification to run in the built app.
