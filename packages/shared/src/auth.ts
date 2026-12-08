import { z } from 'zod';
import { firstStepsSchema } from './guide.js';

export const authPurposeSchema = z.enum(['login', 'signup']);

/**
 * The Terms of Use and Privacy Policy a new account agrees to. Sent by the client with a sign-up,
 * refused by the API when missing or stale, and stored as a ConsentRecord with the account. Bump it
 * whenever either document changes materially.
 */
export const TERMS_CONSENT_VERSION = 'terms-privacy-v2';

/**
 * Her confirmation that she is 18 or older. Anuva accounts are for adults only (Terms of Use §3);
 * the API refuses to create an account without it and records it as a ConsentRecord. Bump when the
 * wording of the confirmation changes.
 */
export const AGE_CONFIRMATION_VERSION = 'age-18-plus-v1';

/**
 * Consent to collecting and processing her health information, asked on its own screen before the
 * assessment (and of existing accounts on their next visit). Bump whenever that screen's wording
 * changes materially: everyone is asked again for the new version.
 */
export const HEALTH_DATA_CONSENT_VERSION = 'health-data-v1';

/** Ticked "I am 18 or older". Required, like termsVersion, only by the call that creates the account. */
const ageConfirmed = z.literal(true).optional();

/** The version of the Terms and Privacy Policy she ticked. Required to create an account. */
const termsVersion = z.string().trim().min(1).max(40).optional();

/**
 * The alpha access code she was given (ALPHA_TESTING_ENABLED on the API). Required to create an
 * account only while alpha testing is on, and recorded on the account so each code's sign-ups can
 * be counted. Case and spaces are forgiven; the API decides whether it is valid.
 */
const alphaCode = z.string().trim().max(40).optional();
export const subscriptionPlanSchema = z.enum(['monthly', 'annual']);
export const subscriptionStatusSchema = z.enum(['trialing', 'active', 'past_due', 'canceled']);
export type SubscriptionPlan = z.infer<typeof subscriptionPlanSchema>;
export type SubscriptionStatus = z.infer<typeof subscriptionStatusSchema>;

/**
 * A patient's sign-in number: an Indian mobile, exactly 10 digits. Spaces, dashes and a leading
 * +91 / 91 / 0 are tolerated because numbers get pasted in all of those shapes; anything else is
 * refused. Returns the `+91XXXXXXXXXX` form the API stores, or null. Shared so the sign-in form
 * and the API cannot disagree about what a valid number is.
 */
export function toIndianMobile(input: string): string | null {
  const match = /^(?:\+?91|0)?(\d{10})$/.exec(input.replace(/[\s\-().]/g, ''));
  return match ? `+91${match[1]}` : null;
}

export const requestOtpBodySchema = z
  .object({
    purpose: authPurposeSchema,
    phone: z.string().trim().max(20),
    name: z.string().trim().min(2).max(80).optional(),
    termsVersion,
    alphaCode,
    ageConfirmed,
  })
  .superRefine((value, ctx) => {
    if (value.purpose === 'signup' && !value.name) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['name'],
        message: 'Name is required for signup.',
      });
    }
  });

export type RequestOtpBody = z.infer<typeof requestOtpBodySchema>;

export const requestOtpResponseSchema = z.object({
  challengeId: z.string(),
  phone: z.string(),
  maskedPhone: z.string(),
  resendAfterSeconds: z.number().int().nonnegative(),
});

export type RequestOtpResponse = z.infer<typeof requestOtpResponseSchema>;

export const verifyOtpBodySchema = z
  .object({
    challengeId: z.string().min(1),
    purpose: authPurposeSchema,
    phone: z.string().trim().max(20),
    otp: z.string().trim().length(6),
    name: z.string().trim().min(2).max(80).optional(),
    termsVersion,
    alphaCode,
    ageConfirmed,
  })
  .superRefine((value, ctx) => {
    if (value.purpose === 'signup' && !value.name) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['name'],
        message: 'Name is required for signup.',
      });
    }
  });

export type VerifyOtpBody = z.infer<typeof verifyOtpBodySchema>;

export const betaLoginBodySchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  name: z.string().trim().min(2).max(80).optional(),
  /** Required only when this email has no account yet, since that call creates one. */
  termsVersion,
  /** Checked, like termsVersion, only when this call creates the account. */
  alphaCode,
  ageConfirmed,
});

export type BetaLoginBody = z.infer<typeof betaLoginBodySchema>;

/** What the sign-up form needs to know before it is shown. Read at runtime, so no rebuild. */
export const signupConfigResponseSchema = z.object({
  alphaCodeRequired: z.boolean(),
});

export type SignupConfigResponse = z.infer<typeof signupConfigResponseSchema>;

export const authUserSchema = z.object({
  id: z.string(),
  phone: z.string(),
  name: z.string().nullable(),
  email: z.string().email().nullable(),
  onboardingCompleted: z.boolean(),
  detailedAssessmentStatus: z.enum(['not_started', 'in_progress', 'completed']),
  /**
   * How many of the detailed assessment's required questions hold an answer, for the progress shown
   * on Home. Out of `detailedAssessmentRequiredKeys.length`. Defaulted for a user cached before this
   * field existed.
   */
  detailedAssessmentAnswered: z.number().int().min(0).default(0),
  /**
   * Guide keys she has seen or dismissed (see guide.ts). Optional, not defaulted to empty: an app
   * newer than its API must read "unknown" as "seen", or every existing user would get the tour.
   */
  guideSeen: z.array(z.string()).optional(),
  /** Facts for the first-steps checklist on Home. Defaulted for a user cached before it. */
  firstSteps: firstStepsSchema.default({ checkedIn: false, chattedWithAnu: false }),
  subscriptionPlan: subscriptionPlanSchema.nullable(),
  subscriptionStatus: subscriptionStatusSchema.nullable(),
  subscriptionStartedAt: z.string().datetime().nullable(),
  trialEndsAt: z.string().datetime().nullable(),
  renewsAt: z.string().datetime().nullable(),
  hasActiveAccess: z.boolean(),
  trialAvailable: z.boolean(),
  requiresPayment: z.boolean(),
  /**
   * An alpha account not yet on a paid plan: consultations cannot be booked. Defaulted so a user
   * cached on the device before this field existed still parses (it is refreshed from the API).
   */
  consultationBookingLocked: z.boolean().default(false),
  /**
   * She has agreed to the current health-data consent (HEALTH_DATA_CONSENT_VERSION). Until she has,
   * the app shows that screen before anything else. Defaulted for a user cached before this field.
   */
  healthDataConsent: z.boolean().default(false),
  phoneVerifiedAt: z.string().datetime().nullable(),
  /** When she first opened her 14-day report; null until then. */
  report14OpenedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});

export type AuthUser = z.infer<typeof authUserSchema>;

export const authSessionResponseSchema = z.object({
  user: authUserSchema,
  isNewUser: z.boolean(),
});

export type AuthSessionResponse = z.infer<typeof authSessionResponseSchema>;

export const completeOnboardingResponseSchema = authUserSchema;

export type CompleteOnboardingResponse = z.infer<typeof completeOnboardingResponseSchema>;

export const logoutResponseSchema = z.object({
  ok: z.literal(true),
});

export type LogoutResponse = z.infer<typeof logoutResponseSchema>;

export const loginEndReasonSchema = z.enum([
  'logout',
  'expired',
  'revoked_by_user',
  'admin_revoked',
  'password_changed',
  'member_revoked',
  'member_left',
  'ended',
]);

export type LoginEndReason = z.infer<typeof loginEndReasonSchema>;

/**
 * One sign-in as she sees it on "Devices and sign-ins". `active` means the device is still signed
 * in; `current` is the device making this request. The IP is hers and shown to her as stored —
 * after the retention window it is already only a network (`1.2.3.0/24`).
 */
export const loginSessionSummarySchema = z.object({
  id: z.string(),
  current: z.boolean(),
  active: z.boolean(),
  deviceType: z.string().nullable(),
  os: z.string().nullable(),
  osVersion: z.string().nullable(),
  browser: z.string().nullable(),
  appPlatform: z.string().nullable(),
  ipAddress: z.string().nullable(),
  startedAt: z.string().datetime(),
  lastSeenAt: z.string().datetime(),
  endedAt: z.string().datetime().nullable(),
  endReason: loginEndReasonSchema.nullable(),
});

export type LoginSessionSummary = z.infer<typeof loginSessionSummarySchema>;

export const loginSessionsResponseSchema = z.object({
  sessions: z.array(loginSessionSummarySchema),
});

export type LoginSessionsResponse = z.infer<typeof loginSessionsResponseSchema>;

export const startTrialResponseSchema = authUserSchema;

export type StartTrialResponse = z.infer<typeof startTrialResponseSchema>;

export const activateOneDaySubscriptionResponseSchema = authUserSchema;

export type ActivateOneDaySubscriptionResponse = z.infer<typeof activateOneDaySubscriptionResponseSchema>;

/** POST /consents/health-data: the version of the health-data consent screen she agreed to. */
export const healthDataConsentBodySchema = z.object({
  version: z.string().trim().min(1).max(40),
});

export type HealthDataConsentBody = z.infer<typeof healthDataConsentBodySchema>;
