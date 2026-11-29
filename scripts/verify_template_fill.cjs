/* E2E harness for the v0.6.0 template fill, run through the HTML's own code.
 * Saved in the repo so the fill can be re-verified after any rebuild:
 *   node scripts/verify_template_fill.cjs
 * Companion check (filled cells in the generated .docx, via python-docx):
 *   python3 scripts/verify_template_fill_docx.py
 *
 * What it checks, in order:
 *  1. the embedded Plan Summary shell is copy B (SHA-256) and fills
 *     through R5.fillTemplate
 *  2. scraper recall is unchanged on the two sample plans:
 *     St. Rose 39 present / 15 N/A / 7 missing / 0 ambiguous;
 *     Blond 41 / 19 / 1 / 0
 *  3. the demo generates a .docx whose document.xml carries the demo
 *     header, rates, and phase-in values (incl. "$80/80%" + note)
 *  4. a 6-document case clones the provisions table (4 tables, with a
 *     "Plan Provisions (continued) — Documents 4–6" heading)
 *  5. no made-up default date ("2000-01-01") remains anywhere in the HTML
 *  6. the Review document-column editor renders (dates + phase-in, Save)
 */
const fs = require('fs');
const vm = require('vm');
const crypto = require('crypto');
const path = require('path');
const { planDocBytes } = require('./planDocs.cjs');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'r5-generator.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('PASS  ' + name); }
  else { failed++; console.log('FAIL  ' + name + (extra ? ' :: ' + extra : '')); }
}

/* ---- minimal DOM stubs (same shape as verify_missing_items.cjs) ---- */
const listeners = {};
const createdEls = [];
const downloadedBlobs = [];
function makeEl(id) {
  const el = {
    id: id || '',
    _html: '', _text: '', value: '', checked: false, files: [],
    disabled: false, hidden: false, style: {},
    dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {}, getAttribute(n) { return this['attr_' + n] || null; },
    addEventListener(ev, fn) { (listeners[id + ':' + ev] = listeners[id + ':' + ev] || []).push(fn); },
    removeEventListener() {}, appendChild() {}, click() {}, focus() {}, scrollIntoView() {},
    remove() {}, querySelectorAll() { return []; }, querySelector() { return null; },
  };
  Object.defineProperty(el, 'innerHTML', {
    get() { return el._html; }, set(v) { el._html = String(v); },
  });
  Object.defineProperty(el, 'textContent', {
    get() { return el._text; }, set(v) { el._text = String(v); },
  });
  return el;
}
const els = {};
const documentStub = {
  getElementById(id) { return (els[id] = els[id] || makeEl(id)); },
  querySelectorAll() { return []; },
  querySelector() { return null; },
  createElement(tag) { const el = makeEl(tag); createdEls.push(el); return el; },
  addEventListener(ev, fn) { (listeners['doc:' + ev] = listeners['doc:' + ev] || []).push(fn); },
  body: makeEl('body'),
};
class CapturingBlob {
  constructor(parts, opts) { this.parts = parts; this.type = (opts && opts.type) || ''; downloadedBlobs.push(this); }
}
const ctx = {
  console, document: documentStub, navigator: { userAgent: 'node-harness' },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  Blob: CapturingBlob,
  URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
  TextEncoder, TextDecoder, atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  setTimeout: (fn) => 0, clearTimeout: () => {},
  FileReader: class { readAsArrayBuffer() {} },
};
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(script, ctx);

const R5 = ctx.R5;
check('R5 export exists', !!R5);
check('R5.fillTemplate exposed', !!R5.fillTemplate);
check('R5.PLAN_SUMMARY_SHELL_B64 exposed', typeof R5.PLAN_SUMMARY_SHELL_B64 === 'string' && R5.PLAN_SUMMARY_SHELL_B64.length > 10000);

/* Generate through the HTML's own template fill. */
function generateDocx(data, sameMarks) {
  const shellBytes = R5.ratesCalc.decodeBase64ToBytes(R5.PLAN_SUMMARY_SHELL_B64);
  return R5.fillTemplate(shellBytes, data, {
    readZip: ctx.R5Extract.readZip, buildZip: R5.buildZip,
    headerPlanNameCell: R5.headerPlanNameCell,
    lumpSumSegmentText: R5.lumpSumSegmentText, annuityScheduleText: R5.annuityScheduleText, rateText: R5.rateText,
    provisionCellForDoc: R5.formatProvisionCellForDoc,
    blockDocuments: R5.blockDocuments, provisionRows: R5.PROVISION_ROWS,
  }, sameMarks || {});
}
function docXml(bytes) {
  const entries = ctx.R5Extract.readZip(bytes);
  return new TextDecoder().decode(entries['word/document.xml']);
}

/* 1. the embedded shell is copy B */
const shellBytes = R5.ratesCalc.decodeBase64ToBytes(R5.PLAN_SUMMARY_SHELL_B64);
check('embedded shell decodes to 46,951 bytes', shellBytes.length === 46951, 'got ' + shellBytes.length);
const shellSha = crypto.createHash('sha256').update(Buffer.from(shellBytes)).digest('hex');
check('embedded shell SHA-256 is copy B', shellSha === '415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee', shellSha);
check('embedded shell has 31 parts', Object.keys(ctx.R5Extract.readZip(shellBytes)).length === 31);

// boot the app
(listeners['doc:DOMContentLoaded'] || []).forEach((fn) => fn());

/* 2. scraper recall unchanged on the two sample plans */
function scrapeCounts(pdfName, docName) {
  // R3 (v0.11.4): a missing sample plan skips this plan's checks with
  // a printed SKIP line, never an ENOENT crash. planDocBytes throws
  // when R5_PLAN_DOCS is set but the file is missing.
  const pdfBytes = planDocBytes(pdfName, docName);
  if (!pdfBytes) return null;
  const extracted = ctx.R5Extract.extractPdf(new Uint8Array(pdfBytes));
  const nlp = ctx.window.nlp || null;
  const scraped = ctx.R5Scrape.scrapePlanText(extracted.text, { documentName: docName, docIndex: 0, nlp, documentType: 'full plan document' });
  const counts = { present: 0, notApplicable: 0, missing: 0, ambiguous: 0 };
  R5.ITEM_QUESTIONS.forEach((q) => {
    const a = scraped.provisions[q.field] || { status: 'missing' };
    counts[a.status] = (counts[a.status] || 0) + 1;
  });
  return { counts, pages: extracted.pages, chars: extracted.text.length };
}
const rose = scrapeCounts('1985_Plan_Document.pdf', 'College of St. Rose Non-Contract Employees Pension Plan');
if (rose) {
  console.log('St. Rose recall:', JSON.stringify(rose.counts), 'pages', rose.pages);
  check('St. Rose: 39 present', rose.counts.present === 39, 'got ' + rose.counts.present);
  check('St. Rose: 15 N/A', rose.counts.notApplicable === 15, 'got ' + rose.counts.notApplicable);
  check('St. Rose: 7 missing', rose.counts.missing === 7, 'got ' + rose.counts.missing);
  check('St. Rose: 0 ambiguous', rose.counts.ambiguous === 0, 'got ' + rose.counts.ambiguous);
}
const blond = scrapeCounts('Blond-2006-plan.pdf', 'Blonder Tongue Laboratories, Inc. Pension Plan');
if (blond) {
  console.log('Blond recall:', JSON.stringify(blond.counts), 'pages', blond.pages);
  check('Blond: 41 present', blond.counts.present === 41, 'got ' + blond.counts.present);
  check('Blond: 19 N/A', blond.counts.notApplicable === 19, 'got ' + blond.counts.notApplicable);
  check('Blond: 1 missing', blond.counts.missing === 1, 'got ' + blond.counts.missing);
  check('Blond: 0 ambiguous', blond.counts.ambiguous === 0, 'got ' + blond.counts.ambiguous);
}

/* 3. the demo generates through the fill */
const demo = JSON.parse(JSON.stringify(R5.DEMO_R5_JSON));
const demoBytes = generateDocx(demo);
fs.writeFileSync('/tmp/template-fill-demo.docx', Buffer.from(demoBytes));
check('demo .docx bytes non-empty', demoBytes.length > 40000, String(demoBytes.length));
check('demo .docx is a ZIP (PK)', demoBytes[0] === 0x50 && demoBytes[1] === 0x4b);
const demoXml = docXml(demoBytes);
check('demo .docx carries the plan name', demoXml.includes('Riverbend Manufacturing Pension Plan'));
check('demo .docx carries case 98765400', demoXml.includes('98765400'));
check('demo .docx carries phase-in "$80/80%"', demoXml.includes('$80/80%'));
check('demo .docx carries the phase-in note', demoXml.includes('qualifying service only'));
check('demo .docx carries the D2 phase-in "100%"', demoXml.includes('Phase-In: 100%'));
check('demo .docx carries the D3 phase-in "$50"', demoXml.includes('Phase-In: $50'));
check('demo .docx has exactly 3 tables', (demoXml.match(/<w:tbl>/g) || []).length === 3);
check('demo .docx has no "Generated by the PBGC R5 Generator" paragraph', !demoXml.includes('Generated by the PBGC R5 Generator'));
check('demo .docx keeps the shell footer stamp', (() => {
  // The stamp text is split across runs in footer1.xml, so join the
  // <w:t> contents before looking for it.
  const parts = ctx.R5Extract.readZip(demoBytes);
  const footer = new TextDecoder().decode(parts['word/footer1.xml'] || new Uint8Array(0));
  const text = (footer.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || []).map((m) => m.replace(/<[^>]*>/g, '')).join('');
  return text.includes('Version as of 03/30/2023');
})());

/* 4. a 6-document case clones the provisions table */
const six = JSON.parse(JSON.stringify(demo));
for (let i = 3; i < 6; i++) {
  six.documentColumns.push({
    documentName: 'Synthetic document D' + (i + 1), documentType: 'amendment',
    effectiveDate: '2024-01-01', adoptionDate: '2023-12-01',
    phaseInPercent: null, phaseInAmount: null, phaseInNote: null,
    imageViewerDocumentNumbers: [],
  });
}
R5.ITEM_QUESTIONS.forEach((q) => {
  const arr = six.provisions[q.field];
  for (let i = 3; i < 6; i++) {
    const a = JSON.parse(JSON.stringify(arr[2]));
    if (a.citation) a.citation.document = 'Synthetic document D' + (i + 1);
    arr.push(a);
  }
});
const sixBytes = generateDocx(six);
fs.writeFileSync('/tmp/template-fill-six.docx', Buffer.from(sixBytes));
const sixXml = docXml(sixBytes);
check('6-doc .docx has 4 tables (3 shell + 1 clone)', (sixXml.match(/<w:tbl>/g) || []).length === 4, 'got ' + (sixXml.match(/<w:tbl>/g) || []).length);
check('6-doc .docx has the continuation heading', sixXml.includes('Plan Provisions (continued)') && sixXml.includes('Documents 4'));
check('6-doc .docx carries D6 citations (the shell has no document-names line, so names appear only as D6 citations)', sixXml.includes('D6 \u00a7'));

/* 5. no made-up default date anywhere in the HTML */
check('no "2000-01-01" in the HTML', !html.includes('2000-01-01'));

/* 6. the Review document-column editor renders */
R5.handleAction('demo');
const reviewHtml = els.main ? els.main._html : '';
check('Review renders after demo', reviewHtml.length > 1000, 'len ' + reviewHtml.length);
check('Review shows the document editor heading', reviewHtml.includes('Documents') && reviewHtml.includes('dates and phase-in'));
check('Review editor has a Save button per document', reviewHtml.includes('data-save-doc="0"') && reviewHtml.includes('data-save-doc="2"'));
check('Review editor shows the demo effective date', reviewHtml.includes('2011-01-01'));
check('Review editor shows the demo adoption date', reviewHtml.includes('2010-12-15'));
check('Review editor shows the phase-in amount field', reviewHtml.includes('Phase-in amount ($)'));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
