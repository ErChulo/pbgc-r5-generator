# R5 Plan Summary — Scraper Prompt

Use this prompt with an LLM of your choice. Attach the plan document(s)
— plan document, amendments, restatements — together with this prompt.
The LLM must return **only** the JSON payload described below. That JSON
is a *proposal*: it is fed back into the R5 Generator app, validated
against `schema/r5.schema.json`, reviewed by a human, and only approved
JSON is used to fill the Plan Summary Word document. The LLM never
calculates a rate, never fills the Word document, and never decides an
ambiguous provision on its own.

## Your task

You are extracting the provisions of a PBGC terminated defined-benefit
pension plan for its R5 Plan Summary. Read every attached plan document,
amendment, and restatement. Answer the 61 questions below **once per
document** — each document gets its own 61 answers, each with its own
citation from that document — and return the answers as JSON matching
the schema in `schema/r5.schema.json` (also summarised in "Output
format" below). Values follow ASD STE 100 minimal style — see the Rules
below.

## Rules (from plan-summary-rules.txt, 08/03/2023)

- Document all provisions in effect at some time during the **last 5
  years before the earlier of BPD (bankruptcy filing date) and DOPT
  (date of plan termination)**. Earlier provisions only if they affect a
  separated vested employee or a majority owner in the DOPT population.
- First document column = the oldest (by effective date) full plan
  document with provisions in effect at least five years before the
  earlier of BPD / DOPT. Subsequent columns = amendments with
  significant changes (minor changes go in footnotes) and full
  restatements, summarised. For prototype / pre-approved plans, cite
  both the master document and the Adoption Agreement.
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
- **One answer per document, not one per provision.** Every provision
  field holds an ARRAY of answers, one per document, in the same order
  as `documentColumns` (index 0 = D1, the oldest document). A provision
  an amendment changed gets a new answer in that document's slot, with
  that document's own citation; a provision an amendment left alone
  gets the same value again in that document's slot, with that
  document's own citation — the app writes just the word "same" for it.
  Do NOT merge documents into one answer, and do NOT mark a provision
  ambiguous because two documents differ: cross-document differences
  are changes, not ambiguity. Ambiguity is only within one document
  (two conflicting readings in the same document).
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
- If you cannot find a provision in a document at all, set status
  `missing` and `value` to `null` for that document's slot.
- Dates are ISO format `YYYY-MM-DD`. Case number is text, with leading
  zeros preserved (never a number).
- **PBGC rates are NOT yours to type.** The PBGC lump-sum and annuity
  rates in the header are Calculated using BCV add-in functions. Leave
  `pbgcLumpSumImmediateRate`, `pbgcLumpSumDeferralRate`,
  `pbgcAnnuityRate`, `pbgcLumpSumSegments`, and `pbgcAnnuitySchedule`
  as `null` unless the document itself states a rate, in which case
  record it and say so in `audit`. Never invent a rate.
- **Do not guess.** A missing, ambiguous, or N/A answer is a correct
  answer. A guessed value is an error.

## The 61 questions (field name in brackets)

1) Adoption Date of the document? [adoptionDate]
2) Plan Anniversary? [planAnniversary]
3) Groups of employees covered? [groupsCovered]
4) Participation eligibility requirements? [eligibilityRequirements]
5) Participation date after attainment of eligibility? [participationDate]
6) Age/Service for normal retirement? [normalRetirementAgeService]
7) Start Date for normal retirement? [normalRetirementStartDate]
8) Age/Service for Early Unreduced retirement? [earlyUnreducedAgeService]
9) Age/Service for Early Reduced retirement? [earlyReducedAgeService]
10) Start Date for early retirement? [earlyRetirementStartDate]
11) Deferred vested (not eligible to retire at DOPT): Age/Service for normal retirement? [deferredVestedNormalAgeService]
12) Deferred vested: Age/Service for early retirement? [deferredVestedEarlyAgeService]
13) Retirement eligibility for late retirement? [lateRetirement]
14) Eligibility requirement for disability? [disabilityEligibility]
15) How the plan defines Eligibility/Participation service? [eligibilityParticipationService]
16) How the plan defines vesting service? [vestingService]
17) How the plan defines benefit service? [benefitService]
18) Any other type of service besides eligibility/participation, vesting, and benefit service? [otherService]
19) Accrued benefit formula? [accruedBenefitFormula]
20) Accrual factor in the formula? [accrualFactor]
21) Short service factor in the formula? [shortServiceFactor]
22) What compensation is used in the formula? [compensationUsed]
23) How the plan defines average compensation? [averageCompensation]
24) Covered Compensation for Integrated Plans? [coveredCompensationIntegrated]
25) Primary Insurance Amount (PIA) Offset? [piaOffset]
26) Cash-Balance plan: Initial Account Balance? [cashBalanceInitialBalance]
27) Cash-Balance plan: Benefit Credit? [cashBalanceBenefitCredit]
28) Cash-Balance plan: Interest Credit? [cashBalanceInterestCredit]
29) Cash-Balance plan: Timing of Interest Credit? [cashBalanceInterestTiming]
30) Cash-Balance plan: Annuity Conversion Factor? [cashBalanceAnnuityConversionFactor]
31) Cash-Balance plan: Annuity Conversion Method? [cashBalanceAnnuityConversionMethod]
32) Supplemental Benefits: eligibility? [supplementalEligibility]
33) Supplemental Benefits: amount? [supplementalAmount]
34) Supplemental Benefits: duration? [supplementalDuration]
35) Normal Single Form of benefit? [normalSingleForm]
36) Normal Married Form of benefit? [normalMarriedForm]
37) Basis for Form Conversion Factors? [formConversionBasis]
38) How the plan calculates the Early Retirement Adjustment? [earlyRetirementAdjustment]
39) How the plan calculates the Late Retirement Adjustment? [lateRetirementAdjustment]
40) Suspension of Benefit Provisions, if any? [suspensionOfBenefits]
41) Disability Benefit Provisions, if any? [disabilityBenefit]
42) Pre-Retirement Death Benefits, if any? [preRetirementDeathBenefit]
43) Post-Retirement Death Benefits, if any? [postRetirementDeathBenefit]
44) Vesting Schedule for Deferred Participants? [vestingScheduleDeferred]
45) Cash-out Provisions for Deferred Participants? [cashOutDeferred]
46) One-Year Break In Service for Deferred Participants? [oneYearBreakInService]
47) Transfer Provisions? [transferProvisions]
48) Mandatory Employee Contributions (EEC): Contributions? [mandatoryEECContributions]
49) Mandatory EEC: Interest? [mandatoryEECInterest]
50) Mandatory EEC: provisions if EEC Withdrawn? [mandatoryEECWithdrawn]
51) Voluntary Provisions, if any? [voluntaryEEC]
52) Was the plan Top-Heavy? [topHeavy]
53) Top-Heavy Minimum Benefit applies to key employees in addition to non-key employees? [topHeavyMinimumAppliesToKey]
54) How the plan defines Top-Heavy Service? [topHeavyService]
55) How the plan defines Top-Heavy Average Compensation? [topHeavyAverageCompensation]
56) How the plan defines Top-Heavy Minimum Benefit Formula? [topHeavyMinimumFormula]
57) How the plan defines Top-Heavy Vesting? [topHeavyVesting]
58) How the plan defines Default Actuarial Equivalence? [defaultActuarialEquivalence]
59) How the plan defines Consensual Lump Sum Provisions? [consensualLumpSum]
60) Any Additional Provisions of Note? [additionalProvisions]
61) Names Of Majority Owners, if any? [majorityOwners]

## Output format

Return **only** valid JSON, no markdown fences, no commentary, no
explanation. The JSON must have exactly these top-level keys:

```json
{
  "planMetadata": {
    "planName": "string",
    "planNumber": "string or null",
    "caseNumber": "string (text, leading zeros preserved)",
    "caseProcessingSection": "string or null",
    "actuary": "string or null",
    "auditor": "string or null",
    "employerStatus": "string or null",
    "successorPlan": "string or null",
    "planAssets": "number or null",
    "sparr": "number or null",
    "fundingStatus": "Insufficient | GB Sufficient | Sufficient for all BLs | null"
  },
  "coverPage": {
    "dopt": "YYYY-MM-DD",
    "dotr": "YYYY-MM-DD or null",
    "nodDate": "YYYY-MM-DD or null",
    "noitDate": "YYYY-MM-DD or null",
    "bpd": "YYYY-MM-DD or null",
    "dobf": "YYYY-MM-DD or null",
    "facilityClosingDate": "YYYY-MM-DD or null",
    "pbgcLumpSumImmediateRate": null,
    "pbgcLumpSumDeferralRate": null,
    "pbgcAnnuityRate": null,
    "pbgcLumpSumSegments": null,
    "pbgcAnnuitySchedule": null
  },
  "documentColumns": [
    {
      "documentName": "string",
      "documentType": "full plan document | amendment | restatement | SPD | AVR | CBA | minutes | adoption agreement | prototype plan document | other",
      "effectiveDate": "YYYY-MM-DD",
      "adoptionDate": "YYYY-MM-DD",
      "phaseInPercent": "number or null",
      "imageViewerDocumentNumbers": ["string"]
    }
  ],
  "provisions": {
    "<field name from the 61 questions above>": [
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

Every one of the 61 provision fields must be present in `provisions`,
and every field must be an **array with one answer per document**, in
the same order as `documentColumns` (first entry = D1, second = D2,
and so on). If a provision is unchanged by a later document, repeat
the same value in that document's slot with that document's own
citation — do not leave the slot out, and do not write "same" yourself;
the app writes "same" when the values match. A single answer object
(instead of an array) is still accepted as the old form and is read as
the D1 answer only.
`documentColumns` is ordered oldest first by effective date. If there
are more than three documents, list them all — the app places documents
4–6 in a repeated provisions block underneath the first three, then
7–9, and so on; you do not need to group them.

## Workflow reminder (for the human, not the LLM)

1. Download this prompt from the R5 Generator app.
2. Feed the plan document(s) + this prompt to your LLM.
3. Take the JSON the LLM returns and upload / paste it back into the
   R5 Generator app.
4. The app validates the JSON against the schema, flags missing /
   ambiguous / uncited items, and you review and approve each one.
5. Only approved JSON generates the filled R5 Word document.
