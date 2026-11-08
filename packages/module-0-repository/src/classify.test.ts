import { describe, expect, it } from 'vitest';
import { classifyDocument, sortDocumentsOldestFirst } from './classify';

describe('Module 0 classify', () => {
  it('classifies an amendment by file name', () => {
    const r = classifyDocument('Amendment No. 1 — 2020-01-01.pdf');
    expect(r.value?.documentType).toBe('amendment');
    expect(r.value?.effectiveDate).toBe('2020-01-01');
  });
  it('classifies a restatement by file name', () => {
    const r = classifyDocument('Restatement 2023-01-01.docx');
    expect(r.value?.documentType).toBe('restatement');
  });
  it('returns ok:false with an error for an unclassifiable file', () => {
    const r = classifyDocument('scan001.pdf');
    expect(r.ok).toBe(false);
    expect(r.errors.length).toBeGreaterThan(0);
    expect(r.value?.documentType).toBe('other');
  });
  it('sorts documents oldest first', () => {
    const docs = sortDocumentsOldestFirst([
      { effectiveDate: '2023-01-01' },
      { effectiveDate: '2011-01-01' },
      { effectiveDate: '2020-01-01' },
    ]);
    expect(docs.map((d) => d.effectiveDate)).toEqual(['2011-01-01', '2020-01-01', '2023-01-01']);
  });
});
