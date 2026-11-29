// Review gate (pure, tested), per-document (v1.1.0).
// Decisions are keyed "field:docIndex" (e.g. "accrualFactor:1" = the D2
// answer for the accrual factor). An item (field) is done when every one
// of its document answers is approved, or is notApplicable and not
// rejected. Everything else — present / missing / ambiguous and not yet
// approved — blocks Generate. A document column whose value is identical
// to the previous document's ("same") is still reviewed on its own:
// the reviewer approves the value once per column, because each column
// carries its own citation.
//
// v1.4.0 (defects A–C, docs/REVIEW_VALIDATION.md):
// - Carry-forward reconciliation (reconcileProvision): per-provision
//   per-document lifecycle statuses, built from the extraction
//   builder's per-document output. Amendment silence never proves a
//   provision is not applicable — a silent amendment carries the
//   governing rule forward, with a trace to the source document.
// - Safe bulk approval (bulkApproveSafe): the "Approve all" button
//   approves only pairs a bulk click may approve. Missing, ambiguous,
//   and unsupported (citation-incomplete) pairs are skipped for
//   explicit per-item review. The legacy bulkApproveAll is kept
//   unchanged for backward compatibility, but the final gate
//   (generate.ts) treats an approval of unknown provenance as
//   non-explicit for materially unresolved pairs — so a legacy bulk
//   approval can never smuggle an unresolved item into a final.
// - Approval provenance: every approval records whether it came from
//   a bulk action or an explicit per-item review (ApprovalSource).
// - Editing a value or its evidence resets that pair's approval to
//   pending (resetApprovalOnEdit / applyAnswerEdit) and re-opens the
//   document to draft.
import type {
  CarriedForward,
  DocumentColumn,
  PerDocumentExtraction,
  ProvisionAnswer,
  ProvisionAnswers,
  R5Json,
} from './types';
import { citationIssues } from './validate';
import { hasDocumentedNaBasis, isFullDocumentType } from './types';

export type ReviewDecision = 'pending' | 'approved' | 'rejected';

/** Where an approval came from: a bulk action, or an explicit
 * per-item review. Only 'explicit' clears a materially unresolved
 * pair for final publication (see pairReadyForFinal). An approval
 * with no recorded source is treated as non-explicit — fail closed. */
export type ApprovalSource = 'bulk' | 'explicit';

/** Decision key for one (field, document) pair. */
export function pairKey(field: string, docIndex: number): string {
  return `${field}:${docIndex}`;
}

export function itemNeedsReview(
  answer: ProvisionAnswer | undefined,
  decision: ReviewDecision | undefined,
): boolean {
  if (!answer) return true;
  if (answer.status === 'notApplicable' && decision !== 'rejected') return false;
  return decision !== 'approved';
}

/** (field, document) pairs still needing review, as "field:docIndex" keys.
 * D1 F1 (v0.11.4): when the document columns are supplied, the examined
 * set is the document grid (0..docCount-1) — a position absent from the
 * stored array still needs review. Without columns the stored array is
 * the examined set, as before. */
export function remainingPairs(
  fields: string[],
  provisions: Record<string, ProvisionAnswers>,
  decisions: Record<string, ReviewDecision>,
  documentColumns?: DocumentColumn[],
): string[] {
  const out: string[] = [];
  for (const f of fields) {
    const answers = provisions[f] ?? [];
    const docCount =
      documentColumns && documentColumns.length > 0 ? documentColumns.length : answers.length;
    if (docCount === 0) {
      out.push(pairKey(f, 0));
      continue;
    }
    for (let i = 0; i < docCount; i++) {
      if (itemNeedsReview(answers[i], decisions[pairKey(f, i)])) out.push(pairKey(f, i));
    }
  }
  return out;
}

/** Fields with at least one document answer still needing review. */
export function remainingItems(
  fields: string[],
  provisions: Record<string, ProvisionAnswers>,
  decisions: Record<string, ReviewDecision>,
): string[] {
  const pairs = remainingPairs(fields, provisions, decisions);
  const fieldsOut: string[] = [];
  for (const p of pairs) {
    const f = p.slice(0, p.lastIndexOf(':'));
    if (!fieldsOut.includes(f)) fieldsOut.push(f);
  }
  return fieldsOut;
}

/** Bulk approve — "Approve all" (LEGACY, v0.4.9 semantics, kept for
 * backward compatibility): every (field, document) pair is set
 * approved, present / notApplicable / ambiguous / missing alike. A
 * missing item approved this way still renders as "— missing —" in the
 * .docx: approval means "I have looked at this and it may generate
 * as-is", never an invented value. Returns a NEW decisions map.
 *
 * Do NOT wire the Review "Approve all" button to this: it approves
 * unresolved material provisions in one click. The button must call
 * bulkApproveSafe, and the final gate (generate.ts) treats approvals
 * made here as non-explicit for materially unresolved pairs, so they
 * still block final publication. */
export function bulkApproveAll(
  fields: string[],
  provisions: Record<string, ProvisionAnswers>,
  decisions: Record<string, ReviewDecision>,
): Record<string, ReviewDecision> {
  const out = { ...decisions };
  for (const f of fields) {
    const answers = provisions[f] ?? [];
    if (answers.length === 0) {
      out[pairKey(f, 0)] = 'approved';
      continue;
    }
    answers.forEach((_a, i) => {
      out[pairKey(f, i)] = 'approved';
    });
  }
  return out;
}

/** Bulk approve — "Approve found only": only pairs whose answer status
 * is "present" are set approved. notApplicable pairs need no decision
 * (they never block), and ambiguous / missing pairs are left pending
 * for individual review. Existing decisions are preserved. Returns a
 * NEW decisions map. */
export function bulkApproveFound(
  fields: string[],
  provisions: Record<string, ProvisionAnswers>,
  decisions: Record<string, ReviewDecision>,
): Record<string, ReviewDecision> {
  const out = { ...decisions };
  for (const f of fields) {
    const answers = provisions[f] ?? [];
    answers.forEach((a, i) => {
      if (a.status === 'present') out[pairKey(f, i)] = 'approved';
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Defect A — carry-forward reconciliation.
// ---------------------------------------------------------------------------

/** The comparison input for unchanged / amended / superseded: the
 * extraction's normalized operative rule plus its conditions, falling
 * back to the operative text, then the value. Two documents state the
 * same rule when their keys are equal. Returns null when the
 * extraction carries no usable rule, text, or value at all — in that
 * case sameness cannot be established and nothing is claimed. */
export function comparisonKey(ext: PerDocumentExtraction): string | null {
  const rule = ext.normalized?.operativeRule ?? ext.operativeText ?? null;
  const ruleText =
    rule !== null && rule !== undefined && String(rule).trim() !== '' ? String(rule).trim() : null;
  const conditions = ext.normalized?.conditions ?? ext.conditions ?? [];
  const condText = (conditions ?? [])
    .map((c) => String(c).trim())
    .filter((c) => c !== '')
    .sort()
    .join(' | ');
  const valueText =
    ext.value !== null && ext.value !== undefined ? String(ext.value).trim() : '';
  if (!ruleText && !condText && !valueText) return null;
  return JSON.stringify([ruleText ?? valueText, condText]);
}

/** Affirmative evidence that the plan has NO such provision (defect A).
 * A notApplicable claim counts only when the extraction carries it:
 * the builder's `normalized.affirmativeEvidence` statement, or quoted
 * supporting text (operativeText, sourceText, or the citation text)
 * saying what shows the absence — e.g. the full plan document's
 * benefit-formula list has no cash-balance formula. Silence — no
 * text at all — is not evidence. */
export function hasAffirmativeAbsenceEvidence(ext: PerDocumentExtraction): boolean {
  const ev = ext.normalized?.affirmativeEvidence;
  if (ev !== null && ev !== undefined && String(ev).trim() !== '') return true;
  for (const text of [ext.operativeText, ext.sourceText, ext.citation?.text]) {
    if (text !== null && text !== undefined && String(text).trim() !== '') return true;
  }
  return false;
}

function citationFromExtraction(ext: PerDocumentExtraction): ProvisionAnswer['citation'] {
  const c = ext.citation;
  if (!c) return null;
  return {
    document: c.document ?? null,
    page: c.page ?? null,
    section: c.section ?? null,
    imageViewerDocumentNumber: c.imageViewerDocumentNumber ?? null,
    text: c.text ?? ext.sourceText ?? null,
    effectiveDate: c.effectiveDate ?? null,
  };
}

function auditFromExtraction(ext: PerDocumentExtraction): string[] {
  const c = ext.citation;
  const code = `D${ext.documentIndex + 1}`;
  if (c?.section) return [`${code} §${c.section}${c.page !== null && c.page !== undefined ? ` p${c.page}` : ''}`];
  if (c?.document) return [`${code}: ${c.document}`];
  return [`${code}: reconciled`];
}

/** Reconcile one provision across its documents (oldest first).
 * Consumes the extraction builder's per-document output and returns
 * one answer per document, each with a lifecycle status and — when
 * the value was carried forward — a trace to the source document.
 *
 * Rules (plan-summary-rules.txt, 2023-08-03: the first column is the
 * oldest full plan document; later columns are amendments with
 * significant changes; "N/A" is for when the PLAN does not contain a
 * provision):
 * - D1 (or the first document that states the provision) sets the
 *   governing rule: lifecycle 'unchanged'.
 * - A later document with the same operative rule + conditions:
 *   'unchanged'. A later document with a different rule: 'amended',
 *   and every earlier answer that carried the old rule becomes
 *   'superseded' (it governed until this document replaced it).
 * - A later document silent about the provision (extraction
 *   'missing'): the governing rule carries forward — status 'present',
 *   the governing value, lifecycle 'unchanged', carriedForward tracing
 *   to the governing document. Silence is never N/A and never a new
 *   missing cell when the provision still governs.
 * - 'notApplicable' ONLY with affirmative evidence (see
 *   hasAffirmativeAbsenceEvidence). A bare N/A claim with no evidence
 *   is downgraded: when a governing rule exists it is ignored and the
 *   rule carries forward; when none exists the answer becomes
 *   'missing' with a note saying why. An evidenced N/A that ends a
 *   governing rule (the provision was removed) supersedes the earlier
 *   rule; an evidenced N/A with no governing rule starts a carried
 *   N/A, so later silent amendments carry the N/A forward too. The
 *   answer keeps the extraction's `naBasis` (v0.10.0, defect 4), and
 *   a carried-forward N/A keeps the governing claim's basis, so the
 *   final gate can check the basis from the answer alone. An N/A
 *   claimed for a document that was not read at all (`notRead`) is
 *   downgraded to missing the same way: an unread document proves
 *   nothing about absence.
 * - 'ambiguous' stays ambiguous, lifecycle 'missing' (this document
 *   contributes no established rule), and never changes the governing
 *   rule. Ambiguity is within one document only.
 * - A missing value is safer than an incorrect one: when the
 *   extraction gives no usable rule, text, or value, the answer is
 *   'missing', never a guessed rule. */
export function reconcileProvision(
  field: string,
  extractions: PerDocumentExtraction[],
): ProvisionAnswers {
  const docs = [...extractions].sort((a, b) => a.documentIndex - b.documentIndex);
  const out: ProvisionAnswers = [];
  // The governing rule: its comparison key, source document, and value.
  let governing: {
    key: string;
    documentIndex: number;
    document: string;
    value: string | number | null;
    citation: ProvisionAnswer['citation'];
  } | null = null;
  // The governing "no such provision" claim, when the plan has none.
  // Its naBasis travels with it: a carried-forward N/A keeps the
  // basis the governing document's claim was made on, so the final
  // gate can check it from the answer alone (v0.10.0, defect 4 —
  // the port in pipeline.js already carried it; this port dropped
  // it and leaned on the note fallback instead).
  let governingNA: {
    documentIndex: number;
    document: string;
    citation: ProvisionAnswer['citation'];
    naBasis: ProvisionAnswer['naBasis'];
  } | null = null;

  // When a later document replaces the governing rule — or the
  // governing "no such provision" claim — every earlier answer that
  // carried it becomes 'superseded'. It governed until replaced; the
  // value is still shown, only the lifecycle records the replacement.
  const markEarlierUnchangedSuperseded = () => {
    for (const a of out) {
      if (a.lifecycle === 'unchanged' || a.lifecycle === 'notApplicable') a.lifecycle = 'superseded';
    }
  };

  for (const ext of docs) {
    const docLabel = `D${ext.documentIndex + 1}`;
    const docName = ext.citation?.document ?? docLabel;
    const base: ProvisionAnswer = {
      status: ext.status,
      value: ext.value,
      citation: citationFromExtraction(ext),
      note: null,
      audit: auditFromExtraction(ext),
      naBasis: ext.naBasis ?? null,
    };

    if (ext.status === 'present') {
      const key = comparisonKey(ext);
      if (key === null) {
        out.push({
          ...base,
          status: 'missing',
          value: null,
          lifecycle: 'missing',
          note: 'Extraction gave no usable rule or value — treated as missing, never guessed.',
        });
        continue;
      }
      if (governingNA) {
        // The provision did not exist; this document adds it.
        markEarlierUnchangedSuperseded();
        governingNA = null;
        governing = { key, documentIndex: ext.documentIndex, document: docName, value: ext.value, citation: base.citation };
        out.push({
          ...base,
          lifecycle: 'amended',
          note: 'Provision added by this document; earlier documents record no such provision.',
        });
        continue;
      }
      if (!governing) {
        governing = { key, documentIndex: ext.documentIndex, document: docName, value: ext.value, citation: base.citation };
        out.push({ ...base, lifecycle: 'unchanged' });
        continue;
      }
      if (key === governing.key) {
        out.push({ ...base, lifecycle: 'unchanged' });
        continue;
      }
      markEarlierUnchangedSuperseded();
      governing = { key, documentIndex: ext.documentIndex, document: docName, value: ext.value, citation: base.citation };
      out.push({ ...base, lifecycle: 'amended' });
      continue;
    }

    if (ext.status === 'notApplicable') {
      // An unread document proves nothing about absence either: an
      // N/A claimed for a document that was not read at all is
      // downgraded to missing, like a bare claim with no evidence
      // (v0.10.0, defect 4 — mirrors the notRead guard on the
      // 'missing' branch below and the pipeline.js port).
      if (ext.notRead) {
        out.push({
          ...base,
          status: 'missing',
          value: null,
          lifecycle: 'missing',
          note: 'This document was not read (no text extracted) — an N/A claim for an unread document proves nothing; treated as missing.',
        });
        continue;
      }
      if (!hasAffirmativeAbsenceEvidence(ext)) {
        // Silence, or a bare claim, is not proof the plan has no such
        // provision. With a governing rule the claim is ignored and
        // the rule carries forward; without one the answer is missing.
        if (governing) {
          const cf: CarriedForward = {
            fromDocumentIndex: governing.documentIndex,
            fromDocument: governing.document,
            value: governing.value,
          };
          out.push({
            status: 'present',
            value: governing.value,
            citation: governing.citation,
            note: `N/A claimed without affirmative evidence — ignored; the rule from D${governing.documentIndex + 1} still governs.`,
            audit: auditFromExtraction(ext),
            lifecycle: 'unchanged',
            carriedForward: cf,
          });
        } else if (governingNA) {
          const cf: CarriedForward = {
            fromDocumentIndex: governingNA.documentIndex,
            fromDocument: governingNA.document,
            value: 'N/A',
          };
          out.push({
            status: 'notApplicable',
            value: 'N/A',
            citation: governingNA.citation ?? base.citation,
            note: 'N/A claimed without affirmative evidence — carried forward from the governing document instead.',
            audit: auditFromExtraction(ext),
            lifecycle: 'notApplicable',
            naBasis: governingNA.naBasis ?? null,
            carriedForward: cf,
          });
        } else {
          out.push({
            ...base,
            status: 'missing',
            value: null,
            lifecycle: 'missing',
            note: 'N/A claimed without affirmative evidence — treated as missing. Silence does not prove the plan has no such provision.',
          });
        }
        continue;
      }
      // Evidenced N/A: the plan has no such provision.
      if (governing) markEarlierUnchangedSuperseded();
      governing = null;
      if (!governingNA) {
        governingNA = { documentIndex: ext.documentIndex, document: docName, citation: base.citation, naBasis: ext.naBasis ?? null };
      }
      out.push({ ...base, value: 'N/A', lifecycle: 'notApplicable' });
      continue;
    }

    if (ext.status === 'missing') {
      // A document that was not read at all (no text extracted, so
      // the scraper produced no record for this field) is silent
      // about nothing: its provisions stay missing and nothing is
      // carried forward into it. Carry-forward is only for a document
      // that was read and says nothing about the provision. (v0.9.0,
      // E13; mirrors pipeline.js.)
      if (ext.notRead) {
        out.push({
          ...base,
          value: null,
          lifecycle: 'missing',
          note: 'This document was not read (no text extracted) — the provision is unknown for this document; nothing carried forward.',
        });
        continue;
      }
      if (governing) {
        const cf: CarriedForward = {
          fromDocumentIndex: governing.documentIndex,
          fromDocument: governing.document,
          value: governing.value,
        };
        out.push({
          status: 'present',
          value: governing.value,
          citation: governing.citation,
          note: `Carried forward: this document is silent about the provision; the rule from D${governing.documentIndex + 1} still governs.`,
          audit: auditFromExtraction(ext),
          lifecycle: 'unchanged',
          carriedForward: cf,
        });
        continue;
      }
      if (governingNA) {
        const cf: CarriedForward = {
          fromDocumentIndex: governingNA.documentIndex,
          fromDocument: governingNA.document,
          value: 'N/A',
        };
        out.push({
          status: 'notApplicable',
          value: 'N/A',
          citation: governingNA.citation ?? base.citation,
          note: `Carried forward: no such provision in the governing document; this document is silent.`,
          audit: auditFromExtraction(ext),
          lifecycle: 'notApplicable',
          naBasis: governingNA.naBasis ?? null,
          carriedForward: cf,
        });
        continue;
      }
      out.push({ ...base, value: null, lifecycle: 'missing' });
      continue;
    }

    // 'ambiguous': keep the ambiguity, contribute no rule, change nothing.
    const altNote =
      ext.alternatives && ext.alternatives.length > 0
        ? `Ambiguous in this document only — alternatives: ${ext.alternatives.join('; ')}. Needs explicit review.`
        : 'Ambiguous in this document only — needs explicit review.';
    out.push({
      ...base,
      lifecycle: 'missing',
      note: altNote,
    });
  }
  void field;
  return out;
}

// ---------------------------------------------------------------------------
// Defect C — safe approval controls.
// ---------------------------------------------------------------------------

/** Short reason a pair was skipped by bulkApproveSafe (STE 100). */
export function unresolvedReason(
  answer: ProvisionAnswer | undefined,
  documentColumn?: DocumentColumn,
): string {
  if (!answer) return 'missing — no answer for this document';
  if (answer.status === 'missing') return 'missing — needs explicit review';
  if (answer.status === 'ambiguous') return 'ambiguous — needs explicit review';
  if (answer.lifecycle === 'missing') return 'no usable rule — needs explicit review';
  const issues = citationIssues(answer, documentColumn);
  if (issues.length > 0) return issues[0].message;
  return 'needs explicit review';
}

/** A pair is materially unresolved when final publication needs a
 * human's explicit look, not a bulk click: the answer is missing or
 * ambiguous, the reconciliation found no usable rule, or the citation
 * is incomplete (including a page-unknown citation that has not been
 * verified). A present answer with a complete citation is not
 * materially unresolved. */
export function isMateriallyUnresolved(
  answer: ProvisionAnswer | undefined,
  documentColumn?: DocumentColumn | null,
): boolean {
  if (!answer) return true;
  if (answer.status === 'missing' || answer.status === 'ambiguous') return true;
  if (answer.lifecycle === 'missing') return true;
  if (answer.status === 'present') {
    return citationIssues(answer, documentColumn).length > 0;
  }
  return false;
}

export interface BulkApproveSafeResult {
  decisions: Record<string, ReviewDecision>;
  approvalSource: Record<string, ApprovalSource>;
  approved: string[];
  skipped: Array<{ key: string; reason: string }>;
}

/** Bulk approve — the "Approve all" button (v1.4.0, defect C).
 * Approves ONLY pairs a bulk click may approve: present answers with
 * a complete citation. It SKIPS every missing, ambiguous, or
 * unsupported pair — those need explicit per-item review — and it
 * leaves notApplicable pairs unmarked (they need no decision).
 * Existing decisions and approval sources are preserved, and nothing
 * is mutated. Returns the new maps plus the approved keys and the
 * skipped keys with a short reason each, so the UI can list what
 * still needs review. */
export function bulkApproveSafe(
  fields: string[],
  provisions: Record<string, ProvisionAnswers>,
  decisions: Record<string, ReviewDecision>,
  approvalSource: Record<string, ApprovalSource> = {},
  documentColumns: DocumentColumn[] = [],
): BulkApproveSafeResult {
  const next = { ...decisions };
  const nextSource = { ...approvalSource };
  const approved: string[] = [];
  const skipped: Array<{ key: string; reason: string }> = [];
  for (const f of fields) {
    const answers = provisions[f] ?? [];
    // D1 F1 (v0.11.4): the examined set is the document grid when the
    // columns are supplied — an absent position is listed as skipped,
    // so Review shows it as needing explicit review. Without columns
    // the stored array is the examined set, as before.
    const docCount = documentColumns.length > 0 ? documentColumns.length : answers.length;
    if (docCount === 0) {
      skipped.push({ key: pairKey(f, 0), reason: 'missing — no answer for any document' });
      continue;
    }
    for (let i = 0; i < docCount; i++) {
      const a = answers[i];
      const key = pairKey(f, i);
      if (next[key] === 'approved' || next[key] === 'rejected') continue; // keep any recorded decision, never overwrite a reject
      if (!a) {
        skipped.push({ key, reason: 'missing — no answer for this document' });
        continue;
      }
      if (a.status === 'notApplicable') continue; // needs no decision
      if (isMateriallyUnresolved(a, documentColumns[i])) {
        skipped.push({ key, reason: unresolvedReason(a, documentColumns[i]) });
        continue;
      }
      next[key] = 'approved';
      nextSource[key] = 'bulk';
      approved.push(key);
    }
  }
  return { decisions: next, approvalSource: nextSource, approved, skipped };
}

/** Approve one pair by explicit per-item review. Records the source
 * as 'explicit', which is what clears a materially unresolved pair
 * for final publication. Returns NEW maps. */
export function approvePairExplicitly(
  decisions: Record<string, ReviewDecision>,
  approvalSource: Record<string, ApprovalSource>,
  field: string,
  docIndex: number,
): { decisions: Record<string, ReviewDecision>; approvalSource: Record<string, ApprovalSource> } {
  const key = pairKey(field, docIndex);
  return {
    decisions: { ...decisions, [key]: 'approved' },
    approvalSource: { ...approvalSource, [key]: 'explicit' },
  };
}

/** Reset one pair's approval to pending after its value or its
 * evidence was edited (defect C: stale approvals). The approval
 * source goes with it. Returns NEW maps. */
export function resetApprovalOnEdit(
  decisions: Record<string, ReviewDecision>,
  approvalSource: Record<string, ApprovalSource>,
  field: string,
  docIndex: number,
): { decisions: Record<string, ReviewDecision>; approvalSource: Record<string, ApprovalSource> } {
  const key = pairKey(field, docIndex);
  const next: Record<string, ReviewDecision> = { ...decisions, [key]: 'pending' };
  const nextSource = { ...approvalSource };
  delete nextSource[key];
  return { decisions: next, approvalSource: nextSource };
}

/** Apply an edited answer for one pair: replaces the answer, resets
 * that pair's approval to pending, and re-opens the document to
 * draft (a final document never survives an edit). The one
 * authoritative adoption date is kept: an edited adoptionDate answer
 * that is a real ISO date also sets the matching document column's
 * adoptionDate (OPEN_ITEMS.md §14); a non-date value leaves the
 * column alone. Returns new data and maps; the input is untouched. */
export function applyAnswerEdit(
  data: R5Json,
  decisions: Record<string, ReviewDecision>,
  approvalSource: Record<string, ApprovalSource>,
  field: string,
  docIndex: number,
  newAnswer: ProvisionAnswer,
): {
  data: R5Json;
  decisions: Record<string, ReviewDecision>;
  approvalSource: Record<string, ApprovalSource>;
} {
  const reset = resetApprovalOnEdit(decisions, approvalSource, field, docIndex);
  const provisions: Record<string, ProvisionAnswers> = {};
  for (const [f, answers] of Object.entries(data.provisions)) {
    const list = [...answers];
    if (f === field) {
      while (list.length <= docIndex) {
        list.push({ status: 'missing', value: null, citation: null, note: null, audit: [] });
      }
      list[docIndex] = { ...newAnswer };
    }
    provisions[f] = list;
  }
  if (!(field in provisions)) {
    const list: ProvisionAnswers = [];
    while (list.length <= docIndex) {
      list.push({ status: 'missing', value: null, citation: null, note: null, audit: [] });
    }
    list[docIndex] = { ...newAnswer };
    provisions[field] = list;
  }
  const documentColumns = data.documentColumns.map((c) => ({ ...c }));
  if (
    field === 'adoptionDate' &&
    newAnswer.status === 'present' &&
    typeof newAnswer.value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(newAnswer.value) &&
    documentColumns[docIndex]
  ) {
    documentColumns[docIndex] = { ...documentColumns[docIndex], adoptionDate: newAnswer.value };
  }
  return {
    data: { ...data, provisions, documentColumns, documentStatus: 'draft' },
    decisions: reset.decisions,
    approvalSource: reset.approvalSource,
  };
}

/** True when one pair may go into a FINAL document: approved, and —
 * when it is materially unresolved — approved by explicit per-item
 * review, not by a bulk click or an approval of unknown provenance.
 * A hard citation defect (missing document, section, supporting text,
 * or effective date) blocks final even after explicit approval: it
 * must be fixed by an edit. A page-unknown citation blocks final
 * until the reviewer verifies it (citationVerified) or an edit
 * supplies the page. An N/A pair is ready only with a documented
 * basis AND — for a document search, or a legacy basis with no
 * structured naBasis — a source document confirmed read in full
 * (v0.10.0, defect 4: `documentColumn.readComplete`). An explicit
 * quoted sentence needs no confirmation. When no column is supplied
 * the v0.9.0 basis-only rule applies; the final gate always supplies
 * the column (see generate.ts finalBlockers). */
export function pairReadyForFinal(
  answer: ProvisionAnswer | undefined,
  decision: ReviewDecision | undefined,
  source: ApprovalSource | undefined,
  documentColumn?: DocumentColumn | null,
): boolean {
  if (!answer) return false;
  if (answer.status === 'notApplicable' && decision !== 'rejected') return hasDocumentedNaBasis(answer, documentColumn);
  if (decision !== 'approved') return false;
  if (
    (answer.status === 'present' || answer.status === 'ambiguous') &&
    citationIssues(answer, documentColumn).length > 0
  ) {
    return false;
  }
  if (isMateriallyUnresolved(answer, documentColumn) && source !== 'explicit') return false;
  return true;
}

// ---------------------------------------------------------------------------
// v0.11.0 (P1 document classification + P1 minor amendments).
// ---------------------------------------------------------------------------

/** Pairs whose approval a document-type change invalidates: every
 * pair of the reclassified document itself, plus every pair in any
 * document whose value was carried forward from it (the governing
 * rule may no longer govern) and every carried-forward N/A whose
 * basis came from it. Returns the invalidated keys in field order.
 * The type change can also move the document into or out of the
 * footnote list, so its own pairs are invalidated even when the type
 * change looks small — the column the pair was reviewed in may no
 * longer exist. */
export function invalidatedPairsForDocumentChange(
  provisions: Record<string, ProvisionAnswers>,
  docIndex: number,
): string[] {
  const out: string[] = [];
  for (const [field, answers] of Object.entries(provisions)) {
    (answers ?? []).forEach((a, i) => {
      if (i === docIndex) {
        out.push(pairKey(field, i));
        return;
      }
      if (a?.carriedForward && a.carriedForward.fromDocumentIndex === docIndex) {
        out.push(pairKey(field, i));
      }
    });
  }
  return out;
}

/** Invalidate the approvals affected by a document-type change
 * (defect C pattern: an edit resets approval to pending). Returns
 * NEW maps plus the invalidated keys; inputs are untouched. */
export function invalidateApprovalsForDocumentChange(
  decisions: Record<string, ReviewDecision>,
  approvalSource: Record<string, ApprovalSource>,
  provisions: Record<string, ProvisionAnswers>,
  docIndex: number,
): {
  decisions: Record<string, ReviewDecision>;
  approvalSource: Record<string, ApprovalSource>;
  invalidated: string[];
} {
  const invalidated = invalidatedPairsForDocumentChange(provisions, docIndex);
  const next: Record<string, ReviewDecision> = { ...decisions };
  const nextSource = { ...approvalSource };
  for (const key of invalidated) {
    next[key] = 'pending';
    delete nextSource[key];
  }
  return { decisions: next, approvalSource: nextSource, invalidated };
}

export interface DocumentTypeChangeResult {
  data: R5Json;
  decisions: Record<string, ReviewDecision>;
  approvalSource: Record<string, ApprovalSource>;
  invalidated: string[];
  /** Audit entry for the change (old type, new type, ordering before
   * and after). The caller records it in the audit log. */
  auditEntry: {
    docIndex: number;
    documentName: string;
    field: string;
    from: string | null;
    to: string;
    orderedBefore: number[];
    orderedAfter: number[];
    footnoteBefore: string[];
    footnoteAfter: string[];
    excludedBefore: string[];
    excludedAfter: string[];
  } | null;
}

/** Apply a document-type correction (v0.11.0, P1 document
 * classification). The type selector writes here — never anywhere
 * else — so the correction is made once and flows everywhere
 * (single-entry rule):
 * - the column's type is replaced (the new type must already be a
 *   vocabulary value; this function never coins or normalizes one —
 *   the caller validates it with ordering.js reclassifyDocument and
 *   passes that call's `columns` and `orderResult` in);
 * - ordering, reconciliation, and N/A classification are recalculated
 *   from the new columns: the caller passes the recomputed
 *   `orderResult` (ordering.js), and this function re-derives every
 *   document-search N/A basis for the reclassified document — a
 *   full-plan type establishes the basis, an amendment (or other
 *   non-full type) un-establishes it — so a reclassified amendment
 *   that becomes a full plan document can now stand on its search,
 *   and a full plan demoted to an amendment can no longer do so;
 * - every approval the change affects is invalidated (see
 *   invalidatedPairsForDocumentChange), and the document re-opens
 *   to draft.
 * The full governing-provision lifecycle recomputation (which
 * provisions the document now governs, carries forward, or
 * supersedes) needs the extraction records, so it is NOT done here:
 * the caller re-runs the scraper after this call. What this function
 * guarantees is that no stale approval or stale N/A basis survives
 * the type change. Returns new data and maps; inputs are untouched.
 * A no-op (same type) still returns the data unchanged with an empty
 * invalidated list. */
export function applyDocumentTypeChange(
  data: R5Json,
  decisions: Record<string, ReviewDecision>,
  approvalSource: Record<string, ApprovalSource>,
  docIndex: number,
  newColumns: DocumentColumn[],
  orderResult: {
    ordered: number[];
    footnoteDocuments: Array<{ documentName: string }>;
    excluded: Array<{ documentName: string }>;
  } | null,
  auditEntry?: DocumentTypeChangeResult['auditEntry'],
): DocumentTypeChangeResult {
  const col = data.documentColumns[docIndex];
  if (!col) {
    return { data, decisions, approvalSource, invalidated: [], auditEntry: null };
  }
  const oldType = col.documentType ?? null;
  const newType = newColumns[docIndex]?.documentType ?? oldType;
  const established = isFullDocumentType(newType);
  const provisions: Record<string, ProvisionAnswers> = {};
  for (const [field, answers] of Object.entries(data.provisions)) {
    provisions[field] = (answers ?? []).map((a, i) => {
      if (!a) return a;
      // Re-derive the N/A basis for this document and for any answer
      // carried forward from it: the basis was recorded under the old
      // type, and its established-ness follows the NEW type.
      const fromThisDoc = i === docIndex || a.carriedForward?.fromDocumentIndex === docIndex;
      if (fromThisDoc && a.status === 'notApplicable' && a.naBasis && a.naBasis.kind === 'documentSearch') {
        return { ...a, naBasis: { ...a.naBasis, documentTypeEstablished: established } };
      }
      return a;
    });
  }
  const documentColumns = newColumns.map((c) => ({ ...c }));
  const invalidated = invalidateApprovalsForDocumentChange(decisions, approvalSource, data.provisions, docIndex);
  // The ordering audit entry comes from ordering.js reclassifyDocument
  // (it knows the ordering before the change); when the caller did
  // not supply one, record the after-ordering only and leave the
  // before-lists empty rather than inventing them.
  const entry = auditEntry ?? {
    docIndex,
    documentName: col.documentName,
    field: 'documentType',
    from: oldType,
    to: newType,
    orderedBefore: [],
    orderedAfter: orderResult ? [...orderResult.ordered] : [],
    footnoteBefore: [],
    footnoteAfter: orderResult ? orderResult.footnoteDocuments.map((f) => f.documentName) : [],
    excludedBefore: [],
    excludedAfter: orderResult ? orderResult.excluded.map((e) => e.documentName) : [],
  };
  return {
    data: { ...data, provisions, documentColumns, documentStatus: 'draft' },
    decisions: invalidated.decisions,
    approvalSource: invalidated.approvalSource,
    invalidated: invalidated.invalidated,
    auditEntry: entry,
  };
}

/** Final-publication blockers from uncertain amendment materiality
 * (v0.11.0, P1 minor amendments): an amendment whose materiality is
 * uncertain — contradictory flags, or flagged uncertain without a
 * confirmed classification — blocks final until the reviewer
 * confirms whether the change is minor (footnote) or significant
 * (column). Never footnoted on a guess, never waved through. */
export function materialityUncertainBlockers(data: R5Json): Array<{ key: string; reason: string }> {
  const out: Array<{ key: string; reason: string }> = [];
  (data.documentColumns ?? []).forEach((col, i) => {
    if (!col || col.documentType !== 'amendment') return;
    const minor = col.minorChange === true;
    const significant = col.significantChange === true;
    const uncertain =
      (col.materialityUncertain === true && col.materialityConfirmed !== true) || (minor && significant);
    if (uncertain) {
      out.push({
        key: `document:${i}`,
        reason: `${col.documentName || 'D' + (i + 1)}: materiality uncertain — confirm whether the change is minor (footnote) or significant (column) before final publication.`,
      });
    }
  });
  return out;
}
