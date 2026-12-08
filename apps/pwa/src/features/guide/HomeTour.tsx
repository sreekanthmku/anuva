import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  buildTourSteps,
  placeBubble,
  presentSteps,
  type Rect,
  type TourTarget,
} from './tourSteps';

const SERIF = '"Fraunces", serif';
const SANS = '"Mulish", sans-serif';
const SPOTLIGHT_PAD = 6;
const BUBBLE_WIDTH = 340;
/** Long enough for a smooth scroll to settle before the spotlight is measured. */
const SETTLE_MS = 380;

function findTarget(target: TourTarget): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
}

function isFixed(element: HTMLElement): boolean {
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    if (getComputedStyle(node).position === 'fixed') return true;
  }
  return false;
}

/**
 * ANU's walk round Home, the first time she lands there: a dimmed screen with one part lit at a
 * time and ANU saying what it is for. Skippable from every stop. The last stop offers reminders,
 * so the permission ask arrives with a reason instead of as a cold popup.
 */
export function HomeTour({
  open,
  calibrating,
  firstName,
  canAskReminders,
  onEnableReminders,
  onClose,
}: {
  open: boolean;
  calibrating: boolean;
  firstName: string;
  canAskReminders: boolean;
  onEnableReminders: () => Promise<void>;
  /** `declinedReminders` when she chose "Not now" at the last stop. */
  onClose: (outcome: { completed: boolean; declinedReminders: boolean }) => void;
}) {
  const { t } = useTranslation();
  // Fixed when the tour opens: a card appearing or going mid-tour must not reshuffle the stops.
  const steps = useMemo(
    () => (open ? presentSteps(buildTourSteps({ calibrating }), (target) => !!findTarget(target)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open],
  );
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [viewport, setViewport] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [bubbleHeight, setBubbleHeight] = useState(220);
  const [busy, setBusy] = useState(false);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);

  const step = steps[index];

  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  const measure = useCallback(() => {
    setViewport({ width: window.innerWidth, height: window.innerHeight });
    const element = step?.target ? findTarget(step.target) : null;
    if (!element) {
      setRect(null);
      return;
    }
    const box = element.getBoundingClientRect();
    setRect({
      top: box.top - SPOTLIGHT_PAD,
      left: box.left - SPOTLIGHT_PAD,
      width: box.width + SPOTLIGHT_PAD * 2,
      height: box.height + SPOTLIGHT_PAD * 2,
    });
  }, [step]);

  // Bring the stop into view, then light it once the scroll has settled.
  useEffect(() => {
    if (!open || !step) return;
    const element = step.target ? findTarget(step.target) : null;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (element && !isFixed(element)) {
      element.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
    }
    measure();
    const settle = window.setTimeout(measure, reduceMotion ? 0 : SETTLE_MS);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearTimeout(settle);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, step, measure]);

  useLayoutEffect(() => {
    if (bubbleRef.current) setBubbleHeight(bubbleRef.current.offsetHeight);
  }, [step, viewport.width]);

  useEffect(() => {
    if (open) primaryRef.current?.focus();
  }, [open, index]);

  const finish = useCallback(
    (completed: boolean, declinedReminders = false) => onClose({ completed, declinedReminders }),
    [onClose],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, finish]);

  if (!open || !step) return null;

  const isLast = index === steps.length - 1;
  const offerReminders = !!step.final && canAskReminders;
  const place = placeBubble(rect, viewport, { width: BUBBLE_WIDTH, height: bubbleHeight });
  const spotlight = rect ?? {
    top: viewport.height / 2,
    left: viewport.width / 2,
    width: 0,
    height: 0,
  };

  const next = () => (isLast ? finish(true) : setIndex((i) => i + 1));
  const enableReminders = async () => {
    setBusy(true);
    try {
      await onEnableReminders();
    } finally {
      setBusy(false);
      finish(true);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[90]" data-testid="home-tour">
      {/* Catches every tap outside the bubble: the page underneath is for looking at, not using. */}
      <div className="absolute inset-0" aria-hidden="true" />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute transition-all duration-300 ease-out motion-reduce:transition-none"
        style={{
          top: spotlight.top,
          left: spotlight.left,
          width: spotlight.width,
          height: spotlight.height,
          borderRadius: rect ? 22 : 0,
          boxShadow: '0 0 0 9999px rgba(42, 15, 51, 0.62)',
          outline: rect ? '2px solid rgba(240, 228, 200, 0.85)' : 'none',
          outlineOffset: 2,
        }}
      />

      <div
        ref={bubbleRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-tour-title"
        aria-describedby="home-tour-body"
        className="absolute rounded-[22px] bg-surface px-[18px] pb-4 pt-4 transition-[top,left] duration-300 ease-out motion-reduce:transition-none"
        style={{
          top: place.top,
          left: place.left,
          width: Math.min(BUBBLE_WIDTH, viewport.width - 24),
          boxShadow: '0 12px 32px rgba(42, 15, 51, 0.28)',
        }}
      >
        <div className="flex items-start gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary-container">
            <img src="/anu.png" alt="" className="h-7 w-7 object-contain" />
          </span>
          <div className="min-w-0 flex-1">
            <p
              className="text-[11px] font-semibold uppercase tracking-[0.13em] text-on-tertiary-container"
              style={{ fontFamily: SANS }}
            >
              {t('guide.tour.anuSays')}
            </p>
            <h2
              id="home-tour-title"
              className="mt-0.5 text-[19px] leading-[1.25] text-primary"
              style={{ fontFamily: SERIF, fontWeight: 500 }}
            >
              {t(step.titleKey, { name: firstName })}
            </h2>
          </div>
          {!isLast && (
            <button
              type="button"
              onClick={() => finish(false)}
              className="-mr-2 -mt-1 min-h-[44px] shrink-0 rounded-full px-3 text-[13px] font-semibold text-on-surface-variant"
              style={{ fontFamily: SANS }}
            >
              {t('guide.tour.skip')}
            </button>
          )}
        </div>

        <p
          id="home-tour-body"
          className="mt-2.5 text-[14px] leading-[1.55] text-on-surface"
          style={{ fontFamily: SANS }}
        >
          {t(step.bodyKey, { name: firstName })}
        </p>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div
            className="flex items-center gap-1.5"
            role="img"
            aria-label={t('guide.tour.progress', { current: index + 1, total: steps.length })}
          >
            {steps.map((s, i) => (
              <span
                key={s.id}
                aria-hidden="true"
                className="h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none"
                style={{
                  width: i === index ? 18 : 6,
                  background: i <= index ? '#5E3566' : 'rgba(94, 53, 102, 0.2)',
                }}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {offerReminders ? (
              <>
                <button
                  type="button"
                  onClick={() => finish(true, true)}
                  className="min-h-[44px] rounded-full px-3 text-[13.5px] font-semibold text-on-surface-variant"
                  style={{ fontFamily: SANS }}
                >
                  {t('guide.tour.notNow')}
                </button>
                <button
                  ref={primaryRef}
                  type="button"
                  disabled={busy}
                  onClick={() => void enableReminders()}
                  className="min-h-[44px] rounded-full bg-secondary px-5 text-[14px] font-semibold text-on-secondary disabled:opacity-70"
                  style={{ fontFamily: SANS }}
                >
                  {t('guide.tour.turnOnReminders')}
                </button>
              </>
            ) : (
              <>
                {index > 0 && !isLast && (
                  <button
                    type="button"
                    onClick={() => setIndex((i) => i - 1)}
                    className="min-h-[44px] rounded-full px-3 text-[13.5px] font-semibold text-on-surface-variant"
                    style={{ fontFamily: SANS }}
                  >
                    {t('guide.tour.back')}
                  </button>
                )}
                <button
                  ref={primaryRef}
                  type="button"
                  onClick={next}
                  className="min-h-[44px] rounded-full bg-primary px-5 text-[14px] font-semibold text-on-primary"
                  style={{ fontFamily: SANS }}
                >
                  {isLast ? t('guide.tour.letsGo') : index === 0 ? t('guide.tour.showMe') : t('guide.tour.next')}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
