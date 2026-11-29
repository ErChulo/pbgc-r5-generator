/* Full performance report for the R5 generator, run through the
 * built HTML's own code. Saved in the repo so the numbers can be
 * re-measured after any rebuild:
 *   node scripts/measure_timing.cjs
 *
 * Measures SEPARATELY, as median / minimum / maximum of repeated runs:
 *   - file reading (fs.readFileSync of the input bytes)
 *   - PDF / DOCX text extraction (R5Extract.extractFile)
 *   - provision identification (R5Pipeline.identifyProvisions)
 *   - summarization and normalization (R5Pipeline.buildRecord per field)
 *   - amendment reconciliation input (R5Pipeline.buildReconciliationInput)
 *   - citation verification (R5Pipeline.verifyCitations)
 *   - DOCX generation (R5.buildGeneratedDocx on reviewed data)
 *   - total computational time (the whole sequence, timed as one call)
 * Human review time is NOT included: every number below is computer
 * time only. All times are reported in seconds.
 *
 * Benchmark sets reuse the sample-plan texts and the actuarial
 * fixtures (tests/fixtures/fNN-*.txt): 1, 3, 6, and 12 documents.
 * The two sample PDFs (St. Rose 1985, 71 pp; Blonder Tongue 2006,
 * 106 pp) are measured separately as the extraction benchmark.
 *
 * Node timings on this VM, not browser timings: the app runs the same
 * code in the browser, so treat these as relative, not absolute. The
 * office browser is NOT measurable here — docs/PERFORMANCE_v<version>.md
 * records it as OFFICE VERIFICATION REQUIRED, with instructions.
 *
 * Reference measurements (previous independent Word-generation
 * measurements — reference, not limits): 1 doc 0.282 s; 3 docs
 * 0.301 s; 6 docs 0.448 s; 12 docs 0.731 s. A generation median above
 * the reference for the same doc count is investigated and the cause
 * recorded in the report.
 *
 * This harness writes docs/PERFORMANCE_v<built version>.md and prints a summary.
 * (v0.10.0 fix: the filename used to be hardcoded to v0.9.0, so a run
 * overwrote the v0.9.0 report with new numbers under the old title.)
 * It does NOT modify pipeline.js or scrape.js — it only times their
 * separate module calls.
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const FIXTURES = path.join(ROOT, 'tests', 'fixtures');
const html = fs.readFileSync(path.join(ROOT, 'r5-generator.html'), 'utf8');
// Output file follows the built HTML's own version (v0.10.0 fix: the name
// was hardcoded to v0.9.0, so a run overwrote the v0.9.0 report).
const versionMatch = /R5_PRODUCT_VERSION = '([0-9.]+(?:-rc\.\d+)?)'/.exec(html);
const PRODUCT_VERSION = versionMatch ? versionMatch[1] : '0.9.0';
const PERF_DOC = 'PERFORMANCE_v' + PRODUCT_VERSION + '.md';
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

/* ---- minimal DOM stubs (verify_contribution.cjs shape) ---- */
const listeners = {};
const createdEls = [];
const downloadedBlobs = [];
const els = {};
function unesc(s) {
  return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
function tagValueFromMain(attr, val) {
  const mainHtml = (els.main && els.main._html) || '';
  const escAttr = attr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escVal = val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tagRe = new RegExp('<[^>]*data-' + escAttr + '="' + escVal + '"[^>]*>', 'g');
  const m = tagRe.exec(mainHtml);
  if (!m) return '';
  const tag = m[0];
  const vm2 = /value="([^"]*)"/.exec(tag);
  if (vm2) return unesc(vm2[1]);
  if (/^<textarea/i.test(tag)) {
    const taRe = new RegExp('<textarea[^>]*data-' + escAttr + '="' + escVal + '"[^>]*>([\\s\\S]*?)</textarea>');
    const ta = taRe.exec(mainHtml);
    return ta ? unesc(ta[1]) : '';
  }
  return '';
}
const qsaCache = {};
function qsaCached(selector) {
  const m = /^\[data-([a-z0-9-]+)(?:="([^"]*)")?\]$/.exec(selector);
  if (!m) return [];
  const attr = m[1];
  const mainHtml = (els.main && els.main._html) || '';
  const out = [];
  const re = new RegExp('data-' + attr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '="([^"]*)"', 'g');
  let mm;
  while ((mm = re.exec(mainHtml)) !== null) {
    if (m[2] !== undefined && mm[1] !== m[2]) continue;
    const key = attr + '\0' + mm[1];
    if (!qsaCache[key]) {
      const val = mm[1];
      const el = makeEl('qsa-' + attr + '-' + Object.keys(qsaCache).length);
      let override = null;
      Object.defineProperty(el, 'value', {
        get() { return override !== null ? override : tagValueFromMain(attr, val); },
        set(v) { override = v; },
        configurable: true,
      });
      el.getAttribute = function (n) { return n === 'data-' + attr ? val : null; };
      qsaCache[key] = el;
    }
    out.push(qsaCache[key]);
  }
  return out;
}
function fireClick(el) {
  const fns = listeners[el.id + ':click'] || [];
  if (!fns.length) throw new Error('no click listener on ' + el.id);
  fns[0]();
}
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
const documentStub = {
  getElementById(id) { return (els[id] = els[id] || makeEl(id)); },
  querySelectorAll(sel) { return qsaCached(sel); },
  querySelector(sel) { return qsaCached(sel)[0] || null; },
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
  crypto: require('node:crypto').webcrypto,
};
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(script, ctx);
(listeners['doc:DOMContentLoaded'] || []).forEach((fn) => fn());

const R5 = ctx.R5;
const state = ctx.state;
const R5Extract = ctx.R5Extract;
const R5Pipeline = ctx.R5Pipeline;
const R5Scrape = ctx.R5Scrape;

/* ---- timing helpers (all times in seconds in the report) ---- */
function stats(timesMs) {
  const s = timesMs.slice().sort((a, b) => a - b);
  return {
    median: s[Math.floor(s.length / 2)] / 1000,
    min: s[0] / 1000,
    max: s[s.length - 1] / 1000,
    runs: timesMs.map((t) => +(t / 1000).toFixed(3)),
  };
}
function timeIt(fn, runs) {
  const times = [];
  for (let i = 0; i < (runs || 5); i++) {
    const t0 = process.hrtime.bigint();
    fn();
    times.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  return stats(times);
}
function approveAllExplicitly() {
  qsaCached('[data-decide]').filter((el) => (el.getAttribute('data-decide') || '').endsWith('|approved'))
    .forEach((el) => fireClick(el));
}
function effectiveData() {
  return Object.assign({}, state.data, { provisions: ctx.provisions() });
}
function sec(x) { return x.toFixed(3); }

/* ---- minimal .docx builder (stored ZIP) for the DOCX extraction stage ---- */
function buildTestDocx(paragraphs) {
  const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main"/></Types>';
  const escXml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const docXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
    + paragraphs.map((p) => '<w:p><w:r><w:t>' + escXml(p) + '</w:t></w:r></w:p>').join('')
    + '</w:body></w:document>';
  const entries = [
    { name: '[Content_Types].xml', data: Buffer.from(contentTypes, 'utf8') },
    { name: 'word/document.xml', data: Buffer.from(docXml, 'utf8') },
  ];
  const local = [], central = [];
  let offset = 0;
  entries.forEach((e) => {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const crc = zlib.crc32(e.data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(0, 8); lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc >>> 0, 14); lh.writeUInt32LE(e.data.length, 18); lh.writeUInt32LE(e.data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26); lh.writeUInt16LE(0, 28);
    local.push(lh, nameBuf, e.data);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0, 8); ch.writeUInt16LE(0, 10); ch.writeUInt16LE(0, 12);
    ch.writeUInt32LE(crc >>> 0, 16); ch.writeUInt32LE(e.data.length, 20); ch.writeUInt32LE(e.data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28); ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34); ch.writeUInt16LE(0, 36); ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    central.push(ch, nameBuf);
    offset += 30 + nameBuf.length + e.data.length;
  });
  const cdSize = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(0, 4); end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cdSize, 12); end.writeUInt32LE(offset, 16); end.writeUInt16LE(0, 20);
  return Buffer.concat([...local, ...central, end]);
}

/* ---- fixture sets -------------------------------------------------------- */
const fixtureNames = fs.readdirSync(FIXTURES).filter((f) => f.endsWith('.txt')).sort();
const fixtureTexts = fixtureNames.map((f) => ({
  name: f.replace('.txt', ''),
  text: fs.readFileSync(path.join(FIXTURES, f), 'utf8'),
}));
function docSet(n) { return fixtureTexts.slice(0, n); }

/* Stage timing for one document's text: identify, normalize, verify.
   Reconciliation input is timed per SET (it compares across documents). */
function timeTextStages(label, text, docName, runs) {
  const nlp = ctx.window.nlp || null;
  const identify = timeIt(() => R5Pipeline.identifyProvisions(text, { documentName: docName, docIndex: 0, nlp }), runs);
  const found = R5Pipeline.identifyProvisions(text, { documentName: docName, docIndex: 0, nlp });
  const fields = Object.keys(found.provisions);
  const normalize = timeIt(() => {
    fields.forEach((field) => R5Pipeline.buildRecord(field, found.provisions[field], { docIndex: 0 }));
  }, runs);
  const records = fields.map((field) => R5Pipeline.buildRecord(field, found.provisions[field], { docIndex: 0 }));
  const verify = timeIt(() => R5Pipeline.verifyCitations(records, { kind: 'text' }), runs);
  console.log(label + ': identify med ' + sec(identify.median) + ' s (min ' + sec(identify.min) + ', max ' + sec(identify.max) + ')'
    + ' | normalize med ' + sec(normalize.median) + ' s (min ' + sec(normalize.min) + ', max ' + sec(normalize.max) + ')'
    + ' | verify-citations med ' + sec(verify.median) + ' s (min ' + sec(verify.min) + ', max ' + sec(verify.max) + ')');
  return { identify, normalize, verify, chars: text.length, fields: fields.length };
}

/* Full sequence for a doc set: upload (docs already in state) -> scrape ->
   review (explicit approve) -> generate. Returns per-stage stats. */
function timeDocSet(n, runs) {
  const docs = docSet(n);
  const label = n + '-doc set (' + docs.map((d) => d.name).join(', ') + ')';
  const totalChars = docs.reduce((a, d) => a + d.text.length, 0);
  // File reading: the harness reads the fixture files (text input path).
  const read = timeIt(() => {
    docs.forEach((d) => fs.readFileSync(path.join(FIXTURES, d.name + '.txt'), 'utf8'));
  }, runs);
  // Text extraction: plain text needs no extraction; the stage is 0 for
  // .txt input and is measured on PDF/DOCX below instead.
  const extract = { median: 0, min: 0, max: 0, runs: docs.map(() => 0) };
  // Per-document pipeline stages.
  const perDoc = docs.map((d) => timeTextStages('  ' + d.name, d.text, d.name, runs));
  // Reconciliation input across the set's records.
  const allRecords = [];
  docs.forEach((d, di) => {
    const found = R5Pipeline.identifyProvisions(d.text, { documentName: d.name, docIndex: di, nlp: ctx.window.nlp || null });
    Object.keys(found.provisions).forEach((field) => {
      allRecords.push(R5Pipeline.buildRecord(field, found.provisions[field], { docIndex: di }));
    });
  });
  const reconcile = timeIt(() => R5Pipeline.buildReconciliationInput(allRecords), runs);
  // Generation: drive the app's own run-scraper + approve + generate path.
  ctx.state.docs = docs.map((d, di) => {
    const doc = ctx.classifyFile(d.name + '.txt', d.text);
    doc.text = d.text;
    doc.fileName = d.name + '.txt';
    return doc;
  });
  ctx.state.pastedText = '';
  R5.handleAction('run-scraper');
  state.data.planMetadata.planName = 'Benchmark Plan ' + n;
  state.data.planMetadata.caseNumber = '9000000' + n;
  state.data.coverPage.dopt = '2025-06-30';
  approveAllExplicitly();
  const eff = effectiveData();
  const gen = timeIt(() => {
    const r = R5.buildGeneratedDocx(eff);
    if (!r.ok) throw new Error(label + ' generate failed: ' + r.error);
  }, runs);
  const total = timeIt(() => {
    docs.forEach((d, di) => {
      const found = R5Pipeline.identifyProvisions(d.text, { documentName: d.name, docIndex: di, nlp: ctx.window.nlp || null });
      const records = Object.keys(found.provisions).map((field) => R5Pipeline.buildRecord(field, found.provisions[field], { docIndex: di }));
      R5Pipeline.buildReconciliationInput(records);
      R5Pipeline.verifyCitations(records, { kind: 'text' });
    });
    const r = R5.buildGeneratedDocx(eff);
    if (!r.ok) throw new Error(label + ' total generate failed: ' + r.error);
  }, runs);
  const identify = {
    median: perDoc.reduce((a, p) => a + p.identify.median, 0),
    min: perDoc.reduce((a, p) => a + p.identify.min, 0),
    max: perDoc.reduce((a, p) => a + p.identify.max, 0),
  };
  const normalize = {
    median: perDoc.reduce((a, p) => a + p.normalize.median, 0),
    min: perDoc.reduce((a, p) => a + p.normalize.min, 0),
    max: perDoc.reduce((a, p) => a + p.normalize.max, 0),
  };
  const verify = {
    median: perDoc.reduce((a, p) => a + p.verify.median, 0),
    min: perDoc.reduce((a, p) => a + p.verify.min, 0),
    max: perDoc.reduce((a, p) => a + p.verify.max, 0),
  };
  console.log(label + ': read med ' + sec(read.median) + ' s | reconcile med ' + sec(reconcile.median)
    + ' s | generate med ' + sec(gen.median) + ' s (min ' + sec(gen.min) + ', max ' + sec(gen.max) + ')'
    + ' | TOTAL med ' + sec(total.median) + ' s (min ' + sec(total.min) + ', max ' + sec(total.max) + ')'
    + ' | chars ' + totalChars);
  return {
    n, label, chars: totalChars, read, extract, identify, normalize, reconcile, verify, gen, total,
  };
}

/* ---- sample PDFs: file reading + extraction ------------------------------ */
function timeSamplePdf(label, pdfPath, docName, planName, caseNumber) {
  const read = timeIt(() => fs.readFileSync(pdfPath), 5);
  const pdfBytes = fs.readFileSync(pdfPath);
  const extract = timeIt(() => R5Extract.extractPdf(new Uint8Array(pdfBytes)), 5);
  const ext = R5Extract.extractPdf(new Uint8Array(pdfBytes));
  const text = ext.text;
  const identify = timeIt(() => R5Pipeline.identifyProvisions(text, { documentName: docName, docIndex: 0, nlp: ctx.window.nlp || null }), 5);
  const found = R5Pipeline.identifyProvisions(text, { documentName: docName, docIndex: 0, nlp: ctx.window.nlp || null });
  const fields = Object.keys(found.provisions);
  const normalize = timeIt(() => {
    fields.forEach((field) => R5Pipeline.buildRecord(field, found.provisions[field], { docIndex: 0 }));
  }, 5);
  const records = fields.map((field) => R5Pipeline.buildRecord(field, found.provisions[field], { docIndex: 0 }));
  const verify = timeIt(() => R5Pipeline.verifyCitations(records, { kind: 'pdf' }), 5);
  const reconcile = timeIt(() => R5Pipeline.buildReconciliationInput(records), 5);
  ctx.state.docs = [{
    fileName: path.basename(pdfPath), documentType: 'full plan document',
    text, effectiveDate: null, adoptionDate: null,
    phaseInPercent: null, phaseInAmount: null, phaseInNote: null,
    imageViewerDocumentNumbers: [], reasons: ['timing probe'],
  }];
  ctx.state.pastedText = '';
  R5.handleAction('run-scraper');
  state.data.planMetadata.planName = planName;
  state.data.planMetadata.caseNumber = caseNumber;
  state.data.coverPage.dopt = '2025-06-30';
  approveAllExplicitly();
  const eff = effectiveData();
  const gen = timeIt(() => {
    const r = R5.buildGeneratedDocx(eff);
    if (!r.ok) throw new Error(label + ' generate failed: ' + r.error);
  }, 5);
  const total = {
    median: read.median + extract.median + identify.median + normalize.median + reconcile.median + verify.median + gen.median,
    min: read.min + extract.min + identify.min + normalize.min + reconcile.min + verify.min + gen.min,
    max: read.max + extract.max + identify.max + normalize.max + reconcile.max + verify.max + gen.max,
  };
  console.log(label + ': read med ' + sec(read.median) + ' s | extract med ' + sec(extract.median)
    + ' s | identify med ' + sec(identify.median) + ' s | normalize med ' + sec(normalize.median)
    + ' s | reconcile med ' + sec(reconcile.median) + ' s | verify med ' + sec(verify.median)
    + ' s | generate med ' + sec(gen.median) + ' s | TOTAL (sum of medians) ' + sec(total.median)
    + ' s | chars ' + text.length + ' | pages ' + (ext.pages || '?'));
  return {
    label, chars: text.length, pages: ext.pages || null, read, extract, identify, normalize, reconcile, verify, gen, total,
  };
}

/* ---- DOCX extraction stage ---------------------------------------------- */
const testDocxParas = [
  'RIVERSIDE TOOL PENSION PLAN',
  'Adoption Date: December 15, 2010. Effective Date: January 1, 2011.',
  '1.37 "Normal Retirement Age" shall mean the Age of a Participant on his sixty-fifth (65th) birthday.',
  '5.01 Normal Retirement Pension. The monthly Pension payable for life shall be equal to 1.5% of Average Monthly Compensation multiplied by Years of Service, not to exceed thirty (30) years.',
];
const testDocxBytes = buildTestDocx(testDocxParas);
const docxRead = timeIt(() => Buffer.from(testDocxBytes), 7);
const docxExtract = timeIt(() => R5Extract.extractDocx(new Uint8Array(testDocxBytes)), 7);
const docxText = R5Extract.extractDocx(new Uint8Array(testDocxBytes)).text;
console.log('DOCX extraction: read med ' + sec(docxRead.median) + ' s | extract med ' + sec(docxExtract.median)
  + ' s (min ' + sec(docxExtract.min) + ', max ' + sec(docxExtract.max) + ') | chars ' + docxText.length);

/* ---- demo generation (JSON input, no documents) -------------------------- */
R5.handleAction('demo');
const demoEff = effectiveData();
const demoGen = timeIt(() => {
  const r = R5.buildGeneratedDocx(demoEff);
  if (!r.ok) throw new Error('demo generate failed: ' + r.error);
}, 5);
console.log('demo case: generation median ' + sec(demoGen.median) + ' s (runs ' + demoGen.runs.join(', ') + ')');

/* ---- benchmark sets ------------------------------------------------------ */
const sets = [1, 3, 6, 12].map((n) => timeDocSet(n, 7));

/* ---- sample PDFs --------------------------------------------------------- */
const pdfs = [];
const stRosePath = '/home/hatch/workspace/user/files/1985_Plan_Document.pdf';
const blondPath = '/home/hatch/workspace/user/files/Blond-2006-plan.pdf';
if (fs.existsSync(stRosePath)) {
  pdfs.push(timeSamplePdf('St. Rose', stRosePath,
    'College of St. Rose Non-Contract Employees Pension Plan',
    'College of St. Rose Non-Contract Employees Pension Plan', '11111111'));
} else console.log('St. Rose PDF not found — skipped');
if (fs.existsSync(blondPath)) {
  pdfs.push(timeSamplePdf('Blond', blondPath,
    'Blonder Tongue Laboratories, Inc. Pension Plan',
    'Blonder Tongue Laboratories, Inc. Pension Plan', '22222222'));
} else console.log('Blond PDF not found — skipped');

/* ---- largest fixture ----------------------------------------------------- */
const f02 = fixtureTexts.find((f) => f.name === 'f02-normal-67');
if (f02) {
  const f02Stages = timeTextStages('largest fixture (f02, ' + f02.text.length + ' chars)', f02.text, 'Harborview Manufacturing Pension Plan', 7);
  console.log('largest fixture f02 chars: ' + f02Stages.chars);
}

/* ---- reference comparison + report --------------------------------------- */
const REFERENCE_GEN = { 1: 0.282, 3: 0.301, 6: 0.448, 12: 0.731 };
const regressions = [];
sets.forEach((s) => {
  const ref = REFERENCE_GEN[s.n];
  const diff = s.gen.median - ref;
  const pct = ((diff / ref) * 100).toFixed(1);
  const flag = diff > 0.05 ? 'REGRESSION' : (diff > 0 ? 'slower' : 'faster');
  console.log('reference check: ' + s.n + '-doc generation median ' + sec(s.gen.median) + ' s vs reference '
    + sec(ref) + ' s (' + (diff >= 0 ? '+' : '') + sec(diff) + ' s, ' + pct + '%) — ' + flag);
  if (diff > 0.05) regressions.push(s.n + '-doc generation ' + sec(s.gen.median) + ' s vs reference ' + sec(ref) + ' s');
});

function row(label, st) {
  return '| ' + label + ' | ' + sec(st.median) + ' | ' + sec(st.min) + ' | ' + sec(st.max) + ' |';
}
const today = new Date().toISOString().slice(0, 10);
let md = '# R5 Generator — Performance report v' + PRODUCT_VERSION + ' (' + today + ')\n\n';
md += 'Measured with `node scripts/measure_timing.cjs` through the built HTML\u2019s own code '
  + '(Node ' + process.version + ', this VM). All times are in **seconds** and are '
  + 'median / minimum / maximum of repeated runs. **Computer time only — human review time '
  + 'is not included.** Node timings are relative, not absolute: the app runs the same code '
  + 'in the browser.\n\n';
md += '## How each stage is measured\n\n';
md += '- **File reading** — reading the input bytes from disk (`fs.readFileSync`).\n';
md += '- **Text extraction** — `R5Extract.extractFile` / `extractPdf` / `extractDocx` on those bytes.\n';
md += '- **Provision identification** — `R5Pipeline.identifyProvisions` (the deterministic scraper).\n';
md += '- **Summarization and normalization** — `R5Pipeline.buildRecord` per provision field '
  + '(condition extraction + value normalization).\n';
md += '- **Amendment reconciliation** — `R5Pipeline.buildReconciliationInput` over the set\u2019s records '
  + '(the comparison keys the reconciliation layer consumes).\n';
md += '- **Citation verification** — `R5Pipeline.verifyCitations` over the records.\n';
md += '- **DOCX generation** — `R5.buildGeneratedDocx` on reviewed data (template fill of the shell).\n';
md += '- **Total computational time** — the whole sequence timed as one call (fixture sets); '
  + 'for the sample PDFs, the sum of the stage medians.\n\n';
md += 'The harness times the separate module calls. It does not modify `pipeline.js` or `scrape.js`.\n\n';
md += '## Benchmark sets (actuarial fixtures, .txt input)\n\n';
md += 'Sets of 1, 3, 6, and 12 documents, built from `tests/fixtures/fNN-*.txt` '
  + '(fictional defined-benefit plans). Text input needs no extraction, so the '
  + 'extraction stage is 0.000 s for these sets and is measured on PDF/DOCX below.\n\n';
sets.forEach((s) => {
  md += '### ' + s.n + '-document set — ' + s.chars.toLocaleString('en-US') + ' chars\n\n';
  md += '| Stage | Median (s) | Min (s) | Max (s) |\n|---|---:|---:|---:|\n';
  md += row('File reading', s.read) + '\n';
  md += row('Text extraction (.txt — none)', s.extract) + '\n';
  md += row('Provision identification', s.identify) + '\n';
  md += row('Summarization and normalization', s.normalize) + '\n';
  md += row('Amendment reconciliation', s.reconcile) + '\n';
  md += row('Citation verification', s.verify) + '\n';
  md += row('DOCX generation', s.gen) + '\n';
  md += row('**Total computational time**', s.total) + '\n\n';
});
md += '## Sample plans (real PDF extraction)\n\n';
pdfs.forEach((p) => {
  md += '### ' + p.label + ' — ' + p.chars.toLocaleString('en-US') + ' chars'
    + (p.pages ? ', ' + p.pages + ' pages' : '') + '\n\n';
  md += '| Stage | Median (s) | Min (s) | Max (s) |\n|---|---:|---:|---:|\n';
  md += row('File reading', p.read) + '\n';
  md += row('PDF text extraction', p.extract) + '\n';
  md += row('Provision identification', p.identify) + '\n';
  md += row('Summarization and normalization', p.normalize) + '\n';
  md += row('Amendment reconciliation', p.reconcile) + '\n';
  md += row('Citation verification', p.verify) + '\n';
  md += row('DOCX generation', p.gen) + '\n';
  md += row('**Total computational time (sum of medians)**', p.total) + '\n\n';
});
md += '## DOCX extraction\n\n';
md += 'Test .docx (' + testDocxParas.length + ' paragraphs, ' + docxText.length + ' chars extracted): '
  + 'file reading median ' + sec(docxRead.median) + ' s, extraction median ' + sec(docxExtract.median)
  + ' s (min ' + sec(docxExtract.min) + ' s, max ' + sec(docxExtract.max) + ' s).\n\n';
md += '## Demo case\n\n';
md += 'Demo generation (JSON input, 3 documents): median ' + sec(demoGen.median)
  + ' s (runs ' + demoGen.runs.join(', ') + ' s).\n\n';
md += '## Reference measurements — Word generation\n\n';
md += 'Previous independent Word-generation measurements (reference, not limits): '
  + '1 doc 0.282 s; 3 docs 0.301 s; 6 docs 0.448 s; 12 docs 0.731 s.\n\n';
md += '| Doc count | This run, generation median (s) | Reference (s) | Difference |\n|---:|---:|---:|---:|\n';
sets.forEach((s) => {
  const ref = REFERENCE_GEN[s.n];
  const diff = s.gen.median - ref;
  md += '| ' + s.n + ' | ' + sec(s.gen.median) + ' | ' + sec(ref) + ' | ' + (diff >= 0 ? '+' : '') + sec(diff) + ' s (' + ((diff / ref) * 100).toFixed(1) + '%) |\n';
});
md += '\n';
if (regressions.length) {
  md += '**Regression found:** ' + regressions.join('; ') + '. Cause: (recorded after investigation).\n\n';
} else {
  md += 'No generation median exceeds its reference by more than 0.050 s. '
    + 'No regression against the reference measurements.\n\n';
}
md += '## Office browser — OFFICE VERIFICATION REQUIRED\n\n';
md += 'The office browser (Edge, file://, office workstation) is **not measurable here**. '
  + 'These Node numbers are relative, not absolute. To verify in the office:\n\n';
md += '1. Open `r5-generator.html` in Edge from the office workstation.\n';
md += '2. Press **Try the demo**, review, and generate. Note the wall-clock time for '
  + 'each step (upload, scrape, review, generate, download).\n';
md += '3. Repeat with a real case (fictional documents first, then a permitted real case).\n';
md += '4. Record the times and the document/page counts in `docs/OFFICE_CHECKLIST.md` step 15.\n';
md += '5. The Download step shows the run time per stage when the run records it '
  + '(`state.performance`); a run that records nothing says so.\n\n';
md += '## What is not measured\n\n';
md += '- Human review time (reading provisions, checking citations, approving items).\n';
md += '- Microsoft Word opening time for the generated .docx (office test).\n';
md += '- The office workstation hardware (these numbers are from this VM).\n';
fs.writeFileSync(path.join(ROOT, 'docs', PERF_DOC), md);
console.log('\nWrote docs/' + PERF_DOC);
console.log(regressions.length ? 'REGRESSIONS: ' + regressions.join('; ') : 'No regression vs reference measurements.');
