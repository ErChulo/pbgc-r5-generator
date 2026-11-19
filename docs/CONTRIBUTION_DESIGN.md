# R5 WorkProductContribution Export — Design (R5 Generator v0.7.1)

Status: **design only**. No implementation code is written here and no app
file is changed by this document. The build worker implements exactly what
this document specifies; where this document says OPEN, the builder leaves
the item open and does not invent a value.

**Correction v0.7.1 (user ruling, 2026-11-14):** §15 item 11 of the
v0.7.0 design was wrong — it said header/document facts have no citable
source and carry blocking `missing-evidence` issues on every package. The user ruled the flag wrong: header facts
DO have sources (the Book of Job, the plan data repository — TWG Memo,
Trusteeship Agreement, cms-screens, PIP — or a prior work product that
computed them). §§5.1–5.5 and §6 below are rewritten for v0.7.1:
header/document findings cite their real source, recorded per fact in
`data.headerSources`; a fact whose source truly is not recorded says so
in a NON-blocking `source-unrecorded` issue, never a blocking
missing-evidence claim, and never a guessed source. The old
The old framing is dead and is stated nowhere in this document as a
live claim.

## 0. Purpose and scope

Every work product exports its traditional file **and** a versioned
`WorkProductContribution` package, the same thin way each time
(user-confirmed rule, 2026-11-12). AMB did it first (Stage 4.5). R5 is
next. This document designs the R5 export for R5 Generator v0.7.1
(current app: v0.7.0, single HTML file).

**In scope**

- One new plain-JS module, `packages/module-1-r5/src/contribution.js`,
  in the same plain-JS module pattern as `templateFill.js` / `ratesCalc.js`
  (no modules, no fetch, no dependencies; `globalThis.R5Contribution` in
  the browser, `module.exports` in Node).
- Building a `WorkProductContribution` package from the **reviewed** R5
  state and downloading it as `<case>R5.contribution.json` from Step 5
  (Download), alongside the `.docx`.
- Recording the export in the audit log.

**Out of scope (do not design or build)**

- The shared `WorkProductLedger`, the R1 section registry, R1 assembly,
  and any ledger consumption. Those belong to the later R1 module.
- Any `mergeLogs` implementation in R5. R5 publishes one package from one
  reviewed state; merging contributions is the ledger's job.
- Any change to the `.docx` output, the review gate, the rates
  calculator, or the scraper.
- Any new topic key, section, code, or name. When no PBGC source gives a
  name or a placement, the item stays OPEN (§9).

## 1. Sources and authority

Grounding, in order of authority. Nothing in this design is sourced from
the monadic spec's inferences.

| Source | What is taken from it |
|---|---|
| `~/workspace/pbgc-pa-amb-analysis/src/contribution.ts` | The protocol **shapes**: `CONTRIBUTION_PROTOCOL_VERSION` `"0.1.0"`, the 29 `R1TopicKey`s, `EvidenceRef` / `Finding` / `NarrativeFragment` / `WorkProductContribution` / `R1Placement` / `WorkProductLog` / `LogWarning` / `OpenIssue` record types, `mergeLogs` semantics (for reference only — not implemented in R5), the citation builder, and `CONTRIBUTION_JSON_SCHEMAS`. Copy the shapes, not AMB's content. |
| `~/workspace/pbgc-pa-amb-analysis/src/publication.ts` | The publication **rules**: publication never approves; findings start `draft` except where approval is already recorded; every finding carries `evidenceRefs` or a `missingEvidenceException`; a missing Image Viewer number renders as pending plus a blocking open issue; pure, deterministic functions, no clock; gates G1, G2, G3, G5, G6, G7, G8, G9, G12, G13 apply; G4, G10, G11, G14 belong to the later R1 module and are **not** used. |
| `~/workspace/pbgc-pa-amb-analysis/test/contribution.test.ts` | The 73 gate tests; §14 lists exactly which ones the R5 export must mirror, adapt, or omit (with reasons). |
| `~/workspace/pbgc-pa-amb-analysis/MONADIC_ARCHITECTURE_SPEC.md` §7.2, §7.3, §7.4 | Record types, two-level provenance, citation rendering. **With the recorded caveats:** the spec's §8.2 "Typical contributing product" column is the author's inference, not PBGC authority, and is **not** used in this design; the §8.3 eight-item list is AMB-specific elaboration, not a requirement, and is **not** reused for R5; G1–G14 carry no PBGC authority and are used here only as internal quality gates, labelled as such. |
| R5 data model (`packages/module-1-r5/src/types.ts`, `review.ts`, `validate.ts`, `demo.ts`, `templateFill.js`, `flexImport.js`, `ratesCalc.js`, `generate.ts`, `columns.ts`, `provisionRows.ts`) | The reviewed state, inventoried in §2. |
| R1 shell `~/workspace/pbgc_review/r1/Actuarial_Case_Memo_Shell_08062026.txt` and sample language `~/workspace/pbgc_review/r1/Actuarial_Case_Memo_Sample_Language_06042026.txt` (2026-06-04 sample; the .doc/.docx are the same files) | The **only** authority for R1 placements (§8). The Phase 0 record says R5 feeds R1 §§4–5; this design checked the whole shell (§§1–29) and places R5 conclusions wherever the sample language genuinely puts them. |

### 1.1 Honest limits of the R5 data (the builder must not paper over these)

- **Page is null on scraped citations.** `OPEN_ITEMS.md` (Phase 2):
  `scrape.js` builds each citation as `{ document, page: null, section, ... }`
  — page is always null in scraped data. The demo (`demo.ts`) hand-writes
  page numbers; production scraped data does not have them. The citation
  builder therefore renders no page for R5 refs (§6.3). A page number is
  passed through only when one is actually recorded (hand-entered or
  merged data); it is never inferred.
- **There is no sentence field in an R5 citation.** The citation type is
  `{ document, page, section, imageViewerDocumentNumber }` (`types.ts`).
  A cited passage is identified by document + section. The provision's
  STE-100 value sentence is carried in the finding's `findingStatement`,
  not in a locator. Do not invent a sentence locator.
- **R5 has no participant data.** No participant IDs exist anywhere in R5
  state. Every finding has `subjectIds: []` and `subjectScope: "plan"`.
- **R5 has no calculation run.** R5 is a documentary product. The package
  carries `calculationRunId: null`, exactly as the AMB type allows for a
  product with no calculation run.
- **R5 records no package-level approval.** Review decisions are per
  (field, document) pair (`review.ts`: `'pending' | 'approved' |
  'rejected'`), with no reviewer identity, no approval ID, and no date.
  The package therefore never claims `status: "approved"` and no finding
  ever claims `reviewState: "approved"` (§7.4, G13).
- **R5 has no input snapshot.** There is no `CalculationRun` /
  `InputSnapshot` in R5. The package pins its source with a content hash
  computed at export time (§11.2), not with a pre-existing snapshot ID.

## 2. Reviewed-state inventory (what the export may read)

The export consumes **only** the reviewed state that generated the
`.docx`: the normalized `R5Json`, the `decisions` map, and the `sameMarks`
map, as they stand at Step 5. It reads nothing else (no scraper output, no
flex-import queue, no rates-calculator file bytes).

| State | Shape (source) | What it contributes |
|---|---|---|
| `planMetadata` | `planName`, `planNumber?`, `caseNumber`, `caseProcessingSection?`, `actuary?`, `auditor?`, `employerStatus?`, `successorPlan?`, `planAssets?`, `sparr?`, `fundingStatus?` (`types.ts`) | Identity finding (§5.5), front-page-facts finding (§5.6), `caseId`, `publishedBy` fallback. |
| `headerSources` (v0.7.1, schema v1.3.0, optional) | One source label per header fact, keyed by field name (`types.ts`) | The source each header/date finding cites (§6.5). A fact with no entry has an unrecorded source — never a guessed one. |
| `coverPage` | `dopt` (required), `dotr?`, `nodDate?`, `noitDate?`, `bpd?`, `dobf?`, `facilityClosingDate?`, `pbgcLumpSumSegments?`, `pbgcAnnuitySchedule?`, `rateProvenance?` (`types.ts`) | Date findings (§5.4), rates findings (§5.7). |
| `documentColumns[]` | `documentName`, `documentType`, `effectiveDate` (null = unknown), `adoptionDate` (null = unknown), `phaseInPercent?`, `phaseInAmount?`, `phaseInNote?`, `imageViewerDocumentNumbers: string[]` (`types.ts`) | Document findings (§5.3); the Image Viewer number pool for §6.2. |
| `provisions[61 fields]` | Per field, one `ProvisionAnswer` per document column: `status` (`present` \| `notApplicable` \| `missing` \| `ambiguous`), `value` (string \| number \| null), `citation?` (`{document?, page?, section?, imageViewerDocumentNumber?}`), `note?`, `audit?: string[]` (`types.ts`) | Provision findings (§5.2). The 61 fields are `PROVISION_FIELDS` (`types.ts`); shell row labels come from `PROVISION_ROWS` (`provisionRows.ts`). |
| `decisions` | `Record<"<field>:<docIndex>", 'pending' \| 'approved' \| 'rejected'>` (`review.ts`, `pairKey`) | `reviewState` mapping (§7.4). |
| `sameMarks` | `Record<"<field>:<docIndex>", boolean>` | Included in the source snapshot (§11.2) so a same-mark change invalidates the package. Same-marks do **not** change finding content: each document column is reviewed and reported on its own (`review.ts` header comment). |

Rules the export inherits from the app, unchanged:

- A `notApplicable` pair needs no decision and never blocks Generate
  (`review.ts: itemNeedsReview`).
- Bulk "Approve all" approves missing items too; approval means "I have
  looked at this and it may generate as-is", never an invented value
  (`review.ts: bulkApproveAll`).
- An unknown date / phase-in value is null, never a made-up date.
- A rate appears only with BCV add-in provenance (`PPALSRATE` /
  `RATETIER` / `SPARR`, `ratesCalc.js`, `docs/RATES_PROVENANCE.md`). A
  rate without provenance is never certified by this export (§5.7).
- `adoptionDateForDoc` (templateFill.js): the authoritative adoption date
  for the `.docx` is the document column first, else the reviewed
  `adoptionDate` provision answer when present, else null. The
  contribution does **not** re-derive this; see the divergence warning
  rule in §12.1.

## 3. Protocol shapes to reuse (copy, do not re-author)

The new module copies the following from AMB `src/contribution.ts`
**verbatim in meaning** (TypeScript types become JSDoc + runtime checks
in plain JS; field names, enums, and required lists are identical):

- `CONTRIBUTION_PROTOCOL_VERSION = "0.1.0"`. The R5 module defines its
  own constant with this exact value and the test suite asserts equality
  with the AMB value. If the AMB protocol version ever changes, the R5
  export must be updated to match; the builder must not bump it alone.
- All 29 `R1TopicKey`s, with the same section comments, including the
  PROPOSED markers on `relevant_dates` (§1) and `allocation_4022c` (§18).
  No new key is added. No key is renamed.
- `EvidenceSourceKind`, `EvidenceAccessStatus`, `WorkProductRef`,
  `EvidenceRef`, `ClaimType`, `SubjectScope`, `ReviewState`,
  `OriginatingWorkProduct` (which already includes `"R5"`),
  `EffectivePeriod`, `FindingValue`, `Materiality`, `Finding`,
  `FragmentForm`, `InclusionState`, `ApprovalState`,
  `NarrativeFragment`, `ContributionStatus`, `WorkProductContribution`,
  `PlacementStatus`, `R1Placement` (defined for shape-compatibility; the
  R1 module produces placements, R5 never does), `LogWarning`,
  `LogDecision`, `OpenIssueKind`, `OpenIssueSeverity`, `OpenIssueStatus`,
  `OpenIssue`, `WorkProductLog`, `emptyLog` / `createEmptyLog` /
  `isEmptyLog`.
- The citation builder: `IMAGE_VIEWER_NUMBER_PENDING`
  (`"Image Viewer document number pending"`), `citationPageNumber`,
  `renderCitation`, `missingImageViewerIssue`,
  `appendMissingImageViewerIssue`, `citeEvidence`, `dedupeCitations`,
  `renderCitations` — with the R5 adaptations in §6.3.
- `CONTRIBUTION_JSON_SCHEMAS` — the four JSON Schemas
  (`EvidenceRef`, `Finding`, `NarrativeFragment`,
  `WorkProductContribution`) copied verbatim, including `$id`s and
  `required` lists. The R5 validator (§12) checks emitted packages
  against these `required` lists. No validator is bundled in AMB; R5
  **does** bundle a validator (`validateR5Contribution`, §10.1) because
  the export must refuse an invalid package rather than download it.

### 3.1 The one additive field: `protocolVersion`

AMB's `WorkProductContribution` interface carries **no** protocol-version
field; the version lives in the module constant. The task requires a
*versioned* JSON package at protocol version `"0.1.0"`, so the emitted
R5 JSON carries one additive top-level field that AMB packages do not
have:

```json
"protocolVersion": "0.1.0"
```

- It is additive only: every other field, name, and type matches AMB
  exactly, so the future ledger can consume both shapes.
- The R5 validator refuses a package whose `protocolVersion` is not
  `"0.1.0"` (§12.1).
- The audit-log entry for the export records it too (§12.2).
- The builder must not add any other field to the package shape.

## 4. Module design

**File:** `packages/module-1-r5/src/contribution.js` — plain JavaScript,
no modules, no fetch, no dependencies, following the `templateFill.js` /
`ratesCalc.js` pattern. It exposes `globalThis.R5Contribution` in the
browser and `module.exports` in Node. Pure functions only, except
`computeSourceSnapshotId` (async, §11.2). No clock anywhere in the module:
`producedAt` is caller-supplied by the Step 5 handler (§12.2).

**Constants the module defines:**

```js
var R5_CONTRIBUTION_PROTOCOL_VERSION = '0.1.0'; // must equal AMB's
var R5_PRODUCT_ID = 'R5';
var R5_PRODUCT_VERSION = '0.7.1';               // the R5 Generator version
var R5_CONTRIBUTION_DOWNSTREAM = ['R1'];
```

### 4.1 Public functions and signatures

All functions are pure and deterministic unless marked async. None throws
for missing data: refusal is returned as a value (`{ ok: false, errors }`)
or recorded as warnings / open issues, never thrown — except programmer
errors (wrong argument types), which throw like AMB's low-level helpers
do not; keep the AMB rule: publication functions never throw for missing
evidence.

```js
// --- identifiers (deterministic, never based on document ordering) ---
slugForDocument(documentName)
//   -> string. Lowercase; every run of non-[a-z0-9] becomes one "-";
//   leading/trailing "-" trimmed; empty result becomes "unnamed-document".
//   If two document columns slug to the same value, the second and later
//   get "-d2", "-d3", ... appended (see §5) and a blocking warning is
//   recorded (duplicate document names are a data issue).

findingIdForPair(field, docSlug)        // -> "r5:<field>:<docSlug>"
findingIdForDocument(docSlug)           // -> "r5:document:<docSlug>"
findingIdForDate(dateField)             // -> "r5:date:<dateField>"
evidenceIdForPair(field, docSlug)       // -> "r5-ev:<field>:<docSlug>"
evidenceIdForHeader(group, key)         // -> "r5-ev:<group>:<key>"
                                        //   group: "date" | "header" | "document"
evidenceIdForRates(kind)                // -> "r5-ev:rates:<kind>"
                                        //   kind: "lump-sum" | "annuity" | "sparr"
contributionFilename(caseNumber)        // -> "<caseNumber>R5.contribution.json"
                                        //   caseNumber is used verbatim (text;
                                        //   leading zeros kept).

// --- topic map (§8) ---
// R5_FIELD_TOPICS: Record<field, R1TopicKey[]> — the base topic for each
// of the 61 provision fields, copied from the §8.1 table. A field with no
// sourced placement maps to [] (see §9).
// R5_OPEN_FIELDS: string[] — the fields whose base topic is [].

// --- evidence (§6) ---
resolveImageViewerNumber(answer, documentColumn)
//   -> { number: string | null, reason: "answer" | "column-single"
//        | "column-none" | "column-multiple" | "none" }.
//   Precedence: answer.citation.imageViewerDocumentNumber when non-empty;
//   else the column's imageViewerDocumentNumbers when it holds exactly one
//   entry; else null (see §6.2).

buildEvidenceRefForAnswer(field, docSlug, answer, documentColumn, productVersion)
//   -> EvidenceRef | null. Returns null when the answer is uncitable
//   (no citation.document, or no citation.section — §6.1). Never invents
//   a section, a page, or a number. location is always
//   { kind: "document-section", fileName: <documentName>,
//     section: <citation.section>, page: <citation.page ?? null> }.

buildEvidenceRefForAnswerDocument(field, docSlug, answer, documentColumn, productVersion)
//   -> EvidenceRef | null. Document-level ref for an answer whose
//   citation records a source document but no section (§6.1, v0.7.1):
//   location { kind: "document", fileName, section: null, page: null }.
//   Returns null when no source document is recorded. Never invents a
//   section. No Image Viewer number check applies.

// --- header sources (§6.5, v0.7.1) ---
// R5_HEADER_SOURCES: string[] — the source labels the header form offers
//   ("Actuary entry", "TWG Memo", "Trusteeship Agreement", "cms-screens",
//   "PIP", "Book of Job", "PA_AMB contribution"); a document column's own
//   name is also a source. R5_HEADER_IDENTITY_FIELDS /
//   R5_HEADER_FRONT_PAGE_FIELDS: the fields each multi-field header
//   finding covers.
headerSourceFor(data, field)            // -> source label string | null.
//   The recorded source for one header fact, or null when unrecorded.
resolveHeaderSourceKind(sourceLabel, columnNames)
//   -> "actuary" | "book-of-job" | "work-product" | "plan-document"
//      | "repository-document".
buildEvidenceRefForHeader(evidenceId, sourceLabel, fieldLabel, data, productVersion, opts)
//   -> EvidenceRef | null. The header fact's recorded source, cited as a
//   whole document (§6.5). Returns null when no source was recorded.
buildEvidenceRefForDocument(docSlug, documentColumn, productVersion)
//   -> EvidenceRef | null. The document itself as the source of its own
//   identity, type, dates, and phase-in (§6.5). Returns null only when
//   there is no document column at all.

buildEvidenceRefForRates(kind, rateProvenanceEntry, data, productVersion)
//   -> EvidenceRef | null. File source: location is spreadsheet-cell on
//   the Outputs sheet (B3/B4/B5 lump-sum, E3/E4 annuity, B8 SPARR) in
//   "pbgc-rates-r5-header-v1.1.2.xlsx"; acquisition "imported";
//   sourceKind "work product". Paste source: location is user-entered
//   (enteredBy = publishedBy, enteredDate = producedAt,
//   entryForm = "rates paste"); acquisition "user-entered". Returns null
//   when the provenance entry is absent (§5.7).

// --- citation builder (AMB, §6.3) ---
citationPageNumber(ref)                 // -> number | null (null for R5
                                        //   document-section refs unless a
                                        //   page is actually recorded)
renderCitation(ref)                     // -> "Image Viewer Document #N"
                                        //   [, page N] | pending string
missingImageViewerIssue(ref)            // -> OpenIssue (blocking, open)
appendMissingImageViewerIssue(log, ref, opts?) // -> new log (no mutation)
citeEvidence(log, ref, opts?)           // -> { citation, log }
dedupeCitations(refs)                   // -> EvidenceRef[]
renderCitations(refs)                   // -> string[]

// --- publication (AMB publication.ts rules, adapted) ---
publishR5Findings(input)                // -> WorkProductLog
//   input: {
//     data: R5Json,                       // normalized, reviewed state
//     decisions: Record<string, ReviewDecision>,
//     sameMarks: Record<string, boolean>,
//     productVersion: string,             // "0.7.1"
//     publishedBy: string,                // "system" (§11.1)
//     producedAt: string,                 // ISO date, caller-supplied
//   }
//   Returns a log: { traceEvents: [], findings, fragments: [],
//   evidenceRefs, warnings, decisions: [], openIssues }.
//   Fragments is always [] (§7.1). Log decisions is always [] — R5
//   records no determination; review decisions stay in the audit log,
//   not in the package. The log carries the published findings, the
//   cited evidence, warnings, and open issues per §5–§7.

// --- assembly (AMB assembleContribution rules, adapted) ---
assembleR5Contribution(input)           // -> WorkProductContribution
//   input: {
//     caseId: string, productVersion: string, producedAt: string,
//     publishedBy: string, sourceSnapshotId: string,
//     log: WorkProductLog,
//     status?: ContributionStatus,       // "draft" | "reviewed" only;
//                                        // "approved" is refused (§7.4)
//     approval?: null,                   // always null at v0.7.1; present
//                                        // only so the signature mirrors AMB
//   }
//   Carries only evidence actually cited by findings (G7, deduped by
//   evidenceId). requiredFollowups defaults to the messages of the log's
//   open blocking issues. downstreamDependencies defaults to ["R1"].
//   The returned object also carries protocolVersion "0.1.0" (§3.1).
//   calculationRunId is always null (§1.1).

isStaleR5Contribution(pkg, currentSourceSnapshotId)
//   -> boolean. True when pkg.sourceSnapshotId !== currentSourceSnapshotId
//   (G9). Signature differs from AMB's (which takes a CalculationRun);
//   R5 has no run, so the snapshot id string is compared directly.

// --- snapshot + validation (§11.2, §12.1) ---
canonicalContributionInput(data, decisions, sameMarks)
//   -> string. Deterministic JSON with sorted object keys of
//   { data, decisions, sameMarks, productVersion: "0.7.1" }.
//   (Same stable-stringify rule as AMB's stableJson in contribution.ts.)

computeSourceSnapshotId(canonicalJson)
//   -> Promise<string>. SHA-256 hex digest via crypto.subtle.
//   Async — the Step 5 handler awaits it. Refuses (rejects) when
//   crypto.subtle is unavailable; the handler then refuses the export
//   with a plain-language error. Never falls back to a weak hash.

validateR5Contribution(pkg)
//   -> { valid: boolean, errors: string[] }. Checks every rule in §12.1,
//   including the CONTRIBUTION_JSON_SCHEMAS required lists. Pure.

// --- filename (§12.2) ---
// contributionFilename(caseNumber) — see above.
```

The Step 5 handler (in `r5-generator.html`, Step 5 "Download") calls,
in order: `computeSourceSnapshotId` → `publishR5Findings` →
`assembleR5Contribution` → `validateR5Contribution`. On `valid: false`
it shows the errors in plain language and downloads **nothing**. On
valid it downloads the JSON, sets `state.contributionExport`, and
re-renders (§12.2).

## 5. The finding set (exact)

One finding per reviewed unit below. `caseId` is `planMetadata.caseNumber`
on every finding. `originatingWorkProduct` is `"R5"` on every finding.
`originatingVersion` is `"0.7.1"` on every finding (R5 has no run ID to
append; AMB appends ` / <runId>` — R5 has nothing to append). `subjectScope`
is `"plan"` and `subjectIds` is `[]` on every finding (no participant
data). `materiality` is `{ material: true, rule: null }` on every finding:
the R5 module applies no case-level materiality rule at v0.7.1; every
finding is material unless a later version records a rule. `supersedes`
is always `null` (R5 has no supersession at v0.7.1). `derivedFromFindingIds`
is always `[]` (no R5 finding derives from another R5 finding).

Finding IDs use the document **slug** (§4.1), never the document index:
a reorder of `documentColumns` must not change any finding ID. If two
columns slug identically, the later ones take `-d2`, `-d3` suffixes in
column order and a blocking warning
`duplicate-document-slug:<slug>` is recorded naming both document names.

### 5.1 Provision findings — one per (field, document) pair

For every field in `PROVISION_FIELDS` (61) and every document column
(`documentColumns.length`, normally 1–3; demo: 3 → 183 findings), exactly
one finding. The field label in statements is the shell row label from
`PROVISION_ROWS` (e.g. `D.1.a. Accrual Factor:`), not the camelCase key.

| Answer status | `claimType` | `valueAndUnits.value` | `evidenceRefs` / exception | `findingStatement` (exact template) |
|---|---|---|---|---|
| `present` | `fact` | `String(value)` | EvidenceRef when citable (§6.1); else exception (below) | `<Label> per <documentName>: <STE-100 value>.` |
| `notApplicable` | `fact` | `"N/A"` | Exception: `"No provision states this item; the document was consulted and the item is not applicable to this plan. A negative finding is not citable to a passage."` | `<Label> per <documentName>: not applicable to this plan.` |
| `missing` | `exception` | `"missing"` | Exception: `"No passage states this provision in <documentName>; nothing was found and nothing was recorded. The value is missing, never guessed."` | `<Label> per <documentName>: no provision found — nothing recorded.` |
| `ambiguous` | `interpretation` | `String(value)` | EvidenceRef when citable; else exception (below) | `<Label> per <documentName>: <value> — AMBIGUOUS: <note>.` (When `note` is null, end after the value and add `" — AMBIGUOUS: no note recorded."`) |

- `valueAndUnits.units`: `null`. `valueAndUnits.basis`:
  `"per <documentName>"`.
- `effectivePeriod`: `{ start: <document effectiveDate or null>, end: null }`.
  The end is never inferred from the next document's effective date.
- `rationale` (exact template): `"R5 review pair <field>:<docIndex>, decision <decision>. "` + (`"Cited <D-code §section>. "` if a passage EvidenceRef was built, where `<D-code>` is `D1`/`D2`/… for the column and `<§section>` is the citation section; `"Cited <document> (document-level; no passage section recorded). "` if a document-level EvidenceRef was built (§6.1); else `"No passage citation recorded. "`) + (`"Audit: <audit entries joined with '; '>. "` if `audit` is non-empty). `<decision>` is the `decisions` entry for the pair, or `"pending"` when absent. The decision word is the raw `review.ts` value; it is **not** translated into a claim of approval (§7.4).
- A `present` / `ambiguous` answer whose citation records a source
  document but no section (the flex-import case, §6.1) cites the
  document itself at document level — no section is invented. Only an
  answer with no citation at all carries the exception:
  `"No citation is recorded for <Label> in <documentName>; no source document is recorded for this answer."`
- `intendedR1Topics`: the field's base topic from §8.1, plus overlays:
  `missing` adds `data_issues`; `ambiguous` adds `data_issues` **and**
  `interpretations`. Fields with no sourced placement (§9) get `[]` as
  their base and a non-blocking `unplaced` open issue (§9.1).

### 5.2 Document findings — one per document column

`findingId`: `r5:document:<docSlug>`. `claimType`: `fact`.

- `findingStatement` (exact template):
  `"Plan document <documentName> (<documentType>): effective <effectiveDate or 'date unknown'>, adopted <adoptionDate or 'date unknown'>. Phase-in: <phase-in text or 'none recorded'>."`
  Phase-in text reuses `formatPhaseIn` (templateFill.js): `"$80/80%"`,
  `"80%"`, `"$80"`, plus the note as a second sentence when present.
- `valueAndUnits`: `{ value: <documentName>, units: null, basis: <documentType> }`.
- `effectivePeriod`: `{ start: <effectiveDate or null>, end: null }`.
- `rationale`: `"R5 document column <docIndex + 1> of <count>: identity, type, dates, and phase-in as recorded in the reviewed R5 JSON. The adoption date shown is the document-column value; the provision-answer adoption date is reported separately as its own finding. Source: the document itself (<documentName>)."`
- `evidenceRefs`: one EvidenceRef citing the document itself
  (`buildEvidenceRefForDocument`, §6.5): the document is the source of
  its own identity, type, dates, and phase-in. `missingEvidenceException`
  is `null`; no `missing-evidence` open issue is recorded for a document
  finding. (v0.7.1 correction of the v0.7.0 design, which wrongly left
  document findings uncited.)
- `intendedR1Topics`: `["plan_documents"]`, plus `"phase_in"` when any of
  `phaseInPercent` / `phaseInAmount` / `phaseInNote` is non-null.

### 5.3 Header date findings — one per non-null cover-page date

For each of `dopt`, `dotr`, `nodDate`, `noitDate`, `bpd`, `dobf`,
`facilityClosingDate` whose value is non-null: one finding.
`findingId`: `r5:date:<field>`. `claimType`: `fact`.

- `findingStatement` (exact template):
  `"<Date label>: <YYYY-MM-DD>."` Labels: DOPT → `"Date of Plan Termination (DOPT)"`; DOTR → `"Date of Trusteeship (DOTR)"`; NOD → `"Notice of Determination (NOD) date"`; NOIT → `"Notice of Intent to Terminate (NOIT) date"`; BPD → `"Bankruptcy Petition Date (BPD)"`; DOBF → `"Date of Benefit Freeze (DOBF)"`; facility closing → `"Facility Closing Date"`.
- `valueAndUnits`: `{ value: <date>, units: null, basis: null }`.
- `effectivePeriod`: `{ start: <date>, end: <date> }`.
- `rationale`: `"Header date as recorded in the reviewed R5 JSON (coverPage.<field>). Source: <source label, or 'unrecorded — record it in the header form; never guess one.'>."`
- `evidenceRefs`: one EvidenceRef citing the date's recorded source
  (`buildEvidenceRefForHeader`, §6.5), from `data.headerSources[<field>]`
  — the Book of Job, a repository document (TWG Memo, Trusteeship
  Agreement, cms-screens, PIP), a plan document, a prior work product,
  or the actuary's own entry. Only a date whose source truly is not
  recorded takes the exception path: `missingEvidenceException`
  `"Source unrecorded for <Date label> (<date>): the date is recorded in the R5 cover page, but no source was recorded for it. Record the source in the header form — TWG Memo, Trusteeship Agreement, cms-screens, PIP, plan document, Book of Job, or actuary entry — never guess one."`
  plus a NON-blocking `source-unrecorded` open issue (§6.5) — never a
  blocking `missing-evidence` claim, never a guessed source.
  (v0.7.1 correction: the v0.7.0 design wrongly flagged every header
  date as missing evidence.)
- `intendedR1Topics`: `["relevant_dates"]` for `dopt`, `dotr`,
  `nodDate`, `noitDate`, `bpd`, `facilityClosingDate`; `["plan_documents"]`
  for `dobf` (see §8.1 — the freeze-document sentence in §4; the §1
  seven-item list does not include DOBF, so it is not placed in §1).
- **Null dates publish no finding.** A null date is the absence of a
  claim, not a claim of absence. R5 cannot distinguish "not applicable"
  from "unknown" for a date, and the design does not invent the
  distinction. Record as an open item (§15), not in the package.

### 5.4 Plan-identity finding — one per package

`findingId`: `r5:header:identity`. `claimType`: `fact`.

- `findingStatement`: `"Plan: <planName> — Plan No. <planNumber or 'not recorded'>, case <caseNumber>."`
- `valueAndUnits`: `{ value: <planName>, units: null, basis: "case <caseNumber>; plan number <planNumber or 'not recorded'>" }`.
- `effectivePeriod`: `{ start: null, end: null }`.
- `rationale`: `"Plan identity as recorded in the reviewed R5 JSON (planMetadata). Case processing section: <value or 'not recorded'>. Actuary: <value or 'not recorded'>. Auditor: <value or 'not recorded'>. Sources: <distinct recorded source labels joined with '; ', or 'unrecorded — record it in the header form; never guess one.'>."`
- `evidenceRefs`: one EvidenceRef per DISTINCT recorded source across
  the identity fields (`planName`, `planNumber`, `caseNumber`,
  `caseProcessingSection`, `actuary`, `auditor`), from
  `data.headerSources` (§6.5). Fields whose source is unrecorded are
  named in a NON-blocking `source-unrecorded` open issue. Only when NO
  identity field has a recorded source does the finding carry a
  `missingEvidenceException` (source unrecorded for the finding as a
  whole). Never a blocking `missing-evidence` issue.
  (v0.7.1 correction.)
- `intendedR1Topics`: `[]` — no R1 topic key exists for the memo front
  page (§9.2). Plus a non-blocking `unplaced` open issue (§9.1).

### 5.5 Front-page-facts finding — one per package

`findingId`: `r5:header:front-page-facts`. `claimType`: `fact`.

- `findingStatement`: `"Front-page facts: employer status <value or 'not recorded'>; successor plan <value or 'not recorded'>; plan assets <'$n' or 'not recorded'>; funding status <value or 'not recorded'>."`
- `valueAndUnits`: `{ value: <fundingStatus or 'not recorded'>, units: null, basis: null }`.
- `effectivePeriod`: `{ start: null, end: null }`.
- `rationale`: `"Header facts as recorded in the reviewed R5 JSON (planMetadata). These are front-page values. Sources: <distinct recorded source labels joined with '; ', or 'unrecorded — record it in the header form; never guess one.'>."`
- `evidenceRefs`: one EvidenceRef per DISTINCT recorded source across
  the front-page fields (`employerStatus`, `successorPlan`, `planAssets`,
  `sparr`, `fundingStatus`), from `data.headerSources` (§6.5) — same
  rule as §5.4: unrecorded fields are a NON-blocking
  `source-unrecorded` issue; the exception path applies only when no
  field has a recorded source. Never a blocking `missing-evidence`
  issue. (v0.7.1 correction.)
- `intendedR1Topics`: `[]` (§9.2). Plus a non-blocking `unplaced` open
  issue.

### 5.6 Rates findings — one per rate group, only when values exist

Rates are published only from the values already in the reviewed JSON
(`coverPage.pbgcLumpSumSegments`, `pbgcAnnuitySchedule`,
`planMetadata.sparr`) together with their `rateProvenance` entries.
The export never calculates a rate and never reads the calculator file.

| Finding | When published | `claimType` | `intendedR1Topics` |
|---|---|---|---|
| `r5:rates:lump-sum-segments` | `pbgcLumpSumSegments` is a non-empty array | `derived_result` when a `PPALSRATE` provenance entry exists; else `exception` | `["valuation_rates"]` |
| `r5:rates:annuity-schedule` | `pbgcAnnuitySchedule` is a non-empty array | `derived_result` when a `RATETIER` provenance entry exists; else `exception` | `["valuation_rates"]` |
| `r5:rates:sparr` | `planMetadata.sparr` is non-null | `derived_result` when a `SPARR` provenance entry exists; else `exception` | `[]` (§9.2 — front-page line F; no numbered section states the SPARR value) |

- `findingStatement` (lump-sum, with provenance):
  `"PBGC lump-sum segment rates (PPALSRATE): <rate>% for <period>; …."`
  (one clause per segment, in array order; period and rate from the
  segment objects). Without provenance, the statement ends with
  `" — no PPALSRATE provenance entry is recorded; the rates are not certified as BCV-calculated."`
  Annuity and SPARR follow the same pattern (`RATETIER` / `SPARR`;
  SPARR statement: `"SPARR: <value>%."`).
- `valueAndUnits`: lump-sum / annuity: `{ value: "<r1>%, <r2>%, …", units: "percent", basis: "lookup date <lookupDate from provenance inputs or 'not recorded'>" }`. SPARR: `{ value: String(sparr), units: "percent", basis: "TID <tid or 'not recorded'>" }`. When provenance is absent, `basis` is `null` and the exception carries the reason.
- `effectivePeriod`: `{ start: <dopt>, end: <dopt> }` (rates apply as of DOPT).
- `rationale`: `"Rates as recorded in the reviewed R5 JSON. Provenance: <function inputs strings joined with '; ', or 'no provenance entry recorded'>."` Provenance `inputs` strings are copied verbatim from `rateProvenance` (e.g. `"lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=1"`). For paste source, the inputs string already records `"pasted from calculator Outputs (file formulas not verified)"` — it is copied verbatim, never cleaned up.
- `evidenceRefs`: the rates EvidenceRef from `buildEvidenceRefForRates`
  (§6.4) when a provenance entry exists; otherwise `[]` with
  `missingEvidenceException`:
  `"<Kind> values are present without a <FUNCTION> provenance entry; the rates are not certified as BCV-calculated."`
  (An exception finding with no provenance also gets a `missing-evidence`
  open issue, blocking.)
- When no rates are calculated at all (segments/schedule null and sparr
  null — the demo state), **no** rates findings are published. Instead the
  log carries one non-blocking warning `rates-not-calculated`:
  `"Rates not calculated — the rates table will show CALCULATED until the calculator output is imported."`
  It is a warning, not a blocking issue: the `.docx` generates correctly
  with CALCULATED, and the absence of rates must not block the export.

## 6. EvidenceRef construction

### 6.1 When an answer is citable

A `present` / `ambiguous` provision answer is citable at **passage
level** when `citation.document` and `citation.section` are both
non-null, non-empty strings — the EvidenceRef below. An answer whose
citation carries a document but no section (the flex-import case,
`flexImport.js`: `{ document: sourceLabel, page: null, section: null,
imageViewerDocumentNumber: null }`) is citable at **document level**
instead (v0.7.1 correction): the source document exists and is
recorded, so the finding cites the document itself
(`buildEvidenceRefForAnswerDocument`) — location `{ kind: "document",
fileName: <citation.document>, section: null, page: null }`,
`sourceKind` `"plan document"` when the document is one of the reviewed
columns, else `"other"`, no Image Viewer number check (a
document-level citation has no passage number to be missing). No
section is ever invented for it. Only an answer with no citation at
all takes the exception path (§5.1).

The EvidenceRef:

```js
{
  evidenceId: "r5-ev:<field>:<docSlug>",
  documentId: <citation.document>,            // the source-document identity
                                             // as recorded: the document NAME.
                                             // Never a Drive file ID, never
                                             // an Image Viewer number.
  location: { kind: "document-section",
              fileName: <citation.document>,
              section: <citation.section>,
              page: <citation.page ?? null> },
  acquisition: "imported",                     // scraped / imported JSON.
                                             // "user-entered" when the answer
                                             // came from reviewer entry: the
                                             // builder distinguishes by the
                                             // answer's audit trail only when
                                             // it says so; when it cannot
                                             // tell, "imported" is used and
                                             // the rationale says so. Never
                                             // guessed per-answer.
  derivation: null,
  sourceFileHash: null,                        // R5 records no source hash.
  sourceKind: "plan document",
  title: <citation.document>,
  versionOrDate: <document effectiveDate or null>,
  imageViewerDocumentNumber: <§6.2 resolution>,
  originalExcerpt: null,                      // R5 records no source excerpts;
                                             // the STE-100 value lives in the
                                             // finding, not in the citation.
  accessStatus: "verified",                   // the document was consulted:
                                             // a present/ambiguous answer
                                             // with a section exists because
                                             // the passage was found.
  workProductRef: { productId: "R5", productVersion: "0.7.1",
                    locationInProduct: "<shell row label>" }
                                             // e.g. "Plan Summary provisions
                                             // table, row 'D.1.a. Accrual
                                             // Factor:'". Null when the field
                                             // has no shell row (never for the
                                             // 61 fields — all have rows).
}
```

### 6.2 Image Viewer number resolution

Precedence, in order. The number is stored as text, rendered exactly as
recorded, never reformatted.

1. `answer.citation.imageViewerDocumentNumber` when it is a non-empty string
   → use it (`reason: "answer"`).
2. Else the cited document's column `imageViewerDocumentNumbers` when it
   holds **exactly one** entry → use that entry (`reason: "column-single"`).
   The column numbers are the numbers the `.docx` prints in the "Image
   Viewer Document Number(s):" row; a single number identifies the
   document unambiguously.
3. Else `null`:
   - column holds zero numbers → `reason: "column-none"`. The citation
     renders as pending and `appendMissingImageViewerIssue` records one
     distinct blocking `missing-image-viewer-number` issue per EvidenceRef
     (§6.3, AMB rule).
   - column holds more than one number → `reason: "column-multiple"`.
     The citation renders as pending and a **blocking** open issue of kind
     `"other"` is recorded:
     `"Multiple Image Viewer numbers are recorded for <documentName> (<n1>, <n2>, …); no single number identifies the cited passage. Enter the passage's number from a verified source — never pick one."`
     The builder must never pick one of several numbers.

An empty-string number is treated as unknown (AMB rule), never rendered
as `#`.

### 6.3 Citation rendering (AMB, unchanged)

- `citationPageNumber(ref)`: `document-section` → `location.page`
  (null for scraped R5 refs); `spreadsheet-cell` → null; other kinds per
  AMB. R5 refs are `document-section` or `spreadsheet-cell`, so a page
  appears only when a page was actually recorded.
- `renderCitation(ref)`: `"Image Viewer Document #<number>"`, plus
  `", page <n>"` when a page is known; `"Image Viewer document number
  pending"` when the number is null or empty.
- `citeEvidence` / `appendMissingImageViewerIssue`: only refs actually
  attached to a **material** finding are checked (all R5 findings are
  material, §5). One distinct blocking issue per material unsupported
  citation; never duplicated on re-run (issue id
  `missing-image-viewer-number:<evidenceId>`).
- `dedupeCitations` / `renderCitations`: identical references collapse
  (same document, same number, same location); distinct sections of one
  document are distinct citations and are all preserved.

### 6.4 Rates EvidenceRefs

- File source (provenance inputs without the "pasted" marker):
  `documentId: "pbgc-rates-r5-header-v1.1.2.xlsx"`,
  `location: { kind: "spreadsheet-cell", fileName:
  "pbgc-rates-r5-header-v1.1.2.xlsx", sheet: "Outputs", row: <3|4|5 for
  B3/B4/B5; 3|4 for E3/E4; 8 for B8>, cell: <"B3"|…>, columnHeader: null }`,
  `acquisition: "imported"`, `sourceKind: "work product"`,
  `title: "PBGC rates calculator (R5 header)"`,
  `versionOrDate: null`, `imageViewerDocumentNumber: null`
  (the calculator file has no Image Viewer number in R5 data → pending +
  blocking issue, per the AMB rule),
  `originalExcerpt: null`,
  `accessStatus: "verified"`,
  `workProductRef: { productId: "R5", productVersion: "0.7.1",
  locationInProduct: "R5 header rates table" }`.
  One EvidenceRef per rate group (lump-sum cites B3; annuity cites E3;
  SPARR cites B8) — not one per segment. The segment detail lives in the
  finding's statement and value.
- Paste source (provenance inputs contain `"pasted from calculator
  Outputs"`): `location: { kind: "user-entered", enteredBy: <publishedBy>,
  enteredDate: <producedAt>, entryForm: "rates paste" }`,
  `acquisition: "user-entered"`, `documentId: "pasted-calculator-outputs"`,
  `sourceKind: "other"`, `title: "Pasted calculator Outputs"`, other
  fields as for the file source. The finding rationale already records
  that file formulas were not verified; the EvidenceRef must not present
  the paste as file-verified.

### 6.5 Header evidence (v0.7.1 correction)

Header facts DO have sources (user ruling, 2026-11-14). Each header
fact's source is recorded per fact in `data.headerSources[field]`
(schema v1.3.0, optional): a source-label string, recorded where the
fact arrived. The flex import records its `sourceType` for every header
field it maps (TWG Memo, Trusteeship Agreement, cms-screens, PIP, ...);
the header form records `"Actuary entry"` for a fact the actuary typed
and lets the reviewer set any fact's source to a repository document,
the Book of Job, or a prior work product. A fact with no entry has an
UNRECORDED source — never a guessed one.

`buildEvidenceRefForHeader(evidenceId, sourceLabel, fieldLabel, data,
productVersion, opts)` returns `null` when no source was recorded.
Otherwise, by source kind (`resolveHeaderSourceKind`):

| Source label | Kind | EvidenceRef |
|---|---|---|
| `"Actuary entry"` | actuary | `documentId: "actuary-entry"`, location `{ kind: "user-entered", enteredBy: <publishedBy>, enteredDate: <producedAt>, entryForm: "R5 header form" }`, `acquisition: "user-entered"`, `sourceKind: "other"`, `title: "Actuary entry (R5 header form)"` |
| `"Book of Job"` | book-of-job | `documentId: "Book of Job"`, location `{ kind: "document", fileName: "Book of Job", section: null, page: null }`, `acquisition: "imported"`, `sourceKind: "PBGC policy"`, `title: "Book of Job"` |
| `"PA_AMB contribution"` | work-product | `documentId: "PA_AMB contribution"`, location `{ kind: "work-product", productId: "AMB", locationInProduct: <fieldLabel> }`, `acquisition: "derived"`, `sourceKind: "work product"`, `title: "PA_AMB contribution (prior work product)"` |
| A reviewed document column's name | plan-document | `documentId: <label>`, location `{ kind: "document", fileName: <label>, section: null, page: null }`, `acquisition: "imported"`, `sourceKind: "plan document"`, `title: <label>` |
| Any other recorded label (TWG Memo, Trusteeship Agreement, cms-screens, PIP, or an import source label) | repository-document | As for plan-document, but `sourceKind: "other"` |

Common to all header refs: `imageViewerDocumentNumber: null`,
`originalExcerpt: null`, `accessStatus: "verified"`,
`workProductRef: { productId: "R5", productVersion: "0.7.1",
locationInProduct: "R5 header: <fieldLabel>" }`. A header fact is
sourced to a document as a whole, never to a passage: no section and
no page are ever invented for it, and the Image Viewer number check
does not apply to header refs (there is no passage number to be
missing).

Evidence ids: dates `r5-ev:date:<field>`; identity
`r5-ev:header:identity` (one distinct source) or
`r5-ev:header:identity:<source-slug>` (several distinct sources);
front-page facts the same with `front-page-facts`; documents
`r5-ev:document:<docSlug>` (`buildEvidenceRefForDocument`: the
document itself is the source; its Image Viewer number is the column's
single number when exactly one is recorded, else `null`).

A finding whose source is unrecorded carries a `missingEvidenceException`
saying the source is unrecorded, plus one NON-blocking open issue:

```js
{
  issueId: "source-unrecorded:<findingId>",
  kind: "other",
  severity: "non-blocking",
  status: "open",
  message: "Source unrecorded for <what>. Record the source in the header form (TWG Memo, Trusteeship Agreement, cms-screens, PIP, plan document, Book of Job, or actuary entry) — never guess one.",
  relatedFindingIds: [<findingId>],
  relatedEvidenceIds: [],
  relatedFragmentIds: [],
}
```

This is not a missing-evidence claim: the fact itself is recorded;
only its source is unrecorded. It never blocks the export.

## 7. Fragments, status, and assembly

### 7.1 Fragments: none at v0.7.1

`fragments` is always `[]`. Justification: the R5 narrative already
exists as a finished document — the filled Plan Summary `.docx` itself.
The contribution carries findings + citations; the later R1 module
composes section text from the findings. Emitting candidate fragments
that merely restate the `.docx` would duplicate the document without
adding reviewable content, and R5 has no fragment-shaped material that
the findings do not already carry (unlike AMB, whose acceptance summary
is a genuine synthesis). The builder must not invent fragments to fill
the array. A future version may add a `plan_documents` table fragment;
that is explicitly **not** in v0.7.1.

### 7.2 Log shape

`publishR5Findings` returns a `WorkProductLog`:
`traceEvents: []` (R5 has no calculation trace), `findings` (§5),
`fragments: []`, `evidenceRefs` (every EvidenceRef built in §6, deduped
by `evidenceId`, first occurrence wins, first-seen order), `warnings`
(§5.6 rates warning, duplicate-slug warning, adoption-date divergence
warning §12.1, dropped-citation warnings §12.1), `decisions: []`
(review decisions stay in the audit log, not the package),
`openIssues` (missing-evidence, missing-image-viewer-number, unplaced,
adoption-date divergence).

### 7.3 Review-state mapping (G13)

From `review.ts` decisions, per pair:

| Pair state | Finding `reviewState` |
|---|---|
| decision `approved` | `reviewed` |
| decision `rejected` | `disputed` (defensive only — a rejected pair blocks Generate, so it must not occur in a generated package; the validator refuses a package containing a `disputed` finding, §12.1) |
| decision `pending` / absent, status `notApplicable` | `reviewed` (per `review.ts`: an N/A pair needs no decision) |
| decision `pending` / absent, any other status | `draft` |

No finding is ever `approved`: R5 records no approval ID, reviewer, or
approval date, and G13 forbids claiming an unrecorded approval. The word
"Approve" in the R5 UI is a review decision, not an approval record;
the design records that distinction in every finding's rationale (§5.1).

### 7.4 Package status

`assembleR5Contribution` sets `status` to `"reviewed"` when
`remainingPairs(PROVISION_FIELDS, provisions, decisions)` (review.ts) is
empty, else `"draft"`. It never sets `"approved"`. A caller requesting
`"approved"` gets `"draft"` plus the blocking warning
`contribution-approval-missing` (AMB rule, same warning id and message
shape: status recorded as `"draft"`; no approval is claimed, G13).
`status: "superseded"` is never set by R5 at v0.7.1.

## 8. R1 placement table (sourced only)

Each row: the R1 topic key, the R1 section number + title (shell
2026-08-06), the exact source sentence or heading it rests on (sample
language 2026-06-04, cited by paragraph number `P<n>` as printed in the
`.txt` extraction), and which R5 conclusions go there. Section numbers
are display labels; the keys are the placement. The spec's §8.2 product
column was **not** used: every row below was checked against the sample
language directly. The Phase 0 record ("R5 feeds R1 §§4–5") is the
starting point, not the limit: §§1, 3, 6, 7, 8, 10, 11, 15, 16, 26, 29
also genuinely receive R5 conclusions.

### 8.1 Provision-field placements (base topics)

| R5 field(s) | R1 topic key | R1 section | Source sentence / heading (sample language) |
|---|---|---|---|
| `adoptionDate` | `plan_documents` | §4 Plan Documents | P200: "List the plan documents, effective and adoption dates, whether you summarized the document in the Plan Summary, and phase-in information per the chart in the example." |
| `normalRetirementAgeService`, `normalRetirementStartDate`, `earlyUnreducedAgeService`, `earlyReducedAgeService`, `earlyRetirementStartDate`, `deferredVestedNormalAgeService`, `deferredVestedEarlyAgeService`, `lateRetirement`, `earlyRetirementAdjustment`, `lateRetirementAdjustment`, `suspensionOfBenefits` | `retirement_rules` | §6 Normal, Early, and Late Retirement | P279: "Describe the normal, early (including EPRD), and late retirement (include discussions for DOTEs both before and after NRD), along with eligibility requirements. In the late retirement section, indicate whether the plan had a Suspension of Benefits provision." Early/late adjustment factors are the retirement-rule mechanics discussed in the §6 examples (P312–P314: early retirement factor table extended from age 58 to age 55; P319–P321: late-retirement increase basis). |
| `consensualLumpSum` | `retirement_rules` | §6 Normal, Early, and Late Retirement | P288/P291/P294/P297/P300/P303/P306: the EPRD determination in every §6 example turns on whether "the plan also provided a consensual lump sum option upon separation of service at any age for vested participants". The consensual-lump-sum provision is EPRD evidence, not a §21 payment. |
| `disabilityEligibility`, `disabilityBenefit` | `benefit_formula` | §5 Plan Benefit Formula Summary | P232: "Also, include a description of the plan's disability provision. Discuss if the disability benefit is a) elected at disability date with no later election, b) an 'auxiliary-type' temporary disability benefit with a later election for a regular benefit, or c) a regular benefit which begins at NRD and includes accruals to NRD. Include the number of participants receiving disability benefits. If the plan has no disability provision, say so." (R5 carries the provision text; participant counts are not in R5.) |
| `benefitService`, `otherService` | `benefit_formula` | §5 Plan Benefit Formula Summary | P236: "The plan's formula for the Accrued Monthly Benefit (AMB) is Benefit Rate times Benefit Service (see table below)." Service definitions are formula inputs. |
| `accruedBenefitFormula`, `accrualFactor`, `shortServiceFactor`, `compensationUsed`, `averageCompensation`, `coveredCompensationIntegrated`, `piaOffset` | `benefit_formula` | §5 Plan Benefit Formula Summary | P232: "Briefly summarize important aspects of the benefit formula. The purpose of this section is to provide the reader with enough information to read and understand the Case Memo." PIA offset is a formula component (Plan Summary §D.1.f), not one of the §9 offset categories (P389 lists pre-DOPT lump sums, loans, purchased benefits, offsets from other plans). |
| `cashBalanceInitialBalance`, `cashBalanceBenefitCredit`, `cashBalanceInterestCredit`, `cashBalanceInterestTiming`, `cashBalanceAnnuityConversionFactor`, `cashBalanceAnnuityConversionMethod` | `benefit_formula` | §5 Plan Benefit Formula Summary | P232 (formula summary) — the cash-balance account terms are the benefit formula for a cash-balance plan. No other R1 section describes them. |
| `supplementalEligibility`, `supplementalAmount`, `supplementalDuration` | `benefit_formula` | §5 Plan Benefit Formula Summary | P232 (formula summary). §10's "Future Benefit Changes" (P473) concerns *elected* future changes (supplements elected pre-DOPT); R5 carries plan terms, not elections, so the supplemental terms sit in §5. |
| `formConversionBasis`, `defaultActuarialEquivalence` | `benefit_formula` | §5 Plan Benefit Formula Summary | P251–P253: "Benefit Form Conversion Factors — According to the plan document, the plan used the Attained Age for determining the benefit form conversion factors." The conversion basis and the default actuarial-equivalence basis are the §5 conversion-factor content. |
| `topHeavy`, `topHeavyMinimumAppliesToKey`, `topHeavyService`, `topHeavyAverageCompensation`, `topHeavyMinimumFormula` | `benefit_formula` | §5 Plan Benefit Formula Summary | P232: "Include the Top-Heavy formula if relevant to the benefit participants may get." P247–P249: "Top Heavy Benefits — The plan was never top heavy." / "The plan has always been top heavy since January 1, 1986." (§26 P982 also lists "top-heavy treatment" as an Additional Comments example; the formula itself is §5.) |
| `topHeavyVesting` | `vesting` | §7 Vesting | P367: "Because the plan was top-heavy, non-key employees received the top-heavy vesting schedule. Otherwise, participants would vest according to a 5-year cliff schedule." |
| `vestingService`, `vestingScheduleDeferred`, `oneYearBreakInService` | `vesting` | §7 Vesting | P359: "Provide the vesting schedule and the plan's definition of vesting service." The one-year break-in-service rule is a vesting-service rule (it determines whether a year counts as vesting service); it is placed here on that sentence, and the placement is flagged as the weaker of the §7 placements. |
| `preRetirementDeathBenefit` | `preretirement_death` | §8 QPSA and other Pre-Retirement Death Benefits | P372: "Describe any pre-retirement death benefits the plan provided, both QPSA and other. State whether the plan charged for the QPSA, and, if so, what the charges were." |
| `normalSingleForm`, `normalMarriedForm` | `annuity_forms` | §10 Forms of Annuity | P469: "Valuation Forms of Annuity - State the normal single and married benefit forms for the plan." |
| `postRetirementDeathBenefit` | `additional_comments` | §26 Additional Comments | P982: "Examples include IRC 436 issues, Statutory Hybrid Plan treatment …, top-heavy treatment, transfers within related plans, deemed cash-out issues, post-retirement death benefits, and any unusual or complex issues that occur in the plan that have not been addressed elsewhere." — post-retirement death benefits are named verbatim. |
| `transferProvisions` | `additional_comments` | §26 Additional Comments | P982, same sentence: "transfers within related plans" is named verbatim. |
| `cashOutDeferred` | `additional_comments` | §26 Additional Comments | P982, same sentence: "deemed cash-out issues" is the named example. A deferred-participant cash-out provision is placed here as the closest sourced example; it is not a perfect match (the example speaks of *issues*, the R5 field is the *provision*), and the table records that. |
| `additionalProvisions` | `plan_documents` (+ `interpretations` when the value records a freeze) | §4 Plan Documents (+ §11 Benefit / Plan Document Interpretations of Note) | §4: P200: "if there is a benefit freeze document (or other amendment decreasing future benefit accruals), indicate the applicable document and discuss. Discuss any assumptions made concerning a benefit freeze in Section 11." §11: P221/P224 examples ("We have assumed that a 204(h) notice was validly issued. See Section 11 for Interpretations of Note."). Mechanical rule: the finding targets `interpretations` in addition to `plan_documents` only when the reviewed value contains the substring "freez" (case-insensitive; the demo D2 value "Accruals frozen 2020-01-01; no COLA" qualifies). Otherwise `plan_documents` only. The rule is mechanical string matching on the reviewed value, not a semantic judgment by the builder. |
| `majorityOwners` | `ownership_limit` | §16 Majority Owner Limitation | P611: "Provide the names and Customer IDs of all majority owners." R5 carries names (or "None") but no Customer IDs; the finding carries the value as stated and never invents IDs. The missing-IDs gap is recorded in the finding rationale, not repaired. |

### 8.2 Non-provision placements

| R5 conclusion | R1 topic key | R1 section | Source sentence / heading |
|---|---|---|---|
| Document identity, type, effective date, phase-in (per document column) | `plan_documents` | §4 Plan Documents | P200 (quoted in §8.1): "List the plan documents, effective and adoption dates, … and phase-in information per the chart in the example. Explain any documents not summarized." |
| Phase-in percent / amount / note (per document column, when any is non-null) | `phase_in` | §15 Phase-In Limitation | P591: "Explain benefit increases subject to the Phase-In Limitation. List or describe the participants affected. State the actual phase-in percentage (or dollar amount) and if assets or the 4022(c) amount covered any non-guaranteed benefits." R5 supplies only the percentage / dollar amount per document; the benefit-increase facts and participant lists are not in R5 (see §9.3). |
| `dopt`, `dotr`, `nodDate`, `noitDate`, `bpd`, `facilityClosingDate` | `relevant_dates` | §1 Relevant Dates / Termination Information | P76: "PART 1: Provide relevant dates and information for these 7 items. Use N/A if not applicable." P78–P84 examples: "Notice of Determination (NOD): N/A", "Notice of Intent to Terminate (NOIT): August 18, 2015", "Proposed DOPT contained in NOIT: August 31, 2015", "Bankruptcy Petition Date (BPD): N/A", "Facility Closing Date: November 30, 2014", "Date of Trusteeship (DOTR): October 1, 2016", "Overpayment Accrual Commencement Date (OACD): August 31, 2015". DOPT itself is the memo's front-page "Date of Plan Termination" and the anchor of §1. |
| `dobf` | `plan_documents` | §4 Plan Documents | P200: "if there is a benefit freeze document (or other amendment decreasing future benefit accruals), indicate the applicable document and discuss." DOBF identifies the freeze; the §1 seven-item list does not include DOBF, so it is not placed in §1. This is the weakest placement in the table and is marked as such. |
| Lump-sum segment rates, annuity schedule rates | `valuation_rates` | §29 Table of Valuation Interest Rates | P1120: "This section should include the table of the valuation interest rates that is to be used for DOPTs on or after July 31, 2024." Shell front page (2026-08-06): "Valuation Interest Rates (On or after 07/31/2024): Lump sum: ___%, for first 5 years, ___%, for years between 5 and 20, ___%, for years after 20. ___%, Annuity: See Section 29. Table of Valuation Interest Rates." |
| Missing / ambiguous provision findings (overlay, §5.1) | `data_issues` | §3 Data Issues | P169: "Discuss missing data, inconsistent data, or other data problems in this section. Discuss how you resolved these issues." |
| Ambiguous provision findings (overlay, §5.1) | `interpretations` | §11 Benefit / Plan Document Interpretations of Note | P502: "As needed, describe: 1) missing, unclear, or contradictory information in the plan or other documents, 2) determinations involving guaranteeability, 3) discussions that account for both PC2 and Statutory Hybrid Plan or 4) other issues that are not routine." |

### 8.3 Sections checked and found to receive nothing from R5

The whole shell (§§1–29) was checked. These sections receive **no** R5
conclusion, with the reason stated so the builder does not force one:

- §2 Participant Count Reconciliation — R5 carries no participant counts.
- §9 Offsets to Plan Benefits — P389 categories are pre-DOPT lump sums,
  loans, purchased benefits, and offsets from other plans, all
  participant-level facts. R5 carries no offset data. (PIA offset is a
  formula component → §5, not §9.)
- §12 Expected Retirement Age — P522: "State the expected retirement age
  and the process used to determine it." A determination, not a plan
  provision; PF/V1 territory.
- §13 Accrued-at-Normal Limitation, §14 Maximum Guaranteeable Benefit /
  Aggregate Maximum Benefit — limitation outcomes, V1/436 territory.
- §17 Asset Allocation — P626 describes liabilities by priority
  category; the plan-asset total is a front-page value (§9.2), not an
  allocation conclusion.
- §18 4022(c) Allocation — P688 describes the allocation narrative; the
  SPARR value that feeds it is a front-page value (§9.2).
- §19 Pre-DOPT Retiree Benefit Changes, §20 Post-DOPT Retirees, §21
  Estimated Lump Sums paid Post-DOPT, §22 Estimated Benefit Adjustments,
  §23 Post-NRD Benefits, §24 QDROs, §25 BSRS — all participant-level or
  valuation-outcome content; R5 carries none of it. (§24: P920 requires
  QDRO lists with names, Customer IDs, and signature dates — R5 has no
  QDRO data. §25: P940–P948 requires BSRS statement counts — R5 has
  none. §5's QDRO age-adjustment-factor sentence (P232) has no
  corresponding R5 field.)
- §27 Expense Loading, §28 Liability-Weighted Average Age — valuation
  results; R5 carries none.

## 9. Open placements (never coined, never forced)

### 9.1 The `unplaced` rule

A finding whose R5 conclusion has no sourced R1 placement gets
`intendedR1Topics: []` and one non-blocking open issue:

```js
{
  issueId: "unplaced:r5:<field-or-group>:<docSlug or 'header'>",
  kind: "unplaced",
  severity: "non-blocking",
  status: "open",
  message: "No sourced R1 placement for <what>. Left unplaced — see CONTRIBUTION_DESIGN.md §9. The R1 module must not guess a section.",
  relatedFindingIds: [<findingId>],
  relatedEvidenceIds: [],
  relatedFragmentIds: [],
}
```

Non-blocking (not blocking): the finding is still published and usable;
only its R1 destination is undecided. The builder must never substitute
`additional_comments` as a dumping ground for unplaced facts — §26 is a
sourced placement only where P982 names the subject (§8.1).

### 9.2 Open placements list

| R5 conclusion | Reason no placement exists |
|---|---|
| Plan identity (`r5:header:identity`: plan name/number, case number, section, actuary, auditor) | The memo front page carries "Actuarial Case Memo for: Sample Pension Plan / Case Number: 99999900" (shell; sample P40–P41), but no `R1TopicKey` exists for the front page. No key is coined. |
| Front-page facts (`r5:header:front-page-facts`: employer status, successor plan, plan assets, funding status) | Front-page values (shell header table). §14 P555 mentions successor/follow-on plans only for whether the maximum limitation affected benefits — not the successor-plan Yes/No fact. §17 describes allocation outcomes, not the asset total. No key is coined. |
| SPARR value (`r5:rates:sparr`) | Front-page line F ("Small Plan Average Recovery Ratio (SPARR)", shell; sample P30). §18 uses SPARR in the allocation arithmetic but no numbered section states the SPARR value itself. No key is coined. |
| `planAnniversary` | No R1 section states the plan anniversary. (It is a rates-calculator input — MMDD — not memo content.) |
| `groupsCovered`, `eligibilityRequirements`, `participationDate`, `eligibilityParticipationService` | Participation requirements have no R1 section. §4 lists documents, not their content; §7 is vesting service only. |
| `mandatoryEECContributions`, `mandatoryEECInterest`, `mandatoryEECWithdrawn`, `voluntaryEEC` | No R1 section states employee-contribution provisions. §17 P626–P648 describes PC1/PC2 *liabilities* (allocation outcomes), not plan EEC terms. |
| Proposed DOPT contained in NOIT; OACD | §1 P78–P88 names both ("Proposed DOPT contained in NOIT: August 31, 2015"; OACD determination rules), but R5 carries neither value. There is nothing to place; the gap is recorded here, not filled. |
| §15 benefit-increase facts and affected-participant lists | §15 P591 requires explaining *which benefit increases* are subject to phase-in and listing affected participants. R5 carries only the per-document phase-in percentage/amount. The increase facts are not in R5. |
| §16 Customer IDs for majority owners | §16 P611 requires names *and Customer IDs*. R5 carries names only. The finding is placed in §16 with the value as stated; the missing IDs are a gap, not a new field. |
| §4 "whether you summarized the document in the Plan Summary" and "explain any documents not summarized" | §4 P200 requires this statement per document. R5's output *is* the Plan Summary, so every document in `documentColumns` was summarized by construction — but R5 records no explicit per-document "summarized / not summarized" flag, and the export must not assert one it does not record. Open item, not a finding. |

## 10. Package assembly

`assembleR5Contribution` follows AMB's `assembleContribution` rules,
adapted for R5 (no run, no determination, no fragments):

- `productId: "R5"`, `productVersion: "0.7.1"`, `caseId` from
  `planMetadata.caseNumber`, `producedAt` / `publishedBy` caller-supplied
  (§11.1), `sourceSnapshotId` from `computeSourceSnapshotId` (§11.2),
  `calculationRunId: null`, `status` per §7.4.
- `findings`: the log's findings, in publication order (§5 order:
  provision findings in `PROVISION_FIELDS` order, document order within
  each field; then document findings; then date findings in the §5.3
  field order; then identity; then front-page facts; then rates findings).
  First-seen order throughout; no sorting, no reordering.
- `fragments`: `[]` (§7.1).
- `citations`: only evidence actually cited by the package's findings
  (G7), deduplicated by stable `evidenceId` without losing distinct
  section citations (distinct citations are distinct EvidenceRefs with
  distinct ids, all preserved). Rendered citation strings are deduplicated
  separately by `renderCitations`, not here.
- `warnings`: the log's warnings, in first-seen order.
- `requiredFollowups`: defaults to the messages of the log's open
  **blocking** issues (AMB rule). Non-blocking `unplaced` issues do not
  become follow-ups.
- `downstreamDependencies`: `["R1"]`.
- `protocolVersion: "0.1.0"` (§3.1).

Determinism (G12): rebuilding from the same inputs — same `data`,
`decisions`, `sameMarks`, same `producedAt`, same `publishedBy`, same
`productVersion` — gives the same package. `producedAt` is part of the
input, so a rebuild at a new date is a new package version, not a silent
rewrite. No clock, no randomness, no storage, no network in the module.

Staleness (G9): `isStaleR5Contribution(pkg, currentSourceSnapshotId)` is
true when the ids differ. A source or rule change must produce a new
package version (re-export); consumers detect staleness with this check.
The package itself never silently carries forward. A product-version bump
alone does not make a package stale.

## 11. Package metadata

### 11.1 `producedAt` and `publishedBy`

- `producedAt`: the Step 5 handler supplies `new Date().toISOString()`
  at download time — the same call `buildAuditLog()` already makes.
  The module never calls a clock.
- `publishedBy`: `"system"` at v0.7.1. The single-file app has no
  authenticated user identity; the actuary name in `planMetadata` is a
  name, not a user id, and must not be passed off as one. The actuary
  name is recorded in the audit-log entry (§12.2), not in the package.

### 11.2 `sourceSnapshotId`

R5 has no pre-existing snapshot hash, so the export computes one:

```
sourceSnapshotId = "sha256:" + hex(SHA-256(canonicalContributionInput(data, decisions, sameMarks)))
```

- `canonicalContributionInput` is the stable (sorted-key) JSON of
  `{ data, decisions, sameMarks, productVersion: "0.7.1" }`, using the
  same stable-stringify rule as AMB's `stableJson` (sorted object keys;
  `bigint` as `bigint:<decimal>` — not expected in R5 data, but the rule
  is copied so the two implementations agree).
- `computeSourceSnapshotId` uses `crypto.subtle.digest("SHA-256", …)`.
  The Step 5 handler awaits it. If `crypto.subtle` is unavailable the
  handler refuses the export with the plain-language error: "The
  contribution could not be built in this browser because secure
  cryptography is unavailable. Try a different browser." The builder
  must never fall back to a weak hash (FNV, djb2, CRC) — a weak pin would
  silently weaken G9.
- The `data` in the snapshot is the normalized `R5Json` exactly as
  exported (post-`normalizeR5Json`), so a re-export after any edit,
  re-import, or same-mark change yields a different snapshot id.

## 12. Download wiring, audit log, validation

### 12.1 Validation rules — what makes a package invalid and refused

`validateR5Contribution(pkg)` returns `{ valid, errors }`. The Step 5
handler downloads **nothing** when `valid` is false and shows the errors
in plain language. Rules (each is a separate error string; all
applicable errors are reported at once):

1. JSON parses and is an object; `protocolVersion` is exactly `"0.1.0"`.
2. `productId` is `"R5"`; `productVersion` is `"0.7.1"`;
   `caseId` is a non-empty string; `producedAt` is an ISO date string;
   `publishedBy` is a non-empty string; `sourceSnapshotId` is a
   non-empty string starting with `"sha256:"`; `calculationRunId` is
   `null`; `status` is `"draft"` or `"reviewed"` (never `"approved"`,
   never `"superseded"`).
3. Every `CONTRIBUTION_JSON_SCHEMAS` `required` list is satisfied for
   `WorkProductContribution` and for every entry of `findings`,
   `citations`, and `fragments` (fragments must be `[]`, but if one
   ever appears it must satisfy the fragment schema).
4. Every finding has non-empty `evidenceRefs` **or** a non-null
   `missingEvidenceException` — never neither (G1). An uncited fact is
   never published as established.
5. Every id in every finding's `evidenceRefs` exists in `citations[]`.
6. Every entry of `citations[]` is cited by at least one finding (G7 —
   no uncited evidence carried).
7. No duplicate `findingId` and no duplicate `evidenceId`.
8. Every finding's `findingId` matches the construction rules in §5
   (prefix `r5:`, field / document slug / date field / header / rates
   shapes) and every `evidenceId` matches the `r5-ev:` shapes in §4.1
   and §6. The validator checks id *shape* and uniqueness only; exact
   re-derivation of ids from source data is a unit test (§14), not a
   runtime check.
9. No finding has `reviewState: "approved"` and none has
   `reviewState: "disputed"` (G13; §7.3). A `disputed` finding means a
   rejected pair reached the export; the reviewer must resolve it in
   Review first.
10. No finding has `supersedes` non-null (no supersession at v0.7.1).
11. No finding carries a participant identifier: `subjectIds` is `[]`
    on every finding and no `findingStatement`, `rationale`, or `value`
    contains a `Customer ID`-shaped value. R5 has no participant data;
    this check is the no-masked-values guard (Phase 0: no full masked
    values anywhere). Concretely the validator asserts `subjectIds`
    deep-equals `[]` and `subjectScope` is `"plan"` on every finding.
12. Every `intendedR1Topics` entry is one of the 29 `R1TopicKey`s.
    (Empty arrays are allowed — they are the explicit OPEN placements,
    §9.1.)
13. Every `imageViewerDocumentNumber` in `citations[]` is either `null`
    or a non-empty string (empty string is treated as null upstream;
    the validator rejects an empty string that reaches the package).
14. Every blocking open issue recorded during publication is reflected
    in `requiredFollowups` (the assembly default, §10) — i.e.
    `requiredFollowups` contains the message of every open blocking
    issue the log carried. (The validator checks this against the log
    only when called with the log; the standalone package check verifies
    `requiredFollowups` is an array of strings.)

Additional publication-time rules (enforced in `publishR5Findings`,
reported as warnings / issues, not as package refusal):

- A citation naming a document **not** in `documentColumns` is dropped,
  never cited: a blocking warning `dropped-evidence:<findingId>` plus a
  `missing-evidence` open issue for the finding, and the finding carries
  the §5.1 exception. (AMB dropped-evidence rule, R5 form.) A citation
  may name a column by its short name (v0.11.2): the citation resolves
  to the one column whose full `documentName` starts with it (exact
  match wins); a short name matching more than one column is dropped
  with a distinct blocking warning `ambiguous-citation:<findingId>`
  and the exception naming the matched columns — never guessed. The
  same rule resolves document-level citations and header source labels.
- Adoption-date divergence: when `documentColumns[i].adoptionDate` is
  non-null **and** `provisions.adoptionDate[i]` is `present` with a
  different value, a blocking warning `adoption-date-divergence:D<i+1>`
  is recorded naming both values. The `.docx` renders the column value
  (`adoptionDateForDoc`); the contribution carries the provision answer
  as reviewed. The divergence is flagged, never silently resolved.

### 12.2 Download wiring (Step 5)

Step 5 is "5. Download" (step index 4 in `r5-generator.html`; the
`.docx` button is `data-action="download-docx"`, filename
`caseNumber + "R5.docx"` (closeout name since v0.11.1), audit log button
`data-action="download-audit"`, filename `"r5-audit-log.json"`).

The builder adds, in the same Step 5 panel, next to the existing buttons:

```html
<button type="button" data-action="download-contribution">Download contribution (JSON)</button>
<button type="button" data-action="share-contribution">Share contribution…</button>  <!-- only when share is available, same shareBlob pattern as share-docx/share-audit -->
```

Handler `download-contribution` (async):

1. Guard: `if (!state.generated || !state.data) return;` — the same
   guard as `download-docx`. The contribution exports **only** the
   reviewed state that generated the `.docx`. If the user edits anything
   after Generate, `state.generated` is cleared by the existing code and
   the contribution button must refuse (same as the `.docx` button).
2. `producedAt = new Date().toISOString()`; `publishedBy = "system"`.
3. `snapshotId = await computeSourceSnapshotId(canonicalContributionInput(state.data, state.decisions, state.sameMarks))`.
   On rejection (no `crypto.subtle`), show the §11.2 plain-language
   error and stop.
4. `log = publishR5Findings({ data: state.data, decisions: state.decisions, sameMarks: state.sameMarks, productVersion: "0.7.1", publishedBy, producedAt })`.
5. `pkg = assembleR5Contribution({ caseId: state.data.planMetadata.caseNumber, productVersion: "0.7.1", producedAt, publishedBy, sourceSnapshotId: snapshotId, log })`.
6. `check = validateR5Contribution(pkg)`. If invalid, show the errors in
   plain language and download nothing.
7. `downloadBlob(new Blob([JSON.stringify(pkg, null, 2)], { type: "application/json" }), contributionFilename(caseNumber))`.
   Filename rule: `"<caseNumber>R5.contribution.json"` — case number
   verbatim as text (leading zeros kept), e.g. `98765400R5.contribution.json`.
   This matches the other generators' filename rule (`<case>BET.xlsx`,
   `<case>LL.xlsx`); the `.docx` follows the same rule since v0.11.1
   (`<case>R5.docx`).
8. On success, set `state.contributionExport = { filename, protocolVersion: "0.1.0", productVersion: "0.7.1", sourceSnapshotId: snapshotId, producedAt, status: pkg.status, findingCount: pkg.findings.length, citationCount: pkg.citations.length, warningCount: pkg.warnings.length, openIssueCount: <log.openIssues.length>, actuary: state.data.planMetadata.actuary || null }` and `state.contributionDownloaded = true`; re-render. The
   `.docx` `downloaded` flag is separate and untouched.
9. `share-contribution` follows the existing `shareBlob` pattern
   (share sheet → mark downloaded on close; fall back to plain download
   when sharing is unavailable). It performs steps 1–6 identically and
   shares the same bytes.

Audit log: `buildAuditLog()` gains one field, `contribution`, which is
`state.contributionExport || null`. The entry is recorded at download
time (step 8), so an audit log downloaded before any contribution export
shows `contribution: null`, and one downloaded after shows the export
record. No other audit-log field changes. The audit-log filename stays
`r5-audit-log.json`.

## 13. Gates (internal quality gates, no PBGC authority)

G1, G2, G3, G5, G6, G7, G8, G9, G12, G13 apply to this export, exactly as
AMB applies them (see §14 for the test mapping). G4, G10, G11, G14 belong
to the later R1 module and are not used. The gates are internal quality
gates only; they carry no PBGC authority, and the design never presents
them as PBGC requirements.

- **G1**: every material claim links to evidence or carries an explicit
  missing-evidence exception (§12.1 rule 4).
- **G2**: cited Image Viewer numbers are verified and exactly preserved
  (stored as text; rendered exactly; §6.2–6.3).
- **G3**: missing numbers are explicit unresolved blocking issues, never
  silent gaps (§6.2–6.3).
- **G5**: no superseded finding silently replaces an approved one — at
  v0.7.1 there is no supersession and no approval; `supersedes` is always
  null and `reviewState` is never `approved` (§7.3).
- **G6**: conflicting contributions stop silent publication — R5 has no
  merge, so the R5 form is: duplicate stable ids, or an adoption-date
  divergence, refuse or warn explicitly (§12.1 rules 7, 9; divergence
  warning).
- **G7**: repeated facts deduplicated without losing citations (§6.3,
  §10).
- **G8**: final text distinguishes verified results, assumptions,
  unresolved issues, and approved interpretations — via `claimType`
  (`fact` / `derived_result` / `interpretation` / `exception`) and
  `reviewState` (`draft` / `reviewed` / `disputed`); nothing is presented
  as established without its status attached.
- **G9**: a source change invalidates downstream — `isStaleR5Contribution`
  (§10, §11.2).
- **G12**: deterministic rebuild (§10).
- **G13**: no draft claims an unrecorded approval (§7.3, §7.4, §12.1
  rule 9).

## 14. Test list

### 14.1 Unit tests — `packages/module-1-r5/src/contribution.test.ts`

New file, same test pattern as the existing `packages/module-1-r5/src/*.test.ts`
(run by `npm test` in the workspace, vitest). Synthetic data only: reuse
the demo shape with synthetic values (demo case `98765400`, synthetic
documents D1–D3). No live case data. The AMB suite has 73 tests in 12
`describe` groups; the R5 suite mirrors, adapts, or omits each group as
follows — the builder must implement the mirror/adapt rows and must not
silently skip an omitted row without the stated reason in a code comment.

| AMB group (tests) | R5 treatment |
|---|---|
| mergeLogs: monoid laws (12) | **Omit.** No merge in R5; the ledger's job. Replace with one test asserting the R5 module exports no `mergeLogs` function and `publishR5Findings` is deterministic across two calls. |
| record types §7.2 (5) | **Mirror** (4): protocol version is `"0.1.0"` and product id is `"R5"`; JSON Schemas list the required fields for every record type; an uncited finding without an explicit exception is never published; reviewState lifecycle (draft → reviewed; rejected → disputed, never approved). **Adapt** (1): supersedes — assert every R5 finding carries `supersedes: null`. |
| citation builder (11) | **Mirror all 11**, adapted to R5 `document-section` locations with page null: confirmed format `"Image Viewer Document #123"`; `", page 5"` when a page is actually recorded; no page for spreadsheet-cell locations; unknown number renders as pending + blocking issue; empty-string number treated as unknown; non-material citation records no issue (vacuous for R5 — all findings are material — assert the material path instead); no-op when known / never duplicates; no invented numbers; leading zero preserved (`#007`); dedupe collapses identical refs but preserves distinct sections; `renderCitations` deduplicates in first-seen order. |
| publishFindings: exact outcome (3) | **Replace** with R5 publish tests: one finding per (field, document) pair (61 × N; demo: 183); one finding per document column; one per non-null header date; identity + front-page-facts findings; each `present` finding with a citable answer carries its EvidenceRef and no exception; each carries the right `findingId`, `claimType`, `reviewState` per §7.3, and `intendedR1Topics` per §8. |
| publishFindings: bounds outcome (2) | **Omit.** No bounds outcome exists in R5. No mirror. |
| publishFindings: indeterminate outcome (1) | **Omit as a group;** the R5 analogue (a `missing`-status finding publishes one `exception` finding, value `"missing"`, with the §5.1 exception) is covered in the validation-findings replacement row below. |
| publishFindings: validation findings (2) | **Replace** with unresolved-flagging tests: each `missing` finding is an `exception` with `data_issues` added and a missing-evidence exception + blocking issue; each `ambiguous` finding is an `interpretation` with `data_issues` + `interpretations` added and its `[AMBIGUOUS: …]` statement; each `notApplicable` finding is a `fact` with value `"N/A"` and the negative-finding exception. |
| publishFindings: determination + dropped evidence (7) | Determination tests (4): **omit** — R5 has no determination record and no `publishableDetermination` analogue. Dropped-evidence tests (3): **mirror in R5 form** — a citation naming a document not in `documentColumns` is dropped, never cited, with a blocking warning + missing-evidence issue; when every requested citation is dropped the finding still carries an exception, never an uncited fact; a material cited ref with an unknown Image Viewer number adds a blocking missing-number issue; a non-material case is vacuous (all R5 findings are material — assert the material path). |
| assembleContribution (6) | **Mirror all 6**, adapted: versioned package fields (`productId "R5"`, `productVersion "0.7.1"`, `protocolVersion "0.1.0"`, `sourceSnapshotId "sha256:…"`, `calculationRunId null`, status `draft`/`reviewed`, downstream `["R1"]`); determinism G12 (same inputs → byte-identical JSON); citations carry only cited evidence (G7); requested `"approved"` recorded as `"draft"` with the blocking `contribution-approval-missing` warning (G13); `requiredFollowups` default to open blocking-issue messages; `isStaleR5Contribution` fresh/stale incl. product-version-bump-alone-is-fresh. |
| buildAmbDataIssuesFragment (6) | **Omit.** No fragments at v0.7.1 (§7.1). Replace with one test asserting `fragments` is `[]` in both the log and the package. |
| gates (10) | **Mirror all 10** in R5 form: G1 (every material claim cited or excepted); G2 (numbers verified, exactly preserved, leading zero); G3 (missing numbers are open blocking issues); G5 (no supersession, no approval claimed); G6 (duplicate stable ids refuse export; adoption-date divergence is an explicit blocking warning); G7 (dedup without losing distinct-section citations); G8 (`claimType` + `reviewState` distinguish fact / derived result / interpretation / exception / draft / reviewed); G9 (stale on snapshot change, fresh otherwise); G12 (deterministic rebuild of log and package); G13 (draft determination/package agreement — R5 form: all-approved pairs → package `"reviewed"` with findings `"reviewed"`, never `"approved"`; requested `"approved"` → `"draft"`). |
| publishableDetermination (6) | **Omit.** No determination record exists in R5; there is nothing to check publishable. The G13 protection is covered by the gates row above. |

Additional R5-only unit tests (no AMB counterpart):

- Slug rules: punctuation/case collapsing; duplicate slugs get `-d2`
  suffixes + blocking warning; finding IDs never change when
  `documentColumns` are reordered (same names, different order).
- `reviewStateForPair` matrix (§7.3), including N/A-with-no-decision →
  `reviewed` and rejected → `disputed`.
- Image Viewer resolution (§6.2): answer number wins; single column
  number used; zero numbers → pending + blocking issue; multiple numbers
  → pending + blocking `other` issue, and no number is picked.
- Document-level citations (v0.7.1): an answer whose citation records a
  source document but no section (flex-import shape) cites the document
  itself, never an invented section; an answer with no citation at all
  takes the exception path.
- Header sources (v0.7.1, §6.5): a recorded date source carries an
  EvidenceRef and no exception; an import-sourced date cites the import
  source (TWG Memo); a hand-typed fact cites the actuary's entry
  (user-entered); mixed sources on one finding give one ref per distinct
  source; an unrecorded source is a NON-blocking `source-unrecorded`
  issue, never a blocking missing-evidence claim; ZERO blocking
  missing-evidence issues on any header/document finding in the demo
  (and in St. Rose); a document finding cites the document itself.
- Rates: segments/annuity/SPARR with provenance → `derived_result` +
  `valuation_rates` (SPARR: `[]` + unplaced issue); without provenance →
  `exception` + missing-evidence exception; no rates at all → no rates
  findings + `rates-not-calculated` warning.
- `validateR5Contribution`: each §12.1 rule has a failing case
  (protocol version, product id, approved status, disputed finding,
  uncited fact, uncited citation carried, duplicate ids, non-plan
  subject scope, empty-string IV number, missing required field).
- Demo-shape golden test: `publishR5Findings` + `assembleR5Contribution`
  over the demo JSON (3 documents, all pairs approved) yields the exact
  expected finding count (183 provision + 3 document + 5 date + 1
  identity + 1 front-page-facts + 1 SPARR-exception = 194 findings;
  0 rates-derived findings), 136 citations, 3 required follow-ups (the
  SPARR rate without provenance + 2 adoption-date divergences), package
  status `"reviewed"`, and a stable snapshot id across two runs with the
  same `producedAt`.

### 14.2 E2E harness checks

New script `scripts/verify_contribution.cjs`, same pattern as the
existing `scripts/verify_template_fill.cjs` / `verify_rates_roundtrip.cjs`:
drive the built single-file `r5-generator.html` (load demo, approve all,
generate, click Download contribution) and assert, against the downloaded
bytes:

1. **Contribution shape**: parses as JSON; `protocolVersion "0.1.0"`;
   `productId "R5"`; `productVersion "0.7.1"`; `caseId` equals the demo
   case; `calculationRunId` null; `findings` / `citations` / `warnings` /
   `requiredFollowups` / `downstreamDependencies` present; `fragments`
   is `[]`.
2. **Protocol version**: the package validates against
   `CONTRIBUTION_JSON_SCHEMAS` required lists (reuse the module's own
   `validateR5Contribution` in the harness; a failure fails the run).
3. **R1 placements sourced**: every finding's `intendedR1Topics` is a
   subset of the §8 table for its field (or `[]` with a matching
   `unplaced` open issue); no finding carries a topic key not in the 29
   AMB keys; no finding carries a topic for a section the §8.3 list
   excludes.
4. **Unresolved-flagging**: the demo's ambiguous finding
   (`earlyRetirementAdjustment` D1) is present as an `interpretation`
   with `data_issues` + `interpretations` topics and its
   `[AMBIGUOUS: …]` statement; every `missing`-status pair (none in the
   demo — the harness must also run a second fixture with one missing
   pair) appears as an `exception` with a missing-evidence exception and
   a blocking issue; no finding has neither evidence nor exception.
   Header/document findings carry their real sources: ZERO blocking
   `missing-evidence` issues on any header/document finding (demo and
   St. Rose); the only blocking missing-evidence left on the demo is the
   SPARR rate without provenance, on St. Rose the 7 missing provisions
   plus SPARR.
5. **No masked values**: every finding has `subjectIds: []` and
   `subjectScope: "plan"`; no finding statement or value contains a
   participant identifier.
6. **Download filename**: the downloaded file is named
   `<caseNumber>R5.contribution.json` (demo: `98765400R5.contribution.json`).
7. **Audit-log entry**: after the contribution download, downloading the
   audit log shows a non-null `contribution` object with matching
   `filename`, `sourceSnapshotId`, and `findingCount`.
8. **Stale-state refusal**: after Generate, editing any provision and
   attempting the contribution download (without re-generating) refuses
   — no file is produced (the `state.generated` guard).

## 15. Open items and things this design could not ground

1. **OACD and proposed-DOPT-in-NOIT** (§9.2): named in §1 but not carried
   by R5. Needs the user's call on whether R5 should ever carry them
   (likely not — OACD is a determination).
2. **Per-document "summarized / not summarized" flag** (§9.2): §4
   requires the statement; R5 records no such flag. Needs his call.
3. **Date N/A vs unknown** (§5.3): R5 cannot distinguish them for header
   dates. Needs his call on whether a date field should ever record N/A.
4. **Phase-in / benefit-increase facts for §15** (§9.2): R5 carries the
   percentage/amount, not which increases they apply to. The §15
   placement is therefore partial by construction.
5. **Customer IDs for §16** (§9.2): R5 carries majority-owner names
   only. Needs his call on whether Customer IDs belong in R5.
6. **The §7 one-year-break-in-service placement** (§8.1): placed in
   `vesting` on the "definition of vesting service" sentence; the sample
   never names break-in-service in §7. Flagged as the weaker §7
   placement — needs his ruling if he disagrees.
7. **`dobf` in `plan_documents`** (§8.2): placed on the freeze-document
   sentence; the §1 list does not include DOBF. Flagged as the weakest
   placement in the table — needs his ruling if he disagrees.
8. **`cashOutDeferred` in `additional_comments`** (§8.1): placed on the
   "deemed cash-out issues" example; the example speaks of issues, the
   field is the provision. Needs his ruling if he disagrees.
9. **`additionalProvisions` freeze detection** (§8.1): the mechanical
   "freez" substring rule is a design choice, not a sourced rule. Needs
   his ruling.
10. **Front-page placements** (§9.2): identity, front-page facts, and
    SPARR have no topic key. If the R1 module later defines a front-page
    key, these three findings are the ones to re-point; the design coins
    nothing.
11. **Header facts flagged as missing evidence —
    CORRECTED v0.7.1, item closed.** The v0.7.0 design said every package
    would carry blocking `missing-evidence` issues for its header and
    document findings. That was wrong, and the user ruled it wrong on
    2026-11-14: header facts DO have sources — the Book of Job, the plan
    data repository (TWG Memo, Trusteeship Agreement, cms-screens, PIP),
    or a prior work product that computed them. v0.7.1 records one source
    per header fact (`data.headerSources`, schema v1.3.0) and cites it
    (§§5.2–5.5, §6.5); document findings cite the document itself. A
    fact whose source truly is not recorded says so in a NON-blocking
    `source-unrecorded` issue — never a blocking missing-evidence claim,
    never a guessed source. Measured on v0.7.1: demo blocking
    missing-evidence issues 11 → 1 (only the SPARR rate without
    provenance remains), St. Rose 16 → 8 (7 missing provisions + SPARR);
    header/document blocking missing-evidence is ZERO on both. The old
    The old framing is dead and is stated nowhere in this document
    as a live claim.
12. **R5 version for the package**: `productVersion "0.7.1"` — the build
    shipped as R5 Generator v0.7.1. If the release number differs, the
    builder changes the one constant and the tests, not the design.
