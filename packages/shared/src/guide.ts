import { z } from 'zod';

// ─────────────────────────────────────────────
// In-app guide: the Home tour, the first-steps checklist and the one-time tips on each screen.
// Each key, once in `AuthUser.guideSeen`, stays seen on every device she signs in on.
// ─────────────────────────────────────────────

export const guideKeys = [
  'home-tour',
  'first-steps-hidden',
  'tip-chat',
  'tip-track',
  'tip-report',
  'tip-care',
  'tip-library',
  'tip-qa',
  'tip-booking',
] as const;

export const guideKeySchema = z.enum(guideKeys);
export type GuideKey = z.infer<typeof guideKeySchema>;

export const markGuideSeenBodySchema = z.object({ key: guideKeySchema });
export type MarkGuideSeenBody = z.infer<typeof markGuideSeenBodySchema>;

/** What the first-steps checklist needs from the server; the rest it reads from the user itself. */
export const firstStepsSchema = z.object({
  /** She has logged at least one day. */
  checkedIn: z.boolean(),
  /** She has sent ANU at least one message. */
  chattedWithAnu: z.boolean(),
});
export type FirstSteps = z.infer<typeof firstStepsSchema>;
