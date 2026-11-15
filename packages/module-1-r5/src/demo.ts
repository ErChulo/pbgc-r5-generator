// SYNTHETIC DEMO CASE ONLY. Every name, date, number, and provision is
// invented for testing the R5 Generator. It is not a real plan, not a real
// case, and no value here is a real PBGC figure.

import type { ProvisionAnswer, R5Json } from './types';

const DOC1 = 'Riverbend Manufacturing Pension Plan (full plan document)';
const DOC2 = 'Amendment No. 1 — Freeze of Benefit Accruals';
const DOC3 = 'Restatement of the Riverbend Manufacturing Pension Plan';

function a(
  status: ProvisionAnswer['status'],
  value: string | null,
  document: string,
  page: number,
  section: string,
  note?: string,
): ProvisionAnswer {
  return {
    status,
    value,
    citation: { document, page, section, imageViewerDocumentNumber: null },
    note: note ?? null,
    audit: [`${document === DOC1 ? 'D1' : document === DOC2 ? 'D2' : 'D3'} §${section} p${page}`],
  };
}

/** Search statement for each demo N/A field: what was searched in
 * the Riverbend plan, and that none of it was found. The demo N/A
 * answers carry their basis HERE (a documentSearch naBasis), not
 * only in the audit entry — a bare audit line is never a basis
 * under the authoritative rule, so without this the demo cannot
 * reach final (review-mirror 72/77, E2E E19). The search is of the
 * full plan document (D1); D2/D3 carry the same answer forward by
 * retarget, so the basis stays established for all three columns.
 * Mirror of the scraper's document-search statements in scrape.js
 * (same terms, same plan). */
const NA_SEARCH_TEXT: Record<string, string> = {
  coveredCompensationIntegrated: "No covered-compensation provision in the Riverbend plan (full-document search for 'covered compensation' — none found).",
  piaOffset: "No PIA offset provision in the Riverbend plan (full-document search for 'primary insurance amount', 'PIA offset' — none found).",
  cashBalanceInitialBalance: "No cash-balance provision in the Riverbend plan (full-document search for 'cash balance plan', 'cash-balance', 'hypothetical account' — none found).",
  cashBalanceBenefitCredit: "No cash-balance provision in the Riverbend plan (full-document search for 'cash balance plan', 'cash-balance', 'hypothetical account' — none found).",
  cashBalanceInterestCredit: "No cash-balance provision in the Riverbend plan (full-document search for 'cash balance plan', 'cash-balance', 'hypothetical account' — none found).",
  cashBalanceInterestTiming: "No cash-balance provision in the Riverbend plan (full-document search for 'cash balance plan', 'cash-balance', 'hypothetical account' — none found).",
  cashBalanceAnnuityConversionFactor: "No cash-balance provision in the Riverbend plan (full-document search for 'cash balance plan', 'cash-balance', 'hypothetical account' — none found).",
  cashBalanceAnnuityConversionMethod: "No cash-balance provision in the Riverbend plan (full-document search for 'cash balance plan', 'cash-balance', 'hypothetical account' — none found).",
  supplementalEligibility: "No supplemental-benefit provision in the Riverbend plan (full-document search for 'supplemental benefit', 'QSUPP' — none found).",
  supplementalAmount: "No supplemental-benefit provision in the Riverbend plan (full-document search for 'supplemental benefit', 'QSUPP' — none found).",
  supplementalDuration: "No supplemental-benefit provision in the Riverbend plan (full-document search for 'supplemental benefit', 'QSUPP' — none found).",
  mandatoryEECContributions: "No mandatory employee-contribution provision in the Riverbend plan (full-document search for 'mandatory contributions', 'required contributions' — none found).",
  mandatoryEECInterest: "No mandatory employee-contribution provision in the Riverbend plan (full-document search for 'mandatory contributions', 'required contributions' — none found).",
  mandatoryEECWithdrawn: "No mandatory employee-contribution provision in the Riverbend plan (full-document search for 'mandatory contributions', 'required contributions' — none found).",
  topHeavyMinimumAppliesToKey: "No top-heavy minimum provision in the Riverbend plan (full-document search for 'top-heavy minimum' — none found); the plan is not top-heavy.",
  topHeavyService: "No top-heavy minimum provision in the Riverbend plan (full-document search for 'top-heavy minimum' — none found); the plan is not top-heavy.",
  topHeavyAverageCompensation: "No top-heavy minimum provision in the Riverbend plan (full-document search for 'top-heavy minimum' — none found); the plan is not top-heavy.",
  topHeavyMinimumFormula: "No top-heavy minimum provision in the Riverbend plan (full-document search for 'top-heavy minimum' — none found); the plan is not top-heavy.",
  topHeavyVesting: "No top-heavy minimum provision in the Riverbend plan (full-document search for 'top-heavy minimum' — none found); the plan is not top-heavy.",
};

function na(document: string, field: string): ProvisionAnswer {
  return {
    status: 'notApplicable',
    value: 'N/A',
    citation: { document, page: null, section: null, imageViewerDocumentNumber: null },
    note: null,
    audit: ['D1: no provision'],
    naBasis: {
      kind: 'documentSearch',
      text: NA_SEARCH_TEXT[field] ?? 'No such provision in the Riverbend plan (full-document search — none found).',
      section: null,
      documentTypeEstablished: true,
    },
  };
}

const DOC_CODE: Record<string, string> = { [DOC1]: 'D1', [DOC2]: 'D2', [DOC3]: 'D3' };

export const DEMO_R5_JSON: R5Json = {
  // Header sources (v0.7.1 correction): every demo header fact was typed
  // by hand into this fixture, so its source is the actuary's own entry.
  // bpd and facilityClosingDate are null — no fact, no source entry.
  headerSources: {
    planName: 'Actuary entry', planNumber: 'Actuary entry', caseNumber: 'Actuary entry',
    caseProcessingSection: 'Actuary entry', actuary: 'Actuary entry', auditor: 'Actuary entry',
    employerStatus: 'Actuary entry', successorPlan: 'Actuary entry', planAssets: 'Actuary entry',
    sparr: 'Actuary entry', fundingStatus: 'Actuary entry',
    dopt: 'Actuary entry', dotr: 'Actuary entry', nodDate: 'Actuary entry',
    noitDate: 'Actuary entry', dobf: 'Actuary entry',
  },
  planMetadata: {
    planName: 'Riverbend Manufacturing Pension Plan',
    planNumber: '001',
    caseNumber: '98765400',
    caseProcessingSection: 'Case Processing Section',
    actuary: 'Synthetic Actuary (demo)',
    auditor: 'Synthetic Auditor (demo)',
    employerStatus: 'Ongoing',
    successorPlan: 'None',
    planAssets: 950000,
    sparr: 20,
    fundingStatus: 'Insufficient',
  },
  coverPage: {
    dopt: '2025-06-30',
    dotr: '2025-07-15',
    nodDate: '2025-08-01',
    noitDate: '2025-08-01',
    bpd: null,
    dobf: '2020-01-01',
    facilityClosingDate: null,
    pbgcLumpSumImmediateRate: null,
    pbgcLumpSumDeferralRate: null,
    pbgcAnnuityRate: null,
    pbgcLumpSumSegments: null,
    pbgcAnnuitySchedule: null,
    rateProvenance: null,
  },
  documentColumns: [
    {
      documentName: DOC1,
      documentType: 'full plan document',
      effectiveDate: '2011-01-01',
      adoptionDate: '2010-12-15',
      phaseInPercent: 80,
      phaseInAmount: 80,
      phaseInNote: 'qualifying service only',
      imageViewerDocumentNumbers: ['SYN-DOC-001'],
      // The demo documents are complete by construction (hand-written
      // fixture), so their document-search N/A answers pass the
      // v0.10.0 completeness gate (defect 4).
      readComplete: true,
    },
    {
      documentName: DOC2,
      documentType: 'amendment',
      effectiveDate: '2020-01-01',
      adoptionDate: '2019-11-01',
      phaseInPercent: 100,
      phaseInAmount: null,
      phaseInNote: null,
      imageViewerDocumentNumbers: ['SYN-DOC-002'],
      readComplete: true,
    },
    {
      documentName: DOC3,
      documentType: 'restatement',
      effectiveDate: '2023-01-01',
      adoptionDate: '2022-12-01',
      phaseInPercent: null,
      phaseInAmount: 50,
      phaseInNote: null,
      imageViewerDocumentNumbers: ['SYN-DOC-003'],
      readComplete: true,
    },
  ],
  // v1.1.0: one answer per document column, in documentColumns order.
  // D1 is the full plan document. D2 (the freeze amendment) restates
  // every provision unchanged — same STE 100 value, D2's own citation —
  // EXCEPT two: the accrual factor rises to 2.0% and the additional
  // provisions record the freeze, so those two D2 cells show the new
  // value in full. D3 (the restatement) repeats D2 unchanged. The
  // generated .docx therefore shows a real value in D1, "same" + the
  // D2/D3 citation in D2/D3 for unchanged items, and the changed value
  // in D2 for the two changed ones.
  provisions: buildDemoProvisions(),
};

/** Same answer, retargeted to another document: same STE 100 value,
 * that document's own citation and audit code. */
function retarget(ans: ProvisionAnswer, document: string): ProvisionAnswer {
  const code = DOC_CODE[document];
  if (ans.status === 'notApplicable') {
    return {
      ...ans,
      citation: { document, page: null, section: null, imageViewerDocumentNumber: null },
      audit: [`${code}: no provision`],
    };
  }
  if (ans.status === 'missing') return ans;
  return {
    ...ans,
    citation: { ...(ans.citation ?? {}), document },
    audit: [`${code} §${ans.citation?.section} p${ans.citation?.page}`],
  };
}

function buildDemoProvisions(): Record<string, ProvisionAnswer[]> {
  const d1: Record<string, ProvisionAnswer> = {
    adoptionDate: a('present', '2010-12-15', DOC1, 1, '1.1'),
    planAnniversary: a('present', 'Jan 1', DOC1, 2, '1.2'),
    groupsCovered: a('present', 'Hourly employees; excl. union (separate plan)', DOC1, 3, '2.1'),
    eligibilityRequirements: a('present', 'Age 21; 1 yr service (1,000 hrs)', DOC1, 3, '2.2'),
    participationDate: a('present', '1st day of month after eligibility', DOC1, 4, '2.3'),
    normalRetirementAgeService: a('present', 'Age 65; 5 yrs service', DOC1, 5, '3.1'),
    normalRetirementStartDate: a('present', '1st day of month after age 65', DOC1, 5, '3.1'),
    earlyUnreducedAgeService: a('present', 'Age 62; 10 yrs service', DOC1, 5, '3.2'),
    earlyReducedAgeService: a('present', 'Age 55; 10 yrs service', DOC1, 5, '3.2'),
    earlyRetirementStartDate: a('present', '1st day of month after early retirement', DOC1, 5, '3.2'),
    deferredVestedNormalAgeService: a('present', 'Age 65', DOC1, 6, '3.3'),
    deferredVestedEarlyAgeService: a('present', 'Age 55; 10 yrs service', DOC1, 6, '3.3'),
    lateRetirement: a('present', 'After age 65; accrues to retirement', DOC1, 6, '3.4'),
    disabilityEligibility: a('present', 'Total + permanent disability; 10 yrs service', DOC1, 7, '3.5'),
    eligibilityParticipationService: a('present', '1,000 hrs in 12-mo period', DOC1, 8, '4.1'),
    vestingService: a('present', '1,000 hrs in 12-mo period', DOC1, 8, '4.2'),
    benefitService: a('present', 'Yrs + fractions, as participant', DOC1, 8, '4.3'),
    otherService: a('present', 'None', DOC1, 8, '4.4'),
    accruedBenefitFormula: a('present', '1.5% × avg comp × benefit svc; max 30 yrs', DOC1, 9, '5.1'),
    accrualFactor: a('present', '1.5% per yr benefit svc', DOC1, 9, '5.1'),
    shortServiceFactor: a('present', 'Pro-rata <10 yrs: benefit × svc/10', DOC1, 9, '5.2'),
    compensationUsed: a('present', 'Base pay; excl. overtime, bonuses, commissions', DOC1, 10, '5.3'),
    averageCompensation: a('present', 'Avg, highest 5 consecutive yrs in last 10 yrs', DOC1, 10, '5.3'),
    coveredCompensationIntegrated: na(DOC1, 'coveredCompensationIntegrated'),
    piaOffset: na(DOC1, 'piaOffset'),
    cashBalanceInitialBalance: na(DOC1, 'cashBalanceInitialBalance'),
    cashBalanceBenefitCredit: na(DOC1, 'cashBalanceBenefitCredit'),
    cashBalanceInterestCredit: na(DOC1, 'cashBalanceInterestCredit'),
    cashBalanceInterestTiming: na(DOC1, 'cashBalanceInterestTiming'),
    cashBalanceAnnuityConversionFactor: na(DOC1, 'cashBalanceAnnuityConversionFactor'),
    cashBalanceAnnuityConversionMethod: na(DOC1, 'cashBalanceAnnuityConversionMethod'),
    supplementalEligibility: na(DOC1, 'supplementalEligibility'),
    supplementalAmount: na(DOC1, 'supplementalAmount'),
    supplementalDuration: na(DOC1, 'supplementalDuration'),
    normalSingleForm: a('present', 'Single life annuity; monthly for life', DOC1, 11, '6.1'),
    normalMarriedForm: a('present', 'Qualified joint + 50% survivor annuity', DOC1, 11, '6.2'),
    formConversionBasis: a('present', 'Actuarial equiv.; plan rate + mortality, §7.1', DOC1, 12, '7.1'),
    earlyRetirementAdjustment: {
      status: 'ambiguous',
      value: '1/3%/mo before 62, or 5%/yr',
      citation: { document: DOC1, page: 13, section: '8.1', imageViewerDocumentNumber: null },
      note: '§8.1: 1/3%/mo vs 5%/yr — disagree; R1 Interpretations of Note.',
      audit: ['D1 §8.1 p13'],
    },
    lateRetirementAdjustment: a('present', 'Actuarial increase per mo deferral after 65; plan equiv. basis', DOC1, 13, '8.2'),
    suspensionOfBenefits: a('present', 'Suspended in re-employment ≥40 hrs/mo; notice required', DOC1, 14, '8.3'),
    disabilityBenefit: a('present', 'Accrued benefit at disability; unreduced', DOC1, 14, '9.1'),
    preRetirementDeathBenefit: a('present', 'QPSA for spouse; 50% accrued benefit', DOC1, 15, '10.1'),
    postRetirementDeathBenefit: a('present', 'Survivor benefit per elected form, if any', DOC1, 15, '10.2'),
    vestingScheduleDeferred: a('present', '5-yr cliff: 0% <5 yrs; 100% at 5 yrs', DOC1, 16, '11.1'),
    cashOutDeferred: a('present', 'Lump sum ≤$5,000', DOC1, 16, '11.2'),
    oneYearBreakInService: a('present', 'Break after plan yr <500 hrs', DOC1, 16, '11.3'),
    transferProvisions: a('present', 'No transfers in/out', DOC1, 17, '12.1'),
    mandatoryEECContributions: na(DOC1, 'mandatoryEECContributions'),
    mandatoryEECInterest: na(DOC1, 'mandatoryEECInterest'),
    mandatoryEECWithdrawn: na(DOC1, 'mandatoryEECWithdrawn'),
    voluntaryEEC: a('present', 'No voluntary EEC', DOC1, 17, '12.2'),
    topHeavy: a('present', 'Not top-heavy, last 5 yrs before DOPT', DOC1, 18, '13.1'),
    topHeavyMinimumAppliesToKey: na(DOC1, 'topHeavyMinimumAppliesToKey'),
    topHeavyService: na(DOC1, 'topHeavyService'),
    topHeavyAverageCompensation: na(DOC1, 'topHeavyAverageCompensation'),
    topHeavyMinimumFormula: na(DOC1, 'topHeavyMinimumFormula'),
    topHeavyVesting: na(DOC1, 'topHeavyVesting'),
    defaultActuarialEquivalence: a('present', 'Plan rate + mortality, §7.1; no other basis', DOC1, 12, '7.1'),
    consensualLumpSum: a('present', 'Lump sum ≤$5,000, or with spousal consent', DOC1, 18, '14.1'),
    additionalProvisions: a('present', 'No COLA', DOC1, 18, '14.1'),
    majorityOwners: a('present', 'None', DOC1, 19, '15.1'),
  };
  const d2: Record<string, ProvisionAnswer> = {};
  const d3: Record<string, ProvisionAnswer> = {};
  for (const [field, ans] of Object.entries(d1)) {
    d2[field] = retarget(ans, DOC2);
    d3[field] = retarget(d2[field], DOC3);
  }
  // The two D2 changes (the amendment's own content): the accrual
  // factor rises, and the freeze is the additional provision of note.
  d2.accrualFactor = a('present', '2.0% per yr benefit svc', DOC2, 2, '2');
  d3.accrualFactor = retarget(d2.accrualFactor, DOC3);
  d2.additionalProvisions = a('present', 'Accruals frozen 2020-01-01; no COLA', DOC2, 1, '1');
  d3.additionalProvisions = retarget(d2.additionalProvisions, DOC3);
  const out: Record<string, ProvisionAnswer[]> = {};
  for (const field of Object.keys(d1)) out[field] = [d1[field], d2[field], d3[field]];
  return out;
}
