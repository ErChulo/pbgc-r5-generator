// Types mirroring schema/r5.schema.json (draft). Extra fields are allowed
// on coverPage so a future BCV add-in provenance object can be carried
// without breaking validation of the known fields.

export type ProvisionStatus = 'present' | 'notApplicable' | 'missing' | 'ambiguous';

export interface ProvisionAnswer {
  status: ProvisionStatus;
  value: string | number | null;
  citation?: {
    document?: string | null;
    page?: string | number | null;
    section?: string | null;
    imageViewerDocumentNumber?: string | null;
  } | null;
  note?: string | null;
  audit?: string[];
}

/** Per-document answers for one provision (v1.1.0): one answer per
 * document column, in documentColumns order (index 0 = D1). */
export type ProvisionAnswers = ProvisionAnswer[];

/** A "nothing found" answer: never guessed, for review. */
export function missingAnswer(audit = 'no answer for this document'): ProvisionAnswer {
  return { status: 'missing', value: null, citation: null, note: null, audit: [audit] };
}

/** The answer for one document column, or a missing answer when the
 * array has no entry for that column. */
export function answerFor(
  answers: ProvisionAnswers | ProvisionAnswer | undefined,
  docIndex: number,
): ProvisionAnswer {
  const list = normalizeProvisionAnswers(answers, docIndex + 1);
  return list[docIndex] ?? missingAnswer();
}

/** Normalize one provision entry to per-document answers.
 * A legacy v1.0.0 single answer object becomes the D1 answer; a missing
 * entry becomes missing answers; a short array is padded with missing
 * answers up to docCount. */
export function normalizeProvisionAnswers(
  value: ProvisionAnswers | ProvisionAnswer | unknown,
  docCount: number,
): ProvisionAnswers {
  const n = Math.max(1, docCount);
  let list: ProvisionAnswers;
  if (Array.isArray(value)) list = value as ProvisionAnswers;
  else if (value && typeof value === 'object' && 'status' in (value as Record<string, unknown>))
    list = [value as ProvisionAnswer];
  else list = [];
  const out = list.slice(0, n);
  while (out.length < n) out.push(missingAnswer());
  return out;
}

export interface DocumentColumn {
  documentName: string;
  documentType: string;
  /** Unknown until the reviewer types it — null, never a made-up date. */
  effectiveDate: string | null;
  /** Unknown until the reviewer types it — null, never a made-up date. */
  adoptionDate: string | null;
  phaseInPercent: number | null;
  /** Phase-in dollar amount, e.g. 80 for "$80" (v1.2.0). */
  phaseInAmount: number | null;
  /** Phase-in qualifying conditions, as text (v1.2.0). */
  phaseInNote: string | null;
  imageViewerDocumentNumbers: string[];
}

/** One BCV add-in call that produced a header rate. Confirmed mapping
 * (docs/RATES_PROVENANCE.md, pbgc-rates-r5-header-v1.1.2.xlsx): PPALSRATE
 * for the lump-sum segments, RATETIER for the annuity tiers, SPARR for
 * the SPARR field. No other function name is accepted. */
export interface RateProvenanceEntry {
  function: 'PPALSRATE' | 'RATETIER' | 'SPARR';
  inputs?: string;
  appliesTo?: 'lumpSumSegments' | 'annuity' | 'sparr';
  note?: string;
}

/** Legacy single-entry shape, kept for backward compatibility. */
export type RateProvenance = RateProvenanceEntry | RateProvenanceEntry[];

/** The three confirmed BCV add-in functions for header rates. */
export const RATE_FUNCTIONS = ['PPALSRATE', 'RATETIER', 'SPARR'] as const;

/** Normalize a rateProvenance value (single entry or array) to an array. */
export function rateProvenanceEntries(prov: RateProvenance | null | undefined): RateProvenanceEntry[] {
  if (!prov) return [];
  return Array.isArray(prov) ? prov : [prov];
}

/** The provenance entry for a rate kind, if one was supplied. */
export function rateProvenanceFor(
  prov: RateProvenance | null | undefined,
  fn: RateProvenanceEntry['function'],
): RateProvenanceEntry | null {
  const entries = rateProvenanceEntries(prov);
  return entries.find((e) => e.function === fn) ?? null;
}

/** Where one header fact came from (v1.3.0, v0.7.1 correction). The
 * source label is recorded where the fact arrived — the flex import
 * records its sourceType (TWG Memo, Trusteeship Agreement, cms-screens,
 * PIP, ...); the header form records "Actuary entry" for a fact the
 * actuary typed, and the reviewer can set any fact's source to a
 * repository document, the Book of Job, or a prior work product
 * ("PA_AMB contribution"). A fact with no entry here has an UNRECORDED
 * source — the contribution says so (non-blocking), never a guessed
 * source. The labels the header form offers are R5_HEADER_SOURCES in
 * contribution.js; an import label outside that list is still cited
 * verbatim as a repository document. */
export type HeaderSource = string;

export interface R5Json {
  /** Per-fact header sources, keyed by field name (planMetadata and
   * coverPage fields). Optional: absent means unrecorded. */
  headerSources?: Record<string, HeaderSource>;
  planMetadata: {
    planName: string;
    planNumber?: string | null;
    caseNumber: string;
    caseProcessingSection?: string | null;
    actuary?: string | null;
    auditor?: string | null;
    employerStatus?: string | null;
    successorPlan?: string | null;
    planAssets?: number | null;
    sparr?: number | null;
    fundingStatus?: string | null;
  };
  coverPage: {
    dopt: string;
    dotr?: string | null;
    nodDate?: string | null;
    noitDate?: string | null;
    bpd?: string | null;
    dobf?: string | null;
    facilityClosingDate?: string | null;
    pbgcLumpSumImmediateRate?: number | null;
    pbgcLumpSumDeferralRate?: number | null;
    pbgcAnnuityRate?: number | null;
    pbgcLumpSumSegments?: Array<{ period: string; rate: number }> | null;
    pbgcAnnuitySchedule?: Array<{ period: string; rate: number }> | null;
    /** BCV add-in provenance, when a rate was calculated. Absent = no rate. */
    rateProvenance?: RateProvenance | null;
    [key: string]: unknown;
  };
  documentColumns: DocumentColumn[];
  /** v1.1.0: one answer per document column, in documentColumns order
   * (index 0 = D1). A legacy v1.0.0 single answer object is normalized
   * to the D1 answer on import (see normalizeR5Json). */
  provisions: Record<string, ProvisionAnswers>;
}

/** The 61 r5-items fields, in order (mirrors provisionRows.ITEM_QUESTIONS). */
export const PROVISION_FIELDS: string[] = [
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

/** Normalize parsed R5 JSON to the v1.1.0 shape: every one of the 61
 * provision fields becomes an array with one answer per document
 * column. Legacy single-answer entries become the D1 answer; fields
 * with no entry at all become missing answers (never guessed). */
export function normalizeR5Json(data: unknown): R5Json {
  const d = data as R5Json;
  const docCount = Array.isArray(d.documentColumns) ? Math.max(1, d.documentColumns.length) : 1;
  const provisions: Record<string, ProvisionAnswers> = {};
  const src = (d.provisions ?? {}) as Record<string, unknown>;
  for (const field of PROVISION_FIELDS) {
    provisions[field] = normalizeProvisionAnswers(src[field], docCount);
  }
  // Keep any extra (unknown) provision keys, normalized the same way.
  for (const field of Object.keys(src)) {
    if (!(field in provisions)) provisions[field] = normalizeProvisionAnswers(src[field], docCount);
  }
  // Unknown dates / phase-in fields are null, never a made-up date.
  const documentColumns = (Array.isArray(d.documentColumns) ? d.documentColumns : []).map((c) => ({
    ...c,
    effectiveDate: c.effectiveDate ?? null,
    adoptionDate: c.adoptionDate ?? null,
    phaseInPercent: c.phaseInPercent ?? null,
    phaseInAmount: c.phaseInAmount ?? null,
    phaseInNote: c.phaseInNote ?? null,
  }));
  // Header sources pass through unchanged when present; absent means
  // unrecorded (never a guessed source). A non-object value is dropped,
  // and the key is omitted entirely when absent so the canonical
  // contribution input is unchanged for data without sources.
  const out: R5Json = { ...d, documentColumns, provisions };
  if (d.headerSources && typeof d.headerSources === 'object' && !Array.isArray(d.headerSources)) {
    out.headerSources = d.headerSources;
  } else {
    delete (out as Record<string, unknown>).headerSources;
  }
  return out;
}
