// Tests for the deterministic scraper (scrape.js).
// The test plan text is INVENTED (Riverbend, synthetic) but written in
// the phrasing of real plan documents (see docs/SCRAPER_PATTERNS.md):
// St. Rose 1985 and Blond 2006 wording, and the DB Answer Book.
// No real plan identity is in this file.
import { describe, it, expect } from 'vitest';
import nlp from 'compromise';
import { scrapePlanText, minimise, parseDate, vestingTableValue } from './scrape.js';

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
    expect(p.coveredCompensationIntegrated.status).toBe('missing');
    expect(p.piaOffset.status).toBe('missing');
    expect(p.mandatoryEECContributions.status).toBe('missing');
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
