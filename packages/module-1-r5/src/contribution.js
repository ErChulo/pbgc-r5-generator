// R5 WorkProductContribution export — plain JavaScript, no modules, no fetch.
// Implements docs/CONTRIBUTION_DESIGN.md (R5 Generator v0.7.1). Same
// plain-JS pattern as templateFill.js / ratesCalc.js:
// globalThis.R5Contribution in the browser, module.exports in Node. Pure
// functions only, except computeSourceSnapshotId (async, SHA-256 via
// crypto.subtle). No clock anywhere in this module: producedAt is
// caller-supplied by the Step 5 handler.
//
// CORRECTION v0.7.1 (user ruling, 2026-11-14): header facts DO have
// sources — the Book of Job, the plan data repository (TWG Memo,
// Trusteeship Agreement, cms-screens, PIP), or a prior work product
// that computed them. They are never flagged as missing evidence.
// Header/document findings cite their real source (recorded per fact
// in data.headerSources, defaulting to the actuary's own entry for
// hand-typed facts). A fact whose source truly is not recorded says so
// in a NON-blocking source-unrecorded issue — never a blocking
// missing-evidence claim, and never a guessed source. See
// docs/CONTRIBUTION_DESIGN.md §15 item 11 (rewritten).
//
// Record shapes are copied from the AMB protocol
// (~/workspace/pbgc-pa-amb-analysis/src/contribution.ts): protocol
// version "0.1.0", the 29 R1TopicKeys, EvidenceRef / Finding /
// NarrativeFragment / WorkProductContribution / WorkProductLog /
// LogWarning / OpenIssue, the citation builder, and the JSON Schemas.
// Copy the shapes, not AMB's content. The one additive field is
// protocolVersion "0.1.0" on the emitted package (§3.1 of the design).
//
// The module is self-contained: the 61-field list, the shell row labels,
// the phase-in formatting, the review-state rule, and the rate-provenance
// lookup are copies of the app's own sources (types.ts, provisionRows.ts,
// templateFill.js formatPhaseIn, review.ts, types.ts rateProvenanceFor),
// because publishR5Findings takes no deps argument. The unit tests assert
// parity with those sources, so a drift in either place fails loudly.
// See docs/CONTRIBUTION.md for the deviations the design itself forced
// (freeze-substring wording, dropped-citation exception text, and the
// Step 5 handler reading the effective reviewed state).

var R5_CONTRIBUTION_PROTOCOL_VERSION = '0.1.0';
var R5_PRODUCT_ID = 'R5';
var R5_PRODUCT_VERSION = '0.11.4-rc.4';
var R5_CONTRIBUTION_DOWNSTREAM = ['R1'];
var IMAGE_VIEWER_NUMBER_PENDING = 'Image Viewer document number pending';

/* The 29 R1TopicKeys, copied from AMB src/contribution.ts with the same
   section comments, including the PROPOSED markers on relevant_dates
   (§1) and allocation_4022c (§18). No new key is added. No key is renamed. */
var R1_TOPIC_KEYS = [
  'relevant_dates', // §1 Relevant Dates / Termination Information — PROPOSED
  'participant_counts', // §2 Participant Count Reconciliation
  'data_issues', // §3 Data Issues
  'plan_documents', // §4 Plan Documents
  'benefit_formula', // §5 Plan Benefit Formula Summary
  'retirement_rules', // §6 Normal, Early, and Late Retirement
  'vesting', // §7 Vesting
  'preretirement_death', // §8 QPSA and other Pre-Retirement Death Benefits
  'benefit_offsets', // §9 Offsets to Plan Benefits
  'annuity_forms', // §10 Forms of Annuity
  'interpretations', // §11 Benefit / Plan Document Interpretations of Note
  'expected_retirement', // §12 Expected Retirement Age
  'accrued_at_normal', // §13 Accrued-at-Normal Limitation
  'max_guarantee', // §14 Maximum Guaranteeable Benefit / Aggregate Maximum Benefit
  'phase_in', // §15 Phase-In Limitation
  'ownership_limit', // §16 Majority Owner Limitation
  'asset_allocation', // §17 Asset Allocation
  'allocation_4022c', // §18 4022(c) Allocation — PROPOSED
  'pre_dopt_adjustments', // §19 Pre-DOPT Retiree Benefit Changes
  'post_dopt_retirees', // §20 Post-DOPT Retirees
  'lump_sums', // §21 Estimated Lump Sums paid Post-DOPT
  'estimated_adjustments', // §22 Estimated Benefit Adjustments
  'post_nrd', // §23 Post-NRD Benefits
  'qdros', // §24 Qualified Domestic Relations Orders (QDROs)
  'bsrs', // §25 Benefit Statement and Recalculation System (BSRS)
  'additional_comments', // §26 Additional Comments
  'expense_loading', // §27 Expense Loading
  'liability_analysis', // §28 Liability-Weighted Average Age, etc.
  'valuation_rates', // §29 Table of Valuation Interest Rates
];

/* The 61 provision fields, in order — copy of PROVISION_FIELDS
   (packages/module-1-r5/src/types.ts). Parity-tested. */
var R5_PROVISION_FIELDS = [
  'adoptionDate', 'planAnniversary', 'groupsCovered', 'eligibilityRequirements',
  'participationDate', 'normalRetirementAgeService', 'normalRetirementStartDate',
  'earlyUnreducedAgeService', 'earlyReducedAgeService', 'earlyRetirementStartDate',
  'deferredVestedNormalAgeService', 'deferredVestedEarlyAgeService', 'lateRetirement',
  'disabilityEligibility', 'eligibilityParticipationService', 'vestingService',
  'benefitService', 'otherService', 'accruedBenefitFormula', 'accrualFactor',
  'shortServiceFactor', 'compensationUsed', 'averageCompensation',
  'coveredCompensationIntegrated', 'piaOffset', 'cashBalanceInitialBalance',
  'cashBalanceBenefitCredit', 'cashBalanceInterestCredit', 'cashBalanceInterestTiming',
  'cashBalanceAnnuityConversionFactor', 'cashBalanceAnnuityConversionMethod',
  'supplementalEligibility', 'supplementalAmount', 'supplementalDuration',
  'normalSingleForm', 'normalMarriedForm', 'formConversionBasis',
  'earlyRetirementAdjustment', 'lateRetirementAdjustment', 'suspensionOfBenefits',
  'disabilityBenefit', 'preRetirementDeathBenefit', 'postRetirementDeathBenefit',
  'vestingScheduleDeferred', 'cashOutDeferred', 'oneYearBreakInService',
  'transferProvisions', 'mandatoryEECContributions', 'mandatoryEECInterest',
  'mandatoryEECWithdrawn', 'voluntaryEEC', 'topHeavy', 'topHeavyMinimumAppliesToKey',
  'topHeavyService', 'topHeavyAverageCompensation', 'topHeavyMinimumFormula',
  'topHeavyVesting', 'defaultActuarialEquivalence', 'consensualLumpSum',
  'additionalProvisions', 'majorityOwners',
];

/* Shell row labels — copy of the provision rows in PROVISION_ROWS
   (packages/module-1-r5/src/provisionRows.ts). The label, not the
   camelCase key, is what finding statements carry. Parity-tested. */
var R5_PROVISION_LABELS = {
  adoptionDate: 'Adoption Date:',
  planAnniversary: 'Plan Anniversary:',
  groupsCovered: '1. Group of Employees Covered:',
  eligibilityRequirements: '2. Eligibility Requirements:',
  participationDate: '3. Participation Date after Attainment of Eligibility:',
  normalRetirementAgeService: '1. a. Age/Service:',
  normalRetirementStartDate: '   b. Start Date:',
  earlyUnreducedAgeService: '2. Early: a. Age/Service for an Unreduced Benefit:',
  earlyReducedAgeService: '   b. Age/Service for a Reduced Benefit:',
  earlyRetirementStartDate: '   c. Start Date for an Early Retirement Benefit:',
  deferredVestedNormalAgeService: '3. Deferred Vested (Not Eligible to Retire as of DOTE): a. Normal Retirement:',
  deferredVestedEarlyAgeService: '   b. Early Retirement:',
  lateRetirement: '4. Late Retirement:',
  disabilityEligibility: '5. Disability:',
  eligibilityParticipationService: '1. Eligibility/Participation Service:',
  vestingService: '2. Vesting Service:',
  benefitService: '3. Benefit Service:',
  otherService: '4. Other Service:',
  accruedBenefitFormula: '1. Formula:',
  accrualFactor: '   a. Accrual Factor:',
  shortServiceFactor: '   b. Short Service Factor:',
  compensationUsed: '   c. Compensation Used:',
  averageCompensation: '   d. Average Compensation:',
  coveredCompensationIntegrated: '   e. Covered Compensation for Integrated Plans:',
  piaOffset: '   f. Primary Insurance Amount (PIA) Offset:',
  cashBalanceInitialBalance: '   a. Initial Account Balance:',
  cashBalanceBenefitCredit: '   b. Benefit Credit:',
  cashBalanceInterestCredit: '   c. Interest Credit:',
  cashBalanceInterestTiming: '   d. Timing of Interest Credit:',
  cashBalanceAnnuityConversionFactor: '   e. Annuity Conversion Factor:',
  cashBalanceAnnuityConversionMethod: '   f. Annuity Conversion Method:',
  supplementalEligibility: '1. Eligibility:',
  supplementalAmount: '2. Amount:',
  supplementalDuration: '3. Duration:',
  normalSingleForm: '1. Normal Single Form of Annuity:',
  normalMarriedForm: '2. Normal Married Form of Annuity:',
  formConversionBasis: '3. Basis for Form Conversion Factor:',
  earlyRetirementAdjustment: 'G. Early Retirement Adjustment:',
  lateRetirementAdjustment: 'H. Late Retirement Adjustment:',
  suspensionOfBenefits: '1. Suspension of Benefits Provisions:',
  disabilityBenefit: 'I. Disability Benefit:',
  preRetirementDeathBenefit: '1. Pre-Retirement:',
  postRetirementDeathBenefit: '2. Post-Retirement:',
  vestingScheduleDeferred: '1. Vesting Schedule:',
  cashOutDeferred: '2. Cash-out Provisions:',
  oneYearBreakInService: '3. One-Year Break In Service:',
  transferProvisions: 'L. Transfer Provisions:',
  mandatoryEECContributions: '1. Contributions:',
  mandatoryEECInterest: '2. Interest:',
  mandatoryEECWithdrawn: '3. If EEC Withdrawn:',
  voluntaryEEC: 'N. Voluntary EEC:',
  topHeavy: '1. The Plan was Top-Heavy:',
  topHeavyMinimumAppliesToKey: '2. Top-Heavy Minimum Benefit applies to key employees in addition to non-key employees?',
  topHeavyService: '3. Top-Heavy Service:',
  topHeavyAverageCompensation: '4. Top-Heavy Average Compensation:',
  topHeavyMinimumFormula: '5. Top-Heavy Minimum Benefit Formula:',
  topHeavyVesting: '6. Top-Heavy Vesting:',
  defaultActuarialEquivalence: 'P. Default Actuarial Equivalence:',
  consensualLumpSum: 'Q. Consensual Lump Sum Provisions:',
  additionalProvisions: 'R. Additional Provisions of Note:',
  majorityOwners: 'S. Names Of Majority Owners:',
};

/* Base R1 topic per provision field, copied from the design §8.1 table.
   Sourced only in the R1 shell / sample language (see docs/CONTRIBUTION.md
   for the source sentence behind each row). A field with no sourced
   placement maps to [] (see §9 of the design). */
var R5_FIELD_TOPICS = {
  adoptionDate: ['plan_documents'],
  planAnniversary: [],
  groupsCovered: [],
  eligibilityRequirements: [],
  participationDate: [],
  normalRetirementAgeService: ['retirement_rules'],
  normalRetirementStartDate: ['retirement_rules'],
  earlyUnreducedAgeService: ['retirement_rules'],
  earlyReducedAgeService: ['retirement_rules'],
  earlyRetirementStartDate: ['retirement_rules'],
  deferredVestedNormalAgeService: ['retirement_rules'],
  deferredVestedEarlyAgeService: ['retirement_rules'],
  lateRetirement: ['retirement_rules'],
  disabilityEligibility: ['benefit_formula'],
  eligibilityParticipationService: [],
  vestingService: ['vesting'],
  benefitService: ['benefit_formula'],
  otherService: ['benefit_formula'],
  accruedBenefitFormula: ['benefit_formula'],
  accrualFactor: ['benefit_formula'],
  shortServiceFactor: ['benefit_formula'],
  compensationUsed: ['benefit_formula'],
  averageCompensation: ['benefit_formula'],
  coveredCompensationIntegrated: ['benefit_formula'],
  piaOffset: ['benefit_formula'],
  cashBalanceInitialBalance: ['benefit_formula'],
  cashBalanceBenefitCredit: ['benefit_formula'],
  cashBalanceInterestCredit: ['benefit_formula'],
  cashBalanceInterestTiming: ['benefit_formula'],
  cashBalanceAnnuityConversionFactor: ['benefit_formula'],
  cashBalanceAnnuityConversionMethod: ['benefit_formula'],
  supplementalEligibility: ['benefit_formula'],
  supplementalAmount: ['benefit_formula'],
  supplementalDuration: ['benefit_formula'],
  normalSingleForm: ['annuity_forms'],
  normalMarriedForm: ['annuity_forms'],
  formConversionBasis: ['benefit_formula'],
  earlyRetirementAdjustment: ['retirement_rules'],
  lateRetirementAdjustment: ['retirement_rules'],
  suspensionOfBenefits: ['retirement_rules'],
  disabilityBenefit: ['benefit_formula'],
  preRetirementDeathBenefit: ['preretirement_death'],
  postRetirementDeathBenefit: ['additional_comments'],
  vestingScheduleDeferred: ['vesting'],
  cashOutDeferred: ['additional_comments'],
  oneYearBreakInService: ['vesting'],
  transferProvisions: ['additional_comments'],
  mandatoryEECContributions: [],
  mandatoryEECInterest: [],
  mandatoryEECWithdrawn: [],
  voluntaryEEC: [],
  topHeavy: ['benefit_formula'],
  topHeavyMinimumAppliesToKey: ['benefit_formula'],
  topHeavyService: ['benefit_formula'],
  topHeavyAverageCompensation: ['benefit_formula'],
  topHeavyMinimumFormula: ['benefit_formula'],
  topHeavyVesting: ['vesting'],
  defaultActuarialEquivalence: ['benefit_formula'],
  consensualLumpSum: ['retirement_rules'],
  additionalProvisions: ['plan_documents'],
  majorityOwners: ['ownership_limit'],
};

/* Fields whose base topic is [] (design §9). */
var R5_OPEN_FIELDS = [
  'planAnniversary', 'groupsCovered', 'eligibilityRequirements',
  'participationDate', 'eligibilityParticipationService',
  'mandatoryEECContributions', 'mandatoryEECInterest',
  'mandatoryEECWithdrawn', 'voluntaryEEC',
];

/* Header date findings (design §5.3), in publication order. */
var R5_DATE_FIELDS = [
  { field: 'dopt', label: 'Date of Plan Termination (DOPT)', topics: ['relevant_dates'] },
  { field: 'dotr', label: 'Date of Trusteeship (DOTR)', topics: ['relevant_dates'] },
  { field: 'nodDate', label: 'Notice of Determination (NOD) date', topics: ['relevant_dates'] },
  { field: 'noitDate', label: 'Notice of Intent to Terminate (NOIT) date', topics: ['relevant_dates'] },
  { field: 'bpd', label: 'Bankruptcy Petition Date (BPD)', topics: ['relevant_dates'] },
  { field: 'dobf', label: 'Date of Benefit Freeze (DOBF)', topics: ['plan_documents'] },
  { field: 'facilityClosingDate', label: 'Facility Closing Date', topics: ['relevant_dates'] },
];

/* Header sources (v0.7.1 correction). Every header fact carries its real
   source in data.headerSources[field] — a source label string, recorded
   where the fact arrived: the flex import records its sourceType
   (TWG Memo, Trusteeship Agreement, cms-screens, PIP, Plan Document,
   ...); the header form records "Actuary entry" for a fact the actuary
   typed, and the reviewer can set any fact's source to a repository
   document, the Book of Job, or a prior work product. Nothing is
   invented: a fact with no recorded source is unrecorded (§6.5), never
   given a guessed source. The labels below are the only sources the
   header form offers besides the document columns' own names; a label
   arriving from an import that is not in this list is still cited
   verbatim as a repository document (see resolveHeaderSourceKind). */
var R5_HEADER_SOURCES = [
  'Actuary entry',
  'TWG Memo',
  'Trusteeship Agreement',
  'cms-screens',
  'PIP',
  'Book of Job',
  'PA_AMB contribution',
];

/* The header fields grouped by finding, for source resolution. The
   identity finding covers the plan-identity fields; the front-page
   finding covers the front-page fields; each date finding covers one
   date field. */
var R5_HEADER_IDENTITY_FIELDS = ['planName', 'planNumber', 'caseNumber', 'caseProcessingSection', 'actuary', 'auditor'];
var R5_HEADER_FRONT_PAGE_FIELDS = ['employerStatus', 'successorPlan', 'planAssets', 'sparr', 'fundingStatus'];

/** The recorded source label for one header fact, or null when no source
 * was recorded for it. data.headerSources is optional; absent means
 * unrecorded for every field — never a guessed source. */
function headerSourceFor(data, field) {
  var sources = (data && data.headerSources && typeof data.headerSources === 'object') ? data.headerSources : {};
  var s = sources[field];
  return (typeof s === 'string' && s !== '') ? s : null;
}

/** What kind of source a label is. "Actuary entry" is the actuary's own
 * typing; "Book of Job" is the Book of Job; "PA_AMB contribution" is a
 * prior work product; a label matching a reviewed document column is
 * that plan document; anything else recorded is a repository document
 * (TWG Memo, Trusteeship Agreement, cms-screens, PIP, or an import
 * source label). The kind decides the EvidenceRef shape (§6.5); the
 * label itself is always cited verbatim. */
function resolveHeaderSourceKind(sourceLabel, columnNames) {
  if (sourceLabel === 'Actuary entry') return 'actuary';
  if (sourceLabel === 'Book of Job') return 'book-of-job';
  if (sourceLabel === 'PA_AMB contribution') return 'work-product';
  /* A header source may name a column by its short name ("Restated
     Plan Document" for the "Restated Plan Document (2019) — …" column)
     — the same citation rule as the provision lookups (v0.11.2). An
     ambiguous short name matches no column: it stays a
     repository-document, never a guessed plan document. */
  if (Array.isArray(columnNames) && resolveCitationColumn(sourceLabel, columnNames) !== null) return 'plan-document';
  return 'repository-document';
}

/* JSON Schemas, copied verbatim from AMB src/contribution.ts
   (CONTRIBUTION_JSON_SCHEMAS). The R5 validator checks emitted packages
   against these required lists. */
var CONTRIBUTION_JSON_SCHEMAS = {
  EvidenceRef: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://pbgc-caseworkbench/contribution/evidence-ref.json',
    type: 'object',
    title: 'EvidenceRef',
    required: [
      'evidenceId', 'documentId', 'location', 'acquisition', 'sourceKind',
      'title', 'imageViewerDocumentNumber', 'accessStatus',
    ],
    properties: {
      evidenceId: { type: 'string' },
      documentId: { type: 'string' },
      location: { type: 'object' },
      acquisition: { type: 'string', enum: ['imported', 'derived', 'user-entered', 'recovered'] },
      derivation: { type: ['string', 'null'] },
      sourceFileHash: { type: ['string', 'null'] },
      sourceKind: { type: 'string', enum: ['plan document', 'census', 'valuation report', 'PBGC policy', 'work product', 'other'] },
      title: { type: 'string' },
      versionOrDate: { type: ['string', 'null'] },
      imageViewerDocumentNumber: { type: ['string', 'null'] },
      originalExcerpt: { type: ['string', 'null'] },
      accessStatus: { type: 'string', enum: ['verified', 'available', 'missing', 'pending'] },
      workProductRef: { type: ['object', 'null'] },
    },
  },
  Finding: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://pbgc-caseworkbench/contribution/finding.json',
    type: 'object',
    title: 'Finding',
    required: [
      'findingId', 'caseId', 'originatingWorkProduct', 'originatingVersion',
      'claimType', 'subjectScope', 'findingStatement', 'rationale',
      'evidenceRefs', 'reviewState', 'materiality', 'intendedR1Topics',
    ],
    properties: {
      findingId: { type: 'string' },
      caseId: { type: 'string' },
      originatingWorkProduct: { type: 'string', enum: ['R5', 'PlanSummary', 'PF', 'DEL', '436', 'EstimatedAdmin', 'EstimatedAdjustment', 'AMB', 'V1', 'BSRS', 'other'] },
      originatingVersion: { type: 'string' },
      claimType: { type: 'string', enum: ['fact', 'derived_result', 'assumption', 'interpretation', 'decision', 'exception', 'risk'] },
      subjectScope: { type: 'string', enum: ['plan', 'participant', 'cohort', 'valuation'] },
      subjectIds: { type: 'array', items: { type: 'string' } },
      effectivePeriod: { type: 'object' },
      valueAndUnits: { type: 'object' },
      findingStatement: { type: 'string' },
      rationale: { type: 'string' },
      evidenceRefs: { type: 'array', items: { type: 'string' } },
      missingEvidenceException: { type: ['string', 'null'] },
      derivedFromFindingIds: { type: 'array', items: { type: 'string' } },
      reviewState: { type: 'string', enum: ['draft', 'reviewed', 'approved', 'superseded', 'disputed'] },
      materiality: { type: 'object' },
      intendedR1Topics: { type: 'array', items: { type: 'string' } },
      supersedes: { type: ['string', 'null'] },
    },
  },
  NarrativeFragment: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://pbgc-caseworkbench/contribution/narrative-fragment.json',
    type: 'object',
    title: 'NarrativeFragment',
    required: [
      'fragmentId', 'findingIds', 'targetTopicKeys', 'form', 'content',
      'inclusionState', 'approvalState', 'displayOrder',
    ],
    properties: {
      fragmentId: { type: 'string' },
      findingIds: { type: 'array', items: { type: 'string' } },
      targetTopicKeys: { type: 'array', items: { type: 'string' } },
      form: { type: 'string', enum: ['summary', 'detail', 'table', 'footnote', 'appendix', 'citation', 'open_issue'] },
      content: { type: 'string' },
      evidenceRefs: { type: 'array', items: { type: 'string' } },
      inclusionState: { type: 'string', enum: ['candidate', 'selected', 'rejected', 'superseded'] },
      approvalState: { type: 'string', enum: ['proposed', 'reviewed', 'approved'] },
      displayOrder: { type: 'number' },
      conflictGroup: { type: ['string', 'null'] },
    },
  },
  WorkProductContribution: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://pbgc-caseworkbench/contribution/work-product-contribution.json',
    type: 'object',
    title: 'WorkProductContribution',
    required: [
      'productId', 'productVersion', 'caseId', 'producedAt', 'publishedBy',
      'sourceSnapshotId', 'status', 'findings', 'fragments', 'citations',
      'warnings', 'requiredFollowups', 'downstreamDependencies',
    ],
    properties: {
      productId: { type: 'string' },
      productVersion: { type: 'string' },
      caseId: { type: 'string' },
      producedAt: { type: 'string' },
      publishedBy: { type: 'string' },
      sourceSnapshotId: { type: 'string' },
      calculationRunId: { type: ['string', 'null'] },
      status: { type: 'string', enum: ['draft', 'reviewed', 'approved', 'superseded'] },
      findings: { type: 'array', items: { $ref: 'finding.json' } },
      fragments: { type: 'array', items: { $ref: 'narrative-fragment.json' } },
      citations: { type: 'array', items: { $ref: 'evidence-ref.json' } },
      warnings: { type: 'array', items: { type: 'object' } },
      requiredFollowups: { type: 'array', items: { type: 'string' } },
      downstreamDependencies: { type: 'array', items: { type: 'string' } },
    },
  },
};

/* ---------------- deterministic JSON (AMB stableJson, copied) ---------------- */

/** Deterministic JSON encoding with sorted object keys, so two records
 * with the same content compare equal regardless of key insertion order.
 * Bigint values are encoded as `bigint:<decimal>`; `undefined` as
 * `undefined`. Same rule as AMB's stableJson in contribution.ts. */
function contribStableJson(value) {
  if (value === null) return 'null';
  if (typeof value === 'bigint') return 'bigint:' + value.toString();
  if (typeof value === 'undefined') return 'undefined';
  if (typeof value !== 'object') {
    var j = JSON.stringify(value);
    return (j === undefined) ? 'null' : j;
  }
  if (Array.isArray(value)) return '[' + value.map(contribStableJson).join(',') + ']';
  var keys = Object.keys(value).sort();
  return '{' + keys.map(function (k) { return JSON.stringify(k) + ':' + contribStableJson(value[k]); }).join(',') + '}';
}

/* ---------------- identifiers ---------------- */

/** Lowercase; every run of non-[a-z0-9] becomes one "-"; leading/trailing
 * "-" trimmed; empty result becomes "unnamed-document". */
function slugForDocument(documentName) {
  var s = String(documentName === null || documentName === undefined ? '' : documentName).toLowerCase();
  s = s.replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').replace(/-+$/, '');
  return s === '' ? 'unnamed-document' : s;
}

function findingIdForPair(field, docSlug) { return 'r5:' + field + ':' + docSlug; }
function findingIdForDocument(docSlug) { return 'r5:document:' + docSlug; }
function findingIdForDate(dateField) { return 'r5:date:' + dateField; }
function evidenceIdForPair(field, docSlug) { return 'r5-ev:' + field + ':' + docSlug; }
function evidenceIdForRates(kind) { return 'r5-ev:rates:' + kind; }

/** "<caseNumber>R5.contribution.json" — case number verbatim as text
 * (leading zeros kept). */
function contributionFilename(caseNumber) {
  return String(caseNumber === null || caseNumber === undefined ? '' : caseNumber) + 'R5.contribution.json';
}

/* ---------------- small copied helpers ---------------- */

/** Phase-in text for one document column — identical logic to
 * formatPhaseIn (templateFill.js), copied here so this module stays
 * self-contained in Node and in the browser. Parity-tested against it:
 * "$80/80%", "80%", "$80", "" — never a guessed value. */
function contribFormatPhaseIn(col) {
  if (!col) return '';
  var amount = (col.phaseInAmount === null || col.phaseInAmount === undefined) ? null : col.phaseInAmount;
  var percent = (col.phaseInPercent === null || col.phaseInPercent === undefined) ? null : col.phaseInPercent;
  var amtStr = amount !== null ? ('$' + Number(amount).toLocaleString('en-US')) : '';
  var pctStr = percent !== null ? (percent + '%') : '';
  var first = (amtStr && pctStr) ? amtStr + '/' + pctStr : (amtStr || pctStr);
  var lines = [];
  if (first) lines.push(first);
  if (col.phaseInNote !== null && col.phaseInNote !== undefined && String(col.phaseInNote).trim() !== '') lines.push(String(col.phaseInNote));
  return lines.join('\n');
}

/** The provenance entry for a rate kind, if one was supplied — same rule
 * as rateProvenanceFor (types.ts): a single entry or an array, first
 * match wins. */
function contribRateProvenanceFor(prov, fn) {
  var entries = !prov ? [] : (Array.isArray(prov) ? prov : [prov]);
  for (var i = 0; i < entries.length; i++) {
    if (entries[i] && entries[i].function === fn) return entries[i];
  }
  return null;
}

/** All provenance entries for a rate kind, in order. */
function contribRateProvenanceEntriesFor(prov, fn) {
  var entries = !prov ? [] : (Array.isArray(prov) ? prov : [prov]);
  return entries.filter(function (e) { return e && e.function === fn; });
}

/** Review-state mapping (design §7.3, G13). No finding is ever
 * "approved": R5 records no approval ID, reviewer, or approval date. */
function reviewStateForPair(answer, decision) {
  if (decision === 'approved') return 'reviewed';
  if (decision === 'rejected') return 'disputed';
  if (answer && answer.status === 'notApplicable') return 'reviewed';
  return 'draft';
}

/** The itemNeedsReview rule from review.ts, copied so the module can
 * tell whether a pair still needs review without importing review.ts:
 * an N/A pair needs no decision unless rejected; anything else needs an
 * "approved" decision. Used only to derive package status equivalence
 * in tests; assembleR5Contribution derives status from the findings'
 * reviewStates, which encode exactly this rule. */
function contribPairNeedsReview(answer, decision) {
  if (!answer) return true;
  if (answer.status === 'notApplicable' && decision !== 'rejected') return false;
  return decision !== 'approved';
}

/* ---------------- Citation-to-column resolution (v0.11.2) ---------------- */

/** Whether one citation document name matches one column name: exact
 * (after trimming), or the citation is a short name for the column —
 * the column's full documentName starts with it. Citation short names
 * are NOT full column names: the simulator and the scraper prompt cite
 * "Restated Plan Document" while the column reads "Restated Plan
 * Document (2019) — Cedar Falls …". Case-sensitive: names are proper
 * nouns from the same source, and folding case could match a different
 * document. One direction only: a citation longer than the column name
 * never matches it. */
function citationMatchesColumnName(citationDocument, columnName) {
  if (typeof citationDocument !== 'string' || typeof columnName !== 'string') return false;
  var shortName = citationDocument.trim();
  if (shortName === '') return false;
  var fullName = columnName.trim();
  return fullName === shortName || fullName.indexOf(shortName) === 0;
}

/** The name of one document column, whether the column is an object
 * with a documentName or a bare name string. The header-source lookup
 * works on name strings; the provision lookups work on column objects. */
function citationColumnName(column) {
  if (typeof column === 'string') return column;
  return (column && column.documentName) || null;
}

/** All columns a citation document name matches (exact or short-name
 * prefix), in column order. An exact match is returned alone: identity
 * is never ambiguous with a longer name that merely starts the same
 * way. Returns [] when the citation names no reviewed column. */
function findCitationColumnMatches(citationDocument, columns) {
  var out = [];
  if (typeof citationDocument !== 'string' || citationDocument.trim() === '') return out;
  if (!Array.isArray(columns)) return out;
  var shortName = citationDocument.trim();
  for (var i = 0; i < columns.length; i++) {
    var name = citationColumnName(columns[i]);
    if (typeof name !== 'string') continue;
    if (name.trim() === shortName) return [columns[i]];
    if (name.trim().indexOf(shortName) === 0) out.push(columns[i]);
  }
  return out;
}

/** The one column a citation document name resolves to, or null. Exact
 * match wins; a short name must match exactly one column, otherwise
 * null — never guessed. Callers keep the old behaviour on null
 * (dropped citation / D1 placement / repository-document kind) and
 * say so in the exception or audit note. */
function resolveCitationColumn(citationDocument, columns) {
  var matches = findCitationColumnMatches(citationDocument, columns);
  if (matches.length === 1) return matches[0];
  return null;
}

/* ---------------- Image Viewer number resolution (§6.2) ---------------- */

/** Precedence: answer.citation.imageViewerDocumentNumber when non-empty;
 * else the column's imageViewerDocumentNumbers when it holds exactly one
 * entry; else null. The number is stored as text, rendered exactly as
 * recorded, never reformatted. An empty-string number is unknown. */
function resolveImageViewerNumber(answer, documentColumn) {
  var cit = (answer && answer.citation) || {};
  var n = cit.imageViewerDocumentNumber;
  if (typeof n === 'number') n = String(n);
  if (typeof n === 'string' && n !== '') return { number: n, reason: 'answer' };
  if (!documentColumn || !Array.isArray(documentColumn.imageViewerDocumentNumbers)) {
    return { number: null, reason: 'none' };
  }
  var nums = documentColumn.imageViewerDocumentNumbers
    .map(function (x) { return (typeof x === 'number') ? String(x) : x; })
    .filter(function (x) { return typeof x === 'string' && x !== ''; });
  if (nums.length === 1) return { number: nums[0], reason: 'column-single' };
  if (nums.length === 0) return { number: null, reason: 'column-none' };
  return { number: null, reason: 'column-multiple' };
}

/* ---------------- EvidenceRef construction (§6) ---------------- */

/** Whether an answer is citable at passage level: citation.document and
 * citation.section are both non-null, non-empty strings. Flex-import
 * citations carry a document but no section — those are uncitable, and
 * no section is ever invented for them. */
function isCitableAnswer(answer) {
  var cit = (answer && answer.citation) || null;
  if (!cit) return false;
  return typeof cit.document === 'string' && cit.document !== '' &&
    typeof cit.section === 'string' && cit.section !== '';
}

/** Build the EvidenceRef for a present / ambiguous provision answer.
 * Returns null when the answer is uncitable. Never invents a section, a
 * page, or a number. location is always { kind: "document-section",
 * fileName, section, page }. acquisition is "imported": the answer's
 * audit trail never says whether it came from reviewer entry, so no
 * per-answer guess is made. */
function buildEvidenceRefForAnswer(field, docSlug, answer, documentColumn, productVersion) {
  if (!isCitableAnswer(answer)) return null;
  if (typeof field !== 'string' || typeof docSlug !== 'string') {
    throw new TypeError('buildEvidenceRefForAnswer: field and docSlug must be strings.');
  }
  var cit = answer.citation;
  var resolution = resolveImageViewerNumber(answer, documentColumn);
  var page = (cit.page === null || cit.page === undefined) ? null : cit.page;
  var label = R5_PROVISION_LABELS[field] || null;
  return {
    evidenceId: evidenceIdForPair(field, docSlug),
    documentId: cit.document,
    location: { kind: 'document-section', fileName: cit.document, section: cit.section, page: page },
    acquisition: 'imported',
    derivation: null,
    sourceFileHash: null,
    sourceKind: 'plan document',
    title: cit.document,
    versionOrDate: (documentColumn && documentColumn.effectiveDate !== undefined && documentColumn.effectiveDate !== null)
      ? documentColumn.effectiveDate : null,
    imageViewerDocumentNumber: resolution.number,
    originalExcerpt: null,
    accessStatus: 'verified',
    workProductRef: {
      productId: 'R5',
      productVersion: productVersion || R5_PRODUCT_VERSION,
      locationInProduct: label ? ("Plan Summary provisions table, row '" + label + "'") : null,
    },
  };
}

/** Rate-group cell for the rates EvidenceRef (§6.4): one ref per rate
 * group — lump-sum cites B3, annuity cites E3, SPARR cites B8. */
var R5_RATES_CELLS = {
  'lump-sum': { row: 3, cell: 'B3' },
  annuity: { row: 3, cell: 'E3' },
  sparr: { row: 8, cell: 'B8' },
};

/** Build the EvidenceRef for one rate group. Returns null when the
 * provenance entry is absent. File source: spreadsheet-cell on the
 * Outputs sheet of "pbgc-rates-r5-header-v1.1.2.xlsx", acquisition
 * "imported". Paste source (inputs contain "pasted from calculator
 * Outputs"): user-entered location, acquisition "user-entered" — the
 * paste is never presented as file-verified. opts carries the publish
 * context the signature has no room for: { publishedBy, producedAt }. */
function buildEvidenceRefForRates(kind, rateProvenanceEntry, data, productVersion, opts) {
  if (!rateProvenanceEntry) return null;
  if (!R5_RATES_CELLS[kind]) {
    throw new TypeError('buildEvidenceRefForRates: unknown kind "' + kind + '" — want "lump-sum", "annuity", or "sparr".');
  }
  var pv = productVersion || R5_PRODUCT_VERSION;
  var inputs = (typeof rateProvenanceEntry.inputs === 'string') ? rateProvenanceEntry.inputs : '';
  var isPaste = inputs.indexOf('pasted from calculator Outputs') !== -1;
  var cell = R5_RATES_CELLS[kind];
  var ref = {
    evidenceId: evidenceIdForRates(kind),
    derivation: null,
    sourceFileHash: null,
    versionOrDate: null,
    imageViewerDocumentNumber: null,
    originalExcerpt: null,
    accessStatus: 'verified',
    workProductRef: { productId: 'R5', productVersion: pv, locationInProduct: 'R5 header rates table' },
  };
  if (isPaste) {
    ref.documentId = 'pasted-calculator-outputs';
    ref.location = {
      kind: 'user-entered',
      enteredBy: (opts && opts.publishedBy) || 'system',
      enteredDate: (opts && opts.producedAt) || null,
      entryForm: 'rates paste',
    };
    ref.acquisition = 'user-entered';
    ref.sourceKind = 'other';
    ref.title = 'Pasted calculator Outputs';
  } else {
    ref.documentId = 'pbgc-rates-r5-header-v1.1.2.xlsx';
    ref.location = {
      kind: 'spreadsheet-cell',
      fileName: 'pbgc-rates-r5-header-v1.1.2.xlsx',
      sheet: 'Outputs',
      row: cell.row,
      cell: cell.cell,
      columnHeader: null,
    };
    ref.acquisition = 'imported';
    ref.sourceKind = 'work product';
    ref.title = 'PBGC rates calculator (R5 header)';
  }
  return ref;
}

/* ---------------- header evidence (§6.5, v0.7.1 correction) ---------------- */

/** Evidence id for a header finding's source ref. Dates: one per date
 * field. Identity / front-page: one per distinct source, suffixed with
 * the source slug when a finding cites more than one source (a single
 * source uses the plain id). Documents: one per document column. */
function evidenceIdForHeader(group, key) {
  return 'r5-ev:' + group + ':' + key;
}

/** Build the EvidenceRef for one header fact's recorded source. Returns
 * null when no source was recorded — the caller then takes the
 * source-unrecorded path (§6.5), never a guessed source. The ref cites
 * the source as a whole document (location kind "document", no section,
 * no page): header facts are sourced to a document, not to a passage,
 * and no passage is ever invented for them. The actuary's own entry is
 * a user-entered location on the R5 header form; a prior work product
 * is a work-product ref to that product. opts carries the publish
 * context: { publishedBy, producedAt }. */
function buildEvidenceRefForHeader(evidenceId, sourceLabel, fieldLabel, data, productVersion, opts) {
  if (!sourceLabel || typeof sourceLabel !== 'string' || sourceLabel === '') return null;
  if (typeof evidenceId !== 'string' || evidenceId === '') {
    throw new TypeError('buildEvidenceRefForHeader: evidenceId must be a non-empty string.');
  }
  var pv = productVersion || R5_PRODUCT_VERSION;
  var columnNames = (data && Array.isArray(data.documentColumns))
    ? data.documentColumns.map(function (c) { return c.documentName; }) : [];
  var kind = resolveHeaderSourceKind(sourceLabel, columnNames);
  var ref = {
    evidenceId: evidenceId,
    derivation: null,
    sourceFileHash: null,
    versionOrDate: null,
    imageViewerDocumentNumber: null,
    originalExcerpt: null,
    accessStatus: 'verified',
    workProductRef: {
      productId: 'R5',
      productVersion: pv,
      locationInProduct: 'R5 header: ' + fieldLabel,
    },
  };
  if (kind === 'actuary') {
    ref.documentId = 'actuary-entry';
    ref.location = {
      kind: 'user-entered',
      enteredBy: (opts && opts.publishedBy) || 'system',
      enteredDate: (opts && opts.producedAt) || null,
      entryForm: 'R5 header form',
    };
    ref.acquisition = 'user-entered';
    ref.sourceKind = 'other';
    ref.title = 'Actuary entry (R5 header form)';
  } else if (kind === 'book-of-job') {
    ref.documentId = 'Book of Job';
    ref.location = { kind: 'document', fileName: 'Book of Job', section: null, page: null };
    ref.acquisition = 'imported';
    ref.sourceKind = 'PBGC policy';
    ref.title = 'Book of Job';
  } else if (kind === 'work-product') {
    ref.documentId = 'PA_AMB contribution';
    ref.location = { kind: 'work-product', productId: 'AMB', locationInProduct: fieldLabel };
    ref.acquisition = 'derived';
    ref.sourceKind = 'work product';
    ref.title = 'PA_AMB contribution (prior work product)';
  } else if (kind === 'plan-document') {
    ref.documentId = sourceLabel;
    ref.location = { kind: 'document', fileName: sourceLabel, section: null, page: null };
    ref.acquisition = 'imported';
    ref.sourceKind = 'plan document';
    ref.title = sourceLabel;
  } else {
    ref.documentId = sourceLabel;
    ref.location = { kind: 'document', fileName: sourceLabel, section: null, page: null };
    ref.acquisition = 'imported';
    ref.sourceKind = 'other';
    ref.title = sourceLabel;
  }
  return ref;
}

/** Build the EvidenceRef for a document finding: the document itself is
 * the source of its identity, type, dates, and phase-in. The Image
 * Viewer number is the column's single number when exactly one is
 * recorded, else null — and no missing-number issue is raised for it
 * here: the number is surfaced by the passage citations to the same
 * document, and a document-identity citation without one is not a
 * missing passage citation. */
function buildEvidenceRefForDocument(docSlug, documentColumn, productVersion) {
  if (!documentColumn) return null;
  var pv = productVersion || R5_PRODUCT_VERSION;
  var resolution = resolveImageViewerNumber({ citation: { imageViewerDocumentNumber: null } }, documentColumn);
  return {
    evidenceId: evidenceIdForHeader('document', docSlug),
    documentId: documentColumn.documentName,
    location: { kind: 'document', fileName: documentColumn.documentName, section: null, page: null },
    acquisition: 'imported',
    derivation: null,
    sourceFileHash: null,
    sourceKind: 'plan document',
    title: documentColumn.documentName,
    versionOrDate: (documentColumn.effectiveDate === null || documentColumn.effectiveDate === undefined)
      ? null : documentColumn.effectiveDate,
    imageViewerDocumentNumber: resolution.number,
    originalExcerpt: null,
    accessStatus: 'verified',
    workProductRef: {
      productId: 'R5',
      productVersion: pv,
      locationInProduct: 'R5 document columns: ' + documentColumn.documentName,
    },
  };
}

/** Build the EvidenceRef for a present / ambiguous provision answer
 * whose citation records a source document but no section (the
 * flex-import shape). The source document exists and is recorded, so
 * the finding cites the document itself — at document level, with no
 * passage section invented. Returns null when no source document is
 * recorded at all. */
function buildEvidenceRefForAnswerDocument(field, docSlug, answer, documentColumn, productVersion) {
  var cit = (answer && answer.citation) || null;
  if (!cit || typeof cit.document !== 'string' || cit.document === '') return null;
  if (typeof field !== 'string' || typeof docSlug !== 'string') {
    throw new TypeError('buildEvidenceRefForAnswerDocument: field and docSlug must be strings.');
  }
  var pv = productVersion || R5_PRODUCT_VERSION;
  /* isColumn compares the citation against the ONE column the caller
     already resolved (exact or unique short-name match, v0.11.2), so a
     short name must match that column's full name — an exact-only
     comparison here would misclassify every short-name citation as
     "other" and drop its Image Viewer number. */
  var isColumn = !!documentColumn && citationMatchesColumnName(cit.document, documentColumn.documentName);
  var resolution = resolveImageViewerNumber(answer, documentColumn);
  var label = R5_PROVISION_LABELS[field] || null;
  return {
    evidenceId: evidenceIdForPair(field, docSlug),
    documentId: cit.document,
    location: { kind: 'document', fileName: cit.document, section: null, page: null },
    acquisition: 'imported',
    derivation: null,
    sourceFileHash: null,
    sourceKind: isColumn ? 'plan document' : 'other',
    title: cit.document,
    versionOrDate: (documentColumn && documentColumn.effectiveDate !== undefined && documentColumn.effectiveDate !== null)
      ? documentColumn.effectiveDate : null,
    imageViewerDocumentNumber: isColumn ? resolution.number : null,
    originalExcerpt: null,
    accessStatus: 'verified',
    workProductRef: {
      productId: 'R5',
      productVersion: pv,
      locationInProduct: label ? ("Plan Summary provisions table, row '" + label + "'") : null,
    },
  };
}

/* ---------------- citation builder (AMB, §6.3, unchanged) ---------------- */

/** Page number a citation can carry, from the evidence location. Only
 * paginated locations carry a page: `pdf-page` always, `document-section`
 * when its page is known. Spreadsheet cells and user-entered locations
 * have no page. */
function citationPageNumber(ref) {
  var location = ref.location;
  if (location.kind === 'pdf-page') return location.page;
  if (location.kind === 'document-section') return location.page;
  return null;
}

/** "Image Viewer Document #123", or "Image Viewer Document #123, page 5"
 * when a page number is known. The document number is stored as TEXT
 * and rendered exactly as recorded — never reformatted, never inferred.
 * When the number is null or empty, the pending string. */
function renderCitation(ref) {
  var number = ref.imageViewerDocumentNumber;
  if (number === null || number === '') return IMAGE_VIEWER_NUMBER_PENDING;
  var page = citationPageNumber(ref);
  if (page === null) return 'Image Viewer Document #' + number;
  return 'Image Viewer Document #' + number + ', page ' + page;
}

/** The distinct blocking open issue for one material unsupported citation:
 * one issue per citation, keyed by evidence id so repeated handling never
 * duplicates it. Blocking, open until the number is verified from a
 * source or the citation is withdrawn. */
function missingImageViewerIssue(ref) {
  return {
    issueId: 'missing-image-viewer-number:' + ref.evidenceId,
    kind: 'missing-image-viewer-number',
    severity: 'blocking',
    status: 'open',
    message:
      'Image Viewer document number pending for evidence ' + ref.evidenceId + ' (' + ref.title + '). ' +
      'The citation is required for final review; enter the number only from a verified source — never invent one.',
    relatedFindingIds: [],
    relatedEvidenceIds: [ref.evidenceId],
    relatedFragmentIds: [],
  };
}

/** Append the blocking open issue for a material unsupported citation to
 * a log, returning a new log (the input is not mutated). No-op when the
 * reference carries a document number, when the citation is not material
 * (opts.material === false), or when the issue is already recorded. */
function appendMissingImageViewerIssue(log, ref, opts) {
  var number = ref.imageViewerDocumentNumber;
  if (number !== null && number !== '') return log;
  if (opts && opts.material === false) return log;
  var issue = missingImageViewerIssue(ref);
  if (log.openIssues.some(function (i) { return i.issueId === issue.issueId; })) return log;
  return {
    traceEvents: log.traceEvents, findings: log.findings, fragments: log.fragments,
    evidenceRefs: log.evidenceRefs, warnings: log.warnings, decisions: log.decisions,
    openIssues: log.openIssues.concat([issue]),
  };
}

/** Render one citation and, when its document number is unknown and the
 * citation is material, record the blocking open issue in the log. */
function citeEvidence(log, ref, opts) {
  return {
    citation: renderCitation(ref),
    log: appendMissingImageViewerIssue(log, ref, opts),
  };
}

/** Deduplicate identical references while preserving distinct page/cell
 * citations for the same document. Two references are identical when
 * they cite the same source document, the same Image Viewer number, and
 * the same precise location; the first is kept. The evidenceId is
 * deliberately NOT part of the key. */
function dedupeCitations(refs) {
  var seen = {};
  var out = [];
  for (var i = 0; i < refs.length; i++) {
    var ref = refs[i];
    var key = contribStableJson([ref.documentId, ref.imageViewerDocumentNumber, ref.location]);
    if (!seen[key]) {
      seen[key] = true;
      out.push(ref);
    }
  }
  return out;
}

/** Render a list of citations, deduplicated as in dedupeCitations, in
 * first-seen order. */
function renderCitations(refs) {
  return dedupeCitations(refs).map(function (ref) { return renderCitation(ref); });
}

/* ---------------- empty log (AMB, copied) ---------------- */

function createEmptyLog() {
  return {
    traceEvents: [], findings: [], fragments: [], evidenceRefs: [],
    warnings: [], decisions: [], openIssues: [],
  };
}

function isEmptyLog(log) {
  return (
    log.traceEvents.length === 0 &&
    log.findings.length === 0 &&
    log.fragments.length === 0 &&
    log.evidenceRefs.length === 0 &&
    log.warnings.length === 0 &&
    log.decisions.length === 0 &&
    log.openIssues.length === 0
  );
}

/* ---------------- publication (§5–§7) ---------------- */

function contribMissingEvidenceIssue(findingId, exceptionText) {
  return {
    issueId: 'missing-evidence:' + findingId,
    kind: 'missing-evidence',
    severity: 'blocking',
    status: 'open',
    message: exceptionText,
    relatedFindingIds: [findingId],
    relatedEvidenceIds: [],
    relatedFragmentIds: [],
  };
}

/** NON-blocking open issue for a header fact whose source truly is not
 * recorded anywhere (v0.7.1 correction). This is not a missing-evidence
 * claim: the fact itself is recorded; only its source is unrecorded.
 * The message names what to record, so the reviewer can resolve it in
 * the header form. Never blocking, never a guessed source. */
function contribSourceUnrecordedIssue(findingId, what) {
  return {
    issueId: 'source-unrecorded:' + findingId,
    kind: 'other',
    severity: 'non-blocking',
    status: 'open',
    message: 'Source unrecorded for ' + what + '. Record the source in the header form (TWG Memo, Trusteeship Agreement, cms-screens, PIP, plan document, Book of Job, or actuary entry) — never guess one.',
    relatedFindingIds: [findingId],
    relatedEvidenceIds: [],
    relatedFragmentIds: [],
  };
}

function contribUnplacedIssue(issueId, findingId, what) {
  return {
    issueId: issueId,
    kind: 'unplaced',
    severity: 'non-blocking',
    status: 'open',
    message: 'No sourced R1 placement for ' + what + '. Left unplaced — see CONTRIBUTION_DESIGN.md §9. The R1 module must not guess a section.',
    relatedFindingIds: [findingId],
    relatedEvidenceIds: [],
    relatedFragmentIds: [],
  };
}

function contribEndSentence(s) {
  return /[.!?]$/.test(s) ? s : s + '.';
}

function contribLookupDateFromInputs(inputs) {
  var m = /lookupDate=([^,\s;]+)/.exec(inputs || '');
  return m ? m[1] : 'not recorded';
}

function contribTidFromInputs(inputs) {
  var m = /TID=([^,\s;]+)/.exec(inputs || '');
  return m ? m[1] : 'not recorded';
}

/** Publish findings from the reviewed R5 state. Returns a WorkProductLog:
 * { traceEvents: [], findings, fragments: [], evidenceRefs, warnings,
 * decisions: [], openIssues }. Fragments is always [] (§7.1 — the filled
 * .docx is the narrative). Log decisions is always [] — review decisions
 * stay in the audit log, not in the package. */
function publishR5Findings(input) {
  if (!input || typeof input !== 'object') {
    throw new TypeError('publishR5Findings: input must be an object.');
  }
  var data = input.data;
  if (!data || typeof data !== 'object') {
    throw new TypeError('publishR5Findings: input.data must be the reviewed R5 JSON object.');
  }
  var decisions = input.decisions || {};
  if (typeof decisions !== 'object') throw new TypeError('publishR5Findings: input.decisions must be an object.');
  // input.sameMarks is part of the snapshot input; it does not change
  // finding content (each document column is reviewed on its own).
  var productVersion = input.productVersion || R5_PRODUCT_VERSION;
  var publishedBy = input.publishedBy || 'system';
  var producedAt = input.producedAt || null;

  var planMetadata = data.planMetadata || {};
  var coverPage = data.coverPage || {};
  var columns = Array.isArray(data.documentColumns) ? data.documentColumns : [];
  var provisions = (data.provisions && typeof data.provisions === 'object') ? data.provisions : {};
  var caseId = (planMetadata.caseNumber === null || planMetadata.caseNumber === undefined)
    ? '' : String(planMetadata.caseNumber);

  var findings = [];
  var evidenceRefs = [];
  var warnings = [];
  var openIssues = [];
  var seenIssueIds = {};
  function addIssue(issue) {
    if (seenIssueIds[issue.issueId]) return;
    seenIssueIds[issue.issueId] = true;
    openIssues.push(issue);
  }
  function addWarning(warning) {
    if (warnings.some(function (w) { return w.warningId === warning.warningId; })) return;
    warnings.push(warning);
  }

  /* Document slugs: a reorder of documentColumns must not change any
     finding ID. Later columns that slug identically take -d2, -d3
     suffixes in column order, plus a blocking warning. */
  var slugSeen = {};
  var docSlugs = columns.map(function (col) {
    var base = slugForDocument(col.documentName);
    var n = (slugSeen[base] || 0) + 1;
    slugSeen[base] = n;
    return n === 1 ? base : base + '-d' + n;
  });
  Object.keys(slugSeen).forEach(function (base) {
    if (slugSeen[base] < 2) return;
    var colliding = [];
    columns.forEach(function (col, i) {
      if (slugForDocument(col.documentName) === base) colliding.push(i);
    });
    var names = colliding.map(function (i) { return '"' + columns[i].documentName + '"'; }).join(', ');
    var suffixes = colliding.slice(1).map(function (i) { return docSlugs[i]; }).join('", "');
    addWarning({
      warningId: 'duplicate-document-slug:' + base,
      message: 'Document columns ' + names + ' all slug to "' + base + '". The later columns use slugs "' + suffixes + '". Duplicate document names are a data issue.',
      severity: 'blocking',
      relatedFindingIds: colliding.map(function (i) { return findingIdForDocument(docSlugs[i]); }),
      relatedEvidenceIds: [],
    });
  });

  function newFinding(findingId, claimType, value, units, basis, effectivePeriod, statement, rationale, reviewState, topics) {
    return {
      findingId: findingId,
      caseId: caseId,
      originatingWorkProduct: 'R5',
      originatingVersion: productVersion,
      claimType: claimType,
      subjectScope: 'plan',
      subjectIds: [],
      effectivePeriod: effectivePeriod,
      valueAndUnits: { value: value, units: units, basis: basis },
      findingStatement: statement,
      rationale: rationale,
      evidenceRefs: [],
      missingEvidenceException: null,
      derivedFromFindingIds: [],
      reviewState: reviewState,
      materiality: { material: true, rule: null },
      intendedR1Topics: topics,
      supersedes: null,
    };
  }

  /* Record the Image Viewer issue for one attached EvidenceRef. A
     column-multiple ref gets the more specific blocking "other" issue
     (no number is picked); any other number-less ref gets the AMB
     missing-image-viewer-number issue. */
  function recordRefIssues(ref, resolutionReason) {
    if (!ref) return;
    if (ref.imageViewerDocumentNumber !== null && ref.imageViewerDocumentNumber !== '') return;
    if (resolutionReason === 'column-multiple') {
      var col = null;
      for (var i = 0; i < columns.length; i++) {
        if (columns[i].documentName === ref.documentId) { col = columns[i]; break; }
      }
      var nums = col ? col.imageViewerDocumentNumbers.filter(function (x) { return x !== '' && x !== null && x !== undefined; }).join(', ') : '';
      addIssue({
        issueId: 'multiple-image-viewer-numbers:' + ref.evidenceId,
        kind: 'other',
        severity: 'blocking',
        status: 'open',
        message: 'Multiple Image Viewer numbers are recorded for ' + ref.documentId + ' (' + nums + '); no single number identifies the cited passage. Enter the passage\'s number from a verified source — never pick one.',
        relatedFindingIds: [],
        relatedEvidenceIds: [ref.evidenceId],
        relatedFragmentIds: [],
      });
      return;
    }
    var log0 = { traceEvents: [], findings: [], fragments: [], evidenceRefs: [], warnings: [], decisions: [], openIssues: openIssues };
    var out = appendMissingImageViewerIssue(log0, ref);
    out.openIssues.forEach(function (issue) { addIssue(issue); });
  }

  /* ---- 5.1 provision findings: one per (field, document) pair ---- */
  R5_PROVISION_FIELDS.forEach(function (field) {
    var label = R5_PROVISION_LABELS[field];
    var answers = Array.isArray(provisions[field]) ? provisions[field] : [];
    columns.forEach(function (col, docIndex) {
      var answer = answers[docIndex] || { status: 'missing', value: null, citation: null, note: null, audit: [] };
      var docName = col.documentName;
      var docSlug = docSlugs[docIndex];
      var dCode = 'D' + (docIndex + 1);
      var findingId = findingIdForPair(field, docSlug);
      var decision = decisions[field + ':' + docIndex] || 'pending';
      var reviewState = reviewStateForPair(answer, decisions[field + ':' + docIndex]);

      var baseTopics = (R5_FIELD_TOPICS[field] || []).slice();
      var topics = baseTopics.slice();
      function addTopic(t) { if (topics.indexOf(t) === -1) topics.push(t); }
      /* additionalProvisions freeze overlay (§8.1): mechanical string
         match on the reviewed value. The design writes the substring
         "freez", but its own example value ("Accruals frozen ...")
         contains "frozen", not "freez" — so the match is /freez|froz/i
         (freeze / frozen / freezing). See docs/CONTRIBUTION.md. */
      if (field === 'additionalProvisions' && typeof answer.value === 'string' && /freez|froz/i.test(answer.value)) {
        addTopic('interpretations');
      }
      if (answer.status === 'missing') addTopic('data_issues');
      if (answer.status === 'ambiguous') { addTopic('data_issues'); addTopic('interpretations'); }

      var val = (answer.value === null || answer.value === undefined) ? '' : String(answer.value);
      var statement = '';
      var claimType = 'fact';
      var value = val;
      var exception = null;
      var ref = null;
      var resolutionReason = null;
      if (answer.status === 'present') {
        claimType = 'fact';
        value = val;
        statement = label + ' per ' + docName + ': ' + val + '.';
      } else if (answer.status === 'notApplicable') {
        claimType = 'fact';
        value = 'N/A';
        statement = label + ' per ' + docName + ': not applicable to this plan.';
        exception = 'No provision states this item; the document was consulted and the item is not applicable to this plan. A negative finding is not citable to a passage.';
      } else if (answer.status === 'missing') {
        claimType = 'exception';
        value = 'missing';
        statement = label + ' per ' + docName + ': no provision found — nothing recorded.';
        exception = 'No passage states this provision in ' + docName + '; nothing was found and nothing was recorded. The value is missing, never guessed.';
      } else { /* ambiguous */
        claimType = 'interpretation';
        value = val;
        if (answer.note !== null && answer.note !== undefined && String(answer.note) !== '') {
          statement = label + ' per ' + docName + ': ' + val + ' — AMBIGUOUS: ' + String(answer.note) + '.';
        } else {
          statement = label + ' per ' + docName + ': ' + val + ' — AMBIGUOUS: no note recorded.';
        }
      }

      if (answer.status === 'present' || answer.status === 'ambiguous') {
        if (isCitableAnswer(answer)) {
          /* Citation-to-column resolution (v0.11.2): a citation may
             name a column by its short name ("Restated Plan Document"
             for the "Restated Plan Document (2019) — …" column). Exact
             match wins; a short name must match exactly one column.
             No match drops the citation (unchanged); a short name
             matching more than one column is never guessed — it is
             dropped with its own ambiguity warning. */
          var citedMatches = findCitationColumnMatches(answer.citation.document, columns);
          if (citedMatches.length === 0) {
            /* Dropped evidence: the citation names a document that is
               not one of the reviewed columns — dropped, never cited. */
            exception = 'Citation names ' + answer.citation.document + ', which is not one of the reviewed document columns; the citation was dropped, never cited.';
            addWarning({
              warningId: 'dropped-evidence:' + findingId,
              message: 'Citation for ' + findingId + ' names "' + answer.citation.document + '", which is not one of the reviewed document columns; the citation was dropped, never cited.',
              severity: 'blocking',
              relatedFindingIds: [findingId],
              relatedEvidenceIds: [],
            });
          } else if (citedMatches.length > 1) {
            /* Ambiguous citation: the short name matches more than one
               reviewed column — never guessed, never cited. */
            exception = 'Citation names ' + answer.citation.document + ', which matches more than one reviewed document column (' +
              citedMatches.map(function (c) { return c.documentName; }).join('; ') + '); the citation was not guessed at, never cited.';
            addWarning({
              warningId: 'ambiguous-citation:' + findingId,
              message: 'Citation for ' + findingId + ' names "' + answer.citation.document + '", which matches more than one reviewed document column (' +
                citedMatches.map(function (c) { return c.documentName; }).join('; ') + '); the citation was not guessed at, never cited.',
              severity: 'blocking',
              relatedFindingIds: [findingId],
              relatedEvidenceIds: [],
            });
          } else {
            var citedCol = citedMatches[0];
            ref = buildEvidenceRefForAnswer(field, docSlug, answer, citedCol, productVersion);
            resolutionReason = resolveImageViewerNumber(answer, citedCol).reason;
          }
        } else if (answer.citation && typeof answer.citation.document === 'string' && answer.citation.document !== '') {
          /* Document-level citation (v0.7.1 correction): the source
             document is recorded — the flex-import case, where the
             citation carries a document but no section — so the finding
             cites the document itself. No passage section is invented.
             The dropped / ambiguous-citation rule DOES apply here
             (v0.11.3, R5-03): the column lookup uses the same
             short-name rule (v0.11.2), and a short name matching no
             reviewed column, or more than one, is dropped with the
             same warning and blocking missing-evidence issue as the
             passage branch — never cited as verified evidence. Only
             a unique match cites the column (sourceKind "plan
             document", Image Viewer number from the column). */
          var docMatches = findCitationColumnMatches(answer.citation.document, columns);
          if (docMatches.length === 0) {
            /* Dropped evidence: the citation names a document that is
               not one of the reviewed columns — dropped, never cited. */
            exception = 'Citation names ' + answer.citation.document + ', which is not one of the reviewed document columns; the citation was dropped, never cited.';
            addWarning({
              warningId: 'dropped-evidence:' + findingId,
              message: 'Citation for ' + findingId + ' names "' + answer.citation.document + '", which is not one of the reviewed document columns; the citation was dropped, never cited.',
              severity: 'blocking',
              relatedFindingIds: [findingId],
              relatedEvidenceIds: [],
            });
            addIssue(contribMissingEvidenceIssue(findingId, exception));
          } else if (docMatches.length > 1) {
            /* Ambiguous citation: the short name matches more than one
               reviewed column — never guessed, never cited. */
            exception = 'Citation names ' + answer.citation.document + ', which matches more than one reviewed document column (' +
              docMatches.map(function (c) { return c.documentName; }).join('; ') + '); the citation was not guessed at, never cited.';
            addWarning({
              warningId: 'ambiguous-citation:' + findingId,
              message: 'Citation for ' + findingId + ' names "' + answer.citation.document + '", which matches more than one reviewed document column (' +
                docMatches.map(function (c) { return c.documentName; }).join('; ') + '); the citation was not guessed at, never cited.',
              severity: 'blocking',
              relatedFindingIds: [findingId],
              relatedEvidenceIds: [],
            });
            addIssue(contribMissingEvidenceIssue(findingId, exception));
          } else {
            var docCol = docMatches[0];
            ref = buildEvidenceRefForAnswerDocument(field, docSlug, answer, docCol, productVersion);
            resolutionReason = 'document-level';
          }
        } else {
          exception = 'No citation is recorded for ' + label + ' in ' + docName + '; no source document is recorded for this answer.';
        }
      }

      var citedPart;
      if (ref && ref.location && ref.location.kind === 'document') {
        citedPart = 'Cited ' + answer.citation.document + ' (document-level; no passage section recorded). ';
      } else if (ref) {
        citedPart = 'Cited ' + dCode + ' §' + answer.citation.section + '. ';
      } else {
        citedPart = 'No passage citation recorded. ';
      }
      var auditPart = '';
      if (answer.audit && answer.audit.length) {
        auditPart = 'Audit: ' + answer.audit.join('; ') + '. ';
      }
      var rationale = 'R5 review pair ' + field + ':' + docIndex + ', decision ' + decision + '. ' + citedPart + auditPart;

      var finding = newFinding(
        findingId, claimType, value, null, 'per ' + docName,
        { start: (col.effectiveDate === null || col.effectiveDate === undefined) ? null : col.effectiveDate, end: null },
        statement, rationale, reviewState, topics,
      );
      if (ref) {
        finding.evidenceRefs = [ref.evidenceId];
        evidenceRefs.push(ref);
        /* Passage citations get the Image Viewer number check; a
           document-level citation does not — its source has no passage
           number to be missing. */
        if (ref.location && ref.location.kind === 'document-section') {
          recordRefIssues(ref, resolutionReason);
        }
      } else if (exception) {
        finding.missingEvidenceException = exception;
      }
      if (answer.status === 'missing') {
        addIssue(contribMissingEvidenceIssue(findingId, exception));
      }
      /* Uncitable present / ambiguous answers carry the exception
         only — no open issue is specified for them (§5.1). */
      if (answer.status === 'present' || answer.status === 'ambiguous') {
        /* A present / ambiguous answer whose citation was dropped (no
           matching column, or an ambiguous short name — both resolve
           to null, v0.11.2) carries a blocking missing-evidence issue. */
        if (!ref && exception && resolveCitationColumn((answer.citation && answer.citation.document) || '', columns) === null && isCitableAnswer(answer)) {
          addIssue(contribMissingEvidenceIssue(findingId, exception));
        }
      }
      if (baseTopics.length === 0) {
        addIssue(contribUnplacedIssue('unplaced:r5:' + field + ':' + docSlug, findingId,
          'provision ' + field + ' per ' + docName));
      }
      /* Adoption-date divergence (§12.1): the .docx renders the column
         value; the contribution carries the provision answer as reviewed.
         Flagged, never silently resolved. */
      if (field === 'adoptionDate' && col.adoptionDate !== null && col.adoptionDate !== undefined && col.adoptionDate !== '' &&
          answer.status === 'present' && answer.value !== null && answer.value !== undefined && answer.value !== '' &&
          String(answer.value) !== String(col.adoptionDate)) {
        var divMessage = 'Adoption date differs for ' + dCode + ': the document column says ' + col.adoptionDate + '; the reviewed adoptionDate provision answer says ' + answer.value + '. The .docx shows the column value; the contribution carries the provision answer as reviewed.';
        addWarning({
          warningId: 'adoption-date-divergence:' + dCode,
          message: divMessage,
          severity: 'blocking',
          relatedFindingIds: [findingId],
          relatedEvidenceIds: [],
        });
        addIssue({
          issueId: 'adoption-date-divergence:' + dCode,
          kind: 'other',
          severity: 'blocking',
          status: 'open',
          message: divMessage,
          relatedFindingIds: [findingId],
          relatedEvidenceIds: [],
          relatedFragmentIds: [],
        });
      }
      findings.push(finding);
    });
  });

  /* ---- 5.2 document findings: one per document column ---- */
  columns.forEach(function (col, docIndex) {
    var docSlug = docSlugs[docIndex];
    var findingId = findingIdForDocument(docSlug);
    var phaseText = contribFormatPhaseIn(col);
    var phasePart;
    if (phaseText === '') {
      phasePart = 'none recorded.';
    } else {
      var lines = phaseText.split('\n');
      phasePart = contribEndSentence(lines[0]);
      if (lines.length > 1) phasePart += ' ' + contribEndSentence(lines.slice(1).join(' '));
    }
    var statement = 'Plan document ' + col.documentName + ' (' + col.documentType + '): effective ' +
      ((col.effectiveDate === null || col.effectiveDate === undefined || col.effectiveDate === '') ? 'date unknown' : col.effectiveDate) +
      ', adopted ' +
      ((col.adoptionDate === null || col.adoptionDate === undefined || col.adoptionDate === '') ? 'date unknown' : col.adoptionDate) +
      '. Phase-in: ' + phasePart;
    /* The document itself is the source; no exception text is needed.
       (Kept as a defensive fallback only — buildEvidenceRefForDocument
       returns null solely when there is no document column at all.) */
    var exception = 'No document column is recorded for this finding; the document itself could not be cited as its source.';
    var topics = ['plan_documents'];
    if (col.phaseInPercent !== null && col.phaseInPercent !== undefined ||
        col.phaseInAmount !== null && col.phaseInAmount !== undefined ||
        col.phaseInNote !== null && col.phaseInNote !== undefined) {
      topics.push('phase_in');
    }
    var finding = newFinding(
      findingId, 'fact', col.documentName, null, col.documentType,
      { start: (col.effectiveDate === null || col.effectiveDate === undefined) ? null : col.effectiveDate, end: null },
      statement,
      'R5 document column ' + (docIndex + 1) + ' of ' + columns.length + ': identity, type, dates, and phase-in as recorded in the reviewed R5 JSON. The adoption date shown is the document-column value; the provision-answer adoption date is reported separately as its own finding. Source: the document itself (' + col.documentName + ').',
      'reviewed', topics,
    );
    /* v0.7.1 correction: the document itself is the source of its own
       identity, type, dates, and phase-in — the finding cites it, with
       no missing-evidence exception and no missing-evidence issue. */
    var docRef = buildEvidenceRefForDocument(docSlug, col, productVersion);
    if (docRef) {
      finding.evidenceRefs = [docRef.evidenceId];
      evidenceRefs.push(docRef);
    } else {
      finding.missingEvidenceException = exception;
    }
    findings.push(finding);
  });

  /* ---- 5.3 header date findings: one per non-null cover-page date ---- */
  /* v0.7.1 correction: a header date DOES have a source — the Book of
     Job, the plan data repository (TWG Memo, Trusteeship Agreement,
     cms-screens, PIP), a plan document, or the actuary's own entry —
     recorded per fact in data.headerSources. The finding cites that
     source. Only a date whose source truly is not recorded takes the
     exception path, and then only as a NON-blocking source-unrecorded
     issue — never a blocking missing-evidence claim, never a guessed
     source. */
  R5_DATE_FIELDS.forEach(function (df) {
    var date = coverPage[df.field];
    if (date === null || date === undefined || date === '') return;
    var dateStr = String(date);
    var findingId = findingIdForDate(df.field);
    var source = headerSourceFor(data, df.field);
    var finding = newFinding(
      findingId, 'fact', dateStr, null, null,
      { start: dateStr, end: dateStr },
      df.label + ': ' + dateStr + '.',
      'Header date as recorded in the reviewed R5 JSON (coverPage.' + df.field + '). Source: ' + (source || 'unrecorded — record it in the header form; never guess one.') + '.',
      'reviewed', df.topics.slice(),
    );
    if (source) {
      var dateRef = buildEvidenceRefForHeader(evidenceIdForHeader('date', df.field), source, df.label, data, productVersion, { publishedBy: publishedBy, producedAt: producedAt });
      if (dateRef) {
        finding.evidenceRefs = [dateRef.evidenceId];
        evidenceRefs.push(dateRef);
      }
    }
    if (finding.evidenceRefs.length === 0) {
      finding.missingEvidenceException = 'Source unrecorded for ' + df.label + ' (' + dateStr + '): the date is recorded in the R5 cover page, but no source was recorded for it. Record the source in the header form — TWG Memo, Trusteeship Agreement, cms-screens, PIP, plan document, Book of Job, or actuary entry — never guess one.';
      addIssue(contribSourceUnrecordedIssue(findingId, df.label + ' (' + dateStr + ')'));
    }
    findings.push(finding);
  });

  /* Helper for the two multi-field header findings (identity,
     front-page facts): one EvidenceRef per DISTINCT recorded source
     (one ref when every recorded field shares a source), and the list
     of fields whose source is unrecorded. Returns { refs, unrecorded }.
     The finding cites its real sources; unrecorded fields are named in
     a non-blocking source-unrecorded issue, never a blocking
     missing-evidence claim. */
  function headerGroupRefs(findingKind, findingKey, fields, fieldLabel) {
    var bySource = {};
    var sourceOrder = [];
    var unrecorded = [];
    fields.forEach(function (field) {
      var s = headerSourceFor(data, field);
      if (!s) { unrecorded.push(field); return; }
      if (!bySource[s]) { bySource[s] = true; sourceOrder.push(s); }
    });
    var refs = sourceOrder.map(function (s) {
      var id = sourceOrder.length === 1
        ? evidenceIdForHeader(findingKind, findingKey)
        : evidenceIdForHeader(findingKind, findingKey + ':' + slugForDocument(s));
      return buildEvidenceRefForHeader(id, s, fieldLabel, data, productVersion, { publishedBy: publishedBy, producedAt: producedAt });
    }).filter(function (r) { return !!r; });
    return { refs: refs, unrecorded: unrecorded, sources: sourceOrder };
  }
  function applyHeaderGroup(finding, group, fieldLabels) {
    if (group.refs.length) {
      finding.evidenceRefs = group.refs.map(function (r) { return r.evidenceId; });
      group.refs.forEach(function (r) { evidenceRefs.push(r); });
    }
    if (group.unrecorded.length) {
      var names = group.unrecorded.map(function (f) { return fieldLabels[f] || f; }).join(', ');
      addIssue(contribSourceUnrecordedIssue(finding.findingId, fieldLabels.__what + ' — ' + names));
    }
    if (finding.evidenceRefs.length === 0) {
      finding.missingEvidenceException = 'Source unrecorded for ' + fieldLabels.__what + ': the facts are recorded in the R5 header, but no source was recorded for any of them. Record the source in the header form — TWG Memo, Trusteeship Agreement, cms-screens, PIP, plan document, Book of Job, or actuary entry — never guess one.';
    }
    return finding;
  }

  /* ---- 5.4 plan-identity finding: one per package ---- */
  var planNumber = planMetadata.planNumber;
  var planNumberText = (planNumber === null || planNumber === undefined || planNumber === '')
    ? 'not recorded' : String(planNumber);
  var planName = (planMetadata.planName === null || planMetadata.planName === undefined) ? '' : String(planMetadata.planName);
  var identityGroup = headerGroupRefs('header', 'identity', R5_HEADER_IDENTITY_FIELDS, 'plan identity');
  var identitySourcesText = identityGroup.sources.length
    ? identityGroup.sources.join('; ')
    : 'unrecorded — record it in the header form; never guess one.';
  var identityFinding = newFinding(
    'r5:header:identity', 'fact', planName, null, 'case ' + caseId + '; plan number ' + planNumberText,
    { start: null, end: null },
    'Plan: ' + planName + ' — Plan No. ' + planNumberText + ', case ' + caseId + '.',
    'Plan identity as recorded in the reviewed R5 JSON (planMetadata). Case processing section: ' +
      ((planMetadata.caseProcessingSection === null || planMetadata.caseProcessingSection === undefined || planMetadata.caseProcessingSection === '') ? 'not recorded' : String(planMetadata.caseProcessingSection)) +
      '. Actuary: ' +
      ((planMetadata.actuary === null || planMetadata.actuary === undefined || planMetadata.actuary === '') ? 'not recorded' : String(planMetadata.actuary)) +
      '. Auditor: ' +
      ((planMetadata.auditor === null || planMetadata.auditor === undefined || planMetadata.auditor === '') ? 'not recorded' : String(planMetadata.auditor)) +
      '. Sources: ' + identitySourcesText,
    'reviewed', [],
  );
  /* v0.7.1 correction: plan identity cites its recorded sources (one
     ref per distinct source); unrecorded fields are a non-blocking
     source-unrecorded issue, never a blocking missing-evidence claim. */
  applyHeaderGroup(identityFinding, identityGroup, {
    __what: 'plan identity (plan name, plan number, case number)',
    planName: 'plan name', planNumber: 'plan number', caseNumber: 'case number',
    caseProcessingSection: 'case processing section', actuary: 'actuary', auditor: 'auditor',
  });
  addIssue(contribUnplacedIssue('unplaced:r5:identity:header', 'r5:header:identity',
    'plan identity (plan name, plan number, case number)'));
  findings.push(identityFinding);

  /* ---- 5.5 front-page-facts finding: one per package ---- */
  function orNotRecorded(v) {
    return (v === null || v === undefined || v === '') ? 'not recorded' : String(v);
  }
  var assetsText = (planMetadata.planAssets === null || planMetadata.planAssets === undefined)
    ? 'not recorded' : '$' + Number(planMetadata.planAssets).toLocaleString('en-US');
  var frontPageGroup = headerGroupRefs('header', 'front-page-facts', R5_HEADER_FRONT_PAGE_FIELDS, 'front-page facts');
  var frontPageSourcesText = frontPageGroup.sources.length
    ? frontPageGroup.sources.join('; ')
    : 'unrecorded — record it in the header form; never guess one.';
  var frontPageFinding = newFinding(
    'r5:header:front-page-facts', 'fact',
    orNotRecorded(planMetadata.fundingStatus), null, null,
    { start: null, end: null },
    'Front-page facts: employer status ' + orNotRecorded(planMetadata.employerStatus) +
      '; successor plan ' + orNotRecorded(planMetadata.successorPlan) +
      '; plan assets ' + assetsText +
      '; funding status ' + orNotRecorded(planMetadata.fundingStatus) + '.',
    'Header facts as recorded in the reviewed R5 JSON (planMetadata). These are front-page values. Sources: ' + frontPageSourcesText,
    'reviewed', [],
  );
  /* v0.7.1 correction: same as plan identity — cite the recorded
     sources; unrecorded fields are a non-blocking source-unrecorded
     issue, never a blocking missing-evidence claim. */
  applyHeaderGroup(frontPageFinding, frontPageGroup, {
    __what: 'front-page facts (employer status, successor plan, plan assets, funding status)',
    employerStatus: 'employer status', successorPlan: 'successor plan', planAssets: 'plan assets',
    sparr: 'SPARR', fundingStatus: 'funding status',
  });
  addIssue(contribUnplacedIssue('unplaced:r5:front-page-facts:header', 'r5:header:front-page-facts',
    'front-page facts (employer status, successor plan, plan assets, funding status)'));
  findings.push(frontPageFinding);

  /* ---- 5.6 rates findings: one per rate group, only when values exist ---- */
  var dopt = (coverPage.dopt === null || coverPage.dopt === undefined) ? null : String(coverPage.dopt);
  var segments = Array.isArray(coverPage.pbgcLumpSumSegments) ? coverPage.pbgcLumpSumSegments : [];
  var schedule = Array.isArray(coverPage.pbgcAnnuitySchedule) ? coverPage.pbgcAnnuitySchedule : [];
  var sparr = (planMetadata.sparr === null || planMetadata.sparr === undefined) ? null : planMetadata.sparr;
  var prov = coverPage.rateProvenance || null;

  function ratesRationale(entries, hasEntry) {
    var inputs = entries.map(function (e) { return e.inputs || ''; }).filter(function (s) { return s !== ''; });
    var text = inputs.length ? inputs.join('; ') : (hasEntry ? 'no provenance inputs recorded' : 'no provenance entry recorded');
    return 'Rates as recorded in the reviewed R5 JSON. Provenance: ' + text + '.';
  }
  function publishRatesFinding(kind, findingId, claimType, statement, value, basis, exceptionText, entry) {
    var finding = newFinding(
      findingId, claimType, value, 'percent', basis,
      { start: dopt, end: dopt },
      statement, '', 'reviewed', kind === 'sparr' ? [] : ['valuation_rates'],
    );
    if (kind === 'lump-sum') {
      finding.rationale = ratesRationale(contribRateProvenanceEntriesFor(prov, 'PPALSRATE'), !!entry);
    } else if (kind === 'annuity') {
      finding.rationale = ratesRationale(contribRateProvenanceEntriesFor(prov, 'RATETIER'), !!entry);
    } else {
      finding.rationale = ratesRationale(contribRateProvenanceEntriesFor(prov, 'SPARR'), !!entry);
    }
    if (entry) {
      var ref = buildEvidenceRefForRates(kind, entry, data, productVersion, { publishedBy: publishedBy, producedAt: producedAt });
      if (ref) {
        finding.evidenceRefs = [ref.evidenceId];
        evidenceRefs.push(ref);
        recordRefIssues(ref, null);
      } else {
        finding.missingEvidenceException = exceptionText;
        addIssue(contribMissingEvidenceIssue(findingId, exceptionText));
      }
    } else {
      finding.missingEvidenceException = exceptionText;
      addIssue(contribMissingEvidenceIssue(findingId, exceptionText));
    }
    if (kind === 'sparr') {
      addIssue(contribUnplacedIssue('unplaced:r5:sparr:header', findingId,
        'the SPARR value (front-page line F)'));
    }
    findings.push(finding);
  }

  if (segments.length > 0) {
    var lsEntry = contribRateProvenanceFor(prov, 'PPALSRATE');
    var lsClauses = segments.map(function (s) { return s.rate + '% for ' + s.period; }).join('; ');
    var lsStatement = lsEntry
      ? 'PBGC lump-sum segment rates (PPALSRATE): ' + lsClauses + '.'
      : 'PBGC lump-sum segment rates: ' + lsClauses + ' — no PPALSRATE provenance entry is recorded; the rates are not certified as BCV-calculated.';
    publishRatesFinding('lump-sum', 'r5:rates:lump-sum-segments',
      lsEntry ? 'derived_result' : 'exception', lsStatement,
      segments.map(function (s) { return s.rate + '%'; }).join(', '),
      lsEntry ? ('lookup date ' + contribLookupDateFromInputs(lsEntry.inputs)) : null,
      'Lump-sum segment rates values are present without a PPALSRATE provenance entry; the rates are not certified as BCV-calculated.',
      lsEntry);
  }
  if (schedule.length > 0) {
    var anEntry = contribRateProvenanceFor(prov, 'RATETIER');
    var anClauses = schedule.map(function (s) { return s.rate + '% for ' + s.period; }).join('; ');
    var anStatement = anEntry
      ? 'PBGC annuity schedule rates (RATETIER): ' + anClauses + '.'
      : 'PBGC annuity schedule rates: ' + anClauses + ' — no RATETIER provenance entry is recorded; the rates are not certified as BCV-calculated.';
    publishRatesFinding('annuity', 'r5:rates:annuity-schedule',
      anEntry ? 'derived_result' : 'exception', anStatement,
      schedule.map(function (s) { return s.rate + '%'; }).join(', '),
      anEntry ? ('lookup date ' + contribLookupDateFromInputs(anEntry.inputs)) : null,
      'Annuity schedule rates values are present without a RATETIER provenance entry; the rates are not certified as BCV-calculated.',
      anEntry);
  }
  if (sparr !== null) {
    var spEntry = contribRateProvenanceFor(prov, 'SPARR');
    var spStatement = spEntry
      ? 'SPARR: ' + sparr + '%.'
      : 'SPARR: ' + sparr + '% — no SPARR provenance entry is recorded; the rates are not certified as BCV-calculated.';
    publishRatesFinding('sparr', 'r5:rates:sparr',
      spEntry ? 'derived_result' : 'exception', spStatement,
      String(sparr),
      spEntry ? ('TID ' + contribTidFromInputs(spEntry.inputs)) : null,
      'SPARR values are present without a SPARR provenance entry; the rates are not certified as BCV-calculated.',
      spEntry);
  }
  if (segments.length === 0 && schedule.length === 0 && sparr === null) {
    addWarning({
      warningId: 'rates-not-calculated',
      message: 'Rates not calculated — the rates table will show CALCULATED until the calculator output is imported.',
      severity: 'warning',
      relatedFindingIds: [],
      relatedEvidenceIds: [],
    });
  }

  /* EvidenceRefs: every ref built, deduped by evidenceId, first
     occurrence wins, first-seen order. */
  var seenEvidence = {};
  var dedupedEvidence = [];
  evidenceRefs.forEach(function (ref) {
    if (!seenEvidence[ref.evidenceId]) {
      seenEvidence[ref.evidenceId] = true;
      dedupedEvidence.push(ref);
    }
  });

  return {
    traceEvents: [],
    findings: findings,
    fragments: [],
    evidenceRefs: dedupedEvidence,
    warnings: warnings,
    decisions: [],
    openIssues: openIssues,
  };
}

/* ---------------- assembly (§7.4, §10) ---------------- */

/** Build the versioned WorkProductContribution package from a published
 * log. Status is "reviewed" when every finding is reviewed (which is
 * exactly when remainingPairs is empty — a pair finding is reviewed iff
 * its pair needs no further review), else "draft" — unless the caller
 * explicitly passes "draft" or "reviewed". A requested "approved" is
 * never honoured: it is recorded as "draft" with the blocking
 * contribution-approval-missing warning (G13). calculationRunId is
 * always null: R5 is a documentary product with no calculation run.
 * Carries only evidence actually cited by findings (G7). */
function assembleR5Contribution(input) {
  if (!input || typeof input !== 'object') {
    throw new TypeError('assembleR5Contribution: input must be an object.');
  }
  var log = input.log;
  if (!log || typeof log !== 'object' || !Array.isArray(log.findings)) {
    throw new TypeError('assembleR5Contribution: input.log must be a WorkProductLog with a findings array.');
  }
  var findings = log.findings.slice();
  var pool = {};
  (log.evidenceRefs || []).forEach(function (ref) {
    if (ref && !pool[ref.evidenceId]) pool[ref.evidenceId] = ref;
  });
  var citedIds = [];
  var seenCited = {};
  findings.forEach(function (f) {
    (f.evidenceRefs || []).forEach(function (id) {
      if (!seenCited[id]) { seenCited[id] = true; citedIds.push(id); }
    });
  });
  var citations = [];
  citedIds.forEach(function (id) {
    if (pool[id]) citations.push(pool[id]);
  });

  var warnings = (log.warnings || []).slice();
  var requestedStatus = input.status;
  var status;
  if (requestedStatus === 'approved') {
    status = 'draft';
    warnings.push({
      warningId: 'contribution-approval-missing',
      message: 'Package status "approved" was requested without a recorded approval (approvalId + reviewer); status recorded as "draft". No approval is claimed (G13).',
      severity: 'blocking',
      relatedFindingIds: findings.map(function (f) { return f.findingId; }),
      relatedEvidenceIds: [],
    });
  } else if (requestedStatus === 'reviewed' || requestedStatus === 'draft') {
    status = requestedStatus;
  } else if (requestedStatus !== undefined && requestedStatus !== null) {
    throw new TypeError('assembleR5Contribution: status must be "draft" or "reviewed" — "approved" is refused, "superseded" is never set by R5.');
  } else {
    var allReviewed = findings.every(function (f) { return f.reviewState === 'reviewed'; });
    status = allReviewed ? 'reviewed' : 'draft';
  }

  var requiredFollowups;
  if (input.requiredFollowups !== undefined) {
    requiredFollowups = input.requiredFollowups.slice();
  } else {
    requiredFollowups = (log.openIssues || [])
      .filter(function (issue) { return issue.status === 'open' && issue.severity === 'blocking'; })
      .map(function (issue) { return issue.message; });
  }

  return {
    protocolVersion: R5_CONTRIBUTION_PROTOCOL_VERSION,
    productId: R5_PRODUCT_ID,
    productVersion: input.productVersion,
    caseId: input.caseId,
    producedAt: input.producedAt,
    publishedBy: input.publishedBy,
    sourceSnapshotId: input.sourceSnapshotId,
    calculationRunId: null,
    status: status,
    findings: findings,
    fragments: [],
    citations: citations,
    warnings: warnings,
    requiredFollowups: requiredFollowups,
    downstreamDependencies: R5_CONTRIBUTION_DOWNSTREAM.slice(),
  };
}

/** True when the package's source snapshot differs from the current one
 * (G9). A product-version bump alone does not make a package stale. */
function isStaleR5Contribution(pkg, currentSourceSnapshotId) {
  if (!pkg || typeof pkg !== 'object') {
    throw new TypeError('isStaleR5Contribution: pkg must be a contribution package object.');
  }
  return pkg.sourceSnapshotId !== currentSourceSnapshotId;
}

/* ---------------- snapshot (§11.2) ---------------- */

/** Deterministic JSON with sorted object keys of
 * { data, decisions, sameMarks, productVersion: "0.11.0" } — the same
 * stable-stringify rule as AMB's stableJson. */
function canonicalContributionInput(data, decisions, sameMarks) {
  return contribStableJson({
    data: data,
    decisions: decisions || {},
    sameMarks: sameMarks || {},
    productVersion: R5_PRODUCT_VERSION,
  });
}

/** SHA-256 hex digest ("sha256:...") of the canonical input, via
 * crypto.subtle. Rejects when crypto.subtle is unavailable; never falls
 * back to a weak hash — a weak pin would silently weaken G9. */
async function computeSourceSnapshotId(canonicalJson) {
  if (typeof canonicalJson !== 'string') {
    throw new TypeError('computeSourceSnapshotId: canonicalJson must be a string.');
  }
  var subtle = (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle)
    ? globalThis.crypto.subtle : null;
  if (!subtle) {
    throw new Error('crypto.subtle is unavailable — secure cryptography is required to pin the contribution source snapshot.');
  }
  var bytes = new TextEncoder().encode(canonicalJson);
  var digest = await subtle.digest('SHA-256', bytes);
  var hex = Array.prototype.map.call(new Uint8Array(digest), function (b) {
    return ('0' + b.toString(16)).slice(-2);
  }).join('');
  return 'sha256:' + hex;
}

/* ---------------- validation (§12.1) ---------------- */

var R5_CLAIM_TYPES = ['fact', 'derived_result', 'assumption', 'interpretation', 'decision', 'exception', 'risk'];
var R5_REVIEW_STATES = ['draft', 'reviewed', 'approved', 'superseded', 'disputed'];
var R5_SUBJECT_SCOPES = ['plan', 'participant', 'cohort', 'valuation'];
var R5_EVIDENCE_SOURCE_KINDS = ['plan document', 'census', 'valuation report', 'PBGC policy', 'work product', 'other'];
var R5_ACCESS_STATUSES = ['verified', 'available', 'missing', 'pending'];
var R5_ACQUISITIONS = ['imported', 'derived', 'user-entered', 'recovered'];

function contribHas(obj, key) {
  return obj !== null && typeof obj === 'object' && obj[key] !== undefined;
}

function contribCheckRequired(errors, where, obj, required) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    errors.push(where + ' is not an object.');
    return;
  }
  required.forEach(function (key) {
    if (obj[key] === undefined) errors.push(where + ' is missing required field "' + key + '".');
  });
}

/** Validate an emitted package. Returns { valid, errors }: every §12.1
 * rule is a separate error string; all applicable errors are reported
 * at once. When the publication log is passed as a second argument,
 * rule 14 is checked against it (every open blocking issue message must
 * appear in requiredFollowups); the standalone check only verifies
 * requiredFollowups is an array of strings. Pure. */
function validateR5Contribution(pkg, log) {
  var errors = [];
  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) {
    return { valid: false, errors: ['Contribution package is not an object.'] };
  }
  /* Rule 1: protocol version. */
  if (pkg.protocolVersion !== R5_CONTRIBUTION_PROTOCOL_VERSION) {
    errors.push('protocolVersion must be exactly "' + R5_CONTRIBUTION_PROTOCOL_VERSION + '".');
  }
  /* Rule 2: package metadata. */
  if (pkg.productId !== R5_PRODUCT_ID) errors.push('productId must be "R5".');
  if (pkg.productVersion !== R5_PRODUCT_VERSION) errors.push('productVersion must be "' + R5_PRODUCT_VERSION + '".');
  if (typeof pkg.caseId !== 'string' || pkg.caseId === '') errors.push('caseId must be a non-empty string.');
  if (typeof pkg.producedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(pkg.producedAt) || isNaN(Date.parse(pkg.producedAt))) {
    errors.push('producedAt must be an ISO date string.');
  }
  if (typeof pkg.publishedBy !== 'string' || pkg.publishedBy === '') errors.push('publishedBy must be a non-empty string.');
  if (typeof pkg.sourceSnapshotId !== 'string' || pkg.sourceSnapshotId === '' || pkg.sourceSnapshotId.indexOf('sha256:') !== 0) {
    errors.push('sourceSnapshotId must be a non-empty string starting with "sha256:".');
  }
  if (pkg.calculationRunId !== null) errors.push('calculationRunId must be null.');
  if (pkg.status !== 'draft' && pkg.status !== 'reviewed') {
    errors.push('status must be "draft" or "reviewed" (never "approved", never "superseded").');
  }
  /* Rule 3: CONTRIBUTION_JSON_SCHEMAS required lists. */
  contribCheckRequired(errors, 'WorkProductContribution', pkg, CONTRIBUTION_JSON_SCHEMAS.WorkProductContribution.required);
  var findings = Array.isArray(pkg.findings) ? pkg.findings : null;
  var citations = Array.isArray(pkg.citations) ? pkg.citations : null;
  var fragments = Array.isArray(pkg.fragments) ? pkg.fragments : null;
  if (!findings) errors.push('findings must be an array.');
  if (!citations) errors.push('citations must be an array.');
  if (!fragments) errors.push('fragments must be an array.');
  if (!Array.isArray(pkg.warnings)) errors.push('warnings must be an array.');
  if (!Array.isArray(pkg.downstreamDependencies)) errors.push('downstreamDependencies must be an array.');
  if (fragments && fragments.length > 0) {
    errors.push('fragments must be [] at v0.7.1 — R5 publishes no narrative fragments.');
  }
  if (findings) {
    findings.forEach(function (f, i) {
      contribCheckRequired(errors, 'findings[' + i + ']', f, CONTRIBUTION_JSON_SCHEMAS.Finding.required);
    });
  }
  if (citations) {
    citations.forEach(function (c, i) {
      contribCheckRequired(errors, 'citations[' + i + ']', c, CONTRIBUTION_JSON_SCHEMAS.EvidenceRef.required);
    });
  }
  if (fragments) {
    fragments.forEach(function (fr, i) {
      contribCheckRequired(errors, 'fragments[' + i + ']', fr, CONTRIBUTION_JSON_SCHEMAS.NarrativeFragment.required);
    });
  }
  if (!findings || !citations) return { valid: errors.length === 0, errors: errors };

  var citationIds = {};
  var seenEvidenceIds = {};
  citations.forEach(function (c) {
    if (c && typeof c.evidenceId === 'string') {
      if (seenEvidenceIds[c.evidenceId]) errors.push('Duplicate evidenceId "' + c.evidenceId + '".');
      seenEvidenceIds[c.evidenceId] = true;
      citationIds[c.evidenceId] = true;
    }
  });
  var seenFindingIds = {};
  var citedByFindings = {};
  findings.forEach(function (f) {
    if (!f || typeof f !== 'object') { errors.push('A finding is not an object.'); return; }
    /* Rule 7 (findings): duplicate ids. */
    if (typeof f.findingId === 'string') {
      if (seenFindingIds[f.findingId]) errors.push('Duplicate findingId "' + f.findingId + '".');
      seenFindingIds[f.findingId] = true;
    }
    /* Rule 8: id shapes. */
    if (typeof f.findingId === 'string') {
      var pairShape = /^r5:[a-z][a-zA-Z]*:[a-z0-9]+(-[a-z0-9]+)*$/.test(f.findingId);
      var fixedShape = /^r5:(document|date|header|rates):[a-zA-Z0-9]+(-[a-zA-Z0-9]+)*$/.test(f.findingId);
      if (!pairShape && !fixedShape) errors.push('findingId "' + f.findingId + '" does not match the r5: construction rules (§5).');
    }
    /* Rule 4 (G1): every finding has evidence or an explicit exception. */
    var hasEvidence = Array.isArray(f.evidenceRefs) && f.evidenceRefs.length > 0;
    var hasException = f.missingEvidenceException !== null && f.missingEvidenceException !== undefined;
    if (!hasEvidence && !hasException) {
      errors.push('Finding "' + (f.findingId || '?') + '" has neither evidenceRefs nor a missingEvidenceException (G1).');
    }
    /* Rule 5: every cited id exists in citations[]. */
    if (Array.isArray(f.evidenceRefs)) {
      f.evidenceRefs.forEach(function (id) {
        citedByFindings[id] = true;
        if (!citationIds[id]) errors.push('Finding "' + (f.findingId || '?') + '" cites unknown evidenceId "' + id + '".');
      });
    } else if (f.evidenceRefs !== undefined) {
      errors.push('Finding "' + (f.findingId || '?') + '" has a non-array evidenceRefs.');
    }
    /* Rule 9 (G13): no approved, no disputed. */
    if (f.reviewState === 'approved') errors.push('Finding "' + (f.findingId || '?') + '" claims reviewState "approved" with no recorded approval (G13).');
    if (f.reviewState === 'disputed') errors.push('Finding "' + (f.findingId || '?') + '" has reviewState "disputed" — a rejected pair reached the export; resolve it in Review first (G13).');
    if (typeof f.reviewState === 'string' && R5_REVIEW_STATES.indexOf(f.reviewState) === -1) {
      errors.push('Finding "' + (f.findingId || '?') + '" has unknown reviewState "' + f.reviewState + '".');
    }
    /* Rule 10: no supersession at v0.7.1. */
    if (f.supersedes !== null && f.supersedes !== undefined) {
      errors.push('Finding "' + (f.findingId || '?') + '" has a non-null supersedes; R5 has no supersession at v0.7.1.');
    }
    /* Rule 11: no participant identifiers (Phase 0: no full masked
       values anywhere). */
    if (!Array.isArray(f.subjectIds) || f.subjectIds.length !== 0) {
      errors.push('Finding "' + (f.findingId || '?') + '" must have subjectIds [] — R5 has no participant data.');
    }
    if (f.subjectScope !== 'plan') {
      errors.push('Finding "' + (f.findingId || '?') + '" must have subjectScope "plan".');
    }
    /* Rule 12: topics are R1TopicKeys (empty arrays are the explicit
       OPEN placements, §9.1). */
    if (Array.isArray(f.intendedR1Topics)) {
      f.intendedR1Topics.forEach(function (t) {
        if (R1_TOPIC_KEYS.indexOf(t) === -1) errors.push('Finding "' + (f.findingId || '?') + '" carries unknown R1 topic "' + t + '".');
      });
    } else if (f.intendedR1Topics !== undefined) {
      errors.push('Finding "' + (f.findingId || '?') + '" has a non-array intendedR1Topics.');
    }
    /* Enum sanity on claimType / subjectScope. */
    if (typeof f.claimType === 'string' && R5_CLAIM_TYPES.indexOf(f.claimType) === -1) {
      errors.push('Finding "' + (f.findingId || '?') + '" has unknown claimType "' + f.claimType + '".');
    }
    if (typeof f.subjectScope === 'string' && R5_SUBJECT_SCOPES.indexOf(f.subjectScope) === -1) {
      errors.push('Finding "' + (f.findingId || '?') + '" has unknown subjectScope "' + f.subjectScope + '".');
    }
  });
  citations.forEach(function (c) {
    if (!c || typeof c !== 'object') { errors.push('A citation is not an object.'); return; }
    /* Rule 6 (G7): every carried citation is cited by a finding. */
    if (typeof c.evidenceId === 'string' && !citedByFindings[c.evidenceId]) {
      errors.push('Citation "' + c.evidenceId + '" is carried but cited by no finding (G7).');
    }
    /* Rule 8: evidence id shapes. */
    if (typeof c.evidenceId === 'string') {
      var pairEv = /^r5-ev:[a-z][a-zA-Z]*:[a-z0-9]+(-[a-z0-9]+)*$/.test(c.evidenceId);
      var ratesEv = /^r5-ev:rates:(lump-sum|annuity|sparr)$/.test(c.evidenceId);
      var headerEv = /^r5-ev:(date:[a-zA-Z]+|header:(identity|front-page-facts)(:[a-z0-9]+(-[a-z0-9]+)*)?|document:[a-z0-9]+(-[a-z0-9]+)*)$/.test(c.evidenceId);
      if (!pairEv && !ratesEv && !headerEv) errors.push('evidenceId "' + c.evidenceId + '" does not match the r5-ev: construction rules (§4.1, §6).');
    }
    /* Rule 13: Image Viewer number is null or a non-empty string. */
    if (c.imageViewerDocumentNumber !== null && c.imageViewerDocumentNumber !== undefined &&
        (typeof c.imageViewerDocumentNumber !== 'string' || c.imageViewerDocumentNumber === '')) {
      errors.push('Citation "' + (c.evidenceId || '?') + '" has an empty-string imageViewerDocumentNumber (unknown must be null).');
    }
    if (typeof c.sourceKind === 'string' && R5_EVIDENCE_SOURCE_KINDS.indexOf(c.sourceKind) === -1) {
      errors.push('Citation "' + (c.evidenceId || '?') + '" has unknown sourceKind "' + c.sourceKind + '".');
    }
    if (typeof c.accessStatus === 'string' && R5_ACCESS_STATUSES.indexOf(c.accessStatus) === -1) {
      errors.push('Citation "' + (c.evidenceId || '?') + '" has unknown accessStatus "' + c.accessStatus + '".');
    }
    if (typeof c.acquisition === 'string' && R5_ACQUISITIONS.indexOf(c.acquisition) === -1) {
      errors.push('Citation "' + (c.evidenceId || '?') + '" has unknown acquisition "' + c.acquisition + '".');
    }
  });
  /* Rule 14: requiredFollowups. */
  if (!Array.isArray(pkg.requiredFollowups) || pkg.requiredFollowups.some(function (s) { return typeof s !== 'string'; })) {
    errors.push('requiredFollowups must be an array of strings.');
  } else if (log && Array.isArray(log.openIssues)) {
    log.openIssues.forEach(function (issue) {
      if (issue.status === 'open' && issue.severity === 'blocking' &&
          pkg.requiredFollowups.indexOf(issue.message) === -1) {
        errors.push('requiredFollowups is missing the message of open blocking issue "' + issue.issueId + '".');
      }
    });
  }
  return { valid: errors.length === 0, errors: errors };
}

/* ---------------- exports ---------------- */

var R5ContributionExport = {
  R5_CONTRIBUTION_PROTOCOL_VERSION: R5_CONTRIBUTION_PROTOCOL_VERSION,
  R5_PRODUCT_ID: R5_PRODUCT_ID,
  R5_PRODUCT_VERSION: R5_PRODUCT_VERSION,
  R5_CONTRIBUTION_DOWNSTREAM: R5_CONTRIBUTION_DOWNSTREAM,
  IMAGE_VIEWER_NUMBER_PENDING: IMAGE_VIEWER_NUMBER_PENDING,
  R1_TOPIC_KEYS: R1_TOPIC_KEYS,
  R5_PROVISION_FIELDS: R5_PROVISION_FIELDS,
  R5_PROVISION_LABELS: R5_PROVISION_LABELS,
  R5_FIELD_TOPICS: R5_FIELD_TOPICS,
  R5_OPEN_FIELDS: R5_OPEN_FIELDS,
  R5_DATE_FIELDS: R5_DATE_FIELDS,
  R5_HEADER_SOURCES: R5_HEADER_SOURCES,
  R5_HEADER_IDENTITY_FIELDS: R5_HEADER_IDENTITY_FIELDS,
  R5_HEADER_FRONT_PAGE_FIELDS: R5_HEADER_FRONT_PAGE_FIELDS,
  CONTRIBUTION_JSON_SCHEMAS: CONTRIBUTION_JSON_SCHEMAS,
  slugForDocument: slugForDocument,
  findingIdForPair: findingIdForPair,
  findingIdForDocument: findingIdForDocument,
  findingIdForDate: findingIdForDate,
  evidenceIdForPair: evidenceIdForPair,
  evidenceIdForRates: evidenceIdForRates,
  evidenceIdForHeader: evidenceIdForHeader,
  contributionFilename: contributionFilename,
  citationMatchesColumnName: citationMatchesColumnName,
  findCitationColumnMatches: findCitationColumnMatches,
  resolveCitationColumn: resolveCitationColumn,
  resolveImageViewerNumber: resolveImageViewerNumber,
  headerSourceFor: headerSourceFor,
  resolveHeaderSourceKind: resolveHeaderSourceKind,
  buildEvidenceRefForAnswer: buildEvidenceRefForAnswer,
  buildEvidenceRefForAnswerDocument: buildEvidenceRefForAnswerDocument,
  buildEvidenceRefForHeader: buildEvidenceRefForHeader,
  buildEvidenceRefForDocument: buildEvidenceRefForDocument,
  buildEvidenceRefForRates: buildEvidenceRefForRates,
  citationPageNumber: citationPageNumber,
  renderCitation: renderCitation,
  missingImageViewerIssue: missingImageViewerIssue,
  appendMissingImageViewerIssue: appendMissingImageViewerIssue,
  citeEvidence: citeEvidence,
  dedupeCitations: dedupeCitations,
  renderCitations: renderCitations,
  createEmptyLog: createEmptyLog,
  isEmptyLog: isEmptyLog,
  reviewStateForPair: reviewStateForPair,
  publishR5Findings: publishR5Findings,
  assembleR5Contribution: assembleR5Contribution,
  isStaleR5Contribution: isStaleR5Contribution,
  canonicalContributionInput: canonicalContributionInput,
  computeSourceSnapshotId: computeSourceSnapshotId,
  validateR5Contribution: validateR5Contribution,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = R5ContributionExport;
}
if (typeof globalThis !== 'undefined') {
  globalThis.R5Contribution = R5ContributionExport;
}
