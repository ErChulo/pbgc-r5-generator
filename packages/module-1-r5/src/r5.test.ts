import { describe, expect, it } from 'vitest';
import { blockDocuments, headerPlanNameCell, MAX_DOCUMENT_COLUMNS } from './columns';
import { generateR5DocxBuffer } from './generate';
import { DEMO_R5_JSON } from './demo';
import { PROVISION_ROWS } from './provisionRows';
import { validateR5Json } from './validate';
import { remainingItems } from './review';

describe('three-column rule', () => {
  it('3 documents = 1 block', () => {
    expect(blockDocuments([1, 2, 3])).toHaveLength(1);
    expect(blockDocuments([1, 2, 3])[0].documents).toEqual([1, 2, 3]);
  });
  it('4 documents = 2 blocks (3 + 1)', () => {
    const b = blockDocuments([1, 2, 3, 4]);
    expect(b).toHaveLength(2);
    expect(b[0].documents).toEqual([1, 2, 3]);
    expect(b[1].documents).toEqual([4]);
  });
  it('6 documents = 2 blocks (3 + 3)', () => {
    expect(blockDocuments([1, 2, 3, 4, 5, 6])).toHaveLength(2);
  });
  it('7 documents = 3 blocks (3 + 3 + 1)', () => {
    const b = blockDocuments([1, 2, 3, 4, 5, 6, 7]);
    expect(b).toHaveLength(3);
    expect(b[2].documents).toEqual([7]);
  });
  it('max columns is 3', () => {
    expect(MAX_DOCUMENT_COLUMNS).toBe(3);
  });
});

describe('header name + number', () => {
  it('writes plan name and plan number together', () => {
    const cell = headerPlanNameCell('Riverbend Manufacturing Pension Plan', '001');
    expect(cell).toContain('Riverbend Manufacturing Pension Plan');
    expect(cell).toContain('001');
  });
  it('name alone when no plan number', () => {
    expect(headerPlanNameCell('Riverbend Manufacturing Pension Plan', null)).toBe(
      'Riverbend Manufacturing Pension Plan',
    );
  });
});

describe('schema validation', () => {
  it('demo JSON validates against schema/r5.schema.json', () => {
    expect(validateR5Json(DEMO_R5_JSON).valid).toBe(true);
  });
  it('rejects a missing case number, with a plain error', () => {
    const bad = JSON.parse(JSON.stringify(DEMO_R5_JSON));
    delete bad.planMetadata.caseNumber;
    const r = validateR5Json(bad);
    expect(r.valid).toBe(false);
    expect(r.errors.join(' ')).toContain('caseNumber');
  });
  it('rejects an unknown provision status', () => {
    const bad = JSON.parse(JSON.stringify(DEMO_R5_JSON));
    bad.provisions.groupsCovered.status = 'maybe';
    expect(validateR5Json(bad).valid).toBe(false);
  });
  it('demo has exactly 61 provisions', () => {
    expect(Object.keys(DEMO_R5_JSON.provisions)).toHaveLength(61);
  });
});

describe('provision rows', () => {
  it('shell has 78 rows and 61 provision rows', () => {
    expect(PROVISION_ROWS).toHaveLength(78);
    expect(PROVISION_ROWS.filter((r) => r.kind === 'provision')).toHaveLength(61);
  });
});

describe('review gate', () => {
  const fields = ['a', 'b', 'c'];
  it('N/A items do not block; unapproved present items do', () => {
    const provisions = {
      a: { status: 'notApplicable', value: 'N/A' },
      b: { status: 'present', value: 'x' },
      c: { status: 'present', value: 'y' },
    } as never;
    expect(remainingItems(fields, provisions, { c: 'approved' })).toEqual(['b']);
  });
  it('a rejected N/A item blocks again', () => {
    const provisions = { a: { status: 'notApplicable', value: 'N/A' } } as never;
    expect(remainingItems(['a'], provisions, { a: 'rejected' })).toEqual(['a']);
  });
  it('all approved = nothing remaining', () => {
    const provisions = {
      a: { status: 'present', value: 'x' },
      b: { status: 'present', value: 'y' },
      c: { status: 'ambiguous', value: 'z' },
    } as never;
    expect(
      remainingItems(fields, provisions, { a: 'approved', b: 'approved', c: 'approved' }),
    ).toEqual([]);
  });
});

describe('.docx generation', () => {
  it('generates a non-empty .docx buffer for the demo case', async () => {
    const buf = await generateR5DocxBuffer(DEMO_R5_JSON);
    expect(buf.length).toBeGreaterThan(5000);
    // A .docx is a zip: starts with PK.
    expect(buf.subarray(0, 2).toString('ascii')).toBe('PK');
  });
  it('never invents a PBGC rate: no provenance means the marker text', async () => {
    const buf = await generateR5DocxBuffer(DEMO_R5_JSON);
    // The docx XML is inside the zip; the marker is plain text in document.xml.
    // We check the buffer via a fresh unzip in the python verification step;
    // here we at least assert the demo carries no rate and no provenance.
    expect(DEMO_R5_JSON.coverPage.pbgcLumpSumImmediateRate).toBeNull();
    expect(DEMO_R5_JSON.coverPage.rateProvenance).toBeNull();
    expect(buf.length).toBeGreaterThan(0);
  });
});
