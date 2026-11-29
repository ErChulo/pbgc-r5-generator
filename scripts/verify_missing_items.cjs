/* E2E harness for the v0.5.0 missing-items scraper prompt, run through the
 * HTML's own code. Saved in the repo so the feature can be re-verified
 * after any rebuild:
 *   node scripts/verify_missing_items.cjs
 * Companion check (filled values in the generated .docx, via python-docx):
 *   python3 scripts/verify_missing_items_docx.py
 *
 * What it checks, in order:
 *  1. the St. Rose PDF extracts through the HTML's own extractor
 *     (R5Extract.extractPdf on ~/workspace/user/files/1985_Plan_Document.pdf
 *     — NOT the pdftotext text in ~/workspace/pbgc_review/plan_docs/)
 *  2. the HTML's own scraper (R5Scrape.scrapePlanText, with compromise.js)
 *     finds exactly 7 missing items on St. Rose
 *  3. the missing-items prompt generated from that state lists exactly
 *     those 7 and no others, grouped by document, with the count filled in
 *  4. the Step 2 UI shows the missing-items card, and the
 *     "Download missing-items prompt" action downloads that prompt
 *  5. a SIMULATED LLM JSON payload for those 7 merges: all 7 slots filled,
 *     no other slot changed, a payload value for a filled slot ignored
 *  6. the Review UI shows the merge report card
 *  7. the generated .docx (R5.fillTemplate on the merged data, filling
 *     the embedded Plan Summary shell) contains the filled values
 *     (checked by verify_missing_items_docx.py)
 *
 * v0.6.0: generation is template fill — see docs/TEMPLATE_FILL.md.
 * Step 6 below fills the embedded shell (copy B) via R5.fillTemplate;
 * the from-scratch builder is gone.
 * SIMULATED payload: the 7 missing provisions are genuinely absent from
 * the St. Rose document (verified by direct read), so the values below are
 * INVENTED for mechanism testing only — each is prefixed SIMULATED. They
 * test that the merge fills slots and the .docx carries them; they are not
 * real plan provisions and must never be presented as the plan's values.
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { planDocBytes, planDocPath } = require('./planDocs.cjs');

// H1 (v0.11.4-rc.2): the .docx check (verify_missing_items_docx.py)
// skips only when this harness skips before it writes the file, so
// this harness leaves a marker when it skips. Clear a stale marker
// from an earlier run first, so a full run never leaves one behind.
const SKIP_MARKER = '/tmp/missing-filled.skipped';
try { fs.unlinkSync(SKIP_MARKER); } catch (e) { /* no marker: fine */ }

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'r5-generator.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('PASS  ' + name); }
  else { failed++; console.log('FAIL  ' + name + (extra ? ' :: ' + extra : '')); }
}

/* ---- minimal DOM stubs (same shape as verify_rates_roundtrip.cjs) ---- */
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
check('R5.PLAN_SUMMARY_SHELL_B64 exposed', typeof R5.PLAN_SUMMARY_SHELL_B64 === 'string' && R5.PLAN_SUMMARY_SHELL_B64.length > 10000, 'len ' + String(R5.PLAN_SUMMARY_SHELL_B64 && R5.PLAN_SUMMARY_SHELL_B64.length));
check('embedded shell SHA-256 is copy B', (() => {
  const crypto = require('crypto');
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
check('R5.missingPrompt exposed', !!R5.missingPrompt);
check('R5.MISSING_ITEMS_PROMPT_TEMPLATE exposed', typeof R5.MISSING_ITEMS_PROMPT_TEMPLATE === 'string' && R5.MISSING_ITEMS_PROMPT_TEMPLATE.length > 1000, 'len ' + String(R5.MISSING_ITEMS_PROMPT_TEMPLATE && R5.MISSING_ITEMS_PROMPT_TEMPLATE.length));
check('embedded template still carries its placeholders (filled at runtime)', R5.MISSING_ITEMS_PROMPT_TEMPLATE.includes('{{MISSING_ITEMS}}') && R5.MISSING_ITEMS_PROMPT_TEMPLATE.includes('{{MISSING_COUNT}}'));
check('R5.mergePartialR5Json exposed', !!R5.mergePartialR5Json);
check('R5.flexIsPartialR5Json exposed', !!R5.flexIsPartialR5Json);
check('R5.handleAction exposed', !!R5.handleAction);
check('compromise.js loaded (window.nlp)', !!ctx.window.nlp, 'scraper would fall back to regex only without it');

// boot the app
(listeners['doc:DOMContentLoaded'] || []).forEach((fn) => fn());

/* 1. extract the St. Rose PDF with the HTML's own extractor */
const pdfBytes = planDocBytes('1985_Plan_Document.pdf', 'St. Rose PDF');
if (!pdfBytes) {
  // R3 (v0.11.4): every remaining check in this script reads the
  // St. Rose PDF, so a skip here ends the run — the checks above
  // already ran, and nothing failed.
  // H1 (v0.11.4-rc.2): leave a marker with the reason, so the .docx
  // check can tell this skip (SKIP, exit 0) from a run that wrote no
  // file (FAIL). The marker is cleared at the start of each run.
  fs.writeFileSync(SKIP_MARKER, 'St. Rose PDF absent (R5_PLAN_DOCS unset; looked for ' + planDocPath('1985_Plan_Document.pdf') + ')');
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}
const extracted = ctx.R5Extract.extractPdf(new Uint8Array(pdfBytes));
check('St. Rose PDF extracts text', typeof extracted.text === 'string' && extracted.text.length > 100000, 'chars ' + String(extracted.text && extracted.text.length));
check('St. Rose PDF page count', extracted.pages === 71, 'pages ' + String(extracted.pages));

/* 2. run the HTML's own scraper on the app-extracted text */
const nlp = ctx.window.nlp || null;
const scraped = ctx.R5Scrape.scrapePlanText(extracted.text, { documentName: 'College of St. Rose Non-Contract Employees Pension Plan', docIndex: 0, nlp, documentType: 'full plan document' });
const counts = { present: 0, notApplicable: 0, missing: 0, ambiguous: 0 };
const missingFields = [];
R5.ITEM_QUESTIONS.forEach((q) => {
  const a = scraped.provisions[q.field] || { status: 'missing' };
  counts[a.status] = (counts[a.status] || 0) + 1;
  if (a.status === 'missing') missingFields.push(q.field);
});
console.log('scraper counts on St. Rose (app-extracted text):', JSON.stringify(counts));
console.log('missing fields:', missingFields.join(', '));
check('St. Rose: 7 missing', counts.missing === 7, 'got ' + counts.missing);
check('St. Rose: 0 ambiguous', counts.ambiguous === 0, 'got ' + counts.ambiguous);
const EXPECTED_MISSING = ['adoptionDate', 'compensationUsed', 'lateRetirementAdjustment', 'mandatoryEECContributions', 'mandatoryEECInterest', 'mandatoryEECWithdrawn', 'topHeavyMinimumAppliesToKey'];
check('missing fields are the expected 7', JSON.stringify(missingFields.slice().sort()) === JSON.stringify(EXPECTED_MISSING.slice().sort()), missingFields.join(', '));

/* Build the full R5 JSON the way runScraper does, so it can be imported
   through the app's own importJson. Header is synthetic (case 00000000). */
const full = JSON.parse(JSON.stringify(R5.DEMO_R5_JSON));
full.planMetadata.planName = 'College of St. Rose Non-Contract Employees Pension Plan';
full.planMetadata.planNumber = null;
full.planMetadata.caseNumber = '00000000';
full.coverPage.dopt = '2025-06-30';
full.documentColumns = [{
  documentName: 'College of St. Rose Non-Contract Employees Pension Plan',
  documentType: 'full plan document', effectiveDate: '1985-07-01',
  adoptionDate: '1985-06-15', phaseInPercent: null, imageViewerDocumentNumbers: [],
}];
R5.ITEM_QUESTIONS.forEach((q) => {
  full.provisions[q.field] = [scraped.provisions[q.field] || { status: 'missing', value: null, citation: null, note: null, audit: ['scraper: no text read'] }];
});

/* 3. the missing-items prompt from that state */
const prompt = R5.missingPromptBuild(R5.MISSING_ITEMS_PROMPT_TEMPLATE, full, R5.ITEM_QUESTIONS);
check('prompt generated (not null)', typeof prompt === 'string' && prompt.length > 500, 'len ' + String(prompt && prompt.length));
check('prompt count says 7', prompt.includes('{{MISSING_COUNT}}') === false && prompt.includes('7 item'), 'count placeholder not replaced');
check('prompt has no placeholders left', !prompt.includes('{{MISSING_ITEMS}}') && !prompt.includes('{{MISSING_COUNT}}'));
EXPECTED_MISSING.forEach((f) => {
  const q = R5.ITEM_QUESTIONS.find((x) => x.field === f);
  check('prompt lists ' + f, prompt.includes('[' + f + ']') && prompt.includes(q.n + ') '), 'question ' + q.n);
});
const foundFields = R5.ITEM_QUESTIONS.filter((q) => missingFields.indexOf(q.field) < 0);
let leaked = foundFields.filter((q) => prompt.includes('[' + q.field + ']'));
check('prompt lists NO found item', leaked.length === 0, 'leaked: ' + leaked.map((q) => q.field).join(', '));
check('prompt grouped under Document D1', prompt.includes('### Document D1'));
check('prompt says answer ONLY the listed items', prompt.includes('Answer ONLY'));
check('prompt leaves PBGC rates null', prompt.includes('PBGC rates') && prompt.includes('null'));

/* 4. import the full JSON through the app's own importJson, go back to
   Scrape (import lands on Review), then check Step 2 */
els.jsonPaste = els.jsonPaste || makeEl('jsonPaste');
els.jsonPaste.value = JSON.stringify(full);
R5.importJson();
R5.handleAction('to-scrape');
const step2Html = els.main ? els.main._html : '';
check('Step 2 renders after import', step2Html.length > 1000, 'len ' + step2Html.length);
check('Step 2 shows the missing-items card', step2Html.includes('Download missing-items prompt'));
check('Step 2 shows the count (7 items missing)', step2Html.includes('7 item(s) missing'));
check('Step 2 card says the prompt covers those 7', step2Html.includes('this prompt covers those 7'));

/* 4b. the download action downloads that prompt */
downloadedBlobs.length = 0; createdEls.length = 0;
R5.handleAction('download-missing-prompt');
check('download-missing-prompt produced a blob', downloadedBlobs.length === 1, 'blobs ' + downloadedBlobs.length);
const downloadedText = downloadedBlobs.length ? downloadedBlobs[0].parts.join('') : '';
check('downloaded prompt is the generated prompt', downloadedText === prompt);
const dlAnchor = createdEls.find((e) => e.download);
check('download filename is r5-missing-items-prompt.md', dlAnchor && dlAnchor.download === 'r5-missing-items-prompt.md', dlAnchor && dlAnchor.download);

/* 5. SIMULATED LLM payload for the 7 missing items, then merge */
const DOC = 'College of St. Rose Non-Contract Employees Pension Plan';
function simAns(value, section, page) {
  return { status: 'present', value, citation: { document: DOC, page, section, imageViewerDocumentNumber: null }, note: null, audit: ['SIMULATED D1 §' + section + ' p' + page] };
}
const partial = {
  documentColumns: JSON.parse(JSON.stringify(full.documentColumns)),
  provisions: {
    adoptionDate: [simAns('SIMULATED 1985-06-15', '1.1', 1)],
    compensationUsed: [simAns('SIMULATED base pay', '5.3', 10)],
    lateRetirementAdjustment: [simAns('SIMULATED actuarial increase', '8.2', 13)],
    mandatoryEECContributions: [simAns('SIMULATED 3% of comp', '12.1', 17)],
    mandatoryEECInterest: [simAns('SIMULATED 5% per yr', '12.2', 17)],
    mandatoryEECWithdrawn: [simAns('SIMULATED refund on withdrawal', '12.3', 17)],
    topHeavyMinimumAppliesToKey: [simAns('SIMULATED yes', '13.2', 18)],
    /* a value for a slot the app already has — must be ignored, never overwritten */
    accrualFactor: [simAns('SIMULATED 9.9% (must be ignored)', '5.1', 9)],
  },
};
check('partial payload detected as partial', R5.flexIsPartialR5Json(partial) === true);
check('full payload NOT detected as partial', R5.flexIsPartialR5Json(full) === false);
const before = JSON.stringify(full.provisions);
const merged = R5.mergePartialR5Json(full, partial);
check('merge ok', merged.ok === true, JSON.stringify(merged.errors));
check('merge filled exactly 7 slots', merged.filled.length === 7, 'filled ' + merged.filled.length);
check('merge filled the expected 7 fields', JSON.stringify(merged.filled.map((f) => f.field).sort()) === JSON.stringify(EXPECTED_MISSING.slice().sort()), merged.filled.map((f) => f.field).join(', '));
check('merge ignored the already-present accrualFactor', merged.ignored.length === 1 && merged.ignored[0].field === 'accrualFactor', JSON.stringify(merged.ignored));
check('accrualFactor NOT overwritten by the merge', merged.data.provisions.accrualFactor[0].value === full.provisions.accrualFactor[0].value, merged.data.provisions.accrualFactor[0].value);
EXPECTED_MISSING.forEach((f) => {
  check('merged slot filled: ' + f, merged.data.provisions[f][0].status === 'present' && String(merged.data.provisions[f][0].value).indexOf('SIMULATED') === 0);
});
const after = JSON.parse(JSON.stringify(merged.data.provisions));
Object.keys(after).forEach((f) => {
  if (EXPECTED_MISSING.indexOf(f) < 0) {
    if (JSON.stringify(after[f]) !== JSON.stringify(JSON.parse(before)[f])) {
      check('no other slot changed: ' + f, false, 'slot changed');
    }
  }
});
check('no other slot changed', (() => {
  const b = JSON.parse(before);
  return Object.keys(after).every((f) => EXPECTED_MISSING.indexOf(f) >= 0 || JSON.stringify(after[f]) === JSON.stringify(b[f]));
})());
check('merge report mentions 7 filled', merged.report.join(' ').includes('filled 7 missing slot(s)'));

/* 5b. the same merge through the app's own importJson (partial path) */
els.jsonPaste.value = JSON.stringify(partial);
R5.importJson();
const reviewHtml = els.main ? els.main._html : '';
check('Review renders after partial import', reviewHtml.length > 1000, 'len ' + reviewHtml.length);
check('Review shows the partial-import report card', reviewHtml.includes('Partial import'));
check('Review shows the filled count', reviewHtml.includes('filled 7 missing slot(s)'));
check('Review lists the ignored accrualFactor value', reviewHtml.includes('accrualFactor') && reviewHtml.includes('not overwritten'));
check('Review shows a filled SIMULATED value', reviewHtml.includes('SIMULATED 3% of comp'));

/* 6. generate the .docx from the merged data (template fill, v0.6.0) */
const docxBytes = generateDocx(merged.data);
fs.writeFileSync('/tmp/missing-filled.docx', Buffer.from(docxBytes));
check('filled .docx bytes non-empty', docxBytes.length > 10000, String(docxBytes.length));
check('filled .docx is a ZIP (PK)', docxBytes[0] === 0x50 && docxBytes[1] === 0x4b);

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
