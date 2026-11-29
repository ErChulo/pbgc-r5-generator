// Tests for the deterministic scraper (scrape.js).
// The test plan text is INVENTED (Riverbend, synthetic) but written in
// the phrasing of real plan documents (see docs/SCRAPER_PATTERNS.md):
// St. Rose 1985 and Blond 2006 wording, and the DB Answer Book.
// No real plan identity is in this file.
import { describe, it, expect } from 'vitest';
import nlp from 'compromise';
import * as fs from 'fs';
import * as crypto from 'crypto';
import { scrapePlanText, minimise, parseDate, vestingTableValue, vestingTablesIn, hasDocumentedNaBasis, yearsOfServiceValue, hoursOfServiceNumber, matchPercent, readPercent, hasReductionWord, parseRetirementAlternatives, ordinalWordValue } from './scrape.js';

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
  it('the vendored compromise bundle is the locked npm build (R1, v0.11.4)', () => {
    // The vitest alias points `compromise` at this file, so the suite
    // runs with no registry access. If the bundle ever changes, the
    // alias must be re-verified against the locked npm build.
    const bytes = fs.readFileSync(new URL('../../../vendor/compromise-14.14.4.js', import.meta.url));
    expect(bytes.length).toBe(351120);
    expect(crypto.createHash('sha256').update(bytes).digest('hex')).toBe(
      '104c3a47e772d3d40b672f7935114b1b71fbce7a0a4a90cb76e29b164e49ba2a',
    );
  });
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
    expect(p.participationDate.value).toBe('1st day of month coincident with or next following eligibility');
    expect(p.groupsCovered.value).toContain('Hourly employees');
    expect(p.planAnniversary.value).toBe('Jan 1');
    expect(p.adoptionDate.value).toBe('2010-12-15');
  });
  it('finds normal / early / late / deferred retirement', () => {
    expect(p.normalRetirementAgeService.value).toBe('Age 65; 5 yrs service');
    expect(p.normalRetirementStartDate.value).toBe('1st day of month coincident with or next following age 65');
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

// D3 (v0.11.4): a conditional removal sentence is ambiguous, never N/A.
// The scraper reads the whole sentence — an exception or population
// scope after the benefit phrase is not invisible. A conditional
// sentence mints no naBasis.
describe('conditional removal sentences (D3)', () => {
  function scrapeOne(text: string) {
    return scrapePlanText(text, { documentName: DOC_NAME, docIndex: 0, nlp: null, documentType: 'full plan document' });
  }
  it('a dollar exception after the phrase is ambiguous, not N/A', () => {
    const r = scrapeOne('Section 7.2 Lump Sum. The Plan does not provide a lump sum distribution except for a benefit whose present value is $5,000 or less.');
    expect(r.provisions.consensualLumpSum.status).toBe('ambiguous');
    expect(r.provisions.consensualLumpSum.naBasis ?? null).toBeNull();
    expect(r.provisions.consensualLumpSum.note).toMatch(/\$5,000|except/i);
    expect(r.provisions.cashOutDeferred.status).toBe('present');
    expect(r.provisions.cashOutDeferred.value).toBe('Lump sum ≤$5,000');
  });
  it('a mandatory-cash-out exception after the phrase is ambiguous, not N/A', () => {
    const r = scrapeOne('Section 7.2 Lump Sum. The Plan shall not provide a lump sum option, other than the mandatory cash-out under Section 7.3.');
    expect(r.provisions.consensualLumpSum.status).toBe('ambiguous');
    expect(r.provisions.consensualLumpSum.naBasis ?? null).toBeNull();
    expect(r.provisions.consensualLumpSum.note).toMatch(/mandatory cash-out/i);
  });
  it('a population restriction after the phrase is ambiguous, not N/A', () => {
    const r = scrapeOne('Section 3.2 Early Retirement. The Plan provides no early retirement benefit for Participants hired on or after January 1, 2005.');
    expect(r.provisions.earlyReducedAgeService.status).toBe('ambiguous');
    expect(r.provisions.earlyReducedAgeService.naBasis ?? null).toBeNull();
    expect(r.provisions.earlyReducedAgeService.note).toMatch(/2005|hired/i);
  });
  it('an unconditional absence stays N/A with an explicit basis', () => {
    const r = scrapeOne('Section 7.2 Lump Sum. The Plan does not provide a lump sum distribution.');
    expect(r.provisions.consensualLumpSum.status).toBe('notApplicable');
    expect(r.provisions.consensualLumpSum.naBasis?.kind).toBe('explicit');
    expect(r.provisions.consensualLumpSum.naBasis?.text).toBe('The Plan does not provide a lump sum distribution.');
  });
  it('"for any Participant" is universal, not a population restriction', () => {
    const r = scrapeOne('Section 7.2 Lump Sum. The Plan does not provide a lump sum distribution for any Participant.');
    expect(r.provisions.consensualLumpSum.status).toBe('notApplicable');
    expect(r.provisions.consensualLumpSum.naBasis?.kind).toBe('explicit');
  });
  it('a present grant elsewhere in the document still beats a conditional denial', () => {
    const r = scrapeOne('Section 3.2 Early Retirement. The Plan provides no early retirement benefit for Participants hired on or after January 1, 2005. A Participant shall be eligible for an Early Retirement Pension if he has attained age fifty-five (55) and completed ten (10) Years of Vesting Service.');
    expect(r.provisions.earlyReducedAgeService.status).toBe('present');
  });
});

// D3c (v0.11.4-rc.3): the exception guard is a whitelist, not a word
// list. A removal sentence is an explicit N/A ONLY when the whole
// sentence matches one of the three unconditional forms; every other
// removal sentence is ambiguous and goes to review — the exception
// words "save as provided", "with the exception of", and the
// population limit "to Participants covered by ..." are not on the
// D3/D3b word list, so they read N/A before this fix.
describe('conditional removal sentences (D3c)', () => {
  function scrapeOne(text: string) {
    return scrapePlanText(text, { documentName: DOC_NAME, docIndex: 0, nlp: null, documentType: 'full plan document' });
  }
  const D3C_NOTE = 'removal language with an exception or a population limit — review the sentence.';
  it('"Save as provided in Section 6.4" head is ambiguous, not N/A (f38)', () => {
    const r = scrapeOne('Section 6.5 Disability Benefit. Save as provided in Section 6.4, the Plan does not provide a disability benefit.');
    expect(r.provisions.disabilityEligibility.status).toBe('ambiguous');
    expect(r.provisions.disabilityEligibility.value).toBeNull();
    expect(r.provisions.disabilityEligibility.naBasis ?? null).toBeNull();
    expect(r.provisions.disabilityEligibility.note).toBe(D3C_NOTE);
    expect(r.provisions.disabilityEligibility.citation?.text).toBe('Save as provided in Section 6.4, the Plan does not provide a disability benefit.');
  });
  it('"With the exception of mandatory cash-outs" head is ambiguous, not N/A (f39)', () => {
    const r = scrapeOne('Section 7.2 Lump Sum. With the exception of mandatory cash-outs, the Plan provides no lump sum option.');
    expect(r.provisions.consensualLumpSum.status).toBe('ambiguous');
    expect(r.provisions.consensualLumpSum.value).toBeNull();
    expect(r.provisions.consensualLumpSum.naBasis ?? null).toBeNull();
    expect(r.provisions.consensualLumpSum.note).toBe(D3C_NOTE);
    expect(r.provisions.consensualLumpSum.citation?.text).toBe('With the exception of mandatory cash-outs, the Plan provides no lump sum option.');
  });
  it('a collective-bargaining population limit is ambiguous, not N/A (f40)', () => {
    const r = scrapeOne('Section 3.2 Early Retirement. The Plan provides no early retirement benefit to Participants covered by a collective bargaining agreement.');
    expect(r.provisions.earlyReducedAgeService.status).toBe('ambiguous');
    expect(r.provisions.earlyReducedAgeService.value).toBeNull();
    expect(r.provisions.earlyReducedAgeService.naBasis ?? null).toBeNull();
    expect(r.provisions.earlyReducedAgeService.note).toBe(D3C_NOTE);
    expect(r.provisions.earlyReducedAgeService.citation?.text).toBe('The Plan provides no early retirement benefit to Participants covered by a collective bargaining agreement.');
  });
  it('"No lump sum option is provided under the Plan" stays N/A (f41)', () => {
    const r = scrapeOne('Section 7.2 Lump Sum. No lump sum option is provided under the Plan.');
    expect(r.provisions.consensualLumpSum.status).toBe('notApplicable');
    expect(r.provisions.consensualLumpSum.naBasis?.kind).toBe('explicit');
    expect(r.provisions.consensualLumpSum.naBasis?.text).toBe('No lump sum option is provided under the Plan.');
  });
  it('"does not provide for suspension of benefits" stays N/A (f42)', () => {
    const r = scrapeOne('Section 8.3 Suspension of Benefits. The Plan does not provide for suspension of benefits.');
    expect(r.provisions.suspensionOfBenefits.status).toBe('notApplicable');
    expect(r.provisions.suspensionOfBenefits.naBasis?.kind).toBe('explicit');
    expect(r.provisions.suspensionOfBenefits.naBasis?.text).toBe('The Plan does not provide for suspension of benefits.');
  });
  it('the whitelist still accepts the plain forms and the D3b controls', () => {
    const a = scrapeOne('Section 7.2 Lump Sum. The Plan does not provide a lump sum distribution.');
    expect(a.provisions.consensualLumpSum.status).toBe('notApplicable');
    const b = scrapeOne('Section 7.2 Lump Sum. Effective January 1, 2010, the Plan does not provide a lump sum option.');
    expect(b.provisions.consensualLumpSum.status).toBe('notApplicable');
    const c = scrapeOne('Section 3.2 Early Retirement. The Plan provides no unreduced Early Retirement Pension.');
    expect(c.provisions.earlyUnreducedAgeService.status).toBe('notApplicable');
    const d = scrapeOne('Section 7.2 Lump Sum. The Plan does not provide a lump sum distribution for any Participant.');
    expect(d.provisions.consensualLumpSum.status).toBe('notApplicable');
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
    expect(r.provisions.normalRetirementStartDate.value).toBe('1st day of month coincident with or next following age 65');
    expect(r.provisions.normalRetirementStartDate.citation.section).toBe('1.38');
  });
  it('reads item 7 from the NRD definition despite OCR word-swap ("first of day the month", Blond app text)', () => {
    const r = scrapePlanText(
      'Section 1.37 "Normal Retirement Age" shall mean the Age of a Participant on his sixty-fifth (65th) birthday.\n' +
      'Section 1.38 "Normal Retirement Date" shall mean the first of day the month coincident with or next following a Participant\'s Normal Retirement Age.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.normalRetirementStartDate.status).toBe('present');
    expect(r.provisions.normalRetirementStartDate.value).toBe('1st day of month coincident with or next following age 65');
  });
  it('reads item 7 from the St. Rose definition + commencement phrasings', () => {
    const r = scrapePlanText(
      'Section 2 Definitions: (q) Normal Retirement Date (or Age): The Participant\'s sixty-fifth (65) birthday or the tenth (10) anniversary of participation in the Plan, if later. Pension payments will begin the first day of the month coinciding with or next following the Normal Retirement Date. ' +
      'Section 4.1 Payment of a Pension shall commence as of the first day of the month coinciding with or next following the Normal Retirement Date or actual Retirement, if later.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.normalRetirementStartDate.status).toBe('present');
    expect(r.provisions.normalRetirementStartDate.value).toBe('1st day of month coincident with or next following age 65');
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
    expect(r.provisions.normalRetirementStartDate.value).toBe('1st day of month coincident with or next following age 62');
    expect(r.provisions.normalRetirementStartDate.value).not.toContain('65');
  });
  it('does not read the early-retirement age as the normal start age (Blond §4.02 form)', () => {
    const r = scrapePlanText(
      'Section 4.02 Early Retirement: A Participant who incurs a Termination of Employment prior to his Normal Retirement Date shall be eligible for an Early Retirement Benefit, as specified in Section 5.02, on the first day of the calendar month coincident with or next following the date he satisfies all of the following requirements: (a) Attained the Age of forty-five (45) ("Early Retirement Age"), and (b) Completed fifteen (15) Years of Credited Service, and (d) Is within ten (10) years of his Normal Retirement Date.\n' +
      'Section 1.37 "Normal Retirement Age" shall mean the Age of a Participant on his sixty-fifth (65th) birthday.\n' +
      'Section 1.38 "Normal Retirement Date" shall mean the first day of the month coincident with or next following a Participant\'s Normal Retirement Age.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.normalRetirementStartDate.value).toBe('1st day of month coincident with or next following age 65');
    expect(r.provisions.normalRetirementStartDate.value).not.toContain('45');
    expect(r.provisions.earlyRetirementStartDate.value).toBe('1st day of month coincident with or next following early retirement');
  });
  it('reads item 10 from the ERD definition and from early commencement', () => {
    const r = scrapePlanText(
      'Section 3.2 Early Retirement. A Participant shall be eligible for Early Retirement if his employment is terminated on or after his fifty-fifth (55) birthday and after he has completed ten (10) or more years of Service.\n' +
      'Section 1.40 "Early Retirement Date" shall mean the first day of the month coincident with or next following the date a Participant retires early.\n' +
      'Section 5.02 Payment of the Early Retirement Benefit shall commence as of the first day of the calendar month coincident with or next following the date he retires early.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.earlyRetirementStartDate.status).toBe('present');
    expect(r.provisions.earlyRetirementStartDate.value).toBe('1st day of month coincident with or next following early retirement');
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

// v0.8.0 defect regressions — one test per defect, on hand-written
// fictional snippets (general pattern classes, not fixtures). Each
// asserts the structured reading, not just the display value, so a
// later silent reduction to a bare number fails the test.
describe('v0.8.0 defect regressions', () => {
  it('defect 1: NRA "later of age 65 or fifth anniversary" keeps both alternatives', () => {
    const r = scrapePlanText(
      'Section 2.1 Normal Retirement Age means the later of age 65 or the fifth anniversary of participation in the Plan.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const a = r.provisions.normalRetirementAgeService;
    expect(a.status).toBe('present');
    expect(a.value).toBe('Age 65 or 5th anniv. participation, if later');
    expect(a.normalized.basis).toBe('laterOf');
    expect(a.normalized.alternatives).toEqual([
      { kind: 'age', value: 65, age: 65 },
      { kind: 'anniversary', value: 5, years: 5, basis: 'participation' },
    ]);
    expect(a.operativeText).toContain('later of age 65 or the fifth anniversary');
  });
  it('defect 1: NRA "earlier of" is a different basis, not the same bare age', () => {
    const r = scrapePlanText(
      'Section 2.1 Normal Retirement Age means the earlier of age 65 or the tenth anniversary of participation in the Plan.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const a = r.provisions.normalRetirementAgeService;
    expect(a.value).toBe('Age 65 or 10th anniv. participation, if earlier');
    expect(a.normalized.basis).toBe('earlierOf');
    expect(a.normalized.alternatives[1].years).toBe(10);
  });
  it('defect 2: NRD wording classes stay distinct — coincident, next following, coincident-or-next-following', () => {
    const coincident = scrapePlanText(
      'Section 1.38 "Normal Retirement Date" shall mean the first day of the month coincident with a Participant\'s Normal Retirement Age.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(coincident.provisions.normalRetirementStartDate.value).toBe('1st day of month coincident with NRA');
    expect(coincident.provisions.normalRetirementStartDate.normalized.wordingClass).toBe('coincident');
    expect(coincident.provisions.normalRetirementStartDate.normalized.wording).toBe('first day of the month coincident with');
    const next = scrapePlanText(
      'Section 1.39 "Early Retirement Date" shall mean the first day of the month next following the date a Participant retires early.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(next.provisions.earlyRetirementStartDate.value).toBe('1st day of month next following early retirement');
    expect(next.provisions.earlyRetirementStartDate.normalized.wordingClass).toBe('nextFollowing');
    const both = scrapePlanText(
      'Section 1.40 "Normal Retirement Date" shall mean the first day of the month coincident with or next following a Participant\'s Normal Retirement Age.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(both.provisions.normalRetirementStartDate.value).toBe('1st day of month coincident with or next following NRA');
    expect(both.provisions.normalRetirementStartDate.normalized.wordingClass).toBe('coincidentOrNextFollowing');
  });
  it('defect 3: tiered covered-comp formula keeps tiers, cap and divisor; SSF is not the accrual factor', () => {
    const r = scrapePlanText(
      'Section 5.1 Normal Retirement Pension. The Pension shall be equal to 1 percent of Average Monthly Compensation up to Covered Compensation plus 1.65 percent of Average Monthly Compensation in excess of Covered Compensation, multiplied by years of Benefit Service, up to a maximum of 35 years, divided by 12.\n' +
      'Section 5.2 Short Service Factor. The Short Service Factor is the fraction whose numerator is the Participant\'s years of Service at Normal Retirement Date and whose denominator is twenty (20).\n' +
      'Section 5.3 Accrual Factor. The Accrual Factor is 1.5 percent per year of Benefit Service.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const f = r.provisions.accruedBenefitFormula;
    expect(f.status).toBe('present');
    expect(f.value).toBe('1% × avg comp to covered comp + 1.65% × avg comp over covered comp × benefit svc; max 35 yrs; ÷ 12');
    expect(f.normalized.tiers).toEqual([
      { percent: 1, compensationBase: 'avgComp', qualifier: { kind: 'upTo', basis: 'covered compensation' }, servicePeriod: null },
      { percent: 1.65, compensationBase: 'avgComp', qualifier: { kind: 'inExcessOf', basis: 'covered compensation' }, servicePeriod: null },
    ]);
    expect(f.normalized.serviceMaxYears).toBe(35);
    expect(f.normalized.divisor).toBe(12);
    expect(r.provisions.shortServiceFactor.value).toBe('SSF: svc-at-NRD/20');
    expect(r.provisions.shortServiceFactor.normalized.denominator).toBe(20);
    expect(r.provisions.accrualFactor.value).toBe('1.5% per yr benefit svc');
    expect(r.provisions.accrualFactor.normalized.percent).toBe(1.5);
  });
  it('defect 4: 1/180 and 1/120 stay exact fractions with their own periods', () => {
    const r = scrapePlanText(
      'Section 5.2 Early Retirement. If payment commences before age 65, the Pension shall be reduced by one one-hundred-eightieth (1/180) for each month that commencement precedes age 62 and by one one-hundred-twentieth (1/120) for each month that commencement precedes age 65 but follows age 62.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const a = r.provisions.earlyRetirementAdjustment;
    expect(a.status).toBe('present');
    expect(a.value).toBe('1/180 per mo before age 62; 1/120 per mo before age 65');
    expect(a.normalized.adjustments).toHaveLength(2);
    expect(a.normalized.adjustments[0].factor).toEqual({ kind: 'fractionPerMonth', numerator: 1, denominator: 180 });
    expect(a.normalized.adjustments[0].period).toEqual({ type: 'beforeAge', age: 62 });
    expect(a.normalized.adjustments[1].factor.denominator).toBe(120);
    expect(a.normalized.adjustments[1].period.age).toBe(65);
  });
  it('defect 4: subsidized group keeps its unreduced segment beside the reduced group', () => {
    const r = scrapePlanText(
      'Section 5.2 Early Retirement. A Participant in the Hourly Group who retires at age 60 with 30 years of Service shall receive an unreduced Pension. A Participant in the Salaried Group who retires before age 65 shall have his Pension reduced by one-third of one percent per month for each month that commencement precedes age 65.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const a = r.provisions.earlyRetirementAdjustment;
    expect(a.status).toBe('present');
    expect(a.value).toBe('Salaried: 1/3 of 1%/mo before age 65; Hourly: Unreduced (subsidized)');
    const unreduced = a.normalized.adjustments.find((x: any) => x.subsidized);
    expect(unreduced.group).toBe('Hourly');
    expect(unreduced.factor).toEqual({ kind: 'none', percent: 0 });
    expect(unreduced.period).toEqual({ type: 'atAge', age: 60 });
    const reduced = a.normalized.adjustments.find((x: any) => !x.subsidized);
    expect(reduced.group).toBe('Salaried');
    expect(reduced.factor).toEqual({ kind: 'fractionOfPercentPerMonth', numerator: 1, denominator: 3, basePercent: 1 });
    expect(reduced.period).toEqual({ type: 'beforeAge', age: 65 });
  });
  it('defect 5: vesting, benefit and eligibility service are three kinds; the schedule is structured rows', () => {
    const r = scrapePlanText(
      'Section 4.1 Eligibility Service. An employee shall be credited with a year of service for a computation period during which the employee earns at least 1,000 hours of service.\n' +
      'Section 4.2 Vesting Service. Vesting Service shall be credited on the same basis as Eligibility Service: 1,000 hours of service in a 12-month computation period.\n' +
      'Section 4.3 Benefit Service. Benefit Service means years and fractions of years of service as a Participant.\n' +
      'Section 4.4 Vesting Schedule. A Participant shall be 0 percent vested with less than 3 years of Vesting Service, 20 percent vested with 3 years of Vesting Service, 40 percent vested with 4 years of Vesting Service, 60 percent vested with 5 years of Vesting Service, 80 percent vested with 6 years of Vesting Service, and 100 percent vested with 7 or more years of Vesting Service.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.eligibilityParticipationService.status).toBe('present');
    expect(r.provisions.eligibilityParticipationService.normalized.serviceKind).toBe('eligibility');
    expect(r.provisions.vestingService.status).toBe('present');
    expect(r.provisions.vestingService.normalized.serviceKind).toBe('vesting');
    expect(r.provisions.benefitService.status).toBe('present');
    expect(r.provisions.benefitService.normalized.serviceKind).toBe('benefit');
    const v = r.provisions.vestingScheduleDeferred;
    expect(v.status).toBe('present');
    expect(v.value).toBe('Graded: 0% <3 yrs; 20% at 3 yrs; 40% at 4 yrs; 60% at 5 yrs; 80% at 6 yrs; 100% at 7 yrs');
    expect(v.normalized.kind).toBe('graded');
    expect(v.normalized.fullVestingYears).toBe(7);
    expect(v.normalized.schedule).toEqual([
      { years: 3, percent: 0 }, { years: 3, percent: 20 }, { years: 4, percent: 40 },
      { years: 5, percent: 60 }, { years: 6, percent: 80 }, { years: 7, percent: 100 },
    ]);
  });
  it('defect 6: average compensation keeps averaging, selection, consecutive, exclusions, <5-year and partial-year rules', () => {
    const r = scrapePlanText(
      'Section 1.10 Average Monthly Compensation means the result obtained by dividing the total Compensation of a Participant during any five (5) consecutive Plan Years out of the last ten (10) Plan Years in which Compensation was highest by sixty (60). Compensation shall exclude overtime, bonuses, and severance pay. If a Participant has less than five (5) years of Service, Average Monthly Compensation shall be based on his actual years of Service. Compensation for a partial Plan Year shall be annualized.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const a = r.provisions.averageCompensation;
    expect(a.status).toBe('present');
    expect(a.normalized.averagingYears).toBe(5);
    expect(a.normalized.selectionYears).toBe(10);
    expect(a.normalized.consecutive).toBe(true);
    expect(a.normalized.divisor).toBe(60);
    expect(a.normalized.exclusions).toEqual(['overtime', 'bonuses', 'severance pay']);
    expect(a.normalized.lessThanPeriodRule).toContain('less than five (5) years of Service');
    expect(a.normalized.partialYearRule).toBe('partial yr annualized');
    expect(a.value).toContain('highest 5 consecutive yrs / 60');
    expect(a.value).toContain('excl. overtime, bonuses, severance pay');
  });
  it('defect 7: QPSA percent is never inferred from the QJSA 50% — unstated stays unstated', () => {
    const r = scrapePlanText(
      'Section 6.2 Normal Married Form. The Normal Married Form of benefit is a Qualified Joint and Survivor Annuity with a survivor annuity for the life of the spouse equal to 50 percent of the Participant\'s annuity.\n' +
      'Section 7.02 Qualified Pre-Retirement Survivor Annuity. If a vested Participant dies before his Annuity Starting Date, his surviving spouse shall receive a Qualified Pre-Retirement Survivor Annuity equal to the survivor annuity that would have been payable under the Qualified Joint and Survivor Annuity.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.normalMarriedForm.normalized.survivorPercent).toBe(50);
    const q = r.provisions.preRetirementDeathBenefit;
    expect(q.status).toBe('present');
    expect(q.value).toBe('QPSA for spouse; % not stated in plan');
    expect(q.normalized.percent).toBeNull();
    expect(q.normalized.percentStated).toBe(false);
  });
  it('defect 7: a stated QPSA percent is read as stated', () => {
    const r = scrapePlanText(
      'Section 7.02 Qualified Pre-Retirement Survivor Annuity. If a vested Participant dies before his Annuity Starting Date, his surviving spouse shall receive a Qualified Pre-Retirement Survivor Annuity equal to 50 percent of the Participant\'s accrued benefit.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const q = r.provisions.preRetirementDeathBenefit;
    expect(q.value).toBe('QPSA for spouse; 50% accrued benefit');
    expect(q.normalized.percent).toBe(50);
    expect(q.normalized.percentStated).toBe(true);
  });
  it('defect 8: mandatory, voluntary and employer contributions are three provisions; discontinued keeps rate, date and balances', () => {
    const r = scrapePlanText(
      'Section 8.1 Mandatory Participant Contributions. Each Participant shall contribute 3 percent of Compensation as a Mandatory Participant Contribution. Mandatory Participant Contributions were discontinued effective January 1, 2005; amounts contributed before that date remain credited to the Participant.\n' +
      'Section 8.2 Voluntary Contributions. A Participant may elect to make Voluntary Contributions of up to 5 percent of Compensation.\n' +
      'Section 8.3 Employer Contributions. The Employer shall contribute such amounts as are determined under the funding policy.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const m = r.provisions.mandatoryEECContributions;
    expect(m.status).toBe('present');
    expect(m.value).toBe('Mandatory EEC 3% of comp; discontinued 2005-01-01; contributions remain');
    expect(m.normalized.kind).toBe('mandatory');
    expect(m.normalized.rate).toBe(3);
    expect(m.normalized.discontinued).toBe(true);
    expect(m.normalized.discontinuedDate).toBe('2005-01-01');
    expect(m.normalized.remainsAtDopt).toBe(true);
    const v = r.provisions.voluntaryEEC;
    expect(v.status).toBe('present');
    expect(v.value).toBe('Voluntary EEC 5% of comp');
    expect(v.normalized.kind).toBe('voluntary');
    expect(v.normalized.rate).toBe(5);
  });
});

// Citation text (v0.8.0): every present provision carries its supporting
// text. Block rules return sourceText; a sentence-final period at a line
// end no longer merges with the next line's section number ("Section
// 4.03.\n4.02 Early Retirement" used to glue into a phantom "4.03.4.02"
// section, so the §4.02 sentences had no usable section and the citation
// had no quote); section numbers compare numerically in the fallback
// ("4.02" is "4.2"). Synthetic excerpts in the Blond / St. Rose forms.
describe('citation text from block rules', () => {
  it('does not merge a sentence-final period with the next section number', () => {
    const r = scrapePlanText(
      'Section 4.01 Normal Retirement: A Participant shall be eligible to receive his Normal Retirement Benefit upon attaining his Normal Retirement Date. Payment of the Normal Retirement Benefit shall commence as of his Normal Retirement Date, unless the Participant elects to postpone the commencement of his retirement benefit as provided in Section 4.03.\n' +
      '4.02 Early Retirement: A Participant who incurs a Termination of Employment prior to his Normal Retirement Date shall be eligible for an Early Retirement Benefit on the first day of the calendar month coincident with or next following the date he satisfies all of the following requirements: (a) Attained the Age of forty-five (45), and (b) Completed fifteen (15) Years of Credited Service; or (c) Completed ten (10) Years of Vesting Service, and (d) Is within ten (10) years of his Normal Retirement Date.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const p = r.provisions.earlyReducedAgeService;
    expect(p.status).toBe('present');
    expect(p.citation.section).toBe('4.02');
    expect(p.citation.text).toContain('forty-five (45)');
    expect(p.sourceText).toContain('forty-five (45)');
  });
  it('early reduced (St. Rose §4.2 form) carries its source text', () => {
    const r = scrapePlanText(
      '4.2 Early Retirement: A Participant shall be eligible for a Pension in accordance with the provisions of this Article if he has attained age fifty-five (55) and completed ten (10) or more years of Service.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const p = r.provisions.earlyReducedAgeService;
    expect(p.status).toBe('present');
    expect(p.citation.text).toContain('fifty-five (55)');
  });
  it('disability eligibility carries its source text', () => {
    const r = scrapePlanText(
      '4.04 Disability Retirement: A Participant who terminates employment due to total and permanent disability, and who has attained Age forty (40), completed ten (10) Years of Vesting Service, and who qualifies for Social Security Disability Benefits shall be eligible for a Disability Retirement Benefit.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const p = r.provisions.disabilityEligibility;
    expect(p.status).toBe('present');
    expect(p.citation.text).toContain('Social Security Disability');
  });
  it('benefit service (§1.58 hours table) carries its source text', () => {
    const r = scrapePlanText(
      '1.58 "Year of Credited Service" prior to February 1, 1976 shall be equal to the number of years and completed months elapsed from the Participant\'s Employment Commencement Date through January 31, 1976. Beginning February 1, 1976, Credited Service shall be based on Hours of Service within Plan Years as follows: Hours of Service 1,800 or More 1,350 to 1,799 1,000 to 1,349 Less than 1,000 Credited Service 1 Year 3/4 Year 1/2 Year 0.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const p = r.provisions.benefitService;
    expect(p.status).toBe('present');
    expect(p.citation.text).toContain('1,800');
  });
  it('top-heavy service and average compensation (§20.02 sub-items) carry source text', () => {
    const r = scrapePlanText(
      '20.02 Special Definitions: For purposes of this Article, the following terms shall have the following meanings: (k) "Average Monthly Compensation" shall mean one-twelfth (1/12th) of the average of a Participant\'s Compensation during the five (5) consecutive Plan Years in which his Compensation was highest. (o) "Year of Top-Heavy Service" shall mean a Year of Participation in a Plan Year in which the Plan is Top-Heavy, for a Participant who is a Non-Key Employee.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.topHeavyService.status).toBe('present');
    expect(r.provisions.topHeavyService.citation.text).toContain('Year of Top-Heavy Service');
    expect(r.provisions.topHeavyAverageCompensation.status).toBe('present');
    expect(r.provisions.topHeavyAverageCompensation.citation.text).toContain('Average Monthly Compensation');
  });
  it('deferred-vested early (§8.04 form) carries its source text', () => {
    const r = scrapePlanText(
      '8.04\nDistribution of Vested Accrued Benefit: If a Participant terminates employment for reasons other than Retirement, as provided in Article IV or death, payment of the Participant\'s Vested Accrued Benefit shall be deferred. If such a Participant was to receive a deferred Vested Accrued Benefit as provided in Section 8.04(b), he shall be eligible to elect an Early Retirement Benefit upon attainment of his Early Retirement Age.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const p = r.provisions.deferredVestedEarlyAgeService;
    expect(p.status).toBe('present');
    expect(p.citation.text).toContain('Early Retirement Benefit');
  });
  it('groups covered from the plan title carries the title as its source text', () => {
    const r = scrapePlanText(
      'NON-CONTRACT EMPLOYEES\' PENSION PLAN\nSection 1.1 Purpose. This Plan is established for the benefit of eligible employees.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    const p = r.provisions.groupsCovered;
    expect(p.status).toBe('present');
    expect(p.citation.text).toContain('NON-CONTRACT EMPLOYEES');
  });
  it('a unit-benefit table rule carries its table rows as source text', () => {
    const r = scrapePlanText(
      'Section 5.01 Normal Retirement Benefit: The annual amount of Normal Retirement Benefit payable to a Participant on the Normal Form of Retirement Benefit shall be equal to the applicable Unit Benefit in effect multiplied by the Participant\'s Credited Service in the applicable period, according to the following table:\n Hire to 2/5/82 $ 42.00\n 2/6/82 - 2/5/83 54.00\n 2/6/04 - and After 222.00\nIn excess of thirty (30) years, the benefit will be computed using the applicable Unit Benefit in effect in the thirty (30) years immediately preceding termination of employment.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.accruedBenefitFormula.citation.text).toContain('42.00');
    expect(r.provisions.accrualFactor.citation.text).toContain('222.00');
  });
});

describe('parenthetical percents and possessives (v0.8.0 actuarial suite)', () => {
  it('QPSA percent in parens after a word percent is read, never copied from the QJSA', () => {
    const r = scrapePlanText(
      '1.48 "Qualified Joint and Survivor Annuity" shall mean an annuity for the life of the Participant with a survivor annuity for the life of the spouse which is equal to seventy-five percent (75%) of the amount of the annuity payable during the joint lives of the Participant and the spouse.\n' +
      '7.02 Qualified Pre-retirement Survivor Annuity. If a Participant who has a Vested Accrued Benefit dies before his Benefit Commencement Date and is survived by a spouse, the spouse shall be entitled to a Qualified Pre-retirement Survivor Annuity equal to fifty percent (50%) of the Participant\'s Accrued Benefit.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.normalMarriedForm.status).toBe('present');
    expect(r.provisions.normalMarriedForm.value).toBe('Qualified joint + 75% survivor annuity');
    expect(r.provisions.preRetirementDeathBenefit.status).toBe('present');
    expect(r.provisions.preRetirementDeathBenefit.value).toBe('QPSA for spouse; 50% accrued benefit');
  });
  it('average-compensation divisor from a number-word with parenthetical digits', () => {
    const r = scrapePlanText(
      '1.10 "Average Monthly Compensation" shall mean the result obtained by dividing the total Compensation of a Participant during any three (3) consecutive Plan Years in which Compensation was highest by thirty-six (36).',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.averageCompensation.status).toBe('present');
    expect(r.provisions.averageCompensation.value).toBe('Avg monthly: highest 3 consecutive yrs / 36');
  });
  it('formula percent in parens after a word percent, with possessives, is read', () => {
    const r = scrapePlanText(
      '5.01 Normal Retirement Pension. The monthly pension payable for life is one and one-half percent (1.5%) of Average Monthly Compensation multiplied by Years of Benefit Service, not to exceed thirty (30) Years of Benefit Service.',
      { documentName: DOC_NAME, docIndex: 0, nlp });
    expect(r.provisions.accruedBenefitFormula.status).toBe('present');
    expect(r.provisions.accruedBenefitFormula.value).toBe('1.5% × avg comp × benefit svc; max 30 yrs');
    expect(r.provisions.accrualFactor.status).toBe('present');
    expect(r.provisions.accrualFactor.value).toBe('1.5% per yr benefit svc');
  });
});

describe('wording classes are distinct provisions, never collapsed (v0.9.0, P0-1)', () => {
  function scrape(text: string, opts: Record<string, unknown> = {}) {
    return scrapePlanText(text, { documentName: DOC_NAME, docIndex: 0, nlp, ...opts });
  }
  it('participation date: coincident with / next following / coincident with or next following are three values', () => {
    const coinc = scrape('3.1 Participation Date. An employee shall become a Participant on the first day of the month coincident with the date he satisfies the eligibility requirements.');
    const next = scrape('3.1 Participation Date. An employee shall become a Participant on the first day of the month next following the date he satisfies the eligibility requirements.');
    const both = scrape('3.1 Participation Date. An employee shall become a Participant on the first day of the month coincident with or next following the date he satisfies the eligibility requirements.');
    expect(coinc.provisions.participationDate.value).toBe('1st day of month coincident with eligibility');
    expect(next.provisions.participationDate.value).toBe('1st day of month next following eligibility');
    expect(both.provisions.participationDate.value).toBe('1st day of month coincident with or next following eligibility');
    expect(coinc.provisions.participationDate.value).not.toBe(next.provisions.participationDate.value);
    expect(next.provisions.participationDate.value).not.toBe(both.provisions.participationDate.value);
    expect(coinc.provisions.participationDate.value).not.toBe(both.provisions.participationDate.value);
    expect(coinc.provisions.participationDate.normalized).toEqual({ wordingClass: 'coincident', wording: 'first day of the month coincident with' });
    expect(both.provisions.participationDate.normalized).toEqual({ wordingClass: 'coincidentOrNextFollowing', wording: 'first day of the month coincident with or next following' });
  });
  it('NRA: later-of two alternatives is kept; bare age 65 is a different value', () => {
    const later = scrape('2.1 Normal Retirement Age means the later of age 65 or the fifth anniversary of participation in the Plan.');
    const bare = scrape('2.1 Normal Retirement Age means age 65.');
    expect(later.provisions.normalRetirementAgeService.value).toBe('Age 65 or 5th anniv. participation, if later');
    expect(bare.provisions.normalRetirementAgeService.value).toBe('Age 65');
    expect(later.provisions.normalRetirementAgeService.normalized.basis).toBe('laterOf');
    expect(later.provisions.normalRetirementAgeService.normalized.alternatives).toHaveLength(2);
    expect(bare.provisions.normalRetirementAgeService.normalized.basis).toBe('age');
  });
  it('eligibility keeps all three conditions, with parenthetical digits and a service qualifier', () => {
    const r = scrape('3.1 Eligibility. Each Employee shall become a Participant after attaining age 21 and completing one (1) Year of Eligibility Service with at least 1,000 Hours of Service.');
    expect(r.provisions.eligibilityRequirements.value).toBe('Age 21; 1 yr service; (1,000 hrs)');
    const words = scrape('3.1 Eligibility. An Employee who has attained age twenty-one (21) and completed one (1) Year of Eligibility Service is eligible to participate.');
    expect(words.provisions.eligibilityRequirements.value).toBe('Age 21; 1 yr service');
    const plain = scrape('3.1 Eligibility. All employees who have attained age 21 and who have completed one year of service with at least 1,000 Hours of Service are eligible to participate.');
    expect(plain.provisions.eligibilityRequirements.value).toBe('Age 21; 1 yr service; (1,000 hrs)');
  });
  it('eligibility keeps the hours condition when "of service" is left off (STILL_THERE P0)', () => {
    // Regression: "with 1,000 hours" (bare) used to drop the hours
    // condition — the hours reader required "hours of service". The
    // value keeps all three conditions, in the established style:
    // age 21, one year of eligibility service, 1,000 hours.
    const r = scrape('3.1 Eligibility. An Employee shall become eligible to participate after attaining age twenty-one (21) and completing one (1) Year of Eligibility Service with 1,000 hours.');
    expect(r.provisions.eligibilityRequirements.value).toBe('Age 21; 1 yr service; (1,000 hrs)');
    expect(r.provisions.eligibilityRequirements.normalized.logic).toBe('and');
    expect(r.provisions.eligibilityRequirements.normalized.materialConditions).toEqual([
      { kind: 'age', value: 21 },
      { kind: 'service', serviceKind: 'eligibility', years: 1 },
      { kind: 'hours', value: 1000 },
    ]);
    // Hours before years, word-only numbers, no comma, "or more".
    const reordered = scrape('3.1 Eligibility. Each Employee shall become eligible to participate after completing one thousand hours and attaining age twenty-one and completing one Year of Eligibility Service.');
    expect(reordered.provisions.eligibilityRequirements.value).toBe('Age 21; 1 yr service; (1,000 hrs)');
    const digits = scrape('3.1 Eligibility. An Employee shall become eligible to participate after attaining age 21 and completing 1 Year of Eligibility Service with 1000 hours.');
    expect(digits.provisions.eligibilityRequirements.value).toBe('Age 21; 1 yr service; (1,000 hrs)');
    const parens = scrape('3.1 Eligibility. An Employee shall become eligible to participate after attaining age 21 and completing one (1) Year of Eligibility Service with one thousand (1,000) hours.');
    expect(parens.provisions.eligibilityRequirements.value).toBe('Age 21; 1 yr service; (1,000 hrs)');
    const orMore = scrape('3.1 Eligibility. An Employee shall become eligible to participate after attaining age 21 and completing one Year of Service with 1,000 or more hours.');
    expect(orMore.provisions.eligibilityRequirements.value).toBe('Age 21; 1 yr service; (1,000 hrs)');
    const fifteen = scrape('3.1 Eligibility. An Employee shall become eligible to participate after attaining age 21 and completing one Year of Service with fifteen hundred hours.');
    expect(fifteen.provisions.eligibilityRequirements.value).toBe('Age 21; 1 yr service; (1,500 hrs)');
    // OR between age and service still reads, with the hours joined by "and".
    const or = scrape('3.1 Eligibility. An Employee shall become eligible to participate after attaining age 21 or completing one (1) Year of Eligibility Service with 1,000 hours.');
    expect(or.provisions.eligibilityRequirements.value).toBe('Age 21 OR 1 yr service; (1,000 hrs)');
    expect(or.provisions.eligibilityRequirements.normalized.logic).toBe('mixed');
    // Hours before age with OR: the connector is still read (OR is symmetric).
    const hoursOr = scrape('3.1 Eligibility. Each Employee shall become eligible to participate after completing 1,000 hours or attaining age 21.');
    expect(hoursOr.provisions.eligibilityRequirements.value).toBe('Age 21 OR (1,000 hrs)');
    // A work schedule is not an hours threshold.
    const sched = scrape('3.1 Eligibility. An Employee who is regularly scheduled to work 30 hours per week shall become eligible to participate after attaining age 21.');
    expect(sched.provisions.eligibilityRequirements.value).toBe('Age 21');
    // A condition that cannot be reconstructed is declined, never
    // emitted as a partial value — and the decline reads AMBIGUOUS,
    // not missing (v0.11.0, requirement 4): the sentence was found,
    // its content conflicts, and the reviewer resolves it. The
    // citation is the sentence itself; no value is picked.
    const conflictHrs = scrape('3.1 Eligibility. An Employee shall become eligible to participate after attaining age 21 and completing one Year of Service with five (6) hours.');
    expect(conflictHrs.provisions.eligibilityRequirements.status).toBe('ambiguous');
    expect(conflictHrs.provisions.eligibilityRequirements.value).toBeNull();
    expect(conflictHrs.provisions.eligibilityRequirements.note).toContain('hours word/digit disagreement');
    expect(conflictHrs.provisions.eligibilityRequirements.citation.text).toContain('five (6) hours');
    const conflictAge = scrape('3.1 Eligibility. An Employee shall become eligible to participate after attaining age twenty-one (22) and completing one Year of Service.');
    expect(conflictAge.provisions.eligibilityRequirements.status).toBe('ambiguous');
    expect(conflictAge.provisions.eligibilityRequirements.note).toContain('age word/digit disagreement');
    const conflictYrs = scrape('3.1 Eligibility. An Employee shall become eligible to participate after attaining age 21 and completing five (6) Years of Service with 1,000 Hours of Service.');
    expect(conflictYrs.provisions.eligibilityRequirements.status).toBe('ambiguous');
    expect(conflictYrs.provisions.eligibilityRequirements.note).toContain('years-of-service word/digit disagreement');
    const fragment = scrape('3.1 Eligibility. An Employee shall become eligible to participate after attaining age 21 and completing one Year of Service with one thousand five hundred hours.');
    expect(fragment.provisions.eligibilityRequirements.status).toBe('ambiguous');
    expect(fragment.provisions.eligibilityRequirements.note).toContain('hours phrase stated but not resolved');
    // Mixed logic stated out of canonical order cannot be written as
    // a flat canonical string without changing the grouping: declined.
    const mixedOut = scrape('3.1 Eligibility. An Employee shall become eligible to participate after attaining age 21 or completing 1,000 hours and completing one (1) Year of Eligibility Service.');
    expect(mixedOut.provisions.eligibilityRequirements.status).toBe('ambiguous');
    expect(mixedOut.provisions.eligibilityRequirements.note).toContain('mixed AND/OR grouping');
    // A decline never outranks a resolved reading: a clean sentence
    // elsewhere in the document still wins over a declined one.
    const cleanWins = scrape('3.1 Eligibility. An Employee shall become eligible to participate after attaining age 21 and completing one Year of Service with five (6) hours. 3.2 Eligibility. An Employee shall become eligible to participate after attaining age 21 and completing one (1) Year of Eligibility Service with 1,000 hours.');
    expect(cleanWins.provisions.eligibilityRequirements.status).toBe('present');
    expect(cleanWins.provisions.eligibilityRequirements.value).toBe('Age 21; 1 yr service; (1,000 hrs)');
  });
  it('voluntary EMPLOYER contributions are not voluntary EMPLOYEE contributions', () => {
    // "The Employer may contribute voluntarily" names the EMPLOYER's
    // contribution — a different provision, not evidence about
    // voluntary EMPLOYEE contributions. The honest answer is N/A
    // (no voluntary employee-contribution provision), not missing:
    // a related term blocks N/A only when it names the provision
    // itself. Same for a bare "voluntary" in unrelated boilerplate
    // ("voluntary or involuntary" assignment, St. Rose
    // anti-alienation) and for a Form 5300 question ("Does the plan
    // allow voluntary deductible employee contributions?"), which
    // asks whether the provision exists and never states it.
    const er = scrape('8.01 Employer Contributions. The Employer may contribute voluntarily to the Plan.');
    expect(er.provisions.voluntaryEEC.status).toBe('notApplicable');
    expect(er.provisions.mandatoryEECContributions.status).toBe('missing');
    const q = scrape('13 Employee contributions: (a) (i) Does the plan allow voluntary deductible employee contributions? .', { documentType: 'full plan document' });
    expect(q.provisions.voluntaryEEC.status).toBe('notApplicable');
    const ee = scrape('9.01 Voluntary Contributions. Employees may contribute voluntarily to the Plan up to 5 percent of Compensation.');
    expect(ee.provisions.voluntaryEEC.status).toBe('present');
    expect(ee.provisions.voluntaryEEC.value).toBe('Voluntary EEC 5% of comp');
    const eeWords = scrape('9.01 Voluntary Contributions. Employees may contribute voluntarily to the Plan up to five percent of Compensation.');
    expect(eeWords.provisions.voluntaryEEC.value).toBe('Voluntary EEC 5% of comp');
    const noun = scrape('9.01 Voluntary Contributions. Voluntary participant contributions are permitted.');
    expect(noun.provisions.voluntaryEEC.status).toBe('present');
  });
  it('after-tax participant contributions are not read as N/A — they are missing for human review', () => {
    const r = scrape('9.01 Participant Contributions. After-tax contributions by Participants are permitted up to 5 percent of Compensation.');
    expect(r.provisions.voluntaryEEC.status).toBe('missing');
  });
  it('percents written only in words, with no parenthetical digits, are read generally', () => {
    const f = scrape('5.1 Normal Retirement Pension. The Pension shall be equal to one and one-half percent of Average Monthly Compensation multiplied by Years of Service.');
    expect(f.provisions.accruedBenefitFormula.value).toBe('1.5% × avg comp × benefit svc');
    expect(f.provisions.accrualFactor.value).toBe('1.5% per yr benefit svc');
    const f2 = scrape('5.1 Normal Retirement Pension. The Pension shall be equal to two percent of Average Monthly Compensation multiplied by Years of Service.');
    expect(f2.provisions.accruedBenefitFormula.value).toBe('2% × avg comp × benefit svc');
    const f3 = scrape('5.1 Normal Retirement Pension. The Pension shall be equal to one and one-quarter percent of Average Monthly Compensation multiplied by Years of Service.');
    expect(f3.provisions.accruedBenefitFormula.value).toBe('1.25% × avg comp × benefit svc');
    const q = scrape('7.02 Qualified Pre-retirement Survivor Annuity. If a Participant dies before his Benefit Commencement Date and is survived by a spouse, the spouse shall be entitled to a Qualified Pre-retirement Survivor Annuity equal to fifty percent of the Participant\u2019s Accrued Benefit.');
    expect(q.provisions.preRetirementDeathBenefit.value).toBe('QPSA for spouse; 50% accrued benefit');
    const avg = scrape('1.10 Average Monthly Compensation shall mean the result obtained by dividing the total Compensation during any seven consecutive Plan Years in which Compensation was highest by eighty-four.');
    expect(avg.provisions.averageCompensation.value).toBe('Avg monthly: highest 7 consecutive yrs / 84');
  });
  it('general number readers: word/digit disagreement is a conflict, never a pick', () => {
    expect(yearsOfServiceValue('five (6) years of service')).toBe(null);
    expect(yearsOfServiceValue('one (1) year of eligibility service')).toBe(1);
    expect(yearsOfServiceValue('ten or more years of credited service')).toBe(10);
    expect(hoursOfServiceNumber('at least one thousand (1,000) hours of service')).toBe(1000);
    expect(hoursOfServiceNumber('one (1) hour of service')).toBe(null);
    expect(readPercent('two and three-quarters percent')).toBe(2.75);
    expect(readPercent('seventy-five percent')).toBe(75);
    expect(matchPercent('fifty percent (50%) of the amount', 'of\\s+(?:the\\s+)?(?:amount|annuity)')).toBe(null);
  });
  it('hours reader: bare hours, word forms, schedules, conflicts (STILL_THERE P0)', () => {
    // Bare "N hours" — the "of service" qualifier is routinely left
    // off in eligibility sentences.
    expect(hoursOfServiceNumber('with 1,000 hours')).toBe(1000);
    expect(hoursOfServiceNumber('with 1000 hours')).toBe(1000);
    expect(hoursOfServiceNumber('one thousand hours')).toBe(1000);
    expect(hoursOfServiceNumber('one thousand (1,000) hours')).toBe(1000);
    expect(hoursOfServiceNumber('fifteen hundred hours')).toBe(1500);
    expect(hoursOfServiceNumber('1,000 or more hours')).toBe(1000);
    expect(hoursOfServiceNumber('1,000 or more Hours of Service')).toBe(1000);
    // A work schedule is not a threshold.
    expect(hoursOfServiceNumber('40 hours per week')).toBe(null);
    expect(hoursOfServiceNumber('thirty hours per week')).toBe(null);
    expect(hoursOfServiceNumber('30 hours a week')).toBe(null);
    // Word/digit disagreement is a conflict, never a pick.
    expect(hoursOfServiceNumber('five (6) hours')).toBe(null);
    expect(hoursOfServiceNumber('five (6) Hours of Service')).toBe(null);
    // A longer written number is never read from its tail.
    expect(hoursOfServiceNumber('one thousand five hundred hours')).toBe(null);
    expect(yearsOfServiceValue('one thousand five hundred years of service')).toBe(null);
    expect(yearsOfServiceValue('fifteen hundred years of service')).toBe(1500);
    // A qualified reading wins over a bare schedule in the same sentence.
    expect(hoursOfServiceNumber('40 hours per week and 1,000 Hours of Service')).toBe(1000);
  });
});

describe('N/A classification needs a documented basis (v0.9.0, P0-3)', () => {
  function scrape(text: string, opts: Record<string, unknown> = {}) {
    return scrapePlanText(text, { documentName: DOC_NAME, docIndex: 0, nlp, ...opts });
  }
  it('an explicit "no such provision" sentence carries its text, section and basis', () => {
    const r = scrape('5.4 Cash Balance. The Plan is not a Cash Balance Plan.');
    const a = r.provisions.cashBalanceInitialBalance;
    expect(a.status).toBe('notApplicable');
    expect(a.sourceText).toBe('The Plan is not a Cash Balance Plan.');
    expect(a.naBasis).toEqual({ kind: 'explicit', text: 'The Plan is not a Cash Balance Plan.', section: '5.4', documentTypeEstablished: true });
    expect(hasDocumentedNaBasis(a)).toBe(true);
  });
  it('a full plan document with no cash-balance terms is N/A with an established document-search basis', () => {
    const r = scrape('5.1 Normal Retirement Pension. The Pension shall be equal to 1.5 percent of Average Monthly Compensation multiplied by Years of Service.', { documentType: 'full plan document' });
    const a = r.provisions.cashBalanceInitialBalance;
    expect(a.status).toBe('notApplicable');
    expect(a.naBasis.kind).toBe('documentSearch');
    expect(a.naBasis.documentTypeEstablished).toBe(true);
    expect(a.naBasis.text).toContain('full-document search');
    expect(a.normalized.affirmativeEvidence).toContain('no cash-balance provision');
    expect(hasDocumentedNaBasis(a)).toBe(true);
  });
  it('amendment silence is never N/A', () => {
    const r = scrape('5.1 Normal Retirement Pension. Effective January 1, 2015, the Pension shall be equal to 1.25 percent of Average Monthly Compensation multiplied by Years of Service.', { documentType: 'amendment' });
    expect(r.provisions.accruedBenefitFormula.status).toBe('present');
    expect(r.provisions.cashBalanceInitialBalance.status).toBe('missing');
    expect(r.provisions.voluntaryEEC.status).toBe('missing');
  });
  it('a document search with the document type not established is recorded but NOT sufficient', () => {
    const r = scrape('5.1 Normal Retirement Pension. The Pension shall be equal to 1.5 percent of Average Monthly Compensation multiplied by Years of Service.');
    const a = r.provisions.cashBalanceInitialBalance;
    expect(a.status).toBe('notApplicable');
    expect(a.naBasis.documentTypeEstablished).toBe(false);
    expect(a.normalized).toBe(null);
    expect(a.operativeText).toBe(null);
    expect(hasDocumentedNaBasis(a)).toBe(false);
  });
  it('a related term blocks the N/A only when it names the provision itself', () => {
    // A Committee-directed cash-out is not a participant-elected
    // lump sum (St. Rose §2(b) / cash-out; v0.8.0 baseline: N/A) —
    // the related guard needs an election/option phrase, not any
    // lump-sum mention. A lump-sum OPTION named as such still blocks
    // the N/A: the provision may exist under that name, for the
    // human to judge. A beneficiary's election is not the
    // participant's (Blond §6.04: "a beneficiary or surviving spouse
    // may elect to receive his benefits as a single lump sum
    // payment" — a death-benefit form, not the participant's
    // consensual lump sum).
    const r = scrape('5.2 Cash-Out. The Committee may direct that a Participant\u2019s vested benefit be paid in a lump sum if its value is less than $3,500.', { documentType: 'full plan document' });
    expect(r.provisions.consensualLumpSum.status).toBe('notApplicable');
    const rOpt = scrape('6.04 Lump Sum Option. The lump sum option is described in Section 6.05.', { documentType: 'full plan document' });
    expect(rOpt.provisions.consensualLumpSum.status).toBe('missing');
    const rBen = scrape('6.04 Payment of Small Amounts. A beneficiary or surviving spouse may elect to receive his benefits as a single lump sum payment that is the actuarial equivalent of the benefit otherwise payable.', { documentType: 'full plan document' });
    expect(rBen.provisions.consensualLumpSum.status).toBe('notApplicable');
    const r2 = scrape('9.01 Transfers. Transfer of employment between divisions does not affect participation.', { documentType: 'full plan document' });
    expect(r2.provisions.transferProvisions.status).toBe('missing');
    const r3 = scrape('1.20 Compensation. Compensation does not include amounts transferred from another plan.', { documentType: 'full plan document' });
    expect(r3.provisions.transferProvisions.status).toBe('missing');
    const r4 = scrape('9.01 Transfers. A Participant may transfer his benefit to another qualified plan.', { documentType: 'full plan document' });
    expect(r4.provisions.transferProvisions.status).toBe('present');
    expect(r4.provisions.transferProvisions.value).toBe('Transfers per plan');
  });
  it('hasDocumentedNaBasis: bare audit line never counts; legacy quoted text counts', () => {
    expect(hasDocumentedNaBasis({ status: 'notApplicable', value: 'N/A', audit: ['D1: no provision'] })).toBe(false);
    expect(hasDocumentedNaBasis({ status: 'notApplicable', value: 'N/A', normalized: { affirmativeEvidence: 'No cash-balance formula in §5.' } })).toBe(true);
    expect(hasDocumentedNaBasis({ status: 'notApplicable', value: 'N/A', sourceText: 'The Plan is not a Cash Balance Plan.' })).toBe(true);
    expect(hasDocumentedNaBasis({ status: 'notApplicable', value: 'N/A', naBasis: { kind: 'documentSearch', text: 'D1: no provision — none found', section: null, documentTypeEstablished: false } })).toBe(false);
    expect(hasDocumentedNaBasis({ status: 'present', value: 'Age 65' })).toBe(false);
    expect(hasDocumentedNaBasis(null)).toBe(false);
  });
  it('hasDocumentedNaBasis: defect 4 (v0.10.0, gap A) — a document-search basis needs the column confirmed read in full', () => {
    const searched = { status: 'notApplicable', value: 'N/A', naBasis: { kind: 'documentSearch', text: 'D1: no provision — none found (full-document search)', section: null, documentTypeEstablished: true } };
    const explicit = { status: 'notApplicable', value: 'N/A', naBasis: { kind: 'explicit', text: 'The Plan is not a Cash Balance Plan.', section: '5.4', documentTypeEstablished: true } };
    const legacy = { status: 'notApplicable', value: 'N/A', normalized: { affirmativeEvidence: 'No cash-balance formula in §5.' } };
    expect(hasDocumentedNaBasis(searched)).toBe(true);
    expect(hasDocumentedNaBasis(searched, { readComplete: true })).toBe(true);
    expect(hasDocumentedNaBasis(searched, { readComplete: false })).toBe(false);
    expect(hasDocumentedNaBasis(searched, {})).toBe(false);
    expect(hasDocumentedNaBasis(legacy, { readComplete: true })).toBe(true);
    expect(hasDocumentedNaBasis(legacy, { readComplete: false })).toBe(false);
    expect(hasDocumentedNaBasis(explicit, { readComplete: false })).toBe(true);
  });
});

describe('early unreduced is not read as reduced (v0.9.0, E02)', () => {
  function scrape(text: string, opts: Record<string, unknown> = {}) {
    return scrapePlanText(text, { documentName: DOC_NAME, docIndex: 0, nlp, ...opts });
  }
  it('"unreduced" contains "reduced" — the early-unreduced rule still fires', () => {
    const r = scrape('3.2 Early Retirement. A Participant who has attained age 60 and completed thirty (30) Years of Service shall be eligible for an Early Retirement Pension unreduced.');
    expect(r.provisions.earlyUnreducedAgeService.status).toBe('present');
    expect(r.provisions.earlyUnreducedAgeService.value).toBe('Age 60; 30 yrs service');
    expect(r.provisions.earlyReducedAgeService.status).toBe('missing');
  });
  it('"without reduction" is unreduced, never reduced', () => {
    const r = scrape('3.2 Early Retirement. A Participant who has attained age 62 and completed twenty-five (25) Years of Service shall be eligible for an Early Retirement Pension without reduction.');
    expect(r.provisions.earlyUnreducedAgeService.status).toBe('present');
    expect(r.provisions.earlyUnreducedAgeService.value).toBe('Age 62; 25 yrs service');
    expect(r.provisions.earlyReducedAgeService.status).toBe('missing');
  });
  it('a genuinely reduced sentence is not unreduced', () => {
    const r = scrape('3.2 Early Retirement. A Participant who has attained age 55 and completed ten (10) Years of Vesting Service shall be eligible for an Early Retirement Pension reduced by one-fifteenth for each year before age 65.');
    expect(r.provisions.earlyUnreducedAgeService.status).not.toBe('present');
    expect(r.provisions.earlyReducedAgeService.status).toBe('missing');
  });
  it('a normal-retirement sentence mentioning "unreduced" is still read as NRA', () => {
    const r = scrape('2.1 Normal Retirement Age. A Participant\u2019s Normal Retirement Age is age 65, and his benefit shall be payable unreduced.');
    expect(r.provisions.normalRetirementAgeService.status).toBe('present');
    expect(r.provisions.normalRetirementAgeService.value).toBe('Age 65');
  });
  it('hasReductionWord: unreduced phrasings are not reductions', () => {
    expect(hasReductionWord('unreduced')).toBe(false);
    expect(hasReductionWord('without reduction')).toBe(false);
    expect(hasReductionWord('no reduction')).toBe(false);
    expect(hasReductionWord('subsidized early retirement')).toBe(false);
    expect(hasReductionWord('reduced by 1/15 per month')).toBe(true);
    expect(hasReductionWord('actuarial reduction')).toBe(true);
    expect(hasReductionWord('age 65')).toBe(false);
  });
  it('a benefit-eligibility threshold is not a vesting-service crediting rule (f11)', () => {
    const only = scrape('3.2 Early Retirement. A Participant who has attained age fifty-five (55) and completed ten (10) Years of Vesting Service shall be eligible for an Early Retirement Pension if he retires before his Normal Retirement Date.');
    expect(only.provisions.vestingService.status).toBe('missing');
    expect(only.provisions.earlyReducedAgeService.status).toBe('present');
    // v0.11.3 (R5-02/3): the kind is kept — "Years of Vesting Service"
    // reads "10 yrs vesting svc", never the kind-less "10 yrs service".
    expect(only.provisions.earlyReducedAgeService.value).toBe('Age 55; 10 yrs vesting svc');
    const both = scrape(
      '1.61 "Year of Vesting Service" shall mean a Vesting Computation Period during which an Employee has completed at least one thousand (1,000) Hours of Service.\n' +
      '3.2 Early Retirement. A Participant who has attained age fifty-five (55) and completed ten (10) Years of Vesting Service shall be eligible for an Early Retirement Pension if he retires before his Normal Retirement Date.');
    expect(both.provisions.vestingService.status).toBe('present');
    expect(both.provisions.vestingService.value).toBe('1,000 hrs in 12-mo period');
  });
});

describe('recall regressions on the sample plans (v0.9.0, integration)', () => {
  function scrape(text: string, opts: Record<string, unknown> = {}) {
    return scrapePlanText(text, { documentName: DOC_NAME, docIndex: 0, nlp, ...opts });
  }
  it('explicit removal is N/A with an explicit basis; longest phrase wins (E02)', () => {
    const r = scrape('3.2 Early Retirement. The Plan provides no unreduced Early Retirement Pension.', { documentType: 'full plan document' });
    expect(r.provisions.earlyUnreducedAgeService.status).toBe('notApplicable');
    expect(r.provisions.earlyUnreducedAgeService.naBasis.kind).toBe('explicit');
    expect(r.provisions.earlyUnreducedAgeService.naBasis.text).toContain('provides no unreduced Early Retirement Pension');
    // Longest phrase wins: the reduced benefit is NOT removed by this
    // sentence (its phrase is a substring of the unreduced one).
    expect(r.provisions.earlyReducedAgeService.status).toBe('missing');
    const d = scrape('4.04 Disability. The Plan does not provide a disability pension.', { documentType: 'full plan document' });
    expect(d.provisions.disabilityEligibility.status).toBe('notApplicable');
    expect(d.provisions.disabilityEligibility.naBasis.kind).toBe('explicit');
    const l = scrape('6.04 Lump Sum. No lump sum option is provided under the Plan.', { documentType: 'full plan document' });
    expect(l.provisions.consensualLumpSum.status).toBe('notApplicable');
  });
  it('explicit removal: a cap is not a removal; an exception is not a removal', () => {
    const cap = scrape('6.04 Lump Sum. The Plan provides no lump sum in excess of $5,000.', { documentType: 'full plan document' });
    // v0.11.4 (D3, outcome 5): a cap sentence is ambiguous, never N/A
    // and never silently dropped — the reviewer reads the sentence.
    // The old expectation ('missing') predates the tail inspection.
    expect(cap.provisions.consensualLumpSum.status).toBe('ambiguous');
    const exc = scrape('3.2 Early Retirement. The Plan provides no benefit except an unreduced Early Retirement Pension.', { documentType: 'full plan document' });
    expect(exc.provisions.earlyUnreducedAgeService.status).not.toBe('notApplicable');
  });
  it('a grandfather threshold is not the vesting-service crediting rule (Blond §7.02(d))', () => {
    const both = scrape(
      '1.61 "Year of Vesting Service" shall mean a Vesting Computation Period during which an Employee has completed at least one thousand (1,000) Hours of Service.\n' +
      '7.02(d) This Section shall not apply to a Former Participant who terminated employment prior to August 23, 1984 unless: (1) Such Former Participant had at least one (1) Hour of Service in the first Plan Year beginning on or after January 1, 1976; (2) Such Former Participant had at least ten (10) Years of Vesting Service under the Plan.');
    expect(both.provisions.vestingService.status).toBe('present');
    expect(both.provisions.vestingService.value).toBe('1,000 hrs in 12-mo period');
  });
  it('an eligibility-conditions list is not the vesting-service crediting rule (Blond §4.02)', () => {
    const both = scrape(
      '1.61 "Year of Vesting Service" shall mean a Vesting Computation Period during which an Employee has completed at least one thousand (1,000) Hours of Service.\n' +
      '4.02 Early Retirement: A Participant shall be eligible for an Early Retirement Benefit on the first day of the calendar month coincident with or next following the date he satisfies all of the following requirements: (a) Attained the Age of forty-five (45), and (b) Completed fifteen (15) Years of Credited Service; or (c) Completed ten (10) Years of Vesting Service, and (d) Is within ten (10) years of his Normal Retirement Date.');
    expect(both.provisions.vestingService.status).toBe('present');
    expect(both.provisions.vestingService.value).toBe('1,000 hrs in 12-mo period');
  });
  it('a top-heavy-conditioned deferred-vested sentence is not the general rule (St. Rose §6.2(c))', () => {
    const r = scrape(
      '4.4 Deferred Vested Pension. A Participant who terminates employment after completing five (5) years of Service shall be eligible for a Deferred Vested Pension payable at Age 65.\n' +
      '6.2(c) Top-Heavy Minimum Vesting. A Participant shall be eligible for a Deferred Vested Pension if his employment is terminated in a Plan Year in which the Plan is a Top-Heavy Plan and he has completed two (2) years of Service.');
    expect(r.provisions.deferredVestedNormalAgeService.status).toBe('present');
    expect(r.provisions.deferredVestedNormalAgeService.value).toBe('Age 65; 5 yrs service');
  });
  it('related terms in other plans or Code cross-references do not block N/A (Blond)', () => {
    const c = scrape('20.01 Top-Heavy. If such group maintains more than one qualified retirement plan that is integrated with social security, only a single integration level shall be applicable to each participant. The integration level for each participant shall be prorated in each such integrated plan.', { documentType: 'full plan document' });
    expect(c.provisions.coveredCompensationIntegrated.status).toBe('notApplicable');
    const s = scrape('8.03 Vesting. A Participant\u2019s vested benefit shall not be forfeited in the case of a suspension of benefits under Code Section 411(a)(3)(B).', { documentType: 'full plan document' });
    expect(s.provisions.suspensionOfBenefits.status).toBe('notApplicable');
    // "no reduction in vested benefits" (top-heavy) is not an
    // unreduced early retirement benefit.
    const u = scrape('20.06 Top-Heavy. Further, no reduction in vested benefits may occur in the event the Plan\u2019s status as Top-Heavy changes for any Plan Year.', { documentType: 'full plan document' });
    expect(u.provisions.earlyUnreducedAgeService.status).toBe('notApplicable');
  });
});

// v0.10.0 defect 1 — Normal Retirement Age: preserve ALL alternatives.
// v0.9.0 fixed later-of alternatives generally, but the anniversary
// reader only accepted "anniversary of <basis>" with the basis word
// immediately after "of": any intervening words ("his", "the date on
// which ... became a Participant", "commencement of") dropped the
// second alternative, "Entry Date" and "the Plan" were not bases at
// all, and a compound ordinal ("twenty-first") was misread as "first"
// — a wrong number, not a missing one.
describe('v0.10.0 defect 1: NRA alternatives — every wording of the second alternative', () => {
  function scrape(text: string, opts: Record<string, unknown> = {}) {
    return scrapePlanText(text, { documentName: DOC_NAME, docIndex: 0, nlp, ...opts });
  }
  it('the task example: "fifth anniversary of participation commencement" keeps both alternatives', () => {
    const r = scrape('Section 3.1 Normal Retirement Age. Normal Retirement Age means the later of age 65 or the fifth anniversary of participation commencement.');
    const a = r.provisions.normalRetirementAgeService;
    expect(a.status).toBe('present');
    expect(a.value).toBe('Age 65 or 5th anniv. participation, if later');
    expect(a.normalized.basis).toBe('laterOf');
    expect(a.normalized.alternatives).toEqual([
      { kind: 'age', value: 65, age: 65 },
      { kind: 'anniversary', value: 5, years: 5, basis: 'participation' },
    ]);
  });
  it('"fifth anniversary of the date on which the Participant first became a Participant" is a participation anniversary', () => {
    const r = scrape('Section 3.1 Normal Retirement Age. Normal Retirement Age means the later of age 65 or the fifth anniversary of the date on which the Participant first became a Participant.');
    const a = r.provisions.normalRetirementAgeService;
    expect(a.status).toBe('present');
    expect(a.value).toBe('Age 65 or 5th anniv. participation, if later');
    expect(a.normalized.alternatives[1]).toEqual({ kind: 'anniversary', value: 5, years: 5, basis: 'participation' });
  });
  it('"tenth anniversary of his Entry Date" is an entry-date anniversary, not a dropped alternative', () => {
    const r = scrape('Section 3.1 Normal Retirement Age. Normal Retirement Age shall be the later of age 65 or the tenth anniversary of his Entry Date.');
    const a = r.provisions.normalRetirementAgeService;
    expect(a.status).toBe('present');
    expect(a.value).toBe('Age 65 or 10th anniv. entry date, if later');
    expect(a.normalized.alternatives[1]).toEqual({ kind: 'anniversary', value: 10, years: 10, basis: 'entry date' });
  });
  it('"fifth anniversary of his participation in the Plan" keeps the alternative', () => {
    const r = scrape('Section 3.1 Normal Retirement Age. Normal Retirement Age means the later of age 65 or the fifth anniversary of his participation in the Plan.');
    const a = r.provisions.normalRetirementAgeService;
    expect(a.value).toBe('Age 65 or 5th anniv. participation, if later');
    expect(a.normalized.alternatives[1].basis).toBe('participation');
  });
  it('"fifth anniversary of the commencement of his participation" keeps the alternative', () => {
    const r = scrape('Section 3.1 Normal Retirement Age. Normal Retirement Age means the later of age 65 or the fifth anniversary of the commencement of his participation.');
    const a = r.provisions.normalRetirementAgeService;
    expect(a.value).toBe('Age 65 or 5th anniv. participation, if later');
  });
  it('"tenth anniversary of the Plan" is a plan anniversary', () => {
    const r = scrape('Section 3.1 Normal Retirement Age. Normal Retirement Age means the later of age 65 or the tenth anniversary of the Plan.');
    const a = r.provisions.normalRetirementAgeService;
    expect(a.value).toBe('Age 65 or 10th anniv. plan, if later');
    expect(a.normalized.alternatives[1]).toEqual({ kind: 'anniversary', value: 10, years: 10, basis: 'plan' });
  });
  it('"twenty-first anniversary" is 21, never 1st', () => {
    const r = scrape('Section 3.1 Normal Retirement Age. Normal Retirement Age means the later of age 65 or the twenty-first anniversary of participation.');
    const a = r.provisions.normalRetirementAgeService;
    expect(a.value).toBe('Age 65 or 21st anniv. participation, if later');
    expect(a.normalized.alternatives[1].years).toBe(21);
  });
  it('"10 years of participation" is a participation alternative, not a dropped one', () => {
    const r = scrape('Section 3.1 Normal Retirement Age. Normal Retirement Age means the later of age 65 or 10 years of participation.');
    const a = r.provisions.normalRetirementAgeService;
    expect(a.value).toBe('Age 65 or 10 yrs participation, if later');
    expect(a.normalized.alternatives[1]).toEqual({ kind: 'participation', value: 10, years: 10 });
  });
  it('ordinal words: compounds are tens + units, and a word/digit disagreement states no number', () => {
    expect(ordinalWordValue('fifth')).toBe(5);
    expect(ordinalWordValue('twenty-first')).toBe(21);
    expect(ordinalWordValue('twenty first')).toBe(21);
    expect(ordinalWordValue('5')).toBe(5);
    expect(ordinalWordValue('first')).toBe(1);
    expect(ordinalWordValue('banana')).toBeNull();
    const conflict = parseRetirementAlternatives('Normal Retirement Age means the later of age 65 or the fifth (6th) anniversary of participation.');
    expect(conflict.alternatives).toHaveLength(1);
    expect(conflict.alternatives[0]).toEqual({ kind: 'age', value: 65, age: 65 });
  });
});

// v0.10.0 defect 2 — Eligibility: extract every material condition and
// preserve AND/OR logic. The old rule joined all conditions with "; ",
// which reads as AND: a plan where age 21 OR one year of service
// suffices was reported as if both were required.
describe('v0.10.0 defect 2: eligibility keeps AND/OR logic', () => {
  function scrape(text: string, opts: Record<string, unknown> = {}) {
    return scrapePlanText(text, { documentName: DOC_NAME, docIndex: 0, nlp, ...opts });
  }
  it('OR: age 21 OR one year of service is not "age 21 AND one year"', () => {
    const r = scrape('Section 2.1 Eligibility. Each Employee shall become a Participant after attaining age 21 or completing one (1) Year of Eligibility Service.');
    const a = r.provisions.eligibilityRequirements;
    expect(a.status).toBe('present');
    expect(a.value).toBe('Age 21 OR 1 yr service');
    expect(a.normalized.logic).toBe('or');
    expect(a.normalized.materialConditions).toEqual([
      { kind: 'age', value: 21 },
      { kind: 'service', serviceKind: 'eligibility', years: 1 },
    ]);
  });
  it('AND in words: age twenty-one and one year with one thousand hours keeps all three', () => {
    const r = scrape('Section 2.1 Eligibility. Each Employee shall be eligible to participate after attaining age twenty-one and completing one Year of Eligibility Service with at least one thousand Hours of Service.');
    const a = r.provisions.eligibilityRequirements;
    expect(a.status).toBe('present');
    expect(a.value).toBe('Age 21; 1 yr service; (1,000 hrs)');
    expect(a.normalized.logic).toBe('and');
  });
  it('OR with hours: age 21 OR 1,000 hours', () => {
    const r = scrape('Section 2.1 Eligibility. An Employee shall become a Participant upon attaining age 21 or completing 1,000 Hours of Service in a Plan Year.');
    const a = r.provisions.eligibilityRequirements;
    expect(a.value).toBe('Age 21 OR (1,000 hrs)');
    expect(a.normalized.logic).toBe('or');
  });
  it('mixed: age AND years OR hours keeps both connectors as written', () => {
    const r = scrape('Section 2.1 Eligibility. Each Employee shall be eligible to participate after attaining age 21 and completing one Year of Eligibility Service or completing 1,000 Hours of Service.');
    const a = r.provisions.eligibilityRequirements;
    expect(a.value).toBe('Age 21; 1 yr service OR (1,000 hrs)');
    expect(a.normalized.logic).toBe('mixed');
    expect(a.normalized.connectors).toEqual(['and', 'or']);
  });
  it('"eligible upon attaining age 21" and the space-form "age twenty one" are read', () => {
    const r = scrape('Section 2.1 Eligibility. An Employee shall be eligible upon attaining age twenty one and completing one Year of Eligibility Service.');
    expect(r.provisions.eligibilityRequirements.value).toBe('Age 21; 1 yr service');
    const r2 = scrape('Section 2.1 Eligibility. An Employee shall be eligible upon attaining age 21 or completing 1,000 Hours of Service in a Plan Year.');
    expect(r2.provisions.eligibilityRequirements.value).toBe('Age 21 OR (1,000 hrs)');
  });
});

// v0.10.0 defect 3 — Employee contributions: a negation flips the
// reading, never ignored. "Employees are not permitted to make
// voluntary contributions" was read as permission ("Voluntary EEC per
// plan") because the permission-verb test matched "permitted" and no
// negation test existed. Employer contributions naming employees as
// beneficiaries ("on behalf of its employees") were read as employee
// contributions because the employer guard only looked for the ABSENCE
// of the word "employees".
describe('v0.10.0 defect 3: EEC negation flips the reading; employer is not employee', () => {
  function scrape(text: string, opts: Record<string, unknown> = {}) {
    return scrapePlanText(text, { documentName: DOC_NAME, docIndex: 0, nlp, ...opts });
  }
  it('"not permitted to make voluntary contributions" is NO voluntary EEC, never permission', () => {
    const r = scrape('Section 9.01 Voluntary Contributions. Employees are not permitted to make voluntary contributions to the Plan.');
    const v = r.provisions.voluntaryEEC;
    expect(v.status).toBe('present');
    expect(v.value).toBe('No voluntary EEC');
    expect(v.normalized.neverRequired).toBe(true);
  });
  it('"prohibited from making voluntary contributions" is NO voluntary EEC', () => {
    const r = scrape('Section 9.01 Voluntary Contributions. Employees are prohibited from making voluntary contributions to the Plan.');
    expect(r.provisions.voluntaryEEC.status).toBe('present');
    expect(r.provisions.voluntaryEEC.value).toBe('No voluntary EEC');
  });
  it('"Voluntary contributions are prohibited" is NO voluntary EEC', () => {
    const r = scrape('Section 9.01 Voluntary Contributions. Voluntary contributions are prohibited under the Plan.');
    expect(r.provisions.voluntaryEEC.status).toBe('present');
    expect(r.provisions.voluntaryEEC.value).toBe('No voluntary EEC');
  });
  it('"No employee may make voluntary contributions" is NO voluntary EEC, never permission', () => {
    const r = scrape('Section 9.01 Voluntary Contributions. No employee may make voluntary contributions to the Plan.');
    expect(r.provisions.voluntaryEEC.status).toBe('present');
    expect(r.provisions.voluntaryEEC.value).toBe('No voluntary EEC');
  });
  it('"not required to make mandatory contributions" is N/A for mandatory EEC', () => {
    const r = scrape('Section 8.01 Mandatory Contributions. Employees are not required to make mandatory employee contributions to the Plan.');
    expect(r.provisions.mandatoryEECContributions.status).toBe('notApplicable');
    expect(r.provisions.mandatoryEECContributions.value).toBe('N/A');
  });
  it('"shall not be required to make mandatory contributions" is N/A for mandatory EEC', () => {
    const r = scrape('Section 8.01 Mandatory Contributions. Employees shall not be required to make mandatory contributions to the Plan.');
    expect(r.provisions.mandatoryEECContributions.status).toBe('notApplicable');
  });
  it('employer voluntary contributions "on behalf of its employees" are not employee contributions', () => {
    const r = scrape('Section 8.01 Employer Contributions. The Employer may make voluntary contributions to the Plan on behalf of its employees.');
    expect(r.provisions.voluntaryEEC.status).not.toBe('present');
    expect(r.provisions.voluntaryEEC.value).toBeNull();
  });
  it('a cap is not a prohibition: "may not exceed 10%" stays missing, never "No voluntary EEC"', () => {
    const r = scrape('Section 9.01 Voluntary Contributions. Voluntary contributions may not exceed 10 percent of Compensation.');
    expect(r.provisions.voluntaryEEC.status).toBe('missing');
    expect(r.provisions.voluntaryEEC.value).toBeNull();
  });
  it('positive control: employee voluntary contributions at a word percent are still read', () => {
    const r = scrape('Section 9.01 Voluntary Contributions. Employees may make voluntary contributions to the Plan up to five percent of Compensation.');
    expect(r.provisions.voluntaryEEC.status).toBe('present');
    expect(r.provisions.voluntaryEEC.value).toBe('Voluntary EEC 5% of comp');
  });
});

// v0.11.3 (R5-02): the service KIND is the provision — a sentence's
// years attach to the kind it names, never to any kind the rule wants.
// Fixtures are the investigator probe sentences (synthetic plan text).
describe('v0.11.3 R5-02: service years attach to the kind the sentence names', () => {
  function scrape(text: string, opts: Record<string, unknown> = {}) {
    return scrapePlanText(text, { documentName: DOC_NAME, docIndex: 0, nlp, ...opts });
  }
  it('R5-02/1: an eligibility sentence naming Vesting Service is not an eligibility-service rule', () => {
    const vest = scrape('Each Employee shall become a Participant after attaining age 21 and completing one (1) Year of Vesting Service with at least 1,000 Hours of Service.');
    expect(vest.provisions.eligibilityRequirements.status).toBe('ambiguous');
    expect(vest.provisions.eligibilityRequirements.value).toBeNull();
    const cred = scrape('Each Employee shall become a Participant after attaining age 21 and completing one (1) Year of Credited Service with at least 1,000 Hours of Service.');
    expect(cred.provisions.eligibilityRequirements.status).toBe('ambiguous');
    expect(cred.provisions.eligibilityRequirements.value).toBeNull();
  });
  it('R5-02/1: the true Eligibility-Service (and Participation-Service) sentence still reads, with its kind', () => {
    const elig = scrape('Each Employee shall become a Participant after attaining age 21 and completing one (1) Year of Eligibility Service with at least 1,000 Hours of Service.');
    expect(elig.provisions.eligibilityRequirements.status).toBe('present');
    expect(elig.provisions.eligibilityRequirements.value).toBe('Age 21; 1 yr service; (1,000 hrs)');
    expect(elig.provisions.eligibilityRequirements.normalized.materialConditions).toEqual([
      { kind: 'age', value: 21 },
      { kind: 'service', serviceKind: 'eligibility', years: 1 },
      { kind: 'hours', value: 1000 },
    ]);
    const part = scrape('Each Employee shall become a Participant after attaining age 21 and completing one (1) Year of Participation Service with at least 1,000 Hours of Service.');
    expect(part.provisions.eligibilityRequirements.status).toBe('present');
    expect(part.provisions.eligibilityRequirements.value).toBe('Age 21; 1 yr service; (1,000 hrs)');
    expect(part.provisions.eligibilityRequirements.normalized.materialConditions[1]).toEqual(
      { kind: 'service', serviceKind: 'participation', years: 1 });
  });
  it('R5-02/2: disability age-40 labels Credited-Service years "service", Vesting-Service years "vesting svc"', () => {
    const cred = scrape('A Participant who has attained age 40 and completed ten (10) Years of Credited Service shall be eligible for a Disability Retirement Pension if he has a Social Security disability as determined under the Social Security Act.');
    expect(cred.provisions.disabilityEligibility.value).toBe('Age 40; 10 yrs service; Social Security disability');
    const vest = scrape('A Participant who has attained age 40 and completed ten (10) Years of Vesting Service shall be eligible for a Disability Retirement Pension if he has a Social Security disability as determined under the Social Security Act.');
    expect(vest.provisions.disabilityEligibility.value).toBe('Age 40; 10 yrs vesting svc; Social Security disability');
    expect(cred.provisions.disabilityEligibility.value).not.toBe(vest.provisions.disabilityEligibility.value);
  });
  it('R5-02/3: an early-reduced list reads the same in a paragraph and in §4.02 — every alternative, kind-labelled, OR kept', () => {
    const text = 'An Employee shall be eligible for an Early Retirement Pension upon attaining age 45 and completing fifteen (15) Years of Credited Service or ten (10) Years of Vesting Service.';
    const para = scrape(text);
    expect(para.provisions.earlyReducedAgeService.value).toBe('Age 45; 15 yrs credited svc, or 10 yrs vesting svc');
    const sect = scrape('Section 4.02 Early Retirement. ' + text);
    expect(sect.provisions.earlyReducedAgeService.value).toBe('Age 45; 15 yrs credited svc, or 10 yrs vesting svc');
    expect(sect.provisions.earlyReducedAgeService.citation.section).toBe('4.02');
  });
  it('R5-02/3: a plan numbering its early-retirement section §3.2 gets the same block reading', () => {
    const r = scrape('Section 3.2 Early Retirement. An Employee shall be eligible for an Early Retirement Pension upon attaining age 45 and completing fifteen (15) Years of Credited Service or ten (10) Years of Vesting Service.');
    expect(r.provisions.earlyReducedAgeService.value).toBe('Age 45; 15 yrs credited svc, or 10 yrs vesting svc');
    expect(r.provisions.earlyReducedAgeService.citation.section).toBe('3.2');
  });
  it('R5-02/3: a single-sentence §3.2 section stays the sentence rule\'s job — unreduced stays unreduced', () => {
    const r = scrape('3.2 Early Retirement. A Participant who has attained age 60 and completed thirty (30) Years of Service shall be eligible for an Early Retirement Pension unreduced.');
    expect(r.provisions.earlyUnreducedAgeService.value).toBe('Age 60; 30 yrs service');
    expect(r.provisions.earlyReducedAgeService.status).toBe('missing');
  });
  it('R5-02/4: word-form years read in §4.02, and the OR survives in the sentence path', () => {
    const text = 'An Employee shall be eligible for an Early Retirement Pension upon attaining age 55 or completing thirty (30) Years of Benefit Service.';
    const para = scrape(text);
    expect(para.provisions.earlyReducedAgeService.value).toBe('Age 55 OR 30 yrs benefit svc');
    const sect = scrape('Section 4.02 Early Retirement. ' + text);
    expect(sect.provisions.earlyReducedAgeService.value).toBe('Age 55; 30 yrs benefit svc');
    // Twenty-five in words only, no digits anywhere.
    const words = scrape('Section 4.02 Early Retirement. An Employee shall be eligible for an Early Retirement Pension upon attaining age 55 or completing twenty-five Years of Benefit Service.');
    expect(words.provisions.earlyReducedAgeService.value).toBe('Age 55; 25 yrs benefit svc');
  });
});
