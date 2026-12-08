/**
 * The Home tour: what each stop points at and says. Pure, so which stops she sees and where the
 * bubble sits can be tested without a browser.
 *
 * A stop with a `target` spotlights the element carrying `data-tour="<target>"`; one without is a
 * centred bubble (the welcome and the close). A stop whose element is not on the page when the tour
 * reaches it is passed over — the detailed-assessment card is gone once she has done it.
 */

export type TourTarget = 'score' | 'detailed' | 'quicklog' | 'nav-anu' | 'nav-more';

export type TourStep = {
  id: string;
  target?: TourTarget;
  /** i18n keys under `guide.tour.*`. */
  titleKey: string;
  bodyKey: string;
  /** The last stop: offers reminders when the phone can still be asked. */
  final?: boolean;
};

export function buildTourSteps({ calibrating }: { calibrating: boolean }): TourStep[] {
  return [
    { id: 'welcome', titleKey: 'guide.tour.welcome.title', bodyKey: 'guide.tour.welcome.body' },
    {
      id: 'score',
      target: 'score',
      titleKey: calibrating ? 'guide.tour.calibrating.title' : 'guide.tour.score.title',
      bodyKey: calibrating ? 'guide.tour.calibrating.body' : 'guide.tour.score.body',
    },
    { id: 'detailed', target: 'detailed', titleKey: 'guide.tour.detailed.title', bodyKey: 'guide.tour.detailed.body' },
    { id: 'quicklog', target: 'quicklog', titleKey: 'guide.tour.quicklog.title', bodyKey: 'guide.tour.quicklog.body' },
    { id: 'anu', target: 'nav-anu', titleKey: 'guide.tour.anu.title', bodyKey: 'guide.tour.anu.body' },
    { id: 'more', target: 'nav-more', titleKey: 'guide.tour.more.title', bodyKey: 'guide.tour.more.body' },
    { id: 'finish', titleKey: 'guide.tour.finish.title', bodyKey: 'guide.tour.finish.body', final: true },
  ];
}

/** The stops whose element is on the page (or that need none), in order. */
export function presentSteps(steps: TourStep[], hasTarget: (target: TourTarget) => boolean): TourStep[] {
  return steps.filter((step) => !step.target || hasTarget(step.target));
}

export type Rect = { top: number; left: number; width: number; height: number };

/** Space between the spotlight and the bubble, and between the bubble and the screen edge. */
export const BUBBLE_GAP = 14;
export const SCREEN_MARGIN = 12;

/**
 * Where the bubble goes: below the spotlight when it fits, otherwise above, otherwise centred over
 * the screen. Horizontally it is centred on the spotlight and kept on screen.
 */
export function placeBubble(
  target: Rect | null,
  viewport: { width: number; height: number },
  bubble: { width: number; height: number },
): { top: number; left: number; side: 'below' | 'above' | 'center' } {
  const width = Math.min(bubble.width, viewport.width - SCREEN_MARGIN * 2);
  const centredLeft = (viewport.width - width) / 2;

  if (!target) {
    return { top: Math.max(SCREEN_MARGIN, (viewport.height - bubble.height) / 2), left: centredLeft, side: 'center' };
  }

  const left = Math.min(
    Math.max(SCREEN_MARGIN, target.left + target.width / 2 - width / 2),
    viewport.width - SCREEN_MARGIN - width,
  );
  const below = target.top + target.height + BUBBLE_GAP;
  if (below + bubble.height <= viewport.height - SCREEN_MARGIN) return { top: below, left, side: 'below' };

  const above = target.top - BUBBLE_GAP - bubble.height;
  if (above >= SCREEN_MARGIN) return { top: above, left, side: 'above' };

  return { top: Math.max(SCREEN_MARGIN, (viewport.height - bubble.height) / 2), left: centredLeft, side: 'center' };
}
