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
- "based on the UP-1984 Mortality Table, set back two (2) years,
  with 8% interest. For purposes of determining any lump sum …
  the rates which would be used by the Pension Benefit Guaranty
  Corporation" — S1 §2(b). STE: "Actuarial equiv.; UP-1984, 8%".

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

### Freeze / termination (item 60)
- Blond: "The Accrued Benefit shall be frozen effective August 1,
  2006 and shall not increase thereafter" — S2 §1.01. STE:
  "Accruals frozen 2006-08-01".
- DB ch. 26/27: "plan freeze", "hard freeze", "termination date …
  established by resolution of the plan sponsor's board".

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

### Still missing after the fix (honest list)

| Item | St. Rose | Blond |
|---|---|---|
| 1 Adoption date | missing — no signature/execution date in the document (tail is IRS determination-letter text) | missing — blank date line next to the officer's signature |
| 22 Compensation used | missing — no "Compensation shall mean" definition in §2 (only Average Monthly Compensation is defined) | present ("415 comp; max $200,000/yr", §19.01) |
| 39 Late retirement adjustment | missing — no actuarial-increase / postponed-retirement sentence in the document | present ("Actuarial increase per mo deferral after 65", §5.03) |
| 48–50 Mandatory EEC | missing — "mandatory" occurs once, in a Form 5300 question, not a provision | N/A ("No contributions are required", §9.01) |
| 53 Top-heavy minimum applies to key | missing — "Non-Key" does not appear in §6.2; §6.2(b) states the minimum for "a Participant" without restricting it | present ("Non-key only", §20.03) |

## What the scraper does NOT do
- It reads .docx/.pdf text only through the app's extractor (v0.4.0);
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
