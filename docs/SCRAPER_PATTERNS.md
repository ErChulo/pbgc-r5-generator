# Scraper patterns — where the wording comes from

The deterministic scraper (`packages/module-1-r5/src/scrape.js`) matches
plan-document wording with compromise.js shape patterns
(`#Value years of service`, `age #Value`, `#Value percent of average
compensation`, money) plus deterministic regex rules for dates, numbers,
fractions, and named phrases. compromise.js is an extraction helper;
the rules decide, and a human reviews anything ambiguous.

This file records the **patterns** and short example phrases the rules
were built from — not long passages. No plan document text is copied
here at length, and no real plan identity is in the demo data (the demo
stays synthetic Riverbend).

## Sources

- **S1 — St. Rose plan** (user-provided sample, verbiage source only):
  College of St. Rose Non-Contract Employees' Pension Plan, amended
  and restated effective July 1, 1985, 71 pp. (scanned, OCR).
- **S2 — Blond plan** (user-provided sample, verbiage source only):
  Blonder Tongue Laboratories, Inc. Bargaining Unit Pension Plan and
  Trust Agreement, amended and restated effective February 1, 2006,
  106 pp. (scanned, OCR).
- **DB — Defined Benefit Answer Book** (Drive folder
  `01_DB_Answer_Book`, 34 chapters): published defined-benefit theory.
  Chapters used: 6 Eligibility, 7 Measuring Service, 8 Vesting,
  9 Plan Benefits, 10 Safe Harbor Formulas, 18 Cash Balance,
  20 Ancillary Benefits, 21 Distribution, 23 QDRO, 26 Frozen Plans,
  27 Plan Termination.

## Patterns by item group

### Eligibility & participation (items 3–5)
- "All non-contract employees who have attained age 21 and who have
  completed one year of service with at least 1,000 Hours of Service
  are eligible to participate" — S1 §3. Rule: `age #Value` +
  `#Value years of service` + `#,### hours of service`.
- "eligible to participate … on the earliest [entry date]" — S1 §3.
- "first day of the month coincident with or next following the date
  he satisfies the eligibility requirements" — S1 §4.1 / S2 §4.01.
  STE value: "1st day of month after eligibility".
- DB ch. 6: "limit eligibility to employees who have attained age 21
  and completed one year of service"; "at least 1,000 hours during
  the first 12 months of employment".

### Retirement age & service (items 6–13)
- "Normal Retirement Age is age 65" + "completed 5 years of service"
  — S1 §4.1. "Normal Retirement Date shall mean the first day of the
  month coincident with or next following a Participant's Normal
  Retirement Age" — S2 §1.38.
- Early: "terminated on or after his fifty-fifth (55) birthday and
  after he has completed ten (10) or more years of Service" — S1 §4.2.
  Blond: "Attained the Age of forty-five (45) … and completed fifteen
  (15) Years of Credited Service" — S2 §4.02. Rule reads ordinal ages
  ("fifty-fifth (55) birthday") as well as digits.
- Deferred vested: "eligible for a Pension … if his employment is
  terminated before death or Retirement" — S1 §4.4.
- Late: "retires after his Normal Retirement Date shall continue to
  accrue benefits until actual retirement" — S1 §4.1 pattern.

### Service (items 15–18, 46)
- "1,000 Hours of Service … During the first year of employment" —
  S1 §3. "Year of Credited Service … based on Hours of Service within
  Plan Years" — S2 §1.58.
- "One Year Break in Service shall mean a twelve (12) consecutive
  month period during which an Employee has not completed more than
  five hundred (500) Hours of Service" — S2 §1.39. Rule reads written
  numbers ("five hundred") as well as digits.
- "No other type of service is defined" → STE "None".

### Benefit formula (items 19–25)
- Percent form: "equal to 1% of Average Monthly Compensation
  multiplied by years of Service" — S1 §5.1. "Average Monthly
  Compensation … dividing the total Compensation … during any five
  (5) consecutive Plan Years in which Compensation was highest by
  sixty (60)" — S1 §2(e). STE: "1% × avg comp × benefit svc";
  "Avg monthly: highest 5 consecutive yrs / 60".
- DB ch. 9: "percentage of average compensation multiplied by the
  number of years of service"; "20 percent of average compensation
  up to covered compensation plus 40 percent … in excess of covered
  compensation".
- Unit-benefit form (Blond): "equal to the applicable Unit Benefit …
  multiplied by the Participant's Credited Service", with a table of
  "$42.00 … $222.00" by period — S2 §5.01. Rule reads the table rows
  (first row carries a "$", later rows are bare numbers, rows are
  indented): "Unit benefit $42.00–$222.00 per yr credited svc; max
  30 yrs".
- DB ch. 10: "4 percent of average compensation multiplied by each
  year of service up to 10 years"; "flat benefit of 50 percent of
  average compensation".

### Early / late adjustment (items 38–39)
- "reduced by one-fifteenth (1/15) for each of the first five (5)
  years and one-thirtieth (1/30) for each of the next five (5) years
  that the commencement date … precedes the Participant's sixty-fifth
  (65) birthday" — S1 §5.2. STE: "1/15 per yr, 1st 5 yrs; 1/30 per
  yr, next 5 yrs".
- Blond: "reduced actuarially using the assumptions in Section 1.02
  for each month by which commencement … precedes the Participant's
  Normal Retirement Date" — S2 §5.02. STE: "Actuarial reduction per
  mo before NRD".
- Late: "equal to the Actuarial Equivalent, as of his Postponed
  Retirement Date, of the Normal Retirement Benefit which would have
  been payable at his Normal Retirement Date" — S2 §5.03.

### Actuarial equivalence (items 37, 58)
- "Actuarial (or Actuarially) Equivalent: Equality in value of the
  aggregate amounts expected to be received under different forms of
  payment, based on the UP-1984 Mortality Table, set back two (2)
  years, with 8% interest" — S1 §2.1(b). STE: "Actuarial equiv.;
  UP-1984 set back 2 yrs, 8%". (Earlier drafts cited this as
  "§2(b)" and "§6.2(b)"; both are wrong. §6.2(b) is only a
  cross-reference inside the Accrued Benefit definition — "Subject
  to the provisions of Section 6.2(b)" — and the §6.1 sentence
  "Solely for the purposes of Sections 6.1(b) and (c), Actuarial
  Equivalent shall be based on the mortality table described in
  Section 2.1(b), with 5% interest" is the 415-limit equivalence,
  not the plan default. The block rule reads the definition from
  the (b) sub-item of the definitions section — S1 §2.1, S2 §1.02 —
  and the sentence rule excludes the 415-limit wording.)
- Blond §1.02: "Actuarial Equivalent … based on the following
  assumptions: (a) Pre-retirement mortality: Unisex Pension 1984
  Mortality Table, set back 3 years; (b) Pre-retirement interest:
  6% per annum". STE: "Actuarial equiv.; UP-1984 set back 3 yrs,
  6%". The value reader (`actuarialEquivalenceValue`) is shared by
  both: any mortality table + set-back (digits or words, optional
  parenthetical digit) + interest rate.

### Forms, death, disability, suspension (items 35–36, 41–43, 40)
- Normal form: "payable for three (3) years certain and life
  thereafter" — S1 §5.1. "Normal Form … shall be a single life
  annuity" pattern — S2 §6.01.
- Married form: "Qualified Joint and Survivor Annuity … survivor
  benefit to the spouse equal to 50 percent" — S2 §1.48.
- Death: "If a Participant dies after the commencement of payment of
  benefits, his Beneficiary shall receive any survivor benefit
  provided under the method of benefit payment elected" — S1 §5.5.
  "Qualified Pre-retirement Survivor Annuity" — S2 §1.49.
- Disability: "terminated by reason of Disability after he has
  completed ten (10) or more years of Service … and becomes entitled
  to receive a Social Security Disability Benefit" — S1 §4.3.
- DB ch. 20: "Commonly referred to as a QSUPP, a qualified Social
  Security supplement is a supplemental payment".

### Vesting & cash-out (items 44–45)
- Graded table: "Less than 4 — 0% / 4 — 40 / 5 — 50 … 10 or more —
  100" — S1 §5.4. STE: "Graded: 0% <4 yrs; 40% at 4 yrs; …; 100%
  at 10 yrs". The scraper reads schedule tables spread over lines.
- Cliff: "Less than 10 — 0% / 10 or More — 100%" — S2 §8.02.
  STE: "10-yr cliff: 0% <10 yrs; 100% at 10 yrs".
- DB ch. 8: "Five-year cliff vesting. An employee who is credited
  with five years of service must be 100 percent vested"; graded
  "20 percent vested … increase by 20 percent for each additional
  year".
- Cash-out: "if the value does not exceed $5,000" (Blond §6.04
  automatic cash-out). §6.04 has two thresholds — "$1,000 upon the
  Participant's Early Retirement Date" and "$5,000 upon the
  Participant's Normal or Postponed Retirement Date or death" — and
  the amounts are spelled out ("not greater than one thousand
  dollars ($1,000)"). The block rule reads both: "Lump sum ≤$1,000
  early; ≤$5,000 normal/postponed/death".

### Cash balance (items 26–31) — DB ch. 18
- "hypothetical account", "interest crediting rate", "pay credit",
  "interest credits … credited to a participant's hypothetical
  account". No cash-balance language in S1/S2 (both are traditional
  formulas) — the N/A rules ("not a Cash Balance Plan") come from
  the absence pattern, and the cash-balance rules are sourced from
  DB ch. 18 phrasing only.

### Top-heavy (items 52–57)
- "Top-Heavy Provisions: The following provisions shall become
  [effective if the Plan is Top-Heavy]" — S1 Art. 6. "If this Plan
  is or becomes Top-Heavy for any Plan Year" — S2 Art. XX.
  "Super Top-Heavy … if the Plan would be Top-Heavy if 'ninety
  percent (90%)'" — S2 §20.01(i).
- The determination, not the conditional: "The Plan will be
  considered a Top-Heavy Plan for the Plan Year if, as of the last
  day of the preceding Plan Year …, (1) the Actuarial Equivalent
  of the Accrued Benefits of Participants who are Key Employees
  exceeds 60% … (the "60% Test") or (2) the Plan is part of a
  required aggregation group …" — S1 §6.2(a). STE: "If 60% test
  met". The companion sentence ("the Plan shall not be considered
  a Top-Heavy Plan for any Plan Year in which [the aggregation
  group] is not Top-Heavy") is a conditional exclusion, not a
  determination — it returns nothing.
- The definition: "(j) "Top-Heavy": For any Plan Year … this Plan
  is Top-Heavy if any of the following conditions apply: (1) If
  the Top-Heavy Ratio … exceeds sixty percent (60%) …" — S2
  §20.02(j). Also "If 60% test met", not "Top-heavy": a definition
  states the test, not a finding.
- The conditional that is NOT a determination: "For any Plan Year
  in which this Plan is Top-Heavy, the following vesting schedule
  shall automatically apply" — S2 §20.06. It returns nothing for
  item 52 (the vesting table itself is read by the §20.06 block
  rule for item 57).

### Freeze / termination (item 60)
- Blond: "The Accrued Benefit shall be frozen effective August 1,
  2006 and shall not increase thereafter" — S2 §1.01. STE:
  "Accruals frozen 2006-08-01".
- DB ch. 26/27: "plan freeze", "hard freeze", "termination date …
  established by resolution of the plan sponsor's board".

## Measurement note — app-extracted text, not pdftotext

The v0.4.5 recall numbers were measured on **pdftotext**-extracted
text (`~/workspace/pbgc_review/plan_docs/*.txt`). The user runs the
**app**, whose own minimal PDF extractor produces **different text**
— and on that text recall was worse (St. Rose: actuarial equivalence
missing, 10 missing, 2 ambiguous; Blond: 6 missing, 2 ambiguous).
From v0.4.6 on, recall is measured on **app-extracted text**
(regenerated with `extract.js` `extractPdf` on the two sample PDFs),
and the target is: no item present on pdftotext text is still
missing on app-extracted text. That target is met in v0.4.6 — the
app and pdftotext counts are identical on both documents (St. Rose
39 / 0 / 15 / 7; Blond 41 / 0 / 19 / 1), with the same values; the
only remaining app-vs-pdftotext differences are citation-only
(Blond values cited "Art I" where pdftotext cites a numbered
section, because the reading-order reassembly attaches definition
sentences to the article heading). Values are identical everywhere.

## Recall fix 2026-11-08 — failure classes found on S1/S2

Baseline (before the fix): St. Rose 13 present / 1 ambiguous / 5 N/A /
42 missing; Blond 17 / 5 / 0 / 40. After: **St. Rose 39 present / 0
ambiguous / 15 N/A / 7 missing; Blond 41 / 0 / 19 / 1** (see the
"still missing" table below). The classes, in the order they were
found:

1. **Multi-line provisions.** The splitter cut text line by line, so a
   provision sentence spanning 3 OCR lines became 3 fragments, each
   lacking full context (age in one fragment, years in the next).
   Fix: join lines into paragraphs first (blank lines / headings /
   table rows end a paragraph), then sentence-split the paragraph.
2. **Phrases split across OCR line breaks.** "set back\n3 years",
   "of\n the average", "five (5)\n consecutive", "during\n his five",
   "fifty percent (50%), seventy-five percent (75%) or\none hundred
   percent (100%)". A regex with literal spaces, or `.*` (which does
   not match `\n`), fails on these. Fix: `\s+` between words in
   phrase patterns, `[^.]{0,N}?` windows instead of `.*`.
3. **Wrapped cross-references cut section blocks.** `sectionBlock`
   ended a block at the first line starting with a number — including
   a wrapped "under Section\n6.08 and then…" and mixed-case
   "Article IV" cross-references. Root cause: the heading regex was
   case-insensitive, so `[A-Z]` matched lowercase ("6.08 and…"
   looked like a heading). Fix: the block-ending regex is now
   case-sensitive; only an uppercase `ARTICLE` or a number followed
   by an uppercase title word ends a block.
4. **IRC cross-references polluted section tracking.** Lines starting
   "Section 414(n)(6)" or "Section 416…" set the section to "414" /
   "416". Fix: a heading needs a dotted plan-section number; a bare
   "Section 416" is an IRC reference, not a plan section.
5. **Definitions split across sentences.** Blond §1.25 introduces the
   Excluded Employee class in one sentence; the "not governed by the
   terms of a collective bargaining agreement" clause is in the next
   sentence. Fix: the groups-covered rule reads the next sentence too
   (via `ctx.sentences`).
6. **Definitions stated in sub-items.** Blond §1.02 states "Actuarial
   Equivalent" in the main sentence but the mortality table and
   interest only in the (a)–(d) items below it. Fix: a §1.02 block
   rule reads the sub-items ("UP-1984 set back 3 yrs, 6%").
7. **"all" inside "shall".** The groups-covered pattern `/all\s+…/`
   matched "all" inside "shall determine which Employees…", reading
   "Determine which" as a covered group. Fix: `\ball`.
8. **A rule that never fired.** The groups-covered rule declared
   `function (s)` but used `ctx` — a ReferenceError, silently
   swallowed by the `try/catch` in the RULES loop, so the rule
   produced nothing on any document. Lesson: the `try/catch` hides
   rule bugs; a rule that returns nothing on the sample documents
   must be investigated, not assumed absent. (The same session found
   the plan-anniversary regex missing its `/i` flag: `s.lower` had
   already lowered "February I" to "february i", so `I` never
   matched.)
9. **Table rows without "$" and with indentation.** The Blond §5.01
   unit-benefit table's first row is "$ 42.00"; later rows are bare
   numbers ("2/6/82 - 2/5/83 54.00") and all rows are indented. Fix:
   the row pattern allows a leading `\s*` and reads the last number
   on each row; the maximum comes from "in excess of thirty (30)
   years".
10. **Word-form amounts.** Blond §6.04 writes "not greater than one
    thousand dollars ($1,000) … (five thousand dollars ($5,000)
    prior to March 28, 2005) upon the Participant's Early Retirement
    Date". The `$` is not next to "than", and the parenthetical
    pushes the early-retirement phrase past an 80-char window, so
    the first `$` read was $5,000. Fix: allow words between "than"
    and the `$`, and widen the window to 120 chars.
11. **Missing space in OCR.** Blond §4.02(c) reads "Years ofVesting
    Service". Fix: the service-kind pattern allows zero space after
    "of".
12. **Heading split off as its own sentence.** compromise splits
    "(c) Joint and Survivor Annuity:" off from its body, so the
    sentence carrying "fifty percent (50%), seventy-five percent
    (75%) or one hundred percent (100%)" contains no "joint and
    survivor". Fix: a §6.03 block rule reads the percentages.
13. **Look-alike sentences.** A payment-timing floor ("no payment
    shall be made … prior to the later of his Normal Retirement Age
    or Age sixty (60)", Blond §6.09) is not the Normal Retirement
    Age; §19.02/§20.02 sentences are the 415-limit actuarial
    equivalence, not the plan's default (§1.02); §7.04 required-
    distribution sentences ("the entire death benefit payable…",
    "entire Vested Accrued Benefit") are not the pre-retirement
    death benefit; a §20.03 sentence ("based on payment in the form
    of a single life annuity") is not the §6.01 normal form. Fix:
    each rule excludes the look-alike by its own wording.
14. **Parentheticals between number words and "years".** "fewer than
    ten (10) years of Service" (St. Rose §6.1(d)) and "five ( 5)"
    (St. Rose §6.2(b), space inside the parens). Fix: allow an
    optional `(N)` — with optional inner spaces — between the number
    word and "years".
15. **Vesting tables: last block wins.** St. Rose has a second vesting
    table in §6.2(c) (top-heavy minimum vesting) and Blond §8.02 has
    two cliff tables (10-yr, then 5-yr for service after 1988). The
    operative schedule is the last block. OCR "so" for "50" in the
    St. Rose table is corrected inside table rows only.
16. **Section-scoped rules beat sentence rules.** A block candidate
    replaces the sentence candidates for its field (e.g. §4.02 early
    retirement, §8.04 deferred-vested early, §1.58 hours table,
    §19.01 compensation cap, §20.02/§20.03/§20.06 top-heavy). A block
    rule that returns a value the sentence rules also found keeps the
    longest candidate; on a tie it prefers the candidate with a
    section citation.

## App-path fix 2026-11-08 (v0.4.6) — failure classes found on app-extracted text

The recall fix above was measured on pdftotext text. Re-running the
same scraper on the app's own extractor output exposed a second set
of failures — the extractor's text differs from pdftotext's in
layout, not in content. Each class below was fixed at its root
cause, not per document:

17. **Actuarial equivalence: the parenthetical.** The defined term
    is written "Actuarial (or Actuarially) Equivalent" (S1 §2.1(b)),
    so the trigger `/actuarial (equivalent|equivalence)/i` never
    matched. Fix: the trigger allows an optional parenthetical —
    `/actuarial\s+(?:\([^)]*\)\s*)?equiva\s*len/i` — which also
    covers an OCR-split "Equiva lent". (Soft hyphens, U+00AD, were
    already stripped by `cleanText` — not a cause.)
18. **Actuarial equivalence: the 415-limit look-alike.** On
    pdftotext text the item came back present but DEGRADED — value
    "Actuarial equiv.; plan mortality + rate" with the wrong section
    §6.1 — from the §6.1 sentence "Solely for the purposes of
    Sections 6.1(b) and (c), Actuarial Equivalent shall be based on
    the mortality table described in Section 2.1(b), with 5%
    interest." That is the 415-limit equivalence, not the plan
    default; on app text the same sentence reads "Actuarial Equiva
    lent", so its trigger failed too — a double failure, hence
    missing. Fix: the sentence rule excludes 415-limit context
    ("dollar limitation", "maximum pension", "described in section",
    "solely for the purposes of"), and the value reader now parses
    the word-form set-back ("set back two (2) years") so the real
    definition reads "UP-1984 set back 2 yrs, 8%".
19. **Actuarial equivalence: the hardcoded block rule.** The Blond
    §1.02 block rule hardcoded UP-1984 / set back three years / %
    per annum. Fix: a shared `actuarialEquivalenceValue(text)` —
    any mortality table (UP-1984, Unisex Pension 1984, 1983 GAM,
    RP-2000, RP-2014, "applicable mortality table") + set-back
    (digits or words, optional parenthetical) + interest rate — used
    by the sentence rule and by the §1.02 / §2.1 block rules.
20. **Extractor emits text in stream order, not reading order.**
    The app's PDF extractor concatenated `Tj` fragments in
    content-stream order. An OCR layer draws a two-column table
    column by column — Blond §5.01 came out as all period labels
    first, then all dollar amounts; St. Rose §5.4 / Blond §8.02 /
    §20.06 vesting tables came out as years column, then %
    column. pdftotext reconstructs rows by y-coordinate, so the
    same scraper worked on pdftotext text. Fix: `orderFragsByLine`
    in `extract.js` groups fragments into visual lines by `Tm` y
    (tolerance 4pt; line spacing ~12pt, superscript offsets ~3pt),
    sorts lines top-to-bottom, fragments within a line left-to-right.
21. **Extractor `Td` bug.** `Td` operands are glyph-space units
    (1 em = 1000), but the parser added them as device points — a
    "-30.273 -0.91 Td" kerning nudge moved a word ~30pt left, so an
    x-sort swapped words ("derived Employer from", "whether a
    One-Year"). Fix: track font size from `Tm` and scale `Td` by
    fontSize/1000, plus advance x by estimated text width after
    each `Tj`/`TJ`. (Real OCR layers put the size in the text
    matrix — `/F1 1 Tf` with Tm "12 0 0 12 x y" — so the size comes
    from `Tm`'s d component, not from `Tf`.)
22. **Vesting tables: token-pairing, not row-scanning.** The old
    row-only scan failed on column form (years column, then %
    column) and on jumbled form (two rows on one baseline because
    the years and % columns have different row spacing — St. Rose
    §5.4 cannot be reconstructed by y-grouping alone). Fix:
    `vestingTablesIn` tokenises each line into year-values and
    percentage-values in order and pairs them by index. Three
    sub-bugs found while doing it: (a) the year alternative matched
    the digits of a percentage ("0%" tokenised as bare year 0) and
    a prefix of a longer number ("10" inside "100%") — fixed with
    `(?!\d)` and `(?!\s*%)` guards; (b) a single-pass classifier
    misread "6" in "5 6 so" as a percentage the moment "5" was
    counted as a year — fixed with two passes (unambiguous tokens
    first: %-marked, year-expressions, bare numbers over 30; then
    bare numbers are years unless too big to be the next year in
    the sequence, since vesting years step by one); (c) a bare
    number alone on a line ("4") was skipped as a page number —
    fixed by skipping bare numbers as page numbers only when no
    table is in progress; and a trailing "( d)" subsection marker
    broke the table-like check — the strip now tolerates spaces
    inside the parens.
23. **False ambiguities, each traced to one sentence.**
    - St. Rose participationDate "Immediately": a break-in-service
      crediting sentence whose running header "Participation and
      Service, continued" supplied "Participation" and "immediately
      following Plan Year" supplied "immediately" ~150 chars apart.
      Fix: the "Immediately" branch needs "participat" and
      "immediately" within 60 chars and excludes break-in-service
      sentences.
    - Blond vestingService "1 hrs": the §7.02(d) grandfather
      sentence "at least one (1) Hour of Service in the first Plan
      Year…" — `hoursValue` read the singular "one (1) Hour" as
      the crediting rule. Fix: the digit and word-form branches
      require plural "Hours of Service"; a singular "one (1) Hour
      of Service" is a de minimis threshold, not the rule.
    - Blond topHeavy "Top-heavy": the §20.06 sentence "For any Plan
      Year in which this Plan is Top-Heavy, the following vesting
      schedule shall automatically apply…" — a conditional, not a
      determination. Fix: the rule returns nothing for "for any
      plan year in which" sentences (see the Top-heavy section
      above).
24. **cleanText gaps.** Section numbers split as "3. 4" (7
    occurrences in St. Rose app text: 3.3, 3.4, 6.2, 7.5, 7.6) were
    not rejoined — the old rule `(\d)\s+\.(\d)` required the digit
    immediately after the dot. Dates split as "2/ 6/04" in the
    §5.01 table. Fix: `(\d)\s*\.\s*(\d)` and `(\d)\/\s+(\d)`.
25. **Benefit-service table in column form.** Blond §1.58 comes out
    as hours entries, then year-values ("1,800 or More 1,350 to
    1,799 / 1,000 to 1,349 Less than 1,000 / Credited Future
    Service / 1 Year 3/4 Year 1/2 Year 0"). The old row-form regex
    required hours and year-value adjacent. Fix: the §1.58 block
    rule extracts the two ordered lists from the flattened block
    and pairs them by index (works for row form too; OCR "l,OOOto
    1,349" and "I Year" are handled by cleanText / the pairing).
26. **Block-rule phrases need flattening.** Phrase-based block
    rules used literal spaces, but app text breaks lines at
    different places than pdftotext ("eligible\nto elect an Early
    Retirement Benefit upon attainment\nof his Early Retirement
    Age" in Blond §8.04 defeated the deferredVestedEarly block
    regex; same class hit the §1.58 heading, earlyReduced,
    disability, lateRetirement, cash-out, and top-heavy block
    rules). Fix: the shared `flat(s)` helper collapses all
    whitespace to single spaces; phrase-based block rules run on
    the flattened block. Line-based rules (unit-benefit tables,
    vesting tables) are NOT flattened.

### Still missing after the fix (honest list)

| Item | St. Rose | Blond |
|---|---|---|
| 1 Adoption date | missing — no signature/execution date in the document (tail is IRS determination-letter text) | missing — blank date line next to the officer's signature |
| 22 Compensation used | missing — no "Compensation shall mean" definition in §2 (only Average Monthly Compensation is defined) | present ("415 comp; max $200,000/yr", §19.01) |
| 39 Late retirement adjustment | missing — no actuarial-increase / postponed-retirement sentence in the document | present ("Actuarial increase per mo deferral after 65", §5.03) |
| 48–50 Mandatory EEC | missing — "mandatory" occurs once, in a Form 5300 question, not a provision | N/A ("No contributions are required", §9.01) |
| 53 Top-heavy minimum applies to key | missing — "Non-Key" does not appear in §6.2; §6.2(b) states the minimum for "a Participant" without restricting it | present ("Non-key only", §20.03) |

## Start-date fix 2026-11-08 (v0.4.8) — items 7 and 10

The old item-7 rule matched exactly one phrasing in one sentence
("normal retirement" + "first day of the (calendar) month coinciding
with or next following") and returned the HARDCODED value "1st day of
month after age 65". It missed four classes of real wording, and the
hardcoded age was wrong for any plan whose Normal Retirement Age is
not 65 (St. Rose item 6 itself reads "Age 65; or 10th yr
participation, if later"). Item 10 had the same shape, hardcoded "1st
day of month after early retirement".

### Failure classes now covered

1. **The NRD definition form.** Blond §1.38: '"Normal Retirement
   Date" shall mean the first day of the month coincident with or
   next following a Participant's Normal Retirement Age' — note
   "coincident", not "coinciding". The rule now reads a definition
   sentence ("shall mean" / "means") with a first-day rule, accepting
   "coincident" as well as "coinciding", "following" as well as
   "next following", and "calendar month".
2. **Commencement with no first-day phrase.** "Payment of the Normal
   Retirement Benefit shall commence as of his Normal Retirement
   Date" (Blond §4.01) and "benefits shall commence on the
   Participant's Normal Retirement Date" state the start without a
   first-day rule. These are now INFERRED (see below), never
   silently treated as a direct quotation.
3. **The date split across two sentences.** The NRD definition states
   the rule; the NRA definition (Blond §1.37) or item 6 states the
   age. A post-pass after the sentence rules fills the age from the
   plan: item 6's resolved value in the same run, else the NRA
   definition sentence — exactly one evidenced age, else the value
   stays "1st day of month after NRA" for the human. The age is
   never a constant: a plan with NRA 62 reads 62.
4. **An early-retirement sentence masquerading as the normal rule.**
   Blond §4.02's early start rule ("... the date he satisfies ...
   (a) Attained the Age of forty-five (45) ("Early Retirement Age")
   ... (d) Is within ten (10) years of his Normal Retirement Date")
   mentions the Normal Retirement Date and carries a first-day rule,
   so the old rule took its age 45 as the normal start age. The
   item-7 rule now rejects any sentence containing "early
   retirement" unless it is itself an NRD definition. (The old
   hardcoded 65 accidentally masked this: the wrong sentence gave
   the right number.)
5. **OCR noise in the stock phrase.** Blond §1.38 on app-extracted
   text reads "the first of day the month coincident with or next
   following" (words swapped). `firstDayRuleKind` normalises the
   known variants ("first of day the month", "first of the month",
   "1st day of the month") to the canonical phrase before matching.
   The normalisation affects only the match, never the stored text
   or the value.

### The inference rule, and how it is flagged

When the plan states benefits commence ON the (Normal / Early)
Retirement Date (or the date is defined) but no first-day-of-month
rule exists anywhere in the document, the post-pass infers the start
date: value "On Normal Retirement Date (age 65)" / "On Early
Retirement Date (age 55)", status present, note
"Inferred: benefits commence on the Normal Retirement Date; no
first-day-of-month rule stated in the plan.", audit
"inferred from D1 §x sN". The inference runs ONLY when no direct
candidate exists, so a direct value and an inferred value can never
collide into a false ambiguity. It never invents an age: the age
comes only from the NRD/NRA definition or item 6 / 9 in the same
document; with no evidenced age the value is "On Normal Retirement
Date" with no age. Item 10 is treated the same way (early-retirement
commencement + Early Retirement Date/Age definition + inference from
item 9).

### Age reading (root fix, shared)

`ageServiceValue` could only read the ages 55 and 65 in word form
("fifty-fifth" / "sixty-fifth") and could not read "(62nd) birthday"
(the closing paren after the ordinal suffix). It now reads any
tens + ordinal 1st–9th in word form ("sixty-second (62nd) birthday"
→ 62) and any digit ordinal with the paren after the suffix
("(65th) birthday"). The item-6 rule's hardcoded fallback ("age 65
| sixty-fifth | sixtyfifth | sixty five" → "Age 65") is replaced
by a general compound reader, and the first age pattern now tries
the compound before the bare tens word, so "age sixty five" reads
65, not 60. Regression tests in `scrape.test.ts` ("start-date rules
(items 7 and 10)"): NRD definition with "coincident", St. Rose
definition + commencement phrasings, inferred "On NRD (age 65)",
NRA 62 reads 62 (never 65), ERD definition + early commencement,
inferred "On ERD (age 55)", the Blond §4.02 early-age trap, and the
OCR word-swap form.

### Measured effect (app-extracted text, both documents)

Recall totals unchanged: St. Rose 39 / 0 / 15 / 7, Blond 41 / 0 /
19 / 1. Item 7 and item 10 values unchanged on both documents —
St. Rose item 7 "1st day of month after age 65" (§Art 2), item 10
"1st day of month after early retirement" (§4.2); Blond item 7 "1st
day of month after age 65" (now cited from the §1.38 definition
sentence, section label "Art I" — the old citation §5.02 was the
§4.02 early-retirement sentence, misattributed by section; the §1.38
heading line itself reads "1.3 8" in the OCR layer, so the section
label stays "Art I" and the sentence number locates it), item 10
"1st day of month after early retirement" (§5.02). The fix was
verified end to end through the app's own merged path (St. Rose +
Blond, Blond twice, Blond + shell): merged item 7 and item 10
present in all three runs, and the generated .docx "b. Start Date:"
row carries the merged item 7 value in every document column.

## What the scraper does NOT do
- It reads .docx/.pdf text only through the app's extractor (v0.4.0,
  reading-order fix v0.4.6 — see `docs/EXTRACTION.md`);
  the scraper itself takes plain text.
- It does not resolve a provision from a single word: a match needs
  its numbers and its context (age + years, percent + "of average
  compensation", "less than N … 0% … N or more … 100%").
- It never guesses: no match → "missing"; two conflicting values →
  "ambiguous" with both in the note; an explicit "no such provision"
  sentence → "notApplicable".
- OCR noise: the two sample documents are scans. The scraper
  normalises ligatures (ﬁ→fi), curly quotes, and hyphenation, and
  reads written numbers ("five hundred", "fifty-fifth (55)") as well
  as digits. A badly OCR'd sentence simply fails to match and is
  reported missing for human review.

## Per-document runs (v0.4.9 — the merge is gone)

The scraper itself never changed: `scrapePlanText` always ran on one
document's text and returned that document's 61 answers. What changed
is the app around it. Up to v0.4.8 the app merged the per-document
runs into ONE answer per provision (a later document filled missing
fields; a conflicting present value marked the item ambiguous). That
merge is gone. Each document keeps its own 61 answers with its own
citations; a cross-document difference is a change, not an ambiguity,
and the generator writes each document's own value into its own column
("same" + own citation when unchanged). Ambiguity is now only within
one document: two conflicting values in the same document's text.
The old "verified through the merged path" runs above are therefore
superseded as a description of the app — the recall numbers themselves
are unchanged (St. Rose 39 / 0 / 15 / 7, Blond 41 / 0 / 19 / 1 on
app-extracted text), now measured per document in a two-document run
as well as alone, with no previously-present item flipping to missing.

### "Same" — block rule (CORRECTED 2026-11-08, v0.4.11)

The user corrected the first version of this rule: "same" is judged
document N vs document N−1 **only inside one block of three columns**.
The first column of **every** block (D1, D4, D7, …) always shows the
full value + its own citation, even when identical to the previous
document's — each repeated provisions block stands on its own in the
Word document, so its first column anchors the block instead of
sending the reader back to the previous block. A manual "Mark same"
likewise never applies to a block's first column (the button is not
offered there). Verified with a 6-document .docx from the HTML's own
code: D4 full value + D4 citation, D5/D6 "same" inside the block, a
changed D6 showing the new value.

## v0.8.0 — structured extraction pipeline + 8 extraction defects (2026-11-15)

### Pipeline

Source text → provision identification (`scrapePlanText`, scrape.js) →
condition extraction (`conditionPhrases` on the operative text) → value
normalization (per-field normalizers in pipeline.js, reusing the
scrape.js parsers) → cross-document reconciliation input
(`reconciliationKey`) → citation verification (`verifyCitations`) →
human review queue (ambiguous + missing) → R5 output (contract records).

New file `packages/module-1-r5/src/pipeline.js` (`globalThis.R5Pipeline`,
`module.exports`): `runPipeline(text, opts)`,
`identifyProvisions`, `extractConditions`, `normalizeField`,
`buildRecord`, `buildReconciliationInput`, `reconciliationKey`,
`verifyCitations`, `buildReviewQueue`, `stableStringify`. Tests in
`pipeline.test.ts`. The integrator must add a build region for
`pipeline.js` (and `pipeline.test.ts` is test-only).

Output contract per provision per document (unchanged shape, now with
real structured content): `{field, documentIndex, status,
value, normalized, conditions, operativeText, groups, dates,
exceptions, alternatives, citation, sourceText}`.

### Reconciliation comparison input

Per-document extraction does NOT assign unchanged / amended /
superseded / carry-forward. It exposes, per field, a reconciliation
key: `stableStringify({normalized, conditions})` — the canonical
normalized operative rule plus its sorted conditions. Two documents
agree on a provision when their keys are equal. The operative text is
carried alongside as the human tie-break; the NRD verbatim wording is
kept in the record but NOT in the key (the key uses the wording class
only, so "coincident with" vs "coinciding with" is the same rule, not
an amendment). A reworded less-than-period rule stays in the key: a
false difference is safer than a missed amendment.

### Real page citations

`extract.js` (`pdfPageMap`): each `/Type /Page` object maps its
`/Contents` stream object number(s) to a 1-based page. `/Contents` can
sit before `/Type` in the dict (St. Rose), so the map searches the
whole enclosing object. `extractPdf` returns `pageNumbering:
'object' | 'stream-order'`, `pageTexts: [{page, text}]`,
`firstTextPage`; pages are joined in `text` with a `\n\f\n` form-feed
line. When the page tree is hidden in compressed object streams
(Blond), pages are numbered in content-stream order and the result
says so — never a fabricated number. DOCX has no pages: page null.
`scrape.js` carries the page on every sentence (`makeSentence` gains
`page`; `\f` checked before the blank check, since `trim()` strips
`\f`), on block candidates via `sectionBlock.lastIndex` +
`pageAtOffset`, and into `citation.page`. Verified: St. Rose 71 pages,
object numbering; Blond 106 pages, stream-order numbering.

### Defects — root causes and general pattern classes

1. **NRA conditions dropped.** Root cause: the rule reduced the
   definition to a bare age. Fix: `parseRetirementAlternatives` —
   `laterOf` / `earlierOf` / `anyOf` with alternatives
   `{kind: 'age'|'anniversary'|'service', ...}`; a conjunctive "age 65
   and 5 yrs service" (no `or` / `later of` marker) is not
   alternatives. Normalized: `{basis, alternatives, conditions}`.
2. **NRD wording collapsed.** Root cause: `minimise` rewrote every
   first-day rule to "1st day of month after". Fix:
   `firstDayRuleKind` returns `{cls, phrase}` — classes
   `coincident`, `nextFollowing`, `coincidentOrNextFollowing` — the
   wording preserved verbatim + classified. Normalized:
   `{wordingClass, wording}`.
3. **Formula incomplete; SSF confused with the accrual factor.** Root
   cause: one percent read, tiers / divisor / cap / SSF lost; a
   short-service-factor sentence read as the accrual factor. Fix:
   `parseBenefitFormula` — percent tiers with a compensation qualifier
   (the qualifier must contain "compensation", never a service cap),
   service multiplier, `serviceMaxYears`, `divisor`, `ssf`
   (`{numerator: 'serviceAtNRD', denominator}`) vs `accrualFactor`
   (`{stated}`), `piaOffset`; the section-block rule parses the whole
   operative section. A bare "Short Service Factor" heading with no
   fraction is not a value ("SSF per plan" removed). Normalized:
   `{tiers, service, serviceMaxYears, divisor, ssf, accrualFactor,
   piaOffset}`. Rules §D; DBAB ch09.
4. **Early adjustment rounded / grouped wrong.** Root cause:
   fractions rounded to decimals; one document-wide group; a
   subsidized segment only when no reduction existed; "precedes age"
   not read as a period. Fix: `parseReductionSegments` — exact
   fractions `{numerator, denominator}` (1/180 is not 1/120),
   per-sentence group and period (age after "precedes / before /
   prior to"), one unreduced/subsidized segment per sentence stating
   it, alongside reductions for other groups. Normalized:
   `{adjustments: [{group, factor, period, conditions, subsidized}]}`.
   Rules §G; DBAB ch20.
5. **Service kinds confused; schedules as prose.** Root causes:
   `sectionText` holds the whole heading line (heading + first
   sentence), so a vesting-service sentence naming Eligibility Service
   as its basis passed the eligibility guard; a schedule sentence
   ("20 percent vested with 3 years") read as the crediting rule.
   Fixes: rule 15 tests the heading title only; rule 16 refuses
   schedule sentences; `vestingProseSchedule` reads prose schedules
   as rows `[{years, percent}]` ("less than N years" is the N-year
   threshold row, the table convention). Normalized for the schedule:
   `{serviceKind, schedule, kind, fullVestingYears}`; service rules
   label `structured.serviceKind`. DBAB ch07/ch08.
6. **Average compensation flattened.** Root cause: only the divisor
   read. Fix: `parseAverageCompensation` — `averagingYears`,
   `selectionYears` ("out of the last ten (10) Plan Years"),
   `consecutive`, `divisor` (with a terminator, so "by five (5)
   consecutive" never matches as a divisor), `exclusions`,
   `lessThanPeriodRule` (parenthetical years), `partialYearRule`
   ("partial Plan Year ... annualized"). Rules §D; DBAB ch03.
7. **QPSA percent inferred from the QJSA.** Root cause: the old rule
   wrote "QPSA for spouse; 50% accrued benefit" for every QPSA
   sentence — the 50% was the QJSA survivor percent (St. Rose
   §2.1(e); Blond §1.48), not a QPSA percent; neither plan states a
   QPSA percent. Fix: `parseQpsa` / `qpsaValue` read a percent only
   when stated for the QPSA itself; otherwise `% not stated in plan`
   with `percent: null, percentStated: false`. A lump-sum *death*
   benefit reads only as a pre-retirement death benefit, never as a
   spouse's election to take the QPSA as a lump sum, and is suppressed
   when a QPSA sentence exists (the block rule reads them together).
   Rules §J; DBAB ch21 Q 21:62 (QJSA), Q 21:83 (QPSA).
8. **Employee contributions conflated.** Root cause: one "EEC"
   reading for three different provisions. Fix:
   `parseEmployeeContributions` — `kind: 'mandatory'|'voluntary'`,
   rate, `discontinued`, `discontinuedDate` (ISO), `remainsAtDopt`,
   `neverRequired`, `refund`, `interest`; "Mandatory/Voluntary
   Participant Contributions" spellings; employer-contribution
   sentences never read as EEC; a discontinuance-only sentence is a
   modifier folded into the rated candidate (assembly post-pass), not
   a rival value. Rules §§M/N; DBAB ch11.

### Value normalization

Numbers as numbers, dates as ISO, percentages as numbers, fractions
as `{numerator, denominator}`. A missing factor blocks and names the
factor (`exceptions: ['factor missing: discontinuedDate']`, `['percent
not stated']`) — never filled silently. Inferred values are flagged
in `note` + `audit` (`inferred from D1 §x sN`); only the deferred-
vested age inference and the start-date inference exist, and the age
comes only from the plan's own NRA when exactly one age is evidenced.

### Honest limitations

- The sentence splitter does not split at `$3,500.5.5` (digit after a
  period, no space); Franken-sentences can merge a cash-out sentence
  with the next heading. The QPSA lump-sum guards handle the known
  case; do not rely on the splitter.
- `sectionBlock`'s block-ending regex is case-sensitive by design;
  bare `1.10` / `4.02` headings are often not recognised as headings,
  so sentence sections stay `Art I` / `Art 2` and block-candidate
  pages come from `sectionBlock.lastIndex` + `pageAtOffset`.
- A section restated later in the document (two §5.1s) is a conflict,
  not a tiered formula: `sectionBlocks` parses every matching block
  and the block rule declines when restatements disagree, so the
  sentence rules surface the conflict as ambiguous. Inside one block,
  two tiers that differ only in percent (same compensation basis and
  service period, no distinguishing qualifier) also decline as a
  conflict.
- Blond page numbers are stream-order estimates (page tree hidden in
  compressed object streams). St. Rose page numbers come from the
  file-order scan — the file has 71 /Type /Page objects but no
  /Type /Pages node, so the tree cannot be walked — and are labelled
  `pageNumbering: 'scan'`, verified false (v0.10.0, defect 5, gap B:
  the v0.9.0 note here called them "real object numbers", which was
  the same mislabelling). The numbers are unchanged; only the label
  is honest now.
- A missing value is safer than an incorrect value: when the source is
  insufficient the provision reads missing or ambiguous, never guessed.

### Recall (verified 2026-11-15, node harness on src files directly)

St. Rose 39 present / 15 N/A / 7 missing / 0 ambiguous; Blond 41 / 19
/ 1 / 0 — unchanged from the v0.7.1 baseline.

## v0.8.0 — citation-text fix + parser generalizations (2026-11-15)

### Citation text from block rules

Eight present provisions carried `citation.text = null` (St. Rose:
groupsCovered, earlyReducedAgeService, disabilityEligibility; Blond:
earlyReducedAgeService, deferredVestedEarlyAgeService, benefitService,
topHeavyService, topHeavyAverageCompensation). Two root causes:

1. `cleanText` rejoined `(\d)\s*\.\s*(\d)` across line breaks, gluing
   a sentence-final period to the next line's section number
   ("Section 4.03.\n4.02 Early Retirement" → phantom section
   "4.03.4.02"), so §4.02 sentences carried no usable section. The
   dot rejoin and the date-slash rejoin now apply only to same-line
   spaces (`[ \t]`, not `\s`).
2. Block rules returned `{value, section}` with no `sourceText`, and
   the assembly fallback `sectionSentencesText(section)` missed when
   the hardcoded block section ('4.02') did not equal the sentence
   section ('4.2'). Every block rule now returns `sourceText`
   (verbatim operative text only, capped at 600 chars), and section
   numbers compare numerically per dotted part (`sameSection`: '4.02'
   = '4.2', '20.02' = '20.2').

Verified with `verifyCitations` on the built HTML's own code: `[]` on
both sample plans. Recall unchanged; all present values identical to
the baseline. The only remaining `text = null` is `otherService`
"None" — an explicit-absence reading with no citable text, exempt by
design, never fabricated.

### Parser generalizations (from the actuarial suite, `tests/fixtures/`)

- `parseBenefitFormula` tier regex: optional leading "(" and
  trailing ")" around the percent, and an optional possessive
  (his/her/the) after "of" — reads "one and one-half percent (1.5%)
  of his Average Monthly Compensation". Same allowances in the
  service regex ("multiplied by ... years") and the `accrualFactor`
  20b regex.
- `parseQpsa`: a parenthetical-digit-percent pattern first
  ("(50%) of the Participant's Accrued Benefit"), then the existing
  patterns — applied in both the sentence rule and the QPSA block
  rule (the block rule re-derives the percent per sentence and would
  otherwise overwrite the sentence rule's result).
- `parseAverageCompensation` divisor: number-words extended
  (thirty-six, twenty-four, forty-eight) plus a fallback taking
  parenthetical digits after any number-word ("by thirty-six (36)").

Residual gaps, NOT fixed: a divisor as a number-word with no
parenthetical digits and no listed word is not read; a percent
written only in words with no parenthetical digits is not parsed by
the formula tier regex; eligibility years with parenthetical digits
or a service qualifier ("one (1) Year of Eligibility Service") are
not read by the eligibility years regex (it needs a literal "N
year(s) of service"). A sentence rule and a §4.02 block rule render
the service kind differently for identical wording ("Age 55; 10 yrs
service" vs "Age 55; 10 yrs vesting svc") — both actuarially
correct, kind precision differs by code path.

## v0.9.0 notes (P0-1, P0-3, P0-5, P1-1, E02)

### General number and percent readers (P0-1)

The v0.8.0 residual gaps listed above are closed, generally — no
narrowly tailored patterns:

- `yearsOfServiceValue(text)`: any number (digits, a number-word with
  parenthetical digits, or a number-word alone) + optional "or more" +
  "years of" + any service qualifier (eligibility / participation /
  credited / vesting / benefit). "one (1) Year of Eligibility
  Service" is one year. Word/digit disagreement ("five (6) years")
  returns null — a conflict for the human, never a pick.
- `hoursOfServiceNumber(text)`: digits or words before plural "Hours
  of Service". Singular "one (1) Hour" is excluded — it is a de
  minimis threshold, not the crediting rule.
- `matchPercent(text, context)` / `readPercent(text)`: digits or
  words ("five percent", "one and one-half percent", "one and
  one-quarter percent", "two and three-quarters percent",
  "seventy-five percent"). Digit form wins when present ("fifty
  percent (50%)" reads 50). A phrase `numWord` cannot parse returns
  null — missing/ambiguous, never rounded. `numWord` now parses
  quarters ("one and one-quarter" 1.25, "three-quarters" 0.75) as well
  as halves.
- `parseAverageCompensation`: averaging/selection years and the
  divisor use a shared number-word fragment — "seven consecutive
  Plan Years" and "by eighty-four." read generally. The terminator
  guard still applies: "by five (5) consecutive Plan Years" is an
  averaging period, never a divisor.
- Wording classes are preserved, never collapsed: participation date
  keeps `wordingClass` coincident / nextFollowing /
  coincidentOrNextFollowing ("1st day of month coincident with
  eligibility" vs "next following" vs "coincident with or next
  following"); NRA keeps the later-of alternatives structure. The
  `minimise()` minimiser is untouched — the classes live in the rules.
- Employee contributions: noun form ("Voluntary Contributions by
  Participants") and verb form ("Employees may contribute
  voluntarily") both read; an employer-contribution sentence never
  reads as an employee contribution ("The Employer may contribute
  voluntarily" → missing, not present). Note: "voluntarily" is
  "voluntar" + "ily", not "voluntary" + a suffix — match the stem.
- QPSA block rule: uses the same general percent reader as
  `parseQpsa` (it previously re-derived the percent with digit-only
  patterns and overwrote the sentence rule's word-only percent).
- Vesting service: a benefit-eligibility sentence ("completed ten
  Years of Vesting Service shall be eligible for an Early Retirement
  Pension") states a threshold for that pension, not what counts as
  a year of service — refused, so it cannot rival the §1.61
  definition and make the field ambiguous (f11).

### Early unreduced (E02)

"unreduced" contains "reduced", so the old `/reduced/` guard in the
item-8 rule rejected every unreduced sentence before the rule could
fire. `hasReductionWord(text)` strips the unreduced-meaning phrases
("unreduced", "without reduction", "no reduction", "not reduced",
"subsidized") before testing for "reduced" / "reduction". Item 8
fires on any unreduced phrasing; item 9 (early reduced) refuses
unreduced sentences as well as reduction-amount sentences; the item-6
NRA guard uses the same helper. The `earlyRetirementAdjustment`
block rule still fires on "unreduced" sentences by design — it reads
them as no-reduction segments.

### N/A basis (P0-3)

No provision found does not imply not applicable. `naBasis` on the
answer: `{ kind: 'explicit' | 'documentSearch', text, section,
documentTypeEstablished }`. Explicit = the quoted sentence (kept
with section and citation). DocumentSearch = a full-document search
naming the terms searched, none found. Document-level N/A
(`docNa`) fires only when (a) the document type is a full plan
document / restatement / adoption agreement / prototype plan
document — amendment silence is never N/A, and a search whose
document type is not established is recorded but NOT sufficient
(`normalized: null`, `operativeText: null`, so reconciliation
downgrades it); and (b) no related term appears anywhere
("after-tax" blocks a voluntary-EEC N/A; any "lump sum" blocks a
consensual-lump-sum N/A; "transfer*" blocks a transfer N/A; and so
on per field). `hasDocumentedNaBasis(answer)` (in `scrape.js`,
`types.ts`, `ordering.js`): `naBasis` present is authoritative
(explicit + text, or documentSearch + established); legacy answers
without `naBasis` count on quoted text / affirmativeEvidence / note.
A bare audit line alone never counts. The pipeline's
`buildRecord` must carry `naBasis` for the gate to see an
unestablished search — see the v0.9.0 report. The final-publication
gate uses Worker 2's `resolveNaBasis`, which prefers
`R5Ordering.hasDocumentedNaBasis` when present; note Worker 2's
fallback counts a demo-style audit absence statement as a basis and
this helper does not — the coordinator decides which governs the
gate. Fixture N/A counts (documentType passed): 356 at v0.8.0 →
301 at v0.9.0; the removed 55 are amendment silence (f08/f09/f18)
and one related-term guard (f15).

### Original-plan effective date (P0-5, schema v1.5.0)

`planMetadata.originalPlanEffectiveDate` (+
`originalPlanEffectiveDateSource`) is the only source for the
shell's "Effective Date of Original Plan" row. It is NEVER filled
from `documentColumns[0].effectiveDate`; null means unknown and the
row is left blank. When the value equals D1's date because D1 IS
the original plan, the source note must record that establishment
explicitly. `flexImport.js` maps the field (synonyms
"originalplaneffectivedate", "effectivedateoforiginalplan",
"dateoforiginalplan"). `generate.ts:347` still uses D1's date for
the same paragraph — not this worker's file; the coordinator must
fix it or the DOCX will show D1's date through that path.

### Document ordering (P1-1, `ordering.js`)

`orderDocuments(columns, opts)` — pure, returns `{ ordered,
needsConfirmation, reasons, excluded, footnoteDocuments }`.
Governing documents sort by effective date, oldest first; the first
column must be the oldest applicable full plan document. Never
silently sorts: an unknown or conflicting effective date keeps
input order with `needsConfirmation`. Nothing is silently dropped:
non-governing documents and historical documents that affect no
separated vested employee or majority owner are listed in
`excluded` with reasons; minor amendments in `footnoteDocuments`.
Historical = provisions superseded before the five-year window
(earlier of BPD/DOPT, from `opts.bpd`/`opts.dopt`); unknown
relevance keeps the document provisionally with confirmation.
Duplicate effective dates break by adoption date when both are
known and distinct, else confirmation. `R5Ordering` also exposes
`hasDocumentedNaBasis` for Worker 2's `resolveNaBasis`. Worker 2's
`resolveOrdering` (`pipeline.js`) prefers `R5Ordering.orderDocuments`
and passes `excluded` / `footnoteDocuments` through; the fallback
returns them as `[]`. The HTML `runScraper` passes the column's
`documentType` to the scraper, and the actuarial harness passes the
fixture's `documentType` — every document-search N/A is therefore
measured with its type established, as the app does.

### Residual gaps (v0.9.0)

- A percent phrase `numWord` cannot parse still returns missing /
  ambiguous (by design, never a rounded guess).
- "After-tax contributions by Participants" reads as missing for
  human review, not as voluntary EEC — the sentence does not say
  "voluntary", and the parser does not infer it.
- `otherService` returning present `'None'` from absence is the
  same absence-as-evidence pattern as the old `docNa`, but returns
  present rather than notApplicable — out of scope for P0-3, noted
  open.

### Sample-plan recall, v0.9.0 integration (39/15/7/0, 41/19/1/0 — baseline restored)

Worker 2 measured St. Rose 38/8/14/1 and Blond 40/15/5/1 against
the v0.8.0 baseline 39/15/7/0 and 41/19/1/0. The hypothesis that
the N/A→missing shift came from P0-3 (`documentType` not passed)
was WRONG: counts are identical with and without `documentType`
— the app passes it via `runScraper`, and the recall harnesses
now pass it the same way (`verify_template_fill.cjs`,
`verify_missing_items.cjs`, `verify_actuarial.cjs` from the
fixture's `documentType`). The real cause was Worker 1's P0-3
related-term guards in `docNa`, which matched bare word stems
anywhere in the document, including unrelated contexts. v0.8.0
had NO related-term guards. Per-item flips, and what each stray
match was:

- St. Rose `coveredCompensationIntegrated`: "integration" in Form
  5300 Q14 ("is this plan integrated with social security…?") — a
  question on an appended IRS form.
- St. Rose `supplementalEligibility/Amount/Duration`: "supplemental
  application form for approval (Form 5300)" — an IRS form title.
- St. Rose `voluntaryEEC`: "voluntary or involuntary" in the
  anti-alienation clause; also Form 5300 Q13 ("does the plan allow
  voluntary deductible employee contributions?") — a question.
- St. Rose `consensualLumpSum`: "lump sum payable under the plan"
  in the actuarial-equivalence definition §2(b) — v0.8.0
  documented that lump-sum mentions do NOT block this N/A.
- St. Rose `majorityOwners`: "reaching majority" — the age of
  majority.
- Blond `coveredCompensationIntegrated`: "non-integrated employer
  contribution rate" (leased-employee definition, about another
  plan) and controlled-group sentences ("more than one qualified
  retirement plan that is integrated with social security", "in
  each such integrated plan") — about other plans in the group,
  not this plan's formula.
- Blond `suspensionOfBenefits`: "re-employment commencement date"
  (§1.51 definition) matched `\bre-employ\w*\b`; no "suspend"
  occurs in Blond at all. Also "suspension of benefits under Code
  section 411(a)(3)(B)" — a Code cross-reference, not a plan
  provision.
- Blond `consensualLumpSum`: "single lump sum payment under the
  automatic cash-out provisions of §6.04" (automatic cash-out,
  not participant-elected) and a BENEFICIARY's election ("a
  beneficiary or surviving spouse may elect to receive his
  benefits as a single lump sum payment" — a death-benefit form).
- Blond `majorityOwners`: "age of majority" again.
- Blond `earlyUnreducedAgeService`: "no reduction in vested
  benefits" (§20.06 top-heavy) — a vesting protection, not an
  unreduced early retirement benefit; surfaced only after the
  related terms moved to statements-only text, where a line join
  turns "no\nreduction" into "no reduction".

The general fixes (all in `scrape.js`, all pinned by regression
tests in `scrape.test.ts`, "recall regressions on the sample
plans"):

- A related term blocks N/A only when it NAMES THE PROVISION
  itself — a provision phrase (two or more content words), never
  a bare stem. Each guard is a provision phrase: "covered
  compensation" / "this/the plan is integrated" / "the integrated
  benefit/formula/plan"; "supplemental benefit" / "QSUPP";
  "voluntary … contribution" / "after-tax" / "participant
  contribution"; "lump sum option/election" or a PARTICIPANT's
  election of a lump sum (a capped lump sum — "no lump sum in
  excess of $5,000" — also blocks: lump sums the plan pays);
  "majority owner/shareholder/stockholder"; "suspension of
  benefits/pension/payments" except a Code cross-reference
  ("under Code/IRC"); "no/without reduction" or "subsidized"
  only with "early" / "retire…" within 50 characters.
- Related terms are tested against STATEMENTS only, never
  questions: a question asks whether a provision exists, it
  never states one. A sentence ending in "?" (allowing a stray
  "." after it, "? .", in OCR text) is a question. The exact-name
  trigger still runs on the full text, so a question naming the
  provision exactly still yields missing for the human.
- `yearsOfServiceValue(text, qualifier)`: with a qualifier the
  number must attach to THAT kind of service — the vesting rule
  passes `'vesting'`, so "fifteen (15) Years of Credited Service"
  in Blond §4.02 is never read as vesting years.
- The vesting-service years reading must come from a
  definition/crediting sentence ("shall mean", "credited with",
  "measured") — never from a threshold a participant must
  satisfy or had: the §4.02 eligibility list (two or more
  "completed … years of … service" thresholds in one sentence is
  a list, refused outright) and the §7.02(d) grandfather clause
  ("had at least ten (10) Years of Vesting Service") are
  thresholds, not the crediting rule. Hours thresholds agree with
  the definition by construction (the same 1,000-hour standard),
  so only the years branch needs this guard.
- Deferred-vested rules refuse sentences conditioned on top-heavy
  status — a conditional variant is not the general provision
  (St. Rose §6.2(c) top-heavy 2-year rule vs the general 5-year
  rule); the inference post-pass refuses them too.
- Explicit removal (E02): `explicitRemovalField` + `EXPLICIT_REMOVAL`
  table — "provides no / does not provide / shall not provide /
  no … is provided" for a provision phrase records an explicit
  N/A with the sentence as basis; the LONGEST matching phrase
  wins across the table, so "provides no unreduced Early
  Retirement Pension" removes only the unreduced benefit; a cap
  ("in excess of / greater than / more than") and an exception
  ("except / other than / unless") are not removals. Fixture
  `f21-explicit-removal` + unit tests.
