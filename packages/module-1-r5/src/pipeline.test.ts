// Tests for the structured extraction pipeline (pipeline.js, v0.8.0).
// Fictional snippets only — no real plan identity.
import { describe, it, expect } from 'vitest';
import nlp from 'compromise';
import './scrape.js';
import { runPipeline, normalizeField, extractConditions, verifyCitations, buildReconciliationInput, reconciliationKey, stableStringify, reconcileProvision, extractionFromRecord, reconcileAllProvisions, orderDocuments, resolveOrdering, hasDocumentedNaBasis, resolveNaBasis, identifyProvisions, buildRecord, normalizePdfPageMetadata, pdfPagesVerified } from './pipeline.js';
import { reconcileProvision as reconcileProvisionTs } from './review';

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
  it('exempts an explicit-absence reading (value None/N/A, no section) — no section, quote, or page exists to cite', () => {
    const v = verifyCitations(
      [{ field: 'otherService', status: 'present', value: 'None', citation: { document: 'D1', page: null, section: null, text: null } }],
      { kind: 'pdf' },
    );
    expect(v.ok).toBe(true);
    expect(v.issues).toEqual([]);
  });
  it('does NOT exempt a real value with no section (adoption date in the preamble still needs its section fixed by an edit)', () => {
    const v = verifyCitations(
      [{ field: 'adoptionDate', status: 'present', value: '2010-12-15', citation: { document: 'D1', page: null, section: null, text: 'Adoption Date: December 15, 2010.' } }],
      { kind: 'text' },
    );
    expect(v.ok).toBe(false);
    expect(v.issues[0].issues).toContain('section missing');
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

describe('reconcileProvision — plain-JS port (v0.9.0, P0-2)', () => {
  const DOC1 = 'Riverbend Manufacturing Pension Plan (full plan document)';
  const DOC2 = 'Amendment No. 1 — Freeze of Benefit Accruals';

  function ext(field: string, documentIndex: number, patch: any): any {
    return {
      field,
      documentIndex,
      status: 'present',
      value: 'Age 65; 5 yrs service',
      normalized: { operativeRule: 'Age 65; 5 yrs service', conditions: [] },
      conditions: [],
      operativeText: 'Normal retirement age 65 with 5 years of service.',
      groups: [],
      dates: null,
      exceptions: [],
      alternatives: [],
      citation: {
        document: [DOC1, DOC2][documentIndex],
        page: 3,
        section: '2.1',
        text: 'Normal retirement age 65 with 5 years of service.',
        imageViewerDocumentNumber: null,
        effectiveDate: '2011-01-01',
      },
      sourceText: 'Normal retirement age 65 with 5 years of service.',
      ...patch,
    };
  }

  // The port must agree with the TypeScript source of truth
  // (review.ts) on status, value, lifecycle, carry-forward trace and
  // citation. One deliberate difference: an evidenced N/A keeps its
  // evidence statement in `note` on the port (review.ts leaves it
  // null) so the final gate can check the basis from the answer alone.
  function core(answers: any[]) {
    return answers.map((a: any) => ({
      status: a.status,
      value: a.value,
      lifecycle: a.lifecycle,
      carriedForward: a.carriedForward || null,
      citation: a.citation,
    }));
  }

  it('matches review.ts: carry-forward, amended/superseded, bare-N/A downgrade, evidenced N/A, ambiguous isolation', () => {
    const cases: Array<[string, any[]]> = [
      ['carry-forward', [
        ext('accrualFactor', 0, { value: '1.5% per yr benefit svc', normalized: { operativeRule: '1.5% per yr benefit svc', conditions: [] } }),
        ext('accrualFactor', 1, { status: 'missing', value: null, normalized: null, operativeText: null, sourceText: null, citation: null }),
      ]],
      ['amended/superseded', [
        ext('accrualFactor', 0, { value: '1.5% per yr benefit svc', normalized: { operativeRule: '1.5% per yr benefit svc', conditions: [] } }),
        ext('accrualFactor', 1, { value: '2.0% per yr benefit svc', normalized: { operativeRule: '2.0% per yr benefit svc', conditions: [] } }),
        ext('accrualFactor', 1, { value: '2.0% per yr benefit svc', normalized: { operativeRule: '2.0% per yr benefit svc', conditions: [] } }),
      ]],
      ['bare N/A becomes missing', [
        ext('cashBalanceInitialBalance', 0, {
          status: 'notApplicable', value: 'N/A',
          normalized: { operativeRule: null, conditions: [] },
          operativeText: null, sourceText: null,
          citation: { document: DOC1, page: 1, section: '1', text: null, imageViewerDocumentNumber: null, effectiveDate: null },
        }),
      ]],
      ['evidenced N/A stands', [
        ext('cashBalanceInitialBalance', 0, {
          status: 'notApplicable', value: 'N/A',
          normalized: { operativeRule: null, conditions: [], affirmativeEvidence: 'No cash-balance formula in the §5 benefit-formula list.' },
          operativeText: null, sourceText: null,
        }),
      ]],
      ['ambiguous isolation', [
        ext('accrualFactor', 0, { value: '1.5% per yr benefit svc', normalized: { operativeRule: '1.5% per yr benefit svc', conditions: [] } }),
        ext('accrualFactor', 1, { status: 'ambiguous', value: '1.5% or 2.0%', alternatives: ['1.5% per yr benefit svc', '2.0% per yr benefit svc'] }),
        ext('accrualFactor', 2, { status: 'missing', value: null, normalized: null, operativeText: null, sourceText: null, citation: null }),
      ]],
      ['bare N/A against a governing rule is ignored', [
        ext('accrualFactor', 0, { value: '1.5% per yr benefit svc', normalized: { operativeRule: '1.5% per yr benefit svc', conditions: [] } }),
        ext('accrualFactor', 1, {
          status: 'notApplicable', value: 'N/A',
          normalized: { operativeRule: null, conditions: [] },
          operativeText: null, sourceText: null,
          citation: { document: DOC2, page: null, section: null, text: null, imageViewerDocumentNumber: null, effectiveDate: null },
        }),
      ]],
      // An unread document (no text extracted) is silent about
      // nothing: the governing rule is NOT carried forward into it.
      ['unread document never carries forward', [
        ext('accrualFactor', 0, { value: '1.5% per yr benefit svc', normalized: { operativeRule: '1.5% per yr benefit svc', conditions: [] } }),
        ext('accrualFactor', 1, { status: 'missing', value: null, normalized: null, operativeText: null, sourceText: null, citation: null, notRead: true }),
      ]],
    ];
    for (const [name, input] of cases) {
      const field = input[0].field;
      expect(core(reconcileProvision(field, input)), name).toEqual(core(reconcileProvisionTs(field, input)));
    }
  });

  it('evidenced N/A keeps its evidence statement in note (port-only, for the final gate)', () => {
    const out = reconcileProvision('cashBalanceInitialBalance', [
      ext('cashBalanceInitialBalance', 0, {
        status: 'notApplicable', value: 'N/A',
        normalized: { operativeRule: null, conditions: [], affirmativeEvidence: 'No cash-balance formula in §5.' },
        operativeText: null, sourceText: null,
      }),
    ]);
    expect(out[0].status).toBe('notApplicable');
    expect(out[0].note).toBe('No cash-balance formula in §5.');
    expect(hasDocumentedNaBasis(out[0])).toBe(true);
  });

  it('buildRecord carries naBasis through and never synthesizes evidence from the audit trail', () => {
    // No document type established: the scraper records the search
    // but marks it insufficient (documentTypeEstablished: false) and
    // sets no affirmative evidence. buildRecord must NOT fill that
    // gap from the audit line — a bare audit line is never a basis
    // (Worker 1's contract, scrape.js) — so the N/A downgrades to
    // missing on reconcile, and the gate sees the unestablished search.
    const out = runPipeline(
      'Section 2.1 Normal Retirement Age is age 65.',
      { ...OPTS, kind: 'text' },
    );
    const cb = record(out, 'cashBalanceInitialBalance');
    expect(cb.status).toBe('notApplicable');
    expect(cb.naBasis.kind).toBe('documentSearch');
    expect(cb.naBasis.documentTypeEstablished).toBe(false);
    expect(cb.normalized).toBeNull();
    expect(hasDocumentedNaBasis(cb)).toBe(false);
    const rec = reconcileProvision('cashBalanceInitialBalance', [extractionFromRecord(cb)]);
    expect(rec[0].status).toBe('missing');
  });

  it('buildRecord keeps an established N/A basis: full plan document, N/A stands', () => {
    const out = runPipeline(
      'Section 2.1 Normal Retirement Age is age 65.',
      { ...OPTS, kind: 'text', documentType: 'full plan document' },
    );
    const cb = record(out, 'cashBalanceInitialBalance');
    expect(cb.status).toBe('notApplicable');
    expect(cb.naBasis.kind).toBe('documentSearch');
    expect(cb.naBasis.documentTypeEstablished).toBe(true);
    expect(cb.normalized.affirmativeEvidence).toContain('no cash-balance provision');
    expect(hasDocumentedNaBasis(cb)).toBe(true);
    const rec = reconcileProvision('cashBalanceInitialBalance', [extractionFromRecord(cb)]);
    expect(rec[0].status).toBe('notApplicable');
    expect(rec[0].lifecycle).toBe('notApplicable');
    expect(rec[0].naBasis).toEqual(cb.naBasis);
    expect(hasDocumentedNaBasis(rec[0])).toBe(true);
  });
});

describe('reconcileAllProvisions — D1/D2 amendment case (v0.9.0, P0-2)', () => {
  const D1_TEXT =
    'Section 2.1 Normal Retirement Age means age 65.\n' +
    'Section 4.01 Normal Retirement. A Participant shall be eligible for a Normal Retirement Pension upon attaining age 65.\n' +
    'Section 5.01 Accrued Benefit. The Pension shall be equal to 1.5 percent of Average Monthly Compensation multiplied by years of Benefit Service, up to a maximum of 30 years.\n' +
    'Section 4.02 Early Retirement. A Participant who has attained age 55 and completed 10 years of Vesting Service shall be eligible for an Early Retirement Pension.';
  const D2_TEXT =
    'Amendment No. 1. Effective Date: January 1, 2015. Section 4.02 Early Retirement. A Participant who has attained age 57 and completed 10 years of Vesting Service shall be eligible for an Early Retirement Pension.';
  const COLUMNS = [
    { documentName: 'Riverbend Plan (full plan document)', effectiveDate: '2011-01-01' },
    { documentName: 'Amendment No. 1', effectiveDate: '2015-01-01' },
  ];

  function runCase() {
    const r1 = runPipeline(D1_TEXT, { documentName: COLUMNS[0].documentName, docIndex: 0, nlp, kind: 'text', effectiveDate: '2011-01-01' });
    const r2 = runPipeline(D2_TEXT, { documentName: COLUMNS[1].documentName, docIndex: 1, nlp, kind: 'text', effectiveDate: '2015-01-01' });
    const fields = ['normalRetirementAgeService', 'accruedBenefitFormula', 'earlyReducedAgeService', 'earlyUnreducedAgeService'];
    return reconcileAllProvisions(fields, [r1.records, r2.records], COLUMNS);
  }

  it('D2 retains the governing NRA and benefit formula, carried forward with their source', () => {
    const { provisions } = runCase();
    const nra = provisions.normalRetirementAgeService;
    expect(nra[0].status).toBe('present');
    expect(nra[0].value).toBe('Age 65');
    expect(nra[1].status).toBe('present');
    expect(nra[1].value).toBe('Age 65');
    expect(nra[1].lifecycle).toBe('unchanged');
    expect(nra[1].carriedForward).toEqual({ fromDocumentIndex: 0, fromDocument: COLUMNS[0].documentName, value: 'Age 65' });
    expect(nra[1].citation.document).toBe(COLUMNS[0].documentName);
    const f = provisions.accruedBenefitFormula;
    expect(f[0].value).toBe('1.5% × avg comp × benefit svc; max 30 yrs');
    expect(f[1].status).toBe('present');
    expect(f[1].value).toBe('1.5% × avg comp × benefit svc; max 30 yrs');
    expect(f[1].carriedForward.fromDocumentIndex).toBe(0);
    expect(f[1].citation.document).toBe(COLUMNS[0].documentName);
  });

  it('D2 shows the revised early retirement age, and D1 is superseded only for that provision', () => {
    const { provisions } = runCase();
    const e = provisions.earlyReducedAgeService;
    expect(e[0].value).toBe('Age 55; 10 yrs vesting svc');
    expect(e[0].lifecycle).toBe('superseded');
    expect(e[1].value).toBe('Age 57; 10 yrs vesting svc');
    expect(e[1].lifecycle).toBe('amended');
    expect(e[1].citation.document).toBe(COLUMNS[1].documentName);
  });

  it('an amendment silent about a provision never creates a false missing or N/A', () => {
    const { provisions, conflicts, summary } = runCase();
    expect(provisions.normalRetirementAgeService[1].status).not.toBe('missing');
    expect(provisions.normalRetirementAgeService[1].status).not.toBe('notApplicable');
    expect(provisions.accruedBenefitFormula[1].status).not.toBe('missing');
    expect(conflicts).toEqual([]);
    expect(summary.carriedForward).toBeGreaterThan(0);
    expect(summary.amended).toBe(1);
  });

  it('no ordering confirmation is needed when the documents arrive in effective-date order', () => {
    const { order } = runCase();
    expect(order.ordered).toEqual([0, 1]);
    expect(order.needsConfirmation).toBe(false);
  });

  it('a document with no records (not read — no text extracted) never carries forward', () => {
    const r1 = runPipeline(D1_TEXT, { documentName: COLUMNS[0].documentName, docIndex: 0, nlp, kind: 'text', effectiveDate: '2011-01-01' });
    const fields = ['normalRetirementAgeService', 'accruedBenefitFormula', 'earlyReducedAgeService', 'earlyUnreducedAgeService'];
    // D2 produced no records at all: an image-only PDF with no text
    // layer. Its column keeps missing answers — never guessed, never
    // carried forward from D1.
    const { provisions, summary } = reconcileAllProvisions(fields, [r1.records, []], COLUMNS);
    for (const field of fields) {
      expect(provisions[field][1].status).toBe('missing');
      expect(provisions[field][1].value).toBeNull();
      expect(provisions[field][1].carriedForward).toBeUndefined();
    }
    expect(summary.carriedForward).toBe(0);
  });
});

describe('reconcileAllProvisions — footnote-only documents (v0.11.0, P1 integration)', () => {
  const PLAN_TEXT =
    'Section 2.1 Normal Retirement Age means age 65.\n' +
    'Section 5.01 Accrued Benefit. The Pension shall be equal to 1.5 percent of Average Monthly Compensation multiplied by years of Benefit Service, up to a maximum of 30 years.';
  const MINOR_TEXT =
    'Amendment No. 2. Effective Date: June 1, 2018. Section 2.1 Normal Retirement Age means age 65. The name of the Plan is changed. No benefit provision is changed.';
  const COLUMNS = [
    { documentName: 'Riverbend Plan', effectiveDate: '2011-01-01' },
    { documentName: 'Minor Amend', effectiveDate: '2018-06-01' },
  ];
  function stubOrdering(ordered: number[], footnoteDocuments: any[], excluded: any[] = []) {
    const saved = (globalThis as any).R5Ordering;
    (globalThis as any).R5Ordering = {
      orderDocuments: () => ({ ordered, needsConfirmation: false, reasons: [], excluded, footnoteDocuments }),
    };
    return saved;
  }
  function restoreOrdering(saved: any) {
    if (saved === undefined) delete (globalThis as any).R5Ordering;
    else (globalThis as any).R5Ordering = saved;
  }

  it('a footnote document keeps its OWN stated provision (never pads as missing)', () => {
    const saved = stubOrdering([0], [{ index: 1, documentName: 'Minor Amend', reason: 'Minor amendment.' }]);
    try {
      const r1 = runPipeline(PLAN_TEXT, { documentName: COLUMNS[0].documentName, docIndex: 0, nlp, kind: 'text', effectiveDate: '2011-01-01' });
      const r2 = runPipeline(MINOR_TEXT, { documentName: COLUMNS[1].documentName, docIndex: 1, nlp, kind: 'text', effectiveDate: '2018-06-01' });
      const { provisions } = reconcileAllProvisions(['normalRetirementAgeService'], [r1.records, r2.records], COLUMNS);
      const nra = provisions.normalRetirementAgeService;
      expect(nra).toHaveLength(2);
      expect(nra[1].status).toBe('present');
      expect(nra[1].value).toBe('Age 65');
      expect(nra[1].citation.document).toBe('Minor Amend');
      expect(nra[1].carriedForward).toBeUndefined();
    } finally { restoreOrdering(saved); }
  });

  it('a footnote document silent about a provision reads missing — no carry-forward into it', () => {
    const saved = stubOrdering([0], [{ index: 1, documentName: 'Minor Amend', reason: 'Minor amendment.' }]);
    try {
      const r1 = runPipeline(PLAN_TEXT, { documentName: COLUMNS[0].documentName, docIndex: 0, nlp, kind: 'text', effectiveDate: '2011-01-01' });
      const r2 = runPipeline(MINOR_TEXT, { documentName: COLUMNS[1].documentName, docIndex: 1, nlp, kind: 'text', effectiveDate: '2018-06-01' });
      const { provisions } = reconcileAllProvisions(['accruedBenefitFormula'], [r1.records, r2.records], COLUMNS);
      const f = provisions.accruedBenefitFormula;
      expect(f).toHaveLength(2);
      expect(f[0].status).toBe('present');
      expect(f[1].status).toBe('missing');
      expect(f[1].carriedForward).toBeUndefined();
    } finally { restoreOrdering(saved); }
  });

  it('an excluded (non-footnote) document outside the order keeps a synthetic missing', () => {
    const saved = stubOrdering([0], [], [{ index: 1, documentName: 'SPD', reason: 'Non-governing.' }]);
    try {
      const r1 = runPipeline(PLAN_TEXT, { documentName: COLUMNS[0].documentName, docIndex: 0, nlp, kind: 'text', effectiveDate: '2011-01-01' });
      const { provisions } = reconcileAllProvisions(['normalRetirementAgeService'], [r1.records, []], COLUMNS);
      const nra = provisions.normalRetirementAgeService;
      expect(nra).toHaveLength(2);
      expect(nra[1].status).toBe('missing');
      expect(nra[1].value).toBeNull();
    } finally { restoreOrdering(saved); }
  });

  it('resolveOrdering forwards ordering opts (BPD/DOPT) to the ordering helper', () => {
    const saved = (globalThis as any).R5Ordering;
    let seen: any = null;
    try {
      (globalThis as any).R5Ordering = {
        orderDocuments: (_cols: any, opts: any) => { seen = opts; return { ordered: [0, 1], needsConfirmation: false, reasons: [], excluded: [], footnoteDocuments: [] }; },
      };
      resolveOrdering(COLUMNS, { bpd: '2020-01-01', dopt: '2025-06-30' });
      expect(seen).toEqual({ bpd: '2020-01-01', dopt: '2025-06-30' });
      // And reconcileAllProvisions threads orderingOpts through when
      // there is no confirmed order.
      const r1 = runPipeline(PLAN_TEXT, { documentName: COLUMNS[0].documentName, docIndex: 0, nlp, kind: 'text', effectiveDate: '2011-01-01' });
      const r2 = runPipeline(MINOR_TEXT, { documentName: COLUMNS[1].documentName, docIndex: 1, nlp, kind: 'text', effectiveDate: '2018-06-01' });
      seen = null;
      reconcileAllProvisions(['normalRetirementAgeService'], [r1.records, r2.records], COLUMNS, { orderingOpts: { bpd: '2020-01-01', dopt: '2025-06-30' } });
      expect(seen).toEqual({ bpd: '2020-01-01', dopt: '2025-06-30' });
    } finally {
      if (saved === undefined) delete (globalThis as any).R5Ordering;
      else (globalThis as any).R5Ordering = saved;
    }
  });
});

describe('orderDocuments — effective-date order (v0.9.0, P0-2)', () => {
  it('orders by effective date, oldest first, with no confirmation when already ordered', () => {
    const r = orderDocuments([
      { documentName: 'Plan', effectiveDate: '2011-01-01' },
      { documentName: 'Amendment', effectiveDate: '2015-01-01' },
    ]);
    expect(r.ordered).toEqual([0, 1]);
    expect(r.needsConfirmation).toBe(false);
    expect(r.reasons).toEqual([]);
  });
  it('reorders a later document filed first, and requires confirmation', () => {
    const r = orderDocuments([
      { documentName: 'Amendment', effectiveDate: '2015-01-01' },
      { documentName: 'Plan', effectiveDate: '2011-01-01' },
    ]);
    expect(r.ordered).toEqual([1, 0]);
    expect(r.needsConfirmation).toBe(true);
    expect(r.reasons.length).toBeGreaterThan(0);
  });
  it('a missing effective date requires confirmation and keeps input order (never sorted last)', () => {
    const r = orderDocuments([
      { documentName: 'Amendment', effectiveDate: null },
      { documentName: 'Plan', effectiveDate: '2011-01-01' },
    ]);
    // Coordinator decision (v0.9.0 integration, matching Worker 1):
    // undated documents keep input order — sorting them last would be
    // a silent sort of documents whose place is not established.
    expect(r.ordered).toEqual([0, 1]);
    expect(r.needsConfirmation).toBe(true);
    expect(r.reasons.join(' ')).toContain('no effective date');
    expect(r.excluded).toEqual([]);
    expect(r.footnoteDocuments).toEqual([]);
  });
  it('two documents sharing an effective date require confirmation', () => {
    const r = orderDocuments([
      { documentName: 'Plan', effectiveDate: '2011-01-01' },
      { documentName: 'Restatement', effectiveDate: '2011-01-01' },
    ]);
    expect(r.needsConfirmation).toBe(true);
    expect(r.reasons.join(' ')).toContain('share effective date');
  });
  it('resolveOrdering prefers Worker 1’s helper when present, and falls back when it fails', () => {
    const saved = (globalThis as any).R5Ordering;
    try {
      (globalThis as any).R5Ordering = {
        orderDocuments: () => ({ ordered: [1, 0], needsConfirmation: true, reasons: ['worker-1 order'],
          excluded: [{ index: 2, documentName: 'SPD', reason: 'Non-governing.' }],
          footnoteDocuments: [{ index: 3, documentName: 'Minor Amendment', reason: 'Minor amendment.' }] }),
      };
      const used = resolveOrdering([
        { documentName: 'Plan', effectiveDate: '2011-01-01' },
        { documentName: 'Amendment', effectiveDate: '2015-01-01' },
      ]);
      expect(used.ordered).toEqual([1, 0]);
      expect(used.reasons).toEqual(['worker-1 order']);
      // resolveOrdering passes excluded / footnoteDocuments through
      // instead of dropping them.
      expect(used.excluded).toEqual([{ index: 2, documentName: 'SPD', reason: 'Non-governing.' }]);
      expect(used.footnoteDocuments).toEqual([{ index: 3, documentName: 'Minor Amendment', reason: 'Minor amendment.' }]);
      (globalThis as any).R5Ordering = {
        orderDocuments: () => ({ ordered: [1, 0], needsConfirmation: true, reasons: ['no extras'] }),
      };
      const noExtras = resolveOrdering([
        { documentName: 'Plan', effectiveDate: '2011-01-01' },
        { documentName: 'Amendment', effectiveDate: '2015-01-01' },
      ]);
      expect(noExtras.excluded).toEqual([]);
      expect(noExtras.footnoteDocuments).toEqual([]);
      (globalThis as any).R5Ordering = {
        orderDocuments: () => { throw new Error('ordering unavailable'); },
      };
      const fellBack = resolveOrdering([
        { documentName: 'Plan', effectiveDate: '2011-01-01' },
        { documentName: 'Amendment', effectiveDate: '2015-01-01' },
      ]);
      expect(fellBack.ordered).toEqual([0, 1]);
      expect(fellBack.needsConfirmation).toBe(true);
      expect(fellBack.reasons.join(' ')).toContain('ordering helper failed');
      expect(fellBack.excluded).toEqual([]);
      expect(fellBack.footnoteDocuments).toEqual([]);
    } finally {
      if (saved === undefined) delete (globalThis as any).R5Ordering;
      else (globalThis as any).R5Ordering = saved;
    }
  });
});

describe('hasDocumentedNaBasis — N/A needs a documented basis (v0.9.0, P0-2)', () => {
  it('an evidenced N/A has a basis; a bare N/A does not', () => {
    expect(hasDocumentedNaBasis({ status: 'notApplicable', value: 'N/A', citation: null, note: 'No cash-balance formula in §5.', audit: [] })).toBe(true);
    expect(hasDocumentedNaBasis({ status: 'notApplicable', value: 'N/A', citation: null, note: null, audit: [] })).toBe(false);
    expect(hasDocumentedNaBasis({ status: 'notApplicable', value: 'N/A', citation: { document: 'D1', page: null, section: null, text: 'No such provision in this plan.', effectiveDate: null }, note: null, audit: [] })).toBe(true);
  });
  it('a bare audit line is never a documented basis (Worker 1’s contract)', () => {
    expect(hasDocumentedNaBasis({ status: 'notApplicable', value: 'N/A', citation: null, note: null, audit: ['D1: no provision'] })).toBe(false);
    expect(hasDocumentedNaBasis({ status: 'notApplicable', value: 'N/A', citation: null, note: null, audit: ['D1: reconciled'] })).toBe(false);
  });
  it('naBasis decides: explicit and established-search pass, unestablished search blocks', () => {
    const basis = (kind: string, established: boolean) => ({
      status: 'notApplicable', value: 'N/A', citation: null, note: null, audit: [],
      naBasis: { kind, text: 'No cash-balance provision (full-document search).', section: null, documentTypeEstablished: established },
    });
    expect(hasDocumentedNaBasis(basis('explicit', false))).toBe(true);
    expect(hasDocumentedNaBasis(basis('documentSearch', true))).toBe(true);
    expect(hasDocumentedNaBasis(basis('documentSearch', false))).toBe(false);
    // An unestablished search blocks even when the answer also carries
    // a note: naBasis with text is authoritative, not a fallback.
    expect(hasDocumentedNaBasis({ ...basis('documentSearch', false), note: 'Carried forward: no such provision.' })).toBe(false);
  });
  it('a carried-forward governing N/A keeps its basis through reconciliation', () => {
    const naBasis = { kind: 'documentSearch', text: 'No cash-balance provision (full-document search).', section: null, documentTypeEstablished: true };
    const out = reconcileProvision('cashBalanceInitialBalance', [
      { field: 'cashBalanceInitialBalance', documentIndex: 0, status: 'notApplicable', value: 'N/A', normalized: { operativeRule: null, conditions: [], affirmativeEvidence: 'No cash-balance provision (full-document search).' }, conditions: [], operativeText: null, sourceText: null, groups: [], dates: null, exceptions: [], alternatives: [], citation: { document: 'Plan', page: null, section: null, text: null, imageViewerDocumentNumber: null, effectiveDate: '2011-01-01' }, naBasis },
      { field: 'cashBalanceInitialBalance', documentIndex: 1, status: 'missing', value: null, normalized: null, conditions: [], operativeText: null, sourceText: null, groups: [], dates: null, exceptions: [], alternatives: [], citation: null, naBasis: null },
    ]);
    expect(out[1].status).toBe('notApplicable');
    expect(out[1].lifecycle).toBe('notApplicable');
    expect(out[1].naBasis).toEqual(naBasis);
    expect(hasDocumentedNaBasis(out[1])).toBe(true);
    expect(hasDocumentedNaBasis({ status: 'present', value: 'Age 65', citation: null, note: null, audit: [] })).toBe(false);
  });
  it('resolveNaBasis prefers Worker 1’s helper when present', () => {
    const saved = (globalThis as any).R5Ordering;
    try {
      (globalThis as any).R5Ordering = { hasDocumentedNaBasis: () => true };
      expect(resolveNaBasis({ status: 'notApplicable', value: 'N/A', citation: null, note: null, audit: [] })).toBe(true);
      (globalThis as any).R5Ordering = { hasDocumentedNaBasis: () => false };
      expect(resolveNaBasis({ status: 'notApplicable', value: 'N/A', citation: null, note: 'No cash-balance formula in §5.', audit: [] })).toBe(false);
    } finally {
      if (saved === undefined) delete (globalThis as any).R5Ordering;
      else (globalThis as any).R5Ordering = saved;
    }
  });
});

describe('PDF page metadata — verified pages reach the citation, unverified pages stay null (v0.11.0, P0)', () => {
  const NRA_TEXT = 'Section 3.01 Normal Retirement Age is age 65.';
  const TWO_PAGE_TEXT =
    'Section 2.1 Normal Retirement Age is age 65.\n\f\nSection 5.01 Normal Retirement Pension. The monthly Pension payable for life shall be equal to 1.5% of Average Monthly Compensation multiplied by Years of Service.';
  const VERIFIED_1PP = {
    firstTextPage: 1, pageNumbering: 'object', pageVerified: true,
    pageTexts: [{ page: 1, verified: true, text: NRA_TEXT }],
  };
  const SCAN = {
    firstTextPage: 1, pageNumbering: 'scan', pageVerified: false,
    pageTexts: [{ page: 1, verified: false, text: NRA_TEXT }],
  };
  const PDF_OPTS = { documentName: 'Fictional Plan.pdf', docIndex: 0, nlp, kind: 'pdf' };

  it('REGRESSION: a verified one-page PDF containing Section 3.01 cites page 1, not null', () => {
    const found = identifyProvisions(NRA_TEXT, { ...PDF_OPTS, pageMetadata: VERIFIED_1PP });
    const p = found.provisions.normalRetirementAgeService;
    expect(p.status).toBe('present');
    expect(p.value).toBe('Age 65');
    expect(p.citation.section).toBe('3.01');
    expect(p.citation.page).toBe(1);
    // The same citation through buildRecord and citation verification.
    const rec = buildRecord('normalRetirementAgeService', p, { docIndex: 0 });
    expect(rec.citation.page).toBe(1);
    expect(rec.citation.section).toBe('3.01');
    expect(verifyCitations([rec], { kind: 'pdf' }).ok).toBe(true);
  });

  it('a verified multi-page PDF counts from firstTextPage, not from 1', () => {
    const meta = {
      firstTextPage: 3, pageNumbering: 'object', pageVerified: true,
      pageTexts: [
        { page: 3, verified: true, text: 'Section 2.1 Normal Retirement Age is age 65.' },
        { page: 4, verified: true, text: 'Section 5.01 Normal Retirement Pension.' },
      ],
    };
    const found = identifyProvisions(TWO_PAGE_TEXT, { ...PDF_OPTS, pageMetadata: meta });
    expect(found.provisions.normalRetirementAgeService.citation.page).toBe(3);
    expect(found.provisions.accruedBenefitFormula.citation.page).toBe(4);
  });

  it('an unverified scan never yields a verified-looking page: page is null', () => {
    const found = identifyProvisions(NRA_TEXT, { ...PDF_OPTS, pageMetadata: SCAN });
    expect(found.provisions.normalRetirementAgeService.citation.page).toBeNull();
    const rec = buildRecord('normalRetirementAgeService', found.provisions.normalRetirementAgeService, { docIndex: 0 });
    expect(rec.citation.page).toBeNull();
    const v = verifyCitations([rec], { kind: 'pdf' });
    expect(v.ok).toBe(false);
    expect(v.issues[0].issues).toContain('page missing for PDF');
  });

  it('stream-order and unknown numbering also stay null — never an estimated page', () => {
    for (const numbering of ['stream-order', 'unknown']) {
      const found = identifyProvisions(TWO_PAGE_TEXT, {
        ...PDF_OPTS,
        pageMetadata: { firstTextPage: 1, pageNumbering: numbering, pageVerified: false, pageTexts: null },
      });
      expect(found.provisions.normalRetirementAgeService.citation.page).toBeNull();
      expect(found.provisions.accruedBenefitFormula.citation.page).toBeNull();
    }
  });

  it('no metadata at all fails closed: a PDF citation page is null', () => {
    const found = identifyProvisions(NRA_TEXT, PDF_OPTS);
    expect(found.provisions.normalRetirementAgeService.citation.page).toBeNull();
  });

  it('a flagged-verified scan is NOT trusted: numbering and flag must agree', () => {
    expect(pdfPagesVerified({ firstTextPage: 1, pageNumbering: 'scan', pageVerified: true, pageTexts: null })).toBe(false);
    expect(pdfPagesVerified({ firstTextPage: 1, pageNumbering: 'object', pageVerified: false, pageTexts: null })).toBe(false);
    expect(pdfPagesVerified({ firstTextPage: 1, pageNumbering: 'object', pageVerified: true, pageTexts: null })).toBe(true);
    expect(pdfPagesVerified(null)).toBe(false);
    expect(normalizePdfPageMetadata(null)).toBeNull();
    expect(normalizePdfPageMetadata({ firstTextPage: 0, pageNumbering: 'object', pageVerified: true, pageTexts: null }).firstTextPage).toBeNull();
    expect(normalizePdfPageMetadata({ firstTextPage: 2, pageNumbering: 'bogus', pageVerified: true, pageTexts: null }).pageNumbering).toBeNull();
  });

  it('non-PDF text has no pages even with metadata supplied', () => {
    const found = identifyProvisions(NRA_TEXT, { ...PDF_OPTS, kind: 'text', pageMetadata: VERIFIED_1PP });
    expect(found.provisions.normalRetirementAgeService.citation.page).toBeNull();
  });

  it('the verified page survives reconciliation, including a carried-forward amendment', () => {
    const d1 = runPipeline(NRA_TEXT, {
      documentName: 'Fictional Plan.pdf', docIndex: 0, nlp, kind: 'pdf',
      pageMetadata: VERIFIED_1PP, effectiveDate: '2011-01-01',
    });
    const d2 = runPipeline('Section 1.1 This amendment changes nothing about retirement age.', {
      documentName: 'Amendment.pdf', docIndex: 1, nlp, kind: 'text', effectiveDate: '2015-01-01',
    });
    const out = reconcileAllProvisions(
      ['normalRetirementAgeService'],
      [d1.records, d2.records],
      [
        { documentName: 'Fictional Plan.pdf', effectiveDate: '2011-01-01' },
        { documentName: 'Amendment.pdf', effectiveDate: '2015-01-01' },
      ],
    );
    const answers = out.provisions.normalRetirementAgeService;
    expect(answers).toHaveLength(2);
    expect(answers[0].citation.page).toBe(1);
    expect(answers[0].citation.section).toBe('3.01');
    // D2 is silent: the governing rule carries forward with D1's own citation — page 1 included.
    expect(answers[1].status).toBe('present');
    expect(answers[1].citation.page).toBe(1);
    expect(answers[1].citation.section).toBe('3.01');
    expect(answers[1].carriedForward.fromDocumentIndex).toBe(0);
  });
});
