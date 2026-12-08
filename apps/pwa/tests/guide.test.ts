import { describe, expect, it } from 'vitest';
import { firstStepItems } from '../src/features/guide/firstSteps';
import {
  BUBBLE_GAP,
  SCREEN_MARGIN,
  buildTourSteps,
  placeBubble,
  presentSteps,
} from '../src/features/guide/tourSteps';

const viewport = { width: 390, height: 844 };
const bubble = { width: 340, height: 200 };

describe('Home tour steps', () => {
  it('opens with ANU, ends with the reminders stop, and spotlights the rest', () => {
    const steps = buildTourSteps({ calibrating: true });
    expect(steps[0].id).toBe('welcome');
    expect(steps[0].target).toBeUndefined();
    expect(steps.at(-1)).toMatchObject({ id: 'finish', final: true });
    expect(steps.filter((s) => s.target).map((s) => s.target)).toEqual([
      'score',
      'detailed',
      'quicklog',
      'nav-anu',
      'nav-more',
    ]);
  });

  it('explains the first two weeks while the score is still calibrating', () => {
    expect(buildTourSteps({ calibrating: true })[1].titleKey).toBe('guide.tour.calibrating.title');
    expect(buildTourSteps({ calibrating: false })[1].titleKey).toBe('guide.tour.score.title');
  });

  it('passes over a stop whose card is not on the page', () => {
    const steps = presentSteps(buildTourSteps({ calibrating: false }), (target) => target !== 'detailed');
    expect(steps.map((s) => s.id)).toEqual(['welcome', 'score', 'quicklog', 'anu', 'more', 'finish']);
  });
});

describe('placeBubble', () => {
  it('centres the bubble when there is nothing to point at', () => {
    const place = placeBubble(null, viewport, bubble);
    expect(place.side).toBe('center');
    expect(place.left).toBe((390 - 340) / 2);
  });

  it('goes below a card near the top', () => {
    const target = { top: 100, left: 12, width: 366, height: 160 };
    expect(placeBubble(target, viewport, bubble)).toEqual({ top: 260 + BUBBLE_GAP, left: 25, side: 'below' });
  });

  it('goes above the bottom navigation', () => {
    const target = { top: 780, left: 80, width: 60, height: 60 };
    const place = placeBubble(target, viewport, bubble);
    expect(place.side).toBe('above');
    expect(place.top).toBe(780 - BUBBLE_GAP - 200);
  });

  it('keeps the bubble on screen under a tab at the edge', () => {
    const target = { top: 780, left: 320, width: 60, height: 60 };
    expect(placeBubble(target, viewport, bubble).left).toBe(390 - SCREEN_MARGIN - 340);
  });

  it('narrows to a small screen', () => {
    const place = placeBubble(null, { width: 320, height: 600 }, bubble);
    expect(place.left).toBe(SCREEN_MARGIN);
  });
});

describe('firstStepItems', () => {
  const user = {
    onboardingCompleted: true,
    detailedAssessmentStatus: 'in_progress' as const,
    firstSteps: { checkedIn: true, chattedWithAnu: false },
  };

  it('lists the five steps in order, with what she has done ticked', () => {
    expect(firstStepItems(user, false)).toEqual([
      { id: 'quick', done: true },
      { id: 'detailed', done: false },
      { id: 'checkIn', done: true },
      { id: 'reminders', done: false },
      { id: 'anu', done: false },
    ]);
  });

  it('ticks the detailed assessment only once it is submitted', () => {
    const done = firstStepItems({ ...user, detailedAssessmentStatus: 'completed' }, true);
    expect(done.find((i) => i.id === 'detailed')?.done).toBe(true);
    expect(done.find((i) => i.id === 'reminders')?.done).toBe(true);
  });
});
