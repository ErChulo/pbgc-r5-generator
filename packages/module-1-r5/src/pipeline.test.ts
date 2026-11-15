// Tests for the structured extraction pipeline (pipeline.js, v0.8.0).
// Fictional snippets only — no real plan identity.
import { describe, it, expect } from 'vitest';
import nlp from 'compromise';
import './scrape.js';
import { runPipeline, normalizeField, extractConditions, verifyCitations, buildReconciliationInput, reconciliationKey, stableStringify } from './pipeline.js';

const DOC_NAME = 'Riverbend Manufacturing Pension Plan (full plan document)';
const OPTS = { documentName: DOC_NAME, docIndex: 0, nlp };

function record(out: any, field: string) {
  return out.records.find((r: any) => r.field === field);
}

describe('runPipeline', () => {
  it('returns one contract record per provision, with the contract shape', () => {
    const out = runPipeline(
      'Section 2.1 Normal Retirement Age means the later of age 65 or the fifth anniversary of participation in the Plan.',
      OPTS);
    const r = record(out, 'normalRetirementAgeService');
    expect(r.field).toBe('normalRetirementAgeService');
    expect(r.documentIndex).toBe(0);
    expect(r.status).toBe('present');
    expect(r.value).toBe('Age 65 or 5th anniv. participation, if later');
    expect(r.normalized.basis).toBe('laterOf');
    expect(r.normalized.alternatives).toHaveLength(2);
    expect(r.conditions).toContain('later of age 65 or the fifth anniversary of participation in the Plan');
    expect(r.operativeText).toContain('later of age 65');
    expect(r.groups).toEqual([]);
    expect(r.dates.effectiveDate).toBeNull();
    expect(r.exceptions).toEqual([]);
    expect(r.alternatives).toEqual(['age 65', '5th anniv. participation']);
    expect(r.citation.document).toBe(DOC_NAME);
    expect(r.citation.section).toBe('2.1');
    expect(r.sourceText).toContain('later of age 65');
  });
  it('carries the document name, index and stats through', () => {
    const out = runPipeline('Section 2.1 Normal Retirement Age is age 65.', OPTS);
    expect(out.document).toBe(DOC_NAME);
    expect(out.documentIndex).toBe(0);
    expect(out.stats.present).toBeGreaterThan(0);
    expect(out.records.length).toBeGreaterThan(10);
  });
  it('normalizes each defect field to its contract shape', () => {
    const out = runPipeline(
      'Section 5.1 Normal Retirement Pension. The Pension shall be equal to 1 percent of Average Monthly Compensation up to Covered Compensation plus 1.65 percent of Average Monthly Compensation in excess of Covered Compensation, multiplied by years of Benefit Service, up to a maximum of 35 years, divided by 12.\n' +
      'Section 5.2 Early Retirement. If payment commences before age 65, the Pension shall be reduced by one one-hundred-eightieth (1/180) for each month that commencement precedes age 62.\n' +
      'Section 1.10 Average Monthly Compensation means the result obtained by dividing the total Compensation of a Participant during any five (5) consecutive Plan Years out of the last ten (10) Plan Years in which Compensation was highest by sixty (60).\n' +
      'Section 7.02 Qualified Pre-Retirement Survivor Annuity. If a vested Participant dies before his Annuity Starting Date, his surviving spouse shall receive a Qualified Pre-Retirement Survivor Annuity equal to the survivor annuity that would have been payable under the Qualified Joint and Survivor Annuity.\n' +
      'Section 8.1 Mandatory Participant Contributions. Each Participant shall contribute 3 percent of Compensation as a Mandatory Participant Contribution. Mandatory Participant Contributions were discontinued effective January 1, 2005; amounts contributed before that date remain credited to the Participant.',
      OPTS);
    const f = record(out, 'accruedBenefitFormula');
    expect(f.normalized.tiers).toHaveLength(2);
    expect(f.normalized.serviceMaxYears).toBe(35);
    expect(f.normalized.divisor).toBe(12);
    const e = record(out, 'earlyRetirementAdjustment');
    expect(e.normalized.adjustments[0].factor).toEqual({ kind: 'fractionPerMonth', numerator: 1, denominator: 180 });
    const a = record(out, 'averageCompensation');
    expect(a.normalized).toEqual({ averagingYears: 5, selectionYears: 10, consecutive: true, divisor: 60, exclusions: [], lessThanPeriodRule: null, partialYearRule: null });
    const q = record(out, 'preRetirementDeathBenefit');
    expect(q.normalized).toEqual({ percent: null, percentStated: false, spouse: true, lumpSum: null });
    expect(q.exceptions).toContain('percent not stated');
    const m = record(out, 'mandatoryEECContributions');
    expect(m.normalized).toEqual({ kind: 'mandatory', rate: 3, discontinued: true, discontinuedDate: '2005-01-01', remainsAtDopt: true, refund: false });
    expect(m.dates.discontinuedDate).toBe('2005-01-01');
  });
  it('names a missing factor instead of filling it', () => {
    // A QPSA with no stated percent is an exception, not a 50%.
    const out = runPipeline(
      'Section 7.02 Qualified Pre-Retirement Survivor Annuity. If a vested Participant dies before his Annuity Starting Date, his surviving spouse shall receive a Qualified Pre-Retirement Survivor Annuity.',
      OPTS);
    const q = record(out, 'preRetirementDeathBenefit');
    expect(q.normalized.percent).toBeNull();
    expect(q.exceptions).toContain('percent not stated');
  });
  it('puts ambiguous and missing provisions in the human review queue', () => {
    const out = runPipeline(
      'Section 5.1 Normal Retirement Pension. The Pension shall be equal to 1.5 percent of Average Monthly Compensation multiplied by years of Service, up to 30 years.\n' +
      'Section 5.1 Normal Retirement Pension. The Pension shall be equal to 2.0 percent of Average Monthly Compensation multiplied by years of Service, up to 30 years.',
      OPTS);
    expect(out.reviewQueue.ambiguous).toContain('accruedBenefitFormula');
    expect(out.reviewQueue.missing).toContain('normalRetirementAgeService');
    const f = record(out, 'accruedBenefitFormula');
    expect(f.status).toBe('ambiguous');
    expect(f.alternatives).toHaveLength(2);
  });
});

describe('reconciliationKey', () => {
  it('is stable: the same normalized rule + conditions give the same key', () => {
    const a = runPipeline('Section 2.1 Normal Retirement Age means the later of age 65 or the fifth anniversary of participation in the Plan.', OPTS);
    const b = runPipeline('Section 2.1 Normal Retirement Age means the later of age 65 or the fifth anniversary of participation in the Plan.', { ...OPTS, docIndex: 1 });
    expect(reconciliationKey(record(a, 'normalRetirementAgeService'))).toBe(reconciliationKey(record(b, 'normalRetirementAgeService')));
  });
  it('changes when the rule changes, and when a condition changes', () => {
    const a = runPipeline('Section 2.1 Normal Retirement Age means the later of age 65 or the fifth anniversary of participation in the Plan.', OPTS);
    const b = runPipeline('Section 2.1 Normal Retirement Age means the earlier of age 65 or the fifth anniversary of participation in the Plan.', OPTS);
    expect(reconciliationKey(record(a, 'normalRetirementAgeService'))).not.toBe(reconciliationKey(record(b, 'normalRetirementAgeService')));
  });
  it('ignores wording differences that do not change the rule', () => {
    // "coincident with" vs "coinciding with" are the same wording class,
    // so the reconciliation key is the same — the verbatim wording is
    // kept in the record, not the key.
    const a = runPipeline('Section 1.38 "Normal Retirement Date" shall mean the first day of the month coincident with a Participant\'s Normal Retirement Age.', OPTS);
    const b = runPipeline('Section 1.38 "Normal Retirement Date" shall mean the first day of the month coinciding with a Participant\'s Normal Retirement Age.', OPTS);
    expect(record(a, 'normalRetirementStartDate').normalized.wordingClass).toBe('coincident');
    expect(record(b, 'normalRetirementStartDate').normalized.wordingClass).toBe('coincident');
    expect(reconciliationKey(record(a, 'normalRetirementStartDate'))).toBe(reconciliationKey(record(b, 'normalRetirementStartDate')));
  });
  it('buildReconciliationInput carries the key, value, status and operative text per field', () => {
    const out = runPipeline('Section 2.1 Normal Retirement Age is age 65.', OPTS);
    const input = buildReconciliationInput(out.records);
    const nra = input.find((x: any) => x.field === 'normalRetirementAgeService');
    expect(typeof nra.key).toBe('string');
    expect(nra.value).toBe('Age 65');
    expect(nra.status).toBe('present');
    expect(nra.operativeText).toContain('age 65');
  });
  it('stableStringify sorts keys, so key order never changes the key', () => {
    expect(stableStringify({ b: 1, a: 2 })).toBe('{"a":2,"b":1}');
    expect(stableStringify({ b: 1, a: 2 })).toBe(stableStringify({ a: 2, b: 1 }));
  });
});

describe('verifyCitations', () => {
  it('passes a present provision with document, section and quote', () => {
    const out = runPipeline('Section 2.1 Normal Retirement Age is age 65.', { ...OPTS, kind: 'text' });
    const v = verifyCitations(out.records, { kind: 'text' });
    expect(v.ok).toBe(true);
    expect(v.checked).toBeGreaterThan(0);
  });
  it('flags a missing page for a PDF, and accepts page null for pasted text', () => {
    const out = runPipeline('Section 2.1 Normal Retirement Age is age 65.', OPTS);
    const pdf = verifyCitations(out.records, { kind: 'pdf' });
    expect(pdf.ok).toBe(false);
    expect(pdf.issues[0].issues).toContain('page missing for PDF');
    const text = verifyCitations(out.records, { kind: 'text' });
    expect(text.ok).toBe(true);
  });
  it('flags a missing citation', () => {
    const v = verifyCitations([{ field: 'normalRetirementAgeService', status: 'present', citation: null }], { kind: 'text' });
    expect(v.ok).toBe(false);
    expect(v.issues[0].issues).toContain('citation missing');
  });
});

describe('normalizeField and extractConditions', () => {
  it('normalizeField returns null for a missing provision', () => {
    expect(normalizeField('averageCompensation', { status: 'missing', normalized: null })).toBeNull();
  });
  it('extractConditions merges the structured conditions with the operative-text clauses', () => {
    const out = runPipeline('Section 2.1 Normal Retirement Age means the later of age 65 or the fifth anniversary of participation in the Plan.', OPTS);
    const p = (out as any).records.find((r: any) => r.field === 'normalRetirementAgeService');
    expect(extractConditions(p)).toContain('later of age 65 or the fifth anniversary of participation in the Plan');
  });
});
