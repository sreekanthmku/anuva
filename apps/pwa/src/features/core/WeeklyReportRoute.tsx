import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import type {
  JointsSummary,
  ReportInsight,
  ReportRingKey,
  ReportStat,
  SummaryPeriod,
  WeeklyReportResponse,
} from '@anuva/shared';
import { announce } from '../../lib/a11y/announce';
import { Eyebrow } from '../../shared/components/Eyebrow';
import { BottomNav } from './components/BottomNav';
import { DayBalanceStrip } from './components/DayBalanceStrip';
import { GlanceGrid } from './components/GlanceGrid';
import { PeriodToggle } from './components/PeriodToggle';
import { ReportPdfCard } from './components/ReportPdfCard';
import { StoodOutCard } from './components/StoodOutCard';
import { SummaryDatePickerSheet } from './components/SummaryDatePickerSheet';
import { Sparkline } from './components/Sparkline';
import { TrackerRow } from './components/TrackerRow';
import { WellnessHeadlineCard } from './components/WellnessHeadlineCard';
import { WellnessTrendCard } from './components/WellnessTrendCard';
import { scaleFor } from './chartScale';
import { useSummary } from './hooks/useWeeklyReport';
import { RING_COLORS } from './ringColors';
import { DELTA_TONE_COLOR } from './ringDisplay';
import { SUGGESTION_EMOJI } from './summaryEmoji';
import {
  daysBetweenIso,
  formatShortDay,
  periodDetail,
  periodHeadline,
  periodNoun,
} from './summaryDates';
import { FirstVisitTip } from '../guide/FirstVisitTip';

/**
 * A stat card's line colour matches the ring the metric taps through to, so the
 * card and the detail chart read as the same series. Wellness has no ring — it is
 * the composite of all six — so it takes the primary plum.
 */
const STAT_COLORS: Record<string, string> = {
  avgSleep: RING_COLORS.sleep.color,
  hotFlashes: RING_COLORS.hotFlashes.color,
  wellness: '#5E3566',
};

const MULISH = '"Mulish", -apple-system, system-ui, sans-serif';
const FRAUNCES = '"Fraunces", sans-serif';

/** Remembered within the session only — a fresh open always lands on Daily. */
const PERIOD_STORAGE_KEY = 'anuva.summary.period';

/**
 * "See last month" only reads correctly from the current period. Stepped back
 * three months, the month before this one is not "last month", so the wording
 * follows the offset rather than assuming the reader is at the front. Both
 * wordings live under `report.previousLabel.<period>`; the tab headline is
 * `report.titles.<period>` and the tracker eyebrow `report.trackerEyebrow.<period>`.
 */

// ── Joints & Stiffness ───────────────────────────────────────

const JOINT_DIRECTION_COLOR: Record<'improving' | 'steady' | 'worsening', string> = {
  improving: DELTA_TONE_COLOR.positive,
  steady: DELTA_TONE_COLOR.neutral,
  worsening: DELTA_TONE_COLOR.attention,
};

/**
 * Its own card rather than a ring or a stat tile.
 *
 * The discomfort score runs higher-is-worse, so it cannot sit in the rings
 * without inverting; and the four things worth saying about a week of joints —
 * how bad, how often, where, and what it cost her — are prose, not one number.
 * The chart carries the shape; the words carry the claim.
 */
function JointsCard({ joints, report }: { joints: JointsSummary; report: WeeklyReportResponse }) {
  const { t } = useTranslation();

  const rows: { label: string; value: string }[] = [
    {
      label: t('report.joints.daysWithDiscomfort'),
      value: t('report.joints.daysOfDays', {
        withDiscomfort: joints.daysWithDiscomfort,
        total: joints.daysInWindow,
      }),
    },
    ...(joints.mostAffectedArea
      ? [{ label: t('report.joints.mostAffectedArea'), value: joints.mostAffectedArea }]
      : []),
    ...(joints.mostCommonSymptom
      ? [{ label: t('report.joints.mostCommonSymptom'), value: joints.mostCommonSymptom }]
      : []),
    ...(joints.impact ? [{ label: t('report.joints.impact'), value: joints.impact }] : []),
  ];

  return (
    <article className="rounded-[20px] border border-border-default bg-surface-raised p-4">
      <Eyebrow className="mb-2">{t('report.joints.eyebrow')}</Eyebrow>

      <div className="flex items-baseline gap-2">
        <span className="text-[24px] leading-none text-on-surface">
          {joints.averageDiscomfort}
        </span>
        {joints.direction && (
          <span
            className="text-[11.5px]"
            style={{ fontFamily: MULISH, color: JOINT_DIRECTION_COLOR[joints.direction] }}
          >
            {t(`report.joints.direction.${joints.direction}`)}
          </span>
        )}
      </div>
      <div
        className="mt-1.5 text-[9.5px] uppercase tracking-[0.1em] text-outline"
        style={{ fontFamily: MULISH }}
      >
        {t('report.joints.averageDiscomfort')}
      </div>

      <div className="mt-2.5">
        <Sparkline
          values={joints.trend}
          color="#B8923C"
          seriesStart={report.seriesStart}
          coverageStart={report.seriesCoverageStart}
          coverageEnd={report.coverageEnd}
          scale={scaleFor('joints')}
          label={t('report.joints.chartLabel')}
          unit=""
        />
      </div>
      <p className="mt-2 text-[9.5px] leading-[1.35] text-outline" style={{ fontFamily: MULISH }}>
        {t('report.joints.higherIsWorse')}
      </p>

      <dl className="mt-3 flex flex-col gap-1.5">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-3">
            <dt className="text-[11.5px] text-on-surface-variant" style={{ fontFamily: MULISH }}>
              {row.label}
            </dt>
            <dd
              className="text-right text-[12.5px] text-on-surface"
              style={{ fontFamily: MULISH }}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

// ── Stats ────────────────────────────────────────────────────

function StatCard({
  stat,
  report,
  wide,
  first,
}: {
  stat: ReportStat;
  report: WeeklyReportResponse;
  wide?: boolean;
  /** The first card on screen carries the shared chart legend for all of them. */
  first?: boolean;
}) {
  const color = STAT_COLORS[stat.key] ?? '#5E3566';

  return (
    <article
      className={`rounded-[20px] border border-border-default bg-surface-raised p-3.5 ${
        wide ? 'col-span-2' : ''
      }`}
    >
      <div className="flex items-baseline gap-1">
        <span className="text-[24px] leading-none text-on-surface">{stat.value ?? '—'}</span>
        <span className="ml-1 text-[11px] text-on-surface-variant" style={{ fontFamily: MULISH }}>
          {stat.unit}
        </span>
      </div>
      <div
        className="mt-1.5 text-[9.5px] uppercase tracking-[0.1em] text-outline"
        style={{ fontFamily: '"Mulish", sans-serif' }}
      >
        {stat.label}
      </div>
      <div className="mt-2.5">
        {/* The full window, never truncated to today. Trimming to the elapsed
            days meant this week showed three columns and last week seven, so no
            two windows were comparable by eye. Days still to come are shaded
            inside the chart instead. */}
        <Sparkline
          values={stat.trend}
          color={color}
          seriesStart={report.seriesStart}
          coverageStart={report.seriesCoverageStart}
          coverageEnd={report.coverageEnd}
          scale={scaleFor(stat.key)}
          label={stat.label}
          unit={stat.unit}
          showMissingLegend={first}
        />
      </div>
      {/* The figure above and the chart below are different numbers. Which
          relationship applies changes per period, so the API says it. */}
      <p
        className="mt-2 text-[9.5px] leading-[1.35] text-outline"
        style={{ fontFamily: MULISH }}
      >
        {stat.seriesNote}
      </p>
    </article>
  );
}

// ── Period navigation ────────────────────────────────────────

function ArrowButton({
  direction,
  disabled,
  onClick,
  label,
}: {
  direction: 'prev' | 'next';
  disabled: boolean;
  onClick: () => void;
  label: string;
}) {
  // `aria-disabled` rather than `disabled`: stepping to the last window would otherwise disable the
  // very button that has focus, and the browser drops her focus to the top of the page.
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      aria-disabled={disabled}
      aria-label={label}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-on-surface transition-opacity aria-disabled:opacity-25"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d={direction === 'prev' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/**
 * Jump-to-a-day control. Daily only: the arrows step weeks and months, and a day
 * grid cannot say "which week" without a second selection model.
 */
function CalendarButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t('report.pickADay')}
      aria-haspopup="dialog"
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-on-surface transition-opacity active:opacity-60"
    >
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect
          x="3.5"
          y="5"
          width="17"
          height="15.5"
          rx="3"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path d="M3.5 9.5h17" stroke="currentColor" strokeWidth="1.6" />
        <path d="M8 3.5v3M16 3.5v3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="8.5" cy="13.5" r="1.15" fill="currentColor" />
        <circle cx="12" cy="13.5" r="1.15" fill="currentColor" />
        <circle cx="15.5" cy="17" r="1.15" fill="currentColor" />
      </svg>
    </button>
  );
}

function PeriodNav({
  data,
  period,
  onStep,
  onReset,
  onOpenCalendar,
}: {
  data: WeeklyReportResponse | null;
  period: SummaryPeriod;
  onStep: (delta: number) => void;
  onReset: () => void;
  /** Absent on weekly and monthly, where the picker does not apply. */
  onOpenCalendar?: () => void;
}) {
  const { t } = useTranslation();
  const noun = periodNoun(period);

  return (
    <div className="mt-3 flex flex-col items-center">
      <div className="flex items-center gap-1">
        <ArrowButton
          direction="prev"
          disabled={!data?.canGoBack}
          onClick={() => onStep(1)}
          label={t('report.previousPeriod', { noun })}
        />
        {/* Not a live region: it blanks to "—" while loading. The route announces the new window. */}
        <span
          className="min-w-[128px] text-center text-[15px] font-semibold leading-none text-on-surface"
          style={{ fontFamily: '"Mulish", sans-serif' }}
        >
          {data ? periodHeadline(data) : '—'}
        </span>
        <ArrowButton
          direction="next"
          disabled={!data?.canGoForward}
          onClick={() => onStep(-1)}
          label={t('report.nextPeriod', { noun })}
        />
        {onOpenCalendar && <CalendarButton onClick={onOpenCalendar} />}
      </div>

      {/* The dates used to be repeated here under the headline, which said the
          same thing one line above — and literally the same thing once you step
          back, where the headline *is* the date range. The one thing this line
          carried that the headline cannot is the coverage caveat, so that is all
          it says now, and only when it applies. */}
      {data && data.coverageStart !== data.periodStart && (
        <p className="mt-1 text-[11px] text-on-surface-variant" style={{ fontFamily: MULISH }}>
          {t('report.yourDataFrom', { date: formatShortDay(data.coverageStart) })}
        </p>
      )}

      {data && data.canGoForward && (
        <button
          type="button"
          onClick={onReset}
          className="mt-2 min-h-[34px] rounded-full bg-surface-bright px-4 text-[12px] font-medium text-primary"
          style={{ fontFamily: MULISH }}
        >
          {t('report.backToPeriod', {
            period: t(`summary.periods.${period}`).toLocaleLowerCase(),
          })}
        </button>
      )}
    </div>
  );
}

// ── Body ─────────────────────────────────────────────────────

function ReportSkeleton() {
  const { t } = useTranslation();

  return (
    <section className="flex flex-col gap-3 px-3 pb-[22px] pt-2" role="status" aria-busy="true">
      <span className="sr-only">{t('common.loading')}</span>
      <div className="h-[248px] animate-pulse rounded-[20px] bg-surface-raised" />
      <div className="grid grid-cols-2 gap-2.5">
        <div className="h-[104px] animate-pulse rounded-[20px] bg-surface-raised" />
        <div className="h-[104px] animate-pulse rounded-[20px] bg-surface-raised" />
      </div>
      <div className="h-[96px] animate-pulse rounded-[20px] bg-surface-raised" />
    </section>
  );
}

/** Shell shared by both ANU cards, so the two tabs cannot drift apart. */
function AnuShell({
  eyebrow,
  ariaLabel,
  onOpen,
  /** When false the card is a plain block: no tap, and no chevron promising one. */
  interactive = true,
  children,
}: {
  eyebrow: string;
  ariaLabel: string;
  onOpen: () => void;
  interactive?: boolean;
  children: ReactNode;
}) {
  const shell =
    'w-full rounded-[20px] border border-border-default bg-primary-container p-[18px] text-left';

  const head = (
    <div className="mb-2 flex items-center gap-3">
      <img src="/anu.png" alt="" className="h-[22px] w-[22px] object-contain" />
      <Eyebrow tone="plum" className="mb-0">
        {eyebrow}
      </Eyebrow>
      {interactive && (
        <span className="ml-auto text-on-surface-variant" aria-hidden="true">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
            <path
              d="M9 5l7 7-7 7"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      )}
    </div>
  );

  if (!interactive) {
    return (
      <article className={shell}>
        {head}
        {children}
      </article>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={ariaLabel}
      className={`${shell} transition-transform active:scale-[0.99]`}
    >
      {head}
      {children}
    </button>
  );
}

/**
 * The day view's way through to ANU — an invitation, not a readout.
 *
 * A single day has already been explained twice by the time the reader gets
 * here: the headline card says how the day went and which metric needs care,
 * and the nudge says what to do about it. A third block of the same analysis is
 * what made this card read as two stacked sections. So the day asks a question
 * instead.
 */
function AnuTalkCard({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();

  return (
    <AnuShell
      eyebrow={t('report.talkToAnu')}
      ariaLabel={t('report.talkToAnuAria')}
      onOpen={onOpen}
    >
      <p className="text-[14px] leading-[1.45] text-on-surface" style={{ fontFamily: MULISH }}>
        {t('report.talkToAnuBody')}
      </p>
    </AnuShell>
  );
}

/**
 * Whether ANU's read on a week or a month opens the chat when tapped.
 *
 * Off for now — the card still receives `onOpen` and the daily "Talk to Anu"
 * card is untouched, so flipping this to `true` restores the tap-through.
 */
const ANU_INSIGHT_TAP_THROUGH = false;

/**
 * ANU's read on a week or a month — one block of prose, in one voice.
 *
 * The insight bodies and the reflection are the same voice at different lengths,
 * so they run together as sentences rather than being separated into a
 * tone-titled list and a pull quote. Titles like "↑ Improving" are dropped here
 * on purpose: "What stood out" above already says which way each metric moved,
 * and repeating it in bold made one card look like two.
 */
function AnuInsightCard({
  insights,
  reflection,
  onOpen,
}: {
  insights: ReportInsight[];
  reflection: string;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const lines = [...insights.map((insight) => insight.body), reflection];

  return (
    <AnuShell
      eyebrow={t('report.anuInsight')}
      ariaLabel={t('report.anuInsightAria')}
      onOpen={onOpen}
      interactive={ANU_INSIGHT_TAP_THROUGH}
    >
      {lines.map((line) => (
        <p
          key={line}
          className="mb-1.5 text-[13.5px] leading-[1.45] text-on-surface last:mb-0"
          style={{ fontFamily: MULISH }}
        >
          {line}
        </p>
      ))}
    </AnuShell>
  );
}

/**
 * Whether the summary shows the two counted figures — hours slept and heat
 * episodes — as their own charts.
 *
 * Off: neither belongs on this page by design. The reference has no such
 * section on any tab, and both numbers are still reachable on the per-metric
 * pages. Kept behind a flag rather than commented out because the section pulls
 * in `ByTheNumbers`, `StatCard`, `Sparkline`, `scaleFor` and `STAT_COLORS` —
 * commenting the call site out would force all of them out too, and that is
 * deleting the feature by degrees. Flip to `true` to bring the section back on
 * every tab.
 */
const SHOW_COUNTED_FIGURES = false;

/** The one small thing to try today. Daily only — see `summarySuggestionSchema`. */
function SuggestionCard({ title, body }: { title: string; body: string }) {
  return (
    <article className="flex items-start gap-3 rounded-[20px] border border-tertiary/25 bg-tertiary-container px-4 py-3.5">
      <span aria-hidden="true" className="mt-0.5 text-[17px] leading-none">
        {SUGGESTION_EMOJI}
      </span>
      <div className="min-w-0">
        <p
          className="text-[12.5px] font-semibold leading-[1.2] text-on-tertiary-container"
          style={{ fontFamily: MULISH }}
        >
          {title}
        </p>
        <p
          className="mt-1 text-[13px] leading-[1.4] text-on-surface"
          style={{ fontFamily: MULISH }}
        >
          {body}
        </p>
      </div>
    </article>
  );
}

/** The six trackers, as rows. See `TrackerRow` for why rows and not dials. */
function TrackerListCard({
  report,
  onSelectRing,
}: {
  report: WeeklyReportResponse;
  onSelectRing: (key: ReportRingKey) => void;
}) {
  const { t } = useTranslation();
  const isDaily = report.period === 'daily';

  return (
    <article className="rounded-[20px] border border-border-default bg-surface-raised px-4 py-3.5">
      <div className="mb-1 flex items-center justify-between gap-2">
        <Eyebrow className="mb-0">{t(`report.trackerEyebrow.${report.period}`)}</Eyebrow>
        <span
          className="shrink-0 rounded-full bg-surface px-2.5 py-1 text-[9.5px] uppercase tracking-[0.08em] text-on-surface-variant"
          style={{ fontFamily: MULISH }}
        >
          {report.trackingLabel}
        </span>
      </div>

      <div className="divide-y divide-border-default">
        {report.rings.map((ring) => (
          <TrackerRow
            key={ring.key}
            ring={ring}
            period={report.period}
            // A single day holds one value per metric, so there is nothing to
            // expand into a day-by-day view.
            onSelect={isDaily ? undefined : onSelectRing}
          />
        ))}
      </div>

      {report.trackingNote && (
        <p
          className="mt-1.5 text-[10.5px] leading-[1.35] text-outline"
          style={{ fontFamily: MULISH }}
        >
          {report.trackingNote}
        </p>
      )}
      {isDaily && (
        <p className="mt-2 text-center text-[10.5px] leading-[1.35] text-outline" style={{ fontFamily: MULISH }}>
          {t('report.dailyScoringNote')}
        </p>
      )}
      {report.referenceNote && (
        <p
          className="mt-2 rounded-starchart-lg bg-surface px-3 py-1.5 text-center text-[10.5px] leading-[1.35] text-on-surface-variant"
          style={{ fontFamily: MULISH }}
        >
          {report.referenceNote}
        </p>
      )}
    </article>
  );
}

/**
 * "Avg sleep" and "Hot flashes" — the two figures that are counted rather than
 * scored, so neither the ladder nor a band word can carry them.
 *
 * Kept below the fold rather than dropped: hours slept and episodes-per-day are
 * the only numbers on the page a doctor asks for, and they exist nowhere else in
 * the app. Wellness is deliberately absent — the big banded chart above is that
 * series, at a size it can be read at.
 */
function ByTheNumbers({ report }: { report: WeeklyReportResponse }) {
  const { t } = useTranslation();
  const stats = report.stats.filter((stat) => stat.key !== 'wellness');
  if (stats.length === 0) return null;

  return (
    <section>
      <Eyebrow tone="gold">{t('report.byTheNumbers')}</Eyebrow>
      <div className="grid grid-cols-2 gap-2.5">
        {stats.map((stat, i) => (
          <StatCard key={stat.key} stat={stat} report={report} first={i === 0} />
        ))}
      </div>
    </section>
  );
}

function ReportBody({
  report,
  onSelectRing,
  onStepBack,
}: {
  report: WeeklyReportResponse;
  onSelectRing: (key: ReportRingKey) => void;
  /** Steps one period back — the way out of an empty window. */
  onStepBack: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isDaily = report.period === 'daily';
  const isWeekly = report.period === 'weekly';
  const isMonthly = report.period === 'monthly';
  const hasAnyData = report.dataState !== 'empty';

  return (
    <section className="flex flex-col gap-3 px-3 pb-[22px] pt-2">
      {/* A completed week or month: its PDF, or a tracking reminder when too few days were logged
          for one. First, because the Monday / 1st-of-month push lands her here for it. An empty
          period already has its own "log how you feel" card below. */}
      {hasAnyData && <ReportPdfCard report={report} />}

      {/* The day view opens with this; the week view does not have it in the
          reference — "Day balance" below is that tab's opening summary. Hidden,
          not removed; drop the guard to bring it back on every tab.
            <WellnessHeadlineCard headline={report.headline} period={report.period} />
      */}
      {!isWeekly && <WellnessHeadlineCard headline={report.headline} period={report.period} />}

      {!hasAnyData && (
        <article className="rounded-[20px] border border-border-default bg-surface-raised p-4">
          <Eyebrow tone="muted">{t('report.nothingLogged')}</Eyebrow>
          <p className="text-[14px] leading-[1.4] text-on-surface" style={{ fontFamily: MULISH }}>
            {isDaily
              ? t('report.emptyDaily')
              : isWeekly
                ? t('report.emptyWeekly')
                : t('report.emptyMonthly')}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/track')}
              className="min-h-[44px] rounded-full bg-secondary px-5 text-[13px] font-medium text-on-secondary"
              style={{ fontFamily: MULISH }}
            >
              {t('report.logHowYouFeel')}
            </button>
            {/* Without this, a month whose first days are unlogged is a dead
                end: the previous month can be full and the only way to it is an
                arrow the reader has no reason to think holds anything. The
                window stays honest about being empty — it just stops being the
                end of the road. */}
            {report.canGoBack && (
              <button
                type="button"
                onClick={onStepBack}
                className="min-h-[44px] rounded-full bg-surface-bright px-5 text-[13px] font-medium text-primary"
                style={{ fontFamily: MULISH }}
              >
                {t('report.seePrevious', {
                  label: t(
                    `report.previousLabel.${report.period}.${
                      report.offset === 0 ? 'current' : 'earlier'
                    }`,
                  ),
                })}
              </button>
            )}
          </div>
        </article>
      )}

      {hasAnyData && (
        <>
          {isDaily && (
            <>
              <TrackerListCard report={report} onSelectRing={onSelectRing} />
              {report.suggestion && (
                <SuggestionCard title={report.suggestion.title} body={report.suggestion.body} />
              )}
              {/* No chart on the day view: a day is one point, and the trailing
                  week belongs to the week tab. The day's own score is in the
                  headline card, and the per-metric history is one tap away on
                  the metric pages. Hidden, not removed:
                    <WellnessTrendCard report={report} />
              */}
            </>
          )}

          {isWeekly && (
            <>
              <DayBalanceStrip balance={report.dayBalance} trackingLabel={report.trackingLabel} />
              <WellnessTrendCard report={report} />
              <StoodOutCard rings={report.rings} onSelect={onSelectRing} />
              {/* "Your trackers" is a day-view device. On a window, "What stood
                  out" above already names which metrics moved and each name taps
                  through to its own day-by-day page. Hidden, not removed:
                    <TrackerListCard report={report} onSelectRing={onSelectRing} />
              */}
            </>
          )}

          {isMonthly && (
            <>
              {/* The month's own headline device. Its "Tracked days" tile is why
                  no day-balance strip sits here: the split that matters over a
                  month is the shape of the weekly chart below. */}
              <GlanceGrid tiles={report.glance} onSelect={onSelectRing} />
              {/* Above the chart, where the reader looks for what the tiles
                  mean. The reflection always exists, so this card always
                  renders — insights are the optional part of it. */}
              <AnuInsightCard
                insights={report.insights}
                reflection={report.anuReflection}
                onOpen={() => navigate('/chat')}
              />
              {/* Weeks, not days: see WellnessTrendCard. */}
              <WellnessTrendCard report={report} />
              {/* Same as the week view — the glance tiles name the metrics that
                  matter over a month and tap through to their own pages.
                  Hidden, not removed:
                    <TrackerListCard report={report} onSelectRing={onSelectRing} />
              */}
            </>
          )}

          {report.joints && <JointsCard joints={report.joints} report={report} />}

          {/* Off on every tab — see SHOW_COUNTED_FIGURES. */}
          {SHOW_COUNTED_FIGURES && <ByTheNumbers report={report} />}
        </>
      )}

      {report.calibrating && (
        <article className="rounded-[20px] border border-tertiary/25 bg-surface-raised p-4">
          <Eyebrow tone="gold">{t('report.stillCalibrating')}</Eyebrow>
          <p className="text-[14px] leading-[1.4] text-on-surface" style={{ fontFamily: MULISH }}>
            {t('report.calibratingBody')}
          </p>
        </article>
      )}

      {/* The day view gets the invitation; the window views get the read.
          Monthly's card sits above its chart instead — but an empty month has
          no tiles to explain, so it comes back down here. */}
      {isDaily ? (
        <AnuTalkCard onOpen={() => navigate('/chat')} />
      ) : (
        (!isMonthly || !hasAnyData) && (
          <AnuInsightCard
            insights={report.insights}
            reflection={report.anuReflection}
            onOpen={() => navigate('/chat')}
          />
        )
      )}
    </section>
  );
}

// ── Route ────────────────────────────────────────────────────

/**
 * `?period=weekly&offset=1`: the report push opens the week or month it is about. Read once, on
 * arrival; stepping and switching tabs afterwards work as usual.
 */
function linkedPeriod(params: URLSearchParams): SummaryPeriod | null {
  const value = params.get('period');
  return value === 'weekly' || value === 'monthly' || value === 'daily' ? value : null;
}

function linkedOffset(params: URLSearchParams): number {
  const value = Number(params.get('offset'));
  return Number.isInteger(value) && value > 0 ? value : 0;
}

function initialPeriod(): SummaryPeriod {
  try {
    const stored = sessionStorage.getItem(PERIOD_STORAGE_KEY);
    if (stored === 'weekly' || stored === 'monthly' || stored === 'daily') return stored;
  } catch {
    // Storage unavailable (private mode) — fall through to the default.
  }
  return 'daily';
}

export default function WeeklyReportRoute() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [period, setPeriod] = useState<SummaryPeriod>(() => linkedPeriod(searchParams) ?? initialPeriod());
  const [offset, setOffset] = useState(() => (linkedPeriod(searchParams) ? linkedOffset(searchParams) : 0));
  const { data, loading, error, refresh } = useSummary(period, offset);

  // Says which window is now on screen after a tab, arrow or calendar change. Not on arrival: the
  // page title is read then, and the window is right under it.
  const announcedFirst = useRef(false);
  useEffect(() => {
    if (!data) return;
    if (!announcedFirst.current) {
      announcedFirst.current = true;
      return;
    }
    const headline = periodHeadline(data);
    const dates = periodDetail(data);
    announce(
      dates === headline
        ? t('a11y.summary.showingPeriod', { period: headline })
        : t('a11y.summary.showingPeriodDates', { period: headline, dates }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per window, not per language change
  }, [data]);

  // Open the metric page on the same window the user is looking at.
  const openMetric = useCallback(
    (key: ReportRingKey) => {
      navigate(`/report/${key}?period=${period}&offset=${offset}`);
    },
    [navigate, period, offset]
  );

  const changePeriod = useCallback((next: SummaryPeriod) => {
    setPeriod(next);
    // Offsets count periods, so they do not carry across a granularity change.
    setOffset(0);
    try {
      sessionStorage.setItem(PERIOD_STORAGE_KEY, next);
    } catch {
      // Non-fatal — the choice just will not survive navigation.
    }
  }, []);

  const step = useCallback((delta: number) => {
    setOffset((o) => Math.max(0, o + delta));
  }, []);

  const [pickerOpen, setPickerOpen] = useState(false);

  /**
   * The API takes an offset in periods, not a date, so a picked day becomes the
   * number of days back from today. Clamped at 0 — the picker never offers a
   * future day, but a stale "today" from an app left open overnight could.
   */
  const selectDate = useCallback((dateISO: string) => {
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
      today.getDate()
    ).padStart(2, '0')}`;
    setOffset(Math.max(0, daysBetweenIso(dateISO, todayIso) - 1));
    setPickerOpen(false);
  }, []);

  return (
    <main className="h-[100dvh] min-h-mobile overflow-x-hidden overflow-y-auto bg-surface pb-28 text-on-surface">
      {/* Scrolls with the page rather than sticking to the top. The header is
          four stacked things — eyebrow, title, period toggle and the date nav —
          which pinned about a third of a phone screen open above the content on
          a page whose whole job is the content. The toggle is a scroll away, and
          the bottom nav is still fixed. Summary only; other routes keep their
          sticky headers. */}
      <header className="shrink-0 bg-surface">
        <div className="px-3 pb-4 pt-[max(0.875rem,env(safe-area-inset-top))]">
          <Eyebrow tone="plum">{t('report.eyebrow')}</Eyebrow>
          {/* Not "benchmark": nothing on this page compares the user to anyone
              but herself, and the word promised a reference we do not have. */}
          <h1 className="font-display mb-3 text-[26px] leading-[1.15] text-on-surface">
            <Trans
              i18nKey={`report.titles.${period}`}
              components={{
                1: <em className="not-italic text-primary" style={{ fontFamily: FRAUNCES }} />,
              }}
            />
          </h1>

          <PeriodToggle value={period} onChange={changePeriod} />
          <PeriodNav
            data={data}
            period={period}
            onStep={step}
            onReset={() => setOffset(0)}
            onOpenCalendar={period === 'daily' ? () => setPickerOpen(true) : undefined}
          />
        </div>
      </header>

      <FirstVisitTip tip="tip-report" />

      {loading && <ReportSkeleton />}

      {!loading && error && (
        <section className="px-3 pt-2">
          <article className="rounded-[20px] border border-error/25 bg-error-container p-4">
            <p
              className="text-[14px] leading-[1.4] text-on-surface"
              style={{ fontFamily: MULISH }}
              role="alert"
            >
              {error}
            </p>
            <button
              type="button"
              onClick={refresh}
              className="mt-3 min-h-[44px] rounded-full bg-secondary px-5 text-[13px] font-medium text-on-secondary"
              style={{ fontFamily: MULISH }}
            >
              {t('common.tryAgain')}
            </button>
          </article>
        </section>
      )}

      {!loading && !error && data && (
        <ReportBody report={data} onSelectRing={openMetric} onStepBack={() => step(1)} />
      )}

      {/* What the tracking and reports are, and are not (legal and compliance review). */}
      {!loading && !error && data && (
        <p
          className="mx-4 mb-6 mt-2 border-t border-border-default pt-4 text-[11.5px] leading-relaxed text-on-surface-variant"
          style={{ fontFamily: MULISH }}
        >
          {t('report.dataNotice')}
        </p>
      )}

      {pickerOpen && (
        <SummaryDatePickerSheet
          // `periodStart` is the selected day itself on the daily view.
          selectedDate={data?.periodStart ?? ''}
          onSelectDate={selectDate}
          onClose={() => setPickerOpen(false)}
        />
      )}

      <BottomNav />
    </main>
  );
}
