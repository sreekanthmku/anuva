import { describe, expect, it } from 'vitest';
import { detailedAssessmentRequiredKeys } from '@anuva/shared';
import {
  DETAILED_REMINDER_GAPS_DAYS,
  detailedReminderDue,
  detailedReminderNotification,
} from '../src/detailedAssessmentReminders.js';

const DAY = 24 * 60 * 60 * 1000;
const signup = new Date('2026-12-01T12:00:00+05:30');
const at = (days: number, hour = 18) => new Date(signup.getTime() + days * DAY + (hour - 12) * 60 * 60 * 1000);

describe('detailedReminderDue', () => {
  it('sends the first reminder the evening after sign-up, not the same evening', () => {
    const base = { createdAt: signup, assessment: null, sentAt: null, sentCount: 0 };
    expect(detailedReminderDue({ ...base, now: at(0) })).toEqual({ due: false });
    expect(detailedReminderDue({ ...base, now: at(1) })).toEqual({ due: true, index: 0 });
  });

  it('follows the gaps after each reminder: days 1, 3, 7, 14, 28, then stops', () => {
    let sentAt: Date | null = null;
    let sentCount = 0;
    const sentOn: number[] = [];
    for (let day = 0; day <= 60; day += 1) {
      const now = at(day);
      const decision = detailedReminderDue({ now, createdAt: signup, assessment: null, sentAt, sentCount });
      if (decision.due) {
        sentOn.push(day);
        sentAt = now;
        sentCount = decision.index + 1;
      }
    }
    expect(sentOn).toEqual([1, 3, 7, 14, 28]);
    expect(sentOn).toHaveLength(DETAILED_REMINDER_GAPS_DAYS.length);
  });

  it('spaces out reminders for an account that signed up long ago, instead of one a day', () => {
    const old = new Date('2026-01-01T10:00:00+05:30');
    const now = new Date('2026-12-08T18:00:00+05:30');
    const first = detailedReminderDue({ now, createdAt: old, assessment: null, sentAt: null, sentCount: 0 });
    expect(first).toEqual({ due: true, index: 0 });
    const nextDay = new Date(now.getTime() + DAY);
    expect(detailedReminderDue({ now: nextDay, createdAt: old, assessment: null, sentAt: now, sentCount: 1 })).toEqual({
      due: false,
    });
  });

  it('restarts the sequence when she saves after a reminder', () => {
    const sentAt = at(28);
    const assessment = { status: 'in_progress' as const, updatedAt: at(40, 10) };
    // All five were used up before; the save makes the next one due a day after it.
    expect(detailedReminderDue({ now: at(40), createdAt: signup, assessment, sentAt, sentCount: 5 })).toEqual({ due: false });
    expect(detailedReminderDue({ now: at(41), createdAt: signup, assessment, sentAt, sentCount: 5 })).toEqual({
      due: true,
      index: 0,
    });
  });

  it('never reminds once she has submitted', () => {
    const assessment = { status: 'completed' as const, updatedAt: at(2) };
    expect(detailedReminderDue({ now: at(30), createdAt: signup, assessment, sentAt: null, sentCount: 0 })).toEqual({
      due: false,
    });
  });
});

describe('detailedReminderNotification', () => {
  it('asks her to start, softer after the first time', () => {
    expect(detailedReminderNotification('not_started', 0, {}).title).toBe('Your detailed assessment is waiting');
    expect(detailedReminderNotification('not_started', 2, {}).title).toBe('Still time for your detailed assessment');
  });

  it('counts the required questions still unanswered', () => {
    const answers = Object.fromEntries(detailedAssessmentRequiredKeys.slice(0, 3).map((key) => [key, 'x']));
    const left = detailedAssessmentRequiredKeys.length - 3;
    const push = detailedReminderNotification('in_progress', 0, answers);
    expect(push.title).toBe(`${left} questions left in your assessment`);
    expect(push.body).toBe('Pick up right where you left off — your answers are saved.');
  });

  it('says she is nearly done when most of it is answered', () => {
    const keys = detailedAssessmentRequiredKeys.slice(0, -1);
    const answers = Object.fromEntries(keys.map((key) => [key, 'x']));
    const push = detailedReminderNotification('in_progress', 0, answers);
    expect(push.title).toBe('Just 1 question left');
    expect(push.body).toMatch(/nearly done/);
  });
});
