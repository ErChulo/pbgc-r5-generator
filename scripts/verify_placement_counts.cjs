/* Placement-count harness for the v0.9.0 template fill, run through the
 * HTML's own code. Verifies the audit's provision-cell counts:
 *   1 document  -> 59 checks
 *   3 documents -> 177 checks
 *   6 documents -> 354 checks
 *   12 documents -> 708 checks
 * 59 = the provision rows filled by the generic per-document loop
 * (PROVISION_ROWS with kind "provision" and row index >= 8; rows 1, 2, 5,
 * 6 are filled by the special date/anniversary/IV-number path and are
 * checked separately by the python companion).
 *
 * The node half generates the four .docx files and dumps the input data
 * (document columns + provision answers + row map) to
 * /tmp/placement-expected.json. The python companion
 * (scripts/verify_placement_counts_docx.py) computes every expected cell
 * from that input data under the documented cell contract
 * (docs/TEMPLATE_FILL.md) — value + citation, "same" inside a block,
 * "N/A", "— missing —" — and compares it with the generated .docx.
 * Nothing in the expectation computation calls the app's formatter.
 *
 * Usage:
 *   node scripts/verify_placement_counts.cjs
 *   python3 scripts/verify_placement_counts_docx.py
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

/* ---- minimal DOM stubs (same shape as verify_template_fill.cjs) ---- */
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

/* Generic-loop provision rows: kind "provision", row index >= 8.
 * Rows 1, 2, 5, 6 take the special date/anniversary/IV-number path. */
const genericRows = R5.PROVISION_ROWS
  .map((pr, i) => ({ row: i, field: pr.field, kind: pr.kind }))
  .filter((r) => r.row >= 8 && r.kind === 'provision' && r.field);
check('generic-loop provision rows per document = 59', genericRows.length === 59, 'got ' + genericRows.length);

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
  if (nDocs === 1) {
    data.documentColumns = data.documentColumns.slice(0, 1);
    R5.ITEM_QUESTIONS.forEach((q) => { data.provisions[q.field] = data.provisions[q.field].slice(0, 1); });
  } else {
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
  }
  return data;
}

const expected = { rows: R5.PROVISION_ROWS, variants: {} };
const tableCounts = { 1: 3, 3: 3, 6: 4, 12: 6 };
[1, 3, 6, 12].forEach((n) => {
  const data = buildVariant(n);
  const bytes = generateDocx(data);
  fs.writeFileSync('/tmp/placement-' + n + '.docx', Buffer.from(bytes));
  check(n + '-doc .docx non-empty', bytes.length > 40000, String(bytes.length));
  check(n + '-doc table count = ' + tableCounts[n], tableCount(bytes) === tableCounts[n], 'got ' + tableCount(bytes));
  expected.variants[String(n)] = { documentColumns: data.documentColumns, provisions: data.provisions };
});
fs.writeFileSync('/tmp/placement-expected.json', JSON.stringify(expected));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
