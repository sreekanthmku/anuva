import type { AuthUser } from '@anuva/shared';

export type FirstStepId = 'quick' | 'detailed' | 'checkIn' | 'reminders' | 'anu';

export type FirstStepItem = { id: FirstStepId; done: boolean };

/**
 * The first-steps checklist, in the order she should do them. The quick assessment is always done
 * by the time she reaches Home; it is listed anyway, so the card opens one step in rather than at
 * zero.
 */
export function firstStepItems(
  user: Pick<AuthUser, 'onboardingCompleted' | 'detailedAssessmentStatus' | 'firstSteps'>,
  remindersOn: boolean,
): FirstStepItem[] {
  return [
    { id: 'quick', done: user.onboardingCompleted },
    { id: 'detailed', done: user.detailedAssessmentStatus === 'completed' },
    { id: 'checkIn', done: user.firstSteps.checkedIn },
    { id: 'reminders', done: remindersOn },
    { id: 'anu', done: user.firstSteps.chattedWithAnu },
  ];
}

/** Notifications are on for this device. A phone without the API counts as off. */
export function notificationsGranted(): boolean {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted';
}
