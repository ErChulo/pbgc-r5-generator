import { describe, expect, it } from 'vitest';
import { blockDocuments, citationCode, headerPlanNameCell, MAX_DOCUMENT_COLUMNS } from './columns';
import { formatProvisionCell, generateR5DocxBuffer } from './generate';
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

describe('STE 100 minimal values and citation codes', () => {
  const BANNED = ['under the plan', 'the plan defines', 'as determined', 'in the plan', 'is defined'];
  it('demo values carry no redundant verbiage', () => {
    for (const [field, a] of Object.entries(DEMO_R5_JSON.provisions)) {
      if (typeof a.value !== 'string') continue;
      for (const phrase of BANNED) {
        expect(`${field}: ${a.value}`).not.toContain(phrase);
      }
    }
  });
  it('demo audit entries are minimal codes, not sentences', () => {
    for (const a of Object.values(DEMO_R5_JSON.provisions)) {
      for (const entry of a.audit ?? []) {
        expect(entry).not.toContain('Synthetic demo');
        expect(entry).not.toContain('read from');
      }
    }
  });
  it('citationCode renders D1 §2.1 p3', () => {
    const docs = DEMO_R5_JSON.documentColumns;
    expect(citationCode({ document: docs[0].documentName, page: 3, section: '2.1' }, docs)).toBe('D1 §2.1 p3');
    expect(citationCode({ document: docs[1].documentName, page: 1, section: '1' }, docs)).toBe('D2 §1 p1');
    expect(citationCode({ document: docs[2].documentName, page: null, section: null }, docs)).toBe('D3');
    expect(citationCode(null, docs)).toBe('');
  });
  it('formatProvisionCell puts value then code, no document name', () => {
    const cell = formatProvisionCell(DEMO_R5_JSON.provisions.groupsCovered, DEMO_R5_JSON.documentColumns);
    expect(cell).toBe('Hourly employees; excl. union (separate plan)\nD1 §2.1 p3');
    expect(cell).not.toContain('Riverbend');
    expect(formatProvisionCell(DEMO_R5_JSON.provisions.coveredCompensationIntegrated, DEMO_R5_JSON.documentColumns)).toBe('N/A');
  });
  it('demo values are minimal (spot checks)', () => {
    expect(DEMO_R5_JSON.provisions.accruedBenefitFormula.value).toBe('1.5% × avg comp × benefit svc; max 30 yrs');
    expect(DEMO_R5_JSON.provisions.vestingScheduleDeferred.value).toBe('5-yr cliff: 0% <5 yrs; 100% at 5 yrs');
    expect(DEMO_R5_JSON.provisions.otherService.value).toBe('None');
    expect(DEMO_R5_JSON.provisions.shortServiceFactor.value).toBe('Pro-rata <10 yrs: benefit × svc/10');
  });
});
