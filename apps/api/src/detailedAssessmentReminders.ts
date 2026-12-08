// Detailed assessment reminders — a push asking her to start it, or to finish it.
//
// Which one depends on what she has answered:
//   - nothing saved yet        → "start" (first reminder, then a softer "still here" for the rest)
//   - some answers saved       → "N questions left", from the required questions still blank
//   - submitted                → nothing, ever again
//
// When: one daily tick at 18:00 (NUDGE_TIMEZONE, IST by default) — clear of the nudge slots
// (07:30, 12:30, 20:30) and the 15:00 missed-check-in push, and an evening is when she has the
// 8 minutes it takes. A reminder is due 1 day after her last activity, then 2, 4, 7 and 14 days
// after the reminder before it (days 1, 3, 7, 14 and 28): five at most, then silence. Activity is
// signing up while it is unstarted, and her last save once started — so any save restarts the
// sequence from the top, and someone who is working through it is never chased.
//
// Its own job, outside the nudge governor, like missed-tracking: this is one task with an end, not
// a daily suggestion. Each send is claimed on the user row before the push goes out, so a restart
// or a second instance cannot send it twice.

import cron from 'node-cron';
import { prisma } from '@anuva/database';
import { detailedAssessmentRequiredKeys, findMissingDetailedAnswers } from '@anuva/shared';
import { copy, plural, withLanguage } from './i18n/index.js';
import { logger } from './logger.js';
import { hasReachableDevice, sendToAudience } from './push/dispatch.js';

const log = logger.child({ module: 'detailed-assessment-reminders' });

const TZ = process.env.NUDGE_TIMEZONE?.trim() || 'Asia/Kolkata';
const DAY_MS = 24 * 60 * 60 * 1000;

/// Days to wait before each reminder: the first counts from her last activity, each later one
/// from the reminder before it. Its length is the most she gets before it goes quiet.
export const DETAILED_REMINDER_GAPS_DAYS = [1, 2, 4, 7, 14] as const;

/// The daily tick runs at a fixed hour, so "a day later" lands a few minutes either side of a whole
/// day. This slack keeps a reminder due at 18:00 from slipping to the next evening.
const SLACK_MS = 2 * 60 * 60 * 1000;

/// At or above this share answered, the in-progress copy says she is nearly done.
const ALMOST_DONE_RATIO = 0.8;

export const DETAILED_START_PUSH = copy('push.detailedAssessment.start', {
  title: 'Your detailed assessment is waiting',
  body: 'It takes about 8 minutes and helps ANU personalise your care. Tap to start.',
  laterTitle: 'Still time for your detailed assessment',
  laterBody: 'A few minutes of questions gives your care team the full picture. Start whenever you’re ready.',
});

const resumeTitle = plural('push.detailedAssessment.resume.title', {
  one: 'Just {{count}} question left',
  other: '{{count}} questions left in your assessment',
});

export const DETAILED_RESUME_PUSH = copy('push.detailedAssessment.resume', {
  body: 'Pick up right where you left off — your answers are saved.',
  almostBody: 'You’re nearly done. Finish now so your care team sees the full picture.',
});

export type DetailedReminderStage = 'not_started' | 'in_progress';

export type DetailedReminderInput = {
  now: Date;
  createdAt: Date;
  /// Null when she has never saved an answer.
  assessment: { status: 'in_progress' | 'completed'; updatedAt: Date } | null;
  sentAt: Date | null;
  sentCount: number;
};

/**
 * Whether a reminder is due now, and which number it is since her last activity (0-based).
 * Pure, so the schedule can be tested without a database or a clock.
 */
export function detailedReminderDue(input: DetailedReminderInput): { due: false } | { due: true; index: number } {
  const { now, createdAt, assessment, sentAt } = input;
  if (assessment?.status === 'completed') return { due: false };

  const lastActivity = assessment?.updatedAt ?? createdAt;
  // Reminders sent before her last activity belong to an earlier run of the sequence.
  const index = sentAt && sentAt > lastActivity ? input.sentCount : 0;
  if (index >= DETAILED_REMINDER_GAPS_DAYS.length) return { due: false };

  const gapDays = DETAILED_REMINDER_GAPS_DAYS[index] ?? 0;
  const from = index === 0 ? lastActivity : (sentAt as Date);
  const dueAt = from.getTime() + gapDays * DAY_MS - SLACK_MS;
  return now.getTime() >= dueAt ? { due: true, index } : { due: false };
}

/** The push for her stage, in the language already set by the caller. */
export function detailedReminderNotification(
  stage: DetailedReminderStage,
  index: number,
  answers: Record<string, string>,
): { title: string; body: string } {
  if (stage === 'not_started') {
    return index === 0
      ? { title: DETAILED_START_PUSH.title, body: DETAILED_START_PUSH.body }
      : { title: DETAILED_START_PUSH.laterTitle, body: DETAILED_START_PUSH.laterBody };
  }
  const total = detailedAssessmentRequiredKeys.length;
  const left = findMissingDetailedAnswers(answers).length;
  const almost = total > 0 && (total - left) / total >= ALMOST_DONE_RATIO;
  return {
    title: resumeTitle({ count: left }),
    body: almost ? DETAILED_RESUME_PUSH.almostBody : DETAILED_RESUME_PUSH.body,
  };
}

export async function runDetailedAssessmentReminders(now = new Date()): Promise<number> {
  const users = await prisma.user.findMany({
    where: {
      erasedAt: null,
      onboardingCompleted: true,
      // `hasReachableDevice()` is itself an OR, so the two are ANDed rather than spread side by side.
      AND: [
        { OR: [{ detailedAssessment: null }, { detailedAssessment: { status: 'in_progress' } }] },
        hasReachableDevice(),
      ],
    },
    select: {
      id: true,
      createdAt: true,
      preferredLanguage: true,
      detailedReminderSentAt: true,
      detailedReminderCount: true,
      detailedAssessment: { select: { status: true, updatedAt: true } },
    },
  });

  let sent = 0;
  for (const user of users) {
    const decision = detailedReminderDue({
      now,
      createdAt: user.createdAt,
      assessment: user.detailedAssessment,
      sentAt: user.detailedReminderSentAt,
      sentCount: user.detailedReminderCount,
    });
    if (!decision.due) continue;

    try {
      // Claimed only while the row still holds what we read: a second instance, or a tick that
      // overlaps this one, finds it changed and sends nothing.
      const claimed = await prisma.user.updateMany({
        where: { id: user.id, detailedReminderSentAt: user.detailedReminderSentAt },
        data: { detailedReminderSentAt: now, detailedReminderCount: decision.index + 1 },
      });
      if (claimed.count === 0) continue;

      const stage: DetailedReminderStage = user.detailedAssessment ? 'in_progress' : 'not_started';
      const answers: Record<string, string> = {};
      if (stage === 'in_progress') {
        const rows = await prisma.detailedAnswer.findMany({
          where: { assessment: { userId: user.id } },
          select: { questionKey: true, value: true },
        });
        for (const row of rows) answers[row.questionKey] = row.value;
      }

      const notification = withLanguage(user.preferredLanguage, () =>
        detailedReminderNotification(stage, decision.index, answers),
      );
      await sendToAudience({ kind: 'user', userId: user.id }, notification, {
        url: '/detailed-assessment',
        tag: 'detailed-assessment',
      });
      sent += 1;
    } catch (e) {
      log.error({ err: e, userId: user.id }, 'Detailed-assessment reminder failed');
    }
  }

  if (sent > 0) log.info({ sent }, 'Detailed-assessment reminders sent');
  return sent;
}

export function startDetailedAssessmentReminderJob(): void {
  if (process.env.DETAILED_ASSESSMENT_REMINDERS_DISABLED === 'true') {
    log.warn('Detailed-assessment reminders disabled via DETAILED_ASSESSMENT_REMINDERS_DISABLED');
    return;
  }
  cron.schedule('0 18 * * *', () => void runDetailedAssessmentReminders().catch((e: unknown) => {
    log.error({ err: e }, 'Detailed-assessment reminder tick failed');
  }), { timezone: TZ });
  log.info({ timezone: TZ, at: '18:00' }, 'Detailed-assessment reminder job started');
}
