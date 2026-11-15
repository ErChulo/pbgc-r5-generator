# Actuarial test fixtures — R5 Generator v0.10.0

Twenty-five fictional defined-benefit plan documents, each a plain-text
`.txt` file plus a hand-written `.expected.json` next to it.

**Rule that makes this suite independent: expected answers are
written BY HAND from the fixture text. Never generate them with the
extraction algorithm.** The harness
(`scripts/verify_actuarial.cjs`) runs the built HTML's own code
(`R5Scrape.scrapePlanText` + `R5.classifyDocumentDates`) against
every fixture and measures precision and recall separately,
reporting false positives, false negatives, and abstentions.
Missing/ambiguous counts as **abstention, never as a wrong
answer** — a missing value is safer than an incorrect value.

## The plan

All fixtures use one fictional plan, the "Harborview Manufacturing
Pension Plan", so a value carried from one fixture to another is a
copy error, not a coincidence. Amendments are named "Amendment No. 1
/ 2 to the Harborview Manufacturing Pension Plan".

## Fixtures

| File | What it tests |
| --- | --- |
| f01-normal-65 | Baseline: NRA 65, 1.5% formula, 5-yr cliff, highest 5 / 60, 6% employer contribution, QJSA 50% |
| f02-normal-67 | Adversarial: NRA **67** vs the 65 in f01 — the scraper must not read 65 |
| f03-early-180 | Early reduction **1/180** per month, 10-yr service |
| f04-early-120 | Early reduction **1/120** per month — must never be confused with 1/180 |
| f05-employer-vs-employee | Employer 8% contribution + "No voluntary contributions by Participants are permitted" — employer money must never read as employee contributions |
| f06-qjsa-qpsa | QJSA 75% vs QPSA **50%** — the percents must never be swapped |
| f07-adoption-vs-effective | Adoption 2011-03-15 vs effective 2011-01-01, plus a bare board-meeting date that must stay unlabelled |
| f08-amendment-silence | Formula amended to 1.25%, nothing about termination — `dates.termination` must stay null |
| f09-amendment-termination | Express termination, terminated effective 2021-12-31 |
| f10-paraphrase-same | Identical provisions in different words (same 1.5% formula + 5-yr cliff, restructured sentence) |
| f11-similar-words-different | Different provisions in similar words (NRA 65 vs early 55; vesting 1,000 hrs vs benefit 2,000 hrs) |
| f12-graded-vesting-prose | Graded vesting as prose (20% at 3 yrs … 100% at 7 yrs) |
| f13-average-comp-3 | Average comp, highest 3 yrs / 36 |
| f14-top-heavy | Top-heavy minimum + 2-yr cliff vesting + lump sum with spousal consent |
| f15-disability-freeze | Disability benefit + accruals frozen 2006-08-01 |
| f16-eligibility-wording | Eligibility with parenthetical digits + service qualifier ("one (1) Year of Eligibility Service", age 21, 1,000 hrs); participation "coincident with" only; NRA later-of |
| f17-employer-voluntary-word-percent | Employer may contribute voluntarily (never an EEC) + employees may contribute voluntarily at five percent (word percent) + formula "two percent" |
| f18-amendment-silence-na | Amendment changing the formula to 1.25% ("one and one-quarter percent"), silent on cash balance and voluntary EEC — silence is never N/A |
| f19-word-only-percents | Word-only percents: formula "two percent", QPSA "fifty percent", average comp highest 7 yrs / 84 ("eighty-four") |
| f20-early-unreduced | Early retirement unreduced at age 60 + 30 yrs service — "unreduced" must not read as "reduced" (E02) |
| f21-explicit-removal | Explicit removal sentence turns an early-unreduced provision N/A (E02 D2) |
| f22-nra-participation-commencement | NRA "age 65 or 5th anniversary of participation, if later" — anniversary-basis reader, compound ordinals; participation "1st day of month coincident with eligibility" (defect 1) |
| f23-eligibility-or | Eligibility "age 21 OR 1 yr service" — AND/OR connectors preserved, structured materialConditions (defect 2) |
| f24-eec-negation | General EEC negation: "No voluntary contributions by Participants are permitted" + employer voluntary contributions — actor + negation, never read as employee contributions (defect 3) |
| f25-na-completeness | Document-search N/A gate: the N/A stands at reconcile but the final gate refuses it until the source document is confirmed read in full (`naGate` list in the expected file; defect 4) |

## Expected-file format

Each `.expected.json` has:
- `present`: `{field: value}` — values in the scraper's documented
  output style (as seen on the St. Rose / Blond sample plans), STE
  100 minimal strings. Value comparison normalizes **wording only**,
  never numbers (month→mo, year→yr, percent→%, ×→x, and so on — see
  the harness). Numbers, percents, ages, and fractions are never
  normalized equal.
- `absent`: `[field]` — fields that must NOT be present (e.g.
  `mandatoryEECContributions` in f05, `dates.termination` in f08).
- `dates`: `{role: "YYYY-MM-DD" | null}` — the document-date
  classifier's expected result per role.

## What a failure means

- **False positive**: the scraper returned a wrong value or a
  hallucinated one. Fix the scraper.
- **Abstention**: the scraper returned missing/ambiguous for an
  expected-present field. If the fixture text evidences the field
  and the text is in a documented drafting pattern, fix the
  scraper; if the text is outside every documented pattern, say so
  and record it as a residual gap — do not weaken the expectation
  to match the scraper.
- **Do not conceal a failed test by changing an expected answer.**
  An expected answer changes only when the fixture text itself
  changed or the original expectation was not what the text says.
  Either way, say so in the commit/release note.

## Result at v0.8.0

**ALL GREEN — 59 TP / 0 FP / 0 abstentions; precision 1.000,
recall 1.000; dates 34/34; citation text on true positives 59/59.**

## Result at v0.9.0

**ALL GREEN — 70 TP / 0 FP / 0 abstentions; precision 1.000,
recall 1.000; dates 44/44; citation text on true positives 70/70.**
Measured with `scripts/verify_actuarial.cjs` on a scratch build of the
v0.9.0 sources (built outside the repo; the in-repo HTML is still
v0.8.0 until the coordinator rebuilds). N/A counts on the fixtures
(with documentType passed, as the app will): 356 at v0.8.0 → 301 at
v0.9.0 — the 55 removed are amendment silence (f08/f09/f18: 18 each,
now missing, never N/A) and one related-term guard (f15, early
unreduced). Present counts 123 → 132.

## Result at v0.10.0

**ALL GREEN — 98 TP / 0 FP / 0 abstentions; precision 1.000,
recall 1.000; dates 55/55; citation text on true positives 98/98.**
25 fixtures (21 baseline + f22–f25). Measured with
`scripts/verify_actuarial.cjs` on the rebuilt v0.10.0 HTML.

## Result at v0.11.0

**ALL GREEN — 103 TP / 0 FP / 0 abstentions; precision 1.000,
recall 1.000; dates 57/57; citation text on true positives 103/103.**
26 fixtures (25 baseline + f26-eligibility-hours: bare "1,000 hours",
word forms, "fifteen hundred hours", "1,000 or more hours"). The new
fixture adds 5 expected present fields (eligibility age 21, 1 yr
service, 1,000 hrs; accrual factor; formula; NRA service;
participation date); a sentence whose numbers
disagree now reads ambiguous (0 abstentions — the harness scores an
ambiguous answer as an abstention only when a present value was
expected, and f26 expects none). Measured with
`scripts/verify_actuarial.cjs` on the rebuilt v0.11.0 HTML.
