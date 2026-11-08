// GUI workspace smoke tests: the workflow data the UI is built on.
// (Component rendering is exercised in Storybook; see .storybook/.)
import { describe, expect, it } from 'vitest';
import { DEMO_R5_JSON, ITEM_QUESTIONS, validateR5Json } from '@pbgc/module-1-r5';

describe('r5-gui workflow data', () => {
  it('review queue has exactly 61 items', () => {
    expect(ITEM_QUESTIONS).toHaveLength(61);
    expect(new Set(ITEM_QUESTIONS.map((q) => q.field)).size).toBe(61);
  });
  it('demo case validates, so Try the demo can load it', () => {
    expect(validateR5Json(DEMO_R5_JSON).valid).toBe(true);
    expect(DEMO_R5_JSON.documentColumns).toHaveLength(3);
  });
});
