# STE 100 style — minimal provision values and citation codes

The R5 Generator writes provision values in ASD STE 100 (Simplified
Technical English) minimal style. A cell in the Plan Summary is small,
and the actuary reading it 10+ years later needs the meaning at a
glance — not a sentence that restates the question.

## 1. The value: smallest string that conveys the meaning

- A **noun phrase or short clause**, never a full sentence.
- **One idea per value.** If a provision has two ideas, join them with
  `;` — never with a filler clause.
- **Numbers, dates, ages, years, percentages are kept exact.** Nothing
  is rounded, paraphrased away, or dropped. `1,000 hours`, `1.5%`,
  `5 years`, `2020-01-01` stay as they are.
- **Standard abbreviations:** `yr` / `yrs`, `mo`, `hrs`, `%`, `§`,
  `p.` (in prose), `excl.`, `incl.`, `equiv.`, `avg comp`, `svc`
  (service), `NR` only where the row label already says "normal
  retirement" — otherwise spell it out.
- **No redundant verbiage.** Banned filler (never in a value):
  - `the plan defines…`, `how the plan defines…`
  - `under the plan`, `in the plan`, `as determined under the plan`
  - `is defined`, `is provided`, `are permitted` (say `No …` instead)
  - restating the row label (the label already says "Vesting
    Schedule" — the value does not repeat it)
- **No verbatim copy** of the plan document. Summarise, then strip.
- `N/A` exactly for `notApplicable`. `None` where the provision is
  absent in substance but the question expects an answer
  (e.g. other service, majority owners).

### Before / after (all from the synthetic demo case)

| Before (verbose) | After (STE 100) |
|---|---|
| All hourly employees of Riverbend Manufacturing, excluding union employees covered by a separate plan. | Hourly employees; excl. union (separate plan) |
| Age 21 and 1 year of service (1,000 hours). | Age 21; 1 yr service (1,000 hrs) |
| First day of the month following attainment of eligibility. | 1st day of month after eligibility |
| 1.5% of average compensation multiplied by years of benefit service, up to 30 years. | 1.5% × avg comp × benefit svc; max 30 yrs |
| Benefit is pro-rated for service under 10 years: accrued benefit multiplied by service divided by 10. | Pro-rata <10 yrs: benefit × svc/10 |
| No other type of service is defined. | None |
| 5-year cliff vesting: 0% before 5 years, 100% at 5 years. | 5-yr cliff: 0% <5 yrs; 100% at 5 yrs |
| Benefits are suspended during re-employment of 40 or more hours per month, with notice as required by the plan. | Suspended in re-employment ≥40 hrs/mo; notice required |
| Lump sums are available only for benefits of $5,000 or less, or with spousal consent as required by the plan. | Lump sum ≤$5,000, or with spousal consent |
| The plan was not top-heavy in any of the last 5 years before DOPT. | Not top-heavy, last 5 yrs before DOPT |

### Kept long on purpose

Nothing in the demo needed to stay long. The rule for real cases: if
stripping verbiage would lose meaning — a condition, an exception, a
date — keep the longer form and note why in the item's `note`. A
longer value that is still true beats a minimal value that is wrong.
Ambiguous values stay minimal in `value`; the ambiguity goes in
`note`, e.g. `§8.1: 1/3%/mo vs 5%/yr — disagree; R1 Interpretations
of Note.`

## 2. The location reference: a minimal citation code

In the generated `.docx` and in the review queue, a citation is a
short code — **not** the full document name repeated in every cell:

```
D1 §2.1 p3
```

- `D1` / `D2` / `D3` = document column 1 / 2 / 3, in the order of
  `documentColumns` (oldest first). `D4`… for documents in the
  repeated blocks underneath.
- `§2.1` = plan section. `p3` = page.
- The **full document name lives once** in the documentColumns header
  of each provisions block, never in a provision cell.
- In the `.docx` the cell is: value line, then the code line, e.g.

  ```
  Hourly employees; excl. union (separate plan)
  D1 §2.1 p3
  ```

  Ambiguous items add `[AMBIGUOUS: …]` between the two lines.
- N/A cells carry no citation code at all.

## 3. The audit trail: minimal too

Audit entries are the same code, not sentences:

- Before: `Synthetic demo: read from Riverbend Manufacturing Pension
  Plan (full plan document), p. 3, § 2.1`
- After: `D1 §2.1 p3`
- N/A: `D1: no provision`
- A stub that read nothing: `stub: no text read`

The audit entry proves *where* the value came from. The code resolves
to the full document through `documentColumns`.

## 4. Where the style is enforced

- `schema/r5.schema.json` — `provisionAnswer.value` description
  points here.
- `prompts/r5-scraper-prompt.md` — the LLM is instructed to return
  STE 100 values and citation codes, with examples.
- `packages/module-1-r5/src/columns.ts` — `citationCode()` builds the
  code from a citation + the documentColumns list.
- `packages/module-1-r5/src/generate.ts` — `formatProvisionCell()`
  renders value + code in the `.docx`.
- `r5-generator.html` — the same logic in plain JavaScript.
- Tests in `packages/module-1-r5/src/r5.test.ts` — banned filler
  phrases, minimal audit entries, and the `D1 §2.1 p3` rendering are
  asserted; a regression to verbose values fails the test run.
