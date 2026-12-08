import { Check, ClipboardList, Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { detailedAssessmentRequiredKeys } from '@anuva/shared';
import { Eyebrow } from '../../../shared/components/Eyebrow';

const SERIF = '"Fraunces", serif';
const SANS = '"Mulish", sans-serif';
const GOLD = '#B8923C';
const CREAM = '#FBF6F0';
const SOFT = '#E7D7E0';

const RING_SIZE = 76;
const RING_STROKE = 7;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Home's prompt to start or finish the detailed assessment. Unstarted, it says what she gets and how
 * long it takes; started, it shows how far she is and what is left, counted on the same required
 * questions the submit check uses.
 */
export function DetailedAssessmentCard({
  status,
  answered,
  onOpen,
}: {
  status: 'not_started' | 'in_progress';
  answered: number;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const total = detailedAssessmentRequiredKeys.length;
  const done = Math.min(answered, total);
  const left = total - done;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  const started = status === 'in_progress';

  return (
    <article
      className="relative overflow-hidden rounded-[24px] bg-primary px-[18px] pb-[18px] pt-5"
      style={{ boxShadow: '0 10px 28px rgba(94, 53, 102, 0.22)' }}
    >
      {/* Quiet concentric arcs in the corner — texture, not a glow. */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16"
        width="220"
        height="220"
        viewBox="0 0 220 220"
        fill="none"
      >
        <circle cx="110" cy="110" r="60" stroke={GOLD} strokeOpacity="0.28" />
        <circle cx="110" cy="110" r="84" stroke={CREAM} strokeOpacity="0.12" />
        <circle cx="110" cy="110" r="108" stroke={CREAM} strokeOpacity="0.08" />
      </svg>

      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <Eyebrow tone="cream">{t('home.nextStepRequired')}</Eyebrow>
          <p
            className="max-w-[18ch] text-[23px] leading-[1.2] text-on-primary"
            style={{ fontFamily: SERIF, fontWeight: 500 }}
          >
            {started ? t('home.detailed.progressTitle', { percent }) : t('home.goDeeper')}
          </p>
          <span
            className="mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold"
            style={{ background: 'rgba(240, 228, 200, 0.16)', color: '#F0E4C8', fontFamily: SANS }}
          >
            <Clock aria-hidden="true" size={13} strokeWidth={2.2} />
            {started
              ? left > 0
                ? t('home.detailed.questionsLeft', { count: left })
                : t('home.detailed.readyToSubmit')
              : t('home.detailed.minutes')}
          </span>
        </div>

        {started ? (
          <ProgressRing percent={percent} label={t('home.detailed.ringLabel', { percent })} />
        ) : (
          <div
            aria-hidden="true"
            className="flex shrink-0 items-center justify-center rounded-full"
            style={{
              width: RING_SIZE,
              height: RING_SIZE,
              background: 'rgba(251, 246, 240, 0.08)',
              border: `1.5px dashed ${GOLD}`,
            }}
          >
            <ClipboardList size={30} strokeWidth={1.7} color="#F0E4C8" />
          </div>
        )}
      </div>

      {started ? (
        <div className="relative mt-4">
          <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'rgba(251, 246, 240, 0.14)' }}>
            <div
              className="h-full rounded-full transition-[width] duration-700 ease-out"
              style={{ width: `${percent}%`, background: `linear-gradient(90deg, ${GOLD}, #C97E92)` }}
            />
          </div>
          <p className="mt-2.5 text-[13px] leading-[1.5]" style={{ color: SOFT, fontFamily: SANS }}>
            {t('home.detailed.saved')}
          </p>
        </div>
      ) : (
        <ul className="relative mt-4 space-y-2.5">
          {(['benefitPlan', 'benefitSpecialists', 'benefitAnu'] as const).map((key) => (
            <li key={key} className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className="mt-[1px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                style={{ background: GOLD }}
              >
                <Check size={12} strokeWidth={3} color={CREAM} />
              </span>
              <span className="text-[13.5px] leading-[1.45]" style={{ color: SOFT, fontFamily: SANS }}>
                {t(`home.detailed.${key}`)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={onOpen}
        className="relative mt-5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-secondary px-6 py-3.5 text-[15px] font-semibold text-on-secondary transition-opacity active:opacity-90"
        style={{ fontFamily: SANS, boxShadow: '0 4px 14px rgba(42, 15, 51, 0.25)' }}
      >
        {started ? t('home.resumeDetailed') : t('home.startDetailed')}
        <span aria-hidden="true">→</span>
      </button>
    </article>
  );
}

function ProgressRing({ percent, label }: { percent: number; label: string }) {
  const offset = RING_CIRCUMFERENCE * (1 - percent / 100);
  return (
    <div className="relative shrink-0" style={{ width: RING_SIZE, height: RING_SIZE }} role="img" aria-label={label}>
      <svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`} className="-rotate-90">
        <circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          fill="none"
          stroke="rgba(251, 246, 240, 0.14)"
          strokeWidth={RING_STROKE}
        />
        <circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          fill="none"
          stroke={GOLD}
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 700ms ease-out' }}
        />
      </svg>
      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center text-[18px] text-on-primary"
        style={{ fontFamily: '"Space Mono", monospace', fontWeight: 700 }}
      >
        {percent}%
      </span>
    </div>
  );
}
