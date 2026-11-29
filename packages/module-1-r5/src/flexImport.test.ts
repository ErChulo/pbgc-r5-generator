// Tests for the flexible JSON import (flexImport.js).
// Payloads here are INVENTED (Riverbend, synthetic) — the OCR app's real
// schema is unknown, so these cover flat, nested, and R5-shape payloads,
// synonym mapping, unmapped keys, conflicts, and provenance-gated rates.
import { describe, expect, it } from 'vitest';
import {
  importFlexJson, flattenJson, flexNormalizeDate, flexNormalizeNumber,
  flexIsR5Json, flexIsPartialR5Json, validatePartialAnswer, mergePartialR5Json,
  loadSavedMappings, saveMapping,
  FLEX_PROVISION_FIELDS, FLEX_SOURCE_TYPES,
} from './flexImport.js';
import { DEMO_R5_JSON } from './demo';
import schema from '../../../schema/r5.schema.json';

function memStorage() {
  const store = {};
  return {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = v; },
  };
}

describe('flexible JSON import', () => {
  it('passes R5 schema JSON through unchanged', () => {
    const r = importFlexJson(JSON.parse(JSON.stringify(DEMO_R5_JSON)), {});
    expect(r.kind).toBe('r5');
    expect(r.data.planMetadata.planName).toContain('Riverbend');
    expect(r.errors).toEqual([]);
  });
  it('T4 (v0.11.4) — flexible import pads every field to the supplied document columns', () => {
    const cols = [1, 2, 3, 4, 5].map((n) => ({
      documentName: `Doc ${n}`, documentType: 'full plan document',
      effectiveDate: '2011-01-01', adoptionDate: '2010-12-15',
      phaseInPercent: null, phaseInAmount: null, phaseInNote: null,
      imageViewerDocumentNumbers: [],
    }));
    const r = importFlexJson({ accrualFactor: '1.5% of pay' }, { sourceType: 'Other', documentColumns: cols });
    expect(r.errors).toEqual([]);
    expect(r.data.documentColumns).toHaveLength(5);
    const list = r.data.provisions.accrualFactor;
    expect(list).toHaveLength(5);
    expect(list[0].status).toBe('present');
    expect(list[0].value).toBe('1.5% of pay');
    expect(list[0].citation.document).toBe('Other');
    for (let i = 1; i < 5; i++) {
      expect(list[i].status).toBe('missing');
      expect(list[i].citation).toBeNull();
      expect(list[i].audit).toContain('flex import: no answer for this document');
    }
  });
  it('T4 (v0.11.4) — an R5-shaped payload passed through is padded the same way', () => {
    const cols = [1, 2, 3, 4, 5].map((n) => ({
      documentName: `Doc ${n}`, documentType: 'full plan document',
      effectiveDate: '2011-01-01', adoptionDate: '2010-12-15',
      phaseInPercent: null, phaseInAmount: null, phaseInNote: null,
      imageViewerDocumentNumbers: [],
    }));
    const payload = JSON.parse(JSON.stringify(DEMO_R5_JSON));
    payload.provisions.accrualFactor = [payload.provisions.accrualFactor[0]];
    const r = importFlexJson(payload, { documentColumns: cols });
    expect(r.kind).toBe('r5');
    expect(r.data.provisions.accrualFactor).toHaveLength(5);
    for (let i = 1; i < 5; i++) {
      expect(r.data.provisions.accrualFactor[i].status).toBe('missing');
      expect(r.data.provisions.accrualFactor[i].audit).toContain('flex import: no answer for this document');
    }
  });
  it('maps a flat OCR-style metadata payload by synonym', () => {
    const r = importFlexJson({
      'Plan Name': 'Riverbend Manufacturing Pension Plan',
      plan_no: '001',
      Case_No: '98765400',
      DOPT: '2025-06-30',
      DOTR: '07/15/2025',
      Actuary: 'Synthetic Actuary',
      'Plan Assets': '$950,000',
      SPARR: '20%',
      'Funding Status': 'insufficient',
    }, { sourceType: 'TWG Memo', sourceLabel: 'TWG Memo' });
    expect(r.kind).toBe('flex');
    expect(r.errors).toEqual([]);
    expect(r.data.planMetadata.planName).toBe('Riverbend Manufacturing Pension Plan');
    expect(r.data.planMetadata.planNumber).toBe('001');
    expect(r.data.planMetadata.caseNumber).toBe('98765400');
    expect(r.data.coverPage.dopt).toBe('2025-06-30');
    expect(r.data.coverPage.dotr).toBe('2025-07-15');
    expect(r.data.planMetadata.planAssets).toBe(950000);
    expect(r.data.planMetadata.sparr).toBe(20);
    expect(r.data.planMetadata.fundingStatus).toBe('Insufficient');
    expect(r.mapped.length).toBeGreaterThanOrEqual(8);
  });
  it('records the import source per header fact (v0.7.1 correction)', () => {
    const r = importFlexJson({
      'Plan Name': 'Riverbend Manufacturing Pension Plan',
      plan_no: '001',
      Case_No: '98765400',
      DOPT: '2025-06-30',
      DOTR: '07/15/2025',
      Actuary: 'Synthetic Actuary',
    }, { sourceType: 'TWG Memo', sourceLabel: 'TWG Memo' });
    expect(r.errors).toEqual([]);
    expect(r.data.headerSources).toEqual({
      planName: 'TWG Memo', planNumber: 'TWG Memo', caseNumber: 'TWG Memo',
      dopt: 'TWG Memo', dotr: 'TWG Memo', actuary: 'TWG Memo',
    });
    // A field the payload never mapped has no entry — unrecorded, never guessed.
    expect(r.data.headerSources.nodDate).toBeUndefined();
    expect(r.data.headerSources.sparr).toBeUndefined();
  });
  it('a conflicted header field keeps no value and no source entry', () => {
    const r = importFlexJson({
      DOPT: '2025-06-30',
      'Date of Plan Termination': '2025-07-01',
      planName: 'Riverbend',
    }, { sourceType: 'TWG Memo', sourceLabel: 'TWG Memo' });
    expect(r.data.coverPage.dopt).toBe('');
    expect(r.data.headerSources.dopt).toBeUndefined();
    expect(r.data.headerSources.planName).toBe('TWG Memo');
  });
  it('flattens nested objects with dot paths', () => {
    const r = importFlexJson({
      metadata: { planName: 'Riverbend', caseNumber: '98765400' },
      coverPage: { dopt: 'June 30, 2025', nodDate: '20250801' },
      header: { actuary: 'Synthetic Actuary' },
    }, { sourceType: 'cms-screens', sourceLabel: 'cms-screens' });
    expect(r.data.planMetadata.planName).toBe('Riverbend');
    expect(r.data.coverPage.dopt).toBe('2025-06-30');
    expect(r.data.coverPage.nodDate).toBe('2025-08-01');
    expect(r.data.planMetadata.actuary).toBe('Synthetic Actuary');
    expect(r.mapped.some((m) => m.path === 'coverPage.dopt')).toBe(true);
  });
  it('maps provision names by synonym and cites the source', () => {
    const r = importFlexJson({
      'Adoption Date': '2010-12-15',
      'Vesting Schedule': '5-yr cliff: 0% <5 yrs; 100% at 5 yrs',
      'Actuarial Equivalence': 'UP-1984 set back 2 yrs, 8%',
      'Names Of Majority Owners': 'None',
    }, { sourceType: 'PIP', sourceLabel: 'PIP' });
    expect(r.data.provisions.adoptionDate[0].status).toBe('present');
    expect(r.data.provisions.adoptionDate[0].value).toBe('2010-12-15');
    expect(r.data.provisions.vestingScheduleDeferred[0].value).toContain('5-yr cliff');
    expect(r.data.provisions.defaultActuarialEquivalence[0].value).toContain('UP-1984');
    expect(r.data.provisions.majorityOwners[0].value).toBe('None');
    expect(r.data.provisions.adoptionDate[0].citation.document).toBe('PIP');
    expect(r.data.provisions.adoptionDate[0].audit[0]).toContain('PIP');
  });
  it('surfaces unmapped keys instead of dropping them', () => {
    const r = importFlexJson({
      planName: 'Riverbend',
      ocrConfidence: 0.97,
      unknownFieldXyz: 'something',
      dopt: '2025-06-30',
    }, { sourceType: 'Other', sourceLabel: 'OCR payload' });
    expect(r.unmapped.map((u) => u.path)).toContain('ocrConfidence');
    expect(r.unmapped.map((u) => u.path)).toContain('unknownFieldXyz');
    expect(r.unmapped.length).toBe(2);
    expect(r.data.planMetadata.planName).toBe('Riverbend');
  });
  it('applies a saved manual mapping on the next payload', () => {
    const storage = memStorage();
    saveMapping(storage, 'ocrconfidence', 'additionalProvisions');
    const saved = loadSavedMappings(storage);
    expect(saved.ocrconfidence).toBe('additionalProvisions');
    const r = importFlexJson({ ocrConfidence: 'Accruals frozen 2020-01-01' }, { sourceType: 'Other', sourceLabel: 'OCR', savedMappings: saved });
    expect(r.data.provisions.additionalProvisions[0].value).toBe('Accruals frozen 2020-01-01');
    expect(r.unmapped).toEqual([]);
  });
  it('marks conflicting header sources ambiguous and keeps neither value', () => {
    const r = importFlexJson([
      { dopt: '2025-06-30', source: 'a' },
      { dopt: '2025-07-31', source: 'b' },
    ], { sourceType: 'cms-screens', sourceLabel: 'cms-screens' });
    expect(r.conflicts.length).toBeGreaterThanOrEqual(1);
    expect(r.conflicts[0].target).toBe('dopt');
    expect(r.data.coverPage.dopt).toBe('');
  });
  it('marks conflicting provision values ambiguous, like the scraper', () => {
    const r = importFlexJson([
      { vestingSchedule: '5-yr cliff' },
      { vestingSchedule: '3-yr cliff' },
    ], { sourceType: 'PIP', sourceLabel: 'PIP' });
    expect(r.data.provisions.vestingScheduleDeferred[0].status).toBe('ambiguous');
    expect(r.data.provisions.vestingScheduleDeferred[0].note).toContain('disagree');
  });
  it('does not accept a rate without BCV provenance, but accepts it with PPALSRATE', () => {
    const noProv = importFlexJson({
      planName: 'Riverbend', caseNumber: '98765400', dopt: '2025-06-30',
      lumpsumImmediateRate: 0.69,
    }, { sourceType: 'Other', sourceLabel: 'OCR' });
    expect(noProv.data.coverPage.pbgcLumpSumImmediateRate).toBeNull();
    expect(noProv.warnings.join(' ')).toContain('no BCV add-in provenance');

    const withProv = importFlexJson({
      planName: 'Riverbend', caseNumber: '98765400', dopt: '2025-06-30',
      lumpsumImmediateRate: 0.69,
      rateProvenance: [{ function: 'PPALSRATE', inputs: 'lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=1', appliesTo: 'lumpSumSegments' }],
    }, { sourceType: 'Other', sourceLabel: 'OCR' });
    expect(withProv.data.coverPage.pbgcLumpSumImmediateRate).toBe(0.69);
    expect(withProv.data.coverPage.rateProvenance[0].function).toBe('PPALSRATE');
  });
  it('rejects a provenance entry with an unknown function name', () => {
    const r = importFlexJson({
      planName: 'Riverbend', caseNumber: '98765400', dopt: '2025-06-30',
      rateProvenance: [{ function: 'MADEUP', inputs: 'x' }],
    }, { sourceType: 'Other', sourceLabel: 'OCR' });
    expect(r.data.coverPage.rateProvenance).toBeNull();
    expect(r.warnings.join(' ')).toContain('PPALSRATE');
  });
  it('warns when a preferred-source field comes from another source', () => {
    const r = importFlexJson({
      planName: 'Riverbend', caseNumber: '98765400', dopt: '2025-06-30',
    }, { sourceType: 'cms-screens', sourceLabel: 'cms-screens' });
    expect(r.warnings.join(' ')).toContain('TWG Memo / Trusteeship Agreement is the preferred source');
    const twg = importFlexJson({
      planName: 'Riverbend', caseNumber: '98765400', dopt: '2025-06-30',
    }, { sourceType: 'TWG Memo', sourceLabel: 'TWG Memo' });
    expect(twg.warnings.join(' ')).not.toContain('preferred source');
  });
  it('warns about missing required header fields instead of inventing them', () => {
    const r = importFlexJson({ vestingSchedule: '5-yr cliff' }, { sourceType: 'PIP', sourceLabel: 'PIP' });
    expect(r.warnings.join(' ')).toContain('planName was not in this payload');
    expect(r.warnings.join(' ')).toContain('caseNumber was not in this payload');
    expect(r.warnings.join(' ')).toContain('DOPT was not in this payload');
    expect(r.data.planMetadata.planName).toBe('');
  });
  it('the embedded 61-field list matches the schema', () => {
    expect(FLEX_PROVISION_FIELDS).toHaveLength(61);
    expect(FLEX_PROVISION_FIELDS.slice().sort()).toEqual(
      Object.keys(schema.properties.provisions.properties).sort(),
    );
  });
  it('source types include the user-named OCR sources', () => {
    expect(FLEX_SOURCE_TYPES).toContain('TWG Memo');
    expect(FLEX_SOURCE_TYPES).toContain('Trusteeship Agreement');
    expect(FLEX_SOURCE_TYPES).toContain('cms-screens');
    expect(FLEX_SOURCE_TYPES).toContain('PIP');
  });
});

describe('flex date / number normalisation', () => {
  it('reads YYYY-MM-DD, MM/DD/YYYY, YYYYMMDD, and Month D, YYYY', () => {
    expect(flexNormalizeDate('2025-06-30')).toBe('2025-06-30');
    expect(flexNormalizeDate('6/30/2025')).toBe('2025-06-30');
    expect(flexNormalizeDate('20250630')).toBe('2025-06-30');
    expect(flexNormalizeDate('June 30, 2025')).toBe('2025-06-30');
    expect(flexNormalizeDate('30 June 2025')).toBe('2025-06-30');
    expect(flexNormalizeDate('not a date')).toBeNull();
  });
  it('reads $ and comma numbers and percents', () => {
    expect(flexNormalizeNumber('$950,000')).toBe(950000);
    expect(flexNormalizeNumber('20%')).toBe(20);
    expect(flexNormalizeNumber(151485)).toBe(151485);
    expect(flexNormalizeNumber('abc')).toBeNull();
  });
  it('flattenJson keeps arrays whole and flattens nested objects', () => {
    const flat = flattenJson({ a: { b: 1 }, c: [1, 2], d: 'x' }, '', []);
    expect(flat.map((e) => e.path).sort()).toEqual(['a.b', 'c', 'd']);
  });
  it('flexIsR5Json recognises the schema shape', () => {
    expect(flexIsR5Json(DEMO_R5_JSON)).toBe(true);
    expect(flexIsR5Json({ planName: 'x' })).toBe(false);
  });
});

describe('partial (missing-items) merge', () => {
  function missingAns() {
    return { status: 'missing', value: null, citation: null, note: null, audit: ['test: missing'] };
  }
  function presentAns(value: string) {
    return { status: 'present', value, citation: { document: 'Riverbend doc', page: 3, section: '2.1', imageViewerDocumentNumber: null }, note: null, audit: ['D1 §2.1 p3'] };
  }
  /* Demo data (3 document columns) with chosen slots forced to missing. */
  function stateWithMissing(pairs: Array<[string, number]>) {
    const d = JSON.parse(JSON.stringify(DEMO_R5_JSON));
    pairs.forEach(([field, di]) => { d.provisions[field][di] = missingAns(); });
    return d;
  }
  /* A partial payload: documentColumns copied from the state, provisions
     for only the listed fields. */
  function partialPayload(state: any, fields: Record<string, any[]>) {
    return { documentColumns: JSON.parse(JSON.stringify(state.documentColumns)), provisions: fields };
  }

  it('detects a partial payload and not a full R5 JSON', () => {
    const state = stateWithMissing([['adoptionDate', 0]]);
    const partial = partialPayload(state, { adoptionDate: [presentAns('2010-12-15')] });
    expect(flexIsPartialR5Json(partial)).toBe(true);
    expect(flexIsPartialR5Json(DEMO_R5_JSON)).toBe(false);
    expect(flexIsPartialR5Json({ planName: 'x' })).toBe(false);
    expect(flexIsPartialR5Json({ documentColumns: [], provisions: {} })).toBe(false);
  });
  it('fills only the missing slots', () => {
    const state = stateWithMissing([['adoptionDate', 0], ['compensationUsed', 0]]);
    const payload = partialPayload(state, {
      adoptionDate: [presentAns('2010-12-15'), { status: 'missing', value: null }],
      compensationUsed: [presentAns('Base pay; excl. bonuses')],
    });
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(true);
    expect(r.errors).toEqual([]);
    expect(r.filled.map((f) => f.field + ':' + f.docIndex)).toEqual(['adoptionDate:0', 'compensationUsed:0']);
    expect(r.data.provisions.adoptionDate[0].value).toBe('2010-12-15');
    expect(r.data.provisions.compensationUsed[0].value).toBe('Base pay; excl. bonuses');
    // The D2 adoptionDate slot was already present in the demo — untouched.
    expect(r.data.provisions.adoptionDate[1]).toEqual(state.provisions.adoptionDate[1]);
    // A slot the payload did not list stays exactly as it was.
    expect(r.data.provisions.accrualFactor).toEqual(state.provisions.accrualFactor);
    // The caller's data is untouched (merge works on a clone).
    expect(state.provisions.adoptionDate[0].status).toBe('missing');
  });
  it('does not overwrite a value the app already has, and reports it', () => {
    const state = stateWithMissing([['adoptionDate', 0]]);
    const payload = partialPayload(state, {
      adoptionDate: [presentAns('2010-12-15')],
      // accrualFactor D1 is present in the demo — the payload must not replace it.
      accrualFactor: [presentAns('9.9% × avg comp')],
    });
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(true);
    expect(r.filled.map((f) => f.field)).toEqual(['adoptionDate']);
    expect(r.ignored.map((g) => g.field + ':' + g.docIndex)).toEqual(['accrualFactor:0']);
    expect(r.ignored[0].reason).toContain('not overwritten');
    expect(r.data.provisions.accrualFactor[0].value).toBe(state.provisions.accrualFactor[0].value);
    expect(r.report.join(' ')).toContain('Ignored 1 value(s)');
  });
  it('never auto-fills an ambiguous slot', () => {
    const state = stateWithMissing([]);
    state.provisions.adoptionDate[0] = {
      status: 'ambiguous', value: '2010 or 2011', citation: { document: 'Riverbend doc', page: 1, section: '1', imageViewerDocumentNumber: null },
      note: 'Two dates in the document.', audit: ['D1 §1 p1'],
    };
    const payload = partialPayload(state, { adoptionDate: [presentAns('2010-12-15')] });
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(true);
    expect(r.filled).toEqual([]);
    expect(r.data.provisions.adoptionDate[0].status).toBe('ambiguous');
    expect(r.data.provisions.adoptionDate[0].value).toBe('2010 or 2011');
  });
  it('T5 (v0.11.4) — a partial merge reports the positions still missing', () => {
    const cols = [1, 2, 3, 4, 5].map((n) => ({
      documentName: `Doc ${n}`, documentType: 'full plan document',
      effectiveDate: '2011-01-01', adoptionDate: '2010-12-15',
      phaseInPercent: null, phaseInAmount: null, phaseInNote: null,
      imageViewerDocumentNumbers: [],
    }));
    const state = JSON.parse(JSON.stringify(DEMO_R5_JSON));
    state.documentColumns = JSON.parse(JSON.stringify(cols));
    state.provisions.accrualFactor = [presentAns('1.5% of pay')];
    const payload = {
      documentColumns: JSON.parse(JSON.stringify(cols)),
      provisions: {
        accrualFactor: [presentAns('9.9% of pay'), presentAns('1.5% of pay'), presentAns('1.5% of pay')],
      },
    };
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(true);
    expect(r.data.provisions.accrualFactor[0].value).toBe('1.5% of pay');
    expect(r.data.provisions.accrualFactor[1].value).toBe('1.5% of pay');
    expect(r.data.provisions.accrualFactor[2].value).toBe('1.5% of pay');
    expect(r.data.provisions.accrualFactor[3].status).toBe('missing');
    expect(r.data.provisions.accrualFactor[4].status).toBe('missing');
    expect(r.data.provisions.accrualFactor[3].audit).toContain('merge: no answer for this document');
    expect(r.report.join(' ')).toContain('accrualFactor D4-D5');
    expect(r.coverage.find((c) => c.field === 'accrualFactor')?.missingDocIndexes).toEqual([3, 4]);
  });
  it('a payload missing-placeholder for a filled slot is skipped, not reported', () => {
    const state = stateWithMissing([['adoptionDate', 0]]);
    const payload = partialPayload(state, {
      adoptionDate: [presentAns('2010-12-15'), { status: 'missing', value: null }],
    });
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(true);
    // D2 adoptionDate is present in the demo; the payload's missing
    // placeholder for it is not an overwrite attempt.
    expect(r.ignored).toEqual([]);
    expect(r.filled.length).toBe(1);
  });
  it('refuses when documentColumns do not match — nothing merges', () => {
    const state = stateWithMissing([['adoptionDate', 0]]);
    const payload = partialPayload(state, { adoptionDate: [presentAns('2010-12-15')] });
    payload.documentColumns = payload.documentColumns.slice(0, 2); // wrong count
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(false);
    expect(r.data).toBeNull();
    expect(r.errors.join(' ')).toContain('do not match');
    const wrongName = partialPayload(state, { adoptionDate: [presentAns('2010-12-15')] });
    wrongName.documentColumns[1].documentName = 'A different document';
    const r2 = mergePartialR5Json(state, wrongName);
    expect(r2.ok).toBe(false);
    expect(r2.errors.join(' ')).toContain('D2');
  });
  it('refuses when a documentColumns list is absent', () => {
    const state = stateWithMissing([['adoptionDate', 0]]);
    const r = mergePartialR5Json(state, { provisions: { adoptionDate: [presentAns('2010-12-15')] } });
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toContain('documentColumns');
  });
  it('refuses the whole payload when one answer is invalid', () => {
    const state = stateWithMissing([['adoptionDate', 0], ['compensationUsed', 0]]);
    const payload = partialPayload(state, {
      adoptionDate: [presentAns('2010-12-15')],
      // present without a citation is invalid.
      compensationUsed: [{ status: 'present', value: 'Base pay', citation: null, note: null, audit: [] }],
    });
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(false);
    expect(r.data).toBeNull();
    expect(r.errors.join(' ')).toContain('citation');
    // Nothing merged, not even the valid adoptionDate answer.
    expect(state.provisions.adoptionDate[0].status).toBe('missing');
  });
  it('validatePartialAnswer accepts a valid CaseResult and rejects a bad status', () => {
    expect(validatePartialAnswer(presentAns('x'), 'w')).toEqual([]);
    expect(validatePartialAnswer({ status: 'bogus', value: 'x' }, 'w').length).toBeGreaterThan(0);
    expect(validatePartialAnswer({ status: 'notApplicable', value: 'something' }, 'w').length).toBeGreaterThan(0);
    expect(validatePartialAnswer({ status: 'missing', value: null }, 'w')).toEqual([]);
  });
  it('reports unknown fields instead of dropping them silently', () => {
    const state = stateWithMissing([['adoptionDate', 0]]);
    const payload = partialPayload(state, {
      adoptionDate: [presentAns('2010-12-15')],
      notAField: [{ status: 'present', value: 'x', citation: { document: 'd', page: 1, section: '1', imageViewerDocumentNumber: null }, note: null, audit: [] }],
    });
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(true);
    expect(r.report.join(' ')).toContain('notAField');
  });
  it('reports header keys in the payload as ignored', () => {
    const state = stateWithMissing([['adoptionDate', 0]]);
    const payload: any = partialPayload(state, { adoptionDate: [presentAns('2010-12-15')] });
    payload.planMetadata = { planName: 'Some other plan' };
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(true);
    expect(r.data.planMetadata.planName).toBe('Riverbend Manufacturing Pension Plan');
    expect(r.report.join(' ')).toContain('planMetadata');
  });
  it('accepts a legacy single-answer object as the D1 answer', () => {
    const state = stateWithMissing([['adoptionDate', 0]]);
    const payload = partialPayload(state, { adoptionDate: presentAns('2010-12-15') as any });
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(true);
    expect(r.filled.map((f) => f.field + ':' + f.docIndex)).toEqual(['adoptionDate:0']);
  });
  it('a filled adoptionDate also sets the document column (one authoritative date)', () => {
    const state = stateWithMissing([['adoptionDate', 0]]);
    state.documentColumns[0].adoptionDate = null;
    const payload = partialPayload(state, { adoptionDate: [presentAns('2010-12-15')] });
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(true);
    expect(r.data.documentColumns[0].adoptionDate).toBe('2010-12-15');
    expect(r.columnUpdates).toHaveLength(1);
    expect(r.columnUpdates[0].docIndex).toBe(0);
    expect(r.report.join(' ')).toContain('Adoption date D1');
    // The caller's data is untouched (merge works on a clone).
    expect(state.documentColumns[0].adoptionDate).toBeNull();
  });
  it('a filled adoptionDate in another date format is normalized into the column', () => {
    const state = stateWithMissing([['adoptionDate', 0]]);
    state.documentColumns[0].adoptionDate = null;
    const payload = partialPayload(state, { adoptionDate: [presentAns('12/15/2010')] });
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(true);
    expect(r.data.documentColumns[0].adoptionDate).toBe('2010-12-15');
  });
  it('a filled adoptionDate that is not a date leaves the column alone and says so', () => {
    const state = stateWithMissing([['adoptionDate', 0]]);
    state.documentColumns[0].adoptionDate = null;
    const payload = partialPayload(state, { adoptionDate: [presentAns('sometime in 2010')] });
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(true);
    expect(r.data.provisions.adoptionDate[0].value).toBe('sometime in 2010');
    expect(r.data.documentColumns[0].adoptionDate).toBeNull();
    expect(r.columnUpdates).toHaveLength(1);
    expect(r.columnUpdates[0].note).toContain('not a date');
    expect(r.report.join(' ')).toContain('not a date');
  });
  it('an ignored adoptionDate (slot already filled) never touches the column', () => {
    const state = stateWithMissing([]);
    const payload = partialPayload(state, { adoptionDate: [presentAns('1999-01-01')] });
    const r = mergePartialR5Json(state, payload);
    expect(r.ok).toBe(true);
    expect(r.columnUpdates).toEqual([]);
    expect(r.data.documentColumns[0].adoptionDate).toBe('2010-12-15');
  });
});

describe('unknown dates are null, never made up (v0.6.0)', () => {
  it('a flex skeleton has null dates and null phase-in fields', () => {
    const r = importFlexJson({ 'Plan Name': 'Riverbend', Case_No: '98765400' }, { sourceType: 'Other', sourceLabel: 'Other' });
    expect(r.data.documentColumns[0].effectiveDate).toBeNull();
    expect(r.data.documentColumns[0].adoptionDate).toBeNull();
    expect(r.data.documentColumns[0].phaseInPercent).toBeNull();
    expect(r.data.documentColumns[0].phaseInAmount).toBeNull();
    expect(r.data.documentColumns[0].phaseInNote).toBeNull();
  });
});
