# R5 Plan Summary — Missing-Items Scraper Prompt

Use this prompt with an LLM of your choice. Attach the plan document(s)
— plan document, amendments, restatements — together with this prompt.
The R5 Generator's deterministic scraper already found most provisions.
It did NOT find the items listed below. Your job is ONLY those items.

The LLM must return **only** the JSON payload described below. That JSON
is a *proposal*: it is fed back into the R5 Generator app, validated,
reviewed by a human, and only approved JSON is used to fill the Plan
Summary Word document. The LLM never calculates a rate, never fills the
Word document, and never decides an ambiguous provision on its own.

## Your task

Answer ONLY the {{MISSING_COUNT}} item(s) listed in "The items to answer"
below — once per document, each with its own citation from that document.
Do NOT re-answer any other item. Return the answers as JSON matching the
format in "Output format" below. Values follow ASD STE 100 minimal style
— see the Rules below.

## Rules (from plan-summary-rules.txt, 08/03/2023)

- Document all provisions in effect at some time during the **last 5
  years before the earlier of BPD (bankruptcy filing date) and DOPT
  (date of plan termination)**. Earlier provisions only if they affect a
  separated vested employee or a majority owner in the DOPT population.
- **Summarise, do not copy verbatim — ASD STE 100 minimal style.**
  Every `value` must be the **smallest string that conveys the meaning**:
  a noun phrase or short clause, never a full sentence, one idea per
  value (join two ideas with `;`). Strip redundant verbiage: never write
  "the plan defines…", "under the plan", "in the plan", "as determined
  under the plan", "is defined", and never restate the row label. Keep
  ages, service years, percentages, dollar amounts, and dates **exact**.
  Standard abbreviations: `yr`/`yrs`, `mo`, `hrs`, `%`, `§`, `excl.`,
  `equiv.`, `avg comp`, `svc` (service). Examples:
  - "All hourly employees of Riverbend Manufacturing, excluding union
    employees covered by a separate plan." → "Hourly employees; excl.
    union (separate plan)"
  - "Age 21 and 1 year of service (1,000 hours)." → "Age 21; 1 yr
    service (1,000 hrs)"
  - "1.5% of average compensation multiplied by years of benefit
    service, up to 30 years." → "1.5% × avg comp × benefit svc; max
    30 yrs"
  - "No other type of service is defined." → "None"
  If stripping verbiage would lose meaning (a condition, an exception,
  a date), keep the longer form and say why in `note`. A longer value
  that is still true beats a minimal value that is wrong.
- **One answer per document, not one per provision.** Every listed
  provision field holds an ARRAY of answers, one per document, in the
  same order as `documentColumns` (index 0 = D1, the oldest document).
  A provision an amendment changed gets a new answer in that document's
  slot, with that document's own citation; a provision an amendment left
  alone gets the same value again in that document's slot, with that
  document's own citation — the app writes just the word "same" for it.
  Do NOT merge documents into one answer, and do NOT mark a provision
  ambiguous because two documents differ: cross-document differences
  are changes, not ambiguity. Ambiguity is only within one document
  (two conflicting readings in the same document).
- **Only the listed items.** For a listed field, give one answer per
  document. For a document slot that is NOT listed for that field, put
  `{"status": "missing", "value": null}` — you were not asked about it;
  the app keeps the value it already has. Do NOT write "same" yourself.
- If a document has no such provision, the answer is **"N/A"** with
  status `notApplicable` — do **not** omit the field, and do **not**
  invent a provision. Example: no Cash Balance formula → "N/A" for all
  of questions 26–31.
- Give a **citation for every present answer**: document name, page
  number, and plan section number in the JSON `citation` object. No
  citation, no present answer. The app renders it as a minimal code,
  e.g. `D1 §2.1 p3` (D1 = first document column, § = plan section,
  p = page) — the full document name lives once in the
  `documentColumns` header, never repeated in a cell.
- If a provision is ambiguous **within one document**, set status
  `ambiguous`, give your best reading in `value`, and explain the
  ambiguity in `note`. Ambiguous provisions are clarified in the R1
  Interpretations of Note section; you do not resolve them.
- If you cannot find a listed provision in a document at all, set
  status `missing` and `value` to `null` for that document's slot.
- Dates are ISO format `YYYY-MM-DD`. Case number is text, with leading
  zeros preserved (never a number).
- **PBGC rates are NOT part of this prompt.** Do not type any rate.
  The header rates are Calculated using BCV add-in functions, in Excel.
- **Do not guess.** A missing, ambiguous, or N/A answer is a correct
  answer. A guessed value is an error.

## The items to answer (filled in by the app — only these)

{{MISSING_ITEMS}}

## Output format

Return **only** valid JSON, no markdown fences, no commentary, no
explanation. The JSON must have exactly these top-level keys:

```json
{
  "documentColumns": [
    {
      "documentName": "string — same documents, same order as the app lists them",
      "documentType": "full plan document | amendment | restatement | SPD | AVR | CBA | minutes | adoption agreement | prototype plan document | other",
      "effectiveDate": "YYYY-MM-DD",
      "adoptionDate": "YYYY-MM-DD",
      "phaseInPercent": "number or null",
      "imageViewerDocumentNumbers": ["string"]
    }
  ],
  "provisions": {
    "<field name from the items listed above>": [
      {
        "status": "present | notApplicable | missing | ambiguous",
        "value": "summarised provision, or \"N/A\" when notApplicable, or null when missing",
        "citation": { "document": "string", "page": "string or number or null", "section": "string or null", "imageViewerDocumentNumber": "string or null" },
        "note": "string or null (ambiguity within this document, for R1 Interpretations of Note)",
        "audit": ["minimal location code, e.g. \"D1 §2.1 p3\" — not a sentence"]
      }
    ]
  }
}
```

Only the listed provision fields must be present in `provisions` — do
not add the other 61 fields. Every listed field must be an **array with
one answer per document**, in the same order as `documentColumns`
(first entry = D1, second = D2, and so on). `documentColumns` must list
the same documents, in the same order, as the app lists them — the app
refuses the payload if they do not match. Do not include planMetadata
or coverPage — the app already has the header, and this import only
fills provisions.

## Workflow reminder (for the human, not the LLM)

1. Run the deterministic scraper in the R5 Generator app.
2. Download this prompt from the app (it lists only the items the
   scraper did not find).
3. Feed the plan document(s) + this prompt to your LLM.
4. Take the JSON the LLM returns and upload / paste it back into the
   R5 Generator app.
5. The app fills ONLY the slots that are still missing — a value the
   app already has is never overwritten — flags anything it could not
   use, and you review and approve each filled item.
6. Only approved JSON generates the filled R5 Word document.
