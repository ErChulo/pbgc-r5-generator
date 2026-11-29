/* Regression harness for the v0.11.2/v0.11.3 legacy-import citation fix, run
 * through the HTML's own code. Saved in the repo so the fix can be
 * re-verified after any rebuild:
 *   node scripts/verify_legacy_import.cjs
 *
 * What it checks, on the built r5-generator.html:
 *  (a) a legacy v1.0.0 single-object answer whose citation names the
 *      restated document is placed at the restated column (D4), not D1
 *      — planAnniversary "January 1" plus groupsCovered,
 *      eligibilityRequirements, participationDate;
 *  (b) the citation survives the contribution builder: the D4 finding
 *      is a fact with an evidence ref, no dropped-citation exception;
 *  (c) a short name matching two columns falls back to D1 without
 *      guessing, with the ambiguity in the audit trail;
 *  (d) no citation keeps the old D1 placement;
 *  (e) a citation naming no reviewed column keeps D1 placement, noted
 *      in the audit trail;
 *  (f) the HTML citationCode resolves a short name to the one matching
 *      column (D4 §1.2 p2), never guesses an ambiguous one;
 *  (g) array-form provisions pass through untouched;
 *  (h) v0.11.3 R5-03: the same ambiguous input with section: null
 *      (document-level citation) is DROPPED in the contribution
 *      builder — the D1 finding has no evidence ref and carries the
 *      ambiguous-citation blocking warning, never "verified" evidence.
 *
 * Column names are INVENTED (Cedar Falls is synthetic) — no real case
 * data. The FA shape is D1 = Original Plan Document (1985), D4 =
 * Restated Plan Document (2019). */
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

/* ---- minimal DOM stubs: the script only needs to evaluate ---- */
function makeEl(id) {
  return {
    id: id || '', _html: '', value: '', checked: false, files: [],
    disabled: false, hidden: false, style: {},
    dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {}, getAttribute() { return null; },
    addEventListener() {}, removeEventListener() {}, appendChild() {},
    click() {}, focus() {}, scrollIntoView() {}, remove() {},
    querySelectorAll() { return []; }, querySelector() { return null; },
  };
}
const ctx = {
  console, document: {
    getElementById(id) { return makeEl(id); },
    querySelectorAll() { return []; }, querySelector() { return null; },
    createElement(tag) { return makeEl(tag); },
    addEventListener() {}, body: makeEl('body'),
  },
  navigator: { userAgent: 'node-harness' },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  Blob: class { constructor(parts) { this.parts = parts; } },
  URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
  TextEncoder, TextDecoder,
  atob: (s) => Buffer.from(s, 'base64').toString('binary'),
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
check('R5.normalizeProvisions exposed', !!R5 && typeof R5.normalizeProvisions === 'function');
check('R5.contribution.publishR5Findings exposed', !!C && typeof C.publishR5Findings === 'function');
check('product version is 0.11.4-rc.1', !!C && C.R5_PRODUCT_VERSION === '0.11.4-rc.1',
  C && C.R5_PRODUCT_VERSION);

/* ---- FA-shaped columns (synthetic names, no real case data) ---- */
const ORIGINAL = 'Original Plan Document (1985) — Cedar Falls Pension Plan';
const RESTATED = 'Restated Plan Document (2019) — Cedar Falls Pension Plan';
const RESTATED_2005 = 'Restated Plan Document (2005) — Cedar Falls Pension Plan';
function faColumns() {
  return [
    { documentName: ORIGINAL, documentType: 'full plan document', effectiveDate: '1985-01-01', adoptionDate: '1984-12-15', phaseInPercent: null, phaseInAmount: null, phaseInNote: null, imageViewerDocumentNumbers: ['SYN-DOC-001'], readComplete: true },
    { documentName: 'Amendment No. 1 — Cedar Falls Pension Plan', documentType: 'amendment', effectiveDate: '1995-01-01', adoptionDate: '1994-12-15', phaseInPercent: null, phaseInAmount: null, phaseInNote: null, imageViewerDocumentNumbers: ['SYN-DOC-002'], readComplete: true },
    { documentName: 'Amendment No. 2 — Cedar Falls Pension Plan', documentType: 'amendment', effectiveDate: '2010-01-01', adoptionDate: '2009-12-15', phaseInPercent: null, phaseInAmount: null, phaseInNote: null, imageViewerDocumentNumbers: ['SYN-DOC-003'], readComplete: true },
    { documentName: RESTATED, documentType: 'restatement', effectiveDate: '2019-01-01', adoptionDate: '2018-12-15', phaseInPercent: null, phaseInAmount: null, phaseInNote: null, imageViewerDocumentNumbers: ['SYN-DOC-004'], readComplete: true },
  ];
}
function singleAnswer(value, citationDocument, section) {
  return {
    status: 'present', value,
    citation: citationDocument === null ? null
      : { document: citationDocument, section: section || '1.2', page: 2, imageViewerDocumentNumber: null },
    note: null, audit: [],
  };
}
function demoWithFaColumns() {
  const data = JSON.parse(JSON.stringify(R5.DEMO_R5_JSON));
  data.documentColumns = faColumns();
  return data;
}

(function () {
  try {
    /* ---- (a) restated citation places the legacy answer at D4 ---- */
    const data = demoWithFaColumns();
    data.provisions.planAnniversary = singleAnswer('January 1', 'Restated Plan Document', '1.2');
    data.provisions.groupsCovered = singleAnswer('Hourly employees; excl. union', 'Restated Plan Document', '2.1');
    data.provisions.eligibilityRequirements = singleAnswer('Age 21; 1 yr service', 'Restated Plan Document', '2.2');
    data.provisions.participationDate = singleAnswer('1st day of month after eligibility', 'Restated Plan Document', '2.3');
    R5.normalizeProvisions(data);
    check('(a) planAnniversary "January 1" lands at D4, not D1',
      data.provisions.planAnniversary[3].value === 'January 1' &&
      data.provisions.planAnniversary[0].status === 'missing' &&
      data.provisions.planAnniversary[1].status === 'missing' &&
      data.provisions.planAnniversary[2].status === 'missing',
      JSON.stringify(data.provisions.planAnniversary.map((x) => x.status + ':' + x.value)));
    check('(a) groupsCovered / eligibilityRequirements / participationDate land at D4',
      data.provisions.groupsCovered[3].value === 'Hourly employees; excl. union' &&
      data.provisions.eligibilityRequirements[3].value === 'Age 21; 1 yr service' &&
      data.provisions.participationDate[3].value === '1st day of month after eligibility');
    check('(a) the D4 placement is noted in the audit trail',
      (data.provisions.planAnniversary[3].audit || []).join(' ').includes('placed at D4 by citation "Restated Plan Document"'),
      JSON.stringify(data.provisions.planAnniversary[3].audit));

    /* ---- (b) the D4 citation survives the contribution builder ---- */
    const log = C.publishR5Findings({
      data, decisions: {}, sameMarks: {},
      productVersion: '0.11.4-rc.1', publishedBy: 'system', producedAt: '2026-11-19T00:00:00.000Z',
    });
    const slug = C.slugForDocument(RESTATED);
    const f = log.findings.find((x) => x.findingId === 'r5:planAnniversary:' + slug);
    check('(b) D4 planAnniversary finding is a fact "January 1"',
      !!f && f.claimType === 'fact' && f.valueAndUnits.value === 'January 1',
      f ? f.claimType + ':' + f.valueAndUnits.value : 'finding missing');
    check('(b) D4 finding carries an evidence ref, no dropped-citation exception',
      !!f && f.evidenceRefs.length === 1 && f.missingEvidenceException === null,
      f ? 'refs=' + f.evidenceRefs.length + ' exception=' + f.missingEvidenceException : 'finding missing');
    check('(b) no dropped-evidence warning for the D4 finding',
      !!f && !log.warnings.some((w) => w.warningId === 'dropped-evidence:' + f.findingId));
    const ref = f && log.evidenceRefs.find((r) => r.evidenceId === f.evidenceRefs[0]);
    check('(b) D4 ref is a passage ref with the restated column number',
      !!ref && ref.location.kind === 'document-section' && ref.imageViewerDocumentNumber === 'SYN-DOC-004',
      ref ? ref.location.kind + '/' + ref.imageViewerDocumentNumber : 'ref missing');
    const g = log.findings.find((x) => x.findingId === 'r5:groupsCovered:' + slug);
    check('(b) D4 groupsCovered finding is a fact with its value',
      !!g && g.claimType === 'fact' && g.valueAndUnits.value === 'Hourly employees; excl. union');

    /* ---- (c) ambiguous short name: D1, never guessed ---- */
    const amb = demoWithFaColumns();
    amb.documentColumns[2].documentName = RESTATED_2005;
    amb.provisions.planAnniversary = singleAnswer('January 1', 'Restated Plan Document', '1.2');
    R5.normalizeProvisions(amb);
    check('(c) ambiguous citation falls back to D1 without guessing',
      amb.provisions.planAnniversary[0].value === 'January 1' &&
      amb.provisions.planAnniversary[3].status === 'missing',
      JSON.stringify(amb.provisions.planAnniversary.map((x) => x.status + ':' + x.value)));
    check('(c) the ambiguity is in the audit trail',
      (amb.provisions.planAnniversary[0].audit || []).join(' ').includes('matches 2 document columns'),
      JSON.stringify(amb.provisions.planAnniversary[0].audit));

    /* ---- (d) no citation keeps D1 ---- */
    const nocit = demoWithFaColumns();
    nocit.provisions.planAnniversary = singleAnswer('January 1', null);
    R5.normalizeProvisions(nocit);
    check('(d) no citation keeps the D1 placement',
      nocit.provisions.planAnniversary[0].value === 'January 1' &&
      nocit.provisions.planAnniversary[3].status === 'missing');
    check('(d) no citation adds no audit note',
      (nocit.provisions.planAnniversary[0].audit || []).length === 0);

    /* ---- (e) citation naming no column keeps D1, noted ---- */
    const unknown = demoWithFaColumns();
    unknown.provisions.planAnniversary = singleAnswer('January 1', 'A plan that was never loaded', '1.2');
    R5.normalizeProvisions(unknown);
    check('(e) unknown citation keeps the D1 placement',
      unknown.provisions.planAnniversary[0].value === 'January 1' &&
      unknown.provisions.planAnniversary[3].status === 'missing');
    check('(e) the unknown citation is noted in the audit trail',
      (unknown.provisions.planAnniversary[0].audit || []).join(' ').includes('names no reviewed document column'),
      JSON.stringify(unknown.provisions.planAnniversary[0].audit));

    /* ---- (f) HTML citationCode resolves the short name ---- */
    const cols = faColumns();
    check('(f) citationCode renders the short name as D4',
      R5.citationCode({ document: 'Restated Plan Document', section: '1.2', page: 2 }, cols) === 'D4 §1.2 p2',
      R5.citationCode({ document: 'Restated Plan Document', section: '1.2', page: 2 }, cols));
    check('(f) citationCode keeps the full name for an ambiguous short name',
      R5.citationCode({ document: 'Restated Plan Document', section: '1.2', page: 2 }, [
        { documentName: RESTATED_2005 }, { documentName: RESTATED },
      ]) === 'Restated Plan Document §1.2 p2');
    check('(f) citationCode still renders an exact name as D1',
      R5.citationCode({ document: ORIGINAL, section: '1.1', page: 1 }, cols) === 'D1 §1.1 p1');

    /* ---- (g) array-form provisions pass through untouched ---- */
    const arr = demoWithFaColumns();
    const before = JSON.parse(JSON.stringify(arr.provisions.planAnniversary));
    R5.normalizeProvisions(arr);
    check('(g) array-form provisions keep their values and order',
      arr.provisions.planAnniversary.length === 4 &&
      JSON.stringify(arr.provisions.planAnniversary.slice(0, 3)) === JSON.stringify(before) &&
      arr.provisions.planAnniversary[0].value === 'Jan 1' &&
      arr.provisions.planAnniversary[3].status === 'missing');

    /* ---- (h) v0.11.3 R5-03: ambiguous DOCUMENT-LEVEL citation (section null) ---- */
    const ambDoc = demoWithFaColumns();
    ambDoc.documentColumns[2].documentName = RESTATED_2005;
    ambDoc.provisions.planAnniversary = {
      status: 'present', value: 'January 1',
      citation: { document: 'Restated Plan Document', section: null, page: null, imageViewerDocumentNumber: null },
      note: null, audit: [],
    };
    R5.normalizeProvisions(ambDoc);
    check('(h) ambiguous document-level citation still falls back to D1',
      ambDoc.provisions.planAnniversary[0].value === 'January 1' &&
      ambDoc.provisions.planAnniversary[3].status === 'missing',
      JSON.stringify(ambDoc.provisions.planAnniversary.map((x) => x.status + ':' + x.value)));
    const logH = C.publishR5Findings({
      data: ambDoc, decisions: {}, sameMarks: {},
      productVersion: '0.11.4-rc.1', publishedBy: 'system', producedAt: '2026-11-19T00:00:00.000Z',
    });
    const slugH = C.slugForDocument(ORIGINAL);
    const fH = logH.findings.find((x) => x.findingId === 'r5:planAnniversary:' + slugH);
    check('(h) D1 finding has NO evidence ref for the ambiguous document-level citation',
      !!fH && fH.evidenceRefs.length === 0,
      fH ? 'refs=' + fH.evidenceRefs.length : 'finding missing');
    check('(h) D1 finding carries the ambiguous-citation exception',
      !!fH && (fH.missingEvidenceException || '').indexOf('matches more than one reviewed document column') >= 0,
      fH ? String(fH.missingEvidenceException) : 'finding missing');
    check('(h) the ambiguous-citation blocking warning is present',
      !!fH && logH.warnings.some((w) => w.warningId === 'ambiguous-citation:' + fH.findingId && w.severity === 'blocking'));
    check('(h) a blocking missing-evidence issue is open for the D1 finding',
      !!fH && logH.openIssues.some((i) => i.issueId === 'missing-evidence:' + fH.findingId && i.severity === 'blocking'));
  } catch (err) {
    failed++;
    console.log('FAIL  harness error :: ' + (err && err.stack ? err.stack : String(err)));
  }
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
