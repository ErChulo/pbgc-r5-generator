import Ajv, { type ErrorObject } from 'ajv';
import addFormats from 'ajv-formats';
import schema from '../../../schema/r5.schema.json';
import { normalizeR5Json, PROVISION_FIELDS, rateProvenanceEntries } from './types';
import type { DocumentColumn, ProvisionAnswer, R5Json } from './types';

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const validate = ajv.compile(schema);

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/** Validate a parsed JSON value against schema/r5.schema.json.
 * JSON Schema cannot express "one answer per document column"
 * (cross-property), so the length equality is enforced here in code
 * (D1 F2): an array entry whose length differs from
 * documentColumns.length is rejected, naming the field and both
 * counts. A legacy single-object entry is exempt — it is placed by
 * citation at normalization (types.ts). */
export function validateR5Json(data: unknown): ValidationResult {
  const valid = validate(data) as boolean;
  if (!valid) {
    const errors = (validate.errors ?? []).map((e: ErrorObject) => {
      const path = e.instancePath || '(root)';
      return `${path}: ${e.message ?? 'invalid'}${e.params ? ` (${JSON.stringify(e.params)})` : ''}`;
    });
    return { valid: false, errors };
  }
  const d = data as R5Json;
  const docCount = Array.isArray(d.documentColumns) ? d.documentColumns.length : 0;
  if (docCount > 0 && d.provisions && typeof d.provisions === 'object') {
    const errors: string[] = [];
    for (const field of PROVISION_FIELDS) {
      const entry = (d.provisions as Record<string, unknown>)[field];
      if (Array.isArray(entry) && entry.length !== docCount) {
        errors.push(
          `provisions.${field}: must have one answer per document column (${docCount}), got ${entry.length}.`,
        );
      }
    }
    if (errors.length > 0) return { valid: false, errors };
  }
  return { valid: true, errors: [] };
}

/** Parse JSON text and validate it. Returns the data only when valid.
 * Valid data is normalized to the v1.1.0 shape: a legacy v1.0.0
 * single-answer entry becomes the D1 answer (later documents missing). */
export function parseAndValidateR5Json(
  text: string,
): { data: unknown; errors: string[] } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return { data: null, errors: [`Not valid JSON: ${(err as Error).message}`] };
  }
  const result = validateR5Json(data);
  if (!result.valid) return { data: null, errors: result.errors };
  return { data: normalizeR5Json(data), errors: [] };
}

// ---------------------------------------------------------------------------
// Defect B — citation enforcement.
// ---------------------------------------------------------------------------

export interface CitationIssue {
  code: string;
  message: string;
}

const PAGE_UNKNOWN_MESSAGE = 'Citation page unknown — verification required.';

/** Citation checks for one present or ambiguous answer (defect B).
 * Every present provision must have a source document, a plan
 * section, a source page number, extracted supporting text, and
 * effective-date applicability. Page numbers are never invented: a
 * null page is reported as an issue, not filled in. A page-unknown
 * issue is cleared when the reviewer has verified the citation
 * against the source document (citationVerified); a missing document,
 * section, supporting text, or effective date must be fixed by an
 * edit. notApplicable and missing answers carry no citation
 * requirement. The effective date comes from the citation first, then
 * the document column's effective date. */
export function citationIssues(
  answer: ProvisionAnswer | undefined,
  documentColumn?: DocumentColumn | null,
): CitationIssue[] {
  if (!answer) return [{ code: 'citation-missing', message: 'No answer for this document.' }];
  if (answer.status !== 'present' && answer.status !== 'ambiguous') return [];
  const c = answer.citation;
  if (!c) return [{ code: 'citation-missing', message: 'Present provision has no citation.' }];
  const issues: CitationIssue[] = [];
  if (!c.document) {
    issues.push({ code: 'citation-document-missing', message: 'Citation has no source document.' });
  }
  // Explicit-absence exemption (v0.9.0, P0-2; mirror of pipeline.js
  // verifyCitations and the HTML citationIssues): a present answer
  // whose value is an explicit absence ('None' or 'N/A') with no
  // section is document-level negative evidence — there is no
  // section, quote, or page to cite, and inventing one would be
  // fabrication. Section, text, and page checks are skipped for it.
  // The document check above and the effective-date check below
  // still apply. A real value with no section is still blocked.
  const absence = (answer.value === 'None' || answer.value === 'N/A') && !c.section;
  if (!absence) {
    if (!c.section) {
      issues.push({ code: 'citation-section-missing', message: 'Citation has no plan section.' });
    }
    if ((c.page === null || c.page === undefined || c.page === '') && !answer.citationVerified) {
      issues.push({ code: 'citation-page-unknown', message: PAGE_UNKNOWN_MESSAGE });
    }
    if (!c.text || String(c.text).trim() === '') {
      issues.push({ code: 'citation-text-missing', message: 'Citation has no supporting text.' });
    }
  }
  const effDate = c.effectiveDate ?? documentColumn?.effectiveDate ?? null;
  if (!effDate) {
    issues.push({
      code: 'citation-effective-date-unknown',
      message: 'Effective-date applicability unknown — no date on the citation or the document.',
    });
  }
  return issues;
}

/** The distinct "citation verification required" state (defect B):
 * a present or ambiguous answer whose citation page is unknown and
 * which no reviewer has verified yet. It blocks final publication
 * until the page is supplied by an edit or the reviewer checks the
 * document and marks the citation verified. */
export function citationVerificationRequired(answer: ProvisionAnswer | undefined): boolean {
  if (!answer) return false;
  if (answer.status !== 'present' && answer.status !== 'ambiguous') return false;
  const page = answer.citation?.page;
  return (page === null || page === undefined || page === '') && !answer.citationVerified;
}

export interface CitationCheckEntry {
  field: string;
  docIndex: number;
  key: string;
  issues: CitationIssue[];
}

/** Every present / ambiguous pair in the data with a citation issue.
 * Empty means every citable answer is fully cited. */
export function validateCitations(data: R5Json): CitationCheckEntry[] {
  const out: CitationCheckEntry[] = [];
  const cols = data.documentColumns ?? [];
  for (const [field, answers] of Object.entries(data.provisions ?? {})) {
    (answers ?? []).forEach((answer, docIndex) => {
      const issues = citationIssues(answer, cols[docIndex]);
      if (issues.length > 0) {
        out.push({ field, docIndex, key: `${field}:${docIndex}`, issues });
      }
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Defect C (audit P0) — imported rates go stale when a calculation
// input changes afterwards. The inputs a rate depends on are the ones
// the calculator round-trip pre-fills (docs/RATES_PROVENANCE.md):
// DOPT (lookup date = first day of the month after DOPT), the plan
// anniversary, the NOIT / NOD dates (TID), and the termination type.
// Stability (M) and lookback (1) are fixed. The app records these
// inputs when rates are imported (RatesRecord); any later change
// invalidates the rates.
// ---------------------------------------------------------------------------

/** The calculation inputs a set of imported rates depends on. */
export interface RatesInputs {
  dopt: string | null;
  planAnniversary: string | number | null;
  noitDate: string | null;
  nodDate: string | null;
  terminationType: string | null;
}

/** The inputs the imported rates were calculated under, recorded at
 * import time. The HTML mirror stores this in state.ratesInfo.inputs;
 * without it, freshness cannot be checked and rates are unverifiable.
 * sparrAccepted records whether the import accepted a calculator SPARR
 * (v0.11.3, R5-01a): a SPARR accepted from the calculator is
 * calculator-derived even when its provenance entry is gone, so a
 * SPARR-input change clears it too. */
export interface RatesRecord {
  inputs: RatesInputs;
  readAt?: string | null;
  source?: string | null;
  sparrAccepted?: boolean;
}

const RATES_INPUT_LABELS: Record<keyof RatesInputs, string> = {
  dopt: 'DOPT',
  planAnniversary: 'plan anniversary',
  noitDate: 'NOIT date',
  nodDate: 'NOD date',
  terminationType: 'termination type',
};

/** The calculation inputs for the data as it stands now. */
export function ratesInputsFor(data: R5Json, terminationType: string | null = null): RatesInputs {
  const ann = data.provisions?.planAnniversary?.[0];
  return {
    dopt: data.coverPage?.dopt ?? null,
    planAnniversary: ann && ann.status === 'present' ? ann.value : null,
    noitDate: data.coverPage?.noitDate ?? null,
    nodDate: data.coverPage?.nodDate ?? null,
    terminationType,
  };
}

/** Plain labels of the inputs that differ between two input sets. */
export function ratesInputsChanged(a: RatesInputs, b: RatesInputs): string[] {
  const changed: string[] = [];
  (Object.keys(RATES_INPUT_LABELS) as Array<keyof RatesInputs>).forEach((k) => {
    if (String(a[k] ?? '') !== String(b[k] ?? '')) changed.push(RATES_INPUT_LABELS[k]);
  });
  return changed;
}

export interface RatesFreshness {
  fresh: boolean;
  changedInputs: string[];
  current: RatesInputs;
  recorded: RatesInputs | null;
}

/** Check imported rates against the current inputs. Without a record
 * the rates are unverifiable (fresh: false, changedInputs names the
 * missing record) — fail closed, never assume unchanged inputs. */
export function checkRatesFreshness(
  data: R5Json,
  record: RatesRecord | null | undefined,
  terminationType: string | null = null,
): RatesFreshness {
  const current = ratesInputsFor(data, terminationType);
  if (!record || !record.inputs) {
    return { fresh: false, changedInputs: ['rates record missing'], current, recorded: null };
  }
  const changed = ratesInputsChanged(current, record.inputs);
  return { fresh: changed.length === 0, changedInputs: changed, current, recorded: record.inputs };
}

/** Invalidate imported rates whose inputs changed (defect C, audit
 * P0). Returns the data with every rate and its provenance cleared
 * when stale, plus whether anything was cleared and what changed.
 * When nothing is stale — or when the data carries no rates at all —
 * the data is returned unchanged. Clearing also re-opens the document
 * to draft.
 *
 * SPARR is cleared per-rate, never blanket (v0.11.3, R5-01a): SPARR =
 * SPARR(TID, UNGB), so only a termination-type, NOIT-date or NOD-date
 * change can stale it — a DOPT or plan-anniversary change stales the
 * other rates but leaves a calculator-derived SPARR alone. And only a
 * calculator-derived SPARR is cleared: one with a SPARR provenance
 * entry, or one the record says was accepted from the calculator. A
 * SPARR that arrived as a plain number with no recorded TID/UNGB
 * basis (flex import, actuary entry) is left to reviewer judgment. */
export function invalidateStaleRates(
  data: R5Json,
  record: RatesRecord | null | undefined,
  terminationType: string | null = null,
): { data: R5Json; stale: boolean; changedInputs: string[] } {
  if (!dataHasRates(data)) return { data, stale: false, changedInputs: [] };
  const check = checkRatesFreshness(data, record, terminationType);
  if (check.fresh) return { data, stale: false, changedInputs: [] };
  const coverPage = {
    ...data.coverPage,
    pbgcLumpSumImmediateRate: null,
    pbgcLumpSumDeferralRate: null,
    pbgcAnnuityRate: null,
    pbgcLumpSumSegments: null,
    pbgcAnnuitySchedule: null,
    rateProvenance: null,
  };
  let out: R5Json = { ...data, coverPage, documentStatus: 'draft' };
  const sparrInputs = ['NOIT date', 'NOD date', 'termination type'];
  const sparrInputChanged = check.changedInputs.some((c) => sparrInputs.includes(c));
  const sparrDerived =
    rateProvenanceEntries(data.coverPage?.rateProvenance).some((e) => e.function === 'SPARR') ||
    record?.sparrAccepted === true;
  if (sparrInputChanged && sparrDerived && data.planMetadata?.sparr !== null && data.planMetadata?.sparr !== undefined) {
    out = { ...out, planMetadata: { ...data.planMetadata, sparr: null } };
  }
  return {
    data: out,
    stale: true,
    changedInputs: check.changedInputs,
  };
}

/** True when the data carries any imported rate (value, segment /
 * schedule array, or provenance). With no rates there is nothing to
 * go stale. A lone calculator-derived SPARR counts too (v0.11.3,
 * R5-01b): planMetadata.sparr with a SPARR provenance entry enters
 * the final gate's freshness check, so a JSON loaded already-stale is
 * blocked even when no UI edit ever fires the invalidation. A
 * provenance-less SPARR (flex import, actuary entry) does not count:
 * it has no recorded basis to check freshness against. */
export function dataHasRates(data: R5Json): boolean {
  const c = data.coverPage;
  if (!c) return false;
  if (
    data.planMetadata?.sparr !== null &&
    data.planMetadata?.sparr !== undefined &&
    rateProvenanceEntries(c.rateProvenance).some((e) => e.function === 'SPARR')
  ) {
    return true;
  }
  return (
    (c.pbgcLumpSumImmediateRate !== null && c.pbgcLumpSumImmediateRate !== undefined) ||
    (c.pbgcLumpSumDeferralRate !== null && c.pbgcLumpSumDeferralRate !== undefined) ||
    (c.pbgcAnnuityRate !== null && c.pbgcAnnuityRate !== undefined) ||
    (Array.isArray(c.pbgcLumpSumSegments) && c.pbgcLumpSumSegments.length > 0) ||
    (Array.isArray(c.pbgcAnnuitySchedule) && c.pbgcAnnuitySchedule.length > 0) ||
    rateProvenanceEntries(c.rateProvenance).length > 0
  );
}
