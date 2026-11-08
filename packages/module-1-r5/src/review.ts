// Review gate (pure, tested), per-document (v1.1.0).
// Decisions are keyed "field:docIndex" (e.g. "accrualFactor:1" = the D2
// answer for the accrual factor). An item (field) is done when every one
// of its document answers is approved, or is notApplicable and not
// rejected. Everything else — present / missing / ambiguous and not yet
// approved — blocks Generate. A document column whose value is identical
// to the previous document's ("same") is still reviewed on its own:
// the reviewer approves the value once per column, because each column
// carries its own citation.
import type { ProvisionAnswer, ProvisionAnswers } from './types';

export type ReviewDecision = 'pending' | 'approved' | 'rejected';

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

/** (field, document) pairs still needing review, as "field:docIndex" keys. */
export function remainingPairs(
  fields: string[],
  provisions: Record<string, ProvisionAnswers>,
  decisions: Record<string, ReviewDecision>,
): string[] {
  const out: string[] = [];
  for (const f of fields) {
    const answers = provisions[f] ?? [];
    if (answers.length === 0) {
      out.push(pairKey(f, 0));
      continue;
    }
    answers.forEach((a, i) => {
      if (itemNeedsReview(a, decisions[pairKey(f, i)])) out.push(pairKey(f, i));
    });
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

/** Bulk approve — "Approve all": every (field, document) pair is set
 * approved, present / notApplicable / ambiguous / missing alike. A
 * missing item approved this way still renders as "— missing —" in the
 * .docx: approval means "I have looked at this and it may generate
 * as-is", never an invented value. Returns a NEW decisions map. */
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
