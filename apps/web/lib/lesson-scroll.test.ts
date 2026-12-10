import { describe, expect, it } from 'vitest';

import { revealDelta } from './lesson-scroll';

// A phone's scroller from 0 down to the action bar's top at 700.
const view = { top: 0, bottom: 700 };

describe('revealDelta', () => {
  it('lifts a line revealed under the action bar to just above it', () => {
    expect(revealDelta({ top: 690, bottom: 760 }, view)).toBe(72);
  });

  it('brings the newest line back after the learner scrolled up to reread', () => {
    expect(revealDelta({ top: 1400, bottom: 1470 }, view)).toBe(782);
  });

  it('leaves a line already in full view where it is', () => {
    expect(revealDelta({ top: 300, bottom: 370 }, view)).toBe(0);
  });

  it('shows the start of a line taller than the room above the bar', () => {
    expect(revealDelta({ top: 650, bottom: 1500 }, view)).toBe(638);
  });
});
