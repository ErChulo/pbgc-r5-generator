// Tests for document ordering (ordering.js, v0.9.0 P1-1).
// Plan and document names are INVENTED (Harborview, synthetic).
// No real plan identity is in this file.
import { describe, it, expect } from 'vitest';
import { orderDocuments, hasDocumentedNaBasis } from './ordering.js';

const PLAN = { documentName: 'Harborview Plan', documentType: 'Full Plan Document', effectiveDate: '2011-01-01', adoptionDate: '2010-12-15' };
const AMEND1 = { documentName: 'Amendment No. 1', documentType: 'Amendment', effectiveDate: '2015-01-01', adoptionDate: '2014-12-01', significantChange: true };
const AMEND_MINOR = { documentName: 'Amendment No. 2 (name change)', documentType: 'Amendment', effectiveDate: '2018-06-01', adoptionDate: '2018-05-01', minorChange: true };
const RESTATE = { documentName: 'Restated Plan', documentType: 'Restatement', effectiveDate: '2020-01-01', adoptionDate: '2019-12-01' };
const SPD = { documentName: 'Summary Plan Description', documentType: 'SPD', effectiveDate: '2020-01-01' };

describe('orderDocuments — chronological order (v0.9.0, P1-1)', () => {
  it('orders governing documents by effective date, oldest first, with no confirmation when already ordered', () => {
    const r = orderDocuments([PLAN, AMEND1, RESTATE]);
    expect(r.ordered).toEqual([0, 1, 2]);
    expect(r.needsConfirmation).toBe(false);
    expect(r.reasons).toEqual([]);
    expect(r.excluded).toEqual([]);
    expect(r.footnoteDocuments).toEqual([]);
  });
  it('reorders scrambled upload order and requires confirmation', () => {
    const r = orderDocuments([RESTATE, PLAN, AMEND1]);
    expect(r.ordered).toEqual([1, 2, 0]);
    expect(r.needsConfirmation).toBe(true);
    expect(r.reasons.length).toBeGreaterThan(0);
  });
  it('first column is the oldest applicable full plan document', () => {
    const r = orderDocuments([AMEND1, PLAN]);
    expect(r.ordered[0]).toBe(1);
    expect(r.needsConfirmation).toBe(true);
  });
  it('an amendment effective before the oldest full plan document is a conflict', () => {
    const early = { documentName: 'Amendment No. 0', documentType: 'Amendment', effectiveDate: '2005-01-01', significantChange: true };
    const r = orderDocuments([PLAN, early]);
    expect(r.needsConfirmation).toBe(true);
    expect(r.reasons.join(' ')).toContain('before the oldest full plan document');
  });
  it('a run with no full plan document requires confirmation', () => {
    const r = orderDocuments([AMEND1]);
    expect(r.needsConfirmation).toBe(true);
    expect(r.reasons.join(' ')).toContain('No full plan document');
  });
});

describe('orderDocuments — unknown and conflicting dates (v0.9.0, P1-1)', () => {
  it('an unknown effective date requires confirmation and keeps input order — never a guessed order', () => {
    const undated = { documentName: 'Amendment No. 9', documentType: 'Amendment', effectiveDate: null, significantChange: true };
    const r = orderDocuments([PLAN, AMEND1, undated]);
    expect(r.ordered).toEqual([0, 1, 2]);
    expect(r.needsConfirmation).toBe(true);
    expect(r.reasons.join(' ')).toContain('no effective date');
  });
  it('a conflicting effective date requires confirmation and keeps input order', () => {
    const conflicted = { documentName: 'Amendment No. 9', documentType: 'Amendment', effectiveDate: '2015-01-01', dates: { effective: { value: '2015-01-01', conflict: '2015-06-01 also claimed' } }, significantChange: true };
    const r = orderDocuments([PLAN, AMEND1, conflicted]);
    expect(r.ordered).toEqual([0, 1, 2]);
    expect(r.needsConfirmation).toBe(true);
    expect(r.reasons.join(' ')).toContain('conflicting effective date');
  });
  it('two documents sharing an effective date require confirmation', () => {
    const twin = { documentName: 'Restated Plan', documentType: 'Restatement', effectiveDate: '2011-01-01' };
    const r = orderDocuments([PLAN, twin]);
    expect(r.needsConfirmation).toBe(true);
    expect(r.reasons.join(' ')).toContain('share effective date');
  });
  it('a shared effective date broken by distinct adoption dates does not require confirmation on the tie', () => {
    const twin = { documentName: 'Restated Plan', documentType: 'Restatement', effectiveDate: '2011-01-01', adoptionDate: '2011-06-01' };
    const r = orderDocuments([PLAN, twin]);
    expect(r.ordered).toEqual([0, 1]);
    expect(r.needsConfirmation).toBe(false);
  });
});

describe('orderDocuments — inclusion and footnotes (v0.9.0, P1-1)', () => {
  it('a minor amendment goes to footnotes, not to a column', () => {
    const r = orderDocuments([PLAN, AMEND1, AMEND_MINOR]);
    expect(r.ordered).toEqual([0, 1]);
    expect(r.needsConfirmation).toBe(false);
    expect(r.footnoteDocuments.map((f) => f.index)).toEqual([2]);
    expect(r.excluded).toEqual([]);
  });
  it('a non-governing document is excluded with a reason, not silently dropped', () => {
    const r = orderDocuments([PLAN, SPD]);
    expect(r.ordered).toEqual([0]);
    expect(r.excluded.map((e) => e.index)).toEqual([1]);
    expect(r.excluded[0].reason).toContain('Non-governing');
  });
  it('a non-governing document named in includeNonGoverning is kept', () => {
    const r = orderDocuments([PLAN, SPD], { includeNonGoverning: [1] });
    expect(r.ordered).toEqual([0, 1]);
    expect(r.excluded).toEqual([]);
  });
  it('an amendment of unknown significance is included, never dropped on unknown', () => {
    const unknownSig = { documentName: 'Amendment No. 3', documentType: 'Amendment', effectiveDate: '2019-01-01' };
    const r = orderDocuments([PLAN, unknownSig]);
    expect(r.ordered).toEqual([0, 1]);
    expect(r.excluded).toEqual([]);
  });
  it('a document of unknown type is included, never dropped on unknown', () => {
    const unknownType = { documentName: 'Untitled document', effectiveDate: '2019-01-01' };
    const r = orderDocuments([PLAN, unknownType]);
    expect(r.ordered).toEqual([0, 1]);
    expect(r.excluded).toEqual([]);
  });
});

describe('orderDocuments — historical documents (v0.9.0, P1-1)', () => {
  const OLD = { documentName: '1985 Plan', documentType: 'Full Plan Document', effectiveDate: '1985-01-01' };
  const MID = { documentName: '2005 Restatement', documentType: 'Restatement', effectiveDate: '2005-01-01' };
  const NEW = { documentName: '2020 Restatement', documentType: 'Restatement', effectiveDate: '2020-01-01' };
  it('a historical document affecting a separated vested participant is included', () => {
    const old = { ...OLD, affectsSeparatedVested: true };
    const r = orderDocuments([old, MID, NEW], { dopt: '2025-06-30' });
    expect(r.ordered).toContain(0);
    expect(r.excluded).toEqual([]);
  });
  it('a historical document affecting a majority owner is included', () => {
    const old = { ...OLD, affectsMajorityOwner: true };
    const r = orderDocuments([old, MID, NEW], { dopt: '2025-06-30' });
    expect(r.ordered).toContain(0);
  });
  it('a historical document affecting nobody is excluded with a reason', () => {
    const old = { ...OLD, affectsSeparatedVested: false, affectsMajorityOwner: false };
    const r = orderDocuments([old, MID, NEW], { dopt: '2025-06-30' });
    expect(r.ordered).not.toContain(0);
    expect(r.excluded.map((e) => e.index)).toEqual([0]);
  });
  it('a historical document of unknown relevance is kept provisionally and requires confirmation', () => {
    const r = orderDocuments([OLD, MID, NEW], { dopt: '2025-06-30' });
    expect(r.ordered).toContain(0);
    expect(r.needsConfirmation).toBe(true);
    expect(r.reasons.join(' ')).toContain('not established');
  });
  it('without BPD/DOPT no document is filtered as historical', () => {
    const r = orderDocuments([OLD, MID, NEW]);
    expect(r.ordered).toEqual([0, 1, 2]);
    expect(r.needsConfirmation).toBe(false);
  });
});

describe('hasDocumentedNaBasis — ordering module twin (v0.9.0, P0-3)', () => {
  it('an explicit basis counts; an unestablished document search does not', () => {
    expect(hasDocumentedNaBasis({ status: 'notApplicable', value: 'N/A', naBasis: { kind: 'explicit', text: 'The Plan is not a Cash Balance Plan.', section: '5.4', documentTypeEstablished: true } })).toBe(true);
    expect(hasDocumentedNaBasis({ status: 'notApplicable', value: 'N/A', naBasis: { kind: 'documentSearch', text: 'D1: no provision — no cash-balance provision (full-document search — none found)', section: null, documentTypeEstablished: false } })).toBe(false);
    expect(hasDocumentedNaBasis({ status: 'notApplicable', value: 'N/A', naBasis: { kind: 'documentSearch', text: 'D1: no provision — no cash-balance provision (full-document search — none found)', section: null, documentTypeEstablished: true } })).toBe(true);
  });
  it('a bare audit line alone never counts; a present answer never counts', () => {
    expect(hasDocumentedNaBasis({ status: 'notApplicable', value: 'N/A', audit: ['D1: no provision'] })).toBe(false);
    expect(hasDocumentedNaBasis({ status: 'present', value: 'Age 65' })).toBe(false);
  });
  it('defect 4 (v0.10.0, gap A): a document-search basis needs the column confirmed read in full', () => {
    const searched = { status: 'notApplicable', value: 'N/A', naBasis: { kind: 'documentSearch', text: 'D1: no provision — no cash-balance provision (full-document search — none found)', section: null, documentTypeEstablished: true } };
    const explicit = { status: 'notApplicable', value: 'N/A', naBasis: { kind: 'explicit', text: 'The Plan is not a Cash Balance Plan.', section: '5.4', documentTypeEstablished: true } };
    const legacy = { status: 'notApplicable', value: 'N/A', note: 'No cash-balance provision (full-document search).' };
    // No column: the v0.9.0 basis-only rule.
    expect(hasDocumentedNaBasis(searched)).toBe(true);
    expect(hasDocumentedNaBasis(searched, undefined)).toBe(true);
    // Column confirmed: passes. Column false or absent: blocked.
    expect(hasDocumentedNaBasis(searched, { readComplete: true })).toBe(true);
    expect(hasDocumentedNaBasis(searched, { readComplete: false })).toBe(false);
    expect(hasDocumentedNaBasis(searched, {})).toBe(false);
    // A legacy basis with no structured naBasis needs the same confirmation.
    expect(hasDocumentedNaBasis(legacy, { readComplete: true })).toBe(true);
    expect(hasDocumentedNaBasis(legacy, { readComplete: false })).toBe(false);
    expect(hasDocumentedNaBasis(legacy, {})).toBe(false);
    // An explicit quoted sentence stands on its own, column or not.
    expect(hasDocumentedNaBasis(explicit, { readComplete: false })).toBe(true);
    expect(hasDocumentedNaBasis(explicit, {})).toBe(true);
  });
});
