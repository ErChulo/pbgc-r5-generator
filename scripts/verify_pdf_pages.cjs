/* PDF page acceptance harness (v0.10.0, P0-4 + defect 5) — runs the extractor from
 * the BUILT single HTML file's own code (r5-generator.html, or the path
 * in argv[2]) on hand-built PDF fixtures. No real plan identity: every
 * fixture is assembled here from invented text.
 *   node scripts/verify_pdf_pages.cjs [path/to/r5-generator.html]
 *
 * What it checks:
 *  1. one page, two uncompressed streams -> exactly ONE page, no
 *     duplicated text (the reported bug: the old scan matched
 *     "stream" inside "endstream" and parsed a phantom third stream)
 *  2. one page, two FlateDecode streams -> exactly ONE page, no dup
 *  3. multi-page, pages with several streams -> each stream's text on
 *     its own page, once; a PDF whose text states its own page
 *     ("page 2" text on the second page) maps to page 2
 *  4. page order follows the /Kids tree, not the file order of the
 *     page objects
 *  5. a stream without /Length still extracts once, from endstream
 *  6. compressed structure with no visible page tree (/ObjStm) ->
 *     pageNumbering 'unknown', pages null, page null, no form feeds
 *     (never an inferred number presented as verified)
 *  7. findPdfStreams finds each stream once, by object
 *  8. the two sample PDFs still extract (St. Rose: 71 real pages;
 *     Blond: text intact, pages unknown) when the files are present
 *  9. (v0.10.0, defect 5) /Contents as an indirect reference to an
 *     array of stream references -> the array resolves, one page,
 *     object numbering (the v0.9.0 bug: the array object itself was
 *     mapped as if it were a stream, so a one-page PDF came back
 *     as two stream-order pages)
 * 10. (v0.10.0, defect 5) multi-page with mixed direct/indirect
 *     /Contents: page 1 via an indirect array, page 2 via a single
 *     indirect stream reference; page 2's own text ("page 2") maps
 *     to page 2
 * 11. (v0.10.0, defect 5) /Kids as an indirect reference to an array
 *     -> the tree order wins over the file order of the page objects
 * 12. (v0.10.0, defect 5) /Contents inherited from the /Pages node
 *     (a page with none of its own) maps the page, verified
 * 13. (v0.10.0, defect 5) the scan fallback survives a blank page
 *     with no /Contents: the blank page counts, the text page keeps
 *     its number (the v0.9.0 bug: one blank page dropped the whole map)
 * 14. (v0.11.0, P0) full browser workflow — verified one-page PDF:
 *     upload through bindStep (the real file-input handler) stores
 *     pageMetadata; runScraper passes it to the pipeline; the §3.01
 *     citation carries page 1 through reconciliation, review, the
 *     DOCX cell ('D1 §3.01 p1'), and the contribution export.
 * 15. (v0.11.0, P0) full browser workflow — unverified scan PDF:
 *     the §3.01 citation page stays null, the reviewer must verify
 *     it, and final generation is blocked with citation-page-unknown.
 * 16. (v0.11.0, P0) full browser workflow — verified two-page PDF:
 *     a provision on the second page cites page 2.
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const htmlPath = process.argv[2] || path.join(ROOT, 'r5-generator.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('PASS  ' + name); }
  else { failed++; console.log('FAIL  ' + name + (extra ? ' :: ' + extra : '')); }
}

/* ---- minimal vm context: the extractor needs no DOM ---- */
const ctx = {
  console, TextEncoder, TextDecoder,
  atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  setTimeout: () => 0, clearTimeout: () => {},
  Blob: class { constructor(parts, opts) { this.parts = parts; this.type = (opts && opts.type) || ''; } },
  URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
  navigator: { userAgent: 'node-harness' },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  document: {
    addEventListener() {}, getElementById() { return null; },
    querySelectorAll() { return []; }, querySelector() { return null; },
    createElement() { return { style: {}, setAttribute() {}, addEventListener() {} }; },
  },
  FileReader: class { readAsArrayBuffer() {} },
  crypto: require('node:crypto').webcrypto,
};
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(script, ctx);
const X = ctx.R5.extract;
if (!X || typeof X.extractPdf !== 'function') {
  console.log('FAIL  R5.extract.extractPdf is not exposed by ' + htmlPath);
  process.exit(1);
}

/* ---- fixture builder: objects, offsets and xref computed ---- */
function assemblePdf(entries) {
  const parts = [Buffer.from('%PDF-1.4\n', 'latin1')];
  const offsets = [0];
  let len = parts[0].length;
  for (let n = 1; n < entries.length; n++) {
    const e = entries[n];
    offsets[n] = len;
    let chunk;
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
function pdfOf(entries) { return new Uint8Array(assemblePdf(entries)); }
function count(text, sub) { return (text.match(new RegExp(sub.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length; }

/* 1. one page, two UNCOMPRESSED streams (the reported case) */
{
  const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n');
  const s2 = Buffer.from('BT /F1 12 Tf 100 680 Tm (The Pension shall be equal to 1.5 percent of Average Monthly Compensation) Tj ET\n');
  const r = X.extractPdf(pdfOf([
    '',
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents [4 0 R 5 0 R] /Resources << /Font << /F1 6 0 R >> >> >>',
    { dict: `<< /Length ${s1.length} >>`, data: s1 },
    { dict: `<< /Length ${s2.length} >>`, data: s2 },
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]));
  check('1. one page, two streams: no error', r.error === null, r.error);
  check('1. one page, two streams: exactly ONE page', r.pages === 1, 'pages=' + r.pages);
  check('1. one page, two streams: pageNumbering object', r.pageNumbering === 'object', r.pageNumbering);
  check('1. one page, two streams: 2 streams with text', r.streamsWithText === 2, 'streams=' + r.streamsWithText);
  check('1. one page, two streams: one page entry', r.pageTexts.length === 1, 'entries=' + r.pageTexts.length);
  check('1. one page, two streams: page 1', r.pageTexts[0] && r.pageTexts[0].page === 1);
  check('1. one page, two streams: no duplicated text', count(r.text, '1.5 percent') === 1 && count(r.text, 'Normal Retirement Age is age 65') === 1, JSON.stringify(r.text));
}

/* 2. one page, two FlateDecode streams */
{
  const s1 = zlib.deflateSync(Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n'));
  const s2 = zlib.deflateSync(Buffer.from('BT /F1 12 Tf 100 680 Tm (The Pension shall be equal to 1.5 percent of Average Monthly Compensation) Tj ET\n'));
  const r = X.extractPdf(pdfOf([
    '',
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents [4 0 R 5 0 R] /Resources << /Font << /F1 6 0 R >> >> >>',
    { dict: `<< /Length ${s1.length} /Filter /FlateDecode >>`, data: s1 },
    { dict: `<< /Length ${s2.length} /Filter /FlateDecode >>`, data: s2 },
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]));
  check('2. FlateDecode, two streams: exactly ONE page', r.pages === 1 && r.pageTexts.length === 1, 'pages=' + r.pages);
  check('2. FlateDecode, two streams: no duplicated text', count(r.text, '1.5 percent') === 1, JSON.stringify(r.text));
}

/* 3. multi-page, several streams per page, self-annotated page 2 */
{
  const p1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Page one: Normal Retirement Age is age 65) Tj ET\n');
  const p2a = Buffer.from('BT /F1 12 Tf 100 700 Tm (Page two, first stream: vesting schedule follows) Tj ET\n');
  const p2b = Buffer.from('BT /F1 12 Tf 100 680 Tm (This text is on page 2, second stream) Tj ET\n');
  const p3 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Page three: benefit formula follows) Tj ET\n');
  const r = X.extractPdf(pdfOf([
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
  ]));
  check('3. multi-page: 3 pages', r.pages === 3, 'pages=' + r.pages);
  check('3. multi-page: page numbers 1,2,3', JSON.stringify(r.pageTexts.map((p) => p.page)) === '[1,2,3]');
  check('3. multi-page: page 2 holds both its streams', r.pageTexts[1].text.includes('Page two, first stream') && r.pageTexts[1].text.includes('second stream'));
  check('3. multi-page: "page 2" text maps to page 2', r.pageTexts[1].text.includes('page 2') && r.pageTexts[1].page === 2);
  check('3. multi-page: no stream text duplicated', count(r.text, 'Page two, first stream') === 1 && count(r.text, 'second stream') === 1);
  check('3. multi-page: pages joined with form feeds', r.text.includes('\f'));
}

/* 4. /Kids order wins over file order */
{
  const a = Buffer.from('BT /F1 12 Tf 100 700 Tm (First page in the tree: Normal Retirement Age is age 65) Tj ET\n');
  const b = Buffer.from('BT /F1 12 Tf 100 700 Tm (Second page in the tree: vesting schedule follows) Tj ET\n');
  const r = X.extractPdf(pdfOf([
    '',
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [6 0 R 3 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    { dict: `<< /Length ${b.length} >>`, data: b },
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 7 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    { dict: `<< /Length ${a.length} >>`, data: a },
  ]));
  check('4. Kids order: first page is the first Kid, not the first object', r.pageTexts[0].page === 1 && r.pageTexts[0].text.includes('First page in the tree'), JSON.stringify(r.pageTexts.map((p) => p.text)));
  check('4. Kids order: second page is the second Kid', r.pageTexts[1].page === 2 && r.pageTexts[1].text.includes('Second page in the tree'));
}

/* 5. stream without /Length */
{
  const s = Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n');
  const r = X.extractPdf(pdfOf([
    '',
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    { dict: '<< >>', data: s },
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]));
  check('5. no /Length: one page, text once', r.pages === 1 && count(r.text, 'Normal Retirement Age is age 65') === 1, 'pages=' + r.pages);
}

/* 6. compressed structure, no visible page tree -> unknown pages */
{
  const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n');
  const s2 = Buffer.from('BT /F1 12 Tf 100 680 Tm (The Pension shall be equal to 1.5 percent of Average Monthly Compensation) Tj ET\n');
  const objStm = zlib.deflateSync(Buffer.from('3 0 6 0 0 0 0 0 0 0 '));
  const r = X.extractPdf(pdfOf([
    '',
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Sheet /Parent 2 0 R /Contents 4 0 R >>',
    { dict: `<< /Length ${s1.length} >>`, data: s1 },
    { dict: `<< /Length ${s2.length} >>`, data: s2 },
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    { dict: `<< /Type /ObjStm /N 1 /First 4 /Length ${objStm.length} /Filter /FlateDecode >>`, data: objStm },
  ]));
  check('6. compressed structure: pageNumbering unknown', r.pageNumbering === 'unknown', r.pageNumbering);
  check('6. compressed structure: pages null, never inferred', r.pages === null, 'pages=' + r.pages);
  check('6. compressed structure: page null on the text', r.pageTexts.length === 1 && r.pageTexts[0].page === null);
  check('6. compressed structure: text intact, no form feeds', r.text.includes('Normal Retirement Age is age 65') && !r.text.includes('\f'));
  check('6. compressed structure: no duplicated text', count(r.text, '1.5 percent') === 1);
}

/* 7. findPdfStreams finds each stream once, by object */
{
  const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n');
  const s2 = Buffer.from('BT /F1 12 Tf 100 680 Tm (The Pension shall be equal to 1.5 percent of Average Monthly Compensation) Tj ET\n');
  const pdf = assemblePdf([
    '',
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents [4 0 R 5 0 R] /Resources << /Font << /F1 6 0 R >> >> >>',
    { dict: `<< /Length ${s1.length} >>`, data: s1 },
    { dict: `<< /Length ${s2.length} >>`, data: s2 },
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]);
  const found = X.findPdfStreams(pdf.toString('latin1'), new Uint8Array(pdf));
  check('7. findPdfStreams: exactly 2 streams, objects 4 and 5', found.length === 2 && JSON.stringify(found.map((f) => f.obj)) === '[4,5]', 'found=' + found.length);
}

/* 9. indirect /Contents array (v0.10.0, defect 5) */
{
  const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n');
  const s2 = Buffer.from('BT /F1 12 Tf 100 680 Tm (The Pension shall be equal to 1.5 percent of Average Monthly Compensation) Tj ET\n');
  const r = X.extractPdf(pdfOf([
    '',
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> >> >>',
    { dict: `<< /Length ${s1.length} >>`, data: s1 },
    { dict: `<< /Length ${s2.length} >>`, data: s2 },
    '[4 0 R 5 0 R]',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]));
  check('9. indirect /Contents array: no error', r.error === null, r.error);
  check('9. indirect /Contents array: exactly ONE page', r.pages === 1, 'pages=' + r.pages);
  check('9. indirect /Contents array: pageNumbering object', r.pageNumbering === 'object', r.pageNumbering);
  check('9. indirect /Contents array: page verified', r.pageTexts[0] && r.pageTexts[0].verified === true);
  check('9. indirect /Contents array: no duplicated text', count(r.text, '1.5 percent') === 1 && count(r.text, 'Normal Retirement Age is age 65') === 1, JSON.stringify(r.text));
}

/* 10. mixed direct/indirect /Contents, annotated page reference (v0.10.0, defect 5) */
{
  const p1a = Buffer.from('BT /F1 12 Tf 100 700 Tm (Page one, first stream: Normal Retirement Age is age 65) Tj ET\n');
  const p1b = Buffer.from('BT /F1 12 Tf 100 680 Tm (Page one, second stream: the pension formula follows) Tj ET\n');
  const p2 = Buffer.from('BT /F1 12 Tf 100 700 Tm (This text is on page 2: vesting schedule follows) Tj ET\n');
  const r = X.extractPdf(pdfOf([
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
  ]));
  check('10. mixed /Contents: 2 pages', r.pages === 2, 'pages=' + r.pages);
  check('10. mixed /Contents: pageNumbering object', r.pageNumbering === 'object', r.pageNumbering);
  check('10. mixed /Contents: page numbers 1,2', JSON.stringify(r.pageTexts.map((p) => p.page)) === '[1,2]');
  check('10. mixed /Contents: page 1 holds both its streams', r.pageTexts[0].text.includes('Page one, first stream') && r.pageTexts[0].text.includes('Page one, second stream'));
  check('10. mixed /Contents: "page 2" text maps to page 2', r.pageTexts[1].text.includes('This text is on page 2') && r.pageTexts[1].page === 2);
  check('10. mixed /Contents: no stream text duplicated', count(r.text, 'Page one, first stream') === 1);
}

/* 11. indirect /Kids array (v0.10.0, defect 5) */
{
  const a = Buffer.from('BT /F1 12 Tf 100 700 Tm (First page in the tree: Normal Retirement Age is age 65) Tj ET\n');
  const b = Buffer.from('BT /F1 12 Tf 100 700 Tm (Second page in the tree: vesting schedule follows) Tj ET\n');
  const r = X.extractPdf(pdfOf([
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
  ]));
  check('11. indirect /Kids: first page is the first Kid, not the first object', r.pageTexts[0].page === 1 && r.pageTexts[0].text.includes('First page in the tree'), JSON.stringify(r.pageTexts.map((p) => p.text)));
  check('11. indirect /Kids: second page is the second Kid', r.pageTexts[1].page === 2 && r.pageTexts[1].text.includes('Second page in the tree'));
}

/* 12. inherited /Contents from the /Pages node (v0.10.0, defect 5) */
{
  const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n');
  const r = X.extractPdf(pdfOf([
    '',
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>',
    { dict: `<< /Length ${s1.length} >>`, data: s1 },
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]));
  check('12. inherited /Contents: 1 page', r.pages === 1, 'pages=' + r.pages);
  check('12. inherited /Contents: pageNumbering object', r.pageNumbering === 'object', r.pageNumbering);
  check('12. inherited /Contents: page verified', r.pageTexts[0] && r.pageTexts[0].page === 1 && r.pageTexts[0].verified === true);
  check('12. inherited /Contents: text intact', r.pageTexts[0] && r.pageTexts[0].text.includes('Normal Retirement Age is age 65'));
}

/* 13. scan fallback survives a blank page (v0.10.0, defect 5) — and
 * never presents its numbers as verified. REGRESSION (gap B): the
 * first v0.10.0 build labelled this scan-built map pageNumbering
 * 'object' with verified true. The numbers are a file-order estimate,
 * so the result says 'scan' with verified false. */
{
  const s1 = Buffer.from('BT /F1 12 Tf 100 700 Tm (Normal Retirement Age is age 65) Tj ET\n');
  const r = X.extractPdf(pdfOf([
    '',
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [9 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>',
    '[7 0 R]',
    { dict: `<< /Length ${s1.length} >>`, data: s1 },
  ]));
  check('13. scan fallback blank page: 2 pages', r.pages === 2, 'pages=' + r.pages);
  check('13. scan fallback blank page: pageNumbering scan', r.pageNumbering === 'scan', r.pageNumbering);
  check('13. scan fallback blank page: pageVerified false', r.pageVerified === false, 'pageVerified=' + r.pageVerified);
  check('13. scan fallback blank page: text page NOT verified', r.pageTexts[0] && r.pageTexts[0].page === 1 && r.pageTexts[0].verified === false, JSON.stringify(r.pageTexts[0]));
  check('13. scan fallback blank page: text intact', r.pageTexts[0] && r.pageTexts[0].text.includes('Normal Retirement Age is age 65'));
}

/* 8. sample PDFs still extract (when present on this machine).
 * St. Rose: the file has 71 /Type /Page objects but NO /Type /Pages
 * node at all, so the page tree cannot be walked and the map comes
 * from the file-order scan — pageNumbering 'scan', verified false
 * (v0.10.0, defect 5, gap B). The v0.9.0 audit called these pages
 * "object/verified"; that was the same mislabelling this fix
 * corrects — the numbers are a file-order estimate, and the text
 * (139,466 chars) and recall are unchanged. */
for (const [label, file, want] of [
  ['St. Rose', '/home/hatch/workspace/user/files/1985_Plan_Document.pdf', { pages: 71, numbering: 'scan', verified: false }],
  ['Blond', '/home/hatch/workspace/user/files/Blond-2006-plan.pdf', { pages: null, numbering: 'unknown', verified: false }],
]) {
  if (!fs.existsSync(file)) { console.log('SKIP  ' + label + ' (file not present)'); continue; }
  const r = X.extractPdf(new Uint8Array(fs.readFileSync(file)));
  check('8. ' + label + ': no extraction error', r.error === null, r.error);
  check('8. ' + label + ': pages ' + want.pages, r.pages === want.pages, 'pages=' + r.pages);
  check('8. ' + label + ': pageNumbering ' + want.numbering, r.pageNumbering === want.numbering, r.pageNumbering);
  check('8. ' + label + ': pageVerified ' + want.verified, r.pageVerified === want.verified, 'pageVerified=' + r.pageVerified);
  check('8. ' + label + ': text intact (' + r.chars + ' chars)', r.chars > 100000, 'chars=' + r.chars);
}

/* 14-16. full browser workflow (v0.11.0, P0) — the built HTML's own
 * app code, booted in a vm with DOM stubs (the verify_e2e.cjs boot
 * pattern, cut down: no clicks are driven, handleAction is called
 * directly). The PDF is uploaded through bindStep's real file-input
 * change handler (a stub FileReader delivers the bytes), so this
 * exercises the whole chain — extract -> bindStep store ->
 * runScraper -> pipeline -> reconciliation -> review gate -> DOCX ->
 * contribution — not the extractor alone. Fixtures are fictional. */
function bootApp() {
  const listeners = {};
  const els = {};
  const downloadedBlobs = [];
  function makeEl(id) {
    const el = {
      id: id || '', _html: '', _text: '', value: '', checked: false, files: [],
      disabled: false, hidden: false, style: {},
      dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
      setAttribute() {}, getAttribute() { return null; },
      addEventListener(ev, fn) { (listeners[id + ':' + ev] = listeners[id + ':' + ev] || []).push(fn); },
      removeEventListener() {}, appendChild() {}, click() {}, focus() {}, scrollIntoView() {},
      remove() {}, querySelectorAll() { return []; }, querySelector() { return null; },
    };
    Object.defineProperty(el, 'innerHTML', { get() { return el._html; }, set(v) { el._html = String(v); }, configurable: true });
    Object.defineProperty(el, 'textContent', { get() { return el._text; }, set(v) { el._text = String(v); }, configurable: true });
    return el;
  }
  let pendingUploadBytes = null;
  class HarnessFileReader {
    readAsArrayBuffer() {
      const b = pendingUploadBytes;
      this.result = b ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : new ArrayBuffer(0);
      if (typeof this.onload === 'function') this.onload();
    }
    readAsText() {
      const b = pendingUploadBytes;
      this.result = b ? Buffer.from(b).toString('utf8') : '';
      if (typeof this.onload === 'function') this.onload();
    }
  }
  class CapturingBlob {
    constructor(parts, opts) { this.parts = parts; this.type = (opts && opts.type) || ''; downloadedBlobs.push(this); }
  }
  const appCtx = {
    console, TextEncoder, TextDecoder,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    setTimeout: () => 0, clearTimeout: () => {},
    Blob: CapturingBlob,
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    navigator: { userAgent: 'node-harness' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: {
      addEventListener(ev, fn) { (listeners['doc:' + ev] = listeners['doc:' + ev] || []).push(fn); },
      getElementById(id) { return (els[id] = els[id] || makeEl(id)); },
      querySelectorAll() { return []; }, querySelector() { return null; },
      createElement(tag) { return makeEl(tag); },
      body: makeEl('body'),
    },
    FileReader: HarnessFileReader,
    crypto: require('node:crypto').webcrypto,
  };
  appCtx.window = appCtx; appCtx.self = appCtx; appCtx.globalThis = appCtx;
  vm.createContext(appCtx);
  vm.runInContext(script, appCtx);
  (listeners['doc:DOMContentLoaded'] || []).forEach((fn) => fn());
  return {
    ctx: appCtx, R5: appCtx.R5, state: appCtx.state, listeners, els, downloadedBlobs,
    setUploadBytes(b) { pendingUploadBytes = b; },
  };
}
function uploadPdf(app, bytes, name) {
  app.setUploadBytes(bytes);
  const input = app.els.docFiles;
  input.files = [{ name }];
  const fns = app.listeners['docFiles:change'] || [];
  if (!fns.length) throw new Error('no docFiles change listener — bindStep did not bind');
  fns[0]({ target: input });
}
function approveAllPairsDirect(app) {
  // Harness setup, like E19 in verify_e2e.cjs: every pair approved by
  // explicit review, so Generate can run. This approves the pairs; it
  // does not touch any value or citation.
  (app.R5.ITEM_QUESTIONS || []).forEach((q) => {
    ((app.state.data.provisions || {})[q.field] || []).forEach((a, i) => {
      app.state.decisions[q.field + ':' + i] = 'approved';
      app.state.approvalSource[q.field + ':' + i] = 'explicit';
    });
  });
}
function setHeaderDirect(app, planName, caseNumber, dopt) {
  app.state.data.planMetadata.planName = planName;
  app.state.data.planMetadata.caseNumber = caseNumber;
  app.state.data.coverPage.dopt = dopt;
  app.ctx.render();
}
function docxPlainText(app) {
  const blob = app.state.generated;
  if (!blob || !blob.parts || !blob.parts[0]) return '';
  const entries = app.ctx.R5Extract.readZip(new Uint8Array(blob.parts[0]));
  const xml = new TextDecoder('utf-8').decode(entries['word/document.xml']);
  return Array.from(xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)).map((m) => m[1]).join('');
}
function section301Stream() {
  return Buffer.from('BT /F1 12 Tf 100 700 Tm (Section 3.01 Normal Retirement Age is age 65.) Tj ET\n');
}
function titleStream() {
  return Buffer.from('BT /F1 12 Tf 100 720 Tm (CEDAR FALLS TOOL PENSION PLAN) Tj ET\nBT /F1 12 Tf 100 700 Tm (Adoption Date: December 15, 2010. Effective Date: January 1, 2011.) Tj ET\n');
}
function section301VerifiedPdf() {
  // One page, two streams, proper page tree — pageNumbering 'object'.
  const s1 = titleStream();
  const s2 = section301Stream();
  return pdfOf([
    '',
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents [4 0 R 5 0 R] /Resources << /Font << /F1 6 0 R >> >> >>',
    { dict: `<< /Length ${s1.length} >>`, data: s1 },
    { dict: `<< /Length ${s2.length} >>`, data: s2 },
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]);
}
function section301ScanPdf() {
  // Same text, but no walkable page tree (Kids points at a missing
  // object, like St. Rose) — the map comes from the file-order scan:
  // pageNumbering 'scan', verified false.
  const s1 = titleStream();
  const s2 = section301Stream();
  return pdfOf([
    '',
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [10 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>',
    '[7 0 R 8 0 R]',
    { dict: `<< /Length ${s1.length} >>`, data: s1 },
    { dict: `<< /Length ${s2.length} >>`, data: s2 },
  ]);
}
function section301TwoPagePdf() {
  // Two pages, proper tree: title + dates on page 1, §3.01 on page 2.
  const s1 = titleStream();
  const s2 = section301Stream();
  return pdfOf([
    '',
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 7 0 R >> >> >>',
    { dict: `<< /Length ${s1.length} >>`, data: s1 },
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> >> >>',
    { dict: `<< /Length ${s2.length} >>`, data: s2 },
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]);
}

/* 14. verified one-page PDF, full workflow */
{
  const app = bootApp();
  uploadPdf(app, section301VerifiedPdf(), 'Fictional Plan.pdf');
  const doc = app.state.docs[0];
  check('14. bindStep: one document kept', app.state.docs.length === 1, 'docs=' + app.state.docs.length);
  check('14. bindStep: pageMetadata firstTextPage is 1', doc.pageMetadata && doc.pageMetadata.firstTextPage === 1, JSON.stringify(doc.pageMetadata));
  check('14. bindStep: pageNumbering object', doc.pageMetadata && doc.pageMetadata.pageNumbering === 'object', JSON.stringify(doc.pageMetadata && doc.pageMetadata.pageNumbering));
  check('14. bindStep: pageVerified true', doc.pageMetadata && doc.pageMetadata.pageVerified === true, JSON.stringify(doc.pageMetadata && doc.pageMetadata.pageVerified));
  check('14. bindStep: pageTexts has 1 entry, page 1, verified', !!(doc.pageMetadata && doc.pageMetadata.pageTexts && doc.pageMetadata.pageTexts.length === 1 && doc.pageMetadata.pageTexts[0].page === 1 && doc.pageMetadata.pageTexts[0].verified === true), JSON.stringify(doc.pageMetadata && doc.pageMetadata.pageTexts));
  check('14. bindStep: 1 page extracted', doc.extractedPages === 1, 'extractedPages=' + doc.extractedPages);
  app.R5.handleAction('run-scraper');
  check('14. runScraper: data loaded, no order block', !!app.state.data && !app.state.orderConfirmation, 'data=' + !!app.state.data + ' orderConfirmation=' + JSON.stringify(app.state.orderConfirmation));
  const ans = (app.state.data.provisions.normalRetirementAgeService || [])[0] || {};
  check('14. pipeline: NRA present, Age 65', ans.status === 'present' && ans.value === 'Age 65', JSON.stringify({ status: ans.status, value: ans.value }));
  check('14. REGRESSION: Section 3.01 citation page is 1, not null', ans.citation && ans.citation.page === 1 && ans.citation.section === '3.01', JSON.stringify(ans.citation));
  check('14. review: verified page needs no citation verification', app.R5.citationVerificationRequired(ans) === false);
  check('14. reconciliation: no page issue for NRA', !(app.state.reconciliation.citationIssues || []).some((i) => i.field === 'normalRetirementAgeService'), JSON.stringify(app.state.reconciliation.citationIssues));
  check('14. final gate: the NRA pair itself is ready for final', app.R5.pairReadyForFinal(ans, 'approved', 'explicit', app.state.data.documentColumns[0]) === true);
  setHeaderDirect(app, 'Cedar Falls Tool Pension Plan', '91000014', '2025-06-30');
  approveAllPairsDirect(app);
  app.R5.handleAction('generate');
  check('14. DOCX: draft generated', !!app.state.generated, JSON.stringify(app.state.errors));
  const docxText = docxPlainText(app);
  check('14. DOCX: cell cites D1 §3.01 p1', docxText.includes('D1 §3.01 p1'), JSON.stringify(docxText.slice(Math.max(0, docxText.indexOf('3.01') - 40), docxText.indexOf('3.01') + 40)));
  const log = app.R5.contribution.publishR5Findings({
    data: app.state.data, decisions: app.state.decisions, sameMarks: app.state.sameMarks,
    productVersion: app.ctx.R5_PRODUCT_VERSION || '0.11.4-rc.1', publishedBy: 'system', producedAt: new Date().toISOString(),
  });
  const refs301 = (log.evidenceRefs || []).filter((r) => r.location && r.location.section === '3.01');
  check('14. contribution: §3.01 citation exported (count > 0)', refs301.length > 0, 'refs=' + refs301.length);
  check('14. contribution: §3.01 citation page is 1', refs301.length > 0 && refs301.every((r) => r.location.page === 1), JSON.stringify(refs301.map((r) => r.location)));
  const pkg = app.R5.contribution.assembleR5Contribution({
    caseId: '91000014', productVersion: app.ctx.R5_PRODUCT_VERSION || '0.11.4-rc.1',
    producedAt: new Date().toISOString(), publishedBy: 'system',
    sourceSnapshotId: 'sha256:' + '0'.repeat(64), log,
  });
  const valid = app.R5.contribution.validateR5Contribution(pkg, log);
  check('14. contribution: package validates', valid.valid === true, JSON.stringify(valid.errors));
}

/* 15. unverified scan PDF, full workflow — the page must stay null and final must block */
{
  const app = bootApp();
  uploadPdf(app, section301ScanPdf(), 'Fictional Scan Plan.pdf');
  const doc = app.state.docs[0];
  check('15. bindStep: scan pageNumbering stored', doc.pageMetadata && doc.pageMetadata.pageNumbering === 'scan', JSON.stringify(doc.pageMetadata && doc.pageMetadata.pageNumbering));
  check('15. bindStep: scan pageVerified false', doc.pageMetadata && doc.pageMetadata.pageVerified === false, JSON.stringify(doc.pageMetadata && doc.pageMetadata.pageVerified));
  app.R5.handleAction('run-scraper');
  check('15. runScraper: data loaded', !!app.state.data, 'data=' + !!app.state.data);
  const ans = (app.state.data.provisions.normalRetirementAgeService || [])[0] || {};
  check('15. pipeline: scan citation page is null, never an estimated page', ans.citation && ans.citation.page === null, JSON.stringify(ans.citation));
  check('15. review: page-unknown citation needs verification', app.R5.citationVerificationRequired(ans) === true);
  check('15. final gate: the NRA pair itself is NOT ready for final', app.R5.pairReadyForFinal(ans, 'approved', 'explicit', app.state.data.documentColumns[0]) === false);
  setHeaderDirect(app, 'Cedar Falls Tool Pension Plan', '91000015', '2025-06-30');
  approveAllPairsDirect(app);
  app.R5.handleAction('generate-final');
  check('15. final gate: blocked, document is not final', app.state.data.documentStatus !== 'final' && (app.state.finalBlockers || []).length > 0, 'status=' + app.state.data.documentStatus + ' blockers=' + JSON.stringify(app.state.finalBlockers));
  check('15. final gate: blocker is citation-page-unknown for NRA', (app.state.finalBlockers || []).some((b) => b.key === 'normalRetirementAgeService:0' && /page unknown/i.test(b.reason)), JSON.stringify(app.state.finalBlockers));
  app.R5.handleAction('generate');
  check('15. DOCX: draft still generates', !!app.state.generated, JSON.stringify(app.state.errors));
  check('15. DOCX: no verified page rendered for the scan citation', !docxPlainText(app).includes('D1 §3.01 p1'));
}

/* 16. verified two-page PDF, full workflow — §3.01 is on page 2 */
{
  const app = bootApp();
  uploadPdf(app, section301TwoPagePdf(), 'Fictional Two-Page Plan.pdf');
  const doc = app.state.docs[0];
  check('16. bindStep: pageNumbering object, 2 pages', doc.pageMetadata && doc.pageMetadata.pageNumbering === 'object' && doc.extractedPages === 2, JSON.stringify({ numbering: doc.pageMetadata && doc.pageMetadata.pageNumbering, pages: doc.extractedPages }));
  app.R5.handleAction('run-scraper');
  const ans = (app.state.data.provisions.normalRetirementAgeService || [])[0] || {};
  check('16. pipeline: Section 3.01 citation page is 2', ans.citation && ans.citation.page === 2 && ans.citation.section === '3.01', JSON.stringify(ans.citation));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
