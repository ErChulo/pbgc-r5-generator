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

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
