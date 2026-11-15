/* Reconciliation E2E harness (v0.9.0, P0-2) — drives the BUILT single
 * HTML file's own runScraper path (r5-generator.html, or the path in
 * argv[2]) on a two-document case and asserts the amendment
 * reconciliation the office workflow must produce. No real plan
 * identity: both documents are invented here.
 *   node scripts/verify_reconciliation_e2e.cjs [path/to/r5-generator.html]
 *
 * The case: D1 (effective 2011-01-01) states normal retirement age
 * 65 and a 1.5% benefit formula, and early retirement at 55. D2
 * (effective 2015-01-01) changes ONLY the early retirement age,
 * from 55 to 57. The effective R5 summary must:
 *  1. keep the governing normal retirement and benefit-formula
 *     provisions in D2 (carried forward, citing D1)
 *  2. show the revised early retirement age 57 in D2 (amended),
 *     with D1's age-55 rule superseded for that provision only
 *  3. never create a false missing or N/A from D2's silence about a
 *     provision
 *  4. identify the original governing source on every carried-
 *     forward result
 *  5. record per-stage timings in state.performance with the exact
 *     stage names the UI renders
 * It also checks the order-confirmation block (a document with no
 * effective date blocks generation until confirmed, and the
 * confirmation is recorded) and the final-publication N/A gate
 * (an unsupported N/A blocks, an evidenced N/A passes).
 *
 * The harness loads the whole script in a vm and stubs render()
 * (presentation only) so the test exercises the real scraper /
 * reconciliation / gate code without a browser.
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const htmlPath = process.argv[2] || path.join(ROOT, 'r5-generator.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('PASS  ' + name); }
  else { failed++; console.log('FAIL  ' + name + (extra ? ' :: ' + extra : '')); }
}

const ctx = {
  console, TextEncoder, TextDecoder,
  atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  setTimeout: () => 0, clearTimeout: () => {},
  Blob: class { constructor(parts, opts) { this.parts = parts; this.type = (opts && opts.type) || ''; } },
  URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
  navigator: { userAgent: 'node-harness' },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  document: {
    addEventListener() {},
    getElementById(id) { return id === 'pasteText' ? { value: '' } : null; },
    querySelectorAll() { return []; }, querySelector() { return null; },
    createElement() { return { style: {}, setAttribute() {}, addEventListener() {} }; },
  },
  FileReader: class { readAsArrayBuffer() {} },
  crypto: require('node:crypto').webcrypto,
};
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(script, ctx);
if (typeof ctx.runScraper !== 'function') { console.log('FAIL  runScraper is not exposed by ' + htmlPath); process.exit(1); }
ctx.render = function () {}; /* presentation only; the scraper path is real */

const D1_TEXT = 'Section 2.1 Normal Retirement Age is age 65. Section 4.01 The normal retirement benefit is payable at Normal Retirement Age. Section 5.01 The accrued benefit is 1.5% of Average Monthly Compensation times Benefit Service, up to a maximum of 30 years. Section 4.02 Early retirement is available at age 55 with 10 years of vesting service.';
const D2_TEXT = 'Amendment No. 1. Effective Date: January 1, 2015. Section 4.02 Early retirement is available at age 57 with 10 years of vesting service.';

function doc(name, text, effectiveDate) {
  return {
    fileName: name, name, text,
    // D1 is the full plan, D2 an amendment: the scraper only records
    // an N/A basis as established for a full plan document, so the
    // types must travel with the documents.
    documentType: name === 'D1' ? 'full plan document' : 'amendment',
    effectiveDate, kind: 'text', firstPage: null,
    extractedPages: null, extractedChars: text.length,
  };
}
function answer(field, idx) {
  return ctx.state.data.provisions[field][idx];
}

/* ---- the D1/D2 case, in order ---- */
ctx.state.docs = [doc('D1', D1_TEXT, '2011-01-01'), doc('D2', D2_TEXT, '2015-01-01')];
ctx.state.pastedText = '';
ctx.runScraper();

check('run completes and produces data', !!ctx.state.data, 'state.data missing');
const d2 = ctx.state.data;
const nra2 = answer('normalRetirementAgeService', 1);
check('D2 keeps governing NRA (age 65)', nra2.status === 'present' && /65/.test(nra2.value || ''), JSON.stringify(nra2));
check('D2 NRA is carried forward from D1', nra2.lifecycle === 'unchanged' && nra2.carriedForward && nra2.carriedForward.fromDocumentIndex === 0, JSON.stringify(nra2.lifecycle) + ' ' + JSON.stringify(nra2.carriedForward));
check('D2 NRA cites its governing source (D1)', nra2.citation && nra2.citation.document === 'D1', JSON.stringify(nra2.citation));
const form2 = answer('accruedBenefitFormula', 1);
check('D2 keeps governing benefit formula (1.5%)', form2.status === 'present' && /1\.5%/.test(form2.value || ''), JSON.stringify(form2));
check('D2 formula is carried forward from D1', form2.lifecycle === 'unchanged' && form2.carriedForward && form2.carriedForward.fromDocumentIndex === 0, JSON.stringify(form2.carriedForward));
check('D2 formula cites its governing source (D1)', form2.citation && form2.citation.document === 'D1', JSON.stringify(form2.citation));
const early2 = answer('earlyReducedAgeService', 1);
check('D2 shows revised early retirement age 57', early2.status === 'present' && /57/.test(early2.value || ''), JSON.stringify(early2));
check('D2 early age is amended, not carried forward', early2.lifecycle === 'amended', JSON.stringify(early2.lifecycle));
const early1 = answer('earlyReducedAgeService', 0);
check('D1 early age 55 is superseded (for that provision only)', early1.lifecycle === 'superseded' && /55/.test(early1.value || ''), JSON.stringify(early1));
check('no false missing/N/A in D2 from its silence', ['normalRetirementAgeService', 'accruedBenefitFormula'].every((f) => answer(f, 1).status === 'present'), JSON.stringify({ nra: answer('normalRetirementAgeService', 1).status, form: answer('accruedBenefitFormula', 1).status }));
check('no unresolved conflicts', Array.isArray(ctx.state.reconciliation.conflicts) && ctx.state.reconciliation.conflicts.length === 0, JSON.stringify(ctx.state.reconciliation.conflicts));
check('reconciliation summary counts the amendment', ctx.state.reconciliation.summary && ctx.state.reconciliation.summary.amended === 1, JSON.stringify(ctx.state.reconciliation.summary));

/* ---- state.performance shape ---- */
const perf = ctx.state.performance;
const wantStages = ['file reading', 'extraction', 'provision identification', 'summarization', 'reconciliation', 'citation verification', 'DOCX generation'];
check('performance: 7 stages in the specified order', perf && Array.isArray(perf.stages) && JSON.stringify(perf.stages.map((s) => s.name)) === JSON.stringify(wantStages), JSON.stringify(perf && perf.stages));
check('performance: totalMs is a number', perf && typeof perf.totalMs === 'number', JSON.stringify(perf && perf.totalMs));
check('performance: documents counted', perf && perf.documents === 2, JSON.stringify(perf && perf.documents));
check('performance: pages null when unknown (never guessed)', perf && perf.pages === null, JSON.stringify(perf && perf.pages));
check('performance: DOCX generation not yet run (ms null)', perf && perf.stages[6].ms === null, JSON.stringify(perf && perf.stages[6]));

/* ---- final-publication N/A gate (pair level) ----
   Worker 1's hasDocumentedNaBasis is authoritative: an 'explicit'
   naBasis, or a 'documentSearch' whose document type was established,
   is sufficient; an unestablished search is not; and a bare audit
   line ("D1: no provision") is never a basis. */
const bareNa = { status: 'notApplicable', value: null, citation: null, note: null, audit: [] };
check('gate: bare N/A is NOT ready for final', ctx.pairReadyForFinal(bareNa, 'approved', 'explicit', null) === false);
check('gate: bare N/A blocker names the missing basis', /documented basis/.test(ctx.pairBlockerReason(bareNa, 'approved', 'explicit', null)), ctx.pairBlockerReason(bareNa, 'approved', 'explicit', null));
const auditOnlyNa = { status: 'notApplicable', value: 'N/A', citation: { document: 'D1', page: null, section: null, imageViewerDocumentNumber: null }, note: null, audit: ['D1: no provision'] };
check('gate: audit-only N/A (demo data) is NOT ready for final', ctx.pairReadyForFinal(auditOnlyNa, 'approved', 'explicit', null) === false, 'demo data needs a structured naBasis — see docs/RECONCILIATION.md');
const explicitNa = { status: 'notApplicable', value: 'N/A', citation: null, note: null, audit: [], naBasis: { kind: 'explicit', text: 'The plan provides no unreduced early retirement pension.', section: '3.3', documentTypeEstablished: true } };
check('gate: explicit-naBasis N/A IS ready for final', ctx.pairReadyForFinal(explicitNa, 'approved', 'explicit', null) === true);
const searchedNa = { status: 'notApplicable', value: 'N/A', citation: null, note: null, audit: [], naBasis: { kind: 'documentSearch', text: 'No cash-balance provision (full-document search).', section: null, documentTypeEstablished: true } };
check('gate: established-search N/A IS ready for final', ctx.pairReadyForFinal(searchedNa, 'approved', 'explicit', null) === true);
const unestablishedNa = { status: 'notApplicable', value: 'N/A', citation: null, note: null, audit: [], naBasis: { kind: 'documentSearch', text: 'No cash-balance provision (full-document search; document type not established).', section: null, documentTypeEstablished: false } };
check('gate: unestablished-search N/A is NOT ready for final', ctx.pairReadyForFinal(unestablishedNa, 'approved', 'explicit', null) === false);
const runNa = answer('earlyUnreducedAgeService', 0);
check('gate: scraper N/A from the full-plan D1 stands (established search)', runNa.status === 'notApplicable' && ctx.pairReadyForFinal(runNa, 'approved', 'explicit', null) === true, JSON.stringify(runNa));

/* ---- citation gate: explicit-absence readings (v0.9.0, P0-2 follow-up) ----
   A present "None"/"N/A" with no section is document-level negative
   evidence: no section, quote, or page exists to cite. The HTML gate
   must exempt it, exactly as pipeline.js verifyCitations does — or the
   final gate is unreachable from scraper output (otherService). A real
   value with no section (adoption date in the preamble) is still
   blocked: its section must be fixed by an edit, which the Edit form
   now offers (v0.9.0: Citation section field). */
const absenceReading = { status: 'present', value: 'None', citation: { document: 'D1', page: null, section: null, text: null, effectiveDate: '2011-01-01' } };
check('gate: explicit-absence reading has no citation issues', ctx.citationIssues(absenceReading, { effectiveDate: '2011-01-01' }).length === 0, JSON.stringify(ctx.citationIssues(absenceReading, { effectiveDate: '2011-01-01' })));
check('gate: explicit-absence reading IS ready for final when approved', ctx.pairReadyForFinal(absenceReading, 'approved', 'explicit', { effectiveDate: '2011-01-01' }) === true);
const preambleDate = { status: 'present', value: '2010-12-15', citation: { document: 'D1', page: null, section: null, text: 'Adoption Date: December 15, 2010.', effectiveDate: '2011-01-01' } };
check('gate: real value with no section is still blocked', ctx.citationIssues(preambleDate, { effectiveDate: '2011-01-01' }).some((i) => i.code === 'citation-section-missing'), JSON.stringify(ctx.citationIssues(preambleDate, { effectiveDate: '2011-01-01' })));
check('gate: real value with no section is NOT ready for final', ctx.pairReadyForFinal(preambleDate, 'approved', 'explicit', { effectiveDate: '2011-01-01' }) === false);

/* ---- order confirmation: missing effective date blocks, then confirms ---- */
ctx.state.data = null;
ctx.state.docs = [doc('D1', D1_TEXT, '2011-01-01'), doc('D2', D2_TEXT, null)];
ctx.state.pastedText = '';
ctx.runScraper();
check('order: missing effective date blocks generation', ctx.state.data === null && !!ctx.state.orderConfirmation, 'data=' + !!ctx.state.data + ' confirmation=' + !!ctx.state.orderConfirmation);
check('order: block surfaces the reason', ctx.state.orderConfirmation && Array.isArray(ctx.state.orderConfirmation.reasons) && ctx.state.orderConfirmation.reasons.length > 0, JSON.stringify(ctx.state.orderConfirmation));
check('order: block lists an error', Array.isArray(ctx.state.errors) && ctx.state.errors.length > 0, JSON.stringify(ctx.state.errors));
ctx.confirmDocumentOrder();
check('order: confirmation runs the scraper', !!ctx.state.data, 'state.data missing after confirmation');
check('order: confirmation is recorded', Array.isArray(ctx.state.docOrderConfirmations) && ctx.state.docOrderConfirmations.length === 1, JSON.stringify(ctx.state.docOrderConfirmations));
check('order: undated document kept input order (never sorted last)', JSON.stringify(ctx.state.reconciliation.ordered) === JSON.stringify(['D1', 'D2']), JSON.stringify(ctx.state.reconciliation.ordered));
check('order: excluded / footnote lists are present (empty here)', Array.isArray(ctx.state.reconciliation.excluded) && Array.isArray(ctx.state.reconciliation.footnoteDocuments), JSON.stringify(ctx.state.reconciliation));
check('order: confirmed run still reconciles D2 NRA from D1', ctx.state.data && answer('normalRetirementAgeService', 1).status === 'present' && answer('normalRetirementAgeService', 1).carriedForward && answer('normalRetirementAgeService', 1).carriedForward.fromDocumentIndex === 0, JSON.stringify(ctx.state.data && answer('normalRetirementAgeService', 1)));

/* ---- order confirmation: reversed input is reordered, not silently sorted ---- */
ctx.state.data = null;
ctx.state.docs = [doc('D2', D2_TEXT, '2015-01-01'), doc('D1', D1_TEXT, '2011-01-01')];
ctx.state.pastedText = '';
ctx.runScraper();
check('order: reversed input blocks until confirmed', ctx.state.data === null && !!ctx.state.orderConfirmation, 'data=' + !!ctx.state.data);
ctx.confirmDocumentOrder();
check('order: confirmed run reconciles in effective-date order', !!ctx.state.data && ctx.state.reconciliation.ordered[0] === 'D1' && ctx.state.reconciliation.ordered[1] === 'D2', JSON.stringify(ctx.state.reconciliation && ctx.state.reconciliation.ordered));
check('order: reversed run still carries D1 NRA into D2', ctx.state.data && answer('normalRetirementAgeService', 1).status === 'present' && /65/.test(answer('normalRetirementAgeService', 1).value || ''), JSON.stringify(ctx.state.data && answer('normalRetirementAgeService', 1)));

/* ---- ordering.js is inlined and used (v0.9.0, P1-1) ----
   The pipeline fallback orderDocuments returns excluded and
   footnoteDocuments as [] always; Worker 1's orderDocuments excludes
   non-governing documents and footnotes minor amendments. These
   checks discriminate the two: the region must be inlined AND the
   pipeline must actually call it (not only the fallback). */
check('ordering: R5Ordering is inlined in the built HTML', !!ctx.R5Ordering && typeof ctx.R5Ordering.orderDocuments === 'function', typeof ctx.R5Ordering);
const directCols = [
  { documentName: 'SPD', documentType: 'spd', effectiveDate: '2011-01-01', adoptionDate: null },
  { documentName: 'Plan', documentType: 'full plan document', effectiveDate: '2011-01-01', adoptionDate: '2010-12-15' },
  { documentName: 'Minor Amend', documentType: 'amendment', effectiveDate: '2015-01-01', adoptionDate: '2014-11-01', minorChange: true },
];
const direct = ctx.R5Ordering.orderDocuments(directCols, {});
check('ordering: direct call excludes the non-governing SPD', direct.excluded.length === 1 && direct.excluded[0].documentName === 'SPD', JSON.stringify(direct.excluded));
check('ordering: direct call footnotes the minor amendment', direct.footnoteDocuments.length === 1 && direct.footnoteDocuments[0].documentName === 'Minor Amend', JSON.stringify(direct.footnoteDocuments));
check('ordering: direct call orders only the plan', JSON.stringify(direct.ordered) === JSON.stringify([1]), JSON.stringify(direct.ordered));
/* Full run: an SPD uploaded with the plan is listed in
   state.reconciliation.excluded — the pipeline used Worker 1's
   orderDocuments. (v0.11.0, P1: a minor amendment IS footnoted by the
   full run now — runScraper passes minorChange through to the
   columns, so the footnote path is reachable from the app.) */
ctx.state.data = null;
ctx.state.docs = [
  { fileName: 'SPD', name: 'SPD', text: 'Summary Plan Description. The Plan provides a normal retirement benefit at age 65.', documentType: 'spd', effectiveDate: '2011-01-01', kind: 'text', firstPage: null, extractedPages: null },
  doc('D1', D1_TEXT, '2011-01-01'),
];
ctx.state.pastedText = '';
ctx.runScraper();
check('ordering: full run lists the SPD as excluded', !!ctx.state.data && Array.isArray(ctx.state.reconciliation.excluded) && ctx.state.reconciliation.excluded.length === 1 && ctx.state.reconciliation.excluded[0].documentName === 'SPD', JSON.stringify(ctx.state.reconciliation && ctx.state.reconciliation.excluded));
check('ordering: full run still reconciles the plan first', !!ctx.state.data && ctx.state.reconciliation.ordered[0] === 'D1', JSON.stringify(ctx.state.reconciliation && ctx.state.reconciliation.ordered));
check('ordering: excluded SPD keeps its column (never dropped)', !!ctx.state.data && ctx.state.data.documentColumns.length === 2 && ctx.state.data.documentColumns[1].documentName === 'SPD', JSON.stringify(ctx.state.data && ctx.state.data.documentColumns.map((c) => c.documentName)));

/* ---- v0.11.0 P1 — minor amendment reaches the footnote through the full run ----
   The minor amendment carries minorChange + a summary on the uploaded
   document; runScraper must pass both through to the column, the
   ordering must footnote it (not column it), and the governing
   provisions must still reconcile. */
const D3_MINOR_TEXT = 'Amendment No. 2. Effective Date: June 1, 2018. The name of the Plan is changed. No benefit provision is changed.';
ctx.state.data = null;
ctx.state.docs = [
  doc('D1', D1_TEXT, '2011-01-01'),
  doc('D2', D2_TEXT, '2015-01-01'),
  {
    fileName: 'Minor Amend', name: 'Minor Amend', text: D3_MINOR_TEXT,
    documentType: 'amendment', effectiveDate: '2018-06-01', kind: 'text', firstPage: null,
    extractedPages: null, minorChange: true, significantChange: false,
    minorChangeSummary: 'Plan name changed; no benefit change.',
  },
];
ctx.state.pastedText = '';
ctx.runScraper();
check('minor: full run completes with the minor amendment present', !!ctx.state.data, 'state.data missing');
const minorCol = ctx.state.data && ctx.state.data.documentColumns.find((c) => c.documentName === 'Minor Amend');
check('minor: minorChange and summary survive into the column (not dropped by runScraper)', !!minorCol && minorCol.minorChange === true && minorCol.minorChangeSummary === 'Plan name changed; no benefit change.', JSON.stringify(minorCol));
check('minor: full run footnotes the minor amendment', !!ctx.state.reconciliation && Array.isArray(ctx.state.reconciliation.footnoteDocuments) && ctx.state.reconciliation.footnoteDocuments.length === 1 && ctx.state.reconciliation.footnoteDocuments[0].documentName === 'Minor Amend', JSON.stringify(ctx.state.reconciliation && ctx.state.reconciliation.footnoteDocuments));
check('minor: footnote entry carries dates and summary for the footnote', !!ctx.state.reconciliation && ctx.state.reconciliation.footnoteDocuments[0].effectiveDate === '2018-06-01' && ctx.state.reconciliation.footnoteDocuments[0].minorChangeSummary === 'Plan name changed; no benefit change.', JSON.stringify(ctx.state.reconciliation && ctx.state.reconciliation.footnoteDocuments[0]));
check('minor: governing NRA still reconciles with the minor amendment in the run', !!ctx.state.data && answer('normalRetirementAgeService', 1).status === 'present' && /65/.test(answer('normalRetirementAgeService', 1).value || ''), JSON.stringify(ctx.state.data && answer('normalRetirementAgeService', 1)));
const minorNaBefore = ctx.state.data && ctx.state.data.provisions.cashBalanceInitialBalance[2];
/* v0.11.0 integration: a footnote document's answers come from its
   OWN extraction records (single-document reconciliation — no
   carry-forward into it), so a provision it says nothing about reads
   missing from its own silence, and a provision it states would read
   its own value. It never pads as missing and never inherits the
   governing rule. The arrays are full-length (one answer per column). */
check('minor: footnote-only amendment silent about a provision reads missing (its own silence, no carry-forward)', !!minorNaBefore && minorNaBefore.status === 'missing' && !minorNaBefore.carriedForward, JSON.stringify(minorNaBefore));
check('minor: provision arrays are full-length with the footnote document included', !!ctx.state.data && ctx.state.data.provisions.normalRetirementAgeService.length === 3, JSON.stringify(ctx.state.data && ctx.state.data.provisions.normalRetirementAgeService.length));

/* ---- v0.11.0 P1 — reclassification regression: amendment becomes a full plan ----
   Correct the minor amendment's type to a full plan document. The
   ordering must recompute (it leaves the footnote list), the
   approvals the change affects must be invalidated, the change must
   be in the audit log, and re-running the scraper must update the
   governing-provision analysis (the N/A basis is now established). */
ctx.state.decisions['accrualFactor:2'] = 'approved';
ctx.state.approvalSource['accrualFactor:2'] = 'explicit';
ctx.state.decisions['accrualFactor:0'] = 'approved';
ctx.state.approvalSource['accrualFactor:0'] = 'explicit';
const reclass = ctx.reclassifyDocumentInApp(2, { documentType: 'full plan document' });
check('reclassify: type correction succeeds', !!reclass && reclass.ok === true, JSON.stringify(reclass));
check('reclassify: column type is now full plan document', ctx.state.data.documentColumns[2].documentType === 'full plan document', JSON.stringify(ctx.state.data.documentColumns[2]));
check('reclassify: ordering recomputed — the document leaves the footnote list', Array.isArray(ctx.state.reconciliation.footnoteDocuments) && ctx.state.reconciliation.footnoteDocuments.length === 0, JSON.stringify(ctx.state.reconciliation.footnoteDocuments));
check('reclassify: the affected approval is invalidated', ctx.state.decisions['accrualFactor:2'] === 'pending' && !ctx.state.approvalSource['accrualFactor:2'] && Array.isArray(reclass.invalidated) && reclass.invalidated.indexOf('accrualFactor:2') >= 0, JSON.stringify({ d: ctx.state.decisions['accrualFactor:2'], inv: reclass.invalidated }));
check('reclassify: other documents keep their approvals', ctx.state.decisions['accrualFactor:0'] === 'approved' && ctx.state.approvalSource['accrualFactor:0'] === 'explicit', JSON.stringify(ctx.state.decisions));
check('reclassify: the change is in the audit log', Array.isArray(ctx.state.docEdits) && ctx.state.docEdits.some((e) => e.reclassification && e.reclassification.from === 'amendment' && e.reclassification.to === 'full plan document'), JSON.stringify(ctx.state.docEdits));
check('reclassify: reconciliation is marked stale until the scraper re-runs', !!ctx.state.reconciliationStale && ctx.state.reconciliationStale.docIndex === 2, JSON.stringify(ctx.state.reconciliationStale));
const badType = ctx.reclassifyDocumentInApp(2, { documentType: 'plan document' });
check('reclassify: an unknown type name is refused', !!badType && badType.ok === false, JSON.stringify(badType));
ctx.state.data = null;
ctx.runScraper();
check('reclassify: re-run keeps the corrected type', !!ctx.state.data && ctx.state.data.documentColumns[2].documentType === 'full plan document', JSON.stringify(ctx.state.data && ctx.state.data.documentColumns.map((c) => c.documentType)));
check('reclassify: re-run footnotes nothing (no longer an amendment)', !!ctx.state.reconciliation && ctx.state.reconciliation.footnoteDocuments.length === 0, JSON.stringify(ctx.state.reconciliation && ctx.state.reconciliation.footnoteDocuments));
const minorNaAfter = ctx.state.data && ctx.state.data.provisions.cashBalanceInitialBalance[2];
check('reclassify: governing analysis updated — N/A basis now established', !!minorNaAfter && minorNaAfter.status === 'notApplicable' && minorNaAfter.naBasis && minorNaAfter.naBasis.documentTypeEstablished === true, JSON.stringify(minorNaAfter));
check('reclassify: governing NRA still carries forward after the re-run', !!ctx.state.data && answer('normalRetirementAgeService', 1).status === 'present' && answer('normalRetirementAgeService', 1).carriedForward && answer('normalRetirementAgeService', 1).carriedForward.fromDocumentIndex === 0, JSON.stringify(ctx.state.data && answer('normalRetirementAgeService', 1)));

/* ---- v0.11.0 P1 — uncertain materiality keeps a column and blocks final ---- */
const uncertain = ctx.reclassifyDocumentInApp(1, { minorChange: true, materialityUncertain: true });
check('materiality: uncertain amendment keeps its column (never footnoted on a guess)', !!uncertain && uncertain.ok === true && Array.isArray(ctx.state.reconciliation.footnoteDocuments) && ctx.state.reconciliation.footnoteDocuments.length === 0, JSON.stringify(ctx.state.reconciliation && ctx.state.reconciliation.footnoteDocuments));
const matBlockers = ctx.finalBlockers(ctx.state.data, ctx.state.decisions, ctx.state.approvalSource, null, null);
check('materiality: uncertain amendment blocks final publication', Array.isArray(matBlockers) && matBlockers.some((b) => b.key === 'document:1' && /materiality uncertain/.test(b.reason)), JSON.stringify(matBlockers));
const confirmed = ctx.reclassifyDocumentInApp(1, { materialityUncertain: false, materialityConfirmed: true });
check('materiality: confirming the classification clears the block', !!confirmed && confirmed.ok === true && !ctx.finalBlockers(ctx.state.data, ctx.state.decisions, ctx.state.approvalSource, null, null).some((b) => b.key === 'document:1'), JSON.stringify(ctx.finalBlockers(ctx.state.data, ctx.state.decisions, ctx.state.approvalSource, null, null).filter((b) => b.key === 'document:1')));

/* ---- v0.11.0 integration — docEdits survive a re-scrape of the same case ----
   Reclassify D2 (amendment -> restatement), then re-run the scraper
   WITHOUT nulling state.data — the real re-run path, where loadData
   used to wipe state.docEdits. DOPT is left null for this re-run, so
   no five-year filtering applies and the run completes; the audit
   entry must still be there afterwards, at its (unchanged) index. */
ctx.state.docs = [doc('D1', D1_TEXT, '2011-01-01'), doc('D2', D2_TEXT, '2015-01-01')];
ctx.state.data = null;
ctx.state.pastedText = '';
ctx.runScraper();
const reclass2 = ctx.reclassifyDocumentInApp(1, { documentType: 'restatement' });
check('docEdits: reclassification recorded', !!reclass2 && reclass2.ok === true && ctx.state.docEdits.some((e) => e.reclassification && e.reclassification.from === 'amendment' && e.reclassification.to === 'restatement'), JSON.stringify(ctx.state.docEdits));
ctx.state.data.coverPage.dopt = null;
ctx.runScraper();
check('docEdits: reclassification survives the re-scrape', !!ctx.state.data && Array.isArray(ctx.state.docEdits) && ctx.state.docEdits.some((e) => e.reclassification && e.reclassification.from === 'amendment' && e.reclassification.to === 'restatement' && e.docIndex === 1), JSON.stringify(ctx.state.docEdits));
check('docEdits: re-run keeps the corrected type', !!ctx.state.data && ctx.state.data.documentColumns[1].documentType === 'restatement', JSON.stringify(ctx.state.data && ctx.state.data.documentColumns.map((c) => c.documentType)));

/* ---- v0.11.0 integration — BPD/DOPT reach ordering (five-year filter) ----
   OLD (2005 plan, superseded 2015, affects no separated vested
   employee and no majority owner), MID (2015 restatement, affects a
   separated vested employee), NEW (2020 significant amendment).
   First run: no loaded case, so no dates reach ordering — nothing is
   filtered as historical. Second run: the loaded case carries DOPT
   2025-06-30 (cutoff 2020-06-30), so OLD is excluded and MID/NEW
   stay, in order. */
const OLD_TEXT = 'Section 2.1 Normal Retirement Age is age 65. Section 5.01 The accrued benefit is 1.0% of Average Monthly Compensation times Benefit Service.';
const MID_TEXT = 'Section 2.1 Normal Retirement Age is age 65. Section 5.01 The accrued benefit is 1.5% of Average Monthly Compensation times Benefit Service, up to a maximum of 30 years.';
const NEW_TEXT = 'Amendment No. 3. Effective Date: January 1, 2020. Section 4.02 Early retirement is available at age 57 with 10 years of vesting service.';
function histDoc(name, text, effectiveDate, documentType, extra) {
  return Object.assign({ fileName: name, name, text, documentType, effectiveDate, kind: 'text', firstPage: null, extractedPages: null, extractedChars: text.length }, extra || {});
}
ctx.state.docs = [
  histDoc('OLD', OLD_TEXT, '2005-01-01', 'full plan document', { affectsSeparatedVested: false, affectsMajorityOwner: false }),
  histDoc('MID', MID_TEXT, '2015-01-01', 'restatement', { affectsSeparatedVested: true, affectsMajorityOwner: false }),
  histDoc('NEW', NEW_TEXT, '2020-01-01', 'amendment', { significantChange: true }),
];
ctx.state.data = null;
ctx.state.pastedText = '';
ctx.runScraper();
check('ordering-opts: first run (no dates known) filters nothing as historical', !!ctx.state.data && Array.isArray(ctx.state.reconciliation.excluded) && ctx.state.reconciliation.excluded.length === 0, JSON.stringify(ctx.state.reconciliation && ctx.state.reconciliation.excluded));
check('ordering-opts: first run orders all three', !!ctx.state.data && JSON.stringify(ctx.state.reconciliation.ordered) === JSON.stringify(['OLD', 'MID', 'NEW']), JSON.stringify(ctx.state.reconciliation && ctx.state.reconciliation.ordered));
ctx.state.data.coverPage.dopt = '2025-06-30';
ctx.runScraper();
check('ordering-opts: second run (DOPT known) excludes the historical OLD', !!ctx.state.data && Array.isArray(ctx.state.reconciliation.excluded) && ctx.state.reconciliation.excluded.length === 1 && ctx.state.reconciliation.excluded[0].documentName === 'OLD', JSON.stringify(ctx.state.reconciliation && ctx.state.reconciliation.excluded));
check('ordering-opts: second run orders MID then NEW first', !!ctx.state.data && ctx.state.reconciliation.ordered[0] === 'MID' && ctx.state.reconciliation.ordered[1] === 'NEW', JSON.stringify(ctx.state.reconciliation && ctx.state.reconciliation.ordered));
check('ordering-opts: excluded OLD keeps its column with missing answers', !!ctx.state.data && ctx.state.data.documentColumns.length === 3 && answer('normalRetirementAgeService', 2).status === 'missing', JSON.stringify(ctx.state.data && ctx.state.data.provisions.normalRetirementAgeService.map((a) => a.status)));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
