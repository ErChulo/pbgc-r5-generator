// Tests for the deterministic scraper (scrape.js).
// The test plan text is INVENTED (Riverbend, synthetic) but written in
// the phrasing of real plan documents (see docs/SCRAPER_PATTERNS.md):
// St. Rose 1985 and Blond 2006 wording, and the DB Answer Book.
// No real plan identity is in this file.
import { describe, it, expect } from 'vitest';
import nlp from 'compromise';
import { scrapePlanText, minimise, parseDate, vestingTableValue, vestingTablesIn } from './scrape.js';

const DOC_NAME = 'Riverbend Manufacturing Pension Plan (full plan document)';

const SYNTHETIC_PLAN_TEXT = `
Amended and Restated Effective January 1, 2011. Adopted on December 15, 2010.
Section 1.2 Plan Year. The Plan Year begins January 1.
Section 2.1 Groups Covered. All hourly employees of the Employer are eligible to participate under the Plan, excluding union employees covered by a separate plan.
Section 2.2 Eligibility. All non-contract employees who have attained age 21 and who have completed one year of service with at least 1,000 Hours of Service are eligible to participate under the Plan.
Section 2.3 Participation Date. An employee shall become a Participant on the first day of the month coincident with or next following the date he satisfies the eligibility requirements.
Section 3.1 Normal Retirement. A Participant shall be eligible for a Pension after his Normal Retirement Date. A Participant's Normal Retirement Age is age 65, and a Participant must have completed 5 years of service to retire at Normal Retirement Age.
Section 3.1 Normal Retirement. Payment of a Pension shall commence as of the first day of the month coinciding with or next following the Normal Retirement Date.
Section 3.2 Early Retirement. A Participant shall be eligible for Early Retirement if his employment is terminated on or after his fifty-fifth (55) birthday and after he has completed ten (10) or more years of Service.
Section 3.2 Early Retirement. If payment of a Pension commences prior to the Participant's Normal Retirement Date, the amount of the Pension shall be reduced by one-fifteenth (1/15) for each of the first five (5) years and one-thirtieth (1/30) for each of the next five (5) years that the commencement date precedes the Participant's sixty-fifth (65) birthday.
Section 3.3 Deferred Vested. A Participant whose employment is terminated before death or Retirement shall be eligible for a Deferred Vested Pension at age 65.
Section 3.4 Late Retirement. A Participant who retires after his Normal Retirement Date shall continue to accrue benefits until actual retirement.
Section 3.5 Disability. A Participant shall be eligible for a Disability Pension if his employment is terminated by reason of Disability after he has completed ten (10) or more years of Service and he becomes entitled to receive a Social Security Disability Benefit.
Section 4.1 Eligibility Service. An employee shall be credited with a year of service for a computation period during which the employee earns at least 1,000 hours of service.
Section 4.2 Vesting Service. Vesting Service shall be credited on the same basis as Eligibility Service: 1,000 hours of service in a 12-month computation period.
Section 4.3 Benefit Service. Benefit Service means years and fractions of years of service as a Participant.
Section 4.4 Other Service. No other type of service is defined under the Plan.
Section 5.1 Normal Retirement Pension. The Pension shall be equal to 1.5 percent of Average Monthly Compensation multiplied by years of Service, up to 30 years.
Section 5.1 Accrual Factor. The Accrual Factor is 1.5 percent per year of Benefit Service.
Section 5.2 Short Service Factor. The Accrued Benefit of a Participant with fewer than 10 years of Service shall be reduced by multiplying the Accrued Benefit by years of Service divided by 10.
Section 5.3 Compensation. Compensation Used means base pay, excluding overtime, bonuses, and commissions.
Section 5.3 Average Compensation. Average Monthly Compensation means the result obtained by dividing the total Compensation of a Participant during any five (5) consecutive Plan Years in which Compensation was highest by sixty (60).
Section 5.4 Cash Balance. The Plan is not a Cash Balance Plan. There is no Cash Balance Account under the Plan.
Section 5.5 Supplemental Benefits. The Plan provides no Supplemental Benefits.
Section 6.1 Normal Single Form. The Normal Single Form of benefit is a single life annuity payable monthly for the life of the Participant.
Section 6.2 Normal Married Form. The Normal Married Form of benefit is a Qualified Joint and Survivor Annuity with a survivor annuity for the life of the spouse equal to 50 percent of the Participant's annuity.
Section 7.1 Actuarial Equivalence. Actuarial Equivalent means equality in value of the aggregate amounts expected to be received under different forms of payment, based on the UP-1984 Mortality Table, set back two (2) years, with 8 percent interest.
Section 8.2 Late Retirement Adjustment. A Participant who retires after Normal Retirement Date shall receive a Pension that is the Actuarial Equivalent of the Pension that would have been payable at Normal Retirement Date.
Section 8.3 Suspension of Benefits. Benefits are suspended during re-employment of 40 or more hours per month, with notice as required by the Plan.
Section 9.1 Disability Benefit. A Participant who becomes disabled shall receive his Accrued Benefit, unreduced, commencing on the first day of the month following Disability.
Section 10.1 Pre-Retirement Death Benefit. The surviving spouse of a Participant who dies before retirement shall receive a Qualified Pre-retirement Survivor Annuity equal to 50 percent of the Participant's Accrued Benefit.
Section 10.2 Post-Retirement Death Benefit. If a Participant dies after the commencement of payment of benefits, his Beneficiary shall receive any survivor benefit provided under the method of benefit payment elected by the Participant.
Section 11.1 Vesting Schedule. The Vested Percentage, based on completed years of Service to the date of termination, is determined from the following schedule:
Less than 4 0%
4 40
5 50
6 60
7 70
8 80
9 90
10 or more 100
Section 11.2 Cash-out. The Committee may direct a lump sum distribution of the Actuarial Equivalent of a Participant's Vested Accrued Benefit if the value does not exceed $5,000.
Section 11.3 One-Year Break in Service. A One Year Break in Service means a twelve (12) consecutive month period during which an Employee has not completed more than 500 Hours of Service.
Section 12.1 Transfers. There are no transfers of benefits into or out of the Plan.
Section 12.2 Voluntary Contributions. The Plan does not allow voluntary employee contributions.
Section 13.1 Top-Heavy. The Plan was not Top-Heavy in any of the last 5 years before the Date of Plan Termination.
Section 14.1 Lump Sum. A Participant may elect a lump sum distribution only with the consent of his spouse, as required by the Plan.
Section 15.1 Majority Owners. There are no Majority Owners of the Employer.
`;

describe('scraper helpers', () => {
  it('parses dates in three formats', () => {
    expect(parseDate('December 15, 2010')).toBe('2010-12-15');
    expect(parseDate('2010-12-15')).toBe('2010-12-15');
    expect(parseDate('12/15/2010')).toBe('2010-12-15');
  });
  it('minimises values STE 100 style', () => {
    expect(minimise('first day of the month following eligibility')).toBe('1st day of month after eligibility');
    expect(minimise('1.5 percent of average compensation')).toBe('1.5% of average compensation');
  });
  it('reads a graded vesting table spread over lines', () => {
    const t = 'Less than 4 0%\n4 40\n5 50\n10 or more 100';
    expect(vestingTableValue(t)).toContain('Graded');
    expect(vestingTableValue(t)).toContain('100% at 10 yrs');
  });
});

describe('scraper on synthetic plan text (with compromise.js)', () => {
  const r = scrapePlanText(SYNTHETIC_PLAN_TEXT, { documentName: DOC_NAME, docIndex: 0, nlp });
  const p = r.provisions;
  it('reports its stats honestly', () => {
    expect(r.stats.sentences).toBeGreaterThan(25);
    // at least 25 of 61 present; the rest are missing (no evidence) or N/A
    expect(r.stats.present).toBeGreaterThanOrEqual(25);
    expect(r.stats.present + r.stats.ambiguous + r.stats.notApplicable + r.stats.missing).toBe(61);
  });
  it('finds eligibility and participation', () => {
    expect(p.eligibilityRequirements.value).toContain('Age 21');
    expect(p.eligibilityRequirements.value).toContain('1,000 hrs');
    expect(p.participationDate.value).toBe('1st day of month after eligibility');
    expect(p.groupsCovered.value).toContain('Hourly employees');
    expect(p.planAnniversary.value).toBe('Jan 1');
    expect(p.adoptionDate.value).toBe('2010-12-15');
  });
  it('finds normal / early / late / deferred retirement', () => {
    expect(p.normalRetirementAgeService.value).toBe('Age 65; 5 yrs service');
    expect(p.normalRetirementStartDate.value).toBe('1st day of month after age 65');
    expect(p.earlyReducedAgeService.value).toBe('Age 55; 10 yrs service');
    expect(p.earlyRetirementAdjustment.value).toContain('1/15');
    expect(p.earlyRetirementAdjustment.value).toContain('1/30');
    expect(p.lateRetirement.value).toContain('After age 65');
    expect(p.deferredVestedNormalAgeService.value).toBe('Age 65');
  });
  it('finds the benefit formula in STE 100 form', () => {
    expect(p.accruedBenefitFormula.value).toBe('1.5% × avg comp × benefit svc; max 30 yrs');
    expect(p.accrualFactor.value).toBe('1.5% per yr benefit svc');
    expect(p.averageCompensation.value).toContain('highest 5 consecutive yrs / 60');
    expect(p.compensationUsed.value).toContain('Base pay');
    expect(p.shortServiceFactor.value).toContain('svc/10');
  });
  it('finds service, vesting, break in service, cash-out', () => {
    expect(p.eligibilityParticipationService.value).toBe('1,000 hrs in 12-mo period');
    expect(p.vestingScheduleDeferred.value).toContain('Graded');
    expect(p.vestingScheduleDeferred.value).toContain('100% at 10 yrs');
    expect(p.oneYearBreakInService.value).toBe('Break after plan yr <500 hrs');
    expect(p.cashOutDeferred.value).toBe('Lump sum ≤$5,000');
    expect(p.otherService.value).toBe('None');
  });
  it('finds forms, equivalence, death, disability, suspension', () => {
    expect(p.normalSingleForm.value).toContain('Single life annuity');
    expect(p.normalMarriedForm.value).toContain('50% survivor');
    expect(p.defaultActuarialEquivalence.value).toContain('UP-1984');
    expect(p.preRetirementDeathBenefit.value).toContain('QPSA');
    expect(p.postRetirementDeathBenefit.value).toContain('Survivor benefit per elected form');
    expect(p.disabilityEligibility.value).toContain('10 yrs service');
    expect(p.suspensionOfBenefits.value).toContain('≥40 hrs/mo');
  });
  it('marks absent provisions N/A, and un-evidenced ones missing (not guessed)', () => {
    expect(p.cashBalanceInitialBalance.status).toBe('notApplicable');
    expect(p.cashBalanceBenefitCredit.status).toBe('notApplicable');
    expect(p.supplementalEligibility.status).toBe('notApplicable');
    expect(p.topHeavy.value).toBe('Not top-heavy');
    // The synthetic text has no covered-compensation or PIA provision at
    // all, so the document-level N/A fires (not "missing") — see the
    // doc-level N/A rules in scrape.js.
    expect(p.coveredCompensationIntegrated.status).toBe('notApplicable');
    expect(p.piaOffset.status).toBe('notApplicable');
    expect(p.mandatoryEECContributions.status).toBe('missing');
    // The synthetic text names no Early Retirement Date and no early
    // commencement rule, so item 10 is missing — never guessed.
    expect(p.earlyRetirementStartDate.status).toBe('missing');
  });
  it('cites with minimal codes and no full document name in values', () => {
    const present = Object.values(p).filter((a: any) => a.status === 'present');
    expect(present.every((a: any) => a.citation && a.citation.document === DOC_NAME)).toBe(true);
    expect(present.every((a: any) => a.audit && a.audit[0].startsWith('D1'))).toBe(true);
    expect(present.every((a: any) => typeof a.value === 'string' && !a.value.includes('Riverbend'))).toBe(true);
  });
  it('flags a conflict as ambiguous, not as a silent pick', () => {
    const conflict = SYNTHETIC_PLAN_TEXT +
      '\nSection 5.1 Normal Retirement Pension. The Pension shall be equal to 2.0 percent of Average Monthly Compensation multiplied by years of Service, up to 30 years.\n';
    const r2 = scrapePlanText(conflict, { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r2.provisions.accruedBenefitFormula.status).toBe('ambiguous');
    expect(r2.provisions.accruedBenefitFormula.note).toContain('disagree');
  });
});

describe('scraper without compromise.js (regex fallback)', () => {
  it('still finds the core items', () => {
    const r = scrapePlanText(SYNTHETIC_PLAN_TEXT, { documentName: DOC_NAME, docIndex: 0, nlp: null });
    expect(r.provisions.normalRetirementAgeService.value).toBe('Age 65; 5 yrs service');
    expect(r.provisions.accruedBenefitFormula.value).toBe('1.5% × avg comp × benefit svc; max 30 yrs');
    expect(r.stats.present).toBeGreaterThanOrEqual(20);
  });
});

// Recall fixes (2026-11-08): wording variants found in the two sample plan
// documents (St. Rose 1985, Blond 2006). Each test uses a short synthetic
// sentence or a short verbatim-style excerpt — no long passages, no real
// plan identity.
describe('scraper recall fixes', () => {
  it('reads "February I" as Feb 1 (OCR) for the plan anniversary', () => {
    const r = scrapePlanText(
      'Section 1.46 Plan Year. "Plan Year" shall mean the one year period commencing February I and ending January 31.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.planAnniversary.value).toBe('Feb 1');
  });
  it('reads the Excluded Employee definition across two sentences', () => {
    const r = scrapePlanText(
      'Section 1.25 "Excluded Employee" shall mean the following class of Employees who are not eligible to participate in this Plan: (a) Employees whose employment is not governed by the terms of a collective bargaining agreement between Employee representatives and the Employer.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.groupsCovered.value).toBe('Bargaining unit employees; excl. non-CBA employees');
  });
  it('does not read "shall determine which Employees" as a covered group', () => {
    const r = scrapePlanText(
      'Section 3.02 Plan Administrator to Furnish Eligibility Information: As soon as practicable after the Effective Date, the Plan Administrator shall determine which Employees become eligible on such date, and shall notify each such Employee of his eligibility.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.groupsCovered.status).toBe('missing');
  });
  it('reads "shall become a Participant ... first Hour of Service" as the eligibility requirement', () => {
    const r = scrapePlanText(
      'Section 3.01 Age and Service Requirements: An Employee who is not an Excluded Employee shall become a Participant in this Plan on the first Entry Date coincident with or next following the date on which he has first earned an Hour of Service.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.eligibilityRequirements.value).toBe('1 hr service');
  });
  it('does not read an "employed prior to age 60" ceiling as the eligibility age', () => {
    const r = scrapePlanText(
      'Section 3.1 Participation: An Employee, who is employed prior to the attainment of age sixty (60), shall become a Participant in this Plan as follows. (b) Effective July 1, 1985, the participation of any Employee eligible thereafter to become a Participant shall commence as of the earliest July 1 or January 1 as of which he has attained age twenty-one (21) provided that he has completed a 12-month period ending prior to said date of not less than 1,000 Hours of Service.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.eligibilityRequirements.status).toBe('present');
    expect(r.provisions.eligibilityRequirements.value).toContain('Age 21');
    expect(r.provisions.eligibilityRequirements.value).toContain('1 yr service');
    expect(r.provisions.eligibilityRequirements.value).toContain('1,000 hrs');
  });
  it('rejoins a word split by a soft hyphen at a line break', () => {
    const r = scrapePlanText(
      'Section 3.1 Participation: An Employee, who is employed prior to the attain\u00ad\nment of age sixty (60), shall become a Participant in this Plan as follows. (b) Effective July 1, 1985, the participation of any Employee eligible thereafter to become a Participant shall commence as of the earliest July 1 or January 1 as of which he has attained age twenty-one (21) provided that he has completed a 12-month period ending prior to said date of not less than 1,000 Hours of Service.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.eligibilityRequirements.status).toBe('present');
    expect(r.provisions.eligibilityRequirements.value).toContain('Age 21');
  });
  it('reads the (c) vesting-service alternative with no space after "of"', () => {
    const r = scrapePlanText(
      'Section 4.02 Early Retirement: A Participant who incurs a Termination of Employment prior to his Normal Retirement Date shall be eligible for an Early Retirement Benefit on the first day of the calendar month coincident with or next following the date he satisfies all of the following requirements: (a) Attained the Age of forty-five (45), and (b) Completed fifteen (15) Years of Credited Service; or (c) Completed ten (10) Years ofVesting Service, and (d) Is within ten (10) years of his Normal Retirement Date.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.earlyReducedAgeService.value).toContain('10 yrs vesting svc');
    expect(r.provisions.earlyReducedAgeService.value).toContain('Age 45');
  });
  it('reads a unit-benefit table whose later rows are bare numbers', () => {
    const r = scrapePlanText(
      'Section 5.01 Normal Retirement Benefit: The annual amount of Normal Retirement Benefit payable to a Participant on the Normal Form of Retirement Benefit shall be equal to the applicable Unit Benefit in effect multiplied by the Participant\'s Credited Service in the applicable period, according to the following table:\n Hire to 2/5/82 $ 42.00\n 2/6/82 - 2/5/83 54.00\n 2/6/04 - and After 222.00\nIn excess of thirty (30) years, the benefit will be computed using the applicable Unit Benefit in effect in the thirty (30) years immediately preceding termination of employment.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.accruedBenefitFormula.value).toBe('Unit benefit $42.00–$222.00 per yr credited svc; max 30 yrs');
    expect(r.provisions.accrualFactor.value).toBe('Unit benefit $42.00–$222.00 per yr credited svc');
  });
  it('reads actuarial equivalence from the definition sub-items', () => {
    const r = scrapePlanText(
      'Section 1.02 "Actuarial Equivalent" shall mean an amount or series of amounts whose actuarial present value is equal to the actuarial present value of a given amount or series of amounts. The actuarial present values shall be determined based on the following assumptions:\n(a) Pre-retirement mortality: Unisex Pension 1984 Mortality Table, set back 3 years;\n(b) Pre-retirement interest: 6% per annum, compounded annually.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.defaultActuarialEquivalence.value).toBe('Actuarial equiv.; UP-1984 set back 3 yrs, 6%');
  });
  it('reads both cash-out thresholds when amounts are spelled out', () => {
    const r = scrapePlanText(
      'Section 6.04 Payment of Small Amounts: If the lump sum Actuarial Equivalent of any benefit otherwise payable to a Participant is not greater than one thousand dollars ($1,000) upon the Participant\'s Early Retirement Date, or not greater than five thousand dollars ($5,000) upon the Participant\'s Normal or Postponed Retirement Date or death, the Committee may direct payment in a single lump sum.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.cashOutDeferred.value).toBe('Lump sum ≤$1,000 early; ≤$5,000 normal/postponed/death');
  });
  it('reads the deferred-vested early benefit from the distribution section', () => {
    const r = scrapePlanText(
      'Section 8.04 Distribution of Vested Accrued Benefit: If a Participant terminates employment for reasons other than Retirement, as provided in Article IV or death, payment of the Participant\'s Vested Accrued Benefit shall be deferred to a date no later than the date determined under Section 6.08 and then distributed in accordance with the provisions of Article VI. If a Participant or Former Participant terminated employment prior to his Early Retirement Age and had satisfied the other requirements for Early Retirement specified in Section 4.02, he shall be eligible to elect an Early Retirement Benefit upon attainment of his Early Retirement Age, provided he has not received a distribution of his Vested Accrued Benefit prior to such time.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.deferredVestedEarlyAgeService.status).toBe('present');
  });
  it('reads the 50/75/100 survivor percentages across a line break', () => {
    const r = scrapePlanText(
      'Section 6.03 Optional Forms of Retirement Benefit: The Optional Forms of Retirement Benefit shall include:\n(c) Joint and Survivor Annuity: This Optional Form of Retirement Benefit shall provide monthly payments to the Participant for his lifetime and continuing thereafter to his spouse, if surviving at the Participant\'s death, for the spouse\'s lifetime in an amount equal to fifty percent (50%), seventy-five percent (75%) or\none hundred percent (100%), as elected by the Participant, of the amount which had been payable to the Participant.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.postRetirementDeathBenefit.value).toBe('Survivor annuity 50/75/100% per elected form');
  });
  it('reads the normal form from "annuity which provides monthly payments"', () => {
    const r = scrapePlanText(
      'Section 6.01 Normal Form of Retirement Benefit: The Normal Form of Retirement Benefit shall be an annuity which provides monthly payments to the Participant or Former Participant, beginning on his Normal, Early, Postponed or Disability Retirement Date, as applicable, and continuing for his lifetime and terminating with the last payment due prior to the death of the Participant.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.normalSingleForm.value).toBe('Single life annuity; monthly for life');
    expect(r.provisions.normalSingleForm.citation.section).toBe('6.01');
  });
  it('does not read a payment-timing floor as the Normal Retirement Age', () => {
    const r = scrapePlanText(
      'Section 1.37 Normal Retirement Age: "Normal Retirement Age" shall mean the attainment of age sixty-five (65).\nSection 6.09 When Benefits Are Payable: Notwithstanding any other provision in this Article VI to the contrary, no payment shall be made to a Participant prior to the later of his Normal Retirement Age or Age sixty (60).',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.normalRetirementAgeService.value).toBe('Age 65');
  });
  it('does not let a required-distribution sentence create a pre-retirement death benefit', () => {
    const r = scrapePlanText(
      'Section 7.01 Pre-Retirement Death Benefit: If a Participant dies before his Annuity Starting Date, his surviving spouse shall be entitled to a Qualified Pre-retirement Survivor Annuity equal to 50 percent of the Participant\'s Accrued Benefit.\nSection 7.04 Required Distributions: If a Participant or Former Participant dies before payment of his Vested Accrued Benefit has commenced, the entire death benefit payable to the Beneficiary or surviving spouse shall be distributed within five years.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.preRetirementDeathBenefit.status).toBe('present');
    expect(r.provisions.preRetirementDeathBenefit.value).toBe('QPSA for spouse; 50% accrued benefit');
  });
  it('reads the top-heavy minimum service and average compensation across line breaks', () => {
    const r = scrapePlanText(
      'Section 6.2 Top-Heavy Provisions: (b) Minimum Benefit: The minimum Pension for a Participant terminating employment at or after age sixty-five (65) shall be equal to the product of (1) 2% of his Average Monthly Compensation during\nhis five (5) highest-paid consecutive calendar years of Service multiplied by (2) each of the first ten (10) years\nof his Service in Plan Years beginning after December 31, 1983 in which the Plan is a Top-Heavy Plan.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.topHeavyAverageCompensation.value).toBe('Avg monthly: highest 5 consecutive yrs');
    expect(r.provisions.topHeavyService.value).toBe('Top-heavy svc: first 10 yrs in top-heavy yrs');
  });
  it('reads a short-service factor written "fewer than ten (10) years"', () => {
    const r = scrapePlanText(
      'Section 6.1 Maximum Pension: If the Participant has fewer than ten (10) years of Service at Retirement, the applicable maximum shall be multiplied by a fraction, of which the numerator is his Service and the denominator is ten (10).',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.shortServiceFactor.status).toBe('present');
    expect(r.provisions.shortServiceFactor.value).toContain('svc/10');
  });
});

// Start-date rules, items 7 and 10 (2026-11-08): the old rule matched
// exactly one phrasing ("normal retirement" + "first day of the month
// coinciding with or next following") and hardcoded the age 65. The new
// rules read the NRD / ERD definition form ("coincident" as well as
// "coinciding"), commencement sentences, and — when the plan states
// benefits commence ON the retirement date but no first-day rule exists
// anywhere — infer the start date, flagged, with the age taken from the
// plan (item 6 / 9 or the definition), never a constant.
describe('start-date rules (items 7 and 10)', () => {
  it('reads item 7 from the NRD definition with "coincident" (Blond §1.38 form)', () => {
    const r = scrapePlanText(
      'Section 1.37 "Normal Retirement Age" shall mean the Age of a Participant on his sixty-fifth (65th) birthday.\n' +
      'Section 1.38 "Normal Retirement Date" shall mean the first day of the month coincident with or next following a Participant\'s Normal Retirement Age.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.normalRetirementStartDate.status).toBe('present');
    expect(r.provisions.normalRetirementStartDate.value).toBe('1st day of month after age 65');
    expect(r.provisions.normalRetirementStartDate.citation.section).toBe('1.38');
  });
  it('reads item 7 from the NRD definition despite OCR word-swap ("first of day the month", Blond app text)', () => {
    const r = scrapePlanText(
      'Section 1.37 "Normal Retirement Age" shall mean the Age of a Participant on his sixty-fifth (65th) birthday.\n' +
      'Section 1.38 "Normal Retirement Date" shall mean the first of day the month coincident with or next following a Participant\'s Normal Retirement Age.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.normalRetirementStartDate.status).toBe('present');
    expect(r.provisions.normalRetirementStartDate.value).toBe('1st day of month after age 65');
  });
  it('reads item 7 from the St. Rose definition + commencement phrasings', () => {
    const r = scrapePlanText(
      'Section 2 Definitions: (q) Normal Retirement Date (or Age): The Participant\'s sixty-fifth (65) birthday or the tenth (10) anniversary of participation in the Plan, if later. Pension payments will begin the first day of the month coinciding with or next following the Normal Retirement Date. ' +
      'Section 4.1 Payment of a Pension shall commence as of the first day of the month coinciding with or next following the Normal Retirement Date or actual Retirement, if later.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.normalRetirementStartDate.status).toBe('present');
    expect(r.provisions.normalRetirementStartDate.value).toBe('1st day of month after age 65');
  });
  it('infers item 7, flagged, when benefits commence ON the NRD with no first-day rule', () => {
    const r = scrapePlanText(
      'Section 1.37 "Normal Retirement Age" shall mean the Age of a Participant on his sixty-fifth (65th) birthday.\n' +
      'Section 5.02 Normal Retirement Benefit shall commence as of his Normal Retirement Date, unless the Participant elects a later date.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const a = r.provisions.normalRetirementStartDate;
    expect(a.status).toBe('present');
    expect(a.value).toBe('On Normal Retirement Date (age 65)');
    expect(a.note).toContain('Inferred:');
    expect(a.audit[0]).toContain('inferred from D1');
  });
  it('derives the age from the plan: NRA 62 reads 62, never 65', () => {
    const r = scrapePlanText(
      'Section 1.37 "Normal Retirement Age" shall mean the Age of a Participant on his sixty-second (62nd) birthday.\n' +
      'Section 1.38 "Normal Retirement Date" shall mean the first day of the month coincident with or next following a Participant\'s Normal Retirement Age.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.normalRetirementAgeService.value).toBe('Age 62');
    expect(r.provisions.normalRetirementStartDate.value).toBe('1st day of month after age 62');
    expect(r.provisions.normalRetirementStartDate.value).not.toContain('65');
  });
  it('does not read the early-retirement age as the normal start age (Blond §4.02 form)', () => {
    const r = scrapePlanText(
      'Section 4.02 Early Retirement: A Participant who incurs a Termination of Employment prior to his Normal Retirement Date shall be eligible for an Early Retirement Benefit, as specified in Section 5.02, on the first day of the calendar month coincident with or next following the date he satisfies all of the following requirements: (a) Attained the Age of forty-five (45) ("Early Retirement Age"), and (b) Completed fifteen (15) Years of Credited Service, and (d) Is within ten (10) years of his Normal Retirement Date.\n' +
      'Section 1.37 "Normal Retirement Age" shall mean the Age of a Participant on his sixty-fifth (65th) birthday.\n' +
      'Section 1.38 "Normal Retirement Date" shall mean the first day of the month coincident with or next following a Participant\'s Normal Retirement Age.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.normalRetirementStartDate.value).toBe('1st day of month after age 65');
    expect(r.provisions.normalRetirementStartDate.value).not.toContain('45');
    expect(r.provisions.earlyRetirementStartDate.value).toBe('1st day of month after early retirement');
  });
  it('reads item 10 from the ERD definition and from early commencement', () => {
    const r = scrapePlanText(
      'Section 3.2 Early Retirement. A Participant shall be eligible for Early Retirement if his employment is terminated on or after his fifty-fifth (55) birthday and after he has completed ten (10) or more years of Service.\n' +
      'Section 1.40 "Early Retirement Date" shall mean the first day of the month coincident with or next following the date a Participant retires early.\n' +
      'Section 5.02 Payment of the Early Retirement Benefit shall commence as of the first day of the calendar month coincident with or next following the date he retires early.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.earlyRetirementStartDate.status).toBe('present');
    expect(r.provisions.earlyRetirementStartDate.value).toBe('1st day of month after early retirement');
  });
  it('infers item 10, flagged, when early benefits commence ON the ERD with no first-day rule', () => {
    const r = scrapePlanText(
      'Section 3.2 Early Retirement. A Participant shall be eligible for Early Retirement if his employment is terminated on or after his fifty-fifth (55) birthday and after he has completed ten (10) or more years of Service.\n' +
      'Section 5.02 Payment of the Early Retirement Benefit shall commence as of the Participant\'s Early Retirement Date.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const a = r.provisions.earlyRetirementStartDate;
    expect(a.status).toBe('present');
    expect(a.value).toBe('On Early Retirement Date (age 55)');
    expect(a.note).toContain('Inferred:');
    expect(a.audit[0]).toContain('inferred from D1');
  });
});

// App-path regressions (2026-11-08): items that were present on
// pdftotext-extracted text but missing or ambiguous on the app's own
// minimal PDF extractor output. The extractor now reassembles fragments
// in visual reading order (see extract.js), and the scraper below was
// fixed at the root cause, not per document. Each test uses a short
// verbatim-style excerpt — no long passages, no real plan identity.
describe('app-path regressions', () => {
  it('reads actuarial equivalence with a parenthetical, word-form set-back and a soft hyphen', () => {
    const r = scrapePlanText(
      'Section 2.1 Definitions: (b) Actuarial (or Actuarially) Equivalent: Equality in value of the aggregate amounts expected to be received under differ\u00adent forms of payment, based on the UP-1984 Mortality Table, set back two (2) years, with 8% interest.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.defaultActuarialEquivalence.value).toBe('Actuarial equiv.; UP-1984 set back 2 yrs, 8%');
    expect(r.provisions.defaultActuarialEquivalence.citation.section).toBe('2.1');
  });
  it('does not read the 415-limit equivalence as the plan default', () => {
    const r = scrapePlanText(
      'Section 6.1 Maximum Pension: Solely for the purposes of Sections 6.1(b) and (c), Actuarial Equivalent shall be based on the mortality table described in Section 2.1(b), with 5% interest.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.defaultActuarialEquivalence.status).toBe('missing');
  });
  it('reads a vesting table jumbled by column-first OCR order', () => {
    const t = 'Less than 4 0%\n4 40\n5 6 so\n60\n7 70 80 90\n8 9\n10 or more 100\n';
    expect(vestingTableValue(t)).toBe('Graded: 0% <4 yrs; 40% at 4 yrs; 50% at 5 yrs; 60% at 6 yrs; 70% at 7 yrs; 80% at 8 yrs; 90% at 9 yrs; 100% at 10 yrs');
  });
  it('reads a vesting table split into a years column then a % column', () => {
    const t = 'Less than 4\n4\n5\n6\n7\n8\n9\n10 or more\nVested Percentage\n0%\n40\n50\n60\n70\n80\n90\n100\n';
    expect(vestingTablesIn(t)).toHaveLength(1);
    expect(vestingTableValue(t)).toContain('Graded');
    expect(vestingTableValue(t)).toContain('100% at 10 yrs');
  });
  it('reads a top-heavy vesting table whose rows are split across lines', () => {
    const t = 'Less than 2 2 0%\n20\n3 4 5 40 60\n80\n6 or more 100 ( d)\n';
    expect(vestingTableValue(t)).toBe('Graded: 0% <2 yrs; 20% at 2 yrs; 40% at 3 yrs; 60% at 4 yrs; 80% at 5 yrs; 100% at 6 yrs');
  });
  it('reads "will be considered a Top-Heavy Plan" as the 60% test determination', () => {
    const r = scrapePlanText(
      'Section 6.2 Top-Heavy Provisions: (a) Determination of Top-Heavy: The Plan will be considered a Top-Heavy Plan for the Plan Year if, as of the last day of the preceding Plan Year, (1) the Actuarial Equivalent of the Accrued Benefits of Participants who are Key Employees exceeds 60% of the Actuarial Equivalent of the Accrued Benefits of all Participants (the "60% Test") or (2) the Plan is part of a required aggregation group and the required aggregation group is Top-Heavy.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.topHeavy.value).toBe('If 60% test met');
    expect(r.provisions.topHeavy.citation.section).toBe('6.2');
  });
  it('does not read a conditional top-heavy vesting sentence as a determination', () => {
    const r = scrapePlanText(
      'Section 20.06 Minimum Vesting Provision: For any Plan Year in which this Plan is Top-Heavy, the following vesting schedule shall automatically apply to each Participant in the Plan.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.topHeavy.status).toBe('missing');
  });
  it('reads the top-heavy definition as the 60% test, not as "Top-heavy"', () => {
    const r = scrapePlanText(
      'Section 20.02 Definitions: (j) "Top-Heavy": For any Plan Year beginning after December 31, 1983, this Plan is Top-Heavy if any of the following conditions apply: (1) If the Top-Heavy Ratio for this Plan exceeds sixty percent (60%) and this Plan is not part of any Required Aggregation Group.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.topHeavy.value).toBe('If 60% test met');
  });
  it('does not read a break-in-service crediting sentence as the participation date', () => {
    const r = scrapePlanText(
      'Section 3.3 Participation and Service: A Participant who incurs a One Year Break in Service shall have his Years of Service credited immediately following the Plan Year in which such Break in Service occurred.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.participationDate.status).toBe('missing');
  });
  it('does not read a one-hour grandfather threshold as the vesting-service rule', () => {
    const r = scrapePlanText(
      'Section 7.02 Vesting: (d) This Section shall not apply to a Former Participant who terminated employment before January 1, 1989 unless: (1) such Former Participant is credited with at least one (1) Hour of Service in the first Plan Year beginning after December 31, 1988.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.vestingService.status).toBe('missing');
  });
  it('reads benefit service from a column-form hours/years table', () => {
    const r = scrapePlanText(
      'Section 1.58 "Year of Credited Service": The term "Year of Credited Service" shall mean a Plan Year during which a Participant completes the number of Hours of Service specified below:\n1,800 or More 1,350 to 1,799 1,000 to 1,349 Less than 1,000\nCredited Future Service\n1 Year 3/4 Year 1/2 Year 0',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.benefitService.value).toBe('1,800 hrs = 1 yr; 1,350 hrs = 3/4 yr; 1,000 hrs = 1/2 yr');
  });
});
