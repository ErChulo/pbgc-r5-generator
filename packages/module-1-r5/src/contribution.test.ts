// Tests for the R5 WorkProductContribution export (contribution.js) —
// R5 Generator v0.8.0, per docs/CONTRIBUTION_DESIGN.md §14.1. Payloads
// here are INVENTED (Riverbend demo, synthetic) — no real case data.
// The AMB suite has 73 tests in 12 groups; the R5 suite mirrors,
// adapts, or omits each group as the design's §14.1 table directs, and
// the omitted rows are named in comments below with the stated reason.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as ContributionModule from './contribution.js';
import {
  R5_CONTRIBUTION_PROTOCOL_VERSION, R5_PRODUCT_ID, R5_PRODUCT_VERSION,
  R1_TOPIC_KEYS, R5_PROVISION_FIELDS, R5_PROVISION_LABELS, R5_FIELD_TOPICS,
  R5_OPEN_FIELDS, R5_HEADER_SOURCES, CONTRIBUTION_JSON_SCHEMAS, IMAGE_VIEWER_NUMBER_PENDING,
  slugForDocument, findingIdForPair, findingIdForDocument, findingIdForDate,
  evidenceIdForPair, evidenceIdForRates, evidenceIdForHeader, contributionFilename,
  citationMatchesColumnName, findCitationColumnMatches, resolveCitationColumn,
  resolveImageViewerNumber, headerSourceFor, resolveHeaderSourceKind,
  buildEvidenceRefForAnswer, buildEvidenceRefForAnswerDocument,
  buildEvidenceRefForHeader, buildEvidenceRefForDocument, buildEvidenceRefForRates,
  citationPageNumber, renderCitation, missingImageViewerIssue,
  appendMissingImageViewerIssue, citeEvidence, dedupeCitations, renderCitations,
  createEmptyLog, isEmptyLog, reviewStateForPair,
  publishR5Findings, assembleR5Contribution, isStaleR5Contribution,
  canonicalContributionInput, computeSourceSnapshotId, validateR5Contribution,
} from './contribution.js';
import { DEMO_R5_JSON } from './demo';
import { PROVISION_FIELDS, rateProvenanceFor } from './types';
import { bulkApproveAll, remainingPairs } from './review';
import { PROVISION_ROWS } from './provisionRows';
import { formatPhaseIn } from './templateFill.js';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const PRODUCED_AT = '2026-11-14T00:00:00.000Z';
const SNAPSHOT = 'sha256:' + '0'.repeat(64);

const D1_SLUG = 'riverbend-manufacturing-pension-plan-full-plan-document';
const D2_SLUG = 'amendment-no-1-freeze-of-benefit-accruals';
const D3_SLUG = 'restatement-of-the-riverbend-manufacturing-pension-plan';

function demoData() {
  return JSON.parse(JSON.stringify(DEMO_R5_JSON));
}
function allApproved(data) {
  return bulkApproveAll(PROVISION_FIELDS, data.provisions, {});
}
function publish(data, decisions, extra) {
  return publishR5Findings({
    data, decisions: decisions || {}, sameMarks: {},
    productVersion: '0.11.4-rc.4', publishedBy: 'system', producedAt: PRODUCED_AT,
    ...(extra || {}),
  });
}
function assemble(log, extra) {
  return assembleR5Contribution({
    caseId: '98765400', productVersion: '0.11.4-rc.4', producedAt: PRODUCED_AT,
    publishedBy: 'system', sourceSnapshotId: SNAPSHOT, log, ...(extra || {}),
  });
}
function findingById(log, id) {
  return log.findings.find((f) => f.findingId === id);
}
function answer(data, field, docIndex) {
  return data.provisions[field][docIndex];
}

describe('protocol version and product identity', () => {
  it('protocol version is "0.1.0" and equals the AMB value', () => {
    expect(R5_CONTRIBUTION_PROTOCOL_VERSION).toBe('0.1.0');
    // R3 (v0.11.4): the AMB repo lives outside this repo. R5_AMB_REPO
    // names its root; without it the sibling checkout is tried, and
    // without that the cross-check skips with a printed reason — it
    // never fails a clean clone. A set variable that points nowhere
    // is a hard fail: a set variable claims the repo is there.
    const ambRepo = process.env.R5_AMB_REPO;
    const ambPath = ambRepo
      ? path.join(ambRepo, 'src', 'contribution.ts')
      : path.join(HERE, '..', '..', '..', '..', 'pbgc-pa-amb-analysis', 'src', 'contribution.ts');
    if (!existsSync(ambPath)) {
      if (ambRepo) throw new Error(`R5_AMB_REPO is set but ${ambPath} is missing.`);
      console.log(`SKIP: AMB protocol cross-check — no AMB repo at ${ambPath} (set R5_AMB_REPO to check it).`);
      return;
    }
    const amb = readFileSync(ambPath, 'utf-8');
    const m = /CONTRIBUTION_PROTOCOL_VERSION = "([^"]+)"/.exec(amb);
    expect(m && m[1]).toBe('0.1.0');
    expect(R5_CONTRIBUTION_PROTOCOL_VERSION).toBe(m && m[1]);
  });
  it('product id is "R5" and product version is "0.11.4-rc.4"', () => {
    expect(R5_PRODUCT_ID).toBe('R5');
    expect(R5_PRODUCT_VERSION).toBe('0.11.4-rc.4');
  });
  it('the 29 R1 topic keys are the AMB set, in AMB order', () => {
    expect(R1_TOPIC_KEYS).toHaveLength(29);
    expect(R1_TOPIC_KEYS[0]).toBe('relevant_dates');
    expect(R1_TOPIC_KEYS[28]).toBe('valuation_rates');
    expect(R1_TOPIC_KEYS).toContain('allocation_4022c');
    expect(R1_TOPIC_KEYS).toContain('data_issues');
  });
  it('JSON Schemas list the required fields for every record type', () => {
    expect(CONTRIBUTION_JSON_SCHEMAS.WorkProductContribution.required).toEqual([
      'productId', 'productVersion', 'caseId', 'producedAt', 'publishedBy',
      'sourceSnapshotId', 'status', 'findings', 'fragments', 'citations',
      'warnings', 'requiredFollowups', 'downstreamDependencies',
    ]);
    expect(CONTRIBUTION_JSON_SCHEMAS.Finding.required).toContain('findingId');
    expect(CONTRIBUTION_JSON_SCHEMAS.Finding.required).toContain('reviewState');
    expect(CONTRIBUTION_JSON_SCHEMAS.EvidenceRef.required).toContain('imageViewerDocumentNumber');
    expect(CONTRIBUTION_JSON_SCHEMAS.NarrativeFragment.required).toContain('fragmentId');
    expect(CONTRIBUTION_JSON_SCHEMAS.EvidenceRef.$id).toBe('https://pbgc-caseworkbench/contribution/evidence-ref.json');
  });
  it('an uncited finding without an explicit exception is never published', () => {
    const log = publish(demoData(), allApproved(demoData()));
    for (const f of log.findings) {
      expect(f.evidenceRefs.length > 0 || f.missingEvidenceException !== null).toBe(true);
    }
  });
  it('reviewState lifecycle: draft -> reviewed; rejected -> disputed, never approved', () => {
    expect(reviewStateForPair({ status: 'present' }, undefined)).toBe('draft');
    expect(reviewStateForPair({ status: 'present' }, 'pending')).toBe('draft');
    expect(reviewStateForPair({ status: 'present' }, 'approved')).toBe('reviewed');
    expect(reviewStateForPair({ status: 'present' }, 'rejected')).toBe('disputed');
    expect(reviewStateForPair({ status: 'notApplicable' }, undefined)).toBe('reviewed');
  });
  it('every R5 finding carries supersedes: null', () => {
    const log = publish(demoData(), allApproved(demoData()));
    for (const f of log.findings) expect(f.supersedes).toBeNull();
  });
  it('fragments are [] in both the log and the package (§7.1)', () => {
    const log = publish(demoData(), allApproved(demoData()));
    expect(log.fragments).toEqual([]);
    expect(assemble(log).fragments).toEqual([]);
  });
});

describe('mergeLogs: omitted, determinism instead', () => {
  // AMB group "mergeLogs: monoid laws (12)": OMIT. No merge in R5; the
  // ledger's job. Replaced with the two tests below (design §14.1).
  it('the R5 module exports no mergeLogs function', () => {
    expect((ContributionModule as unknown as Record<string, unknown>).mergeLogs).toBeUndefined();
  });
  it('publishR5Findings is deterministic across two calls', () => {
    const data = demoData();
    const decisions = allApproved(data);
    const a = publish(data, decisions);
    const b = publish(data, decisions);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe('slugs and finding ids', () => {
  it('punctuation and case collapse to single dashes', () => {
    expect(slugForDocument('Amendment No. 1 — Freeze of Benefit Accruals')).toBe('amendment-no-1-freeze-of-benefit-accruals');
    expect(slugForDocument('  Plan (Restated)  ')).toBe('plan-restated');
    expect(slugForDocument('A--B___C')).toBe('a-b-c');
  });
  it('an empty or punctuation-only name becomes "unnamed-document"', () => {
    expect(slugForDocument('')).toBe('unnamed-document');
    expect(slugForDocument('---')).toBe('unnamed-document');
    expect(slugForDocument(null)).toBe('unnamed-document');
  });
  it('duplicate slugs get -d2 suffixes plus a blocking warning', () => {
    const data = demoData();
    data.documentColumns[1].documentName = data.documentColumns[0].documentName;
    data.provisions.accrualFactor[1].citation.document = data.documentColumns[0].documentName;
    const log = publish(data, allApproved(data));
    const dups = log.findings.filter((f) => f.findingId === 'r5:accrualFactor:' + D1_SLUG + '-d2');
    expect(dups).toHaveLength(1);
    const w = log.warnings.find((x) => x.warningId === 'duplicate-document-slug:' + D1_SLUG);
    expect(w).toBeDefined();
    expect(w.severity).toBe('blocking');
    expect(w.message).toContain(data.documentColumns[0].documentName);
  });
  it('finding IDs never change when documentColumns are reordered', () => {
    const a = demoData();
    const b = demoData();
    b.documentColumns = [b.documentColumns[2], b.documentColumns[0], b.documentColumns[1]];
    for (const f of Object.keys(b.provisions)) {
      b.provisions[f] = [b.provisions[f][2], b.provisions[f][0], b.provisions[f][1]];
    }
    const idsA = publish(a, allApproved(a)).findings.map((f) => f.findingId).sort();
    const idsB = publish(b, allApproved(b)).findings.map((f) => f.findingId).sort();
    expect(idsB).toEqual(idsA);
  });
  it('id helpers build the §4.1 shapes', () => {
    expect(findingIdForPair('accrualFactor', D1_SLUG)).toBe('r5:accrualFactor:' + D1_SLUG);
    expect(findingIdForDocument(D1_SLUG)).toBe('r5:document:' + D1_SLUG);
    expect(findingIdForDate('nodDate')).toBe('r5:date:nodDate');
    expect(evidenceIdForPair('accrualFactor', D1_SLUG)).toBe('r5-ev:accrualFactor:' + D1_SLUG);
    expect(evidenceIdForRates('lump-sum')).toBe('r5-ev:rates:lump-sum');
    expect(evidenceIdForRates('sparr')).toBe('r5-ev:rates:sparr');
    expect(contributionFilename('98765400')).toBe('98765400R5.contribution.json');
    expect(contributionFilename('00123')).toBe('00123R5.contribution.json');
  });
});

describe('citation builder (AMB, adapted to document-section refs)', () => {
  function ref(number, page) {
    return {
      evidenceId: 'r5-ev:test:' + D1_SLUG,
      documentId: 'Test Plan',
      location: { kind: 'document-section', fileName: 'Test Plan', section: '1.1', page: page ?? null },
      acquisition: 'imported',
      derivation: null,
      sourceFileHash: null,
      sourceKind: 'plan document',
      title: 'Test Plan',
      versionOrDate: null,
      imageViewerDocumentNumber: number,
      originalExcerpt: null,
      accessStatus: 'verified',
      workProductRef: null,
    };
  }
  it('confirmed format "Image Viewer Document #123"', () => {
    expect(renderCitation(ref('123', null))).toBe('Image Viewer Document #123');
  });
  it('", page 5" when a page is actually recorded', () => {
    expect(renderCitation(ref('123', 5))).toBe('Image Viewer Document #123, page 5');
    expect(citationPageNumber(ref('123', 5))).toBe(5);
  });
  it('no page for spreadsheet-cell locations', () => {
    const cell = ref('123', null);
    cell.location = { kind: 'spreadsheet-cell', fileName: 'x.xlsx', sheet: 'Outputs', row: 3, cell: 'B3', columnHeader: null };
    expect(citationPageNumber(cell)).toBeNull();
    expect(renderCitation(cell)).toBe('Image Viewer Document #123');
  });
  it('unknown number renders as pending plus a blocking issue', () => {
    expect(renderCitation(ref(null, null))).toBe(IMAGE_VIEWER_NUMBER_PENDING);
    expect(missingImageViewerIssue(ref(null, null)).issueId).toBe('missing-image-viewer-number:r5-ev:test:' + D1_SLUG);
    const log = appendMissingImageViewerIssue(createEmptyLog(), ref(null, null));
    expect(log.openIssues).toHaveLength(1);
    expect(log.openIssues[0].issueId).toBe('missing-image-viewer-number:r5-ev:test:' + D1_SLUG);
    expect(log.openIssues[0].severity).toBe('blocking');
    expect(log.openIssues[0].status).toBe('open');
  });
  it('empty-string number is treated as unknown', () => {
    expect(renderCitation(ref('', null))).toBe(IMAGE_VIEWER_NUMBER_PENDING);
    const log = appendMissingImageViewerIssue(createEmptyLog(), ref('', null));
    expect(log.openIssues).toHaveLength(1);
  });
  it('a material citation records the issue; a non-material one does not', () => {
    // All R5 findings are material, so the material path is the live
    // one; the non-material branch is the AMB no-op, kept for shape.
    const withIssue = appendMissingImageViewerIssue(createEmptyLog(), ref(null, null), { material: true });
    expect(withIssue.openIssues).toHaveLength(1);
    const without = appendMissingImageViewerIssue(createEmptyLog(), ref(null, null), { material: false });
    expect(without.openIssues).toHaveLength(0);
  });
  it('no-op when the number is known, and never duplicates the issue', () => {
    const known = appendMissingImageViewerIssue(createEmptyLog(), ref('123', null));
    expect(known.openIssues).toHaveLength(0);
    let log = appendMissingImageViewerIssue(createEmptyLog(), ref(null, null));
    log = appendMissingImageViewerIssue(log, ref(null, null));
    expect(log.openIssues).toHaveLength(1);
  });
  it('citeEvidence returns the citation and the extended log', () => {
    const { citation, log } = citeEvidence(createEmptyLog(), ref(null, null));
    expect(citation).toBe(IMAGE_VIEWER_NUMBER_PENDING);
    expect(log.openIssues).toHaveLength(1);
  });
  it('no invented numbers: a null number stays null on the ref', () => {
    const data = demoData();
    data.documentColumns[0].imageViewerDocumentNumbers = [];
    const built = buildEvidenceRefForAnswer('accrualFactor', D1_SLUG, answer(data, 'accrualFactor', 0), data.documentColumns[0], '0.8.0');
    expect(built.imageViewerDocumentNumber).toBeNull();
    expect(renderCitation(built)).toBe(IMAGE_VIEWER_NUMBER_PENDING);
  });
  it('leading zero preserved ("#007")', () => {
    expect(renderCitation(ref('007', null))).toBe('Image Viewer Document #007');
  });
  it('dedupe collapses identical refs but preserves distinct sections', () => {
    const a = ref('123', null);
    const b = ref('123', null);
    b.evidenceId = 'r5-ev:other:' + D1_SLUG;
    const c = ref('123', null);
    c.location = { kind: 'document-section', fileName: 'Test Plan', section: '2.1', page: null };
    expect(dedupeCitations([a, b])).toHaveLength(1);
    expect(dedupeCitations([a, c])).toHaveLength(2);
    expect(renderCitations([a, b, c])).toEqual(['Image Viewer Document #123', 'Image Viewer Document #123']);
  });
});

describe('reviewStateForPair matrix (§7.3)', () => {
  it('approved -> reviewed; rejected -> disputed', () => {
    expect(reviewStateForPair({ status: 'present' }, 'approved')).toBe('reviewed');
    expect(reviewStateForPair({ status: 'missing' }, 'approved')).toBe('reviewed');
    expect(reviewStateForPair({ status: 'present' }, 'rejected')).toBe('disputed');
  });
  it('pending / absent with any other status -> draft', () => {
    expect(reviewStateForPair({ status: 'present' }, 'pending')).toBe('draft');
    expect(reviewStateForPair({ status: 'missing' }, undefined)).toBe('draft');
    expect(reviewStateForPair({ status: 'ambiguous' }, undefined)).toBe('draft');
  });
  it('N/A with no decision -> reviewed (needs no decision)', () => {
    expect(reviewStateForPair({ status: 'notApplicable' }, undefined)).toBe('reviewed');
    expect(reviewStateForPair({ status: 'notApplicable' }, 'pending')).toBe('reviewed');
    expect(reviewStateForPair({ status: 'notApplicable' }, 'rejected')).toBe('disputed');
  });
});

describe('Image Viewer number resolution (§6.2)', () => {
  it('answer number wins over the column', () => {
    const data = demoData();
    const ans = answer(data, 'accrualFactor', 0);
    ans.citation = { ...ans.citation, imageViewerDocumentNumber: '999' };
    expect(resolveImageViewerNumber(ans, data.documentColumns[0])).toEqual({ number: '999', reason: 'answer' });
  });
  it('a single column number is used', () => {
    const data = demoData();
    expect(resolveImageViewerNumber(answer(data, 'accrualFactor', 0), data.documentColumns[0]))
      .toEqual({ number: 'SYN-DOC-001', reason: 'column-single' });
  });
  it('zero numbers -> pending plus a blocking issue', () => {
    const data = demoData();
    data.documentColumns[0].imageViewerDocumentNumbers = [];
    const log = publish(data, allApproved(data));
    const f = findingById(log, 'r5:accrualFactor:' + D1_SLUG);
    expect(f.evidenceRefs).toHaveLength(1);
    const issue = log.openIssues.find((i) => i.issueId === 'missing-image-viewer-number:' + f.evidenceRefs[0]);
    expect(issue).toBeDefined();
    expect(issue.severity).toBe('blocking');
  });
  it('multiple numbers -> pending plus a blocking "other" issue, and no number is picked', () => {
    const data = demoData();
    data.documentColumns[0].imageViewerDocumentNumbers = ['SYN-DOC-001', 'SYN-DOC-099'];
    const log = publish(data, allApproved(data));
    const f = findingById(log, 'r5:accrualFactor:' + D1_SLUG);
    const ref = log.evidenceRefs.find((r) => r.evidenceId === f.evidenceRefs[0]);
    expect(ref.imageViewerDocumentNumber).toBeNull();
    expect(renderCitation(ref)).toBe(IMAGE_VIEWER_NUMBER_PENDING);
    const issue = log.openIssues.find((i) => i.issueId === 'multiple-image-viewer-numbers:' + ref.evidenceId);
    expect(issue).toBeDefined();
    expect(issue.kind).toBe('other');
    expect(issue.severity).toBe('blocking');
    expect(issue.message).toContain('SYN-DOC-001');
    expect(issue.message).toContain('SYN-DOC-099');
    expect(issue.message).toContain('never pick one');
    // No missing-number issue alongside it: the numbers exist, they disagree.
    expect(log.openIssues.some((i) => i.issueId === 'missing-image-viewer-number:' + ref.evidenceId)).toBe(false);
  });
});

describe('publishR5Findings: provision findings', () => {
  it('one finding per (field, document) pair: 61 x 3 = 183 in the demo', () => {
    const log = publish(demoData(), allApproved(demoData()));
    const pairs = log.findings.filter((f) => /^r5:[a-z][a-zA-Z]*:/.test(f.findingId) && !f.findingId.startsWith('r5:document:') && !f.findingId.startsWith('r5:date:') && !f.findingId.startsWith('r5:header:') && !f.findingId.startsWith('r5:rates:'));
    expect(pairs).toHaveLength(183);
    expect(new Set(log.findings.map((f) => f.findingId)).size).toBe(log.findings.length);
  });
  it('each present finding with a citable answer carries its EvidenceRef and no exception', () => {
    const log = publish(demoData(), allApproved(demoData()));
    const f = findingById(log, 'r5:accrualFactor:' + D1_SLUG);
    expect(f.claimType).toBe('fact');
    expect(f.valueAndUnits).toEqual({ value: '1.5% per yr benefit svc', units: null, basis: 'per Riverbend Manufacturing Pension Plan (full plan document)' });
    expect(f.findingStatement).toBe('   a. Accrual Factor: per Riverbend Manufacturing Pension Plan (full plan document): 1.5% per yr benefit svc.');
    expect(f.evidenceRefs).toEqual(['r5-ev:accrualFactor:' + D1_SLUG]);
    expect(f.missingEvidenceException).toBeNull();
    expect(f.effectivePeriod).toEqual({ start: '2011-01-01', end: null });
    expect(f.rationale).toBe('R5 review pair accrualFactor:0, decision approved. Cited D1 §5.1. Audit: D1 §5.1 p9. ');
    expect(f.reviewState).toBe('reviewed');
    expect(f.intendedR1Topics).toEqual(['benefit_formula']);
    expect(f.caseId).toBe('98765400');
    expect(f.originatingWorkProduct).toBe('R5');
    expect(f.originatingVersion).toBe('0.11.4-rc.4');
    expect(f.subjectScope).toBe('plan');
    expect(f.subjectIds).toEqual([]);
    expect(f.materiality).toEqual({ material: true, rule: null });
    const ref = log.evidenceRefs.find((r) => r.evidenceId === f.evidenceRefs[0]);
    expect(ref.documentId).toBe('Riverbend Manufacturing Pension Plan (full plan document)');
    expect(ref.location).toEqual({ kind: 'document-section', fileName: 'Riverbend Manufacturing Pension Plan (full plan document)', section: '5.1', page: 9 });
    expect(ref.imageViewerDocumentNumber).toBe('SYN-DOC-001');
    expect(ref.accessStatus).toBe('verified');
    expect(ref.workProductRef).toEqual({ productId: 'R5', productVersion: '0.11.4-rc.4', locationInProduct: "Plan Summary provisions table, row '   a. Accrual Factor:'" });
  });
  it('a pending pair publishes as draft; an approved pair as reviewed', () => {
    const data = demoData();
    const decisions = { 'accrualFactor:0': 'approved' };
    const log = publish(data, decisions);
    expect(findingById(log, 'r5:accrualFactor:' + D1_SLUG).reviewState).toBe('reviewed');
    expect(findingById(log, 'r5:accrualFactor:' + D2_SLUG).reviewState).toBe('draft');
  });
  it('placement topics follow the §8.1 table (spot checks)', () => {
    const log = publish(demoData(), allApproved(demoData()));
    expect(findingById(log, 'r5:adoptionDate:' + D1_SLUG).intendedR1Topics).toEqual(['plan_documents']);
    expect(findingById(log, 'r5:normalRetirementAgeService:' + D1_SLUG).intendedR1Topics).toEqual(['retirement_rules']);
    expect(findingById(log, 'r5:consensualLumpSum:' + D1_SLUG).intendedR1Topics).toEqual(['retirement_rules']);
    expect(findingById(log, 'r5:disabilityBenefit:' + D1_SLUG).intendedR1Topics).toEqual(['benefit_formula']);
    expect(findingById(log, 'r5:topHeavyVesting:' + D1_SLUG).intendedR1Topics).toEqual(['vesting']);
    expect(findingById(log, 'r5:preRetirementDeathBenefit:' + D1_SLUG).intendedR1Topics).toEqual(['preretirement_death']);
    expect(findingById(log, 'r5:normalSingleForm:' + D1_SLUG).intendedR1Topics).toEqual(['annuity_forms']);
    expect(findingById(log, 'r5:postRetirementDeathBenefit:' + D1_SLUG).intendedR1Topics).toEqual(['additional_comments']);
    expect(findingById(log, 'r5:majorityOwners:' + D1_SLUG).intendedR1Topics).toEqual(['ownership_limit']);
    expect(findingById(log, 'r5:oneYearBreakInService:' + D1_SLUG).intendedR1Topics).toEqual(['vesting']);
  });
  it('open fields get [] plus a non-blocking unplaced issue', () => {
    const log = publish(demoData(), allApproved(demoData()));
    for (const field of R5_OPEN_FIELDS) {
      const f = findingById(log, 'r5:' + field + ':' + D1_SLUG);
      expect(f.intendedR1Topics).toEqual([]);
      const issue = log.openIssues.find((i) => i.issueId === 'unplaced:r5:' + field + ':' + D1_SLUG);
      expect(issue).toBeDefined();
      expect(issue.kind).toBe('unplaced');
      expect(issue.severity).toBe('non-blocking');
      expect(issue.status).toBe('open');
    }
  });
  it('additionalProvisions with a freeze value also targets interpretations', () => {
    const log = publish(demoData(), allApproved(demoData()));
    // D1 "No COLA": plan_documents only. D2/D3 "Accruals frozen ...": both.
    expect(findingById(log, 'r5:additionalProvisions:' + D1_SLUG).intendedR1Topics).toEqual(['plan_documents']);
    expect(findingById(log, 'r5:additionalProvisions:' + D2_SLUG).intendedR1Topics).toEqual(['plan_documents', 'interpretations']);
    expect(findingById(log, 'r5:additionalProvisions:' + D3_SLUG).intendedR1Topics).toEqual(['plan_documents', 'interpretations']);
  });
  it('flex-import answers (document, no section) naming no reviewed column are dropped, never cited as verified (v0.7.1 + v0.11.3 R5-03)', () => {
    const data = demoData();
    answer(data, 'accrualFactor', 0).citation = { document: 'Pasted text', page: null, section: null, imageViewerDocumentNumber: null };
    const log = publish(data, allApproved(data));
    const f = findingById(log, 'r5:accrualFactor:' + D1_SLUG);
    // "Pasted text" is not one of the reviewed document columns: the
    // document-level citation is dropped with the same warning and
    // blocking issue as a passage citation naming no column — never
    // cited as verified evidence with sourceKind "other" (v0.11.2
    // behaviour, removed by R5-03). No section is invented anywhere.
    expect(f.evidenceRefs).toEqual([]);
    expect(f.missingEvidenceException).toContain('not one of the reviewed document columns');
    expect(f.rationale).toContain('No passage citation recorded. ');
    const w = log.warnings.find((x) => x.warningId === 'dropped-evidence:' + f.findingId);
    expect(w).toBeDefined();
    expect(w.severity).toBe('blocking');
    expect(log.openIssues.some((i) => i.issueId === 'missing-evidence:' + f.findingId && i.severity === 'blocking')).toBe(true);
  });
  it('a present answer with no citation at all takes the exception path, never an invented ref', () => {
    const data = demoData();
    answer(data, 'accrualFactor', 0).citation = null;
    const log = publish(data, allApproved(data));
    const f = findingById(log, 'r5:accrualFactor:' + D1_SLUG);
    expect(f.evidenceRefs).toEqual([]);
    expect(f.missingEvidenceException).toBe('No citation is recorded for    a. Accrual Factor: in Riverbend Manufacturing Pension Plan (full plan document); no source document is recorded for this answer.');
    expect(f.rationale).toContain('No passage citation recorded. ');
  });
});

describe('publishR5Findings: unresolved flagging', () => {
  it('each missing finding is an exception with data_issues and a blocking issue', () => {
    const data = demoData();
    answer(data, 'accrualFactor', 1).status = 'missing';
    answer(data, 'accrualFactor', 1).value = null;
    const log = publish(data, allApproved(data));
    const f = findingById(log, 'r5:accrualFactor:' + D2_SLUG);
    expect(f.claimType).toBe('exception');
    expect(f.valueAndUnits.value).toBe('missing');
    expect(f.findingStatement).toBe('   a. Accrual Factor: per Amendment No. 1 — Freeze of Benefit Accruals: no provision found — nothing recorded.');
    expect(f.missingEvidenceException).toBe('No passage states this provision in Amendment No. 1 — Freeze of Benefit Accruals; nothing was found and nothing was recorded. The value is missing, never guessed.');
    expect(f.intendedR1Topics).toEqual(['benefit_formula', 'data_issues']);
    const issue = log.openIssues.find((i) => i.issueId === 'missing-evidence:' + f.findingId);
    expect(issue).toBeDefined();
    expect(issue.severity).toBe('blocking');
  });
  it('each ambiguous finding is an interpretation with data_issues + interpretations', () => {
    const log = publish(demoData(), allApproved(demoData()));
    const f = findingById(log, 'r5:earlyRetirementAdjustment:' + D1_SLUG);
    expect(f.claimType).toBe('interpretation');
    expect(f.valueAndUnits.value).toBe('1/3%/mo before 62, or 5%/yr');
    expect(f.findingStatement).toContain('— AMBIGUOUS: §8.1: 1/3%/mo vs 5%/yr — disagree; R1 Interpretations of Note.');
    expect(f.intendedR1Topics).toEqual(['retirement_rules', 'data_issues', 'interpretations']);
    expect(f.evidenceRefs).toEqual(['r5-ev:earlyRetirementAdjustment:' + D1_SLUG]);
    expect(f.missingEvidenceException).toBeNull();
  });
  it('an ambiguous finding with no note says so', () => {
    const data = demoData();
    answer(data, 'earlyRetirementAdjustment', 0).note = null;
    const log = publish(data, allApproved(data));
    const f = findingById(log, 'r5:earlyRetirementAdjustment:' + D1_SLUG);
    expect(f.findingStatement).toContain('— AMBIGUOUS: no note recorded.');
  });
  it('each notApplicable finding is a fact with value "N/A" and the negative-finding exception', () => {
    const log = publish(demoData(), allApproved(demoData()));
    const f = findingById(log, 'r5:piaOffset:' + D1_SLUG);
    expect(f.claimType).toBe('fact');
    expect(f.valueAndUnits.value).toBe('N/A');
    expect(f.findingStatement).toBe('   f. Primary Insurance Amount (PIA) Offset: per Riverbend Manufacturing Pension Plan (full plan document): not applicable to this plan.');
    expect(f.missingEvidenceException).toBe('No provision states this item; the document was consulted and the item is not applicable to this plan. A negative finding is not citable to a passage.');
    expect(f.reviewState).toBe('reviewed');
    // No open issue for a negative finding.
    expect(log.openIssues.some((i) => i.relatedFindingIds.includes(f.findingId) && i.kind === 'missing-evidence')).toBe(false);
  });
});

describe('publishR5Findings: dropped evidence', () => {
  it('a citation naming a document not in documentColumns is dropped, never cited', () => {
    const data = demoData();
    answer(data, 'accrualFactor', 0).citation.document = 'A plan that was never loaded';
    const log = publish(data, allApproved(data));
    const f = findingById(log, 'r5:accrualFactor:' + D1_SLUG);
    expect(f.evidenceRefs).toEqual([]);
    expect(f.missingEvidenceException).toContain('which is not one of the reviewed document columns');
    const w = log.warnings.find((x) => x.warningId === 'dropped-evidence:' + f.findingId);
    expect(w).toBeDefined();
    expect(w.severity).toBe('blocking');
    expect(log.openIssues.some((i) => i.issueId === 'missing-evidence:' + f.findingId && i.severity === 'blocking')).toBe(true);
  });
  it('when every requested citation is dropped the finding still carries an exception, never an uncited fact', () => {
    const data = demoData();
    for (const field of Object.keys(data.provisions)) {
      for (const a of data.provisions[field]) {
        if (a.citation) a.citation.document = 'Not a column';
      }
    }
    const log = publish(data, allApproved(data));
    for (const f of log.findings) {
      if (f.claimType === 'fact' && f.findingId.startsWith('r5:accrualFactor:')) {
        expect(f.missingEvidenceException).not.toBeNull();
      }
    }
    const f = findingById(log, 'r5:accrualFactor:' + D1_SLUG);
    expect(f.evidenceRefs).toEqual([]);
    expect(f.missingEvidenceException).not.toBeNull();
    expect(validateR5Contribution(assemble(log)).valid).toBe(true);
  });
  it('a material cited ref with an unknown Image Viewer number adds a blocking missing-number issue', () => {
    const data = demoData();
    data.documentColumns.forEach((c) => { c.imageViewerDocumentNumbers = []; });
    const log = publish(data, allApproved(data));
    const f = findingById(log, 'r5:accrualFactor:' + D1_SLUG);
    expect(log.openIssues.some((i) => i.issueId === 'missing-image-viewer-number:' + f.evidenceRefs[0] && i.severity === 'blocking')).toBe(true);
  });
});

describe('publishR5Findings: citation short names (v0.11.2)', () => {
  // FA shape (case 24680135): the restated document is a later column,
  // and its answers cite the short name "Restated Plan Document" while
  // the column reads "Restated Plan Document (2019) — Cedar Falls …".
  // Column names here are INVENTED (Cedar Falls is synthetic) — no real
  // case data.
  const FA_RESTATED = 'Restated Plan Document (2019) — Cedar Falls Pension Plan';
  const FA_RESTATED_2005 = 'Restated Plan Document (2005) — Cedar Falls Pension Plan';
  function restatedData() {
    const data = demoData();
    data.documentColumns.push({
      documentName: FA_RESTATED,
      documentType: 'restatement',
      effectiveDate: '2019-01-01',
      adoptionDate: '2018-12-15',
      phaseInPercent: null,
      phaseInAmount: null,
      phaseInNote: null,
      imageViewerDocumentNumbers: ['SYN-DOC-004'],
      readComplete: true,
    });
    return data;
  }
  function restatedFindingId(field) {
    return 'r5:' + field + ':' + slugForDocument(FA_RESTATED);
  }
  it('resolveCitationColumn: exact wins, a unique short name resolves, ambiguous and unknown return null', () => {
    const cols = [{ documentName: 'Original Plan Document (1985) — X' }, { documentName: FA_RESTATED }];
    expect(resolveCitationColumn(FA_RESTATED, cols)).toBe(cols[1]);
    expect(resolveCitationColumn('Restated Plan Document', cols)).toBe(cols[1]);
    expect(resolveCitationColumn('Restated Plan Document', [
      { documentName: FA_RESTATED_2005 }, { documentName: FA_RESTATED },
    ])).toBeNull();
    expect(resolveCitationColumn('A plan that was never loaded', cols)).toBeNull();
    expect(resolveCitationColumn('', cols)).toBeNull();
    // A shorter name that is still a prefix resolves; a name longer than
    // the column name never matches it.
    expect(resolveCitationColumn('Restated Plan Document (2019)', cols)).toBe(cols[1]);
    expect(resolveCitationColumn(FA_RESTATED + ' — Extra', cols)).toBeNull();
    expect(findCitationColumnMatches('Restated Plan Document', [
      { documentName: FA_RESTATED_2005 }, { documentName: FA_RESTATED },
    ])).toHaveLength(2);
    expect(citationMatchesColumnName('Restated Plan Document', FA_RESTATED)).toBe(true);
    expect(citationMatchesColumnName(FA_RESTATED, FA_RESTATED)).toBe(true);
    expect(citationMatchesColumnName('Restated Plan Document (2019)', FA_RESTATED)).toBe(true);
    expect(citationMatchesColumnName(FA_RESTATED + ' — Extra', FA_RESTATED)).toBe(false);
    expect(citationMatchesColumnName('restated plan document', FA_RESTATED)).toBe(false);
  });
  it('a passage citation with a short document name survives (not dropped)', () => {
    const data = restatedData();
    data.provisions.planAnniversary.push({
      status: 'present', value: 'January 1',
      citation: { document: 'Restated Plan Document', section: '1.2', page: 2, imageViewerDocumentNumber: null },
      note: null, audit: ['D4 §1.2 p2'],
    });
    const log = publish(data, allApproved(data));
    const f = findingById(log, restatedFindingId('planAnniversary'));
    expect(f.claimType).toBe('fact');
    expect(f.valueAndUnits.value).toBe('January 1');
    expect(f.evidenceRefs).toHaveLength(1);
    expect(f.missingEvidenceException).toBeNull();
    expect(log.warnings.some((w) => w.warningId === 'dropped-evidence:' + f.findingId)).toBe(false);
    expect(log.openIssues.some((i) => i.issueId === 'missing-evidence:' + f.findingId)).toBe(false);
    const ref = log.evidenceRefs.find((r) => r.evidenceId === f.evidenceRefs[0]);
    expect(ref.location.kind).toBe('document-section');
    expect(ref.documentId).toBe('Restated Plan Document');
    expect(ref.imageViewerDocumentNumber).toBe('SYN-DOC-004');
    // D1 is untouched: the demo's own anniversary stays cited to D1.
    const d1 = findingById(log, 'r5:planAnniversary:' + D1_SLUG);
    expect(d1.valueAndUnits.value).toBe('Jan 1');
    expect(d1.evidenceRefs).toHaveLength(1);
  });
  it('a short name matching two columns is dropped with an ambiguity warning, never guessed', () => {
    const data = restatedData();
    data.documentColumns[2].documentName = FA_RESTATED_2005;
    data.provisions.planAnniversary.push({
      status: 'present', value: 'January 1',
      citation: { document: 'Restated Plan Document', section: '1.2', page: 2, imageViewerDocumentNumber: null },
      note: null, audit: ['D4 §1.2 p2'],
    });
    const log = publish(data, allApproved(data));
    const f = findingById(log, restatedFindingId('planAnniversary'));
    expect(f.evidenceRefs).toEqual([]);
    expect(f.missingEvidenceException).toContain('matches more than one reviewed document column');
    const w = log.warnings.find((x) => x.warningId === 'ambiguous-citation:' + f.findingId);
    expect(w).toBeDefined();
    expect(w.severity).toBe('blocking');
    expect(log.openIssues.some((i) => i.issueId === 'missing-evidence:' + f.findingId && i.severity === 'blocking')).toBe(true);
  });
  it('a document-level citation with a short document name cites the column (plan document, not "other")', () => {
    const data = restatedData();
    data.provisions.planAnniversary.push({
      status: 'present', value: 'January 1',
      citation: { document: 'Restated Plan Document', section: null, page: null, imageViewerDocumentNumber: null },
      note: null, audit: [],
    });
    const log = publish(data, allApproved(data));
    const f = findingById(log, restatedFindingId('planAnniversary'));
    expect(f.evidenceRefs).toHaveLength(1);
    expect(f.missingEvidenceException).toBeNull();
    const ref = log.evidenceRefs.find((r) => r.evidenceId === f.evidenceRefs[0]);
    expect(ref.location.kind).toBe('document');
    expect(ref.sourceKind).toBe('plan document');
    expect(ref.imageViewerDocumentNumber).toBe('SYN-DOC-004');
  });
  it('R5-03 (v0.11.3): a document-level citation with a short name matching two columns is dropped with an ambiguity warning, never cited as verified evidence', () => {
    const data = restatedData();
    data.documentColumns[2].documentName = FA_RESTATED_2005;
    data.provisions.planAnniversary.push({
      status: 'present', value: 'January 1',
      citation: { document: 'Restated Plan Document', section: null, page: null, imageViewerDocumentNumber: null },
      note: null, audit: [],
    });
    const log = publish(data, allApproved(data));
    const f = findingById(log, restatedFindingId('planAnniversary'));
    expect(f.evidenceRefs).toEqual([]);
    expect(f.missingEvidenceException).toContain('matches more than one reviewed document column');
    const w = log.warnings.find((x) => x.warningId === 'ambiguous-citation:' + f.findingId);
    expect(w).toBeDefined();
    expect(w.severity).toBe('blocking');
    expect(log.openIssues.some((i) => i.issueId === 'missing-evidence:' + f.findingId && i.severity === 'blocking')).toBe(true);
  });
  it('R5-03 (v0.11.3): a document-level citation naming no reviewed column is dropped with a dropped-evidence warning', () => {
    const data = restatedData();
    data.provisions.planAnniversary.push({
      status: 'present', value: 'January 1',
      citation: { document: 'A plan that was never loaded', section: null, page: null, imageViewerDocumentNumber: null },
      note: null, audit: [],
    });
    const log = publish(data, allApproved(data));
    const f = findingById(log, restatedFindingId('planAnniversary'));
    expect(f.evidenceRefs).toEqual([]);
    expect(f.missingEvidenceException).toContain('not one of the reviewed document columns');
    const w = log.warnings.find((x) => x.warningId === 'dropped-evidence:' + f.findingId);
    expect(w).toBeDefined();
    expect(w.severity).toBe('blocking');
    expect(log.openIssues.some((i) => i.issueId === 'missing-evidence:' + f.findingId && i.severity === 'blocking')).toBe(true);
  });
  it('resolveHeaderSourceKind: a short source name is a plan document; an ambiguous one is not', () => {
    expect(resolveHeaderSourceKind('Restated Plan Document', [FA_RESTATED])).toBe('plan-document');
    expect(resolveHeaderSourceKind('Restated Plan Document', [FA_RESTATED_2005, FA_RESTATED])).toBe('repository-document');
    expect(resolveHeaderSourceKind(FA_RESTATED, [FA_RESTATED])).toBe('plan-document');
  });
});

describe('publishR5Findings: document, date, identity, front-page findings', () => {
  it('one finding per document column, with plan_documents + phase_in', () => {
    const log = publish(demoData(), allApproved(demoData()));
    const docs = log.findings.filter((f) => f.findingId.startsWith('r5:document:'));
    expect(docs).toHaveLength(3);
    expect(docs[0].findingStatement).toBe('Plan document Riverbend Manufacturing Pension Plan (full plan document) (full plan document): effective 2011-01-01, adopted 2010-12-15. Phase-in: $80/80%. qualifying service only.');
    expect(docs[0].valueAndUnits).toEqual({ value: 'Riverbend Manufacturing Pension Plan (full plan document)', units: null, basis: 'full plan document' });
    expect(docs[0].intendedR1Topics).toEqual(['plan_documents', 'phase_in']);
    // v0.7.1 correction: the document itself is the source — cited, never
    // flagged as missing evidence.
    expect(docs[0].missingEvidenceException).toBeNull();
    expect(docs[0].evidenceRefs).toEqual(['r5-ev:document:' + D1_SLUG]);
    expect(log.openIssues.some((i) => i.issueId === 'missing-evidence:' + docs[0].findingId)).toBe(false);
    const ref = log.evidenceRefs.find((r) => r.evidenceId === docs[0].evidenceRefs[0]);
    expect(ref.documentId).toBe('Riverbend Manufacturing Pension Plan (full plan document)');
    expect(ref.sourceKind).toBe('plan document');
    expect(ref.imageViewerDocumentNumber).toBe('SYN-DOC-001');
  });
  it('a document with no phase-in has no phase_in topic', () => {
    const data = demoData();
    data.documentColumns[0].phaseInPercent = null;
    data.documentColumns[0].phaseInAmount = null;
    data.documentColumns[0].phaseInNote = null;
    const log = publish(data, allApproved(data));
    const doc = findingById(log, 'r5:document:' + D1_SLUG);
    expect(doc.intendedR1Topics).toEqual(['plan_documents']);
    expect(doc.findingStatement).toContain('Phase-in: none recorded.');
  });
  it('one finding per non-null header date, in §5.3 order', () => {
    const log = publish(demoData(), allApproved(demoData()));
    const dates = log.findings.filter((f) => f.findingId.startsWith('r5:date:'));
    expect(dates.map((f) => f.findingId)).toEqual([
      'r5:date:dopt', 'r5:date:dotr', 'r5:date:nodDate', 'r5:date:noitDate', 'r5:date:dobf',
    ]);
    expect(dates[0].findingStatement).toBe('Date of Plan Termination (DOPT): 2025-06-30.');
    expect(dates[0].effectivePeriod).toEqual({ start: '2025-06-30', end: '2025-06-30' });
    expect(dates[0].intendedR1Topics).toEqual(['relevant_dates']);
    expect(dates[4].findingStatement).toBe('Date of Benefit Freeze (DOBF): 2020-01-01.');
    expect(dates[4].intendedR1Topics).toEqual(['plan_documents']);
  });
  it('null dates publish no finding', () => {
    const log = publish(demoData(), allApproved(demoData()));
    expect(findingById(log, 'r5:date:bpd')).toBeUndefined();
    expect(findingById(log, 'r5:date:facilityClosingDate')).toBeUndefined();
  });
  it('plan identity: statement, basis, unplaced issue', () => {
    const log = publish(demoData(), allApproved(demoData()));
    const f = findingById(log, 'r5:header:identity');
    expect(f.findingStatement).toBe('Plan: Riverbend Manufacturing Pension Plan — Plan No. 001, case 98765400.');
    expect(f.valueAndUnits).toEqual({ value: 'Riverbend Manufacturing Pension Plan', units: null, basis: 'case 98765400; plan number 001' });
    expect(f.intendedR1Topics).toEqual([]);
    expect(log.openIssues.some((i) => i.issueId === 'unplaced:r5:identity:header' && i.severity === 'non-blocking')).toBe(true);
  });
  it('front-page facts: statement, funding status value, unplaced issue', () => {
    const log = publish(demoData(), allApproved(demoData()));
    const f = findingById(log, 'r5:header:front-page-facts');
    expect(f.findingStatement).toBe('Front-page facts: employer status Ongoing; successor plan None; plan assets $950,000; funding status Insufficient.');
    expect(f.valueAndUnits.value).toBe('Insufficient');
    expect(f.intendedR1Topics).toEqual([]);
    expect(log.openIssues.some((i) => i.issueId === 'unplaced:r5:front-page-facts:header' && i.severity === 'non-blocking')).toBe(true);
  });
});

describe('header sources (v0.7.1 correction — the header-evidence flag was wrong)', () => {
  it('headerSourceFor reads the recorded source, null when unrecorded — never a guess', () => {
    const data = demoData();
    expect(headerSourceFor(data, 'dopt')).toBe('Actuary entry');
    expect(headerSourceFor(data, 'bpd')).toBeNull();
    const bare = demoData();
    delete bare.headerSources;
    expect(headerSourceFor(bare, 'dopt')).toBeNull();
    expect(headerSourceFor(bare, 'planName')).toBeNull();
  });
  it('resolveHeaderSourceKind classifies the recorded labels', () => {
    expect(resolveHeaderSourceKind('Actuary entry', [])).toBe('actuary');
    expect(resolveHeaderSourceKind('Book of Job', [])).toBe('book-of-job');
    expect(resolveHeaderSourceKind('PA_AMB contribution', [])).toBe('work-product');
    expect(resolveHeaderSourceKind('TWG Memo', [])).toBe('repository-document');
    expect(resolveHeaderSourceKind('Trusteeship Agreement', [])).toBe('repository-document');
    expect(resolveHeaderSourceKind('cms-screens', [])).toBe('repository-document');
    expect(resolveHeaderSourceKind('PIP', [])).toBe('repository-document');
    expect(resolveHeaderSourceKind('Riverbend Manufacturing Pension Plan (full plan document)',
      ['Riverbend Manufacturing Pension Plan (full plan document)'])).toBe('plan-document');
  });
  it('buildEvidenceRefForHeader: actuary entry is a user-entered ref', () => {
    const ref = buildEvidenceRefForHeader('r5-ev:date:dopt', 'Actuary entry', 'Date of Plan Termination (DOPT)', demoData(), '0.8.0', { publishedBy: 'system', producedAt: PRODUCED_AT });
    expect(ref.documentId).toBe('actuary-entry');
    expect(ref.acquisition).toBe('user-entered');
    expect(ref.sourceKind).toBe('other');
    expect(ref.location).toEqual({ kind: 'user-entered', enteredBy: 'system', enteredDate: PRODUCED_AT, entryForm: 'R5 header form' });
    expect(ref.imageViewerDocumentNumber).toBeNull();
  });
  it('buildEvidenceRefForHeader: TWG Memo is an imported repository ref', () => {
    const ref = buildEvidenceRefForHeader('r5-ev:date:dopt', 'TWG Memo', 'Date of Plan Termination (DOPT)', demoData(), '0.8.0', { publishedBy: 'system', producedAt: PRODUCED_AT });
    expect(ref.documentId).toBe('TWG Memo');
    expect(ref.acquisition).toBe('imported');
    expect(ref.location).toEqual({ kind: 'document', fileName: 'TWG Memo', section: null, page: null });
  });
  it('buildEvidenceRefForHeader: Book of Job is a PBGC-policy ref; PA_AMB is a work-product ref', () => {
    const book = buildEvidenceRefForHeader('r5-ev:date:dopt', 'Book of Job', 'Date of Plan Termination (DOPT)', demoData(), '0.8.0', { publishedBy: 'system', producedAt: PRODUCED_AT });
    expect(book.sourceKind).toBe('PBGC policy');
    expect(book.documentId).toBe('Book of Job');
    const amb = buildEvidenceRefForHeader('r5-ev:header:front-page-facts', 'PA_AMB contribution', 'front-page facts', demoData(), '0.8.0', { publishedBy: 'system', producedAt: PRODUCED_AT });
    expect(amb.sourceKind).toBe('work product');
    expect(amb.acquisition).toBe('derived');
    expect(amb.location.kind).toBe('work-product');
  });
  it('buildEvidenceRefForHeader returns null for an unrecorded source', () => {
    expect(buildEvidenceRefForHeader('r5-ev:date:dopt', null, 'Date of Plan Termination (DOPT)', demoData(), '0.8.0', {})).toBeNull();
    expect(buildEvidenceRefForHeader('r5-ev:date:dopt', '', 'Date of Plan Termination (DOPT)', demoData(), '0.8.0', {})).toBeNull();
  });
  it('demo header/date findings carry real sources: ZERO blocking missing-evidence on any header/document finding', () => {
    const log = publish(demoData(), allApproved(demoData()));
    const headerFindings = log.findings.filter((f) =>
      f.findingId.startsWith('r5:date:') || f.findingId.startsWith('r5:header:') || f.findingId.startsWith('r5:document:'));
    expect(headerFindings).toHaveLength(10);
    for (const f of headerFindings) {
      expect(f.evidenceRefs.length).toBeGreaterThan(0);
      expect(f.missingEvidenceException).toBeNull();
    }
    expect(log.openIssues.some((i) => i.kind === 'missing-evidence' &&
      /r5:(document|date|header):/.test(i.issueId))).toBe(false);
    // The date findings cite the actuary's entry; the rationale names it.
    const dopt = findingById(log, 'r5:date:dopt');
    expect(dopt.evidenceRefs).toEqual(['r5-ev:date:dopt']);
    expect(dopt.rationale).toContain('Source: Actuary entry.');
    const ref = log.evidenceRefs.find((r) => r.evidenceId === 'r5-ev:date:dopt');
    expect(ref.location.kind).toBe('user-entered');
    // Identity + front-page facts share one source, so one ref each.
    expect(findingById(log, 'r5:header:identity').evidenceRefs).toEqual(['r5-ev:header:identity']);
    expect(findingById(log, 'r5:header:front-page-facts').evidenceRefs).toEqual(['r5-ev:header:front-page-facts']);
  });
  it('an import-sourced date cites the import source (TWG Memo)', () => {
    const data = demoData();
    data.headerSources.dopt = 'TWG Memo';
    data.headerSources.dotr = 'Trusteeship Agreement';
    const log = publish(data, allApproved(data));
    const dopt = findingById(log, 'r5:date:dopt');
    expect(dopt.evidenceRefs).toEqual(['r5-ev:date:dopt']);
    expect(dopt.missingEvidenceException).toBeNull();
    expect(log.evidenceRefs.find((r) => r.evidenceId === 'r5-ev:date:dopt').documentId).toBe('TWG Memo');
    expect(log.evidenceRefs.find((r) => r.evidenceId === 'r5-ev:date:dotr').documentId).toBe('Trusteeship Agreement');
    expect(log.openIssues.some((i) => i.kind === 'missing-evidence' && i.issueId.includes('r5:date:'))).toBe(false);
  });
  it('mixed sources on one finding give one ref per distinct source', () => {
    const data = demoData();
    data.headerSources.planName = 'TWG Memo';
    data.headerSources.caseNumber = 'cms-screens';
    const log = publish(data, allApproved(data));
    const f = findingById(log, 'r5:header:identity');
    expect(f.evidenceRefs).toHaveLength(3);
    expect(f.evidenceRefs).toContain('r5-ev:header:identity:twg-memo');
    expect(f.evidenceRefs).toContain('r5-ev:header:identity:cms-screens');
    expect(f.evidenceRefs).toContain('r5-ev:header:identity:actuary-entry');
    expect(f.missingEvidenceException).toBeNull();
  });
  it('an unrecorded source is a NON-blocking source-unrecorded issue — never blocking missing-evidence, never a guessed source', () => {
    const data = demoData();
    delete data.headerSources;
    const log = publish(data, allApproved(data));
    const headerFindings = log.findings.filter((f) =>
      f.findingId.startsWith('r5:date:') || f.findingId.startsWith('r5:header:'));
    expect(headerFindings).toHaveLength(7);
    for (const f of headerFindings) {
      expect(f.evidenceRefs).toEqual([]);
      expect(f.missingEvidenceException).toContain('Source unrecorded');
    }
    // Document findings still cite the document itself.
    expect(log.findings.filter((f) => f.findingId.startsWith('r5:document:')).every((f) => f.evidenceRefs.length === 1)).toBe(true);
    expect(log.openIssues.some((i) => i.kind === 'missing-evidence' &&
      /r5:(document|date|header):/.test(i.issueId) && i.severity === 'blocking')).toBe(false);
    const issues = log.openIssues.filter((i) => i.issueId.startsWith('source-unrecorded:'));
    expect(issues).toHaveLength(7);
    expect(issues.every((i) => i.severity === 'non-blocking' && i.status === 'open')).toBe(true);
    expect(issues[0].message).toContain('never guess one');
    // The package still validates: every finding has evidence or an exception.
    expect(validateR5Contribution(assemble(log)).valid).toBe(true);
  });
  it('a partially recorded identity names the unrecorded fields, non-blocking', () => {
    const data = demoData();
    data.headerSources = { planName: 'Actuary entry', caseNumber: 'Actuary entry' };
    const log = publish(data, allApproved(data));
    const f = findingById(log, 'r5:header:identity');
    expect(f.evidenceRefs).toEqual(['r5-ev:header:identity']);
    expect(f.missingEvidenceException).toBeNull();
    const issue = log.openIssues.find((i) => i.issueId === 'source-unrecorded:r5:header:identity');
    expect(issue).toBeDefined();
    expect(issue.severity).toBe('non-blocking');
    expect(issue.message).toContain('plan number');
    expect(issue.message).toContain('actuary');
  });
  it('changing a header source changes the source snapshot id', () => {
    const a = demoData();
    const b = demoData();
    b.headerSources.dopt = 'TWG Memo';
    const ia = canonicalContributionInput(a, {}, {});
    const ib = canonicalContributionInput(b, {}, {});
    expect(ia).not.toBe(ib);
  });
  it('the validator accepts the new header evidence id shapes', () => {
    const log = publish(demoData(), allApproved(demoData()));
    const data = demoData();
    data.headerSources.planName = 'TWG Memo';
    data.headerSources.caseNumber = 'cms-screens';
    const mixed = publish(data, allApproved(data));
    expect(validateR5Contribution(assemble(log)).valid).toBe(true);
    expect(validateR5Contribution(assemble(mixed)).valid).toBe(true);
    expect(evidenceIdForHeader('date', 'dopt')).toBe('r5-ev:date:dopt');
    expect(evidenceIdForHeader('header', 'identity')).toBe('r5-ev:header:identity');
    expect(evidenceIdForHeader('document', 'some-doc')).toBe('r5-ev:document:some-doc');
  });
  it('R5_HEADER_SOURCES lists the sources the header form offers', () => {
    expect(R5_HEADER_SOURCES).toEqual([
      'Actuary entry', 'TWG Memo', 'Trusteeship Agreement', 'cms-screens',
      'PIP', 'Book of Job', 'PA_AMB contribution',
    ]);
  });
});

describe('publishR5Findings: adoption-date divergence', () => {
  it('a column date that differs from the present provision answer is a blocking warning + issue', () => {
    const data = demoData();
    // D2/D3 provision answers repeat D1's date while the columns differ.
    const log = publish(data, allApproved(data));
    expect(log.warnings.map((w) => w.warningId)).toEqual(['adoption-date-divergence:D2', 'adoption-date-divergence:D3']);
    const w = log.warnings[0];
    expect(w.message).toContain('2019-11-01');
    expect(w.message).toContain('2010-12-15');
    expect(log.openIssues.some((i) => i.issueId === 'adoption-date-divergence:D2' && i.severity === 'blocking')).toBe(true);
  });
  it('no divergence when the column and the answer agree', () => {
    const data = demoData();
    answer(data, 'adoptionDate', 1).value = '2019-11-01';
    answer(data, 'adoptionDate', 2).value = '2022-12-01';
    const log = publish(data, allApproved(data));
    expect(log.warnings).toEqual([]);
  });
});

describe('publishR5Findings: rates findings', () => {
  function ratesData() {
    const data = demoData();
    data.coverPage.pbgcLumpSumSegments = [
      { period: 'first 5 years', rate: 0.69 },
      { period: 'years between 5 and 20', rate: 2.92 },
      { period: 'years after 20', rate: 3.69 },
    ];
    data.coverPage.pbgcAnnuitySchedule = [
      { period: '20 years', rate: 1.69 },
      { period: 'thereafter', rate: 1.66 },
    ];
    data.coverPage.rateProvenance = [
      { function: 'PPALSRATE', inputs: 'lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=1' },
      { function: 'PPALSRATE', inputs: 'lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=2' },
      { function: 'PPALSRATE', inputs: 'lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=3' },
      { function: 'RATETIER', inputs: 'N, DOPT=2025-06-30, SEL' },
      { function: 'RATETIER', inputs: 'N, DOPT=2025-06-30, ULT' },
      { function: 'SPARR', inputs: 'TID=2025-0001, UNGB=123456' },
    ];
    return data;
  }
  it('segments/annuity/SPARR with provenance -> derived_result + valuation_rates (SPARR: [] + unplaced)', () => {
    const log = publish(ratesData(), allApproved(ratesData()));
    const ls = findingById(log, 'r5:rates:lump-sum-segments');
    expect(ls.claimType).toBe('derived_result');
    expect(ls.findingStatement).toBe('PBGC lump-sum segment rates (PPALSRATE): 0.69% for first 5 years; 2.92% for years between 5 and 20; 3.69% for years after 20.');
    expect(ls.valueAndUnits).toEqual({ value: '0.69%, 2.92%, 3.69%', units: 'percent', basis: 'lookup date 2025-07-01' });
    expect(ls.effectivePeriod).toEqual({ start: '2025-06-30', end: '2025-06-30' });
    expect(ls.intendedR1Topics).toEqual(['valuation_rates']);
    expect(ls.rationale).toContain('lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=1');
    const an = findingById(log, 'r5:rates:annuity-schedule');
    expect(an.claimType).toBe('derived_result');
    expect(an.findingStatement).toBe('PBGC annuity schedule rates (RATETIER): 1.69% for 20 years; 1.66% for thereafter.');
    expect(an.intendedR1Topics).toEqual(['valuation_rates']);
    const sp = findingById(log, 'r5:rates:sparr');
    expect(sp.claimType).toBe('derived_result');
    expect(sp.findingStatement).toBe('SPARR: 20%.');
    expect(sp.valueAndUnits).toEqual({ value: '20', units: 'percent', basis: 'TID 2025-0001' });
    expect(sp.intendedR1Topics).toEqual([]);
    expect(log.openIssues.some((i) => i.issueId === 'unplaced:r5:sparr:header')).toBe(true);
  });
  it('rates EvidenceRefs cite the calculator Outputs cells (B3 / E3 / B8)', () => {
    const log = publish(ratesData(), allApproved(ratesData()));
    const ls = log.evidenceRefs.find((r) => r.evidenceId === 'r5-ev:rates:lump-sum');
    expect(ls.location).toEqual({ kind: 'spreadsheet-cell', fileName: 'pbgc-rates-r5-header-v1.1.2.xlsx', sheet: 'Outputs', row: 3, cell: 'B3', columnHeader: null });
    expect(ls.documentId).toBe('pbgc-rates-r5-header-v1.1.2.xlsx');
    expect(ls.acquisition).toBe('imported');
    expect(ls.sourceKind).toBe('work product');
    const an = log.evidenceRefs.find((r) => r.evidenceId === 'r5-ev:rates:annuity');
    expect(an.location.cell).toBe('E3');
    const sp = log.evidenceRefs.find((r) => r.evidenceId === 'r5-ev:rates:sparr');
    expect(sp.location.cell).toBe('B8');
    expect(sp.location.row).toBe(8);
  });
  it('a paste source is user-entered, never presented as file-verified', () => {
    const data = ratesData();
    data.coverPage.rateProvenance = data.coverPage.rateProvenance.map((e) => ({
      ...e,
      inputs: e.inputs + '; pasted from calculator Outputs (file formulas not verified)',
    }));
    const log = publish(data, allApproved(data), { producedAt: PRODUCED_AT });
    const ref = log.evidenceRefs.find((r) => r.evidenceId === 'r5-ev:rates:lump-sum');
    expect(ref.location).toEqual({ kind: 'user-entered', enteredBy: 'system', enteredDate: PRODUCED_AT, entryForm: 'rates paste' });
    expect(ref.acquisition).toBe('user-entered');
    expect(ref.documentId).toBe('pasted-calculator-outputs');
    expect(ref.sourceKind).toBe('other');
    const f = findingById(log, 'r5:rates:lump-sum-segments');
    expect(f.rationale).toContain('pasted from calculator Outputs (file formulas not verified)');
  });
  it('buildEvidenceRefForRates returns null without a provenance entry', () => {
    expect(buildEvidenceRefForRates('lump-sum', null, demoData(), '0.8.0')).toBeNull();
  });
  it('rates without provenance -> exception + missing-evidence exception + blocking issue', () => {
    const data = demoData();
    data.coverPage.pbgcLumpSumSegments = [{ period: 'first 5 years', rate: 0.69 }];
    const log = publish(data, allApproved(data));
    const f = findingById(log, 'r5:rates:lump-sum-segments');
    expect(f.claimType).toBe('exception');
    expect(f.findingStatement).toContain('— no PPALSRATE provenance entry is recorded; the rates are not certified as BCV-calculated.');
    expect(f.evidenceRefs).toEqual([]);
    expect(f.missingEvidenceException).toBe('Lump-sum segment rates values are present without a PPALSRATE provenance entry; the rates are not certified as BCV-calculated.');
    expect(f.valueAndUnits.basis).toBeNull();
    expect(log.openIssues.some((i) => i.issueId === 'missing-evidence:' + f.findingId && i.severity === 'blocking')).toBe(true);
  });
  it('no rates at all -> no rates findings + rates-not-calculated warning', () => {
    const data = demoData();
    data.planMetadata.sparr = null;
    const log = publish(data, allApproved(data));
    expect(log.findings.some((f) => f.findingId.startsWith('r5:rates:'))).toBe(false);
    const w = log.warnings.find((x) => x.warningId === 'rates-not-calculated');
    expect(w).toBeDefined();
    expect(w.severity).toBe('warning');
    expect(w.message).toBe('Rates not calculated — the rates table will show CALCULATED until the calculator output is imported.');
  });
});

describe('assembleR5Contribution', () => {
  it('versioned package fields (productId, productVersion, protocolVersion, snapshot, run null, downstream)', () => {
    const pkg = assemble(publish(demoData(), allApproved(demoData())));
    expect(pkg.protocolVersion).toBe('0.1.0');
    expect(pkg.productId).toBe('R5');
    expect(pkg.productVersion).toBe('0.11.4-rc.4');
    expect(pkg.caseId).toBe('98765400');
    expect(pkg.sourceSnapshotId).toBe(SNAPSHOT);
    expect(pkg.calculationRunId).toBeNull();
    expect(pkg.downstreamDependencies).toEqual(['R1']);
    expect(pkg.producedAt).toBe(PRODUCED_AT);
    expect(pkg.publishedBy).toBe('system');
  });
  it('determinism G12: same inputs -> byte-identical JSON', () => {
    const data = demoData();
    const decisions = allApproved(data);
    const a = assemble(publish(data, decisions));
    const b = assemble(publish(data, decisions));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
  it('citations carry only cited evidence (G7)', () => {
    const log = publish(demoData(), allApproved(demoData()));
    const pkg = assemble(log);
    expect(pkg.citations).toHaveLength(136);
    const cited = new Set(pkg.findings.flatMap((f) => f.evidenceRefs));
    expect(pkg.citations.every((c) => cited.has(c.evidenceId))).toBe(true);
    expect(new Set(pkg.citations.map((c) => c.evidenceId)).size).toBe(pkg.citations.length);
  });
  it('requested "approved" is recorded as "draft" with the blocking warning (G13)', () => {
    const pkg = assemble(publish(demoData(), allApproved(demoData())), { status: 'approved' });
    expect(pkg.status).toBe('draft');
    const w = pkg.warnings.find((x) => x.warningId === 'contribution-approval-missing');
    expect(w).toBeDefined();
    expect(w.severity).toBe('blocking');
    expect(w.message).toContain('status recorded as "draft"');
  });
  it('requiredFollowups default to open blocking-issue messages', () => {
    const log = publish(demoData(), allApproved(demoData()));
    const pkg = assemble(log);
    const blocking = log.openIssues.filter((i) => i.severity === 'blocking').map((i) => i.message);
    expect(pkg.requiredFollowups).toEqual(blocking);
    // v0.7.1: the only blocking issues left on the demo are the SPARR
    // rate without provenance (1) and the two adoption-date divergences
    // (D2, D3). Header/document findings no longer carry blocking
    // missing-evidence issues.
    expect(pkg.requiredFollowups.length).toBe(3);
    // Non-blocking unplaced issues do not become follow-ups.
    expect(pkg.requiredFollowups.some((m) => m.includes('Left unplaced'))).toBe(false);
  });
  it('isStaleR5Contribution: fresh on the same snapshot, stale on change, fresh on a version bump alone', () => {
    const pkg = assemble(publish(demoData(), allApproved(demoData())));
    expect(isStaleR5Contribution(pkg, SNAPSHOT)).toBe(false);
    expect(isStaleR5Contribution(pkg, 'sha256:' + '1'.repeat(64))).toBe(true);
    const bumped = { ...pkg, productVersion: '0.7.2' };
    expect(isStaleR5Contribution(bumped, SNAPSHOT)).toBe(false);
  });
  it('status is "draft" while any pair still needs review', () => {
    const data = demoData();
    const pkg = assemble(publish(data, { 'accrualFactor:0': 'approved' }));
    expect(pkg.status).toBe('draft');
  });
});

describe('gates (internal quality gates, no PBGC authority)', () => {
  it('G1: every material claim is cited or excepted', () => {
    const log = publish(demoData(), allApproved(demoData()));
    for (const f of log.findings) {
      expect(f.evidenceRefs.length > 0 || f.missingEvidenceException !== null).toBe(true);
    }
    expect(validateR5Contribution(assemble(log)).valid).toBe(true);
  });
  it('G2: numbers verified and exactly preserved, leading zero kept', () => {
    expect(renderCitation({ imageViewerDocumentNumber: '007', location: { kind: 'document-section', page: null } })).toBe('Image Viewer Document #007');
    const log = publish(demoData(), allApproved(demoData()));
    const ref = log.evidenceRefs.find((r) => r.evidenceId === 'r5-ev:accrualFactor:' + D1_SLUG);
    expect(ref.imageViewerDocumentNumber).toBe('SYN-DOC-001');
  });
  it('G3: missing numbers are open blocking issues, never silent gaps', () => {
    const data = demoData();
    data.documentColumns[0].imageViewerDocumentNumbers = [];
    const log = publish(data, allApproved(data));
    expect(log.openIssues.some((i) => i.kind === 'missing-image-viewer-number' && i.severity === 'blocking' && i.status === 'open')).toBe(true);
  });
  it('G5: no supersession, no approval claimed', () => {
    const log = publish(demoData(), allApproved(demoData()));
    expect(log.findings.every((f) => f.supersedes === null)).toBe(true);
    expect(log.findings.every((f) => f.reviewState !== 'approved')).toBe(true);
    expect(assemble(log).status).not.toBe('approved');
  });
  it('G6: duplicate stable ids refuse export; adoption-date divergence is an explicit blocking warning', () => {
    const pkg = assemble(publish(demoData(), allApproved(demoData())));
    const dup = JSON.parse(JSON.stringify(pkg));
    dup.findings.push(JSON.parse(JSON.stringify(dup.findings[0])));
    expect(validateR5Contribution(dup).valid).toBe(false);
    expect(validateR5Contribution(dup).errors.some((e) => e.includes('Duplicate findingId'))).toBe(true);
    const log = publish(demoData(), allApproved(demoData()));
    expect(log.warnings.some((w) => w.warningId.startsWith('adoption-date-divergence:'))).toBe(true);
  });
  it('G7: dedup without losing distinct-section citations', () => {
    const log = publish(demoData(), allApproved(demoData()));
    const accrualRefs = log.evidenceRefs.filter((r) => r.evidenceId.startsWith('r5-ev:accrualFactor:'));
    expect(accrualRefs).toHaveLength(3);
    expect(new Set(accrualRefs.map((r) => r.location.section)).size).toBe(2);
  });
  it('G8: claimType + reviewState distinguish fact / derived result / interpretation / exception / draft / reviewed', () => {
    const data = demoData();
    data.coverPage.pbgcLumpSumSegments = [{ period: 'first 5 years', rate: 0.69 }];
    data.coverPage.rateProvenance = [{ function: 'PPALSRATE', inputs: 'lookupDate=2025-07-01, stabilityPeriod=M, lookbackPeriod=1, planAnniv=0101, segment=1' }];
    const log = publish(data, {});
    const types = new Set(log.findings.map((f) => f.claimType));
    expect(types.has('fact')).toBe(true);
    expect(types.has('derived_result')).toBe(true);
    expect(types.has('interpretation')).toBe(true);
    expect(types.has('exception')).toBe(true);
    const states = new Set(log.findings.map((f) => f.reviewState));
    expect(states.has('draft')).toBe(true);
    expect(states.has('reviewed')).toBe(true);
    expect(states.has('approved')).toBe(false);
  });
  it('G9: stale on snapshot change, fresh otherwise', () => {
    const pkg = assemble(publish(demoData(), allApproved(demoData())));
    expect(isStaleR5Contribution(pkg, SNAPSHOT)).toBe(false);
    expect(isStaleR5Contribution(pkg, 'sha256:deadbeef')).toBe(true);
  });
  it('G12: deterministic rebuild of log and package', () => {
    const data = demoData();
    const decisions = allApproved(data);
    expect(JSON.stringify(publish(data, decisions))).toBe(JSON.stringify(publish(data, decisions)));
    expect(JSON.stringify(assemble(publish(data, decisions)))).toBe(JSON.stringify(assemble(publish(data, decisions))));
  });
  it('G13: all-approved pairs -> package "reviewed" with findings "reviewed", never "approved"; requested "approved" -> "draft"', () => {
    const log = publish(demoData(), allApproved(demoData()));
    expect(log.findings.every((f) => f.reviewState === 'reviewed')).toBe(true);
    const pkg = assemble(log);
    expect(pkg.status).toBe('reviewed');
    expect(assemble(log, { status: 'approved' }).status).toBe('draft');
  });
});

describe('validateR5Contribution: each §12.1 rule has a failing case', () => {
  function goodPkg() {
    return assemble(publish(demoData(), allApproved(demoData())));
  }
  it('rule 1: protocol version', () => {
    const pkg = goodPkg();
    pkg.protocolVersion = '0.2.0';
    const v = validateR5Contribution(pkg);
    expect(v.valid).toBe(false);
    expect(v.errors.some((e) => e.includes('protocolVersion'))).toBe(true);
  });
  it('rule 2: product id, version, snapshot prefix, calculationRunId, status', () => {
    const pkg = goodPkg();
    pkg.productId = 'V1';
    pkg.productVersion = '0.6.0';
    pkg.sourceSnapshotId = 'abc';
    pkg.calculationRunId = 'run-1';
    pkg.status = 'approved';
    const v = validateR5Contribution(pkg);
    expect(v.valid).toBe(false);
    expect(v.errors.length).toBeGreaterThanOrEqual(5);
  });
  it('rule 3: missing required field', () => {
    const pkg = goodPkg();
    delete pkg.findings[0].rationale;
    const v = validateR5Contribution(pkg);
    expect(v.valid).toBe(false);
    expect(v.errors.some((e) => e.includes('rationale'))).toBe(true);
  });
  it('rule 4: uncited fact without an exception', () => {
    const pkg = goodPkg();
    pkg.findings[0].evidenceRefs = [];
    pkg.findings[0].missingEvidenceException = null;
    const v = validateR5Contribution(pkg);
    expect(v.valid).toBe(false);
    expect(v.errors.some((e) => e.includes('G1'))).toBe(true);
  });
  it('rule 5: finding cites an unknown evidenceId', () => {
    const pkg = goodPkg();
    pkg.findings[0].evidenceRefs = ['r5-ev:nope:' + D1_SLUG];
    const v = validateR5Contribution(pkg);
    expect(v.valid).toBe(false);
    expect(v.errors.some((e) => e.includes('unknown evidenceId'))).toBe(true);
  });
  it('rule 6: a citation carried but cited by no finding', () => {
    const pkg = goodPkg();
    pkg.citations.push({ ...pkg.citations[0], evidenceId: 'r5-ev:accrualFactor:' + D1_SLUG + '-x' });
    const v = validateR5Contribution(pkg);
    expect(v.valid).toBe(false);
    expect(v.errors.some((e) => e.includes('cited by no finding'))).toBe(true);
  });
  it('rule 7: duplicate findingId', () => {
    const pkg = goodPkg();
    pkg.findings.push(JSON.parse(JSON.stringify(pkg.findings[0])));
    expect(validateR5Contribution(pkg).valid).toBe(false);
  });
  it('rule 8: malformed findingId / evidenceId', () => {
    const pkg = goodPkg();
    pkg.findings[0].findingId = 'bogus';
    pkg.citations[0].evidenceId = 'bogus';
    const v = validateR5Contribution(pkg);
    expect(v.valid).toBe(false);
    expect(v.errors.length).toBeGreaterThanOrEqual(2);
  });
  it('rule 9: approved or disputed finding', () => {
    const pkg = goodPkg();
    pkg.findings[0].reviewState = 'approved';
    expect(validateR5Contribution(pkg).valid).toBe(false);
    const pkg2 = goodPkg();
    pkg2.findings[0].reviewState = 'disputed';
    expect(validateR5Contribution(pkg2).valid).toBe(false);
  });
  it('rule 10: non-null supersedes', () => {
    const pkg = goodPkg();
    pkg.findings[0].supersedes = 'r5:other:' + D1_SLUG;
    expect(validateR5Contribution(pkg).valid).toBe(false);
  });
  it('rule 11: non-plan subject scope / non-empty subjectIds', () => {
    const pkg = goodPkg();
    pkg.findings[0].subjectScope = 'participant';
    pkg.findings[0].subjectIds = ['CUST-1'];
    const v = validateR5Contribution(pkg);
    expect(v.valid).toBe(false);
    expect(v.errors.length).toBeGreaterThanOrEqual(2);
  });
  it('rule 12: unknown R1 topic', () => {
    const pkg = goodPkg();
    pkg.findings[0].intendedR1Topics = ['not_a_topic'];
    expect(validateR5Contribution(pkg).valid).toBe(false);
  });
  it('rule 13: empty-string Image Viewer number', () => {
    const pkg = goodPkg();
    pkg.citations[0].imageViewerDocumentNumber = '';
    expect(validateR5Contribution(pkg).valid).toBe(false);
  });
  it('rule 14: requiredFollowups must cover open blocking issues when the log is passed', () => {
    const log = publish(demoData(), allApproved(demoData()));
    const pkg = assemble(log);
    pkg.requiredFollowups = [];
    const v = validateR5Contribution(pkg, log);
    expect(v.valid).toBe(false);
    expect(v.errors.some((e) => e.includes('requiredFollowups is missing'))).toBe(true);
    expect(validateR5Contribution(pkg).valid).toBe(true);
  });
  it('fragments must be []', () => {
    const pkg = goodPkg();
    pkg.fragments = [{ fragmentId: 'x', findingIds: [], targetTopicKeys: [], form: 'summary', content: 'x', inclusionState: 'candidate', approvalState: 'proposed', displayOrder: 0 }];
    expect(validateR5Contribution(pkg).valid).toBe(false);
  });
});

describe('snapshot', () => {
  it('canonicalContributionInput is deterministic with sorted keys', () => {
    const data = demoData();
    const a = canonicalContributionInput(data, { b: 'approved' }, {});
    const b = canonicalContributionInput(data, { b: 'approved' }, {});
    expect(a).toBe(b);
    expect(a).toContain('"productVersion":"0.11.4-rc.4"');
    // Key order does not matter: rebuild the object with keys reversed.
    const shuffled = { sameMarks: {}, decisions: { b: 'approved' }, data, productVersion: '0.11.4-rc.4' };
    expect(canonicalContributionInput(shuffled.data, shuffled.decisions, shuffled.sameMarks)).toBe(a);
  });
  it('computeSourceSnapshotId is SHA-256 hex and stable; a same-mark change changes it', async () => {
    const data = demoData();
    const a = await computeSourceSnapshotId(canonicalContributionInput(data, {}, {}));
    const b = await computeSourceSnapshotId(canonicalContributionInput(data, {}, {}));
    expect(a).toBe(b);
    expect(a).toMatch(/^sha256:[0-9a-f]{64}$/);
    const c = await computeSourceSnapshotId(canonicalContributionInput(data, {}, { 'accrualFactor:0': true }));
    expect(c).not.toBe(a);
  });
});

describe('demo-shape golden test', () => {
  it('all-approved demo: 194 findings, status reviewed, stable snapshot', async () => {
    const data = demoData();
    const log = publish(data, allApproved(data));
    expect(log.findings).toHaveLength(194);
    const pairs = log.findings.filter((f) => /^r5:[a-z][a-zA-Z]*:/.test(f.findingId) && !f.findingId.startsWith('r5:document:') && !f.findingId.startsWith('r5:date:') && !f.findingId.startsWith('r5:header:') && !f.findingId.startsWith('r5:rates:'));
    expect(pairs).toHaveLength(183);
    expect(log.findings.filter((f) => f.findingId.startsWith('r5:document:'))).toHaveLength(3);
    expect(log.findings.filter((f) => f.findingId.startsWith('r5:date:'))).toHaveLength(5);
    expect(log.findings.filter((f) => f.findingId === 'r5:header:identity')).toHaveLength(1);
    expect(log.findings.filter((f) => f.findingId === 'r5:header:front-page-facts')).toHaveLength(1);
    const sparr = findingById(log, 'r5:rates:sparr');
    expect(sparr).toBeDefined();
    expect(sparr.claimType).toBe('exception');
    expect(log.findings.filter((f) => f.claimType === 'derived_result')).toHaveLength(0);
    const snapshotId = await computeSourceSnapshotId(canonicalContributionInput(data, allApproved(data), {}));
    const pkg1 = assemble(log, { sourceSnapshotId: snapshotId });
    const pkg2 = assemble(publish(data, allApproved(data)), { sourceSnapshotId: snapshotId });
    expect(pkg1.status).toBe('reviewed');
    expect(JSON.stringify(pkg1)).toBe(JSON.stringify(pkg2));
    expect(validateR5Contribution(pkg1, log).valid).toBe(true);
    expect(isStaleR5Contribution(pkg1, snapshotId)).toBe(false);
  });
});

describe('parity with the app sources (copied tables stay in step)', () => {
  it('embedded field list equals types.ts PROVISION_FIELDS', () => {
    expect(R5_PROVISION_FIELDS).toEqual(PROVISION_FIELDS);
    expect(R5_PROVISION_FIELDS).toHaveLength(61);
  });
  it('embedded labels equal PROVISION_ROWS labels', () => {
    for (const row of PROVISION_ROWS) {
      if (row.field) expect(R5_PROVISION_LABELS[row.field]).toBe(row.label);
    }
    expect(Object.keys(R5_PROVISION_LABELS)).toHaveLength(61);
  });
  it('every field has exactly one base topic entry, and open fields are exactly the [] ones', () => {
    for (const field of PROVISION_FIELDS) {
      expect(field in R5_FIELD_TOPICS).toBe(true);
      expect(Array.isArray(R5_FIELD_TOPICS[field])).toBe(true);
    }
    expect(R5_OPEN_FIELDS).toEqual(PROVISION_FIELDS.filter((f) => R5_FIELD_TOPICS[f].length === 0));
  });
  it('phase-in formatting matches templateFill.formatPhaseIn', () => {
    const cases = [
      { phaseInPercent: 80, phaseInAmount: 80, phaseInNote: 'qualifying service only' },
      { phaseInPercent: 80, phaseInAmount: null, phaseInNote: null },
      { phaseInPercent: null, phaseInAmount: 1250, phaseInNote: null },
      { phaseInPercent: null, phaseInAmount: null, phaseInNote: null },
      { phaseInPercent: 0, phaseInAmount: 0, phaseInNote: null },
      {},
    ];
    for (const c of cases) {
      const data = demoData();
      const col = { ...data.documentColumns[0], ...c };
      // contribFormatPhaseIn is internal; compare through a document finding.
      const d = demoData();
      d.documentColumns = [col];
      for (const f of Object.keys(d.provisions)) d.provisions[f] = [d.provisions[f][0]];
      const log = publish(d, allApproved(d));
      const doc = findingById(log, 'r5:document:' + slugForDocument(col.documentName));
      const fromTemplateFill = formatPhaseIn(col);
      if (fromTemplateFill === '') {
        expect(doc.findingStatement).toContain('Phase-in: none recorded.');
      } else {
        expect(doc.findingStatement).toContain('Phase-in: ' + fromTemplateFill.split('\n')[0] + '.');
      }
    }
  });
  it('rate-provenance lookup matches types.ts rateProvenanceFor', () => {
    const prov = [
      { function: 'PPALSRATE', inputs: 'lookupDate=2025-07-01, segment=1' },
      { function: 'RATETIER', inputs: 'N, DOPT=2025-06-30, SEL' },
    ];
    expect(rateProvenanceFor(prov, 'PPALSRATE')).toEqual(prov[0]);
    expect(rateProvenanceFor(prov, 'SPARR')).toBeNull();
    const data = demoData();
    data.coverPage.pbgcLumpSumSegments = [{ period: 'first 5 years', rate: 0.69 }];
    data.coverPage.rateProvenance = prov;
    const log = publish(data, allApproved(data));
    expect(findingById(log, 'r5:rates:lump-sum-segments').claimType).toBe('derived_result');
  });
  it('package status agrees with review.ts remainingPairs', () => {
    const data = demoData();
    const decisions = allApproved(data);
    expect(remainingPairs(PROVISION_FIELDS, data.provisions, decisions)).toEqual([]);
    expect(assemble(publish(data, decisions)).status).toBe('reviewed');
    const pending = { 'accrualFactor:0': 'pending' };
    expect(remainingPairs(PROVISION_FIELDS, data.provisions, pending).length).toBeGreaterThan(0);
    expect(assemble(publish(data, pending)).status).toBe('draft');
  });
});
