// Tests for the flexible JSON import (flexImport.js).
// Payloads here are INVENTED (Riverbend, synthetic) — the OCR app's real
// schema is unknown, so these cover flat, nested, and R5-shape payloads,
// synonym mapping, unmapped keys, conflicts, and provenance-gated rates.
import { describe, expect, it } from 'vitest';
import {
  importFlexJson, flattenJson, flexNormalizeDate, flexNormalizeNumber,
  flexIsR5Json, loadSavedMappings, saveMapping,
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
    expect(r.data.provisions.adoptionDate.status).toBe('present');
    expect(r.data.provisions.adoptionDate.value).toBe('2010-12-15');
    expect(r.data.provisions.vestingScheduleDeferred.value).toContain('5-yr cliff');
    expect(r.data.provisions.defaultActuarialEquivalence.value).toContain('UP-1984');
    expect(r.data.provisions.majorityOwners.value).toBe('None');
    expect(r.data.provisions.adoptionDate.citation.document).toBe('PIP');
    expect(r.data.provisions.adoptionDate.audit[0]).toContain('PIP');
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
    expect(r.data.provisions.additionalProvisions.value).toBe('Accruals frozen 2020-01-01');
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
    expect(r.data.provisions.vestingScheduleDeferred.status).toBe('ambiguous');
    expect(r.data.provisions.vestingScheduleDeferred.note).toContain('disagree');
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
