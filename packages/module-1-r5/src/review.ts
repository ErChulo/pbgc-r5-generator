// Review gate (pure, tested): an item is done when it is approved, or
// when its status is notApplicable and it has not been rejected.
// Everything else — present / missing / ambiguous and not yet approved —
// blocks Generate.
import type { ProvisionAnswer } from './types';

export type ReviewDecision = 'pending' | 'approved' | 'rejected';

export function itemNeedsReview(
  answer: ProvisionAnswer | undefined,
  decision: ReviewDecision | undefined,
): boolean {
  if (!answer) return true;
  if (answer.status === 'notApplicable' && decision !== 'rejected') return false;
  return decision !== 'approved';
}

export function remainingItems(
  fields: string[],
  provisions: Record<string, ProvisionAnswer>,
  decisions: Record<string, ReviewDecision>,
): string[] {
  return fields.filter((f) => itemNeedsReview(provisions[f], decisions[f]));
}
