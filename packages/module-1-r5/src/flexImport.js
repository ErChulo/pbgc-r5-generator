// Flexible JSON import — plain JavaScript, no modules, no fetch.
//
// The user's dedicated OCR app produces JSON payloads whose schema is
// UNKNOWN to us. This module accepts any JSON object/array payload:
//
//   (a) R5 schema JSON (planMetadata + coverPage + provisions) — passed
//       through untouched, as before.
//   (b) A flat key-value metadata JSON from an OCR app.
//   (c) Nested objects — flattened with dot paths for matching.
//
// Keys are matched to R5 fields case-insensitively by a synonym table
// (planName / plan_name / "Plan Name" all match planName). Values keep
// their source: dates and numbers are normalised only into the formats
// the app already uses (YYYY-MM-DD dates, plain numbers). Nothing is
// guessed: a key that matches nothing is returned as UNMAPPED, never
// dropped, so the user can teach the mapping in the review queue; the
// mapping is then saved (localStorage) and applied to the next payload
// from the same OCR app.
//
// Header fields: if two sources disagree on one header field, the field
// is left empty and the conflict is reported for human review — never
// silently pick one. TWG Memo / Trusteeship Agreement is the PREFERRED
// source for DOPT, DOTR, BPD, NOD, NOIT (per plan-summary-rules
// 08/03/2023 and the rates spreadsheet note); that preference is a note
// in the UI, not an override.
//
// Rates: a rate value is accepted ONLY with BCV add-in provenance
// (function PPALSRATE / RATETIER / SPARR, docs/RATES_PROVENANCE.md).
// A rate without provenance is ignored and warned about, never typed in.
//
// Exposes globalThis.R5FlexImport in the browser and module.exports in
// Node (tests).

var FLEX_SOURCE_TYPES = [
  'Plan Document', 'Amendment', 'Restatement', 'TWG Memo',
  'Trusteeship Agreement', 'cms-screens', 'PIP', 'Other',
];

/* Header fields the TWG Memo / Trusteeship Agreement is the preferred
   source for (rates spreadsheet note, plan-summary-rules 08/03/2023).
   Preference is recorded, never an override. */
var FLEX_PREFERRED_SOURCE_FIELDS = ['dopt', 'dotr', 'bpd', 'nodDate', 'noitDate'];

/* The 61 provision fields, in r5-items order. Kept here so this module
   is standalone in the single HTML file; tests assert it matches the
   schema's 61 provision fields. */
var FLEX_PROVISION_FIELDS = [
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

/* Header targets: field -> {section, kind}. kind: string | date | number |
   enum:<values joined by |>. */
var FLEX_HEADER_TARGETS = {
  planName: { section: 'planMetadata', kind: 'string' },
  planNumber: { section: 'planMetadata', kind: 'string' },
  caseNumber: { section: 'planMetadata', kind: 'string' },
  caseProcessingSection: { section: 'planMetadata', kind: 'string' },
  actuary: { section: 'planMetadata', kind: 'string' },
  auditor: { section: 'planMetadata', kind: 'string' },
  employerStatus: { section: 'planMetadata', kind: 'string' },
  successorPlan: { section: 'planMetadata', kind: 'string' },
  planAssets: { section: 'planMetadata', kind: 'number' },
  sparr: { section: 'planMetadata', kind: 'number' },
  fundingStatus: { section: 'planMetadata', kind: 'enum', values: ['Insufficient', 'GB Sufficient', 'Sufficient for all BLs'] },
  /* Original-plan effective date (v1.5.0, P0-5): a separate,
     source-supported field — never filled from D1's effective date.
     Single-entry rule: a flex payload supplies it once, here; the
     merge never overwrites a value already entered. */
  originalPlanEffectiveDate: { section: 'planMetadata', kind: 'date' },
  originalPlanEffectiveDateSource: { section: 'planMetadata', kind: 'string' },
  dopt: { section: 'coverPage', kind: 'date' },
  dotr: { section: 'coverPage', kind: 'date' },
  nodDate: { section: 'coverPage', kind: 'date' },
  noitDate: { section: 'coverPage', kind: 'date' },
  bpd: { section: 'coverPage', kind: 'date' },
  dobf: { section: 'coverPage', kind: 'date' },
  facilityClosingDate: { section: 'coverPage', kind: 'date' },
  /* Rates: accepted only with BCV provenance (see importFlexJson). */
  pbgcLumpSumImmediateRate: { section: 'coverPage', kind: 'rate', fn: 'PPALSRATE' },
  pbgcLumpSumDeferralRate: { section: 'coverPage', kind: 'rate', fn: 'PPALSRATE' },
  pbgcAnnuityRate: { section: 'coverPage', kind: 'rate', fn: 'RATETIER' },
};

/* Synonym table: normalized key -> target field. Normalization is
   lowercase + strip everything that is not a-z0-9. A bare word is only
   listed when it is unambiguous: "vesting" alone could be vesting
   service or the vesting schedule, so it is NOT a synonym for either;
   "disability" alone could be the eligibility or the benefit, so it is
   NOT listed either. The exact R5 field name (normalized) always
   matches too, without needing an entry here. */
var FLEX_SYNONYMS = {
  /* planMetadata */
  planname: 'planName', plan: 'planName', plannameandnumber: 'planName',
  plannumber: 'planNumber', planno: 'planNumber', plannum: 'planNumber',
  casenumber: 'caseNumber', caseno: 'caseNumber', casenum: 'caseNumber',
  caseprocessingsection: 'caseProcessingSection', processingsection: 'caseProcessingSection',
  actuary: 'actuary', planactuary: 'actuary',
  auditor: 'auditor', planauditor: 'auditor',
  employerstatus: 'employerStatus', status: 'employerStatus',
  successorplan: 'successorPlan',
  planassets: 'planAssets', assets: 'planAssets', totalassets: 'planAssets',
  sparr: 'sparr', smallplanaveragerecoveryratio: 'sparr',
  fundingstatus: 'fundingStatus',
  originalplaneffectivedate: 'originalPlanEffectiveDate', effectivedateoforiginalplan: 'originalPlanEffectiveDate', dateoforiginalplan: 'originalPlanEffectiveDate',
  originalplaneffectivedatesource: 'originalPlanEffectiveDateSource',
  /* coverPage dates */
  dopt: 'dopt', dateofplantermination: 'dopt', terminationdate: 'dopt',
  dotr: 'dotr', dateoftrusteeship: 'dotr',
  noddate: 'nodDate', nod: 'nodDate', noticeofdetermination: 'nodDate',
  noitdate: 'noitDate', noit: 'noitDate', noticeofintenttoterminate: 'noitDate',
  bpd: 'bpd', bankruptcydate: 'bpd', bankruptcyfilingdate: 'bpd',
  dobf: 'dobf', dateofbenefitfreeze: 'dobf',
  facilityclosingdate: 'facilityClosingDate',
  /* rates (provenance-gated) */
  lumpsumsegments: 'pbgcLumpSumSegments', lumpsumrates: 'pbgcLumpSumSegments',
  annuityrates: 'pbgcAnnuitySchedule', annuityschedule: 'pbgcAnnuitySchedule',
  lumpsumimmediaterate: 'pbgcLumpSumImmediateRate', immediaterate: 'pbgcLumpSumImmediateRate',
  lumpsumdeferralrate: 'pbgcLumpSumDeferralRate', deferralrate: 'pbgcLumpSumDeferralRate',
  annuityrate: 'pbgcAnnuityRate',
  rateprovenance: 'rateProvenance', provenance: 'rateProvenance',
  /* provisions */
  adoptiondate: 'adoptionDate', dateofadoption: 'adoptionDate',
  plananniversary: 'planAnniversary', anniversary: 'planAnniversary', anniversarydate: 'planAnniversary',
  groupscovered: 'groupsCovered', coveredgroups: 'groupsCovered', coveredemployees: 'groupsCovered',
  eligibilityrequirements: 'eligibilityRequirements', eligibility: 'eligibilityRequirements',
  eligibilityage: 'eligibilityRequirements',
  participationdate: 'participationDate', entrydate: 'participationDate',
  normalretirementageservice: 'normalRetirementAgeService',
  normalretirementage: 'normalRetirementAgeService', nra: 'normalRetirementAgeService',
  normalretirementstartdate: 'normalRetirementStartDate', normalstartdate: 'normalRetirementStartDate',
  earlyunreducedageservice: 'earlyUnreducedAgeService', earlyunreduced: 'earlyUnreducedAgeService',
  earlyreducedageservice: 'earlyReducedAgeService', earlyreduced: 'earlyReducedAgeService',
  earlyretirementstartdate: 'earlyRetirementStartDate', earlystartdate: 'earlyRetirementStartDate',
  deferredvestednormalageservice: 'deferredVestedNormalAgeService', deferredvestednormal: 'deferredVestedNormalAgeService',
  deferredvestedearlyageservice: 'deferredVestedEarlyAgeService', deferredvestedearly: 'deferredVestedEarlyAgeService',
  lateretirement: 'lateRetirement', lateretirementeligibility: 'lateRetirement',
  disabilityeligibility: 'disabilityEligibility',
  eligibilityparticipationservice: 'eligibilityParticipationService',
  eligibilityservice: 'eligibilityParticipationService', participationservice: 'eligibilityParticipationService',
  vestingservice: 'vestingService',
  benefitservice: 'benefitService',
  otherservice: 'otherService',
  accruedbenefitformula: 'accruedBenefitFormula', benefitformula: 'accruedBenefitFormula',
  normalretirementbenefit: 'accruedBenefitFormula', accruedbenefit: 'accruedBenefitFormula',
  accrualfactor: 'accrualFactor', accrualrate: 'accrualFactor',
  shortservicefactor: 'shortServiceFactor',
  compensationused: 'compensationUsed', compensation: 'compensationUsed',
  averagecompensation: 'averageCompensation', averagemonthlycompensation: 'averageCompensation',
  amc: 'averageCompensation', avgcomp: 'averageCompensation',
  coveredcompensationintegrated: 'coveredCompensationIntegrated', coveredcompensation: 'coveredCompensationIntegrated',
  piaoffset: 'piaOffset', pia: 'piaOffset', primaryinsuranceamount: 'piaOffset',
  cashbalanceinitialbalance: 'cashBalanceInitialBalance', initialaccountbalance: 'cashBalanceInitialBalance',
  cashbalancebenefitcredit: 'cashBalanceBenefitCredit', benefitcredit: 'cashBalanceBenefitCredit',
  cashbalanceinterestcredit: 'cashBalanceInterestCredit', interestcredit: 'cashBalanceInterestCredit',
  cashbalanceinteresttiming: 'cashBalanceInterestTiming', interesttiming: 'cashBalanceInterestTiming',
  cashbalanceannuityconversionfactor: 'cashBalanceAnnuityConversionFactor', annuityconversionfactor: 'cashBalanceAnnuityConversionFactor',
  cashbalanceannuityconversionmethod: 'cashBalanceAnnuityConversionMethod', annuityconversionmethod: 'cashBalanceAnnuityConversionMethod',
  supplementaleligibility: 'supplementalEligibility', supplementalbenefitseligibility: 'supplementalEligibility',
  supplementalamount: 'supplementalAmount', supplementalbenefitamount: 'supplementalAmount',
  supplementalduration: 'supplementalDuration', supplementalbenefitduration: 'supplementalDuration',
  normalsingleform: 'normalSingleForm', singlelifeannuity: 'normalSingleForm',
  normalmarriedform: 'normalMarriedForm', qualifiedjointandsurvivor: 'normalMarriedForm',
  qjsa: 'normalMarriedForm', jointandsurvivor: 'normalMarriedForm',
  formconversionbasis: 'formConversionBasis', formconversion: 'formConversionBasis',
  earlyretirementadjustment: 'earlyRetirementAdjustment', earlyreduction: 'earlyRetirementAdjustment',
  lateretirementadjustment: 'lateRetirementAdjustment', lateincrease: 'lateRetirementAdjustment',
  actuarialincrease: 'lateRetirementAdjustment',
  suspensionofbenefits: 'suspensionOfBenefits', suspension: 'suspensionOfBenefits',
  disabilitybenefit: 'disabilityBenefit',
  preretirementdeathbenefit: 'preRetirementDeathBenefit', preretirementdeath: 'preRetirementDeathBenefit',
  qpsa: 'preRetirementDeathBenefit',
  postretirementdeathbenefit: 'postRetirementDeathBenefit', postretirementdeath: 'postRetirementDeathBenefit',
  survivorbenefit: 'postRetirementDeathBenefit',
  vestingscheduledeferred: 'vestingScheduleDeferred', vestingschedule: 'vestingScheduleDeferred',
  cashoutdeferred: 'cashOutDeferred', cashout: 'cashOutDeferred', cashoutprovisions: 'cashOutDeferred',
  oneyearbreakinservice: 'oneYearBreakInService', breakinservice: 'oneYearBreakInService',
  transferprovisions: 'transferProvisions', transfers: 'transferProvisions',
  mandatoryeeccontributions: 'mandatoryEECContributions', mandatorycontributions: 'mandatoryEECContributions',
  eeccontributions: 'mandatoryEECContributions',
  mandatoryeecinterest: 'mandatoryEECInterest', eecinterest: 'mandatoryEECInterest',
  mandatoryeecwithdrawn: 'mandatoryEECWithdrawn', eecwithdrawn: 'mandatoryEECWithdrawn',
  voluntaryeec: 'voluntaryEEC', voluntarycontributions: 'voluntaryEEC',
  topheavy: 'topHeavy', topheavyplan: 'topHeavy',
  topheavyminimumappliestokey: 'topHeavyMinimumAppliesToKey', topheavykey: 'topHeavyMinimumAppliesToKey',
  topheavyservice: 'topHeavyService',
  topheavyaveragecompensation: 'topHeavyAverageCompensation',
  topheavyminimumformula: 'topHeavyMinimumFormula', topheavyminimumbenefit: 'topHeavyMinimumFormula',
  topheavyvesting: 'topHeavyVesting',
  defaultactuarialequivalence: 'defaultActuarialEquivalence',
  actuarialequivalence: 'defaultActuarialEquivalence', actuarialequivalent: 'defaultActuarialEquivalence',
  consensuallumpsum: 'consensualLumpSum', consensuallumpsumprovisions: 'consensualLumpSum',
  additionalprovisions: 'additionalProvisions', additionalprovisionsofnote: 'additionalProvisions',
  majorityowners: 'majorityOwners', namesofmajorityowners: 'majorityOwners', owners: 'majorityOwners',
};

function flexNormKey(k) {
  return String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/* Flatten nested objects with dot paths. Arrays stay whole (a rate
   segment list or a list of document names is one value, not N keys). */
function flattenJson(value, prefix, out) {
  out = out || [];
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    Object.keys(value).forEach(function (k) {
      flattenJson(value[k], prefix ? prefix + '.' + k : k, out);
    });
  } else {
    out.push({ path: prefix || '', value: value });
  }
  return out;
}

var FLEX_MONTHS = {
  january: '01', february: '02', march: '03', april: '04', may: '05', june: '06',
  july: '07', august: '08', september: '09', october: '10', november: '11', december: '12',
  jan: '01', feb: '02', mar: '03', apr: '04', jun: '06', jul: '07', aug: '08',
  sep: '09', sept: '09', oct: '10', nov: '11', dec: '12',
};

/* Normalize a date to YYYY-MM-DD. Returns null when it cannot be read —
   the caller then reports the key as unmapped with the reason, rather
   than guessing a date. */
function flexNormalizeDate(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number' && v > 19000101 && v < 21001231) {
    var s = String(Math.floor(v));
    return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8);
  }
  var str = String(v).trim();
  var m = str.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return str;
  m = str.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return m[3] + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
  m = str.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (m && FLEX_MONTHS[m[2].toLowerCase()]) {
    return m[3] + '-' + FLEX_MONTHS[m[2].toLowerCase()] + '-' + ('0' + m[1]).slice(-2);
  }
  m = str.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (m && FLEX_MONTHS[m[1].toLowerCase()]) {
    return m[3] + '-' + FLEX_MONTHS[m[1].toLowerCase()] + '-' + ('0' + m[2]).slice(-2);
  }
  return null;
}

/* Normalize a number: 1234, "1,234", "$1,234,567", "20%" -> 20. */
function flexNormalizeNumber(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number' && isFinite(v)) return v;
  var str = String(v).trim().replace(/[$,\s]/g, '');
  if (/^-?\d+(\.\d+)?%$/.test(str)) str = str.slice(0, -1);
  if (!/^-?\d+(\.\d+)?$/.test(str)) return null;
  return Number(str);
}

function flexIsEmpty(v) {
  return v === null || v === undefined || (typeof v === 'string' && (v.trim() === '' || v.trim().toUpperCase() === 'N/A'));
}

/* Resolve one flattened entry to a target field, or null.
   Order: saved manual mapping, synonym table, exact R5 field name. */
function flexResolveTarget(normKey, lastSegment, savedMappings) {
  if (savedMappings && savedMappings[normKey]) return savedMappings[normKey];
  if (savedMappings && savedMappings[lastSegment]) return savedMappings[lastSegment];
  if (FLEX_SYNONYMS[normKey]) return FLEX_SYNONYMS[normKey];
  if (FLEX_SYNONYMS[lastSegment]) return FLEX_SYNONYMS[lastSegment];
  if (FLEX_HEADER_TARGETS[normKey]) return normKey;
  if (FLEX_HEADER_TARGETS[lastSegment]) return lastSegment;
  if (FLEX_PROVISION_FIELDS.indexOf(normKey) >= 0) return normKey;
  if (FLEX_PROVISION_FIELDS.indexOf(lastSegment) >= 0) return lastSegment;
  return null;
}

/* Is this payload already R5 schema JSON? */
function flexIsR5Json(d) {
  return Boolean(d && typeof d === 'object' && !Array.isArray(d) &&
    d.planMetadata && typeof d.planMetadata === 'object' &&
    d.coverPage && typeof d.coverPage === 'object' &&
    d.provisions && typeof d.provisions === 'object');
}

/* Pad every provision array to n answers (one per document column).
   Padded positions are missing, never guessed; the audit text names
   the flex import as the source, so the gap stays traceable
   (v0.11.4, D1 F5). */
function flexPadProvisions(data, n) {
  if (!data || !data.provisions || typeof data.provisions !== 'object') return;
  FLEX_PROVISION_FIELDS.forEach(function (f) {
    var list = data.provisions[f];
    if (!Array.isArray(list)) {
      list = (list && typeof list === 'object') ? [list] : [];
      data.provisions[f] = list;
    }
    while (list.length < n) {
      list.push({ status: 'missing', value: null, citation: null, note: null, audit: ['flex import: no answer for this document'] });
    }
  });
}

function flexEmptySkeleton(sourceType, sourceLabel) {
  var provisions = {};
  FLEX_PROVISION_FIELDS.forEach(function (f) {
    /* v1.1.0: one answer per document column; a flex payload has one
       placeholder document column, so each field holds one answer. */
    provisions[f] = [{ status: 'missing', value: null, citation: null, note: null, audit: ['flex import: not in payload'] }];
  });
  return {
    /* Header sources (v0.7.1 correction): every header fact this import
       maps records the import's sourceType, so the contribution can cite
       the real source instead of flagging the fact as missing evidence.
       A field the import never maps keeps no entry — unrecorded, never
       guessed. */
    headerSources: {},
    planMetadata: {
      planName: '', planNumber: null, caseNumber: '', caseProcessingSection: null,
      actuary: null, auditor: null, employerStatus: null, successorPlan: null,
      planAssets: null, sparr: null, fundingStatus: null,
      originalPlanEffectiveDate: null, originalPlanEffectiveDateSource: null,
    },
    coverPage: {
      dopt: '', dotr: null, nodDate: null, noitDate: null, bpd: null, dobf: null,
      facilityClosingDate: null, pbgcLumpSumImmediateRate: null, pbgcLumpSumDeferralRate: null,
      pbgcAnnuityRate: null, pbgcLumpSumSegments: null, pbgcAnnuitySchedule: null,
      rateProvenance: null,
    },
    documentColumns: [{
      documentName: sourceLabel || 'OCR JSON payload',
      documentType: sourceType || 'Other',
      /* Unknown dates are null — never a made-up date (audit 2026-11-14). */
      effectiveDate: null, adoptionDate: null,
      phaseInPercent: null, phaseInAmount: null, phaseInNote: null,
      imageViewerDocumentNumbers: [],
    }],
    provisions: provisions,
  };
}

/* The main entry point.
   opts: {sourceType, sourceLabel, savedMappings, documentColumns?}
   Returns {kind, data, mapped, unmapped, conflicts, warnings, errors}. */
function importFlexJson(payload, opts) {
  opts = opts || {};
  var sourceType = opts.sourceType || 'Other';
  var sourceLabel = opts.sourceLabel || sourceType;
  var savedMappings = opts.savedMappings || {};
  var result = {
    kind: 'flex', data: null, mapped: [], unmapped: [],
    conflicts: [], warnings: [], errors: [],
  };
  if (payload === null || payload === undefined) {
    result.errors.push('Empty payload: nothing to import.');
    return result;
  }
  if (flexIsR5Json(payload)) {
    result.kind = 'r5';
    /* D1 F5: an R5-shaped payload passed through is padded the same
       way as a mapped payload — one answer per document column, never
       a short array the gate cannot see. */
    var r5Count = (opts.documentColumns && opts.documentColumns.length) ||
      (Array.isArray(payload.documentColumns) ? payload.documentColumns.length : 0);
    if (opts.documentColumns && opts.documentColumns.length) payload.documentColumns = opts.documentColumns;
    if (r5Count > 1) flexPadProvisions(payload, r5Count);
    result.data = payload;
    result.mapped.push({ path: '(root)', target: '(R5 schema JSON)', value: 'passed through unchanged' });
    return result;
  }
  if (typeof payload !== 'object') {
    result.errors.push('The JSON must be an object (or an array of objects).');
    return result;
  }
  var entries = [];
  if (Array.isArray(payload)) {
    payload.forEach(function (item, i) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        flattenJson(item, '[' + i + ']', entries);
      }
    });
    if (!entries.length) {
      result.errors.push('The JSON array holds no objects to map.');
      return result;
    }
  } else {
    entries = flattenJson(payload, '', []);
  }

  var data = flexEmptySkeleton(sourceType, sourceLabel);
  if (opts.documentColumns && opts.documentColumns.length) {
    data.documentColumns = opts.documentColumns;
  }
  /* Per-target values, for conflict detection: target -> [{value, path}]. */
  var seen = {};
  var provenance = [];
  var provenanceSeen = {};

  function noteConflict(target, value, path) {
    var prior = seen[target] || [];
    prior.forEach(function (p) {
      result.conflicts.push({
        target: target, values: [p.value, value], paths: [p.path, path],
        note: 'Two sources disagree on ' + target + ': "' + p.value + '" vs "' + value + '". Pick one in Review — neither was kept.',
      });
    });
    /* A conflicted header field is left empty for the human to choose —
       and its source entry goes with it: neither source won, so no
       source is recorded for the field. */
    if (FLEX_HEADER_TARGETS[target]) {
      if (FLEX_HEADER_TARGETS[target].section === 'planMetadata') data.planMetadata[target] = (target === 'planName' || target === 'caseNumber') ? '' : null;
      else data.coverPage[target] = (target === 'dopt') ? '' : null;
      delete data.headerSources[target];
    }
  }

  entries.forEach(function (entry) {
    var path = entry.path;
    var lastSegment = flexNormKey(path.split('.').pop());
    var normKey = flexNormKey(path.replace(/\[\d+\]/g, ''));
    var target = flexResolveTarget(normKey, lastSegment, savedMappings);
    if (!target) {
      result.unmapped.push({ path: path, value: entry.value, reason: 'no matching R5 field — map it in Review or ignore it' });
      return;
    }
    var raw = entry.value;
    if (flexIsEmpty(raw)) return; /* empty OCR cells carry nothing */

    /* rateProvenance: accept only the confirmed function names. */
    if (target === 'rateProvenance') {
      var prov = raw;
      var list = Array.isArray(prov) ? prov : [prov];
      list.forEach(function (en) {
        if (en && typeof en === 'object' && ['PPALSRATE', 'RATETIER', 'SPARR'].indexOf(en.function) >= 0) {
          var key = en.function + '|' + (en.inputs || '');
          if (!provenanceSeen[key]) { provenanceSeen[key] = true; provenance.push(en); }
          result.mapped.push({ path: path, target: 'rateProvenance', value: en.function });
        } else {
          result.warnings.push('Provenance entry ignored — function must be PPALSRATE, RATETIER, or SPARR: ' + JSON.stringify(en));
        }
      });
      return;
    }
    if (target === 'pbgcLumpSumSegments' || target === 'pbgcAnnuitySchedule') {
      if (Array.isArray(raw)) {
        data.coverPage[target] = raw;
        result.mapped.push({ path: path, target: target, value: raw.length + ' entries' });
      } else {
        result.unmapped.push({ path: path, value: raw, reason: target + ' must be an array of {period, rate}' });
      }
      return;
    }

    var header = FLEX_HEADER_TARGETS[target];
    if (header) {
      var norm = null;
      if (header.kind === 'date') {
        norm = flexNormalizeDate(raw);
        if (norm === null) {
          result.unmapped.push({ path: path, value: raw, reason: 'date not recognised — use YYYY-MM-DD, MM/DD/YYYY, or Month D, YYYY' });
          return;
        }
      } else if (header.kind === 'number' || header.kind === 'rate') {
        norm = flexNormalizeNumber(raw);
        if (norm === null) {
          result.unmapped.push({ path: path, value: raw, reason: 'number not recognised' });
          return;
        }
        if (header.kind === 'rate') {
          /* A rate without provenance is never typed in. */
          result.warnings.push('Rate ' + target + ' = ' + norm + '% ignored — no BCV add-in provenance in this payload (PPALSRATE / RATETIER / SPARR required).');
          return;
        }
      } else if (header.kind === 'enum') {
        var want = String(raw).trim().toLowerCase();
        var found = null;
        header.values.forEach(function (v) { if (v.toLowerCase() === want) found = v; });
        if (!found) {
          result.unmapped.push({ path: path, value: raw, reason: 'must be one of: ' + header.values.join(', ') });
          return;
        }
        norm = found;
      } else {
        norm = String(raw).trim();
        if (target === 'caseNumber' || target === 'planNumber') norm = String(raw).trim(); /* text: leading zeros kept */
      }
      /* Conflict detection on header fields. */
      var prev = seen[target] || [];
      var clash = prev.filter(function (p) { return String(p.value) !== String(norm); });
      if (clash.length) {
        noteConflict(target, norm, path);
        return;
      }
      seen[target] = prev.concat([{ value: norm, path: path }]);
      if (header.section === 'planMetadata') data.planMetadata[target] = norm;
      else data.coverPage[target] = norm;
      /* Record where this header fact came from (v0.7.1 correction). A
         conflicted field is left empty above and gets no source entry. */
      data.headerSources[target] = sourceType;
      result.mapped.push({ path: path, target: target, value: norm });
      return;
    }

    /* Provision field: value kept as-is (OCR text), citation = the source.
       Written as the one (placeholder) document column's answer. */
    var pPrev = seen[target] || [];
    var pClash = pPrev.filter(function (p) { return String(p.value) !== String(raw); });
    if (pClash.length) {
      var cur = data.provisions[target][0];
      data.provisions[target] = [{
        status: 'ambiguous',
        value: cur && cur.status === 'present' ? cur.value : String(raw),
        citation: cur && cur.citation ? cur.citation : { document: sourceLabel, page: null, section: null, imageViewerDocumentNumber: null },
        note: String(pClash[0].value) + ' vs ' + String(raw) + ' — disagree; R1 Interpretations of Note.',
        audit: (cur && cur.audit ? cur.audit : []).concat([sourceLabel + ' · ' + path]),
      }];
      result.conflicts.push({
        target: target, values: [pClash[0].value, String(raw)], paths: [pClash[0].path, path],
        note: 'Two values for ' + target + ' — marked ambiguous for review.',
      });
      return;
    }
    seen[target] = pPrev.concat([{ value: String(raw), path: path }]);
    data.provisions[target] = [{
      status: 'present',
      value: String(raw),
      citation: { document: sourceLabel, page: null, section: null, imageViewerDocumentNumber: null },
      note: null,
      audit: [sourceLabel + ' · ' + path],
    }];
    result.mapped.push({ path: path, target: target, value: String(raw) });
  });

  if (provenance.length) data.coverPage.rateProvenance = provenance;
  /* A rate that arrived WITH provenance may now be kept: re-check the
     rate values that were warned about is not possible here (they were
     dropped), so rates are only kept when provenance was in the same
     payload AND the rate key was processed after it — instead, rates are
     applied in a second pass below from the raw entries. */
  if (provenance.length) {
    entries.forEach(function (entry) {
      var lastSegment = flexNormKey(String(entry.path).split('.').pop());
      var normKey = flexNormKey(String(entry.path).replace(/\[\d+\]/g, ''));
      var target = flexResolveTarget(normKey, lastSegment, savedMappings);
      if (!target || !FLEX_HEADER_TARGETS[target] || FLEX_HEADER_TARGETS[target].kind !== 'rate') return;
      if (flexIsEmpty(entry.value)) return;
      var n = flexNormalizeNumber(entry.value);
      if (n === null) return;
      var fn = FLEX_HEADER_TARGETS[target].fn;
      var hasProv = provenance.some(function (en) { return en.function === fn; });
      if (hasProv) {
        data.coverPage[target] = n;
        if (!result.mapped.some(function (m) { return m.path === entry.path && m.target === target; })) {
          result.mapped.push({ path: entry.path, target: target, value: n });
        }
        result.warnings = result.warnings.filter(function (w) {
          return w.indexOf('Rate ' + target + ' = ') !== 0;
        });
      }
    });
  }

  /* Preferred-source note: TWG Memo / Trusteeship Agreement is preferred
     for these fields — recorded as a warning when the source is not one
     of them, so the reviewer knows to double-check. */
  FLEX_PREFERRED_SOURCE_FIELDS.forEach(function (f) {
    var v = data.coverPage[f];
    if (v && sourceType !== 'TWG Memo' && sourceType !== 'Trusteeship Agreement') {
      result.warnings.push(f + ' came from ' + sourceType + ' — TWG Memo / Trusteeship Agreement is the preferred source for this field; check it in Review.');
    }
  });
  if (!data.planMetadata.planName) result.warnings.push('planName was not in this payload — fill it in Review (header).');
  if (!data.planMetadata.caseNumber) result.warnings.push('caseNumber was not in this payload — fill it in Review (header).');
  if (!data.coverPage.dopt) result.warnings.push('DOPT was not in this payload — fill it in Review (cover page dates).');
  if (!result.mapped.length && !result.unmapped.length) {
    result.errors.push('Nothing in this payload could be mapped to an R5 field.');
  }
  /* D1 F5: the case has one answer per document column. When the
     caller supplied the real columns, pad every field to that count —
     a flex payload that names one value must not leave the other
     columns unexamined. With no supplied columns the skeleton stays
     1-column / 1-answer, as before. */
  var flexDocCount = Array.isArray(data.documentColumns) ? data.documentColumns.length : 1;
  if (flexDocCount > 1) flexPadProvisions(data, flexDocCount);
  result.data = data;
  return result;
}

/* localStorage-backed manual mappings: normalizedKey -> target field.
   storage is injected (localStorage in the browser, a plain object in
   tests) so this stays testable without a DOM. */
var FLEX_MAPPINGS_KEY = 'r5-flex-mappings';
function loadSavedMappings(storage) {
  try {
    var raw = storage ? storage.getItem(FLEX_MAPPINGS_KEY) : null;
    if (!raw) return {};
    var parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) { return {}; }
}
function saveMapping(storage, normKey, target) {
  var map = loadSavedMappings(storage);
  map[normKey] = target;
  try { if (storage) storage.setItem(FLEX_MAPPINGS_KEY, JSON.stringify(map)); } catch (e) { /* storage unavailable */ }
  return map;
}

/* Is this payload a PARTIAL R5 payload (missing-items JSON)? It has
   documentColumns + provisions, but it is not a full R5 JSON: either the
   header (planMetadata / coverPage) is absent, or provisions covers
   fewer than all 61 fields. A full R5 JSON is NOT partial — it goes
   through the strict path. */
function flexIsPartialR5Json(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
  if (!d.provisions || typeof d.provisions !== 'object' || Array.isArray(d.provisions)) return false;
  if (!Array.isArray(d.documentColumns) || !d.documentColumns.length) return false;
  var hasMeta = d.planMetadata && typeof d.planMetadata === 'object';
  var hasCover = d.coverPage && typeof d.coverPage === 'object';
  var known = Object.keys(d.provisions).filter(function (k) { return FLEX_PROVISION_FIELDS.indexOf(k) >= 0; }).length;
  if (hasMeta && hasCover && known >= FLEX_PROVISION_FIELDS.length) return false;
  return true;
}

var PARTIAL_STATUSES = ['present', 'notApplicable', 'missing', 'ambiguous'];

/* Validate one partial answer against the provisionAnswer shape
   (schema/r5.schema.json definitions.provisionAnswer + the app's
   per-answer rules: a present answer needs a citation). Returns an
   array of error strings; empty means valid. */
function validatePartialAnswer(ans, where) {
  var errs = [];
  if (!ans || typeof ans !== 'object' || Array.isArray(ans)) { errs.push(where + ': not an object.'); return errs; }
  if (PARTIAL_STATUSES.indexOf(ans.status) < 0) errs.push(where + ': status must be present, notApplicable, missing, or ambiguous.');
  if (ans.status === 'notApplicable' && ans.value !== 'N/A') errs.push(where + ': notApplicable must have value "N/A".');
  /* Defect A (v1.4.0): notApplicable needs affirmative evidence — a
     note or an audit entry saying what shows the plan has no such
     provision. A bare N/A claim with no evidence is refused: silence
     is not proof the plan has no such provision. A documented naBasis
     (v1.5.0, P0-3) counts too — an explicit sentence, or a
     document-search basis whose document type is established; a
     document-search basis with the type not established does NOT
     count, and the payload must say so in a note or audit entry. */
  if (ans.status === 'notApplicable') {
    var hasEvidence = (typeof ans.note === 'string' && ans.note.trim() !== '') ||
      (Array.isArray(ans.audit) && ans.audit.some(function (a) { return typeof a === 'string' && a.trim() !== ''; })) ||
      (ans.naBasis && typeof ans.naBasis.text === 'string' && ans.naBasis.text.trim() !== '' &&
        (ans.naBasis.kind === 'explicit' || (ans.naBasis.kind === 'documentSearch' && ans.naBasis.documentTypeEstablished === true)));
    if (!hasEvidence) errs.push(where + ': notApplicable needs affirmative evidence — a note or audit entry saying what shows the plan has no such provision.');
  }
  if (ans.status === 'missing' && ans.value !== null && ans.value !== undefined) errs.push(where + ': missing must have value null.');
  if (ans.status === 'present' && (ans.value === null || ans.value === undefined || ans.value === '')) errs.push(where + ': present must have a value.');
  if (ans.status === 'present' && (!ans.citation || typeof ans.citation !== 'object' || !ans.citation.document)) errs.push(where + ': present items need a citation (document, page, section).');
  if (ans.value !== null && ans.value !== undefined && typeof ans.value !== 'string' && typeof ans.value !== 'number') errs.push(where + ': value must be a string, a number, or null.');
  if (ans.citation !== null && ans.citation !== undefined && typeof ans.citation !== 'object') errs.push(where + ': citation must be an object or null.');
  if (ans.note !== null && ans.note !== undefined && typeof ans.note !== 'string') errs.push(where + ': note must be a string or null.');
  if (ans.audit !== undefined && ans.audit !== null && (!Array.isArray(ans.audit) || ans.audit.some(function (a) { return typeof a !== 'string'; }))) errs.push(where + ': audit must be an array of strings.');
  return errs;
}

/* Consecutive 0-based document indexes as a short range list:
   [3, 4] -> "D4-D5", [0, 2] -> "D1, D3". */
function missingRangeText(indexes) {
  var parts = [], start = null, prev = null;
  function flush() {
    if (start === null) return;
    parts.push(start === prev ? 'D' + (start + 1) : 'D' + (start + 1) + '-D' + (prev + 1));
  }
  indexes.forEach(function (di) {
    if (start === null) { start = di; prev = di; }
    else if (di === prev + 1) { prev = di; }
    else { flush(); start = di; prev = di; }
  });
  flush();
  return parts.join(', ');
}

/* Merge a partial (missing-items) R5 payload into the data already
   loaded. Full-vs-partial distinction: a full payload replaces the data
   (loadData); a partial payload only FILLS slots that are still missing.
   Rules, all of which the merge reports (nothing is silently dropped or
   overwritten):
   - documentColumns must match the loaded documents (same count, same
     documentName in order) — a mismatch refuses the WHOLE payload, so
     values can never land in the wrong columns.
   - Every provided answer is validated (validatePartialAnswer); one
     invalid answer refuses the whole payload.
   - A payload answer fills a slot only when that slot is currently
     "missing". A payload answer for a slot that already has a value
     (present / notApplicable / ambiguous) is NOT overwritten — it is
     recorded as ignored and shown in Review.
   - A payload "missing" answer for a slot that already has a value is
     a placeholder (the LLM was not asked about it) — skipped silently.
   - An ambiguous slot in the loaded data is never auto-filled; it stays
     for human review.
   - Unknown provision fields are ignored and reported, never dropped
     silently. Header keys (planMetadata / coverPage) in the payload are
     ignored — the header is already set; this import only fills
     provisions.
   Returns {ok, data, filled, ignored, errors, report}. On refusal
   (ok false) data is null and the loaded data is untouched. */
function mergePartialR5Json(current, payload) {
  var result = { ok: false, data: null, filled: [], ignored: [], verificationNeeded: [], errors: [], report: [], columnUpdates: [], coverage: [] };
  if (!current || typeof current !== 'object') { result.errors.push('No R5 data is loaded to merge into.'); return result; }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) { result.errors.push('The partial payload is not an object.'); return result; }
  var curCols = Array.isArray(current.documentColumns) ? current.documentColumns : [];
  var payCols = payload.documentColumns;
  if (!Array.isArray(payCols) || !payCols.length) {
    result.errors.push('The partial payload must list documentColumns — the same documents, in the same order, as the app lists them — so the app can match the slots.');
    return result;
  }
  if (payCols.length !== curCols.length) {
    result.errors.push('documentColumns do not match: ' + curCols.length + ' document(s) loaded, ' + payCols.length + ' in the payload. Nothing was merged — check the documents and import again.');
    return result;
  }
  for (var ci = 0; ci < payCols.length; ci++) {
    var payName = (payCols[ci] && payCols[ci].documentName) || '';
    var curName = (curCols[ci] && curCols[ci].documentName) || '';
    if (payName !== curName) {
      result.errors.push('documentColumns do not match: document D' + (ci + 1) + ' is "' + payName + '" in the payload but "' + curName + '" in the app. Nothing was merged — check the documents and import again.');
      return result;
    }
  }
  if (!payload.provisions || typeof payload.provisions !== 'object' || Array.isArray(payload.provisions)) {
    result.errors.push('The partial payload has no provisions object.');
    return result;
  }
  var docCount = Math.max(1, curCols.length);
  var data = JSON.parse(JSON.stringify(current));
  if (!data.provisions || typeof data.provisions !== 'object') data.provisions = {};
  var filled = [], ignored = [], errors = [], unknownFields = [], columnUpdates = [], verificationNeeded = [];
  var headerKeys = [];
  if (payload.planMetadata) headerKeys.push('planMetadata');
  if (payload.coverPage) headerKeys.push('coverPage');
  Object.keys(payload.provisions).forEach(function (field) {
    if (FLEX_PROVISION_FIELDS.indexOf(field) < 0) { unknownFields.push(field); return; }
    var entry = payload.provisions[field];
    var list = Array.isArray(entry) ? entry : (entry && typeof entry === 'object' ? [entry] : null);
    if (!list) { errors.push('provisions.' + field + ': not an answer or an array of answers.'); return; }
    /* The loaded entry, normalized to one answer per document column. */
    var curEntry = data.provisions[field];
    var curList = Array.isArray(curEntry) ? curEntry.slice(0, docCount)
      : (curEntry && typeof curEntry === 'object' ? [curEntry] : []);
    while (curList.length < docCount) curList.push({ status: 'missing', value: null, citation: null, note: null, audit: ['merge: no answer for this document'] });
    list.forEach(function (ans, di) {
      if (di >= docCount) {
        ignored.push({ field: field, docIndex: di, reason: 'no such document column in the app', value: (ans && ans.value !== undefined) ? ans.value : null });
        return;
      }
      var where = 'provisions.' + field + '[D' + (di + 1) + ']';
      var errs = validatePartialAnswer(ans, where);
      if (errs.length) { errors.push.apply(errors, errs); return; }
      var cur = curList[di];
      var curStatus = (cur && typeof cur.status === 'string') ? cur.status : 'missing';
      if (curStatus === 'missing') {
        if (ans.status === 'missing') return; /* still not found — stays missing */
        curList[di] = JSON.parse(JSON.stringify(ans));
        filled.push({ field: field, docIndex: di, value: ans.value });
        /* Defect B (v1.4.0): a filled answer whose citation page is
           unknown needs verification before final approval — reported
           here, never silently accepted as fully cited. */
        if ((ans.status === 'present' || ans.status === 'ambiguous') && ans.citation &&
          (ans.citation.page === null || ans.citation.page === undefined || ans.citation.page === '')) {
          verificationNeeded.push({ field: field, docIndex: di, reason: 'citation page unknown — verification required before final approval' });
        }
        /* One authoritative adoption date per document (OPEN_ITEMS.md §14):
           a filled adoptionDate provision answer also sets the matching
           documentColumns date — that is the value the .docx Adoption Date
           row renders. Only when the value is a real date; otherwise the
           column is left alone and the merge report says so. */
        if (field === 'adoptionDate' && ans.status === 'present') {
          var normDate = flexNormalizeDate(ans.value);
          if (normDate !== null) {
            data.documentColumns[di].adoptionDate = normDate;
            columnUpdates.push({ field: field, docIndex: di, value: normDate, note: 'documentColumns adoptionDate set from the filled provision answer' });
          } else {
            columnUpdates.push({ field: field, docIndex: di, value: ans.value, note: 'provision answer present but not a date — documentColumns adoptionDate left alone' });
          }
        }
      } else {
        if (ans.status === 'missing') return; /* placeholder — the LLM was not asked about this slot */
        ignored.push({ field: field, docIndex: di, reason: 'already ' + curStatus + ' — not overwritten', value: ans.value });
      }
    });
    data.provisions[field] = curList;
  });
  if (errors.length) { result.errors = errors; return result; }
  result.ok = true;
  result.data = data;
  result.filled = filled;
  result.ignored = ignored;
  result.verificationNeeded = verificationNeeded;
  result.columnUpdates = columnUpdates;
  /* D1 F6: report the positions still missing per field, so a
     fragmentary partial cannot be mistaken for a complete one. Only
     fields the payload listed are reported — a partial import fills,
     it never promises the whole case. */
  var coverage = [];
  Object.keys(payload.provisions).forEach(function (field) {
    if (FLEX_PROVISION_FIELDS.indexOf(field) < 0) return;
    var list = data.provisions[field] || [];
    var missingIdx = [];
    for (var di = 0; di < docCount; di++) {
      if (!list[di] || list[di].status === 'missing') missingIdx.push(di);
    }
    if (missingIdx.length) coverage.push({ field: field, missingDocIndexes: missingIdx });
  });
  result.coverage = coverage;
  var report = [];
  if (filled.length) {
    report.push('Partial import: filled ' + filled.length + ' missing slot(s): ' +
      filled.map(function (f) { return f.field + ' D' + (f.docIndex + 1); }).join(', ') + '. Review and approve each one.');
  } else {
    report.push('Partial import: nothing new to fill — every listed slot was already filled, or the payload found nothing.');
  }
  coverage.forEach(function (c) {
    report.push('Still missing after this import: ' + c.field + ' ' + missingRangeText(c.missingDocIndexes) + '.');
  });
  if (verificationNeeded.length) {
    report.push('Citation verification required before final approval for ' + verificationNeeded.length + ' filled slot(s) (page unknown): ' +
      verificationNeeded.map(function (v) { return v.field + ' D' + (v.docIndex + 1); }).join(', ') + '.');
  }
  if (ignored.length) {
    report.push('Ignored ' + ignored.length + ' value(s) the app already had (never overwritten): ' +
      ignored.map(function (g) { return g.field + ' D' + (g.docIndex + 1) + ' (' + g.reason + ')'; }).join(', ') + '.');
  }
  if (columnUpdates.length) {
    columnUpdates.forEach(function (u) {
      report.push('Adoption date D' + (u.docIndex + 1) + ': ' + u.note +
        (u.value !== null && u.value !== undefined ? ' (' + u.value + ')' : '') + '.');
    });
  }
  if (unknownFields.length) {
    report.push('Ignored unknown field(s): ' + unknownFields.join(', ') + ' — not one of the 61 R5 fields.');
  }
  if (headerKeys.length) {
    report.push('Header key(s) in the payload were ignored (' + headerKeys.join(', ') + ') — the header is already set; this import only fills provisions.');
  }
  result.report = report;
  return result;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    importFlexJson: importFlexJson, flattenJson: flattenJson,
    flexNormalizeDate: flexNormalizeDate, flexNormalizeNumber: flexNormalizeNumber,
    flexResolveTarget: flexResolveTarget, flexIsR5Json: flexIsR5Json,
    flexIsPartialR5Json: flexIsPartialR5Json, validatePartialAnswer: validatePartialAnswer,
    mergePartialR5Json: mergePartialR5Json,
    loadSavedMappings: loadSavedMappings, saveMapping: saveMapping,
    FLEX_SOURCE_TYPES: FLEX_SOURCE_TYPES, FLEX_SYNONYMS: FLEX_SYNONYMS,
    FLEX_PROVISION_FIELDS: FLEX_PROVISION_FIELDS, FLEX_HEADER_TARGETS: FLEX_HEADER_TARGETS,
    FLEX_PREFERRED_SOURCE_FIELDS: FLEX_PREFERRED_SOURCE_FIELDS,
  };
}
if (typeof globalThis !== 'undefined') {
  globalThis.R5FlexImport = {
    importFlexJson: importFlexJson, flattenJson: flattenJson,
    flexNormalizeDate: flexNormalizeDate, flexNormalizeNumber: flexNormalizeNumber,
    flexResolveTarget: flexResolveTarget, flexIsR5Json: flexIsR5Json,
    flexIsPartialR5Json: flexIsPartialR5Json, validatePartialAnswer: validatePartialAnswer,
    mergePartialR5Json: mergePartialR5Json,
    loadSavedMappings: loadSavedMappings, saveMapping: saveMapping,
    FLEX_SOURCE_TYPES: FLEX_SOURCE_TYPES, FLEX_SYNONYMS: FLEX_SYNONYMS,
    FLEX_PROVISION_FIELDS: FLEX_PROVISION_FIELDS, FLEX_HEADER_TARGETS: FLEX_HEADER_TARGETS,
    FLEX_PREFERRED_SOURCE_FIELDS: FLEX_PREFERRED_SOURCE_FIELDS,
  };
}
