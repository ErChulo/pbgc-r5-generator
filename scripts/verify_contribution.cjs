/* E2E harness for the v0.8.0 WorkProductContribution export, run through
 * the HTML's own code. Saved in the repo so the export can be re-verified
 * after any rebuild:
 *   node scripts/verify_contribution.cjs
 *
 * What it checks, in order (design §14.2):
 *  1. contribution shape (demo case)
 *  2. protocol version: the package validates against
 *     CONTRIBUTION_JSON_SCHEMAS required lists (via the module's own
 *     validateR5Contribution)
 *  3. R1 placements sourced: every finding's topics are within the §8
 *     table for its field (or [] with a matching unplaced open issue);
 *     no topic outside the 29 AMB keys; no topic for a section the §8.3
 *     list excludes
 *  4. unresolved-flagging: the demo's ambiguous finding
 *     (earlyRetirementAdjustment D1) is an interpretation with
 *     data_issues + interpretations and its AMBIGUOUS statement; a second
 *     fixture with one missing pair appears as an exception with a
 *     missing-evidence exception and a blocking issue
 *  5. no masked values: subjectIds [] and subjectScope "plan" everywhere
 *  6. download filename: <caseNumber>R5.contribution.json
 *  7. audit-log entry: after the contribution download, the audit log
 *     shows a non-null contribution with matching filename,
 *     sourceSnapshotId, and findingCount
 *  8. stale-state refusal: after Generate, editing a provision (through
 *     the app's own Review edit path) and attempting the contribution
 *     download without re-generating refuses — no file is produced
 *  9. the same export from St. Rose, via the app's own PDF extraction +
 *     scraper (not pdftotext): 61 provision findings, 7 missing, package
 *     validates
 *
 * The harness drives the app's own handlers (demo / per-item Approve /
 * generate / download-contribution / run-scraper) inside a vm, with the
 * same DOM stubs as verify_template_fill.cjs plus a querySelectorAll
 * that reads the rendered Review HTML (so syncHeaderInputs sees the real
 * header values and the Review edit buttons can be clicked). "Approve
 * all" is the SAFE bulk approval since v0.8.0 — it approves only present
 * pairs with a complete citation, and the demo / scraper data here has
 * no citation text — so the harness approves each pair explicitly, the
 * way a reviewer must, via the per-item Approve buttons. */
const fs = require('fs');
const vm = require('vm');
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
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
async function waitFor(fn, label, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < (timeoutMs || 5000)) {
    if (fn()) return true;
    await sleep(25);
  }
  throw new Error('timeout waiting for ' + label);
}

/* ---- DOM stubs (verify_template_fill.cjs shape, extended) ---- */
const listeners = {};
const createdEls = [];
const downloadedBlobs = [];
const els = {};
function unesc(s) {
  return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
/* The value of a rendered input / textarea / select, read back from the
   current main HTML. syncHeaderInputs reads these values straight into
   state.data, so a stub that returned '' would wipe the header. */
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
/* Approve every (item, document) pair by explicit per-item review:
   click each row's Approve button. A bulk "Approve all" cannot do this
   since v0.8.0 — it approves only present pairs with a complete
   citation, and the demo / scraper data here has no citation text, so
   those pairs need the reviewer's explicit look, one by one. */
function approveAllExplicitly() {
  const btns = qsaCached('[data-decide]').filter((el) => {
    const v = el.getAttribute('data-decide') || '';
    return v.endsWith('|approved');
  });
  btns.forEach((el) => fireClick(el));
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
const C = R5.contribution;
check('R5 export exists', !!R5);
check('R5.contribution exposed', !!C);
check('R5.contribution.publishR5Findings exposed', !!C && typeof C.publishR5Findings === 'function');

function jsonBlobs(pred) {
  return downloadedBlobs.filter((b) => b.type === 'application/json' && typeof b.parts[0] === 'string' && pred(b.parts[0]));
}
function contributionBlobs() {
  return jsonBlobs((s) => s.includes('"protocolVersion"') && s.includes('"WorkProductContribution"') === false && s.includes('"productId": "R5"'));
}
function auditBlobs() {
  return jsonBlobs((s) => { try { return JSON.parse(s).generatedAt !== undefined; } catch (e) { return false; } });
}
async function downloadContribution() {
  const before = contributionBlobs().length;
  R5.handleAction('download-contribution');
  await waitFor(() => contributionBlobs().length > before, 'contribution download');
  return JSON.parse(contributionBlobs()[contributionBlobs().length - 1].parts[0]);
}
async function downloadAudit() {
  const before = auditBlobs().length;
  R5.handleAction('download-audit');
  await waitFor(() => auditBlobs().length > before, 'audit download');
  return JSON.parse(auditBlobs()[auditBlobs().length - 1].parts[0]);
}

const EXCLUDED_TOPICS = ['participant_counts', 'benefit_offsets', 'expected_retirement', 'accrued_at_normal', 'max_guarantee', 'asset_allocation', 'allocation_4022c', 'pre_dopt_adjustments', 'post_dopt_retirees', 'lump_sums', 'estimated_adjustments', 'post_nrd', 'qdros', 'bsrs', 'expense_loading', 'liability_analysis'];

function checkPlacements(pkg, log, label) {
  let ok = true;
  const issuesByFinding = {};
  (log.openIssues || []).forEach((i) => (i.relatedFindingIds || []).forEach((fid) => {
    issuesByFinding[fid] = issuesByFinding[fid] || [];
    issuesByFinding[fid].push(i);
  }));
  for (const f of pkg.findings) {
    for (const t of f.intendedR1Topics) {
      if (!C.R1_TOPIC_KEYS.includes(t)) { ok = false; console.log('  bad topic ' + t + ' on ' + f.findingId); }
      if (EXCLUDED_TOPICS.includes(t)) { ok = false; console.log('  excluded-section topic ' + t + ' on ' + f.findingId); }
    }
    const m = /^r5:([a-z][a-zA-Z]*):/.exec(f.findingId);
    if (m && !f.findingId.startsWith('r5:document:') && !f.findingId.startsWith('r5:date:') && !f.findingId.startsWith('r5:header:') && !f.findingId.startsWith('r5:rates:')) {
      const allowed = (C.R5_FIELD_TOPICS[m[1]] || []).concat(['data_issues', 'interpretations']);
      for (const t of f.intendedR1Topics) {
        if (!allowed.includes(t)) { ok = false; console.log('  topic ' + t + ' not in §8 table for ' + m[1] + ' (' + f.findingId + ')'); }
      }
    }
    if (f.intendedR1Topics.length === 0) {
      const hasUnplaced = (issuesByFinding[f.findingId] || []).some((i) => i.kind === 'unplaced');
      if (!hasUnplaced) { ok = false; console.log('  no unplaced issue for ' + f.findingId); }
    }
  }
  check(label + ': placements sourced (§8 table, 29 keys, §8.3 exclusions)', ok);
}

function checkNoMaskedValues(pkg, label) {
  let ok = true;
  for (const f of pkg.findings) {
    if (!Array.isArray(f.subjectIds) || f.subjectIds.length !== 0) ok = false;
    if (f.subjectScope !== 'plan') ok = false;
    if ((f.findingStatement || '').includes('Customer ID') || String(f.valueAndUnits && f.valueAndUnits.value || '').includes('Customer ID')) ok = false;
  }
  check(label + ': no masked values (subjectIds [], subjectScope plan)', ok);
}

async function republishLog(pkg) {
  // Re-publish from the same reviewed state the app exported, to get the
  // log (open issues) behind the package and to check the snapshot pin.
  const log = C.publishR5Findings({
    data: ctx.state.data, decisions: ctx.state.decisions, sameMarks: ctx.state.sameMarks,
    productVersion: '0.11.4-rc.3', publishedBy: 'system', producedAt: pkg.producedAt,
  });
  const snapshotId = await C.computeSourceSnapshotId(
    C.canonicalContributionInput(ctx.state.data, ctx.state.decisions, ctx.state.sameMarks));
  return { log, snapshotId };
}

(async () => {
  try {
    // boot the app
    (listeners['doc:DOMContentLoaded'] || []).forEach((fn) => fn());

    /* ---- demo case ---- */
    R5.handleAction('demo');
    approveAllExplicitly();
    R5.handleAction('to-generate');
    R5.handleAction('generate');
    check('demo generates (state.generated set)', !!ctx.state.generated);
    check('Step 5 shows the contribution button', (els.main._html || '').includes('data-action="download-contribution"'));
    const pkg = await downloadContribution();
    check('demo contribution parses as JSON with protocolVersion 0.1.0', pkg.protocolVersion === '0.1.0');
    check('demo contribution: productId R5, productVersion 0.11.4-rc.3', pkg.productId === 'R5' && pkg.productVersion === '0.11.4-rc.3');
    check('demo contribution: caseId 98765400', pkg.caseId === '98765400');
    check('demo contribution: calculationRunId null', pkg.calculationRunId === null);
    check('demo contribution: fragments []', Array.isArray(pkg.fragments) && pkg.fragments.length === 0);
    check('demo contribution: 194 findings', pkg.findings.length === 194, 'got ' + pkg.findings.length);
    check('demo contribution: 136 citations', pkg.citations.length === 136, 'got ' + pkg.citations.length);
    check('demo contribution: status reviewed', pkg.status === 'reviewed', pkg.status);
    check('demo contribution: downstream ["R1"]', JSON.stringify(pkg.downstreamDependencies) === '["R1"]');
    check('demo contribution: validates against the module validator', C.validateR5Contribution(pkg).valid,
      JSON.stringify(C.validateR5Contribution(pkg).errors));
    const { log, snapshotId } = await republishLog(pkg);
    check('demo contribution: snapshot id pins the reviewed state', pkg.sourceSnapshotId === snapshotId, pkg.sourceSnapshotId);
    check('demo contribution: requiredFollowups are the open blocking issues', pkg.requiredFollowups.length === 3, 'got ' + pkg.requiredFollowups.length);
    checkPlacements(pkg, log, 'demo contribution');
    checkNoMaskedValues(pkg, 'demo contribution');
    // unresolved-flagging: the demo's ambiguous finding
    const amb = pkg.findings.find((f) => f.findingId.startsWith('r5:earlyRetirementAdjustment:'));
    check('demo ambiguous finding is an interpretation with data_issues + interpretations',
      !!amb && amb.claimType === 'interpretation' && amb.intendedR1Topics.includes('data_issues') && amb.intendedR1Topics.includes('interpretations'),
      amb ? amb.findingStatement : 'missing');
    check('demo ambiguous finding carries its AMBIGUOUS statement',
      !!amb && amb.findingStatement.includes('— AMBIGUOUS:'));
    check('demo: every finding has evidence or an exception',
      pkg.findings.every((f) => f.evidenceRefs.length > 0 || f.missingEvidenceException !== null));
    // v0.7.1 correction: header/document findings cite their real source —
    // ZERO blocking missing-evidence issues on any of them.
    const headerFindings = pkg.findings.filter((f) => f.findingId.startsWith('r5:date:') || f.findingId.startsWith('r5:header:') || f.findingId.startsWith('r5:document:'));
    check('demo: 10 header/document findings', headerFindings.length === 10, 'got ' + headerFindings.length);
    check('demo: every header/document finding carries evidence, no exception',
      headerFindings.every((f) => f.evidenceRefs.length > 0 && f.missingEvidenceException === null));
    check('demo: ZERO blocking missing-evidence issues on header/document findings',
      !log.openIssues.some((i) => i.kind === 'missing-evidence' && /r5:(document|date|header):/.test(i.issueId) && i.severity === 'blocking'));
    const doptRef = pkg.citations.find((c) => c.evidenceId === 'r5-ev:date:dopt');
    check('demo: DOPT cites the actuary entry (user-entered)',
      !!doptRef && doptRef.acquisition === 'user-entered' && doptRef.location.kind === 'user-entered' && doptRef.location.entryForm === 'R5 header form');
    const docRef = pkg.citations.find((c) => c.evidenceId === 'r5-ev:document:' + C.slugForDocument(ctx.state.data.documentColumns[0].documentName));
    check('demo: document finding cites the document itself (plan document)',
      !!docRef && docRef.sourceKind === 'plan document' && docRef.documentId === ctx.state.data.documentColumns[0].documentName);
    check('demo: only blocking missing-evidence left is the SPARR rate without provenance',
      log.openIssues.filter((i) => i.kind === 'missing-evidence' && i.severity === 'blocking').map((i) => i.issueId).join(',') === 'missing-evidence:r5:rates:sparr',
      log.openIssues.filter((i) => i.kind === 'missing-evidence').map((i) => i.issueId).join(','));
    // download filename
    const dl = createdEls.filter((e) => e.download === '98765400R5.contribution.json');
    check('download filename is 98765400R5.contribution.json', dl.length >= 1, 'got ' + createdEls.map((e) => e.download).filter(Boolean).join(', '));
    // audit-log entry
    const audit = await downloadAudit();
    check('audit log shows a non-null contribution', !!audit.contribution, JSON.stringify(audit.contribution));
    check('audit contribution filename matches', audit.contribution && audit.contribution.filename === '98765400R5.contribution.json');
    check('audit contribution sourceSnapshotId matches', audit.contribution && audit.contribution.sourceSnapshotId === pkg.sourceSnapshotId);
    check('audit contribution findingCount matches', audit.contribution && audit.contribution.findingCount === pkg.findings.length);

    /* ---- second fixture: one missing pair ---- */
    R5.handleAction('to-review');
    ctx.state.data.provisions.accrualFactor[0] = { status: 'missing', value: null, citation: null, note: null, audit: ['harness: forced missing'] };
    R5.handleAction('to-generate');
    R5.handleAction('generate');
    const pkg2 = await downloadContribution();
    const d1Slug = C.slugForDocument(ctx.state.data.documentColumns[0].documentName);
    const missingFinding = pkg2.findings.find((f) => f.findingId === 'r5:accrualFactor:' + d1Slug);
    check('missing-pair fixture: finding is an exception with value "missing"',
      !!missingFinding && missingFinding.claimType === 'exception' && missingFinding.valueAndUnits.value === 'missing');
    check('missing-pair fixture: missing-evidence exception present',
      !!missingFinding && typeof missingFinding.missingEvidenceException === 'string' && missingFinding.missingEvidenceException.length > 0);
    check('missing-pair fixture: data_issues topic added',
      !!missingFinding && missingFinding.intendedR1Topics.includes('data_issues'));
    const { log: log2 } = await republishLog(pkg2);
    check('missing-pair fixture: blocking missing-evidence issue recorded',
      log2.openIssues.some((i) => i.issueId === 'missing-evidence:' + missingFinding.findingId && i.severity === 'blocking'));
    check('missing-pair fixture: package still validates', C.validateR5Contribution(pkg2, log2).valid,
      JSON.stringify(C.validateR5Contribution(pkg2, log2).errors));

    /* ---- stale-state refusal (check 8) ---- */
    R5.handleAction('to-review');
    const editBtns = qsaCached('[data-edit]');
    const editBtn = editBtns.find((el) => el.getAttribute('data-edit') === 'accrualFactor:0');
    check('Review shows an Edit button for accrualFactor:0', !!editBtn);
    fireClick(editBtn);
    const saveBtns = qsaCached('[data-save-edit]');
    const saveBtn = saveBtns.find((el) => el.getAttribute('data-save-edit') === 'accrualFactor:0');
    check('Review shows a Save button after Edit', !!saveBtn);
    fireClick(saveBtn);
    check('editing a provision clears state.generated', ctx.state.generated === null || ctx.state.generated === undefined);
    const blobsBefore = contributionBlobs().length;
    R5.handleAction('download-contribution');
    await sleep(500);
    check('contribution download after edit without re-generate produces no file', contributionBlobs().length === blobsBefore);

    /* ---- St. Rose, via the app's own PDF extraction + scraper ---- */
    // R3 (v0.11.4): a missing sample plan skips this section with a
    // printed SKIP line, never an ENOENT crash. planDocBytes throws
    // when R5_PLAN_DOCS is set but the file is missing.
    const pdfBytes = planDocBytes('1985_Plan_Document.pdf', 'St. Rose PDF');
    if (pdfBytes) {
    const extracted = ctx.R5Extract.extractPdf(new Uint8Array(pdfBytes));
    check('St. Rose PDF extracts text in-app', extracted.text.length > 10000, 'chars ' + extracted.text.length);
    ctx.state.docs = [{
      fileName: '1985_Plan_Document.pdf', documentType: 'full plan document',
      text: extracted.text, effectiveDate: null, adoptionDate: null,
      phaseInPercent: null, phaseInAmount: null, phaseInNote: null,
      imageViewerDocumentNumbers: [], reasons: ['harness: St. Rose sample plan'],
    }];
    ctx.state.pastedText = '';
    R5.handleAction('run-scraper');
    // Order-confirmation gate (spec, P0-2): the single undated
    // document has no effective date, so the run blocks until the
    // reviewer confirms the order. Assert the block — state.data is
    // still the stale demo data, NOT the St. Rose run — drive the
    // confirmation, then RE-READ state.data fresh (never read the
    // stale state after setting effectiveDate null).
    check('St. Rose scraper: blocked on order confirmation (undated document)',
      !!ctx.state.orderConfirmation && Array.isArray(ctx.state.orderConfirmation.reasons) && ctx.state.orderConfirmation.reasons.length > 0,
      JSON.stringify(ctx.state.orderConfirmation));
    check('St. Rose scraper: no St. Rose data yet (stale demo data, not the run)',
      !ctx.state.data || (ctx.state.data.documentColumns[0] || {}).documentName !== '1985_Plan_Document.pdf',
      JSON.stringify(ctx.state.data && ctx.state.data.documentColumns.map((c) => c.documentName)));
    check('St. Rose scraper: confirmDocumentOrder returns true', ctx.confirmDocumentOrder() === true);
    check('St. Rose scraper: confirmation recorded',
      Array.isArray(ctx.state.docOrderConfirmations) && ctx.state.docOrderConfirmations.length > 0);
    check('St. Rose scraper loads one document column', ctx.state.data && ctx.state.data.documentColumns.length === 1);
    check('St. Rose scraper: fresh data is the St. Rose run',
      ctx.state.data && (ctx.state.data.documentColumns[0] || {}).documentName === '1985_Plan_Document.pdf',
      JSON.stringify(ctx.state.data && ctx.state.data.documentColumns.map((c) => c.documentName)));
    // The reviewer fills the header (synthetic case number for the harness).
    ctx.state.data.planMetadata.planName = 'College of St. Rose Non-Contract Employees Pension Plan';
    ctx.state.data.planMetadata.caseNumber = '11111111';
    // The reviewer typed the plan name and case number: their source is
    // the actuary's entry. The dates are demo leftovers with no recorded
    // source — they must stay unrecorded (non-blocking), never guessed.
    ctx.state.data.headerSources = { planName: 'Actuary entry', caseNumber: 'Actuary entry' };
    approveAllExplicitly();
    R5.handleAction('to-generate');
    R5.handleAction('generate');
    check('St. Rose generates (state.generated set)', !!ctx.state.generated);
    const rose = await downloadContribution();
    check('St. Rose contribution: caseId 11111111', rose.caseId === '11111111');
    check('St. Rose contribution: 61 provision findings (1 document)', rose.findings.filter((f) => /^r5:[a-z][a-zA-Z]*:/.test(f.findingId) && !f.findingId.startsWith('r5:document:') && !f.findingId.startsWith('r5:date:') && !f.findingId.startsWith('r5:header:') && !f.findingId.startsWith('r5:rates:')).length === 61);
    check('St. Rose contribution: 70 findings total', rose.findings.length === 70, 'got ' + rose.findings.length);
    const roseMissing = rose.findings.filter((f) => f.claimType === 'exception' && f.valueAndUnits.value === 'missing');
    check('St. Rose contribution: 7 missing findings (scraper recall 7 missing)', roseMissing.length === 7, 'got ' + roseMissing.length);
    check('St. Rose contribution: every missing finding has data_issues',
      roseMissing.every((f) => f.intendedR1Topics.includes('data_issues')));
    check('St. Rose contribution: validates', C.validateR5Contribution(rose).valid,
      JSON.stringify(C.validateR5Contribution(rose).errors));
    const { log: roseLog, snapshotId: roseSnapshot } = await republishLog(rose);
    check('St. Rose contribution: snapshot id pins the reviewed state', rose.sourceSnapshotId === roseSnapshot);
    checkPlacements(rose, roseLog, 'St. Rose contribution');
    checkNoMaskedValues(rose, 'St. Rose contribution');
    const roseDl = createdEls.filter((e) => e.download === '11111111R5.contribution.json');
    check('St. Rose download filename is 11111111R5.contribution.json', roseDl.length >= 1);
    check('St. Rose: ZERO blocking missing-evidence issues on header/document findings',
      !roseLog.openIssues.some((i) => i.kind === 'missing-evidence' && /r5:(document|date|header):/.test(i.issueId) && i.severity === 'blocking'));
    check('St. Rose: identity finding cites the actuary entry',
      rose.findings.find((f) => f.findingId === 'r5:header:identity').evidenceRefs.includes('r5-ev:header:identity'));
    check('St. Rose: document finding cites the document itself',
      rose.findings.find((f) => f.findingId.startsWith('r5:document:')).evidenceRefs.length === 1);
    check('St. Rose: unrecorded date sources are non-blocking source-unrecorded issues',
      roseLog.openIssues.filter((i) => i.issueId.startsWith('source-unrecorded:r5:date:')).length === 5 &&
      roseLog.openIssues.filter((i) => i.issueId.startsWith('source-unrecorded:')).every((i) => i.severity === 'non-blocking'));
    check('St. Rose: only blocking missing-evidence left is 7 missing provisions + SPARR',
      roseLog.openIssues.filter((i) => i.kind === 'missing-evidence' && i.severity === 'blocking').length === 8,
      roseLog.openIssues.filter((i) => i.kind === 'missing-evidence').map((i) => i.issueId).join(','));
    } // end if (pdfBytes) — St. Rose section
  } catch (err) {
    failed++;
    console.log('FAIL  harness error :: ' + (err && err.stack ? err.stack : String(err)));
  }
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
