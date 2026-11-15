/* Timing probe for the v0.8.0 R5 generator, run through the built HTML's
 * own code. Saved in the repo so the numbers can be re-measured after any
 * rebuild:
 *   node scripts/measure_timing.cjs
 *
 * Measures, as the median of 5 runs each:
 *   - PDF text extraction (extractPdf) for St. Rose and Blond
 *   - scraper extraction (scrapePlanText) for St. Rose, Blond, and the
 *     largest actuarial fixture (f02-normal-67)
 *   - .docx generation (buildGeneratedDocx) for the demo case, St. Rose,
 *     Blond, and the largest fixture
 * Node timings, not browser timings: the app runs the same code in the
 * browser, so treat these as relative, not absolute, numbers.
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'r5-generator.html'), 'utf8');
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

function median(times) {
  const s = times.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}
function timeIt(fn, runs) {
  const times = [];
  for (let i = 0; i < (runs || 5); i++) {
    const t0 = process.hrtime.bigint();
    fn();
    times.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  return { median: median(times), runs: times.map((t) => Math.round(t)) };
}
function approveAllExplicitly() {
  qsaCached('[data-decide]').filter((el) => (el.getAttribute('data-decide') || '').endsWith('|approved'))
    .forEach((el) => fireClick(el));
}
function effectiveData() {
  const eff = Object.assign({}, state.data, { provisions: ctx.provisions() });
  return eff;
}

/* ---- demo: generation only (the demo is JSON, not a document) ---- */
R5.handleAction('demo');
const demoEff = effectiveData();
const demoGen = timeIt(() => {
  const r = R5.buildGeneratedDocx(demoEff);
  if (!r.ok) throw new Error('demo generate failed: ' + r.error);
});
console.log('demo case: generation median ' + demoGen.median.toFixed(0) + ' ms (runs ' + demoGen.runs.join(', ') + ')');

/* ---- St. Rose + Blond: PDF extract, scrape, generation ---- */
function measurePlan(label, pdfPath, docName, planName, caseNumber) {
  const pdfBytes = fs.readFileSync(pdfPath);
  const pdfExtract = timeIt(() => ctx.R5Extract.extractPdf(new Uint8Array(pdfBytes)));
  const text = ctx.R5Extract.extractPdf(new Uint8Array(pdfBytes)).text;
  const scrape = timeIt(() => ctx.R5Scrape.scrapePlanText(text, {
    documentName: docName, docIndex: 0, nlp: ctx.window.nlp || null,
  }));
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
  approveAllExplicitly();
  const eff = effectiveData();
  const gen = timeIt(() => {
    const r = R5.buildGeneratedDocx(eff);
    if (!r.ok) throw new Error(label + ' generate failed: ' + r.error);
  });
  console.log(label + ': PDF extract median ' + pdfExtract.median.toFixed(0) + ' ms (runs ' + pdfExtract.runs.join(', ') + ')');
  console.log(label + ': scraper median ' + scrape.median.toFixed(0) + ' ms (runs ' + scrape.runs.join(', ') + ')');
  console.log(label + ': generation median ' + gen.median.toFixed(0) + ' ms (runs ' + gen.runs.join(', ') + ')');
}
measurePlan('St. Rose', '/home/hatch/workspace/user/files/1985_Plan_Document.pdf',
  'College of St. Rose Non-Contract Employees Pension Plan',
  'College of St. Rose Non-Contract Employees Pension Plan', '11111111');
measurePlan('Blond', '/home/hatch/workspace/user/files/Blond-2006-plan.pdf',
  'Blonder Tongue Laboratories, Inc. Pension Plan',
  'Blonder Tongue Laboratories, Inc. Pension Plan', '22222222');

/* ---- largest actuarial fixture (f02, 4106 chars): scrape + generation ---- */
const f02Text = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'f02-normal-67.txt'), 'utf8');
const f02Scrape = timeIt(() => ctx.R5Scrape.scrapePlanText(f02Text, {
  documentName: 'Harborview Manufacturing Pension Plan', docIndex: 0, nlp: ctx.window.nlp || null,
}));
console.log('largest fixture (f02, ' + f02Text.length + ' chars): scraper median ' + f02Scrape.median.toFixed(0) + ' ms (runs ' + f02Scrape.runs.join(', ') + ')');
ctx.state.docs = [{
  fileName: 'f02-normal-67.txt', documentType: 'full plan document',
  text: f02Text, effectiveDate: '2011-01-01', adoptionDate: '2010-12-15',
  phaseInPercent: null, phaseInAmount: null, phaseInNote: null,
  imageViewerDocumentNumbers: [], reasons: ['timing probe'],
}];
ctx.state.pastedText = '';
R5.handleAction('run-scraper');
state.data.planMetadata.planName = 'Harborview Manufacturing Pension Plan';
state.data.planMetadata.caseNumber = '33333333';
approveAllExplicitly();
const f02Eff = effectiveData();
const f02Gen = timeIt(() => {
  const r = R5.buildGeneratedDocx(f02Eff);
  if (!r.ok) throw new Error('f02 generate failed: ' + r.error);
});
console.log('largest fixture (f02): generation median ' + f02Gen.median.toFixed(0) + ' ms (runs ' + f02Gen.runs.join(', ') + ')');
