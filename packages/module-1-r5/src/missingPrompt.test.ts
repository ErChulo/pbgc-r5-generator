// Tests for the missing-items scraper prompt (missingPrompt.js).
// Data here is INVENTED (Riverbend demo, synthetic) — the prompt is
// generated from whatever state the scraper left, and these cover the
// grouping, the exact-missing-items rule, and the no-missing case.
import { describe, expect, it } from 'vitest';
import { missingItemsCollect, missingItemsBuildPrompt } from './missingPrompt.js';
import { ITEM_QUESTIONS } from './provisionRows';
import { DEMO_R5_JSON } from './demo';

const TEMPLATE = [
  '# Missing-items prompt (test template)',
  'Answer ONLY the {{MISSING_COUNT}} item(s) below.',
  '',
  '{{MISSING_ITEMS}}',
  '',
  'Rules: cite every present answer; never guess.',
  '',
].join('\n');

function missingAns() {
  return { status: 'missing', value: null, citation: null, note: null, audit: ['test: missing'] };
}

/* Demo data with chosen slots forced to missing. The demo has 3 document
   columns (D1, D2, D3); every other slot stays as the demo left it. */
function stateWithMissing(pairs) {
  const d = JSON.parse(JSON.stringify(DEMO_R5_JSON));
  pairs.forEach(([field, di]) => { d.provisions[field][di] = missingAns(); });
  return d;
}

describe('missing-items prompt', () => {
  it('collects exactly the missing (field, document) pairs', () => {
    const d = stateWithMissing([['adoptionDate', 0], ['compensationUsed', 0], ['mandatoryEECContributions', 1]]);
    const found = missingItemsCollect(d, ITEM_QUESTIONS);
    expect(found.total).toBe(3);
    expect(found.pairs).toEqual([
      { field: 'adoptionDate', docIndex: 0 },
      { field: 'compensationUsed', docIndex: 0 },
      { field: 'mandatoryEECContributions', docIndex: 1 },
    ]);
  });
  it('groups the listed items by document, oldest first', () => {
    const d = stateWithMissing([['adoptionDate', 0], ['compensationUsed', 0], ['mandatoryEECContributions', 1]]);
    const found = missingItemsCollect(d, ITEM_QUESTIONS);
    expect(found.byDoc.length).toBe(2);
    expect(found.byDoc[0].docIndex).toBe(0);
    expect(found.byDoc[0].items.map((i) => i.field)).toEqual(['adoptionDate', 'compensationUsed']);
    expect(found.byDoc[1].docIndex).toBe(1);
    expect(found.byDoc[1].items.map((i) => i.field)).toEqual(['mandatoryEECContributions']);
    expect(found.byDoc[0].docName).toContain('Riverbend');
  });
  it('lists a field under every document where it is missing', () => {
    const d = stateWithMissing([['lateRetirementAdjustment', 0], ['lateRetirementAdjustment', 2]]);
    const found = missingItemsCollect(d, ITEM_QUESTIONS);
    expect(found.total).toBe(2);
    expect(found.byDoc.map((b) => b.docIndex)).toEqual([0, 2]);
  });
  it('counts an absent slot as missing, never guessed', () => {
    const d = JSON.parse(JSON.stringify(DEMO_R5_JSON));
    delete d.provisions.topHeavy; // no entry at all
    d.provisions.piaOffset = [d.provisions.piaOffset[0]]; // short array: D2, D3 absent
    const found = missingItemsCollect(d, ITEM_QUESTIONS);
    const topHeavy = found.pairs.filter((p) => p.field === 'topHeavy');
    expect(topHeavy.length).toBe(3);
    const pia = found.pairs.filter((p) => p.field === 'piaOffset');
    expect(pia).toEqual([{ field: 'piaOffset', docIndex: 1 }, { field: 'piaOffset', docIndex: 2 }]);
  });
  it('generated prompt contains exactly the missing items, none of the found ones', () => {
    const d = stateWithMissing([['adoptionDate', 0], ['compensationUsed', 0], ['mandatoryEECContributions', 1]]);
    const prompt = missingItemsBuildPrompt(TEMPLATE, d, ITEM_QUESTIONS);
    expect(prompt).toContain('### Document D1');
    expect(prompt).toContain('### Document D2');
    expect(prompt).not.toContain('### Document D3');
    expect(prompt).toContain('1) What is the Adoption Date of the document? [adoptionDate]');
    expect(prompt).toContain('22) What compensation is used in the accrued benefit formula? [compensationUsed]');
    expect(prompt).toContain('48) If the plan has Mandatory Employee Contributions (EEC), how the plan defines its Contributions? [mandatoryEECContributions]');
    // Found items must not be listed: accrual factor (item 20) is present in the demo.
    expect(prompt).not.toContain('[accrualFactor]');
    expect(prompt).not.toContain('[normalRetirementAgeService]');
  });
  it('fills the count placeholder with the pair count', () => {
    const d = stateWithMissing([['adoptionDate', 0], ['compensationUsed', 0], ['mandatoryEECContributions', 1]]);
    const prompt = missingItemsBuildPrompt(TEMPLATE, d, ITEM_QUESTIONS);
    expect(prompt).toContain('Answer ONLY the 3 item(s) below.');
    expect(prompt).not.toContain('{{MISSING_COUNT}}');
    expect(prompt).not.toContain('{{MISSING_ITEMS}}');
  });
  it('returns null when nothing is missing', () => {
    const prompt = missingItemsBuildPrompt(TEMPLATE, JSON.parse(JSON.stringify(DEMO_R5_JSON)), ITEM_QUESTIONS);
    expect(prompt).toBeNull();
  });
  it('returns null on an empty template', () => {
    const d = stateWithMissing([['adoptionDate', 0]]);
    expect(missingItemsBuildPrompt('', d, ITEM_QUESTIONS)).toBeNull();
    expect(missingItemsBuildPrompt(null, d, ITEM_QUESTIONS)).toBeNull();
  });
  it('appends the list when the template has no placeholder', () => {
    const d = stateWithMissing([['adoptionDate', 0]]);
    const prompt = missingItemsBuildPrompt('Plain template, no placeholder.', d, ITEM_QUESTIONS);
    expect(prompt).toContain('Plain template, no placeholder.');
    expect(prompt).toContain('[adoptionDate]');
  });
});
