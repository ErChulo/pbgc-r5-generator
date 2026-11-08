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

export interface DocumentColumn {
  documentName: string;
  documentType: string;
  effectiveDate: string;
  adoptionDate: string;
  phaseInPercent: number | null;
  imageViewerDocumentNumbers: string[];
}

export interface RateProvenance {
  function: string;
  inputs?: string;
  note?: string;
}

export interface R5Json {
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
  provisions: Record<string, ProvisionAnswer>;
}
