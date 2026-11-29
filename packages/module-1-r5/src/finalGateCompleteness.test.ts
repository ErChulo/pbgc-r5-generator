// Failing-regression tests for D1 (v0.11.4): the final gate must examine
// every (provision field, document column) pair — 61 fields x N columns —
// derived from documentColumns, never from the stored answers array.
// Synthetic data only. Shared fixture: 5 document columns D1–D5.
import { describe, expect, it } from 'vitest';
import type { ProvisionAnswer, R5Json } from './types';
import { normalizeR5Json, PROVISION_FIELDS } from './types';
import { DEMO_R5_JSON } from './demo';
import { parseAndValidateR5Json, validateR5Json } from './validate';
import { bulkApproveSafe, pairKey, remainingPairs } from './review';
import type { ReviewDecision, ApprovalSource } from './review';
import { canPublishFinal, finalBlockers, publishFinal } from './generate';

const COLUMNS = [1, 2, 3, 4, 5].map((n) => ({
  documentName: `Doc ${n}`,
  documentType: 'full plan document',
  effectiveDate: '2011-01-01',
  adoptionDate: '2010-12-15',
  phaseInPercent: null,
  phaseInAmount: null,
  phaseInNote: null,
  imageViewerDocumentNumbers: [],
  readComplete: true,
}));

function presentAnswer(docIndex: number, field: string): ProvisionAnswer {
  return {
    status: 'present',
    value: `Value for ${field}`,
    citation: {
      document: `Doc ${docIndex + 1}`,
      page: 1,
      section: '1.1',
      imageViewerDocumentNumber: null,
      text: 'supporting text',
      effectiveDate: '2011-01-01',
    },
    note: null,
    audit: [`D${docIndex + 1} §1.1 p1`],
  };
}

/** A complete 5-document case: every field present x 5, fully cited. */
function fiveDocCase(): R5Json {
  const d = JSON.parse(JSON.stringify(DEMO_R5_JSON)) as R5Json;
  d.documentColumns = JSON.parse(JSON.stringify(COLUMNS));
  d.planMetadata.sparr = null;
  d.coverPage.rateProvenance = null;
  d.coverPage.pbgcLumpSumImmediateRate = null;
  d.coverPage.pbgcLumpSumDeferralRate = null;
  d.coverPage.pbgcAnnuityRate = null;
  d.coverPage.pbgcLumpSumSegments = null;
  d.coverPage.pbgcAnnuitySchedule = null;
  const provisions: Record<string, ProvisionAnswer[]> = {};
  for (const field of PROVISION_FIELDS) {
    provisions[field] = [0, 1, 2, 3, 4].map((i) => presentAnswer(i, field));
  }
  d.provisions = provisions;
  return d;
}

/** Decisions + sources approving every pair explicitly. */
function approveAll(data: R5Json): {
  decisions: Record<string, ReviewDecision>;
  approvalSource: Record<string, ApprovalSource>;
} {
  const decisions: Record<string, ReviewDecision> = {};
  const approvalSource: Record<string, ApprovalSource> = {};
  for (const field of PROVISION_FIELDS) {
    for (let i = 0; i < 5; i++) {
      decisions[pairKey(field, i)] = 'approved';
      approvalSource[pairKey(field, i)] = 'explicit';
    }
  }
  return { decisions, approvalSource };
}

describe('D1 — final gate examines the document grid (v0.11.4)', () => {
  it('T1 — strict JSON rejects a short array', () => {
    const data = fiveDocCase();
    data.provisions.accrualFactor = [presentAnswer(0, 'accrualFactor')];
    const result = validateR5Json(data);
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toContain('provisions.accrualFactor');
    expect(result.errors.join(' ')).toContain('(5)');
    expect(result.errors.join(' ')).toContain('got 1');
    expect(parseAndValidateR5Json(JSON.stringify(data)).data).toBeNull();
  });

  it('T2 — strict JSON rejects a long array', () => {
    const data = fiveDocCase();
    data.provisions.accrualFactor = [0, 1, 2, 3, 4, 5, 6].map((i) =>
      presentAnswer(i % 5, 'accrualFactor'),
    );
    const result = validateR5Json(data);
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toContain('provisions.accrualFactor');
    expect(result.errors.join(' ')).toContain('(5)');
    expect(result.errors.join(' ')).toContain('got 7');
    expect(parseAndValidateR5Json(JSON.stringify(data)).data).toBeNull();
  });

  it('T3a — legacy single answer is placed by citation in TS and HTML alike', () => {
    const data = fiveDocCase();
    const single: ProvisionAnswer = {
      status: 'present',
      value: 'Value for accrualFactor',
      citation: {
        document: 'Doc 5',
        page: 1,
        section: '1.1',
        imageViewerDocumentNumber: null,
        text: 'supporting text',
        effectiveDate: '2011-01-01',
      },
      note: null,
      audit: [],
    };
    data.provisions.accrualFactor = single as unknown as ProvisionAnswer[];
    expect(validateR5Json(data).valid).toBe(true);
    const norm = normalizeR5Json(data);
    expect(norm.provisions.accrualFactor[4].status).toBe('present');
    expect(norm.provisions.accrualFactor[4].value).toBe('Value for accrualFactor');
    for (let i = 0; i < 4; i++) expect(norm.provisions.accrualFactor[i].status).toBe('missing');
    expect(norm.provisions.accrualFactor[4].audit.join(' ')).toContain('D5');
  });

  it('T3b — legacy single answer with no citation goes to D1', () => {
    const data = fiveDocCase();
    const single: ProvisionAnswer = {
      status: 'present',
      value: 'Value for accrualFactor',
      citation: null,
      note: null,
      audit: [],
    };
    data.provisions.accrualFactor = single as unknown as ProvisionAnswer[];
    const norm = normalizeR5Json(data);
    expect(norm.provisions.accrualFactor[0].status).toBe('present');
    for (let i = 1; i < 5; i++) expect(norm.provisions.accrualFactor[i].status).toBe('missing');
  });

  it('T3c — legacy single answer whose citation matches two columns goes to D1, with an ambiguity audit note', () => {
    const data = fiveDocCase();
    const single: ProvisionAnswer = {
      status: 'present',
      value: 'Value for accrualFactor',
      citation: {
        document: 'Doc',
        page: 1,
        section: '1.1',
        imageViewerDocumentNumber: null,
        text: 'supporting text',
        effectiveDate: '2011-01-01',
      },
      note: null,
      audit: [],
    };
    data.provisions.accrualFactor = single as unknown as ProvisionAnswer[];
    const norm = normalizeR5Json(data);
    expect(norm.provisions.accrualFactor[0].status).toBe('present');
    for (let i = 1; i < 5; i++) expect(norm.provisions.accrualFactor[i].status).toBe('missing');
    expect(norm.provisions.accrualFactor[0].audit.join(' ')).toMatch(/matches 5|ambigu/i);
  });

  it('T6 — an absent D4/D5 answer blocks final', () => {
    const data = fiveDocCase();
    const { decisions, approvalSource } = approveAll(data);
    data.provisions.accrualFactor = [presentAnswer(0, 'accrualFactor')];
    const blockers = finalBlockers(data, decisions, { approvalSource });
    const keys = blockers.map((b) => b.key);
    expect(keys).toContain('accrualFactor:1');
    expect(keys).toContain('accrualFactor:2');
    expect(keys).toContain('accrualFactor:3');
    expect(keys).toContain('accrualFactor:4');
    expect(
      blockers.find((b) => b.key === 'accrualFactor:3')?.reason,
    ).toBe('No answer for this document — needs review.');
    expect(canPublishFinal(data, decisions, { approvalSource })).toBe(false);
    expect(publishFinal(data, decisions, { approvalSource }).ok).toBe(false);
  });

  it('T7 — excess answers block final', () => {
    const data = fiveDocCase();
    const { decisions, approvalSource } = approveAll(data);
    data.provisions.accrualFactor = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const a = presentAnswer(i % 5, 'accrualFactor');
      decisions[pairKey('accrualFactor', i)] = 'approved';
      approvalSource[pairKey('accrualFactor', i)] = 'explicit';
      return a;
    });
    const blockers = finalBlockers(data, decisions, { approvalSource });
    const keys = blockers.map((b) => b.key);
    expect(keys).toContain('accrualFactor:5');
    expect(keys).toContain('accrualFactor:6');
    expect(blockers.find((b) => b.key === 'accrualFactor:5')?.reason).toContain('D6');
    expect(canPublishFinal(data, decisions, { approvalSource })).toBe(false);
  });

  it('T8 — explicit review controls an ordinary missing answer (existing policy)', () => {
    const missing: ProvisionAnswer = {
      status: 'missing',
      value: null,
      citation: null,
      note: null,
      audit: ['no answer for this document'],
    };
    const build = () => {
      const data = fiveDocCase();
      data.provisions.accrualFactor[3] = missing;
      return data;
    };
    // (a) explicit approval clears it.
    {
      const data = build();
      const { decisions, approvalSource } = approveAll(data);
      expect(finalBlockers(data, decisions, { approvalSource })).toEqual([]);
      expect(canPublishFinal(data, decisions, { approvalSource })).toBe(true);
    }
    // (b) bulk approval does not clear it.
    {
      const data = build();
      const { decisions, approvalSource } = approveAll(data);
      approvalSource[pairKey('accrualFactor', 3)] = 'bulk';
      const keys = finalBlockers(data, decisions, { approvalSource }).map((b) => b.key);
      expect(keys).toContain('accrualFactor:3');
      expect(canPublishFinal(data, decisions, { approvalSource })).toBe(false);
    }
    // (c) pending decision does not clear it.
    {
      const data = build();
      const { decisions, approvalSource } = approveAll(data);
      decisions[pairKey('accrualFactor', 3)] = 'pending';
      const keys = finalBlockers(data, decisions, { approvalSource }).map((b) => b.key);
      expect(keys).toContain('accrualFactor:3');
    }
  });

  it('T9 — a complete case passes final', () => {
    const data = fiveDocCase();
    const { decisions, approvalSource } = approveAll(data);
    expect(finalBlockers(data, decisions, { approvalSource })).toEqual([]);
    expect(canPublishFinal(data, decisions, { approvalSource })).toBe(true);
    const published = publishFinal(data, decisions, { approvalSource });
    expect(published.ok).toBe(true);
    expect(published.data.documentStatus).toBe('final');
  });

  it('T11 — an empty field blocks every column', () => {
    const data = fiveDocCase();
    const { decisions, approvalSource } = approveAll(data);
    data.provisions.accrualFactor = [];
    const keys = finalBlockers(data, decisions, { approvalSource })
      .map((b) => b.key)
      .filter((k) => k.startsWith('accrualFactor:'));
    expect(keys.sort()).toEqual([
      'accrualFactor:0',
      'accrualFactor:1',
      'accrualFactor:2',
      'accrualFactor:3',
      'accrualFactor:4',
    ]);
  });

  it('remainingPairs lists absent positions when the columns are supplied', () => {
    const data = fiveDocCase();
    const { decisions } = approveAll(data);
    data.provisions.accrualFactor = [presentAnswer(0, 'accrualFactor')];
    const pairs = remainingPairs(
      PROVISION_FIELDS,
      data.provisions,
      decisions,
      data.documentColumns,
    );
    expect(pairs).toContain('accrualFactor:1');
    expect(pairs).toContain('accrualFactor:4');
    expect(pairs).not.toContain('accrualFactor:0');
  });

  it('bulkApproveSafe lists absent positions as skipped', () => {
    const data = fiveDocCase();
    data.provisions.accrualFactor = [presentAnswer(0, 'accrualFactor')];
    const r = bulkApproveSafe(PROVISION_FIELDS, data.provisions, {}, {}, data.documentColumns);
    const skipped = r.skipped.map((s) => s.key);
    expect(skipped).toContain('accrualFactor:1');
    expect(skipped).toContain('accrualFactor:4');
    expect(r.skipped.find((s) => s.key === 'accrualFactor:1')?.reason).toContain(
      'missing — no answer for this document',
    );
  });

  it('normalizeProvisionAnswers never silently truncates a long array', () => {
    const data = fiveDocCase();
    data.provisions.accrualFactor = [0, 1, 2, 3, 4, 5, 6].map((i) =>
      presentAnswer(i % 5, 'accrualFactor'),
    );
    const norm = normalizeR5Json(data);
    expect(norm.provisions.accrualFactor.length).toBe(7);
  });
});
