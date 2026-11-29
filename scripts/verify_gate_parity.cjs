/* Final-gate parity harness (v0.11.4, D3 T10): the TypeScript
 * finalBlockers and the standalone HTML's R5.finalBlockers must agree,
 * blocker key for blocker key, on the same inputs. Shared fixtures are
 * the T6 (absent D4/D5), T7 (excess answers), and T9 (complete case)
 * inputs from packages/module-1-r5/src/finalGateCompleteness.test.ts,
 * rebuilt here from the HTML's own DEMO_R5_JSON so both sides read
 * byte-identical input.
 *
 *   node scripts/verify_gate_parity.cjs
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'r5-generator.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

/* ---- minimal DOM stubs (the script boots on DOMContentLoaded) ---- */
/* Same stubs as scripts/verify_actuarial.cjs — the script boots on
   DOMContentLoaded and the harness only calls R5.finalBlockers. */
const listeners = {};
const els = {};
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
const ctx = {
  console, document: {
    getElementById(id) { return (els[id] = els[id] || makeEl(id)); },
    querySelectorAll() { return []; }, querySelector() { return null; },
    createElement(t) { return makeEl(t); },
    addEventListener(ev, fn) { (listeners['doc:' + ev] = listeners['doc:' + ev] || []).push(fn); },
    body: makeEl('body'),
  },
  navigator: { userAgent: 'node-harness' },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  Blob: class { constructor(p, o) { this.parts = p; this.type = (o && o.type) || ''; } },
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

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('PASS  ' + name); }
  else { failed++; console.log('FAIL  ' + name + (extra ? ' :: ' + extra : '')); }
}

/* ---- shared fixtures (mirror of finalGateCompleteness.test.ts) ---- */
const FIELDS = R5.ITEM_QUESTIONS.map((q) => q.field);
check('fixture has 61 provision fields', FIELDS.length === 61, 'got ' + FIELDS.length);
const COLUMNS = [1, 2, 3, 4, 5].map((n) => ({
  documentName: 'Doc ' + n,
  documentType: 'full plan document',
  effectiveDate: '2011-01-01',
  adoptionDate: '2010-12-15',
  phaseInPercent: null,
  phaseInAmount: null,
  phaseInNote: null,
  imageViewerDocumentNumbers: [],
  readComplete: true,
}));
function presentAnswer(docIndex, field) {
  return {
    status: 'present',
    value: 'Value for ' + field,
    citation: {
      document: 'Doc ' + (docIndex + 1),
      page: 1,
      section: '1.1',
      imageViewerDocumentNumber: null,
      text: 'supporting text',
      effectiveDate: '2011-01-01',
    },
    note: null,
    audit: ['D' + (docIndex + 1) + ' §1.1 p1'],
  };
}
function fiveDocCase() {
  const d = JSON.parse(JSON.stringify(R5.DEMO_R5_JSON));
  d.documentColumns = JSON.parse(JSON.stringify(COLUMNS));
  d.planMetadata.sparr = null;
  d.coverPage.rateProvenance = null;
  d.coverPage.pbgcLumpSumImmediateRate = null;
  d.coverPage.pbgcLumpSumDeferralRate = null;
  d.coverPage.pbgcAnnuityRate = null;
  d.coverPage.pbgcLumpSumSegments = null;
  d.coverPage.pbgcAnnuitySchedule = null;
  const provisions = {};
  for (const field of FIELDS) {
    provisions[field] = [0, 1, 2, 3, 4].map((i) => presentAnswer(i, field));
  }
  d.provisions = provisions;
  return d;
}
function approveAll(data) {
  const decisions = {};
  const approvalSource = {};
  for (const field of FIELDS) {
    for (let i = 0; i < 5; i++) {
      decisions[field + ':' + i] = 'approved';
      approvalSource[field + ':' + i] = 'explicit';
    }
  }
  return { decisions, approvalSource };
}

/* ---- one case on both sides ---- */
function tsKeys(dataPath, decisionsPath) {
  const out = execFileSync(process.execPath, [
    path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
    path.join(ROOT, 'scripts', 'gate_parity_ts.ts'),
    dataPath, decisionsPath,
  ], { encoding: 'utf8' });
  return JSON.parse(out.trim());
}
function runCase(name, build) {
  const { data, decisions, approvalSource } = build();
  const dataPath = '/tmp/gate-parity-' + name + '-data.json';
  const decisionsPath = '/tmp/gate-parity-' + name + '-decisions.json';
  fs.writeFileSync(dataPath, JSON.stringify(data));
  fs.writeFileSync(decisionsPath, JSON.stringify({ decisions, approvalSource }));
  const htmlKeys = R5.finalBlockers(data, decisions, approvalSource, null, null)
    .map((b) => b.key).sort();
  const tsBlockerKeys = tsKeys(dataPath, decisionsPath);
  check(name + ': TS and HTML blocker keys agree',
    JSON.stringify(htmlKeys) === JSON.stringify(tsBlockerKeys),
    'HTML [' + htmlKeys.join(', ') + '] vs TS [' + tsBlockerKeys.join(', ') + ']');
  return htmlKeys;
}

const t6 = runCase('T6', () => {
  const data = fiveDocCase();
  const { decisions, approvalSource } = approveAll(data);
  data.provisions.accrualFactor = [presentAnswer(0, 'accrualFactor')];
  return { data, decisions, approvalSource };
});
check('T6: absent D4/D5 block final',
  ['accrualFactor:1', 'accrualFactor:2', 'accrualFactor:3', 'accrualFactor:4']
    .every((k) => t6.indexOf(k) >= 0), t6.join(', '));

const t7 = runCase('T7', () => {
  const data = fiveDocCase();
  const { decisions, approvalSource } = approveAll(data);
  data.provisions.accrualFactor = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const a = presentAnswer(i % 5, 'accrualFactor');
    decisions['accrualFactor:' + i] = 'approved';
    approvalSource['accrualFactor:' + i] = 'explicit';
    return a;
  });
  return { data, decisions, approvalSource };
});
check('T7: excess answers block final',
  t7.indexOf('accrualFactor:5') >= 0 && t7.indexOf('accrualFactor:6') >= 0, t7.join(', '));

const t9 = runCase('T9', () => {
  const data = fiveDocCase();
  const { decisions, approvalSource } = approveAll(data);
  return { data, decisions, approvalSource };
});
check('T9: complete case passes final (no blockers)', t9.length === 0, t9.join(', '));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
