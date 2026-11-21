/* Block-boundary harness for the v0.11.3 DOCX inspection (4- and 9-doc
 * cases — the placement-count harness covers 1/3/6/12). Blocks hold at
 * most 3 documents: D4–D6 sit in the second block, D7–D9 in the third,
 * the first column of every block is always full (never "same"), and
 * "same" appears only inside a block where the value equals the previous
 * document's. Also covers: a minor amendment goes in a footnote, not a
 * column, and a case number with leading zeros stays a string
 * ('01234567') in the .docx and in the <case>R5.docx filename.
 *
 * The node half generates the .docx files and dumps the input data to
 * /tmp/placement-blocks-expected.json. The python companion
 * (scripts/verify_placement_blocks_docx.py) reads the actual .docx XML
 * and checks the block structure, the "same" rule, the footnote, and
 * the case number — never by calling the app's formatter.
 *
 * Usage:
 *   node scripts/verify_placement_blocks.cjs
 *   python3 scripts/verify_placement_blocks_docx.py
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'r5-generator.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('PASS  ' + name); }
  else { failed++; console.log('FAIL  ' + name + (extra ? ' :: ' + extra : '')); }
}

/* ---- minimal DOM stubs (same shape as verify_placement_counts.cjs) ---- */
const listeners = {};
const createdEls = [];
const downloadedBlobs = [];
function makeEl(id) {
  const el = {
    id: id || '', _html: '', _text: '', value: '', checked: false, files: [],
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
function tableCount(bytes) {
  const xml = new TextDecoder().decode(ctx.R5Extract.readZip(bytes)['word/document.xml']);
  return (xml.match(/<w:tbl>/g) || []).length;
}

function cloneDoc(base, n) {
  const col = JSON.parse(JSON.stringify(base));
  col.documentName = 'Synthetic document D' + n;
  col.documentType = 'amendment';
  col.effectiveDate = '2024-01-01';
  col.adoptionDate = '2023-12-01';
  col.phaseInPercent = null;
  col.phaseInAmount = null;
  col.phaseInNote = null;
  col.imageViewerDocumentNumbers = [];
  return col;
}

function buildVariant(nDocs) {
  const data = JSON.parse(JSON.stringify(R5.DEMO_R5_JSON));
  for (let i = 3; i < nDocs; i++) {
    data.documentColumns.push(cloneDoc(data.documentColumns[2], i + 1));
  }
  R5.ITEM_QUESTIONS.forEach((q) => {
    const arr = data.provisions[q.field];
    for (let i = 3; i < nDocs; i++) {
      const a = JSON.parse(JSON.stringify(arr[2]));
      if (a.citation) a.citation.document = 'Synthetic document D' + (i + 1);
      arr.push(a);
    }
  });
  return data;
}

const expected = { rows: R5.PROVISION_ROWS, variants: {} };
const tableCounts = { 4: 4, 9: 5 }; // 2 + ceil(n/3): 4 docs = 2 blocks, 9 docs = 3 blocks
[4, 9].forEach((n) => {
  const data = buildVariant(n);
  const bytes = generateDocx(data);
  fs.writeFileSync('/tmp/placement-' + n + '.docx', Buffer.from(bytes));
  check(n + '-doc .docx non-empty', bytes.length > 40000, String(bytes.length));
  check(n + '-doc table count = ' + tableCounts[n], tableCount(bytes) === tableCounts[n], 'got ' + tableCount(bytes));
  expected.variants[String(n)] = { documentColumns: data.documentColumns, provisions: data.provisions };
});

/* Leading zeros: the case number is a string, never a number — the
   .docx header cell and the <case>R5.docx filename must keep '01234567'. */
const zeroData = buildVariant(9);
zeroData.planMetadata.caseNumber = '01234567';
const zeroBytes = generateDocx(zeroData);
fs.writeFileSync('/tmp/placement-9-leading-zero.docx', Buffer.from(zeroBytes));
check('leading-zero .docx non-empty', zeroBytes.length > 40000, String(zeroBytes.length));
const zeroXml = new TextDecoder().decode(ctx.R5Extract.readZip(zeroBytes)['word/document.xml']);
check('leading-zero case number in the .docx XML', zeroXml.indexOf('01234567') >= 0);
check('download filename keeps the leading zero',
  html.indexOf('(planMetadata.caseNumber||"draft")+"R5.docx"') >= 0 ||
  html.indexOf("(eff.planMetadata.caseNumber||\"draft\")+\"R5.docx\"") >= 0,
  'filename construction not found in the built HTML');
expected.variants['9-leading-zero'] = { documentColumns: zeroData.documentColumns, provisions: zeroData.provisions, caseNumber: '01234567' };

/* Minor amendment footnote: D2 (Amendment No. 1) is footnoted, not a
   column — its governing values stay in their own columns. */
const footData = buildVariant(4);
const d2 = footData.documentColumns[1];
footData.footnoteDocuments = [{
  documentName: d2.documentName,
  effectiveDate: d2.effectiveDate,
  adoptionDate: d2.adoptionDate,
  minorChangeSummary: 'Corrects a typo in Section 2.1.',
  imageViewerDocumentNumbers: d2.imageViewerDocumentNumbers,
}];
const footBytes = generateDocx(footData);
fs.writeFileSync('/tmp/placement-4-footnote.docx', Buffer.from(footBytes));
check('footnote .docx non-empty', footBytes.length > 40000, String(footBytes.length));
const footXml = new TextDecoder().decode(ctx.R5Extract.readZip(footBytes)['word/document.xml']);
check('minor-amendment footnote text in the .docx XML',
  footXml.indexOf('Minor amendment: Amendment No. 1') >= 0 &&
  footXml.indexOf('Corrects a typo in Section 2.1.') >= 0,
  footXml.indexOf('Minor amendment') >= 0 ? 'summary missing' : 'footnote missing');
expected.variants['4-footnote'] = {
  documentColumns: footData.documentColumns, provisions: footData.provisions,
  footnoteDocuments: footData.footnoteDocuments,
};

fs.writeFileSync('/tmp/placement-blocks-expected.json', JSON.stringify(expected));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
