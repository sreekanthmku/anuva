import { useEffect, useRef, useState } from 'react';
import type {
  MoodEmotion,
  NudgeSlot,
  QuickSymptom,
  SleepDisruption,
  SleepHoursBucket,
} from '@anuva/shared';
import { Eyebrow } from '../../shared/components/Eyebrow';
import { Check } from 'lucide-react';
import { twemojiUrl } from '../../shared/lib/twemoji';
import { NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LanguageToggle } from '../../i18n/LanguageToggle';
import { useAuth } from '../auth/auth-context';
import { announce } from '../../lib/a11y/announce';
import { AmbientWash } from './components/AmbientWash';
import { BottomNav } from './components/BottomNav';
import { NotificationPermissionDialog } from './components/NotificationPermissionDialog';
import { NotificationSyncBanner } from './components/NotificationSyncBanner';
import { FamilyCheckInCard } from '../family/FamilyCheckInCard';
import { FamilyGiftDialog } from '../family/FamilyGiftDialog';
import { FamilyMessageDialog } from '../family/FamilyMessageDialog';
import { MissedFamilyDialog } from '../family/MissedFamilyDialog';
import { useMissedFamilyNotice } from '../family/useMissedFamilyNotice';
import { useFamilyActivity } from '../family/useFamilyActivity';
import { useFamilyGift, useFamilyMessage } from '../family/useFamilyMessage';
import { CycleTrackerSheet } from './components/CycleTrackerSheet';
import { CyclePhaseBadge, CycleTrackerSummary } from './components/CycleTrackerSummary';
import { MoodLogSheet } from './components/MoodLogSheet';
import { SleepLogSheet } from './components/SleepLogSheet';
import { QuickLogMessageDialog } from './components/QuickLogMessageDialog';
import { NudgeCheckInDialog } from './components/NudgeCheckInDialog';
import { DoseSheet } from './medication/DoseSheet';
import { MedicationDueCard } from './medication/MedicationDueCard';
import { NoteForDoctorBar } from './notes/NoteForDoctorBar';
import { PeriodFlowSheet } from './components/PeriodFlowSheet';
import { Report14ReadySheet } from './components/Report14ReadySheet';
import { DetailedAssessmentCard } from './components/DetailedAssessmentCard';
import { FirstStepsCard } from '../guide/FirstStepsCard';
import { HomeTour } from '../guide/HomeTour';
import { useGuide } from '../guide/useGuide';
import { canPromptForNotifications } from '../../lib/notifications/notificationPrompt';
import {
  dismissReport14Guide,
  isReport14GuideDismissed,
  shouldGuideToReport14,
} from './report14Guide';
import { useHomeNotificationPrompt } from './hooks/useHomeNotificationPrompt';
import { useCycleTracker } from './hooks/useCycleTracker';
import { useMoodLog } from './hooks/useMoodLog';
import { useSleepLog } from './hooks/useSleepLog';
import { useQuickLog } from './hooks/useQuickLog';
import { useNudgeDay } from './hooks/useNudgeDay';
import { useDailyInsight } from './library/useLibrary';
import { useAnuHomeCard } from './hooks/useAnuHomeCard';
import { relativeTime } from '../../shared/lib/relativeTime';
import { usePeriodFlowPrompt } from './hooks/usePeriodFlowPrompt';
import {
  getCalibrationProgress,
  getMemberDay,
  getCalibrationAnchor,
  isWellnessCalibrating,
} from './wellnessCalibration';
import { useDailySummary } from './hooks/useDailySummary';
import { WellnessHeadlineCard } from './components/WellnessHeadlineCard';

const circumference = 2 * Math.PI * 42;

type QuickLogAction = 'mood' | 'sleep';

/**
 * The six tiles, as identity and emoji only. Label and sub-label are resolved through
 * `home.quickLogItems.<key>` at render — `key` is also what the count badge and the "already
 * logged" state key off, so none of that depends on the English wording.
 */
const QUICK_LOG_ITEMS: {
  key: string;
  emoji: string;
  action?: QuickLogAction;
  symptom?: QuickSymptom;
}[] = [
  { key: 'hot_flash', emoji: '🔥', symptom: 'hot_flash' },
  { key: 'sleep', emoji: '😴', action: 'sleep' },
  { key: 'mood', emoji: '🌸', action: 'mood' },
  { key: 'anxiety', emoji: '😰', symptom: 'anxiety' },
  { key: 'chills', emoji: '🥶', symptom: 'chills' },
  { key: 'irritability', emoji: '😤', symptom: 'irritability' },
];

/** The emoji half of the reply to a quick tap; its caption is `home.symptomResponse.<symptom>`. */
const QUICK_SYMPTOM_EMOJI: Record<QuickSymptom, string> = {
  hot_flash: '🌬️',
  anxiety: '🫂',
  chills: '🍵',
  irritability: '😮‍💨',
};

/** Which greeting the clock calls for. The words are `home.greeting.<slot>`. */
function getGreetingSlot(date = new Date()): 'morning' | 'afternoon' | 'evening' | 'night' {
  const hour = date.getHours();

  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

const SERIF = '"Fraunces", serif';
/// Lets Home's cards render before the tour measures them.
const TOUR_DELAY_MS = 900;

export default function AnuDashboardRoute() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const detailedStatus = user?.detailedAssessmentStatus ?? 'not_started';
  const detailedCompleted = detailedStatus === 'completed';
  const notificationPrompt = useHomeNotificationPrompt();
  const missedFamily = useMissedFamilyNotice();
  const [greetingSlot, setGreetingSlot] = useState(() => getGreetingSlot());
  // Same minute tick as the greeting: the flow prompt opens at noon, and a user
  // already sitting on this page must not have to reload to see it.
  const [now, setNow] = useState(() => new Date());
  const [cycleOpen, setCycleOpen] = useState(false);
  const [moodOpen, setMoodOpen] = useState(false);
  const [moodSaving, setMoodSaving] = useState(false);
  const [sleepOpen, setSleepOpen] = useState(false);
  const [sleepSaving, setSleepSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [nudgeSlot, setNudgeSlot] = useState<NudgeSlot | null>(null);
  // A medication reminder's dose card: from `?dose=` (the notification) or the due card.
  const [doseId, setDoseId] = useState<string | null>(null);
  const [doseRefresh, setDoseRefresh] = useState(0);
  const toastTimer = useRef<number | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  };

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    []
  );
  const [quickMessage, setQuickMessage] = useState<{
    message: string;
    emoji: string;
    caption: string;
    count: number;
  } | null>(null);
  const cycle = useCycleTracker();
  const mood = useMoodLog();
  const sleep = useSleepLog();
  const quick = useQuickLog();
  const familyActivity = useFamilyActivity(true);
  const familyMessage = useFamilyMessage();
  const familyGift = useFamilyGift();
  const nudgeDay = useNudgeDay();
  const dailyInsight = useDailyInsight();
  const anuCard = useAnuHomeCard();
  const flowPrompt = usePeriodFlowPrompt({
    cycleData: cycle.data,
    now,
    onLogFlow: cycle.logFlow,
  });
  const todayMood = mood.data?.today ?? null;
  const todaySleep = sleep.data?.today ?? null;
  const quickCounts = quick.data?.counts ?? null;

  // Trackers the Quick log grid cannot reach — energy, stress, focus and the
  // rest live on /track, and three of the six summary gauges depend on them.
  const unanswered = (nudgeDay.data?.trackers ?? []).filter((t) => !t.answered);
  const remainingTrackers = unanswered.length;
  // Tracker labels come from the server with the day sheet, so they are rendered as given; only
  // the "and N more" frame around them is ours to translate.
  const remainingLabels =
    unanswered.length <= 3
      ? unanswered.map((tracker) => tracker.label).join(', ')
      : t('home.remainingTrackersOverflow', {
          list: unanswered
            .slice(0, 3)
            .map((tracker) => tracker.label)
            .join(', '),
          count: unanswered.length - 3,
        });

  const handleLogMood = async (feeling: number, emotions: MoodEmotion[]) => {
    setMoodSaving(true);
    try {
      await mood.logMood(feeling, emotions);
      announce(t('a11y.tracking.moodSaved'));
      await nudgeDay.reload();
    } finally {
      setMoodSaving(false);
    }
  };

  const handleLogSleep = async (
    quality: number,
    hours: SleepHoursBucket | null,
    disruptions: SleepDisruption[]
  ) => {
    setSleepSaving(true);
    try {
      await sleep.logSleep(quality, hours, disruptions);
      announce(t('a11y.tracking.sleepSaved'));
      await nudgeDay.reload();
    } finally {
      setSleepSaving(false);
    }
  };

  const handleQuickLog = (action?: QuickLogAction) => {
    if (action === 'mood') {
      if (todayMood) {
        showToast(t('home.moodAlreadyLogged'));
        return;
      }
      setMoodOpen(true);
    }
    if (action === 'sleep') {
      if (todaySleep) {
        showToast(t('home.sleepAlreadyLogged'));
        return;
      }
      setSleepOpen(true);
    }
  };

  const handleLogSymptom = async (symptom: QuickSymptom) => {
    try {
      const result = await quick.logSymptom(symptom);
      // A hot-flash tap now fills that day's heat tracker, so the day sheet
      // behind the "more to log" line is stale until reloaded.
      await nudgeDay.reload();
      setQuickMessage({
        message: result.message,
        emoji: QUICK_SYMPTOM_EMOJI[symptom],
        caption: t(`home.symptomResponse.${symptom}`),
        count: result.todayCount,
      });
    } catch {
      showToast(t('home.couldNotLog'));
    }
  };
  // Capitalised on the way out rather than trusted from the profile: names arrive from an OTP
  // sign-up where people type "sneha" as often as "Sneha", and the dashboard heading is the one
  // place in the app that renders her name at 40px.
  const rawFirstName = user?.name?.trim().split(/\s+/)[0] || t('home.nameFallback');
  const firstName = rawFirstName.charAt(0).toUpperCase() + rawFirstName.slice(1);
  const profileInitial = firstName.charAt(0).toUpperCase() || 'U';
  const journeyAnchor = getCalibrationAnchor(user);
  const isCalibrating = isWellnessCalibrating(journeyAnchor);
  const calibration = journeyAnchor ? getCalibrationProgress(journeyAnchor) : null;
  const member = journeyAnchor ? getMemberDay(journeyAnchor) : null;
  const calibrationArc =
    calibration && circumference > 0
      ? (calibration.day / calibration.totalDays) * circumference
      : 0;

  // Only fetched once the countdown is over — see `useDailySummary`.
  const dailySummary = useDailySummary(!isCalibrating);

  // Day 15 onwards, until she opens it: her 14-day report is ready. Behind the notification
  // prompt rather than stacked on it; closing it hides it until the app is next opened.
  const [report14GuideDismissed, setReport14GuideDismissed] = useState(isReport14GuideDismissed);
  const showReport14Guide =
    shouldGuideToReport14(user, now) && !report14GuideDismissed && !notificationPrompt.open;
  const closeReport14Guide = () => {
    dismissReport14Guide();
    setReport14GuideDismissed(true);
  };

  useEffect(() => {
    const tick = () => {
      setGreetingSlot(getGreetingSlot());
      setNow(new Date());
    };

    tick();
    const intervalId = window.setInterval(tick, 60_000);

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const requestedNudge = searchParams.get('nudge');
    if (
      requestedNudge === 'morning' ||
      requestedNudge === 'afternoon' ||
      requestedNudge === 'evening'
    ) {
      setNudgeSlot(requestedNudge);
    }
  }, [searchParams]);

  useEffect(() => {
    const requestedDose = searchParams.get('dose');
    if (requestedDose) setDoseId(requestedDose);
  }, [searchParams]);

  const closeDoseSheet = () => {
    setDoseId(null);
    setDoseRefresh((n) => n + 1);
    if (searchParams.has('dose')) {
      const next = new URLSearchParams(searchParams);
      next.delete('dose');
      setSearchParams(next, { replace: true });
    }
  };

  // `?cycle=1` — the home card's cycle signals link here, and the tracker is a
  // sheet on this screen rather than a route of its own.
  useEffect(() => {
    if (searchParams.get('cycle') === '1') setCycleOpen(true);
  }, [searchParams]);

  const closeCycleSheet = () => {
    setCycleOpen(false);
    if (searchParams.has('cycle')) {
      const next = new URLSearchParams(searchParams);
      next.delete('cycle');
      setSearchParams(next, { replace: true });
    }
  };

  // ── The Home tour: once, on her first visit, or again from Profile (`?tour=1`). ──
  const guide = useGuide();
  const tourRequested = searchParams.get('tour') === '1';
  const tourDue = !!user?.onboardingCompleted && !guide.seen('home-tour');
  const [tourOpen, setTourOpen] = useState(false);
  // Whatever she came to Home for comes first: a reminder's dose, a nudge, the cycle sheet, the
  // family popup. The tour waits for an open with nothing else on.
  const tourBlocked = missedFamily.shown || !!doseId || !!nudgeSlot || cycleOpen;
  useEffect(() => {
    if (tourOpen || tourBlocked || !(tourDue || tourRequested)) return;
    const id = window.setTimeout(() => setTourOpen(true), TOUR_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [tourOpen, tourBlocked, tourDue, tourRequested]);
  // While it is due or running, the permission popup and the report sheet wait their turn.
  const tourHolds = tourOpen || ((tourDue || tourRequested) && !tourBlocked);

  const closeTour = ({ declinedReminders }: { completed: boolean; declinedReminders: boolean }) => {
    setTourOpen(false);
    guide.markSeen('home-tour');
    // "Not now" at the tour's last stop is her answer; the permission popup must not ask again.
    if (declinedReminders) notificationPrompt.dismiss();
    if (searchParams.has('tour')) {
      const next = new URLSearchParams(searchParams);
      next.delete('tour');
      setSearchParams(next, { replace: true });
    }
  };

  const closeNudgeDialog = () => {
    setNudgeSlot(null);
    if (searchParams.has('nudge')) {
      const next = new URLSearchParams(searchParams);
      next.delete('nudge');
      setSearchParams(next, { replace: true });
    }
  };

  return (
    /* `isolate` is load-bearing: it makes this the stacking context that keeps
       AmbientWash's `-z-10` above the cream background and below the content. */
    <main className="isolate h-[100dvh] min-h-mobile overflow-x-hidden overflow-y-auto bg-surface pb-28 pt-8 text-on-surface">
      <AmbientWash band={dailySummary.data?.headline.band} />
      <MissedFamilyDialog
        open={missedFamily.open}
        items={missedFamily.items}
        readiness={missedFamily.readiness}
        onClose={missedFamily.close}
      />
      {/* One popup per app open: when the "you missed" one has shown, the regular one waits. */}
      <NotificationPermissionDialog
        open={notificationPrompt.open && !missedFamily.shown && !tourHolds}
        isRegistering={notificationPrompt.isRegistering}
        onAccept={notificationPrompt.accept}
        onDismiss={notificationPrompt.dismiss}
      />
      <Report14ReadySheet
        open={showReport14Guide && !tourHolds}
        onOpenReport={() => navigate('/assessment-report')}
        onClose={closeReport14Guide}
      />
      <section className="px-3 pb-2.5">
        {notificationPrompt.syncMessage && (
          <NotificationSyncBanner
            message={notificationPrompt.syncMessage}
            onRetry={notificationPrompt.retrySync}
            onDismiss={notificationPrompt.clearSyncMessage}
          />
        )}

        {notificationPrompt.profileHint && (
          <NotificationSyncBanner
            message={t(
              notificationPrompt.profileHint === 'blocked'
                ? 'notificationPrompt.blockedHint'
                : 'notificationPrompt.laterHint'
            )}
            action={{
              label: t('notificationPrompt.openProfile'),
              onClick: () => navigate('/profile'),
            }}
            onDismiss={notificationPrompt.clearProfileHint}
          />
        )}

        <header className="mb-[18px] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img
              src="/anuva-logo-icon.png"
              alt={t('common.logoAlt')}
              className="h-10 w-10 object-contain"
            />
            <span
              className="text-[16px] tracking-[0.16em] text-on-surface"
              style={{ fontFamily: '"Fraunces", sans-serif', fontWeight: 500 }}
            >
              {t('common.brandName')}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <LanguageToggle variant="compact" />
            <NavLink
              to="/profile"
              aria-label={t('home.openProfile')}
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-full border text-[14px] text-primary transition-opacity hover:opacity-90"
              style={{
                background: '#EFE4D8',
                borderColor: 'rgba(180, 159, 176, 0.35)',
                fontFamily: '"Fraunces", sans-serif',
                fontWeight: 500,
              }}
            >
              {profileInitial}
            </NavLink>
          </div>
        </header>

        <p
          className="text-[12px] font-semibold uppercase tracking-[0.14em] text-on-surface-variant"
          style={{ fontFamily: '"Mulish", sans-serif' }}
        >
          {t('home.greetingWithComma', { greeting: t(`home.greeting.${greetingSlot}`) })}
        </p>
        <h1
          className="mt-1 text-[40px] leading-[1.05] text-primary"
          style={{ fontFamily: SERIF, fontWeight: 500 }}
        >
          {firstName}
        </h1>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <span
            className="rounded-full bg-surface-container px-3 py-1 text-[12.5px] font-medium text-on-surface-variant"
            style={{ fontFamily: '"Mulish", sans-serif' }}
          >
            {t('home.dayWeek', { day: member?.day ?? 1, week: member?.week ?? 1 })}
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full bg-tertiary-container px-3 py-1 text-[12.5px] font-semibold text-on-tertiary-container"
            style={{ fontFamily: '"Mulish", sans-serif' }}
          >
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-tertiary" />
            {t('home.perimenopause')}
          </span>
        </div>
      </section>

      {/* Two weeks of countdown, then the real thing.
          After calibration this is the *same* card the summary page opens
          with — same component, same daily window — so the number she sees on
          home and the number she sees on the summary cannot disagree. */}
      <section className="px-3" data-tour="score">
        <MedicationDueCard refreshKey={doseRefresh} onOpen={setDoseId} />
        {isCalibrating ? (
          <article className="flex items-center gap-4 rounded-[20px] bg-primary-container px-4 py-4">
            <div
              className="relative h-24 w-24 shrink-0"
              role="img"
              aria-label={
                calibration
                  ? t('a11y.tracking.calibrationRing', {
                      day: calibration.day,
                      total: calibration.totalDays,
                    })
                  : t('home.calibrating')
              }
            >
              <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true" focusable="false">
                <circle
                  cx="48"
                  cy="48"
                  r="42"
                  fill="none"
                  stroke="rgba(94,53,102,0.16)"
                  strokeWidth="6"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="42"
                  fill="none"
                  stroke="#5E3566"
                  strokeWidth="6"
                  strokeDasharray={`${calibrationArc} ${circumference}`}
                  strokeLinecap="round"
                  transform="rotate(-90 48 48)"
                  opacity={0.6}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span
                  className="text-[22px] leading-none text-on-surface"
                  style={{ fontFamily: '"Mulish", sans-serif' }}
                >
                  {calibration ? `${calibration.day}/${calibration.totalDays}` : '—'}
                </span>
                <span
                  className="mt-1 text-[8.5px] uppercase tracking-[0.18em] text-outline"
                  style={{ fontFamily: '"Mulish", sans-serif' }}
                >
                  {t('home.calibrating')}
                </span>
              </div>
            </div>

            <div className="flex-1">
              <Eyebrow>{t('home.firstTwoWeeks')}</Eyebrow>
              <p
                className="mb-2.5 text-[20px] leading-[1.25] text-on-surface"
                style={{ fontFamily: SERIF }}
              >
                {t('home.learningRhythm')}
              </p>
              {calibration && (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface-bright px-3 py-1.5 text-[12px] font-medium text-on-surface-variant"
                  style={{ fontFamily: '"Mulish", sans-serif' }}
                >
                  {t('home.dayOf', { day: calibration.day, total: calibration.totalDays })}
                  {calibration.daysRemaining > 0
                    ? t('home.daysLeft', { count: calibration.daysRemaining })
                    : ''}
                </span>
              )}
            </div>
          </article>
        ) : dailySummary.data ? (
          <WellnessHeadlineCard headline={dailySummary.data.headline} period="daily" />
        ) : dailySummary.loading ? (
          <div
            className="h-[168px] animate-pulse rounded-[20px] bg-surface-raised"
            role="status"
            aria-busy="true"
          >
            <span className="sr-only">{t('home.loadingWellness')}</span>
          </div>
        ) : (
          <article className="rounded-[20px] border border-border-default bg-surface-raised px-4 py-4">
            <Eyebrow>{t('home.todaysWellness')}</Eyebrow>
            <p
              role="alert"
              className="text-[14px] leading-[1.4] text-on-surface-variant"
              style={{ fontFamily: '"Mulish", sans-serif' }}
            >
              {dailySummary.error}
            </p>
            <button
              type="button"
              onClick={dailySummary.refresh}
              className="mt-3 min-h-[44px] rounded-full bg-secondary px-5 text-[13px] font-medium text-on-secondary"
              style={{ fontFamily: '"Mulish", sans-serif' }}
            >
              {t('common.tryAgain')}
            </button>
          </article>
        )}
      </section>

      {/* Second on Home, straight after her score: until it is done, nothing she can do here matters more. */}
      {!detailedCompleted && (
        <section className="px-3 pt-3" data-tour="detailed">
          <DetailedAssessmentCard
            status={detailedStatus === 'in_progress' ? 'in_progress' : 'not_started'}
            answered={user?.detailedAssessmentAnswered ?? 0}
            onOpen={() => navigate('/detailed-assessment')}
          />
        </section>
      )}

      <section className="px-3 pt-3 empty:hidden">
        <FirstStepsCard onEnableReminders={notificationPrompt.accept} />
      </section>

      {anuCard.card && (
        <section className="px-3 pt-3">
          <article className="rounded-[20px] bg-secondary-container px-[18px] py-4">
            <div className="flex items-start gap-3">
              <img
                src="/anu.png"
                alt={t('home.anuAvatarAlt')}
                className="mt-0.5 h-8 w-8 shrink-0 object-contain"
              />
              <div className="flex-1">
                <Eyebrow>
                  {anuCard.card.sinceAt
                    ? t('home.anuEyebrowSince', { since: relativeTime(anuCard.card.sinceAt) })
                    : t('home.anuEyebrow')}
                </Eyebrow>
                <p
                  className="text-[16px] leading-[1.45] text-on-surface"
                  style={{ fontFamily: SERIF }}
                >
                  &quot;{anuCard.card.text}&quot;
                </p>
                <div className="mt-4 flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => anuCard.accept()}
                    className="rounded-full bg-primary px-5 py-2.5 text-[14px] font-semibold text-on-primary transition-opacity active:opacity-85"
                    style={{ fontFamily: '"Mulish", sans-serif' }}
                  >
                    {anuCard.card.primary.label}
                  </button>
                  <button
                    type="button"
                    onClick={() => anuCard.dismiss()}
                    className="rounded-full border border-primary/25 px-5 py-2.5 text-[14px] font-semibold text-primary transition-colors active:bg-primary/5"
                    style={{ fontFamily: '"Mulish", sans-serif' }}
                  >
                    {t('home.later')}
                  </button>
                </div>
              </div>
            </div>
          </article>
        </section>
      )}

      {nudgeDay.data && nudgeDay.data.answeredCount < nudgeDay.data.total && (
        <section className="px-3 pt-3">
          <button
            type="button"
            onClick={() => navigate('/track')}
            className="flex w-full items-center justify-between rounded-[20px] border border-border-default bg-surface-container-low px-[18px] py-4 text-left transition-opacity active:opacity-80"
          >
            <div>
              <Eyebrow>{t('home.completeYourDay')}</Eyebrow>
              <p
                className="text-[15px] font-medium text-on-surface"
                style={{ fontFamily: '"Mulish", sans-serif' }}
              >
                {t('home.checkInsLeft', {
                  count: nudgeDay.data.total - nudgeDay.data.answeredCount,
                })}
              </p>
            </div>
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-[15px] text-primary"
            >
              →
            </span>
          </button>
        </section>
      )}

      <section className="px-3 pt-3" data-tour="quicklog">
        <div className="mb-3 flex items-end justify-between">
          <Eyebrow>{t('home.quickLog')}</Eyebrow>
          <span
            className="text-[12px] text-on-surface-variant"
            style={{ fontFamily: '"Mulish", sans-serif' }}
          >
            {t('home.tapToTrack')}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {QUICK_LOG_ITEMS.map((item) => {
            const interactive = Boolean(item.action || item.symptom);
            const symptomCount = item.symptom ? (quickCounts?.[item.symptom] ?? 0) : 0;
            let sub = t(`home.quickLogItems.${item.key}.sub`);
            let logged = false;
            if (item.action === 'mood' && todayMood) {
              sub = t(`home.moodFeeling.${todayMood.feeling}`, { defaultValue: sub });
              logged = true;
            } else if (item.action === 'sleep' && todaySleep) {
              sub = t(`home.sleepQuality.${todaySleep.quality}`, { defaultValue: sub });
              logged = true;
            }
            return (
              <button
                key={item.key}
                type="button"
                disabled={!interactive}
                onClick={() =>
                  item.symptom ? handleLogSymptom(item.symptom) : handleQuickLog(item.action)
                }
                className={`flex min-h-[92px] flex-col justify-between rounded-[18px] border bg-surface-container-low p-3 text-left outline-none transition-opacity focus:outline-none focus-visible:outline-none enabled:active:opacity-80 disabled:cursor-default ${
                  logged ? 'border-primary/30' : 'border-border-default'
                }`}
                style={{ WebkitTapHighlightColor: 'transparent' }}
              >
                <span className="flex items-start justify-between">
                  <img
                    src={twemojiUrl(item.emoji)}
                    alt=""
                    aria-hidden="true"
                    width={32}
                    height={32}
                    style={{ opacity: logged ? 0.5 : 1 }}
                  />
                  {logged ? (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-on-primary">
                      <Check size={12} strokeWidth={3} />
                      <span className="sr-only">{t('quickLogDialog.logged')}</span>
                    </span>
                  ) : (
                    symptomCount > 0 && (
                      <span
                        className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary"
                        style={{ fontFamily: '"Mulish", sans-serif' }}
                      >
                        <span aria-hidden="true">{symptomCount}×</span>
                        <span className="sr-only">
                          {t('a11y.tracking.loggedTimesToday', { count: symptomCount })}
                        </span>
                      </span>
                    )
                  )}
                </span>
                <span>
                  <span
                    className="block text-[14px] font-semibold leading-tight text-on-surface"
                    style={{ fontFamily: '"Mulish", sans-serif' }}
                  >
                    {t(`home.quickLogItems.${item.key}.label`)}
                  </span>
                  <span
                    className="mt-1 block text-[11.5px] leading-snug text-on-surface-variant"
                    style={{ fontFamily: '"Mulish", sans-serif' }}
                  >
                    {sub}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* The grid covers six taps; the day carries eleven trackers. Without
            this line the grid reads as the whole of today's logging, and the
            summary gauges for energy, stress and focus stay empty with no
            visible reason why. */}
        {remainingTrackers > 0 && (
          <button
            type="button"
            onClick={() => navigate('/track')}
            className="mt-2 flex w-full items-center justify-between gap-2 rounded-[18px] border border-border-default bg-surface-container-low px-[18px] py-3 text-left transition-opacity active:opacity-80"
          >
            <span>
              <span
                className="block text-[13.5px] font-semibold leading-tight text-on-surface"
                style={{ fontFamily: '"Mulish", sans-serif' }}
              >
                {t('home.moreToLog', { count: remainingTrackers })}
              </span>
              <span
                className="mt-0.5 block text-[11.5px] leading-snug text-on-surface-variant"
                style={{ fontFamily: '"Mulish", sans-serif' }}
              >
                {remainingLabels}
              </span>
            </span>
            <span aria-hidden="true" className="text-[15px] text-primary">
              →
            </span>
          </button>
        )}
      </section>

      <NoteForDoctorBar />

      <FamilyCheckInCard activity={familyActivity.data} />

      <section className="px-3 pt-3">
        <button
          type="button"
          onClick={() => setCycleOpen(true)}
          className="w-full rounded-[20px] bg-primary-fixed px-[18px] py-4 text-left transition-opacity active:opacity-80"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <Eyebrow className="mb-0">{t('home.cycleTracker')}</Eyebrow>
            {cycle.data?.phase ? <CyclePhaseBadge phase={cycle.data.phase} /> : null}
          </div>
          <CycleTrackerSummary cycleData={cycle.data} loading={cycle.loading} />
        </button>
      </section>

      {/* Always shown. */}
      <section className="px-3 pt-3">
        <button
          type="button"
          onClick={() => navigate('/qa')}
          className="w-full rounded-[20px] bg-secondary-container px-[18px] py-4 text-left transition-opacity active:opacity-90"
        >
          <Eyebrow>{t('qa.eyebrow')}</Eyebrow>
          <p
            className="text-[18px] leading-[1.35] text-on-surface"
            style={{ fontFamily: SERIF, fontWeight: 500 }}
          >
            {t('home.askAnonymously')}
          </p>
          <p
            className="mt-1.5 text-[13px] leading-[1.5] text-on-surface-variant"
            style={{ fontFamily: '"Mulish", sans-serif' }}
          >
            {t('qa.anonymousBody')}
          </p>
          <span
            className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-on-secondary-container"
            style={{ fontFamily: '"Mulish", sans-serif' }}
          >
            {t('home.askQuestion')}
            <span aria-hidden="true">→</span>
          </span>
        </button>
      </section>

      {dailyInsight && (
        <section className="px-3 pb-5 pt-3">
          <button
            type="button"
            onClick={() => navigate(`/library/${dailyInsight.article.slug}`)}
            className="w-full rounded-[20px] bg-tertiary-container px-[18px] py-4 text-left transition-opacity active:opacity-90"
          >
            <Eyebrow tone="gold">{t('home.todaysInsight')}</Eyebrow>
            <p className="text-[18px] leading-[1.45] text-on-surface" style={{ fontFamily: SERIF }}>
              {dailyInsight.text}
            </p>
            <div className="mt-3.5 flex items-center justify-between gap-3">
              <span
                className="text-[12px] font-medium text-on-surface-variant"
                style={{ fontFamily: '"Mulish", sans-serif' }}
              >
                {dailyInsight.article.author.name} · {dailyInsight.article.author.credential}
              </span>
              <span
                className="shrink-0 text-[13px] font-semibold text-on-tertiary-container"
                style={{ fontFamily: '"Mulish", sans-serif' }}
              >
                {t('home.read')}
              </span>
            </div>
          </button>
        </section>
      )}

      <CycleTrackerSheet
        open={cycleOpen}
        onClose={closeCycleSheet}
        cycleData={cycle.data}
        loading={cycle.loading}
        onSetup={cycle.setup}
        onLogPeriod={cycle.logPeriod}
        onEndPeriod={cycle.endPeriod}
        onUpdatePeriod={cycle.updatePeriod}
        onLogFlow={cycle.logFlow}
        onDeletePeriod={cycle.deletePeriod}
        onRestorePeriod={cycle.restorePeriod}
        onUpdateSettings={cycle.updateSettings}
      />

      <MoodLogSheet
        open={moodOpen}
        initialFeeling={todayMood?.feeling ?? null}
        initialEmotions={todayMood?.emotions ?? []}
        saving={moodSaving}
        onClose={() => setMoodOpen(false)}
        onSave={handleLogMood}
      />

      <SleepLogSheet
        open={sleepOpen}
        initialQuality={todaySleep?.quality ?? null}
        initialHours={todaySleep?.hours ?? null}
        initialDisruptions={todaySleep?.disruptions ?? []}
        saving={sleepSaving}
        onClose={() => setSleepOpen(false)}
        onSave={handleLogSleep}
      />

      <FamilyMessageDialog message={familyMessage.message} onDismiss={familyMessage.dismiss} />

      <FamilyGiftDialog gift={familyGift.gift} onDismiss={familyGift.dismiss} />

      <QuickLogMessageDialog
        open={quickMessage !== null}
        message={quickMessage?.message ?? ''}
        emoji={quickMessage?.emoji ?? ''}
        caption={quickMessage?.caption ?? ''}
        onClose={() => setQuickMessage(null)}
      />

      {doseId && (
        <DoseSheet
          doseId={doseId}
          onClose={closeDoseSheet}
          onAnswered={(message) => {
            closeDoseSheet();
            showToast(message);
          }}
        />
      )}

      {nudgeSlot && (
        <NudgeCheckInDialog
          slot={nudgeSlot}
          onClose={closeNudgeDialog}
          onComplete={nudgeDay.reload}
        />
      )}

      {/*
        In-app popup, not a notification. Yields to every other modal so only one
        thing is ever on screen — including the cycle drawer, which must never
        have this stacked on top of it.
      */}
      <PeriodFlowSheet
        open={
          flowPrompt.open &&
          flowPrompt.date !== null &&
          !notificationPrompt.open &&
          !nudgeSlot &&
          !doseId &&
          !cycleOpen &&
          !moodOpen &&
          !sleepOpen &&
          quickMessage === null
        }
        date={flowPrompt.date ?? ''}
        saving={flowPrompt.saving}
        onClose={flowPrompt.skip}
        onSave={flowPrompt.save}
      />

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--bottom-nav-height)+16px)] z-[80] flex justify-center px-4">
          <div
            className="max-w-[340px] rounded-full border border-border-default bg-surface-raised px-4 py-2.5 text-[12px] text-on-surface border border-border-default"
            style={{ fontFamily: '"Mulish", -apple-system, system-ui, sans-serif' }}
            role="status"
          >
            {toast}
          </div>
        </div>
      )}

      <HomeTour
        open={tourOpen}
        calibrating={isCalibrating}
        firstName={firstName}
        canAskReminders={canPromptForNotifications()}
        onEnableReminders={notificationPrompt.accept}
        onClose={closeTour}
      />

      <BottomNav />
    </main>
  );
}
