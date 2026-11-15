// Tests for document text extraction (extract.js).
// Fixtures are built in-test (no real plan identity): a minimal PDF is
// assembled by hand with FlateDecode streams, and the .docx test reads
// the Plan Summary Shell (a template, not a case file) when present.
import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as zlib from 'zlib';
import { inflate, inflateZlib, readZip, extractDocx, extractPdf, extractFile } from './extract.js';

function makeTextPdf(): Buffer {
  // One page, two FlateDecode content streams: literal Tj, TJ array,
  // a hex (UTF-16BE) string, and an octal escape. Plus an image-only
  // second page with no text operators.
  const stream1 = Buffer.concat([
    Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj 0 -20 Td (and 5 years of service.) Tj ET\n'),
    Buffer.from('BT 100 660 Tm [(The Pension shall be equal to ) -50 (1.5 percent of Average Monthly Compensation) ] TJ ET\n'),
    Buffer.from('BT 100 640 Tm <004100760065007200610067006500> Tj ET\n'), // "Average" in UTF-16BE
    Buffer.from('BT 100 620 Tm (Vesting: 5\\055year cliff.) Tj ET\n'), // \055 = '-'
  ]);
  const stream2 = Buffer.from('q 612 792 re W n /Im0 Do Q\n'); // image only
  const c1 = zlib.deflateSync(stream1);
  const c2 = zlib.deflateSync(stream2);
  const objects: string[] = [];
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = '<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>';
  objects[3] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>';
  objects[4] = `<< /Length ${c1.length} /Filter /FlateDecode >>`;
  objects[5] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objects[6] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 7 0 R >>';
  objects[7] = `<< /Length ${c2.length} /Filter /FlateDecode >>`;
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let n = 1; n <= 7; n++) {
    offsets[n] = Buffer.byteLength(pdf);
    if (n === 4) pdf += `4 0 obj\n${objects[4]}\nstream\n` + c1.toString('latin1') + '\nendstream\nendobj\n';
    else if (n === 7) pdf += `7 0 obj\n${objects[7]}\nstream\n` + c2.toString('latin1') + '\nendstream\nendobj\n';
    else pdf += `${n} 0 obj\n${objects[n]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 8\n0000000000 65535 f \n`;
  for (let n = 1; n <= 7; n++) pdf += String(offsets[n]).padStart(10, '0') + ' 00000 n \n';
  pdf += `trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

describe('inflate', () => {
  it('round-trips raw deflate and zlib data from Node zlib', () => {
    const plain = Buffer.from('The quick brown fox jumps over the lazy dog. '.repeat(40), 'utf8');
    expect(Buffer.from(inflate(zlib.deflateRawSync(plain))).toString('utf8')).toBe(plain.toString('utf8'));
    expect(Buffer.from(inflateZlib(zlib.deflateSync(plain))).toString('utf8')).toBe(plain.toString('utf8'));
    // level 0 = stored blocks inside a zlib wrapper: inflateZlib, not raw inflate.
    expect(Buffer.from(inflateZlib(zlib.deflateSync(plain, { level: 0 }))).toString('utf8')).toBe(plain.toString('utf8'));
  });
});

describe('extractDocx', () => {
  it('reads the Plan Summary Shell .docx (template) when present', () => {
    const p = '/home/hatch/workspace/pbgc_review/r5/Plan_Summary_Shell.docx';
    if (!fs.existsSync(p)) return; // template not on this machine — skip, do not fail
    const r = extractDocx(new Uint8Array(fs.readFileSync(p)));
    expect(r.error).toBeNull();
    expect(r.chars).toBeGreaterThan(2000); // shell is mostly table labels: 2,760 chars
    for (const label of ['Plan Summary', 'Participation', 'Retirement Eligibility', 'Top-Heavy', 'Actuarial Equivalence']) {
      expect(r.text).toContain(label);
    }
  });
  it('rejects non-ZIP bytes with a plain-language error, not a throw', () => {
    const r = extractDocx(new Uint8Array(Buffer.from('hello, not a docx', 'utf8')));
    expect(r.text).toBe('');
    expect(r.error).toMatch(/Could not read this \.docx/);
  });
});

describe('extractPdf', () => {
  it('extracts literal, TJ-array, hex and octal text from a text-based PDF', () => {
    const r = extractPdf(new Uint8Array(makeTextPdf()));
    expect(r.error).toBeNull();
    expect(r.pages).toBe(2);
    expect(r.text).toContain('Normal Retirement Age is age 65');
    expect(r.text).toContain('5 years of service');
    expect(r.text).toContain('1.5 percent of Average Monthly Compensation');
    expect(r.text).toContain('Average');
    expect(r.text).toContain('Vesting: 5-year cliff.');
  });
  it('reassembles fragments in visual reading order, not content-stream order', () => {
    // An OCR layer draws a two-column table column by column: the right
    // column ("Percent") is drawn first in the stream, the left column
    // ("Years") second. Stream order would read "Percent Years".
    // (Real OCR layers put the size in the text matrix, "/F1 1 Tf" with
    // Tm "12 0 0 12 x y" — the 6-number Tm is required; a 2-number Tm
    // is not a Tm at all and leaves the position at 0,0.)
    const stream = Buffer.from(
      'BT /F1 1 Tf 12 0 0 12 300 700 Tm (Percent) Tj ET\n' +
      'BT /F1 1 Tf 12 0 0 12 100 700 Tm (Years) Tj ET\n',
    );
    const c = zlib.deflateSync(stream);
    const pdf = '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n4 0 obj\n<< /Length ' + c.length + ' /Filter /FlateDecode >>\nstream\n' + c.toString('latin1') + '\nendstream\nendobj\n5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n';
    const r = extractPdf(new Uint8Array(Buffer.from(pdf, 'latin1')));
    expect(r.error).toBeNull();
    expect(r.text).toContain('Years Percent');
    expect(r.text).not.toContain('Percent Years');
  });
  it('reads Td offsets in glyph-space units, not device points', () => {
    // "-30.273 -0.91 Td" is a kerning nudge: 30.273 glyph units at 12pt
    // is 0.36pt, not 30pt. Reading it as points used to move "Employer"
    // ~30pt left, past "from", so the line read "derived Employer from".
    const stream = Buffer.from(
      'BT /F1 1 Tf 12 0 0 12 100 700 Tm (derived) Tj -30.273 -0.91 Td (Employer) Tj ET\n' +
      'BT /F1 1 Tf 12 0 0 12 130 700 Tm (from) Tj ET\n',
    );
    const c = zlib.deflateSync(stream);
    const pdf = '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n4 0 obj\n<< /Length ' + c.length + ' /Filter /FlateDecode >>\nstream\n' + c.toString('latin1') + '\nendstream\nendobj\n5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n';
    const r = extractPdf(new Uint8Array(Buffer.from(pdf, 'latin1')));
    expect(r.error).toBeNull();
    expect(r.text).toContain('derived from Employer');
    expect(r.text).not.toContain('derived Employer from');
  });
  it('reports an image-only PDF honestly instead of inventing text', () => {
    const img = Buffer.concat([
      Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>\nendobj\n4 0 obj\n<< /Length 20 >>\nstream\nq /Im0 Do Q\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n'),
    ]);
    const r = extractPdf(new Uint8Array(img));
    expect(r.text).toBe('');
    expect(r.error).toMatch(/No text layer/);
  });
  it('dispatches by extension and rejects unknown types', () => {
    const r = extractFile(new Uint8Array(Buffer.from('x', 'utf8')), 'plan.xlsx');
    expect(r.error).toMatch(/Unsupported file type/);
  });
  it('attaches real page numbers from the page objects (v0.8.0)', () => {
    // Two text pages with distinct text. Page 1 writes /Contents BEFORE
    // /Type in its dict (the St. Rose shape); page 2 writes /Type first.
    const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Page one text: Normal Retirement Age is age 65) Tj ET\n');
    const s2 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Page two text: vesting schedule follows) Tj ET\n');
    const c1 = zlib.deflateSync(s1);
    const c2 = zlib.deflateSync(s2);
    const objects: string[] = [];
    objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objects[2] = '<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>';
    objects[3] = '<< /Contents 4 0 R /Parent 2 0 R /MediaBox [0 0 612 792] /Type /Page /Resources << /Font << /F1 5 0 R >> >> >>';
    objects[4] = `<< /Length ${c1.length} /Filter /FlateDecode >>`;
    objects[5] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
    objects[6] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 7 0 R /Resources << /Font << /F1 5 0 R >> >> >>';
    objects[7] = `<< /Length ${c2.length} /Filter /FlateDecode >>`;
    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [0];
    for (let n = 1; n <= 7; n++) {
      offsets[n] = Buffer.byteLength(pdf);
      if (n === 4) pdf += `4 0 obj\n${objects[4]}\nstream\n` + c1.toString('latin1') + '\nendstream\nendobj\n';
      else if (n === 7) pdf += `7 0 obj\n${objects[7]}\nstream\n` + c2.toString('latin1') + '\nendstream\nendobj\n';
      else pdf += `${n} 0 obj\n${objects[n]}\nendobj\n`;
    }
    const xref = Buffer.byteLength(pdf);
    pdf += `xref\n0 8\n0000000000 65535 f \n`;
    for (let n = 1; n <= 7; n++) pdf += String(offsets[n]).padStart(10, '0') + ' 00000 n \n';
    pdf += `trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const r = extractPdf(new Uint8Array(Buffer.from(pdf, 'latin1')));
    expect(r.error).toBeNull();
    expect(r.pages).toBe(2);
    expect(r.pageNumbering).toBe('object');
    expect(r.firstTextPage).toBe(1);
    expect(r.pageTexts.length).toBe(2);
    expect(r.pageTexts[0].page).toBe(1);
    expect(r.pageTexts[0].text).toContain('Page one text');
    expect(r.pageTexts[1].page).toBe(2);
    expect(r.pageTexts[1].text).toContain('Page two text');
    expect(r.text).toContain('\f'); // pages joined with a form feed
  });
  it('labels stream-order numbering honestly when no /Type /Page objects exist', () => {
    const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (First stream text) Tj ET\n');
    const s2 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Second stream text) Tj ET\n');
    const c1 = zlib.deflateSync(s1);
    const c2 = zlib.deflateSync(s2);
    const objects: string[] = [];
    objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objects[2] = '<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>';
    objects[3] = '<< /Type /Sheet /Parent 2 0 R /Contents 4 0 R >>'; // not /Page
    objects[4] = `<< /Length ${c1.length} /Filter /FlateDecode >>`;
    objects[5] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
    objects[6] = '<< /Type /Sheet /Parent 2 0 R /Contents 7 0 R >>'; // not /Page
    objects[7] = `<< /Length ${c2.length} /Filter /FlateDecode >>`;
    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [0];
    for (let n = 1; n <= 7; n++) {
      offsets[n] = Buffer.byteLength(pdf);
      if (n === 4) pdf += `4 0 obj\n${objects[4]}\nstream\n` + c1.toString('latin1') + '\nendstream\nendobj\n';
      else if (n === 7) pdf += `7 0 obj\n${objects[7]}\nstream\n` + c2.toString('latin1') + '\nendstream\nendobj\n';
      else pdf += `${n} 0 obj\n${objects[n]}\nendobj\n`;
    }
    const xref = Buffer.byteLength(pdf);
    pdf += `xref\n0 8\n0000000000 65535 f \n`;
    for (let n = 1; n <= 7; n++) pdf += String(offsets[n]).padStart(10, '0') + ' 00000 n \n';
    pdf += `trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const r = extractPdf(new Uint8Array(Buffer.from(pdf, 'latin1')));
    expect(r.error).toBeNull();
    expect(r.pages).toBe(2);
    expect(r.pageNumbering).toBe('stream-order');
    expect(r.pageTexts.length).toBe(2);
    expect(r.pageTexts[0].page).toBe(1);
    expect(r.pageTexts[1].page).toBe(2);
    expect(r.pageTexts[0].text).toContain('First stream text');
    expect(r.pageTexts[1].text).toContain('Second stream text');
  });
  it('never fabricates a page for .docx (pages null)', () => {
    const r = extractDocx(new Uint8Array(Buffer.from('hello, not a docx', 'utf8')));
    expect(r.pages).toBeNull();
  });
});

describe('readZip', () => {
  it('lists the shell .docx entries', () => {
    const p = '/home/hatch/workspace/pbgc_review/r5/Plan_Summary_Shell.docx';
    if (!fs.existsSync(p)) return;
    const entries = readZip(new Uint8Array(fs.readFileSync(p)));
    expect(Object.keys(entries)).toContain('word/document.xml');
    expect(Object.keys(entries)).toContain('word/styles.xml');
  });
});
