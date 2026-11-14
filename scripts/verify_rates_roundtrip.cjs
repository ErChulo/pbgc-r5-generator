/* E2E harness for the v0.4.12 rates round-trip, run through the HTML's own code.
 * Saved in the repo so the round-trip can be re-verified after any rebuild:
 *   node scripts/verify_rates_roundtrip.cjs
 * Companion check (rates table in the generated .docx, via python-docx):
 *   python3 -c "from docx import Document; ..." — see docs/RATES_PROVENANCE.md
 * E2E harness for v0.4.12 rates round-trip, run through the HTML's own code:
 *  - embedded calculator blob SHA-256 == vendor file
 *  - demo -> Review renders the PBGC rates section (hard limit, buttons)
 *  - describePrefill -> buildPrefilledXlsx -> openpyxl check (values + formulas)
 *  - simulate Excel save -> parseRatesXlsx -> applyRatesToData -> fillTemplate
 *    (template fill on the embedded Plan Summary shell, v0.6.0)
 *  - python-docx checks the rates table (real rates / CALCULATED when unfilled)
 *  - paste fallback path
 * Usage: node /tmp/r5_rates_e2e.cjs ; then python3 /tmp/r5_rates_docx_check.py
 */
const fs = require('fs');
const vm = require('vm');
const crypto = require('crypto');

const path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'r5-generator.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('PASS  ' + name); }
  else { failed++; console.log('FAIL  ' + name + (extra ? ' :: ' + extra : '')); }
}

// ---- minimal DOM stubs ----
const listeners = {};
function makeEl(id) {
  const el = {
    id: id || '',
    _html: '', _text: '', value: '', checked: false, files: [],
    disabled: false, hidden: false, style: {},
    dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {}, getAttribute(n) { return this['attr_' + n] || null; },
    addEventListener(ev, fn) { (listeners[id + ':' + ev] = listeners[id + ':' + ev] || []).push(fn); },
    removeEventListener() {}, appendChild() {}, click() {}, focus() {}, scrollIntoView() {},
    querySelectorAll() { return []; }, querySelector() { return null; },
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
  createElement(tag) { return makeEl(tag); },
  addEventListener(ev, fn) { (listeners['doc:' + ev] = listeners['doc:' + ev] || []).push(fn); },
  body: makeEl('body'),
};
const ctx = {
  console, document: documentStub, navigator: { userAgent: 'node-harness' },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  Blob: class { constructor(parts, opts) { this.parts = parts; this.type = (opts && opts.type) || ''; this.size = 0; } },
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
check('embedded shell SHA-256 is copy B', (() => {
  const bytes = R5.ratesCalc.decodeBase64ToBytes(R5.PLAN_SUMMARY_SHELL_B64);
  return crypto.createHash('sha256').update(Buffer.from(bytes)).digest('hex') === '415a895bba675ef0b8052d82c24c7bdf7e5450aa34b7ffe85d71c6e736c47fee';
})());
/* Generate through the HTML's own template fill (v0.6.0). */
function generateDocx(data) {
  const shellBytes = R5.ratesCalc.decodeBase64ToBytes(R5.PLAN_SUMMARY_SHELL_B64);
  return R5.fillTemplate(shellBytes, data, {
    readZip: ctx.R5Extract.readZip, buildZip: R5.buildZip,
    headerPlanNameCell: R5.headerPlanNameCell,
    lumpSumSegmentText: R5.lumpSumSegmentText, annuityScheduleText: R5.annuityScheduleText, rateText: R5.rateText,
    provisionCellForDoc: R5.formatProvisionCellForDoc,
    blockDocuments: R5.blockDocuments, provisionRows: R5.PROVISION_ROWS,
  }, {});
}
check('R5.ratesCalc exposed', !!R5.ratesCalc);
check('R5.RATES_CALC_XLSX_B64 exposed', typeof R5.RATES_CALC_XLSX_B64 === 'string');

// 1. embedded blob == vendor file
const vendor = fs.readFileSync(path.join(ROOT, 'vendor', 'pbgc-rates-r5-header-v1.1.2.xlsx'));
const decoded = R5.ratesCalc.decodeBase64ToBytes(R5.RATES_CALC_XLSX_B64);
check('embedded calculator decodes to 9,081 bytes', decoded.length === 9081, 'got ' + decoded.length);
const sha = crypto.createHash('sha256').update(Buffer.from(decoded)).digest('hex');
check('embedded calculator SHA-256 matches vendor', sha === crypto.createHash('sha256').update(vendor).digest('hex'), sha);

// 2. boot + demo -> Review renders the rates section
(listeners['doc:DOMContentLoaded'] || []).forEach((fn) => fn());
(listeners['demoBtn:click'] || []).forEach((fn) => fn());
const reviewHtml = els.main ? els.main._html : '';
check('Review renders', reviewHtml.length > 1000, 'len ' + reviewHtml.length);
check('rates section present in Review', reviewHtml.includes('PBGC rates'));
check('hard limit stated in Review', reviewHtml.includes('cannot calculate these rates'));
check('Download the rates calculator button present', reviewHtml.includes('Download the rates calculator (.xlsx)'));
check('Upload the filled calculator present', reviewHtml.includes('Upload the filled calculator (.xlsx)'));
check('Termination type selector present', reviewHtml.includes('id="ratesTermType"'));
check('paste fallback toggle present', reviewHtml.includes('Paste the Outputs instead'));
check('derived lookup date shown', reviewHtml.includes('2025-07-01'), reviewHtml.slice(0, 400));
check('derived TID shown', reviewHtml.includes('2025-08-01'));
check('pre-fill list shown', reviewHtml.includes('DOPT (B4) = 2025-06-30'));
check('rates status not-filled line', reviewHtml.includes('Rates not filled'));

// 3. pre-fill + Excel simulation through the HTML's own modules
const RC = R5.ratesCalc;
const demo = JSON.parse(JSON.stringify(R5.DEMO_R5_JSON));
const desc = RC.describePrefill(demo, '4042');
check('describePrefill canDownload', desc.canDownload === true);
check('describePrefill lookupDate', desc.lookupDate === '2025-07-01', desc.lookupDate);
check('describePrefill TID 4042 -> NOD', desc.tid.tid === '2025-08-01' && desc.tid.status === 'OK', JSON.stringify(desc.tid));
check('describePrefill planAnniv MMDD', desc.prefill.planAnnivMMDD === '0101', desc.prefill.planAnnivMMDD);
const pre = RC.buildPrefilledXlsx(decoded, desc.prefill, { readZip: ctx.R5Extract.readZip });
fs.writeFileSync('/tmp/prefilled.xlsx', Buffer.from(pre.bytes));
check('pre-filled bytes non-empty', pre.bytes.length > 8000, String(pre.bytes.length));

// simulate Excel save: cached values on calculated cells, formulas stay
function setCachedValue(xml, ref, value) {
  const m = xml.match(new RegExp('(<x:c r="' + ref + '"[^>]*>(?:<x:f>[\\s\\S]*?<\\/x:f>)?)(?:<x:v>[\\s\\S]*?<\\/x:v>)?(<\\/x:c>)'));
  if (!m) throw new Error('cell ' + ref + ' not found');
  return xml.slice(0, m.index) + m[1] + '<x:v>' + value + '</x:v>' + m[2] + xml.slice(m.index + m[0].length);
}
const entries = ctx.R5Extract.readZip(pre.bytes);
let s1 = new TextDecoder().decode(entries['xl/worksheets/sheet1.xml']);
let s2 = new TextDecoder().decode(entries['xl/worksheets/sheet2.xml']);
s1 = setCachedValue(s1, 'B5', RC.dateToExcelSerial('2025-07-01'));
s1 = setCachedValue(s1, 'B13', RC.dateToExcelSerial('2025-08-01'));
s1 = setCachedValue(s1, 'B14', 'Notice of Determination');
s1 = setCachedValue(s1, 'B15', 'OK');
s1 = RC.setSheetCell(s1, 'B16', '151485', false); // UNGB — SPARR stays blank without it
s2 = setCachedValue(s2, 'B3', 'First Segment 0.69% for first 5 years');
s2 = setCachedValue(s2, 'B4', 'Second Segment 2.92% for years between 5 and 20');
s2 = setCachedValue(s2, 'B5', 'Third Segment 3.69% for years after 20');
s2 = setCachedValue(s2, 'E3', '1.69% for 20 years');
s2 = setCachedValue(s2, 'E4', '1.66% thereafter');
s2 = setCachedValue(s2, 'B8', '0.0234');
s2 = setCachedValue(s2, 'B11', RC.dateToExcelSerial('2025-08-01'));
s2 = setCachedValue(s2, 'B12', 'Notice of Determination');
s2 = setCachedValue(s2, 'B13', 'OK');
const filled = RC.buildStoredZip(Object.keys(entries).map((n) => ({
  name: n,
  data: n === 'xl/worksheets/sheet1.xml' ? new TextEncoder().encode(s1)
    : n === 'xl/worksheets/sheet2.xml' ? new TextEncoder().encode(s2) : entries[n],
})));
fs.writeFileSync('/tmp/filled.xlsx', Buffer.from(filled));

// 4. parse the filled file back
const res = RC.parseRatesXlsx(filled, { dopt: '2025-06-30' }, { readZip: ctx.R5Extract.readZip });
check('parseRatesXlsx ok', res.ok === true, JSON.stringify(res.errors));
if (res.ok) {
  check('segments 0.69/2.92/3.69', res.result.segments.map((x) => x.rate).join(',') === '0.69,2.92,3.69', JSON.stringify(res.result.segments));
  check('annuity 1.69/1.66', res.result.annuity.map((x) => x.rate).join(',') === '1.69,1.66', JSON.stringify(res.result.annuity));
  check('SPARR 2.34 accepted', res.result.sparr === 2.34, String(res.result.sparr));
  check('TID 2025-08-01', res.result.tid === '2025-08-01', res.result.tid);
  check('provenance 7 entries', res.result.provenance.length === 7, String(res.result.provenance.length));
  const applied = RC.applyRatesToData(demo, res.result);
  check('applyRatesToData sparr', applied.applied.sparr === true);
  const docxBytes = generateDocx(applied.data);
  fs.writeFileSync('/tmp/rates-filled.docx', Buffer.from(docxBytes));
  check('filled docx bytes non-empty', docxBytes.length > 10000, String(docxBytes.length));
}

// 5. unfilled demo docx (rates cells show CALCULATED, no provenance)
const plainBytes = generateDocx(demo);
fs.writeFileSync('/tmp/rates-unfilled.docx', Buffer.from(plainBytes));
check('unfilled docx bytes non-empty', plainBytes.length > 10000, String(plainBytes.length));

// 6. paste fallback
const paste = RC.parsePastedOutputs(
  'First Segment 0.69% for first 5 years\nSecond Segment 2.92% for years between 5 and 20\nThird Segment 3.69% for years after 20\n1.69% for 20 years\n1.66% thereafter\nSPARR 2.34%',
  { confirmed: true, dopt: '2025-06-30', planAnnivMMDD: '0101', tid: '2025-08-01', tidSource: 'Notice of Determination', tidStatus: 'OK', ungb: 151485 });
check('paste fallback ok', paste.ok === true, JSON.stringify(paste.errors));
if (paste.ok) {
  check('paste provenance marked pasted', paste.result.provenance[0].inputs.includes('pasted from calculator Outputs'));
  const applied2 = RC.applyRatesToData(demo, paste.result);
  fs.writeFileSync('/tmp/rates-pasted.docx', Buffer.from(generateDocx(applied2.data)));
}

// 7. validation refusals through the HTML path
const blank = RC.parseRatesXlsx(decoded, { dopt: '2025-06-30' }, { readZip: ctx.R5Extract.readZip });
check('blank template refused', blank.ok === false, JSON.stringify(blank.errors));
const wrongMonth = RC.parseRatesXlsx(filled, { dopt: '2025-05-31' }, { readZip: ctx.R5Extract.readZip });
check('wrong lookup month refused', wrongMonth.ok === false, JSON.stringify(wrongMonth.errors));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
