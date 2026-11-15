// Regression tests for R5 v0.8.0 validation defects A–C (docs/REVIEW_VALIDATION.md).
// Synthetic data only (Riverbend demo + invented extractions).
import { describe, expect, it } from 'vitest';
import { DEMO_R5_JSON } from './demo';
import type { PerDocumentExtraction, ProvisionAnswer, R5Json } from './types';
import { normalizeR5Json, PROVISION_FIELDS } from './types';
import {
  approvePairExplicitly,
  applyAnswerEdit,
  bulkApproveAll,
  bulkApproveSafe,
  comparisonKey,
  hasAffirmativeAbsenceEvidence,
  isMateriallyUnresolved,
  pairKey,
  pairReadyForFinal,
  reconcileProvision,
  resetApprovalOnEdit,
  unresolvedReason,
} from './review';
import {
  checkRatesFreshness,
  citationIssues,
  citationVerificationRequired,
  dataHasRates,
  invalidateStaleRates,
  ratesInputsFor,
  validateCitations,
  validateR5Json,
  type RatesRecord,
} from './validate';
import {
  canPublishFinal,
  documentStatusOf,
  finalBlockers,
  publishFinal,
  reopenDraft,
} from './generate';
import { mergePartialR5Json, validatePartialAnswer } from './flexImport.js';

const DOC1 = 'Riverbend Manufacturing Pension Plan (full plan document)';
const DOC2 = 'Amendment No. 1 — Freeze of Benefit Accruals';
const DOC3 = 'Restatement of the Riverbend Manufacturing Pension Plan';

function fullCitation(document: string, page = 3, section = '2.1'): ProvisionAnswer['citation'] {
  return {
    document,
    page,
    section,
    imageViewerDocumentNumber: null,
    text: 'The plan provides this benefit as stated in this section.',
    effectiveDate: '2011-01-01',
  };
}

function present(
  value: string,
  document: string,
  extra: Partial<ProvisionAnswer> = {},
): ProvisionAnswer {
  return {
    status: 'present',
    value,
    citation: fullCitation(document),
    note: null,
    audit: ['D1 §2.1 p3'],
    ...extra,
  };
}

function ext(
  field: string,
  documentIndex: number,
  patch: Partial<PerDocumentExtraction>,
): PerDocumentExtraction {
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
      document: [DOC1, DOC2, DOC3][documentIndex],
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

/** Demo data with every present / ambiguous citation completed (supporting
 * text + effective date), so the citation gate can pass on it. */
function completeDemo(): R5Json {
  const d = JSON.parse(JSON.stringify(DEMO_R5_JSON)) as R5Json;
  for (const [field, answers] of Object.entries(d.provisions)) {
    answers.forEach((a, i) => {
      if ((a.status === 'present' || a.status === 'ambiguous') && a.citation) {
        a.citation = {
          ...a.citation,
          text: 'Synthetic provision text for ' + field + '.',
          effectiveDate: d.documentColumns[i]?.effectiveDate ?? '2011-01-01',
        };
      }
    });
  }
  return normalizeR5Json(d);
}

/** Decisions + sources that approve every pair of the completed demo:
 * bulk-safe for the well-cited present pairs, explicit for the rest. */
function approveDemo(data: R5Json) {
  const safe = bulkApproveSafe(PROVISION_FIELDS, data.provisions, {}, {}, data.documentColumns);
  let decisions = safe.decisions;
  let approvalSource = safe.approvalSource;
  for (const f of PROVISION_FIELDS) {
    (data.provisions[f] ?? []).forEach((a, i) => {
      if (a.status === 'notApplicable') return;
      if (decisions[pairKey(f, i)] !== 'approved') {
        const r = approvePairExplicitly(decisions, approvalSource, f, i);
        decisions = r.decisions;
        approvalSource = r.approvalSource;
      }
    });
  }
  return { decisions, approvalSource };
}

describe('defect A — carry-forward reconciliation (reconcileProvision)', () => {
  it('false N/A from silence: a bare N/A claim with no evidence becomes missing', () => {
    const out = reconcileProvision('cashBalanceInitialBalance', [
      ext('cashBalanceInitialBalance', 0, {
        status: 'notApplicable',
        value: 'N/A',
        normalized: { operativeRule: null, conditions: [] },
        operativeText: null,
        sourceText: null,
        citation: { document: DOC1, page: 1, section: '1', text: null, imageViewerDocumentNumber: null, effectiveDate: null },
      }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].status).toBe('missing');
    expect(out[0].lifecycle).toBe('missing');
    expect(out[0].value).toBeNull();
    expect(out[0].note).toContain('affirmative evidence');
  });

  it('evidenced N/A stands: the builder says what shows the absence', () => {
    const out = reconcileProvision('cashBalanceInitialBalance', [
      ext('cashBalanceInitialBalance', 0, {
        status: 'notApplicable',
        value: 'N/A',
        normalized: {
          operativeRule: null,
          conditions: [],
          affirmativeEvidence: 'No cash-balance formula in the §5 benefit-formula list.',
        },
        operativeText: null,
        sourceText: null,
      }),
    ]);
    expect(out[0].status).toBe('notApplicable');
    expect(out[0].lifecycle).toBe('notApplicable');
    expect(out[0].value).toBe('N/A');
  });

  it('carry-forward with trace: a silent amendment carries the governing rule', () => {
    const out = reconcileProvision('accrualFactor', [
      ext('accrualFactor', 0, {
        value: '1.5% per yr benefit svc',
        normalized: { operativeRule: '1.5% per yr benefit svc', conditions: [] },
      }),
      ext('accrualFactor', 1, { status: 'missing', value: null, normalized: null, operativeText: null, sourceText: null, citation: null }),
    ]);
    expect(out[0].lifecycle).toBe('unchanged');
    expect(out[1].status).toBe('present');
    expect(out[1].value).toBe('1.5% per yr benefit svc');
    expect(out[1].lifecycle).toBe('unchanged');
    expect(out[1].carriedForward).toEqual({ fromDocumentIndex: 0, fromDocument: DOC1, value: '1.5% per yr benefit svc' });
    // The trace points at the source document, not the silent amendment.
    expect(out[1].citation?.document).toBe(DOC1);
    expect(out[1].note).toContain('Carried forward');
  });

  it('amendment changes the rule: amended, and the earlier rule is superseded', () => {
    const out = reconcileProvision('accrualFactor', [
      ext('accrualFactor', 0, {
        value: '1.5% per yr benefit svc',
        normalized: { operativeRule: '1.5% per yr benefit svc', conditions: [] },
      }),
      ext('accrualFactor', 1, {
        value: '2.0% per yr benefit svc',
        normalized: { operativeRule: '2.0% per yr benefit svc', conditions: [] },
      }),
      ext('accrualFactor', 2, {
        value: '2.0% per yr benefit svc',
        normalized: { operativeRule: '2.0% per yr benefit svc', conditions: [] },
      }),
    ]);
    expect(out[0].lifecycle).toBe('superseded');
    expect(out[1].lifecycle).toBe('amended');
    expect(out[1].value).toBe('2.0% per yr benefit svc');
    expect(out[2].lifecycle).toBe('unchanged');
  });

  it('same rule in a later document is unchanged, not amended', () => {
    const out = reconcileProvision('normalRetirementAgeService', [
      ext('normalRetirementAgeService', 0, {}),
      ext('normalRetirementAgeService', 1, {}),
    ]);
    expect(out.map((a) => a.lifecycle)).toEqual(['unchanged', 'unchanged']);
  });

  it('conditions matter: same rule text with different conditions is amended', () => {
    const out = reconcileProvision('normalRetirementAgeService', [
      ext('normalRetirementAgeService', 0, {
        normalized: { operativeRule: 'Age 65', conditions: ['active employees'] },
      }),
      ext('normalRetirementAgeService', 1, {
        normalized: { operativeRule: 'Age 65', conditions: ['all participants'] },
      }),
    ]);
    expect(out[1].lifecycle).toBe('amended');
    expect(comparisonKey(ext('x', 0, { normalized: { operativeRule: 'Age 65', conditions: ['b', 'a'] } }))).toBe(
      comparisonKey(ext('x', 0, { normalized: { operativeRule: 'Age 65', conditions: ['a', 'b'] } })),
    );
  });

  it('evidenced N/A carries forward to a silent amendment; a later present value amends it', () => {
    const na = ext('cashBalanceInitialBalance', 0, {
      status: 'notApplicable',
      value: 'N/A',
      normalized: { operativeRule: null, conditions: [], affirmativeEvidence: 'No cash-balance formula in §5.' },
      operativeText: null,
      sourceText: null,
    });
    const out = reconcileProvision('cashBalanceInitialBalance', [
      na,
      ext('cashBalanceInitialBalance', 1, { status: 'missing', value: null, normalized: null, operativeText: null, sourceText: null, citation: null }),
    ]);
    expect(out[1].status).toBe('notApplicable');
    expect(out[1].lifecycle).toBe('notApplicable');
    expect(out[1].carriedForward?.fromDocumentIndex).toBe(0);

    const added = reconcileProvision('cashBalanceInitialBalance', [
      na,
      ext('cashBalanceInitialBalance', 1, {
        value: 'Opening balance $1,000',
        normalized: { operativeRule: 'Opening balance $1,000', conditions: [] },
      }),
    ]);
    expect(added[0].lifecycle).toBe('superseded');
    expect(added[1].lifecycle).toBe('amended');
  });

  it('ambiguous stays ambiguous and does not change the governing rule', () => {
    const out = reconcileProvision('accrualFactor', [
      ext('accrualFactor', 0, {
        value: '1.5% per yr benefit svc',
        normalized: { operativeRule: '1.5% per yr benefit svc', conditions: [] },
      }),
      ext('accrualFactor', 1, {
        status: 'ambiguous',
        value: '1.5% or 2.0%',
        alternatives: ['1.5% per yr benefit svc', '2.0% per yr benefit svc'],
      }),
      ext('accrualFactor', 2, { status: 'missing', value: null, normalized: null, operativeText: null, sourceText: null, citation: null }),
    ]);
    expect(out[1].status).toBe('ambiguous');
    expect(out[1].lifecycle).toBe('missing');
    // The silent D3 still carries the D1 rule, not the ambiguous D2 value.
    expect(out[2].value).toBe('1.5% per yr benefit svc');
    expect(out[2].carriedForward?.fromDocumentIndex).toBe(0);
  });

  it('a bare N/A claim against a governing rule is ignored and the rule carries forward', () => {
    const out = reconcileProvision('accrualFactor', [
      ext('accrualFactor', 0, {
        value: '1.5% per yr benefit svc',
        normalized: { operativeRule: '1.5% per yr benefit svc', conditions: [] },
      }),
      ext('accrualFactor', 1, {
        status: 'notApplicable',
        value: 'N/A',
        normalized: { operativeRule: null, conditions: [] },
        operativeText: null,
        sourceText: null,
        citation: { document: DOC2, page: null, section: null, text: null, imageViewerDocumentNumber: null, effectiveDate: null },
      }),
    ]);
    expect(out[1].status).toBe('present');
    expect(out[1].value).toBe('1.5% per yr benefit svc');
    expect(out[1].carriedForward?.fromDocumentIndex).toBe(0);
  });

  it('hasAffirmativeAbsenceEvidence: quoted supporting text counts, silence does not', () => {
    expect(
      hasAffirmativeAbsenceEvidence(
        ext('x', 0, { status: 'notApplicable', value: 'N/A', operativeText: 'The §5 list has no cash-balance formula.' }),
      ),
    ).toBe(true);
    expect(
      hasAffirmativeAbsenceEvidence(
        ext('x', 0, { status: 'notApplicable', value: 'N/A', operativeText: null, sourceText: null, citation: { document: DOC1, page: null, section: null, text: null, imageViewerDocumentNumber: null, effectiveDate: null } }),
      ),
    ).toBe(false);
  });
});

describe('defect B — citation enforcement', () => {
  it('a complete citation has no issues (column effective date covers applicability)', () => {
    const a = present('Age 65', DOC1);
    expect(citationIssues(a, DEMO_R5_JSON.documentColumns[0])).toEqual([]);
    // Without a citation effective date, the document column's date covers it.
    const noEff = present('Age 65', DOC1, {
      citation: { document: DOC1, page: 3, section: '2.1', imageViewerDocumentNumber: null, text: 'Text.' },
    });
    expect(citationIssues(noEff, DEMO_R5_JSON.documentColumns[0])).toEqual([]);
  });

  it('citationIssues flags each missing element, never invents a page', () => {
    const a = present('Age 65', DOC1, {
      citation: { document: DOC1, page: null, section: null, imageViewerDocumentNumber: null, text: null, effectiveDate: null },
    });
    const codes = citationIssues(a, { ...DEMO_R5_JSON.documentColumns[0], effectiveDate: null }).map((i) => i.code);
    expect(codes).toContain('citation-section-missing');
    expect(codes).toContain('citation-page-unknown');
    expect(codes).toContain('citation-text-missing');
    expect(codes).toContain('citation-effective-date-unknown');
    expect(citationIssues(a, DEMO_R5_JSON.documentColumns[0]).find((i) => i.code === 'citation-page-unknown')?.message).toContain(
      'verification required',
    );
  });

  it('citation verification required: unknown page blocks; a verified citation clears it', () => {
    const a = present('Age 65', DOC1, {
      citation: {
        document: DOC1, page: null, section: '2.1', imageViewerDocumentNumber: null,
        text: 'Text.', effectiveDate: '2011-01-01',
      },
    });
    expect(citationVerificationRequired(a)).toBe(true);
    expect(citationIssues(a, DEMO_R5_JSON.documentColumns[0]).map((i) => i.code)).toContain('citation-page-unknown');
    const verified = { ...a, citationVerified: true };
    expect(citationVerificationRequired(verified)).toBe(false);
    expect(citationIssues(verified, DEMO_R5_JSON.documentColumns[0])).toEqual([]);
    // Verification does NOT clear a missing section or text.
    const bad = present('Age 65', DOC1, {
      citation: { document: DOC1, page: null, section: null, imageViewerDocumentNumber: null, text: null, effectiveDate: '2011-01-01' },
      citationVerified: true,
    });
    expect(citationIssues(bad, DEMO_R5_JSON.documentColumns[0]).map((i) => i.code)).toEqual(
      expect.arrayContaining(['citation-section-missing', 'citation-text-missing']),
    );
  });

  it('explicit absence needs no section, text, or page — but still needs document and date (v0.9.0, P0-2)', () => {
    // A present 'None' with no section is document-level negative
    // evidence: there is no section, quote, or page to cite.
    const absence = present('None', DOC1, {
      citation: { document: DOC1, page: null, section: null, imageViewerDocumentNumber: null, text: null, effectiveDate: '2011-01-01' },
    });
    expect(citationIssues(absence, DEMO_R5_JSON.documentColumns[0])).toEqual([]);
    // The document check still applies.
    const noDoc = present('None', DOC1, {
      citation: { document: null, page: null, section: null, imageViewerDocumentNumber: null, text: null, effectiveDate: '2011-01-01' },
    });
    expect(citationIssues(noDoc, DEMO_R5_JSON.documentColumns[0]).map((i) => i.code)).toContain('citation-document-missing');
    // The effective-date check still applies.
    const absenceNoDate = present('None', DOC1, {
      citation: { document: DOC1, page: null, section: null, imageViewerDocumentNumber: null, text: null, effectiveDate: null },
    });
    expect(citationIssues(absenceNoDate, { ...DEMO_R5_JSON.documentColumns[0], effectiveDate: null }).map((i) => i.code)).toContain(
      'citation-effective-date-unknown',
    );
    // A REAL value with no section is still blocked.
    const real = present('Age 65', DOC1, {
      citation: { document: DOC1, page: 3, section: null, imageViewerDocumentNumber: null, text: 'Text.', effectiveDate: '2011-01-01' },
    });
    expect(citationIssues(real, DEMO_R5_JSON.documentColumns[0]).map((i) => i.code)).toContain('citation-section-missing');
    // 'None' WITH a section is not an absence: section present, text
    // missing is still flagged.
    const withSection = present('None', DOC1, {
      citation: { document: DOC1, page: 3, section: '2.1', imageViewerDocumentNumber: null, text: null, effectiveDate: '2011-01-01' },
    });
    expect(citationIssues(withSection, DEMO_R5_JSON.documentColumns[0]).map((i) => i.code)).toContain('citation-text-missing');
  });

  it('validateCitations lists the bad pairs in the demo', () => {
    // The raw demo has no supporting text on any present citation.
    const found = validateCitations(DEMO_R5_JSON);
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((e) => e.issues.some((i) => i.code === 'citation-text-missing'))).toBe(true);
    expect(validateCitations(completeDemo())).toEqual([]);
  });

  it('partial merge refuses a bare N/A without evidence, accepts one with a note', () => {
    expect(
      validatePartialAnswer({ status: 'notApplicable', value: 'N/A', citation: null, note: null, audit: [] }, 'w').join(' '),
    ).toContain('affirmative evidence');
    expect(
      validatePartialAnswer(
        { status: 'notApplicable', value: 'N/A', citation: null, note: 'No cash-balance formula in §5.', audit: [] },
        'w',
      ),
    ).toEqual([]);
  });

  it('partial merge reports filled answers with an unknown page as verification-needed', () => {
    const state = JSON.parse(JSON.stringify(DEMO_R5_JSON)) as R5Json;
    state.provisions.groupsCovered[0] = { status: 'missing', value: null, citation: null, note: null, audit: [] };
    const payload = {
      documentColumns: JSON.parse(JSON.stringify(state.documentColumns)),
      provisions: {
        groupsCovered: [
          {
            status: 'present',
            value: 'Hourly employees',
            citation: { document: DOC1, page: null, section: '2.1', imageViewerDocumentNumber: null },
            note: null,
            audit: ['D1 §2.1'],
          },
        ],
      },
    };
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(true);
    expect(r.verificationNeeded).toEqual([
      { field: 'groupsCovered', docIndex: 0, reason: 'citation page unknown — verification required before final approval' },
    ]);
    expect(r.report.join(' ')).toContain('Citation verification required');
  });
});

describe('defect C — safe approval controls', () => {
  const fields = ['a', 'b', 'c', 'd', 'e'];
  const provisions = {
    a: [present('x', DOC1)],
    b: [{ status: 'notApplicable', value: 'N/A' }],
    c: [{ status: 'ambiguous', value: 'y', note: 'two readings', citation: fullCitation(DOC1) }],
    d: [{ status: 'missing', value: null }],
    e: [present('z', DOC1, { citation: { document: DOC1, page: null, section: '2.1', imageViewerDocumentNumber: null, text: 'Text.', effectiveDate: '2011-01-01' } })],
  } as unknown as Record<string, ProvisionAnswer[]>;

  it('"Approve all" (safe) approves only well-cited present pairs; the rest are skipped with reasons', () => {
    const r = bulkApproveSafe(fields, provisions, {}, {}, DEMO_R5_JSON.documentColumns);
    expect(r.approved).toEqual(['a:0']);
    expect(r.decisions).toEqual({ 'a:0': 'approved' });
    expect(r.approvalSource).toEqual({ 'a:0': 'bulk' });
    expect(r.skipped.map((s) => s.key)).toEqual(['c:0', 'd:0', 'e:0']);
    expect(r.skipped.find((s) => s.key === 'c:0')?.reason).toContain('ambiguous');
    expect(r.skipped.find((s) => s.key === 'd:0')?.reason).toContain('missing');
    expect(r.skipped.find((s) => s.key === 'e:0')?.reason).toContain('verification required');
    // N/A needs no decision and is not skipped either.
    expect(r.skipped.find((s) => s.key === 'b:0')).toBeUndefined();
    expect(r.decisions['b:0']).toBeUndefined();
  });

  it('bulkApproveSafe does not mutate its inputs and keeps existing approvals', () => {
    const before = { 'a:0': 'rejected' } as never;
    const beforeSource = {};
    const r = bulkApproveSafe(fields, provisions, before, beforeSource, DEMO_R5_JSON.documentColumns);
    expect(before).toEqual({ 'a:0': 'rejected' });
    expect(r.decisions['a:0']).toBe('rejected'); // the reviewer's reject is kept, not overwritten
  });

  it('explicit per-item approval clears a missing pair for final; bulk approval does not', () => {
    const missing = { status: 'missing', value: null } as ProvisionAnswer;
    expect(pairReadyForFinal(missing, 'approved', 'bulk')).toBe(false);
    expect(pairReadyForFinal(missing, 'approved', undefined)).toBe(false);
    expect(pairReadyForFinal(missing, 'approved', 'explicit')).toBe(true);
    expect(isMateriallyUnresolved(missing)).toBe(true);
    expect(unresolvedReason(missing)).toContain('missing');
  });

  it('editing a value or its evidence resets its approval to pending', () => {
    const decisions = { 'a:0': 'approved' } as never;
    const source = { 'a:0': 'explicit' } as never;
    const r = resetApprovalOnEdit(decisions, source, 'a', 0);
    expect(r.decisions['a:0']).toBe('pending');
    expect(r.approvalSource['a:0']).toBeUndefined();
    expect(decisions['a:0']).toBe('approved'); // input untouched
  });

  it('applyAnswerEdit replaces the answer, resets approval, and re-opens to draft', () => {
    const data = { ...completeDemo(), documentStatus: 'final' as const };
    const decisions = { 'accrualFactor:1': 'approved' } as never;
    const source = { 'accrualFactor:1': 'explicit' } as never;
    const edited = present('2.5% per yr benefit svc', DOC2);
    const r = applyAnswerEdit(data, decisions, source, 'accrualFactor', 1, edited);
    expect(r.data.provisions.accrualFactor[1].value).toBe('2.5% per yr benefit svc');
    expect(r.decisions['accrualFactor:1']).toBe('pending');
    expect(r.approvalSource['accrualFactor:1']).toBeUndefined();
    expect(r.data.documentStatus).toBe('draft');
    expect(data.documentStatus).toBe('final'); // input untouched
    // Adoption-date write-through: one authoritative date per document.
    const r2 = applyAnswerEdit(data, {}, {}, 'adoptionDate', 0, present('2011-02-01', DOC1));
    expect(r2.data.documentColumns[0].adoptionDate).toBe('2011-02-01');
    const r3 = applyAnswerEdit(data, {}, {}, 'adoptionDate', 0, present('not a date', DOC1));
    expect(r3.data.documentColumns[0].adoptionDate).toBe(data.documentColumns[0].adoptionDate);
  });

  it('draft vs final: an unreviewed draft cannot publish final; a fully reviewed one can', () => {
    const data = completeDemo();
    expect(documentStatusOf(data)).toBe('draft'); // absent means draft
    const blocked = publishFinal(data, {}, {});
    expect(blocked.ok).toBe(false);
    expect(blocked.blockers.length).toBeGreaterThan(0);
    expect(blocked.data.documentStatus).not.toBe('final');

    const { decisions, approvalSource } = approveDemo(data);
    expect(canPublishFinal(data, decisions, { approvalSource })).toBe(true);
    const published = publishFinal(data, decisions, { approvalSource });
    expect(published.ok).toBe(true);
    expect(published.blockers).toEqual([]);
    expect(published.data.documentStatus).toBe('final');
    expect(reopenDraft(published.data).documentStatus).toBe('draft');
  });

  it('final gate blocks on a page-unknown citation, and verification clears it', () => {
    const data = completeDemo();
    const { decisions, approvalSource } = approveDemo(data);
    data.provisions.groupsCovered[0] = present('Hourly employees', DOC1, {
      citation: { document: DOC1, page: null, section: '2.1', imageViewerDocumentNumber: null, text: 'Text.', effectiveDate: '2011-01-01' },
    });
    const blocked = finalBlockers(data, decisions, { approvalSource });
    expect(blocked.find((b) => b.key === 'groupsCovered:0')?.reason).toContain('verification required');
    expect(canPublishFinal(data, decisions, { approvalSource })).toBe(false);
    // The reviewer checks the document and marks the citation verified.
    data.provisions.groupsCovered[0] = { ...data.provisions.groupsCovered[0], citationVerified: true };
    expect(canPublishFinal(data, decisions, { approvalSource })).toBe(true);
  });

  it('final gate blocks a missing pair approved only by the legacy bulk path', () => {
    const data = completeDemo();
    data.provisions.groupsCovered[1] = { status: 'missing', value: null, citation: null, note: null, audit: [] };
    // Legacy bulk approve approves the missing pair in one click...
    const legacy = bulkApproveAll(PROVISION_FIELDS, data.provisions, {});
    expect(legacy['groupsCovered:1']).toBe('approved');
    // ...but the final gate still blocks it: no explicit per-item review.
    const blocked = finalBlockers(data, legacy, {});
    expect(blocked.find((b) => b.key === 'groupsCovered:1')).toBeDefined();
    expect(canPublishFinal(data, legacy, {})).toBe(false);
  });

  it('final gate blocks an unsupported N/A; a documented basis clears it (v0.9.0, P0-2)', () => {
    const data = completeDemo();
    const { decisions, approvalSource } = approveDemo(data);
    // The demo's N/A answers carry a document-search basis, so the
    // fully reviewed demo publishes final.
    expect(canPublishFinal(data, decisions, { approvalSource })).toBe(true);
    // Strip the basis from one N/A pair: bare audit line only.
    const field = 'cashBalanceInitialBalance';
    data.provisions[field][0] = { status: 'notApplicable', value: 'N/A', citation: null, note: null, audit: ['D1: no provision'] };
    expect(pairReadyForFinal(data.provisions[field][0], 'approved', 'explicit', DEMO_R5_JSON.documentColumns[0])).toBe(false);
    const blocked = finalBlockers(data, decisions, { approvalSource });
    expect(blocked.find((b) => b.key === `${field}:0`)?.reason).toContain('no documented basis');
    expect(canPublishFinal(data, decisions, { approvalSource })).toBe(false);
    // An explicit basis clears it; an unestablished document search
    // does not.
    data.provisions[field][0] = {
      ...data.provisions[field][0],
      naBasis: { kind: 'explicit', text: 'The Plan is not a Cash Balance Plan.', section: '5.1', documentTypeEstablished: true },
    };
    expect(pairReadyForFinal(data.provisions[field][0], 'approved', 'explicit', DEMO_R5_JSON.documentColumns[0])).toBe(true);
    data.provisions[field][0] = {
      ...data.provisions[field][0],
      naBasis: { kind: 'documentSearch', text: 'D1: no provision — none found', section: null, documentTypeEstablished: false },
    };
    expect(pairReadyForFinal(data.provisions[field][0], 'approved', 'explicit', DEMO_R5_JSON.documentColumns[0])).toBe(false);
    // A rejected N/A is never ready, basis or not.
    expect(pairReadyForFinal(data.provisions[field][0], 'rejected', 'explicit', DEMO_R5_JSON.documentColumns[0])).toBe(false);
  });
});

describe('defect C — stale imported rates', () => {
  function ratesData(): { data: R5Json; record: RatesRecord } {
    const data = completeDemo();
    data.coverPage.pbgcLumpSumImmediateRate = 0.69;
    data.coverPage.rateProvenance = [
      { function: 'PPALSRATE', inputs: 'lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=1', appliesTo: 'lumpSumSegments' },
    ];
    const record: RatesRecord = { inputs: ratesInputsFor(data, '4041(c)'), readAt: '2026-11-15T00:00:00.000Z', source: 'file' };
    return { data, record };
  }

  it('rates are fresh when no input changed, stale when DOPT changes', () => {
    const { data, record } = ratesData();
    expect(checkRatesFreshness(data, record, '4041(c)').fresh).toBe(true);
    const changed = { ...data, coverPage: { ...data.coverPage, dopt: '2025-07-31' } };
    const check = checkRatesFreshness(changed, record, '4041(c)');
    expect(check.fresh).toBe(false);
    expect(check.changedInputs).toContain('DOPT');
  });

  it('a changed plan anniversary or termination type also stales the rates', () => {
    const { data, record } = ratesData();
    const ann = { ...data, provisions: { ...data.provisions, planAnniversary: [present('February 1', DOC1)] } };
    expect(checkRatesFreshness(ann, record, '4041(c)').changedInputs).toContain('plan anniversary');
    expect(checkRatesFreshness(data, record, '4042').changedInputs).toContain('termination type');
  });

  it('invalidateStaleRates clears the rates and re-opens to draft; fresh rates stay', () => {
    const { data, record } = ratesData();
    const fresh = invalidateStaleRates({ ...data, documentStatus: 'final' as const }, record, '4041(c)');
    expect(fresh.stale).toBe(false);
    expect(fresh.data.coverPage.pbgcLumpSumImmediateRate).toBe(0.69);
    expect(fresh.data.documentStatus).toBe('final');
    const changed = { ...data, coverPage: { ...data.coverPage, dopt: '2025-07-31' } };
    const stale = invalidateStaleRates({ ...changed, documentStatus: 'final' as const }, record, '4041(c)');
    expect(stale.stale).toBe(true);
    expect(stale.changedInputs).toContain('DOPT');
    expect(stale.data.coverPage.pbgcLumpSumImmediateRate).toBeNull();
    expect(stale.data.coverPage.rateProvenance).toBeNull();
    expect(stale.data.documentStatus).toBe('draft');
    // No rates at all: nothing to invalidate.
    expect(invalidateStaleRates(completeDemo(), null).stale).toBe(false);
    expect(dataHasRates(completeDemo())).toBe(false);
    expect(dataHasRates(data)).toBe(true);
  });

  it('final gate blocks stale rates, and rates with no record at all', () => {
    const { data, record } = ratesData();
    const { decisions, approvalSource } = approveDemo(data);
    expect(canPublishFinal(data, decisions, { approvalSource, ratesRecord: record, terminationType: '4041(c)' })).toBe(true);
    const changed = { ...data, coverPage: { ...data.coverPage, dopt: '2025-07-31' } };
    const blocked = finalBlockers(changed, decisions, { approvalSource, ratesRecord: record, terminationType: '4041(c)' });
    expect(blocked.find((b) => b.key === 'rates')?.reason).toContain('stale');
    const noRecord = finalBlockers(data, decisions, { approvalSource });
    expect(noRecord.find((b) => b.key === 'rates')?.reason).toContain('not recorded');
  });
});

describe('schema v1.4.0 — backward compatibility', () => {
  it('v1.3.0 demo still validates; new fields validate; unknown lifecycle is rejected', () => {
    expect(validateR5Json(DEMO_R5_JSON).valid).toBe(true);
    const withNew = completeDemo();
    withNew.documentStatus = 'final';
    withNew.provisions.accrualFactor[1] = {
      ...withNew.provisions.accrualFactor[1],
      lifecycle: 'amended',
      carriedForward: null,
      citationVerified: true,
    };
    withNew.provisions.accrualFactor[2] = {
      ...withNew.provisions.accrualFactor[2],
      lifecycle: 'unchanged',
      carriedForward: { fromDocumentIndex: 1, fromDocument: DOC2, value: '2.0% per yr benefit svc' },
    };
    expect(validateR5Json(withNew).valid).toBe(true);
    const bad = JSON.parse(JSON.stringify(withNew)) as R5Json;
    (bad.provisions.accrualFactor[1] as ProvisionAnswer).lifecycle = 'changed' as never;
    expect(validateR5Json(bad).valid).toBe(false);
    const badStatus = JSON.parse(JSON.stringify(withNew)) as R5Json;
    (badStatus as Record<string, unknown>).documentStatus = 'published';
    expect(validateR5Json(badStatus).valid).toBe(false);
  });

  it('normalize keeps v1.3.0 data unchanged (no dates key invented)', () => {
    const norm = normalizeR5Json(JSON.parse(JSON.stringify(DEMO_R5_JSON)));
    expect(norm.documentColumns[0].dates).toBeUndefined();
    expect(norm.documentStatus).toBeUndefined();
    expect(norm.provisions.accrualFactor[1].value).toBe('2.0% per yr benefit svc');
  });
});
