// Tests for document text extraction (extract.js).
// Fixtures are built in-test (no real plan identity): a minimal PDF is
// assembled by hand with FlateDecode streams, and the .docx test reads
// the Plan Summary Shell (a template, not a case file) when present.
import { describe, it, expect } from 'vitest';
import * as zlib from 'zlib';
import { inflate, inflateZlib, readZip, extractDocx, extractPdf, extractFile, findPdfStreams } from './extract.js';
import { loadShellDocx } from './vendorBinaries';

/** Assemble a PDF from object bodies (entries[0] unused; entries[n] is
 * object n). A string entry is a plain dict object; a {dict, data}
 * entry is a stream object. Offsets and xref are computed, so the
 * file is structurally valid. */
function assemblePdf(entries: Array<string | { dict: string; data: Buffer }>): Buffer {
  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n', 'latin1')];
  const offsets: number[] = [0];
  let len = parts[0].length;
  for (let n = 1; n < entries.length; n++) {
    const e = entries[n];
    offsets[n] = len;
    let chunk: Buffer;
    if (typeof e === 'string') chunk = Buffer.from(`${n} 0 obj\n${e}\nendobj\n`, 'latin1');
    else chunk = Buffer.concat([Buffer.from(`${n} 0 obj\n${e.dict}\nstream\n`, 'latin1'), e.data, Buffer.from('\nendstream\nendobj\n', 'latin1')]);
    parts.push(chunk);
    len += chunk.length;
  }
  const xref = len;
  let tail = `xref\n0 ${entries.length}\n0000000000 65535 f \n`;
  for (let n = 1; n < entries.length; n++) tail += String(offsets[n]).padStart(10, '0') + ' 00000 n \n';
  tail += `trailer\n<< /Size ${entries.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  parts.push(Buffer.from(tail, 'latin1'));
  return Buffer.concat(parts);
}

function onePageTwoStreamsPdf(): Buffer {
  const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n');
  const s2 = Buffer.from('BT /F1 12 Tf 100 680 Tm (The Pension shall be equal to 1.5 percent of Average Monthly Compensation) Tj ET\n');
  return assemblePdf([
    '',
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents [4 0 R 5 0 R] /Resources << /Font << /F1 6 0 R >> >> >>',
    { dict: `<< /Length ${s1.length} >>`, data: s1 },
    { dict: `<< /Length ${s2.length} >>`, data: s2 },
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]);
}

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
  it('reads the Plan Summary Shell .docx (template)', () => {
    // R3 (v0.11.4): the vendored shell, via the shared loader — the
    // same bytes as the external copy, with the .b64 fallback.
    const r = extractDocx(loadShellDocx());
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
    // R3 (v0.11.4): the vendored shell, via the shared loader.
    const entries = readZip(loadShellDocx());
    expect(Object.keys(entries)).toContain('word/document.xml');
    expect(Object.keys(entries)).toContain('word/styles.xml');
  });
});

describe('extractPdf — page-tree extraction (v0.9.0, P0-4)', () => {
  it('one page with two uncompressed streams gives exactly ONE page, no duplicated text', () => {
    // The reported case: a valid one-page PDF with two text streams.
    // The old scan matched "stream" inside "endstream", parsed a
    // phantom third stream spanning into the second stream, and
    // duplicated its text (and counted an extra page when the page
    // map was missing).
    const pdf = onePageTwoStreamsPdf();
    const r = extractPdf(new Uint8Array(pdf));
    expect(r.error).toBeNull();
    expect(r.pages).toBe(1);
    expect(r.pageNumbering).toBe('object');
    expect(r.pageVerified).toBe(true);
    expect(r.streamsWithText).toBe(2);
    expect(r.pageTexts.length).toBe(1);
    expect(r.pageTexts[0].page).toBe(1);
    expect(r.pageTexts[0].verified).toBe(true);
    expect(r.pageTexts[0].text).toContain('Normal Retirement Age is age 65');
    expect(r.pageTexts[0].text).toContain('1.5 percent of Average Monthly Compensation');
    expect((r.text.match(/1\.5 percent/g) || []).length).toBe(1);
    expect((r.text.match(/Normal Retirement Age is age 65/g) || []).length).toBe(1);
  });
  it('one page with two FlateDecode streams gives exactly ONE page, no duplicated text', () => {
    const s1 = zlib.deflateSync(Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n'));
    const s2 = zlib.deflateSync(Buffer.from('BT /F1 12 Tf 100 680 Tm (The Pension shall be equal to 1.5 percent of Average Monthly Compensation) Tj ET\n'));
    const pdf = assemblePdf([
      '',
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents [4 0 R 5 0 R] /Resources << /Font << /F1 6 0 R >> >> >>',
      { dict: `<< /Length ${s1.length} /Filter /FlateDecode >>`, data: s1 },
      { dict: `<< /Length ${s2.length} /Filter /FlateDecode >>`, data: s2 },
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]);
    const r = extractPdf(new Uint8Array(pdf));
    expect(r.error).toBeNull();
    expect(r.pages).toBe(1);
    expect(r.pageTexts.length).toBe(1);
    expect((r.text.match(/1\.5 percent/g) || []).length).toBe(1);
  });
  it('multi-page document: pages with several streams stay on their own page', () => {
    // Page 1: one stream. Page 2: two streams (one says its own page).
    // Page 3: one stream. Each stream's text appears exactly once, on
    // the page the tree says it belongs to.
    const p1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Page one: Normal Retirement Age is age 65) Tj ET\n');
    const p2a = Buffer.from('BT /F1 12 Tf 100 700 Tm (Page two, first stream: vesting schedule follows) Tj ET\n');
    const p2b = Buffer.from('BT /F1 12 Tf 100 680 Tm (This text is on page 2, second stream) Tj ET\n');
    const p3 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Page three: benefit formula follows) Tj ET\n');
    const pdf = assemblePdf([
      '',
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R 6 0 R 9 0 R] /Count 3 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 12 0 R >> >> >>',
      { dict: `<< /Length ${p1.length} >>`, data: p1 },
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents [7 0 R 8 0 R] /Resources << /Font << /F1 5 0 R >> >> >>',
      { dict: `<< /Length ${p2a.length} >>`, data: p2a },
      { dict: `<< /Length ${p2b.length} >>`, data: p2b },
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 10 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      { dict: `<< /Length ${p3.length} >>`, data: p3 },
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]);
    const r = extractPdf(new Uint8Array(pdf));
    expect(r.error).toBeNull();
    expect(r.pages).toBe(3);
    expect(r.pageNumbering).toBe('object');
    expect(r.firstTextPage).toBe(1);
    expect(r.pageTexts.length).toBe(3);
    expect(r.pageTexts.map((p) => p.page)).toEqual([1, 2, 3]);
    expect(r.pageTexts[0].text).toContain('Page one');
    expect(r.pageTexts[1].text).toContain('Page two, first stream');
    expect(r.pageTexts[1].text).toContain('This text is on page 2, second stream');
    expect(r.pageTexts[2].text).toContain('Page three');
    // Independently annotated page reference: the text that says it is
    // on page 2 maps to page 2.
    expect(r.pageTexts[1].text).toContain('page 2');
    expect(r.pageTexts[1].page).toBe(2);
    expect((r.text.match(/Page two, first stream/g) || []).length).toBe(1);
    expect((r.text.match(/second stream/g) || []).length).toBe(1);
    expect(r.text).toContain('\f'); // real pages are joined with form feeds
  });
  it('page order follows the /Kids tree, not the file order of the page objects', () => {
    // The second page's object comes FIRST in the file; the /Kids list
    // still says the first page is the other one. Tree order wins.
    const a = Buffer.from('BT /F1 12 Tf 100 700 Tm (First page in the tree: Normal Retirement Age is age 65) Tj ET\n');
    const b = Buffer.from('BT /F1 12 Tf 100 700 Tm (Second page in the tree: vesting schedule follows) Tj ET\n');
    const pdf = assemblePdf([
      '',
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [6 0 R 3 0 R] /Count 2 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      { dict: `<< /Length ${b.length} >>`, data: b },
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 7 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      { dict: `<< /Length ${a.length} >>`, data: a },
    ]);
    const r = extractPdf(new Uint8Array(pdf));
    expect(r.error).toBeNull();
    expect(r.pages).toBe(2);
    expect(r.pageTexts.length).toBe(2);
    expect(r.pageTexts[0].page).toBe(1);
    expect(r.pageTexts[0].text).toContain('First page in the tree');
    expect(r.pageTexts[1].page).toBe(2);
    expect(r.pageTexts[1].text).toContain('Second page in the tree');
  });
  it('a stream without /Length still extracts, once, from its endstream', () => {
    const s = Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n');
    const pdf = assemblePdf([
      '',
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      { dict: '<< >>', data: s },
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]);
    const r = extractPdf(new Uint8Array(pdf));
    expect(r.error).toBeNull();
    expect(r.pages).toBe(1);
    expect(r.pageTexts.length).toBe(1);
    expect((r.text.match(/Normal Retirement Age is age 65/g) || []).length).toBe(1);
  });
  it('compressed structure with no visible page tree reports unknown pages, never inferred numbers', () => {
    // An /ObjStm object hides the page tree, and no /Type /Page is
    // visible in the raw bytes. The text still extracts, but no page
    // number is claimed: pages null, page null, no form feeds (so the
    // scraper cannot count sequential pages and invent citations).
    const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n');
    const s2 = Buffer.from('BT /F1 12 Tf 100 680 Tm (The Pension shall be equal to 1.5 percent of Average Monthly Compensation) Tj ET\n');
    const objStm = zlib.deflateSync(Buffer.from('3 0 6 0 0 0 0 0 0 0 '));
    const pdf = assemblePdf([
      '',
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Sheet /Parent 2 0 R /Contents 4 0 R >>',
      { dict: `<< /Length ${s1.length} >>`, data: s1 },
      { dict: `<< /Length ${s2.length} >>`, data: s2 },
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      { dict: `<< /Type /ObjStm /N 1 /First 4 /Length ${objStm.length} /Filter /FlateDecode >>`, data: objStm },
    ]);
    const r = extractPdf(new Uint8Array(pdf));
    expect(r.error).toBeNull();
    expect(r.compressedStructure).toBe(true);
    expect(r.pageNumbering).toBe('unknown');
    expect(r.pageVerified).toBe(false);
    expect(r.pages).toBeNull();
    expect(r.firstTextPage).toBeNull();
    expect(r.pageTexts.length).toBe(1);
    expect(r.pageTexts[0].page).toBeNull();
    expect(r.text).toContain('Normal Retirement Age is age 65');
    expect(r.text).toContain('1.5 percent of Average Monthly Compensation');
    expect(r.text).not.toContain('\f');
    expect((r.text.match(/1\.5 percent/g) || []).length).toBe(1);
  });
  it('findPdfStreams finds each stream once, by object — no phantom from endstream', () => {
    const pdf = onePageTwoStreamsPdf();
    const latin = pdf.toString('latin1');
    const found = findPdfStreams(latin, new Uint8Array(pdf));
    expect(found.length).toBe(2);
    expect(found.map((f) => f.obj)).toEqual([4, 5]);
    expect(found[0].raw.length).toBeGreaterThan(0);
    expect(found[1].raw.length).toBeGreaterThan(0);
  });

  // --- Defect 5 (v0.10.0): indirect /Contents, indirect /Kids, inherited
  // /Contents, and the scan fallback. Each case is a valid PDF structure
  // the v0.9.0 extractor mishandles: the page map points at the wrong
  // object (or at no object), so real pages are mis-numbered or the
  // whole map is dropped and sequential numbers are invented instead.
  it('an indirect /Contents array resolves to the page streams — one page, not two', () => {
    // /Contents 6 0 R where object 6 is the array [4 0 R 5 0 R].
    // v0.9.0 mapped stream 6 (not a stream at all), so neither real
    // stream was covered and the one-page PDF came back as two
    // stream-order pages.
    const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n');
    const s2 = Buffer.from('BT /F1 12 Tf 100 680 Tm (The Pension shall be equal to 1.5 percent of Average Monthly Compensation) Tj ET\n');
    const pdf = assemblePdf([
      '',
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> >> >>',
      { dict: `<< /Length ${s1.length} >>`, data: s1 },
      { dict: `<< /Length ${s2.length} >>`, data: s2 },
      '[4 0 R 5 0 R]',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]);
    const r = extractPdf(new Uint8Array(pdf));
    expect(r.error).toBeNull();
    expect(r.pages).toBe(1);
    expect(r.pageNumbering).toBe('object');
    expect(r.pageVerified).toBe(true);
    expect(r.streamsWithText).toBe(2);
    expect(r.pageTexts.length).toBe(1);
    expect(r.pageTexts[0].page).toBe(1);
    expect(r.pageTexts[0].verified).toBe(true);
    expect(r.pageTexts[0].text).toContain('Normal Retirement Age is age 65');
    expect(r.pageTexts[0].text).toContain('1.5 percent of Average Monthly Compensation');
    expect((r.text.match(/1\.5 percent/g) || []).length).toBe(1);
  });
  it('mixed direct and indirect /Contents across pages, with an annotated page reference', () => {
    // Page 1: /Contents 7 0 R, where object 7 is the array [4 0 R 5 0 R].
    // Page 2: /Contents 8 0 R, a single indirect reference to a stream.
    // Page 2's own text says it is on page 2 — it must map to page 2.
    const p1a = Buffer.from('BT /F1 12 Tf 100 700 Tm (Page one, first stream: Normal Retirement Age is age 65) Tj ET\n');
    const p1b = Buffer.from('BT /F1 12 Tf 100 680 Tm (Page one, second stream: the pension formula follows) Tj ET\n');
    const p2 = Buffer.from('BT /F1 12 Tf 100 700 Tm (This text is on page 2: vesting schedule follows) Tj ET\n');
    const pdf = assemblePdf([
      '',
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 7 0 R /Resources << /Font << /F1 9 0 R >> >> >>',
      { dict: `<< /Length ${p1a.length} >>`, data: p1a },
      { dict: `<< /Length ${p1b.length} >>`, data: p1b },
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 8 0 R /Resources << /Font << /F1 9 0 R >> >> >>',
      '[4 0 R 5 0 R]',
      { dict: `<< /Length ${p2.length} >>`, data: p2 },
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]);
    const r = extractPdf(new Uint8Array(pdf));
    expect(r.error).toBeNull();
    expect(r.pages).toBe(2);
    expect(r.pageNumbering).toBe('object');
    expect(r.pageTexts.map((p) => p.page)).toEqual([1, 2]);
    expect(r.pageTexts[0].text).toContain('Page one, first stream');
    expect(r.pageTexts[0].text).toContain('Page one, second stream');
    expect(r.pageTexts[1].page).toBe(2);
    expect(r.pageTexts[1].text).toContain('This text is on page 2');
    expect((r.text.match(/Page one, first stream/g) || []).length).toBe(1);
  });
  it('an indirect /Kids array follows the tree order, not the file order', () => {
    // /Kids 9 0 R where object 9 is [6 0 R 3 0 R]: the second page's
    // object comes first in the file, but the tree says it is page 2.
    // v0.9.0 could not read the indirect /Kids at all, fell back to
    // the file-order scan, and numbered the pages backwards.
    const a = Buffer.from('BT /F1 12 Tf 100 700 Tm (First page in the tree: Normal Retirement Age is age 65) Tj ET\n');
    const b = Buffer.from('BT /F1 12 Tf 100 700 Tm (Second page in the tree: vesting schedule follows) Tj ET\n');
    const pdf = assemblePdf([
      '',
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids 9 0 R /Count 2 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      { dict: `<< /Length ${b.length} >>`, data: b },
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 7 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      { dict: `<< /Length ${a.length} >>`, data: a },
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      '[6 0 R 3 0 R]',
    ]);
    const r = extractPdf(new Uint8Array(pdf));
    expect(r.error).toBeNull();
    expect(r.pages).toBe(2);
    expect(r.pageNumbering).toBe('object');
    expect(r.pageTexts[0].page).toBe(1);
    expect(r.pageTexts[0].text).toContain('First page in the tree');
    expect(r.pageTexts[1].page).toBe(2);
    expect(r.pageTexts[1].text).toContain('Second page in the tree');
  });
  it('a /Contents inherited from the /Pages node maps the page', () => {
    // The /Page object carries no /Contents of its own; the parent
    // /Pages node does. Per the PDF spec /Contents is inheritable.
    // v0.9.0 mapped no stream to the page and fell back to
    // stream-order numbering.
    const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n');
    const pdf = assemblePdf([
      '',
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>',
      { dict: `<< /Length ${s1.length} >>`, data: s1 },
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]);
    const r = extractPdf(new Uint8Array(pdf));
    expect(r.error).toBeNull();
    expect(r.pages).toBe(1);
    expect(r.pageNumbering).toBe('object');
    expect(r.pageTexts.length).toBe(1);
    expect(r.pageTexts[0].page).toBe(1);
    expect(r.pageTexts[0].verified).toBe(true);
    expect(r.pageTexts[0].text).toContain('Normal Retirement Age is age 65');
  });
  it('the scan fallback survives a blank page with no /Contents — and never presents its numbers as verified', () => {
    // The /Pages node lists a /Kids object that is not in the file, so
    // the tree cannot be walked and the file-order scan is the only
    // map. Page 2 is blank (no /Contents) and page 1's /Contents is
    // an indirect array. v0.9.0 returned null for the whole map on
    // the blank page, and the text page fell back to stream-order
    // numbering.
    // REGRESSION (v0.10.0, defect 5): v0.10.0 first labelled this
    // scan-built map pageNumbering 'object' with verified true — a
    // file-order estimate presented as a tree-verified page number.
    // The numbers are still assigned from the scan (best estimate,
    // in file order) and the text is intact, but the result says
    // 'scan' with verified false, so no citation trusts them.
    const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n');
    const pdf = assemblePdf([
      '',
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [9 0 R] /Count 2 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>',
      '[7 0 R]',
      { dict: `<< /Length ${s1.length} >>`, data: s1 },
    ]);
    const r = extractPdf(new Uint8Array(pdf));
    expect(r.error).toBeNull();
    expect(r.pages).toBe(2);
    expect(r.pageNumbering).toBe('scan');
    expect(r.pageVerified).toBe(false);
    expect(r.pageTexts.length).toBe(1);
    expect(r.pageTexts[0].page).toBe(1);
    expect(r.pageTexts[0].verified).toBe(false);
    expect(r.pageTexts[0].text).toContain('Normal Retirement Age is age 65');
  });
});

describe('extractPdf strips XML-illegal control characters (v0.11.4-rc.4, R1)', () => {
  // A font without a ToUnicode map often gives such codes: octal
  // escapes in a Tj string that decode to C0 controls.
  function controlCharPdf(): Buffer {
    const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal retirement age\\002 means age 65\\013 here) Tj ET\n');
    return assemblePdf([
      '',
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      { dict: `<< /Length ${s1.length} >>`, data: s1 },
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]);
  }
  const ILLEGAL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/;
  it('keeps the words, drops the control characters', () => {
    const r = extractPdf(new Uint8Array(controlCharPdf()));
    expect(r.error).toBeNull();
    expect(r.text).toContain('Normal retirement age');
    expect(r.text).toContain('means age 65');
    expect(r.text).toContain('here');
    expect(r.text).not.toMatch(ILLEGAL);
  });
  it('the structural form-feed page joiner still survives', () => {
    // Two pages with text on both: the extractor joins them with a
    // form feed, which the scraper reads as a page break. That
    // structural \f must survive — only content \f becomes a space.
    const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (First page text here.) Tj ET\n');
    const s2 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Second page text here.) Tj ET\n');
    const pdf = assemblePdf([
      '',
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      { dict: `<< /Length ${s1.length} >>`, data: s1 },
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 7 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      { dict: `<< /Length ${s2.length} >>`, data: s2 },
    ]);
    const r = extractPdf(new Uint8Array(pdf));
    expect(r.error).toBeNull();
    expect(r.pages).toBe(2);
    expect(r.text).toContain('First page text here.');
    expect(r.text).toContain('Second page text here.');
    expect(r.text).toContain('\f'); // page break between the two pages
    expect(r.text.replace(/\f/g, '')).not.toMatch(ILLEGAL);
  });
  it('extractFile returns the same cleaned text', () => {
    const r = extractFile(new Uint8Array(controlCharPdf()), 'plan.pdf');
    expect(r.error).toBeNull();
    expect(r.text).not.toMatch(ILLEGAL);
    expect(r.text).toContain('Normal retirement age');
  });
});
