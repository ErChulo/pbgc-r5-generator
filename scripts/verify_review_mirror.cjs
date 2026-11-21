/* E2E harness for the v0.8.0 Review mirror (Part 2, docs/REVIEW_VALIDATION.md),
 * run through the HTML's own code. Saved in the repo so the mirror can be
 * re-verified after any rebuild:
 *   node scripts/verify_review_mirror.cjs
 *
 * What it checks, in order:
 *  1. the review functions are exposed on R5 (dates, citations, approvals,
 *     final gate, rates)
 *  2. classifyDocumentDates: adoption vs effective (first date is NEVER the
 *     effective date), freeze vs termination, conflict, unlabelled dates
 *  3. applyClassifiedDates: fills only empty dates, conflict keeps the
 *     existing value
 *  4. classifyFile wiring: dates from labelled text, reasons list them
 *  5. bulkApproveSafe ("Approve all"): approves only present pairs with a
 *     complete citation, skips the rest with reasons, never overwrites a
 *     reject, records approvalSource; "Approve found only" approves every
 *     present pair
 *  6. per-item Approve records source 'explicit'; edit save resets the
 *     approval to pending and re-opens a final document to draft
 *  7b. edit-form citation-section repair (v0.9.0): a citation with
 *      no section blocks final until the Edit form supplies one
 *  8. final gate: blocks the demo (missing citation text), blocks on a
 *     date conflict and on stale rates, passes a clean synthetic case;
 *     v0.11.3 R5-04A: uncertain amendment materiality blocks, and a
 *     confirmed classification clears it
 *  9. rates invalidation: a header edit clears stale imported rates and
 *     re-opens the document to draft; fresh rates are left alone
 * 10. defect 4 GUI wiring (v0.10.0, gap A): the strict readComplete gate
 *     lives in the built HTML's own final gate, and the reviewer sets
 *     readComplete in the Review document editor (checkbox + Save).
 * 11. v0.11.3 R5-04B: a header edit after final generation re-opens to
 *     draft and clears the stale generated file — no stale download.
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

/* ---- DOM stubs (verify_contribution.cjs shape) ---- */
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
  if (/^<select/i.test(tag)) {
    const selRe = new RegExp('<select[^>]*data-' + escAttr + '="' + escVal + '"[^>]*>([\\s\\S]*?)</select>');
    const sel = selRe.exec(mainHtml);
    if (sel) {
      const opt = /<option selected>([^<]*)<\/option>/.exec(sel[1]);
      if (opt) return unesc(opt[1]);
    }
    return '';
  }
  if (/^<textarea/i.test(tag)) {
    const taRe = new RegExp('<textarea[^>]*data-' + escAttr + '="' + escVal + '"[^>]*>([\\s\\S]*?)</textarea>');
    const ta = taRe.exec(mainHtml);
    return ta ? unesc(ta[1]) : '';
  }
  return '';
}
/* Value of one opening tag: an <input> carries value="..."; a
   <select> carries the selected <option>; a <textarea> carries its
   inner text. (Select/textarea inner content is read from the page,
   as tagValueFromMain does — the opening tag alone does not hold it.) */
function tagValue(tag, attr, val) {
  if (/^<select/i.test(tag) || /^<textarea/i.test(tag)) return tagValueFromMain(attr, val);
  const vm2 = /value="([^"]*)"/.exec(tag);
  return vm2 ? unesc(vm2[1]) : '';
}
const qsaCache = {};
function qsaCached(selector) {
  const m = /^\[data-([a-z0-9-]+)(?:="([^"]*)")?\]$/.exec(selector);
  if (!m) return [];
  const attr = m[1];
  const mainHtml = (els.main && els.main._html) || '';
  const out = [];
  /* Match the whole opening tag, not just the attribute: two inputs
     can share one data-doc value (the document editor's nine fields
     all carry data-doc="0"), and each needs its own stub element
     with its own value and attributes — the old key (attr + value)
     collapsed them into one element, so the Save-document handler
     could never be driven through this stub. */
  const re = new RegExp('<[^>]*data-' + attr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '="([^"]*)"[^>]*>', 'g');
  let mm;
  const seen = {};
  while ((mm = re.exec(mainHtml)) !== null) {
    if (m[2] !== undefined && mm[1] !== m[2]) continue;
    const val = mm[1];
    const nth = (seen[val] = (seen[val] || 0) + 1) - 1;
    const key = attr + '\0' + val + '\0' + nth;
    if (!qsaCache[key]) {
      const el = makeEl('qsa-' + attr + '-' + Object.keys(qsaCache).length);
      el._tag = mm[0];
      let override = null;
      Object.defineProperty(el, 'value', {
        get() { return override !== null ? override : tagValue(el._tag, attr, val); },
        set(v) { override = v; },
        configurable: true,
      });
      el.getAttribute = function (n) {
        const r = new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '="([^"]*)"').exec(el._tag || '');
        return r ? unesc(r[1]) : null;
      };
      qsaCache[key] = el;
    } else {
      /* The tag may have changed since the last render (a new value,
         a checked box): keep the stub's tag current. */
      qsaCache[key]._tag = mm[0];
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
function fireEv(el, ev) {
  const fns = listeners[el.id + ':' + ev] || [];
  if (!fns.length) throw new Error('no ' + ev + ' listener on ' + el.id);
  fns[0].call(el);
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

const R5 = ctx.R5;
const state = ctx.state;

/* 1. review functions exposed */
['classifyDocumentDates', 'applyClassifiedDates', 'citationIssues',
 'citationVerificationRequired', 'citationVerificationMessage',
 'isMateriallyUnresolved', 'pairReadyForFinal', 'naBasisSupported', 'finalBlockers',
 'canPublishFinal', 'publishFinal', 'dateNeedsConfirmation',
 'ratesInputsFor', 'checkRatesFreshness', 'dataHasRates',
 'invalidateStaleRates', 'buildGeneratedDocx'].forEach((fn) => {
  check('R5.' + fn + ' exposed', typeof R5[fn] === 'function');
});
check('R5.pipeline exposed', !!R5.pipeline && typeof R5.pipeline.verifyCitations === 'function');
check('R5.scrape exposed', !!R5.scrape && typeof R5.scrape.scrapePlanText === 'function');
check('R5.extract exposed', !!R5.extract && typeof R5.extract.extractPdf === 'function');

/* 2. classifyDocumentDates — the label patterns are the designed ones
   (Part 2, uiHelpers.ts): "Effective Date:", "Adoption Date:",
   "frozen effective", "terminated effective". A bare date with no label
   is never assigned. */
const c1 = R5.classifyDocumentDates('Plan Document.pdf',
  'Adoption Date: March 15, 2010. Effective Date: January 1, 2011.');
check('dates: adoption 2010-03-15', c1.adoption && c1.adoption.value === '2010-03-15', JSON.stringify(c1.adoption));
check('dates: effective 2011-01-01', c1.effective && c1.effective.value === '2011-01-01', JSON.stringify(c1.effective));
const c2 = R5.classifyDocumentDates('Plan Document.pdf',
  'March 15, 2010. Effective Date: January 1, 2011.');
check('dates: first date is never the effective date',
  c2.effective && c2.effective.value === '2011-01-01' &&
  c2.unlabelledDates && c2.unlabelledDates.indexOf('2010-03-15') >= 0,
  JSON.stringify(c2));
const c3 = R5.classifyDocumentDates('Amendment No. 1.pdf',
  'Benefit accruals frozen effective June 30, 2020. The Plan terminated effective December 31, 2021.');
check('dates: freeze 2020-06-30', c3.freeze && c3.freeze.value === '2020-06-30', JSON.stringify(c3.freeze));
check('dates: termination 2021-12-31', c3.termination && c3.termination.value === '2021-12-31', JSON.stringify(c3.termination));
const c4 = R5.classifyDocumentDates('Plan Document.pdf',
  'Effective Date: January 1, 2011. Effective Date: February 1, 2012.');
check('dates: two effective dates conflict',
  c4.effective && c4.effective.value === null && !!c4.effective.conflict, JSON.stringify(c4.effective));
const c5 = R5.classifyDocumentDates('Plan Document.pdf', 'Dated January 5, 2009.');
check('dates: unlabelled date listed, never assigned',
  (!c5.effective || !c5.effective.value) && (!c5.adoption || !c5.adoption.value) &&
  c5.unlabelledDates && c5.unlabelledDates.indexOf('2009-01-05') >= 0, JSON.stringify(c5));

/* 3. applyClassifiedDates */
const colA = { effectiveDate: '2011-01-01', adoptionDate: null, dates: null };
const appA = R5.applyClassifiedDates(colA, c1);
check('apply: fills only the empty adoption date',
  appA.column.adoptionDate === '2010-03-15' && appA.column.effectiveDate === '2011-01-01',
  JSON.stringify(appA.column));
const colB = { effectiveDate: '2011-01-01', adoptionDate: null, dates: null };
const appB = R5.applyClassifiedDates(colB, c4);
check('apply: conflict keeps the existing effective date',
  appB.column.effectiveDate === '2011-01-01' &&
  appB.column.dates && appB.column.dates.effective && !!appB.column.dates.effective.conflict,
  JSON.stringify(appB.column.dates && appB.column.dates.effective));

/* 4. classifyFile wiring */
const f1 = ctx.classifyFile('Plan Document.pdf',
  'Adoption Date: March 15, 2010. Effective Date: January 1, 2011.');
check('classifyFile: adoption from text', f1.adoptionDate === '2010-03-15', String(f1.adoptionDate));
check('classifyFile: effective from text', f1.effectiveDate === '2011-01-01', String(f1.effectiveDate));
check('classifyFile: reasons list the dates found',
  f1.reasons.some((r) => /Dates found/.test(r)), f1.reasons.join(' | '));
const f2 = ctx.classifyFile('Plan Document.pdf', 'Dated January 5, 2009.');
check('classifyFile: unlabelled date listed, not assigned',
  !f2.effectiveDate && !f2.adoptionDate && f2.unlabelledDates.indexOf('2009-01-05') >= 0,
  JSON.stringify(f2));

// boot the app
(listeners['doc:DOMContentLoaded'] || []).forEach((fn) => fn());

/* 5. bulkApproveSafe ("Approve all") on the demo — demo citations have no
   supporting text, so no present pair is approvable in bulk. */
R5.handleAction('demo');
R5.handleAction('approve-all');
const approvedCount = Object.keys(state.decisions).filter((k) => state.decisions[k] === 'approved').length;
check('bulk safe: approves nothing on the demo (no complete citation)', approvedCount === 0, 'approved ' + approvedCount);
check('bulk safe: every skipped pair has a reason', state.bulkSkipped.length > 0 &&
  state.bulkSkipped.every((s) => s.reason && s.reason.length > 0), 'skipped ' + state.bulkSkipped.length);
check('bulk safe: no approvalSource recorded for skipped pairs',
  state.bulkSkipped.every((s) => !state.approvalSource[s.key]));

/* per-item Approve records source 'explicit' */
const decideBtns = qsaCached('[data-decide]').filter((el) => (el.getAttribute('data-decide') || '').endsWith('|approved'));
check('review renders Approve buttons', decideBtns.length > 0, 'got ' + decideBtns.length);
const firstKey = decideBtns[0].getAttribute('data-decide').replace('|approved', '');
fireClick(decideBtns[0]);
check('explicit Approve: decision recorded', state.decisions[firstKey] === 'approved');
check('explicit Approve: source is explicit', state.approvalSource[firstKey] === 'explicit');
/* a Reject is never overwritten by "Approve all" — reject a DIFFERENT pair
   from the one approved above */
const rejectBtn = qsaCached('[data-decide]').find((el) => {
  const v = el.getAttribute('data-decide') || '';
  return v.endsWith('|rejected') && v.replace('|rejected', '') !== firstKey;
});
const rejectKey = rejectBtn.getAttribute('data-decide').replace('|rejected', '');
fireClick(rejectBtn);
check('explicit Reject: decision recorded', state.decisions[rejectKey] === 'rejected');
R5.handleAction('approve-all');
check('bulk safe: never overwrites a reject', state.decisions[rejectKey] === 'rejected');
/* "Approve found only" approves every present pair with no recorded
   decision (TS bulkApproveFound); a recorded decision is never
   overwritten, and missing/ambiguous pairs stay pending. */
R5.handleAction('approve-found');
const presentKeys = [];
R5.ITEM_QUESTIONS.forEach((q) => {
  (state.data.provisions[q.field] || []).forEach((a, di) => {
    if (a && a.status === 'present') presentKeys.push(q.field + ':' + di);
  });
});
check('approve-found: present pairs with no decision are approved',
  presentKeys.filter((k) => k !== firstKey && k !== rejectKey)
    .every((k) => state.decisions[k] === 'approved'),
  'present ' + presentKeys.length);
check('approve-found: source is bulk for the newly approved',
  presentKeys.filter((k) => k !== firstKey && k !== rejectKey)
    .every((k) => state.approvalSource[k] === 'bulk'));
check('approve-found: keeps the explicit approval', state.decisions[firstKey] === 'approved' &&
  state.approvalSource[firstKey] === 'explicit');
check('approve-found: keeps the reject', state.decisions[rejectKey] === 'rejected');

/* 6. edit save resets the approval to pending and re-opens to draft */
state.data.documentStatus = 'final';
const editBtn = qsaCached('[data-edit]').find((el) => el.getAttribute('data-edit') === firstKey);
check('review renders an Edit button for the pair', !!editBtn);
fireClick(editBtn);
const ta = qsaCached('[data-edit-field="' + firstKey + '"]')[0];
check('edit form renders the value field', !!ta);
ta.value = 'Harness edited value';
const saveBtn = qsaCached('[data-save-edit="' + firstKey + '"]')[0];
fireClick(saveBtn);
check('edit save: value stored', (state.edited[firstKey] || {}).value === 'Harness edited value');
check('edit save: approval reset to pending', state.decisions[firstKey] === 'pending');
check('edit save: approval source deleted', !state.approvalSource[firstKey]);
check('edit save: document re-opened to draft', state.data.documentStatus === 'draft');

/* 7. citation verification toggle. The demo's citations all carry a
   page but no supporting text, so no Verify button renders on the demo
   as-is: simulate a scraper result with an unknown page by clearing
   the page on one pair (harness setup, not app data). */
const verifyKey = 'earlyRetirementAdjustment:0';
const verifyOrig = (state.data.provisions.earlyRetirementAdjustment || [])[0] || null;
check('citation check: page known needs no verification',
  R5.citationVerificationRequired(verifyOrig) === false, JSON.stringify(verifyOrig && verifyOrig.citation));
const verifyEdited = Object.assign({}, verifyOrig, {
  citation: Object.assign({}, verifyOrig.citation, { page: null }),
});
state.edited[verifyKey] = verifyEdited;
ctx.render();
check('citation check: page unknown needs verification',
  R5.citationVerificationRequired(ctx.provisions().earlyRetirementAdjustment[0]) === true);
const verifyBtn = qsaCached('[data-verify-citation="' + verifyKey + '"]')[0];
check('review renders a Verify citation button', !!verifyBtn);
if (verifyBtn) {
  /* approve the pair explicitly first, so the toggle's non-interference
     with the approval is observable */
  const approveVerify = qsaCached('[data-decide="' + verifyKey + '|approved"]')[0];
  fireClick(approveVerify);
  check('verify setup: pair explicitly approved', state.decisions[verifyKey] === 'approved' &&
    state.approvalSource[verifyKey] === 'explicit');
  const genBefore = state.generated;
  fireClick(verifyBtn);
  check('verify: citationVerified recorded', !!(state.edited[verifyKey] || {}).citationVerified);
  check('verify: recorded in citationVerifications',
    state.citationVerifications.some((v) => v.key === verifyKey));
  check('verify: does not reset the approval',
    state.decisions[verifyKey] === 'approved' && state.approvalSource[verifyKey] === 'explicit');
  check('verify: does not clear generated state', state.generated === genBefore);
  check('verify: page now counts as verified',
    R5.citationVerificationRequired(ctx.provisions().earlyRetirementAdjustment[0]) === false);
}

/* 7b. edit-form citation-section repair (v0.9.0). The demo's
   adoptionDate is a preamble date: its citation carries a section, so
   simulate the no-section case by clearing it (harness setup, not app
   data) — a citation with no section blocks final with no repair path
   until the Edit form supplies one. The citation text is supplied by
   the same setup, so the test isolates the section repair. */
state.data.documentStatus = 'final';
const adoptKey = 'adoptionDate:0';
const adoptOrig = (state.data.provisions.adoptionDate || [])[0];
const adoptNoSection = Object.assign({}, adoptOrig, {
  citation: Object.assign({}, adoptOrig.citation, { section: null, text: 'Preamble date, no section.' }),
});
state.edited[adoptKey] = adoptNoSection;
ctx.render();
check('section repair: missing section blocks the pair',
  R5.citationIssues(ctx.provisions().adoptionDate[0], state.data.documentColumns[0]).map((i) => i.code).indexOf('citation-section-missing') >= 0,
  JSON.stringify(R5.citationIssues(ctx.provisions().adoptionDate[0], state.data.documentColumns[0])));
check('section repair: pair not ready for final',
  R5.pairReadyForFinal(ctx.provisions().adoptionDate[0], 'approved', 'explicit', state.data.documentColumns[0]) === false);
const adoptApprove = qsaCached('[data-decide="adoptionDate:0|approved"]')[0];
fireClick(adoptApprove);
check('section repair setup: pair explicitly approved',
  state.decisions[adoptKey] === 'approved' && state.approvalSource[adoptKey] === 'explicit');
const adoptEditBtn = qsaCached('[data-edit="adoptionDate:0"]')[0];
check('section repair: review renders an Edit button', !!adoptEditBtn);
fireClick(adoptEditBtn);
const secField = qsaCached('[data-edit-section="adoptionDate:0"]')[0];
check('section repair: edit form renders the section field', !!secField);
check('section repair: section field starts empty', secField && secField.value === '');
secField.value = '1.1';
const adoptSaveBtn = qsaCached('[data-save-edit="adoptionDate:0"]')[0];
fireClick(adoptSaveBtn);
check('section repair: section stored', ((state.edited[adoptKey] || {}).citation || {}).section === '1.1');
check('section repair: section issue cleared',
  R5.citationIssues(ctx.provisions().adoptionDate[0], state.data.documentColumns[0]).map((i) => i.code).indexOf('citation-section-missing') < 0);
check('section repair: approval reset to pending', state.decisions[adoptKey] === 'pending');
check('section repair: approval source deleted', !state.approvalSource[adoptKey]);
check('section repair: document re-opened to draft', state.data.documentStatus === 'draft');
const adoptApprove2 = qsaCached('[data-decide="adoptionDate:0|approved"]')[0];
fireClick(adoptApprove2);
check('section repair: pair ready for final after approval',
  R5.pairReadyForFinal(ctx.provisions().adoptionDate[0], 'approved', 'explicit', state.data.documentColumns[0]) === true);

/* 8. final gate */
R5.handleAction('demo');
const demoBlockers = R5.finalBlockers(state.data, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType);
check('final gate: blocks the demo (nothing approved yet)',
  demoBlockers.length > 0 && demoBlockers.some((b) => /Needs review/.test(b.reason)),
  demoBlockers.slice(0, 3).map((b) => b.key + ': ' + b.reason).join(' | '));
/* an explicitly approved present pair is still blocked by its missing
   citation text — approval never waives the citation gate */
const gateApproveBtn = qsaCached('[data-decide]').find((el) => (el.getAttribute('data-decide') || '').endsWith('|approved'));
const gateKey = gateApproveBtn.getAttribute('data-decide').replace('|approved', '');
fireClick(gateApproveBtn);
const gateBlockers = R5.finalBlockers(state.data, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType);
check('final gate: approved pair still blocked by missing citation text',
  gateBlockers.some((b) => b.key === gateKey && /supporting text/.test(b.reason)),
  gateBlockers.filter((b) => b.key === gateKey).map((b) => b.reason).join(' | '));
check('final gate: canPublishFinal is false on the demo', R5.canPublishFinal(state.data, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType) === false);
const pubDemo = R5.publishFinal(state.data, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType);
check('final gate: publishFinal refuses the demo', pubDemo && pubDemo.ok === false && pubDemo.blockers.length > 0);
/* a date conflict blocks final */
state.data.documentColumns[0].dates = {
  effective: { value: '2011-01-01', meaning: 'Date the provisions take effect', source: 'classifier', confirmed: false, conflict: 'Two different effective dates found: 2011-01-01 and 2012-02-01.' },
};
const conflictBlockers = R5.finalBlockers(state.data, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType);
check('final gate: date conflict blocks',
  conflictBlockers.some((b) => b.key === 'dates:D1.effective'),
  conflictBlockers.map((b) => b.key).join(', '));
state.data.documentColumns[0].dates = null;
/* clean synthetic case: complete citations + explicit approval everywhere */
R5.handleAction('demo');
R5.ITEM_QUESTIONS.forEach((q) => {
  (state.data.provisions[q.field] || []).forEach((a, di) => {
    if (!a) return;
    const key = q.field + ':' + di;
    if (a.status === 'present' || a.status === 'ambiguous') {
      const ed = Object.assign({}, a, {
        citation: {
          document: state.data.documentColumns[di].documentName,
          section: '5.1', page: 9,
          text: 'Synthetic supporting text for the harness.',
          effectiveDate: state.data.documentColumns[di].effectiveDate,
        },
      });
      state.edited[key] = ed;
    }
    state.decisions[key] = 'approved';
    state.approvalSource[key] = 'explicit';
  });
});
const effData = Object.assign({}, state.data, { provisions: ctx.provisions() });
const cleanBlockers = R5.finalBlockers(effData, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType);
check('final gate: clean synthetic case has no blockers', cleanBlockers.length === 0,
  cleanBlockers.map((b) => b.key + ': ' + b.reason).join(' | '));
check('final gate: canPublishFinal is true on the clean case',
  R5.canPublishFinal(effData, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType) === true);
const pubClean = R5.publishFinal(effData, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType);
check('final gate: publishFinal accepts the clean case', pubClean && pubClean.ok === true);
R5.handleAction('generate-final');
check('generate-final: document is final', state.data.documentStatus === 'final');
check('generate-final: generated .docx set', !!state.generated);
/* v0.11.3 R5-04A: uncertain amendment materiality blocks the HTML
   final gate — the demo's D2 is the amendment (Amendment No. 1). */
state.data.documentColumns[1] = Object.assign({}, state.data.documentColumns[1], { minorChange: true, materialityUncertain: true });
const effMat = Object.assign({}, state.data, { provisions: ctx.provisions() });
const matBlockers = R5.finalBlockers(effMat, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType);
check('final gate (R5-04A): uncertain amendment materiality blocks',
  matBlockers.some((b) => b.key === 'document:1' && /materiality uncertain/.test(b.reason)),
  matBlockers.map((b) => b.key + ': ' + b.reason).join(' | '));
check('final gate (R5-04A): canPublishFinal is false with uncertain materiality',
  R5.canPublishFinal(effMat, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType) === false);
check('final gate (R5-04A): publishFinal refuses with uncertain materiality',
  R5.publishFinal(effMat, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType).ok === false);
/* confirming the classification clears the gate again */
state.data.documentColumns[1] = Object.assign({}, state.data.documentColumns[1], { materialityConfirmed: true });
const effMat2 = Object.assign({}, state.data, { provisions: ctx.provisions() });
check('final gate (R5-04A): confirmed classification clears the block',
  R5.finalBlockers(effMat2, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType).length === 0,
  R5.finalBlockers(effMat2, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType).map((b) => b.key + ': ' + b.reason).join(' | '));
/* stale rates block final on the clean case */
state.ratesInfo = { inputs: R5.ratesInputsFor(effData, state.ratesTermType), at: new Date().toISOString() };
state.data.coverPage.pbgcLumpSumImmediateRate = 0.69;
state.data.coverPage.rateProvenance = 'PPALSRATE v1.1.2';
state.data.coverPage.dopt = '2025-07-01'; // changed after the rates were recorded
const staleBlockers = R5.finalBlockers(state.data, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType);
check('final gate: stale rates block', staleBlockers.some((b) => b.key === 'rates'),
  staleBlockers.map((b) => b.key).join(', '));

/* 9. rates invalidation */
state.data.coverPage.dopt = '2025-06-30'; // back to the recorded input
check('rates: fresh rates are left alone', ctx.maybeInvalidateRates() === false);
state.data.coverPage.dopt = '2025-07-01';
check('rates: header edit invalidates stale rates', ctx.maybeInvalidateRates() === true);
check('rates: imported rates cleared', state.data.coverPage.pbgcLumpSumImmediateRate === null &&
  state.data.coverPage.rateProvenance === null);
check('rates: ratesInfo cleared', state.ratesInfo === null);
check('rates: ratesError set', typeof state.ratesError === 'string' && state.ratesError.length > 0);
check('rates: generated cleared', state.generated === null || state.generated === undefined);
check('rates: document re-opened to draft', state.data.documentStatus === 'draft');

/* 10. defect 4 GUI wiring (v0.10.0, gap A). The strict readComplete
   gate must live in the built HTML's own final gate — not only in the
   TS pairReadyForFinal — and the reviewer must be able to set
   readComplete in Review. The demo's cashBalanceInitialBalance D1
   answer is a document-search N/A, so it is the probe pair. */
R5.handleAction('demo');
R5.ITEM_QUESTIONS.forEach((q) => {
  (state.data.provisions[q.field] || []).forEach((a, di) => {
    if (!a) return;
    const key = q.field + ':' + di;
    if (a.status === 'present' || a.status === 'ambiguous') {
      const ed = Object.assign({}, a, {
        citation: {
          document: state.data.documentColumns[di].documentName,
          section: '5.1', page: 9,
          text: 'Synthetic supporting text for the harness.',
          effectiveDate: state.data.documentColumns[di].effectiveDate,
        },
      });
      state.edited[key] = ed;
    }
    state.decisions[key] = 'approved';
    state.approvalSource[key] = 'explicit';
  });
});
const naKey10 = 'cashBalanceInitialBalance:0';
const naAnswer10 = () => ctx.provisions().cashBalanceInitialBalance[0];
check('readComplete: demo D1 is confirmed complete',
  state.data.documentColumns[0].readComplete === true,
  JSON.stringify(state.data.documentColumns[0].readComplete));
check('readComplete: document-search N/A passes with the column confirmed',
  R5.pairReadyForFinal(naAnswer10(), 'approved', 'explicit', state.data.documentColumns[0]) === true);
check('readComplete: naBasisSupported with the column confirmed',
  R5.naBasisSupported(naAnswer10(), state.data.documentColumns[0]) === true);
/* Un-confirm D1: the same pair must now block, with the completeness
   reason — not the no-basis reason. */
state.data.documentColumns[0] = Object.assign({}, state.data.documentColumns[0], { readComplete: false });
check('readComplete: document-search N/A blocked when the document is not confirmed',
  R5.pairReadyForFinal(naAnswer10(), 'approved', 'explicit', state.data.documentColumns[0]) === false);
check('readComplete: naBasisSupported refuses without the confirmation',
  R5.naBasisSupported(naAnswer10(), state.data.documentColumns[0]) === false);
check('readComplete: naBasisSupported without a column keeps the basis-only rule',
  R5.naBasisSupported(naAnswer10()) === true);
const effData10 = Object.assign({}, state.data, { provisions: ctx.provisions() });
const blocked10 = R5.finalBlockers(effData10, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType);
check('readComplete: final gate blocks on the unconfirmed document',
  blocked10.some((b) => b.key === naKey10 && /complete/.test(b.reason)),
  blocked10.filter((b) => b.key === naKey10).map((b) => b.reason).join(' | '));
check('readComplete: canPublishFinal is false on the unconfirmed document',
  R5.canPublishFinal(effData10, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType) === false);
check('readComplete: publishFinal refuses the unconfirmed document',
  R5.publishFinal(effData10, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType).ok === false);
/* The Review control: one read-in-full checkbox per document column. */
ctx.render();
const readBoxes = qsaCached('[data-doc-field="readComplete"]');
check('readComplete: Review renders one read-in-full checkbox per document',
  readBoxes.length === state.data.documentColumns.length, 'got ' + readBoxes.length);
/* The Save-document handler reads the editor inputs through
   [data-doc="N"], so the box the test ticks must be the stub element
   THAT selector returns — the [data-doc-field] query returns different
   stub objects for the same checkbox. */
const doc0Inputs = qsaCached('[data-doc="0"]');
const box0 = doc0Inputs.find((el) => el.getAttribute('data-doc-field') === 'readComplete');
check('readComplete: D1 box found among the D1 editor inputs', !!box0);
check('readComplete: D1 box starts unticked', box0 && box0.checked === false);
/* The reviewer ticks the D1 box and saves the document — the control
   itself must record the confirmation and re-open to draft. */
state.data.documentStatus = 'final';
const saveDoc0 = qsaCached('[data-save-doc="0"]')[0];
check('readComplete: Save document button renders for D1', !!saveDoc0);
if (saveDoc0 && box0) {
  box0.checked = true;
  fireClick(saveDoc0);
  check('readComplete: saving the document records the confirmation',
    state.data.documentColumns[0].readComplete === true,
    JSON.stringify(state.data.documentColumns[0].readComplete));
  check('readComplete: confirmation is in the audit record',
    state.docEdits.some((e) => e.docIndex === 0 && e.changes.some((c) => c.field === 'readComplete' && c.to === true)),
    JSON.stringify(state.docEdits));
  check('readComplete: document re-opened to draft', state.data.documentStatus === 'draft');
}
const effData10b = Object.assign({}, state.data, { provisions: ctx.provisions() });
check('readComplete: final gate passes once the document is confirmed',
  R5.finalBlockers(effData10b, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType).length === 0,
  R5.finalBlockers(effData10b, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType).map((b) => b.key + ': ' + b.reason).join(' | '));
check('readComplete: canPublishFinal is true once confirmed',
  R5.canPublishFinal(effData10b, state.decisions, state.approvalSource, state.ratesInfo, state.ratesTermType) === true);
R5.handleAction('generate-final');
check('readComplete: generate-final produces the final document',
  state.data.documentStatus === 'final' && !!state.generated,
  'status=' + state.data.documentStatus + ' blockers=' + JSON.stringify(state.finalBlockers));

/* 11. v0.11.3 R5-04B: a header edit after final generation re-opens
   to draft and clears the stale final download. The clean case is
   generated final, then the case-number field is edited through the
   real [data-meta] input/change handlers. */
R5.handleAction('demo');
R5.ITEM_QUESTIONS.forEach((q) => {
  (state.data.provisions[q.field] || []).forEach((a, di) => {
    if (!a) return;
    const key = q.field + ':' + di;
    if (a.status === 'present' || a.status === 'ambiguous') {
      const ed = Object.assign({}, a, {
        citation: {
          document: state.data.documentColumns[di].documentName,
          section: '5.1', page: 9,
          text: 'Synthetic supporting text for the harness.',
          effectiveDate: state.data.documentColumns[di].effectiveDate,
        },
      });
      state.edited[key] = ed;
    }
    state.decisions[key] = 'approved';
    state.approvalSource[key] = 'explicit';
  });
});
R5.handleAction('generate-final');
check('header edit (R5-04B): clean case is final with a generated file',
  state.data.documentStatus === 'final' && !!state.generated,
  'status=' + state.data.documentStatus + ' generated=' + !!state.generated + ' name=' + state.generatedName);
const genNameBefore = state.generatedName;
state.step = 2; ctx.render();
const caseField = qsaCached('[data-meta="caseNumber"]')[0];
check('header edit (R5-04B): case-number field renders', !!caseField);
if (caseField) {
  caseField.value = '12345678';
  fireEv(caseField, 'input');
  fireEv(caseField, 'change');
  check('header edit (R5-04B): case number stored', state.data.planMetadata.caseNumber === '12345678',
    String(state.data.planMetadata.caseNumber));
  check('header edit (R5-04B): document re-opened to draft', state.data.documentStatus === 'draft',
    String(state.data.documentStatus));
  check('header edit (R5-04B): stale generated file cleared',
    state.generated === null || state.generated === undefined,
    'generated=' + !!state.generated);
  check('header edit (R5-04B): no stale download offered', !state.generated,
    'generatedName=' + state.generatedName);
  check('header edit (R5-04B): old filename is gone', state.generatedName !== genNameBefore,
    'name=' + state.generatedName);
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
