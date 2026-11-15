// Regression tests for R5 v0.8.0 validation defect D — per-date
// classification (docs/REVIEW_VALIDATION.md). Synthetic data only.
import { describe, expect, it } from 'vitest';
import { DEMO_R5_JSON } from './demo';
import { normalizeR5Json, type DocumentColumn } from './types';
import {
  applyClassifiedDates,
  blankDocumentDates,
  citationVerificationMessage,
  classifyDocumentDates,
  dateNeedsConfirmation,
} from './uiHelpers';
import { parseAndValidateR5Json, validateR5Json } from './validate';
import { finalBlockers } from './generate';
import { importFlexJson, validatePartialAnswer } from './flexImport.js';

function column(over: Partial<DocumentColumn> = {}): DocumentColumn {
  return {
    documentName: 'Riverbend Manufacturing Pension Plan (full plan document)',
    documentType: 'full plan document',
    effectiveDate: null,
    adoptionDate: null,
    phaseInPercent: null,
    phaseInAmount: null,
    phaseInNote: null,
    imageViewerDocumentNumbers: [],
    ...over,
  };
}

describe('defect D — per-date classification (classifyDocumentDates)', () => {
  it('adoption vs effective: each date goes to its own labelled role, never swapped', () => {
    const d = classifyDocumentDates(
      'Plan document.pdf',
      'Riverbend Manufacturing Pension Plan. Adoption Date: December 15, 2010. ' +
        'Effective Date: January 1, 2011. Benefits are computed under Article 5.',
    );
    expect(d.adoption.value).toBe('2010-12-15');
    expect(d.adoption.confirmed).toBe(true);
    expect(d.adoption.meaning).toContain('adopted');
    expect(d.effective.value).toBe('2011-01-01');
    expect(d.effective.confirmed).toBe(true);
    expect(d.effective.meaning).toContain('take effect');
    expect(d.execution.value).toBeNull();
    expect(d.freeze.value).toBeNull();
    expect(d.termination.value).toBeNull();
  });

  it('the first date found is NOT the effective date', () => {
    const d = classifyDocumentDates(
      'Plan document.pdf',
      'Plan year begins March 1, 2009. The plan was restated July 4, 2010. ' +
        'Effective Date: January 1, 2011. Adoption Date: December 15, 2010.',
    );
    expect(d.effective.value).toBe('2011-01-01');
    expect(d.adoption.value).toBe('2010-12-15');
    // The bare dates are listed for the reviewer to place, never assigned.
    expect(d.unlabelledDates).toContain('2009-03-01');
    expect(d.unlabelledDates).toContain('2010-07-04');
  });

  it('freeze and termination dates are kept apart', () => {
    const d = classifyDocumentDates(
      'Amendment No. 1 — Freeze of Benefit Accruals.pdf',
      'Benefit Freeze Date: January 1, 2020. Accruals ceased on that date. ' +
        'Plan Termination Date: June 30, 2025.',
    );
    expect(d.freeze.value).toBe('2020-01-01');
    expect(d.freeze.confirmed).toBe(true);
    expect(d.termination.value).toBe('2025-06-30');
    expect(d.termination.confirmed).toBe(true);
    expect(d.effective.value).toBeNull();
  });

  it('execution date comes from the signature label; ISO and MM/DD/YYYY forms read', () => {
    const signed = classifyDocumentDates('Plan.pdf', 'IN WITNESS WHEREOF, the plan is signed on March 3, 2011.');
    expect(signed.execution.value).toBe('2011-03-03');
    expect(signed.execution.confirmed).toBe(true);
    const iso = classifyDocumentDates(
      'Amendment.pdf',
      'Effective Date: 2023-01-01. Adoption Date: 12/01/2022.',
    );
    expect(iso.effective.value).toBe('2023-01-01');
    expect(iso.adoption.value).toBe('2022-12-01');
  });

  it('no labelled date: every role stays null and the bare dates are listed, not assigned', () => {
    const d = classifyDocumentDates(
      'Plan.pdf',
      'The plan covers hourly employees. It was amended 06/15/2019 and again 01/01/2020.',
    );
    expect(d.effective.value).toBeNull();
    expect(d.adoption.value).toBeNull();
    expect(d.execution.value).toBeNull();
    expect(d.freeze.value).toBeNull();
    expect(d.termination.value).toBeNull();
    expect(d.unlabelledDates).toEqual(['2019-06-15', '2020-01-01']);
  });

  it('two different dates for one role give a conflict, never a pick', () => {
    const d = classifyDocumentDates(
      'Amendment.pdf',
      'Effective Date: January 1, 2011. Later text says Effective Date: February 1, 2011.',
    );
    expect(d.effective.value).toBeNull();
    expect(d.effective.conflict).toContain('2011-01-01');
    expect(d.effective.conflict).toContain('2011-02-01');
    // The same date twice is one date, not a conflict.
    const same = classifyDocumentDates(
      'Amendment.pdf',
      'Effective Date: January 1, 2011. (Effective Date: January 1, 2011.)',
    );
    expect(same.effective.value).toBe('2011-01-01');
    expect(same.effective.conflict).toBeUndefined();
  });

  it('blankDocumentDates: every date unknown, never a made-up date', () => {
    const d = blankDocumentDates();
    for (const kind of ['adoption', 'effective', 'execution', 'freeze', 'termination'] as const) {
      expect(d[kind].value).toBeNull();
      expect(d[kind].confirmed).toBe(false);
      expect(d[kind].meaning).toBeTruthy();
    }
    expect(d.unlabelledDates).toEqual([]);
  });
});

describe('defect D — applying classified dates (single-entry rule)', () => {
  it('fills only empty slots; never overwrites a value already entered', () => {
    const classified = classifyDocumentDates(
      'Plan.pdf',
      'Effective Date: January 1, 2011. Adoption Date: December 15, 2010. ' +
        'Benefit Freeze Date: January 1, 2020.',
    );
    const col = column({ effectiveDate: '2011-01-01', adoptionDate: null });
    const r = applyClassifiedDates(col, classified);
    expect(r.column.effectiveDate).toBe('2011-01-01');
    expect(r.column.adoptionDate).toBe('2010-12-15');
    expect(r.column.dates?.adoption.value).toBe('2010-12-15');
    expect(r.column.dates?.freeze.value).toBe('2020-01-01');
    expect(r.column.dates?.effective.value).toBe('2011-01-01');
    expect(r.filled).toContain('adoption date 2010-12-15');
    expect(r.filled).toContain('freeze date 2020-01-01');
    expect(r.conflicts).toEqual([]);
    expect(col.adoptionDate).toBeNull(); // input untouched
  });

  it('a classifier date that disagrees with an entered value is a conflict; the entered value is kept', () => {
    const classified = classifyDocumentDates('Plan.pdf', 'Effective Date: January 1, 2012.');
    const col = column({ effectiveDate: '2011-01-01' });
    const r = applyClassifiedDates(col, classified);
    expect(r.column.effectiveDate).toBe('2011-01-01');
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0]).toContain('2011-01-01');
    expect(r.conflicts[0]).toContain('2012-01-01');
  });

  it('a classifier conflict is carried onto the column so the final gate sees it', () => {
    const classified = classifyDocumentDates(
      'Amendment.pdf',
      'Effective Date: January 1, 2011. Effective Date: February 1, 2011.',
    );
    const r = applyClassifiedDates(column(), classified);
    expect(r.column.effectiveDate).toBeNull();
    expect(r.column.dates?.effective.conflict).toContain('2011-01-01');
  });

  it('dateNeedsConfirmation: unconfirmed + no source needs it; confirmed or empty does not', () => {
    expect(dateNeedsConfirmation({ value: '2011-01-01', meaning: 'Date the provisions take effect', source: null, confirmed: false })).toBe(true);
    expect(dateNeedsConfirmation({ value: '2011-01-01', meaning: 'Date the provisions take effect', source: 'Effective Date: January 1, 2011', confirmed: true })).toBe(false);
    expect(dateNeedsConfirmation({ value: null, meaning: 'Date the provisions take effect', source: null, confirmed: false })).toBe(false);
    expect(dateNeedsConfirmation({ value: '2011-01-01', meaning: 'Date the provisions take effect', source: 'document column', confirmed: false })).toBe(false);
    expect(dateNeedsConfirmation({ value: '2011-01-01', meaning: 'Date the provisions take effect', source: 'classifier:unlabelled', confirmed: false })).toBe(true);
    expect(dateNeedsConfirmation(null)).toBe(false);
  });

  it('normalize keeps flat dates and per-date entries in step (single-entry)', () => {
    // Only the dates entry has a value: the flat field takes it.
    const a = normalizeR5Json({
      ...JSON.parse(JSON.stringify(DEMO_R5_JSON)),
      documentColumns: [
        {
          ...column(),
          effectiveDate: null,
          adoptionDate: null,
          dates: {
            ...blankDocumentDates(),
            effective: { value: '2011-01-01', meaning: 'Date the provisions take effect', source: 'Effective Date: January 1, 2011', confirmed: true },
          },
        },
      ],
    });
    expect(a.documentColumns[0].effectiveDate).toBe('2011-01-01');
    // Both have a value and disagree: the flat (rendered, human-entered) value wins.
    const b = normalizeR5Json({
      ...JSON.parse(JSON.stringify(DEMO_R5_JSON)),
      documentColumns: [
        {
          ...column(),
          effectiveDate: '2012-01-01',
          adoptionDate: null,
          dates: {
            ...blankDocumentDates(),
            effective: { value: '2011-01-01', meaning: 'Date the provisions take effect', source: 'Effective Date: January 1, 2011', confirmed: true },
          },
        },
      ],
    });
    expect(b.documentColumns[0].dates?.effective.value).toBe('2012-01-01');
    // No dates key at all: the column passes through unchanged (v1.3.0).
    const c = normalizeR5Json(JSON.parse(JSON.stringify(DEMO_R5_JSON)));
    expect(c.documentColumns[0].dates).toBeUndefined();
  });

  it('schema v1.4.0 accepts the per-date model; the final gate blocks a date conflict', () => {
    const data = JSON.parse(JSON.stringify(DEMO_R5_JSON)) as ReturnType<typeof normalizeR5Json>;
    data.documentColumns[0] = {
      ...data.documentColumns[0],
      dates: {
        ...blankDocumentDates(),
        effective: { value: null, meaning: 'Date the provisions take effect', source: 'Effective Date: January 1, 2011', confirmed: false, conflict: 'Two dates for the effective date: 2011-01-01, 2011-02-01 — pick one.' },
      },
    };
    expect(validateR5Json(data).valid).toBe(true);
    expect(parseAndValidateR5Json(JSON.stringify(data)).errors).toEqual([]);
    const blocked = finalBlockers(data, {}, {});
    expect(blocked.find((b) => b.key === 'dates:D1.effective')?.reason).toContain('Two dates');
  });
});

describe('defect B — citation verification message (Review row)', () => {
  it('page unknown gives the plain message; verified or complete gives null', () => {
    expect(
      citationVerificationMessage({
        status: 'present',
        value: 'Age 65',
        citation: { document: 'Doc 1', page: null, section: '2.1', imageViewerDocumentNumber: null, text: 'Text.', effectiveDate: '2011-01-01' },
      }),
    ).toContain('Page unknown');
    expect(
      citationVerificationMessage({
        status: 'present',
        value: 'Age 65',
        citation: { document: 'Doc 1', page: null, section: '2.1', imageViewerDocumentNumber: null, text: 'Text.', effectiveDate: '2011-01-01' },
        citationVerified: true,
      }),
    ).toBeNull();
    expect(
      citationVerificationMessage({
        status: 'present',
        value: 'Age 65',
        citation: { document: 'Doc 1', page: 3, section: '2.1', imageViewerDocumentNumber: null, text: 'Text.', effectiveDate: '2011-01-01' },
      }),
    ).toBeNull();
    expect(citationVerificationMessage({ status: 'missing', value: null })).toBeNull();
  });
});

describe('schema v1.5.0 — original-plan effective date and N/A basis', () => {
  it('schema v1.5.0 accepts originalPlanEffectiveDate + source; absent means unknown', () => {
    const data = JSON.parse(JSON.stringify(DEMO_R5_JSON)) as ReturnType<typeof normalizeR5Json>;
    expect(validateR5Json(data).valid).toBe(true);
    data.planMetadata.originalPlanEffectiveDate = '1984-02-01';
    data.planMetadata.originalPlanEffectiveDateSource = 'Plan Document List — original plan adopted 1984-01-15, effective 1984-02-01';
    expect(validateR5Json(data).valid).toBe(true);
    expect(parseAndValidateR5Json(JSON.stringify(data)).errors).toEqual([]);
  });
  it('schema v1.5.0 accepts naBasis on a provision answer', () => {
    const data = JSON.parse(JSON.stringify(DEMO_R5_JSON)) as ReturnType<typeof normalizeR5Json>;
    const first = Object.keys(data.provisions)[0];
    data.provisions[first][0] = {
      status: 'notApplicable', value: 'N/A', citation: null, note: null,
      audit: ['D1: no provision — no cash-balance provision (full-document search — none found)'],
      sourceText: null, operativeText: null, normalized: null,
      naBasis: { kind: 'documentSearch', text: 'D1: no provision — no cash-balance provision (full-document search — none found)', section: null, documentTypeEstablished: true },
    };
    expect(validateR5Json(data).valid).toBe(true);
  });
  it('flex import maps the original plan effective date and its source by synonym', () => {
    const r = importFlexJson({
      'Plan Name': 'Riverbend Manufacturing Pension Plan',
      Case_No: '98765400',
      DOPT: '2025-06-30',
      'Original Plan Effective Date': '1984-02-01',
      'Original Plan Effective Date Source': 'Plan Document List — original plan adopted 1984-01-15, effective 1984-02-01',
    }, {});
    expect(r.errors).toEqual([]);
    expect(r.data.planMetadata.originalPlanEffectiveDate).toBe('1984-02-01');
    expect(r.data.planMetadata.originalPlanEffectiveDateSource).toContain('Plan Document List');
    const r2 = importFlexJson({ 'Effective Date of Original Plan': '1984-02-01' }, {});
    expect(r2.data.planMetadata.originalPlanEffectiveDate).toBe('1984-02-01');
  });
  it('validatePartialAnswer accepts a documented naBasis as N/A evidence, refuses an unestablished one alone', () => {
    const base = { status: 'notApplicable', value: 'N/A', citation: null, note: null, audit: [] };
    expect(validatePartialAnswer({ ...base, naBasis: { kind: 'explicit', text: 'The Plan is not a Cash Balance Plan.', section: '5.4', documentTypeEstablished: true } }, 'x')).toEqual([]);
    expect(validatePartialAnswer({ ...base, naBasis: { kind: 'documentSearch', text: 'D1: no provision — none found', section: null, documentTypeEstablished: true } }, 'x')).toEqual([]);
    expect(validatePartialAnswer({ ...base, naBasis: { kind: 'documentSearch', text: 'D1: no provision — none found', section: null, documentTypeEstablished: false } }, 'x').length).toBeGreaterThan(0);
    expect(validatePartialAnswer(base, 'x').length).toBeGreaterThan(0);
  });
});
