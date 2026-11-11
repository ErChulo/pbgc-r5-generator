# Missing-items scraper prompt (v0.5.0)

The deterministic scraper finds most provisions but not all — on the
two sample plans it leaves 7 items missing on St. Rose and 1 on
Blond. The goal is to automatically find ALL cells, not patterns +
human filling the gaps. This feature closes the gaps with an LLM
proposal. The deterministic scraper and the full scraper prompt are
unchanged; the prompt only covers what the scraper could not find.

## The loop

1. Run the deterministic scraper (Step 2).
2. Step 2 shows how many items are still missing and a **Download
   missing-items prompt** button. The prompt lists ONLY those missing
   items, grouped by document (D1 items, D2 items, …).
3. Give the prompt + the plan documents to an LLM — Microsoft
   Copilot in the office, or any LLM at home.
4. Paste or upload the JSON the LLM returns in Step 2 and press
   **Validate and import JSON**.
5. The app validates every answer and merges the partial JSON into
   the data already loaded. Review the newly filled items in Step 3
   (they need approval like everything else) before Generate.

The LLM's JSON is a proposal. The app validates it, the human
approves it. No LLM in the calculation or generation path.

## The prompt

Template: `prompts/r5-missing-items-prompt.md`, embedded in the
single HTML file as `MISSING_ITEMS_PROMPT_TEMPLATE` by
`scripts/build_single_file.py` (same pattern as `SCRAPER_PROMPT`).
`packages/module-1-r5/src/missingPrompt.js` fills it:

- `missingItemsCollect(data, questions)` — gathers the (field,
  document) pairs whose answer status is `"missing"`, grouped by
  document, oldest first. An absent slot counts as missing, never
  guessed.
- `missingItemsBuildPrompt(template, data, questions)` — fills
  `{{MISSING_ITEMS}}` (the grouped list, question number + text +
  field name) and `{{MISSING_COUNT}}` (the pair count). Returns
  `null` when nothing is missing — the UI then offers no download.

The prompt reuses the full scraper prompt's rules, stated in full so
an LLM that has never seen the full prompt can use it: ASD STE 100
minimal values, a citation for every present answer, never guess, one
answer per document, cross-document differences are changes (not
ambiguity), ambiguity only within one document, dates ISO, case
number as text, PBGC rates left `null`.

## The partial JSON format

Exactly two top-level keys:

```json
{
  "documentColumns": [
    { "documentName": "College of St. Rose …", "documentType": "full plan document",
      "effectiveDate": "1985-07-01", "adoptionDate": "1985-06-15",
      "phaseInPercent": null, "imageViewerDocumentNumbers": [] }
  ],
  "provisions": {
    "adoptionDate": [
      { "status": "present", "value": "1985-06-15",
        "citation": { "document": "College of St. Rose …", "page": 1, "section": "1.1",
                      "imageViewerDocumentNumber": null },
        "note": null, "audit": ["D1 §1.1 p1"] },
      { "status": "missing", "value": null }
    ],
    "compensationUsed": [
      { "status": "present", "value": "Base pay; excl. overtime",
        "citation": { "document": "College of St. Rose …", "page": 10, "section": "5.3",
                      "imageViewerDocumentNumber": null },
        "note": null, "audit": ["D1 §5.3 p10"] }
    ]
  }
}
```

Only the listed provision fields appear. Every field is an array
with one answer per document, in the same order as
`documentColumns`. A slot the LLM was not asked about is
`{"status": "missing", "value": null}`. A still-not-found item stays
`missing` with `value: null`. An ambiguous-within-one-document item
stays `ambiguous` with the ambiguity in `note`. No `planMetadata`,
no `coverPage` — the header is already set.

## Merge rules

`flexImport.js` — `flexIsPartialR5Json`, `validatePartialAnswer`,
`mergePartialR5Json` (declared in `flexImport.d.ts`). `importJson`
in the HTML intercepts a partial-shaped payload (provisions +
documentColumns, but no planMetadata/coverPage or <61 fields)
before the flex path. A full R5 JSON is NOT partial: it goes through
the strict path, or the flex path, unchanged.

- **Fill only missing slots.** A payload answer fills a slot only
  when that slot is currently `"missing"`.
- **Never overwrite.** A payload value for a slot the app already
  has (present / notApplicable / ambiguous) is NOT written — it is
  recorded as ignored and shown in Review, never silently dropped.
  A payload `"missing"` placeholder for a filled slot is skipped
  silently (the LLM was not asked about it).
- **Ambiguous slots stay for human review.** They are never
  auto-filled.
- **Document columns must match.** Same count, same `documentName`
  in order — a mismatch refuses the WHOLE payload, so values can
  never land in the wrong columns.
- **Atomic validation.** Every provided answer is validated as a
  valid CaseResult (status, value, citation for present answers);
  one invalid answer refuses the whole payload, and the loaded data
  is untouched.
- **Nothing silently dropped.** Unknown provision fields are ignored
  and reported. Header keys (`planMetadata` / `coverPage`) in a
  partial payload are ignored and noted — the header is already set.
- **Review reset, scoped.** Merge resets decisions/sameMarks only
  for newly filled pairs; approvals and "same" marks on every other
  pair are kept. Generated/downloaded are cleared (the document must
  be re-generated after the merge). A merge report card shows in
  Review (`state.mergeInfo` / `state.mergeIgnored`, cleared in
  `loadData`); the merge is also recorded in the audit log
  (`mergeInfo` / `mergeIgnored` in `buildAuditLog`).
- **No data loaded, no merge.** A partial payload with no R5 data
  loaded is refused with a plain message: load the full R5 JSON or
  run the scraper first.

## Tests

- `packages/module-1-r5/src/missingPrompt.test.ts` (9 tests):
  prompt contains exactly the missing items and none of the found
  ones; items grouped by document; a field missing in two documents
  appears under both; absent slots count as missing; count
  placeholder filled; no-missing returns null; empty template
  returns null; list appended when the template has no placeholder.
- `packages/module-1-r5/src/flexImport.test.ts`, "partial
  (missing-items) merge" (12 tests): fills only missing slots; a
  payload value for a non-missing slot is ignored and reported;
  ambiguous slot never auto-filled; missing placeholder for a filled
  slot skipped; documentColumns mismatch (count or name) refuses;
  absent documentColumns refuses; one invalid answer refuses the
  whole payload; `validatePartialAnswer` accepts/rejects; unknown
  fields reported; header keys reported; legacy single-answer object
  read as the D1 answer.

## Open items

- The loop has been verified end to end only with a SIMULATED LLM
  payload (see `scripts/verify_missing_items.cjs`). The first real
  LLM payload (Copilot in the office, or any LLM at home) will show
  whether the prompt's format instructions hold.
- A partial payload whose `documentColumns` names differ only in
  whitespace or case from the loaded documents is refused, not
  fuzzy-matched.
- **Filled adoptionDate does not reach the .docx Adoption Date row.**
  The merge fills `provisions.adoptionDate[D]`, but the generated
  .docx "Adoption Date:" header row renders from
  `documentColumns[D].adoptionDate`, not from the provision — so on
  St. Rose the merged value is in the data and in Review, but the
  .docx row still shows the column date. Pre-existing generator
  behaviour (the row is a document-column header); the other 6
  filled items do reach the .docx. Open question: when the merge
  fills adoptionDate (or planAnniversary), should it also update the
  matching `documentColumns` field, or should the generator prefer
  the provision answer for that row? Needs a decision, not a guess.
- The merge report card is cleared from the screen on the next
  `loadData` — download the audit log before reloading if the merge
  record matters.
