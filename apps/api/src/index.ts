import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { config } from 'dotenv';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(__dirname, '../../../.env') });

// Ahead of every import below, and deliberately so: the Sentry SDK instruments `http`, Express and
// Prisma as those modules load, so it has to be evaluated first or it has nothing to patch. ESM
// evaluates imports in source order, which is what makes this position meaningful rather than
// cosmetic. It loads its own `.env` for the same reason — the `config()` call above does not run
// until every import here has already been evaluated. See `instrument.ts`.
import { sentryEnabled } from './instrument.js';
import * as Sentry from '@sentry/node';

import cors from 'cors';
import express from 'express';
import { JOINT_TEXT } from './i18n/joints.js';
import {
  fill,
  languageMiddleware,
  requestedLanguage,
  t,
  translateMessage,
  withLanguage,
  type Vars,
} from './i18n/index.js';
import { languageForUser } from './i18n/recipients.js';
import { startTranslationOverrides } from './i18n/store.js';
import { clientPushConfig, vapidKeys, webPushMisconfigured } from './push/config.js';
import { sendDeclarativeWebPush, sendWebPush, type StoredSubscription } from './push/webPush.js';
import { PATIENT_PUSH, PATIENT_TEXT } from './patientCopy.js';
import type { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import { prisma } from '@anuva/database';
import {
  AccessToken,
  DirectFileOutput,
  EgressClient,
  EgressStatus,
  EncodedFileOutput,
  EncodedFileType,
  RoomServiceClient,
  TrackType,
  WebhookReceiver,
} from 'livekit-server-sdk';
import {
  activateOneDaySubscriptionResponseSchema,
  authSessionResponseSchema,
  authUserSchema,
  betaLoginBodySchema,
  healthDataConsentBodySchema,
  grievanceOfficerSchema,
  consultationBookingResponseSchema,
  consultationCallConsentBodySchema,
  consultationCallConsentResponseSchema,
  consultationCallEndResponseSchema,
  consultationCallJoinResponseSchema,
  consultationCallStateResponseSchema,
  consultationCallStateSchema,
  consultationDocumentSchema,
  consultationDocumentsResponseSchema,
  deleteConsultationDocumentResponseSchema,
  consultationNoteSchema,
  createConsultationNoteBodySchema,
  createConsultationNoteResponseSchema,
  uploadConsultationDocumentBodySchema,
  uploadConsultationDocumentResponseSchema,
  doctorConsultationBookingsResponseSchema,
  doctorIdentityResponseSchema,
  doctorLoginRequestSchema,
  doctorPasswordChangeRequestSchema,
  consultationSlotsQuerySchema,
  consultationSlotsResponseSchema,
  consultationSpecialistsResponseSchema,
  createConsultationBookingBodySchema,
  createConsultationSlotsBodySchema,
  createConsultationSlotsResponseSchema,
  cancelConsultationResponseSchema,
  deleteConsultationSlotParamsSchema,
  deleteConsultationSlotResponseSchema,
  myConsultationsResponseSchema,
  myConsultationSchema,
  rescheduleConsultationBodySchema,
  rescheduleConsultationResponseSchema,
  logoutResponseSchema,
  loginSessionsResponseSchema,
  pushConfigResponseSchema,
  registerFcmBodySchema,
  registerWebPushBodySchema,
  registerWebPushResponseSchema,
  unregisterWebPushBodySchema,
  unregisterWebPushResponseSchema,
  registerFcmResponseSchema,
  requestOtpBodySchema,
  pushBroadcastResponseSchema,
  startTrialResponseSchema,
  unregisterFcmBodySchema,
  unregisterFcmResponseSchema,
  requestOtpResponseSchema,
  signupConfigResponseSchema,
  verifyOtpBodySchema,
  toIndianMobile,
  cycleSetupBodySchema,
  cycleSettingsBodySchema,
  logPeriodFlowBodySchema,
  logJointBodySchema,
  jointLogSchema,
  jointStateResponseSchema,
  jointDiscomfortScore,
  type JointSeverity,
  logPeriodBodySchema,
  updatePeriodBodySchema,
  cycleStateResponseSchema,
  logMoodBodySchema,
  moodLogSchema,
  moodStateResponseSchema,
  logSleepBodySchema,
  sleepLogSchema,
  sleepStateResponseSchema,
  logQuickSymptomBodySchema,
  quickLogStateResponseSchema,
  summaryCalendarQuerySchema,
  summaryCalendarResponseSchema,
  logQuickSymptomResponseSchema,
  type QuickSymptom,
  submitNudgeResponseBodySchema,
  nudgeRespondResponseSchema,
  nudgeTodayResponseSchema,
  nudgeStateResponseSchema,
  nudgeDayResponseSchema,
  nudgeSlotSchema,
  saveDetailedAssessmentBodySchema,
  submitDetailedAssessmentBodySchema,
  detailedAssessmentStateResponseSchema,
  detailedAssessmentQuestionKeys,
  findMissingDetailedAnswers,
  detailedAssessmentRequiredKeys,
  guideKeys,
  markGuideSeenBodySchema,
  detailedSectionsForLenses,
  doctorDetailedAssessmentResponseSchema,
  anuChatBodySchema,
  anuChatResponseSchema,
  anuChatHistoryResponseSchema,
  anuChatV3ResponseSchema,
  anuChatV3HistoryResponseSchema,
  anuChatV3SummaryOfferBodySchema,
  anuV3BookingOptionsResponseSchema,
  anuChatV3BookingBodySchema,
  libraryFeedQuerySchema,
  libraryFeedResponseSchema,
  libraryArticleParamsSchema,
  libraryArticleResponseSchema,
  libraryDailyInsightResponseSchema,
  homeCardResponseSchema,
  homeCardEventBodySchema,
  anonymousQuestionTopicSchema,
  createAnonymousQuestionBodySchema,
  createAnonymousQuestionResponseSchema,
  myAnonymousQuestionsResponseSchema,
  anonymousQuestionFeedQuerySchema,
  anonymousQuestionFeedResponseSchema,
  doctorQuestionsQuerySchema,
  doctorQuestionsResponseSchema,
  doctorNotificationsQuerySchema,
  doctorNotificationsResponseSchema,
  markDoctorNotificationsReadBodySchema,
  markDoctorNotificationsReadResponseSchema,
  anonymousQuestionTopicLabel,
  answerAnonymousQuestionBodySchema,
  answerAnonymousQuestionResponseSchema,
  weeklyReportQuerySchema,
  periodReportPdfQuerySchema,
  weeklyReportResponseSchema,
  SUPPORT_TICKET_DAILY_LIMIT,
  supportTicketSchema,
  createSupportTicketBodySchema,
  createSupportTicketResponseSchema,
  mySupportTicketsResponseSchema,
  ACCOUNT_DELETION_GRACE_DAYS,
  DATA_EXPORT_COOLDOWN_HOURS,
  DATA_EXPORT_TTL_HOURS,
  ERASURE_SLA_DAYS,
  cancelDeletionRequestResponseSchema,
  createDataExportBodySchema,
  createDataExportResponseSchema,
  createDeletionRequestBodySchema,
  createDeletionRequestResponseSchema,
  privacyOtpBodySchema,
  privacyOtpResponseSchema,
  privacySummaryResponseSchema,
  type AnonymousQuestionTopic,
  type AuthUser,
  type ConsultationCallState,
} from '@anuva/shared';
import { ZodError, z } from 'zod';
import {
  BOOKABLE_DOCTOR_KEYS,
  ensureBookingCatalog,
  lensesForSpecialist,
  localizeSpecialistField,
} from './bookingCatalog.js';
import {
  CONSULTATION_DOC_DIR,
  UnsupportedDocumentTypeError,
  resolveConsultationDocumentPath,
  safeDownloadName,
  sniffDocumentMimeType,
  uploadConsultationDocument,
  writeConsultationDocument,
} from './consultationDocuments.js';
import { sendPushToAllTokens } from './fcm.js';
import { sendToAudience } from './push/dispatch.js';
import {
  notifyDoctorConsultationBooked,
  notifyDoctorConsultationCancelled,
  notifyDoctorsConsultationRescheduled,
  notifyDoctorsQuestionAsked,
} from './doctorNotifications.js';
import { notifyAskerQuestionAnswered } from './qaNotifications.js';
import {
  PERIOD_LENGTH_MAX,
  PERIOD_LENGTH_MIN,
  addDaysISO,
  assumedEndDate,
  diffDaysISO,
  buildCycleStateResponse,
  isBleedingDay,
  pendingFlowDates,
  promptableBleedingDays,
  resolveEditablePeriodId,
  todayDateOnly,
} from './cycleCalc.js';
import { startNudgeScheduler, dispatchSlot, dispatchSlotToUser, findNudgeUser } from './nudge/scheduler.js';
import { createMedicationRouter } from './medication/router.js';
import {
  createConsultationNotesRouter,
  createDoctorNotesRouter,
  createHealthNotesRouter,
} from './healthNotes/router.js';
import { consultationPublishGrant, consultationVideoEnabled } from './consultationCallMedia.js';
import { createDoctorVisitSummaryRouter, createVisitSummaryRouter } from './visitSummary/router.js';
import { getCycleData, serializePeriodFlowLog, serializePeriodLog } from './cycleData.js';
import {
  AGE_REQUIRED_MESSAGE,
  TERMS_REQUIRED_MESSAGE,
  hasAcceptedCurrentTerms,
  hasConfirmedAge,
  signupConsentsCreate,
} from './termsConsent.js';
import {
  HEALTH_DATA_CONSENT_REQUIRED_MESSAGE,
  HEALTH_DATA_CONSENT_STALE_MESSAGE,
  grantHealthDataConsent,
  hasHealthDataConsent,
  healthDataConsentInclude,
} from './healthDataConsent.js';
import { readGrievanceOfficer } from './grievanceOfficer.js';
import {
  ALPHA_CODE_REQUIRED_MESSAGE,
  CONSULTATION_BOOKING_LOCKED_MESSAGE,
  isConsultationBookingLocked,
  readAlphaAccessConfig,
  resolveAlphaCode,
} from './alphaAccess.js';
import { startMedicationReminderJob } from './medication/jobs.js';
import { startSupportRetentionJob } from './supportRetention.js';
import { eraseScope } from './privacy/erasure.js';
import { createDataExport, resolveExportPath, unlinkExportFile } from './privacy/export.js';
import { startPrivacyRetentionJobs } from './privacy/retention.js';
import { buildPrivacyCategories } from './privacy/summary.js';
import { buildPrivacyRecipients } from './privacy/recipients.js';
import {
  buildDispatch,
  storeResponse,
  currentSlot,
  startOfDay,
  getDaySheet,
  markTrackerEngagement,
} from './nudge/engine.js';
import { runNudgeSelfTest } from './nudge/selfTest.js';
import { buildSummary } from './report/build.js';
import { buildSummaryCalendar, journeyStart, summaryAnchor } from './report/calendar.js';
import { periodReportFilename, renderPeriodReportPdf } from './periodReport/render.js';
import { randomQuickLogMessage } from './quickLogMessages.js';
import { recordQuickSymptom } from './logging/writeThrough.js';
import { dayKey } from './dayKey.js';
import { answer as anuAnswer } from './anu/index.js';
import {
  answer as anuV3Answer,
  confirmBooking as anuV3ConfirmBooking,
  declineSummaryOffer as anuV3DeclineSummaryOffer,
  history as anuV3History,
  V3_MODE,
} from './anu/v3/engine.js';
import { loadBookingCatalog as loadAnuV3BookingCatalog } from './anu/v3/booking.js';
import { getDailyInsight, getLibraryArticle, getLibraryFeed } from './library.js';
import { buildHomeCard } from './homeCard/build.js';
import { prismaHomeCardStore, recordHomeCardEvent } from './homeCard/store.js';
import { isAnuChatConfigured } from './anu/openai.js';
import { loadCache, cacheStats } from './anu/cache.js';
import { httpLogger, logger } from './logger.js';
import { createAdminRouter } from './admin/index.js';
import { createReport14Router } from './report14/index.js';
import {
  createConsultationReportsRouter,
  createDoctorReportsRouter,
  readSharedDetailedAssessment,
} from './reportShares/router.js';
import { createFamilyRouter } from './family/index.js';
import { startFamilyJobs } from './family/jobs.js';
import { initialReminderSentFor, startConsultationReminderJob } from './consultationReminders.js';
import { isTrackingDate, trackingTime, TRACKING_DAY_TEXT } from './trackingDay.js';
import { startMissedTrackingJob } from './missedTracking.js';
import { startDetailedAssessmentReminderJob } from './detailedAssessmentReminders.js';
import { startPeriodReportJobs } from './periodReport/jobs.js';
import { AdminError } from './admin/errors.js';
import {
  endLoginSessions,
  loginContext,
  loginSessionCreate,
  shouldTouch,
  touchLoginSession,
} from './loginHistory.js';
import {
  OTP_EXPIRED_MESSAGE,
  OTP_TOO_MANY_ATTEMPTS_MESSAGE,
  spentChallengeRejection,
} from './otpChallenge.js';
import {
  CLEARED_LOCK_STATE,
  DUMMY_DOCTOR_PASSWORD_HASH,
  hashDoctorPassword,
  lockoutSecondsRemaining,
  nextFailureState,
  normaliseDoctorUsername,
  verifyDoctorPassword,
} from './doctorAuth.js';

const app = express();
const port = Number(process.env.PORT) || 3001;

// Login history records the client's IP, and behind Coolify's proxy `req.ip` is the proxy's
// address unless Express is told how many hops to trust. A number is a hop count; anything else is
// passed through as Express's own setting ("loopback", a subnet list). Unset keeps today's
// behaviour, which is only right when nothing sits in front of the API.
const TRUST_PROXY = process.env.TRUST_PROXY?.trim();
if (TRUST_PROXY) {
  app.set('trust proxy', /^\d+$/.test(TRUST_PROXY) ? Number(TRUST_PROXY) : TRUST_PROXY === 'true' || TRUST_PROXY);
}

const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME || 'anuva_session';
const SESSION_TTL_DAYS = Number(process.env.SESSION_TTL_DAYS || 30);
const OTP_EXPIRY_MINUTES = Number(process.env.OTP_EXPIRY_MINUTES || 10);
const OTP_RESEND_COOLDOWN_SECONDS = Number(process.env.OTP_RESEND_COOLDOWN_SECONDS || 30);
const OTP_MAX_SENDS_PER_15_MINUTES = Number(process.env.OTP_MAX_SENDS_PER_15_MINUTES || 3);
const OTP_MAX_VERIFY_ATTEMPTS = Number(process.env.OTP_MAX_VERIFY_ATTEMPTS || 5);
const TWOFACTOR_BASE_URL = process.env.TWOFACTOR_BASE_URL || 'https://2factor.in/API/V1';
const TWOFACTOR_OTP_TEMPLATE_NAME = process.env.TWOFACTOR_OTP_TEMPLATE_NAME?.trim() || '';
const FREE_TRIAL_DAYS = Math.max(1, Number(process.env.FREE_TRIAL_DAYS || 14));
/**
 * Beta-only, no-OTP login by email — for testers who don't have a phone number to receive an SMS
 * OTP with. Off by default; only meant to be flipped on for the beta environment.
 */
const BETA_EMAIL_LOGIN_ENABLED = process.env.BETA_EMAIL_LOGIN_ENABLED === 'true';
/** ALPHA_TESTING_ENABLED / ALPHA_CODES — see alphaAccess.ts. Read once; a change needs a restart. */
const ALPHA_ACCESS = readAlphaAccessConfig();
/** Named in the Privacy Policy; GRIEVANCE_OFFICER_* on the API (see grievanceOfficer.ts). */
const GRIEVANCE_OFFICER = grievanceOfficerSchema.parse(readGrievanceOfficer());
const SESSION_COOKIE_SECURE = process.env.SESSION_COOKIE_SECURE === 'true';
const SESSION_COOKIE_DOMAIN = process.env.SESSION_COOKIE_DOMAIN?.trim() || undefined;
const SESSION_COOKIE_SAME_SITE = (process.env.SESSION_COOKIE_SAME_SITE?.trim().toLowerCase() || 'lax') as
  | 'lax'
  | 'strict'
  | 'none';
const PUSH_BROADCAST_SECRET = process.env.PUSH_BROADCAST_SECRET?.trim() || '';
const LIVEKIT_URL = process.env.LIVEKIT_URL?.trim() || '';
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY?.trim() || '';
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET?.trim() || '';
const LIVEKIT_TOKEN_TTL = process.env.LIVEKIT_TOKEN_TTL?.trim() || '2h';
const LIVEKIT_RECORDING_FILE_PREFIX =
  process.env.LIVEKIT_RECORDING_FILE_PREFIX?.trim().replace(/\/+$/, '') || 'consultation-recordings';
const LIVEKIT_RECORDING_ENABLED = process.env.LIVEKIT_RECORDING_ENABLED !== 'false';
const LIVEKIT_RECORDING_AUDIO_ONLY = process.env.LIVEKIT_RECORDING_AUDIO_ONLY !== 'false';
const CALL_CONSENT_TEXT_VERSION =
  process.env.CALL_CONSENT_TEXT_VERSION?.trim() || 'recording-consent-v1';
const DOCTOR_COOKIE_NAME = process.env.DOCTOR_SESSION_COOKIE_NAME || 'anuva_doctor_session';
// Doctors handle patient PII on shared clinic devices, so their sessions are far shorter-lived
// than a patient's 30 days.
const DOCTOR_SESSION_TTL_HOURS = Math.max(1, Number(process.env.DOCTOR_SESSION_TTL_HOURS || 12));
// Questions land in one shared specialist queue, so a single account is capped per rolling day.
const ANONYMOUS_QA_DAILY_LIMIT = Math.max(1, Number(process.env.ANONYMOUS_QA_DAILY_LIMIT || 5));
// How long a support ticket is kept after it is opened. Stamped onto each row as `purgeAfter`, and
// stated in the consent notice she agrees to — the two must be changed together.
const SUPPORT_TICKET_RETENTION_DAYS = Math.max(
  30,
  Number(process.env.SUPPORT_TICKET_RETENTION_DAYS || 180),
);
// Where the egress recording volume is mounted on the API's own filesystem. Required to mix the
// per-speaker files into a combined track; without it recording still works, mixdown is skipped.
const RECORDING_LOCAL_DIR = process.env.RECORDING_LOCAL_DIR?.trim() || '';

app.use(cors({ origin: true, credentials: true }));

// Mounted ahead of every route, including the raw-body LiveKit webhook below, so nothing
// reaches a handler unlogged. Gives each request `req.log` with a reqId already attached.
app.use(httpLogger);

/**
 * LiveKit signs the raw request body, so this route has to see the unparsed bytes and must
 * therefore be registered ahead of express.json().
 *
 * Recording cannot be kicked off when the patient hits /join: the token has only just been
 * issued, so the patient is not in the room and has no audio track for egress to attach to.
 * LiveKit tells us when tracks actually appear, and that is the moment to start.
 */
app.post('/livekit/webhook', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
  if (!LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    res.status(503).end();
    return;
  }

  let event;
  try {
    const receiver = new WebhookReceiver(LIVEKIT_API_KEY, LIVEKIT_API_SECRET);
    event = await receiver.receive(req.body.toString('utf8'), req.get('Authorization'));
  } catch (error) {
    req.log.warn({ err: error }, 'Rejected LiveKit webhook: signature verification failed');
    res.status(401).end();
    return;
  }

  // Ack first: LiveKit retries on non-2xx, and none of this work is worth a retry storm.
  res.status(200).end();

  try {
    if (event.event === 'track_published' && event.room?.name) {
      await reconcileCallRecordings(event.room.name);
      return;
    }

    if (event.event === 'egress_updated' || event.event === 'egress_ended') {
      const egressId = event.egressInfo?.egressId;
      if (!egressId) {
        return;
      }

      const recording = await prisma.consultationRecording.findUnique({ where: { egressId } });
      if (recording) {
        await syncRecordingStatus(recording);
        // Runs only once both sides are ready, so whichever egress finishes last triggers it.
        await maybeMixCallRecording(recording.consultationCallId);
      }
    }
  } catch (error) {
    req.log.error(
      { err: error, event: event.event, room: event.room?.name, egressId: event.egressInfo?.egressId },
      'Failed handling LiveKit webhook',
    );
  }
});

// 512kb rather than the 100kb default: the detailed assessment posts every answer in one body,
// and one of them is a drawn signature carried as a PNG data URL. Zod still caps that single value
// at DETAILED_SIGNATURE_VALUE_MAX and requires it to parse as a PNG data URL.
app.use(express.json({ limit: '512kb' }));

// After the body parser, not before: AsyncLocalStorage context does not survive body-parser's stream
// callbacks, so a language set earlier would be gone by the time the handler runs. Every route
// below — family and report14 included — sees the request's language through `t()`. Optional: no
// header, or a language we don't serve, is English.
app.use(languageMiddleware);

// Dedicated Admin API — completely separate from patient and doctor routes.
// Auth, validation, and CRUD live under apps/api/src/admin/.
app.use('/admin', createAdminRouter({ prisma }));

// 14-Day Assessment Report — self-contained module under apps/api/src/report14/.
// Auth is injected rather than imported so the module carries no dependency on
// this file; it also handles its own errors, so nothing else here changes.
app.use(
  '/report14',
  createReport14Router({
    resolveUserId: async (req) => (await requireCurrentUser(req)).id,
  }),
);

// Family sharing — self-contained module under apps/api/src/family/. Same injected-auth,
// own-error-handler shape as report14, so nothing in this file changes when its routes grow.
app.use(
  '/family',
  createFamilyRouter({
    resolveUserId: async (req) => (await requireCurrentUser(req)).id,
    normalizePhone,
    sessionCookieOptions: getSessionCookieOptions,
    otp: {
      send: sendOtpWithTwoFactor,
      verify: verifyOtpWithTwoFactor,
      expiryMinutes: OTP_EXPIRY_MINUTES,
      resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      maxSendsPer15Minutes: OTP_MAX_SENDS_PER_15_MINUTES,
      maxVerifyAttempts: OTP_MAX_VERIFY_ATTEMPTS,
    },
  }),
);

// Medication reminders — self-contained module under apps/api/src/medication/, same injected-auth
// shape as report14 and family.
app.use(
  '/medication',
  createMedicationRouter({
    resolveUserId: async (req) => (await requireCurrentUser(req)).id,
  }),
);

// Guards every /doctor route, including any added later. Express 4 does not forward rejected
// promises from middleware, so the async guard is wrapped and reports through next() itself.
app.use('/doctor', (req, res, next) => {
  void requireDoctorAccess(req, res, next);
});

// Notes for the doctor — self-contained module under apps/api/src/healthNotes/. Her notes, sharing
// them with a consultation, and the doctor's read-only view (behind the /doctor guard above).
app.use(
  '/health-notes',
  createHealthNotesRouter({
    resolveUserId: async (req) => (await requireCurrentUser(req)).id,
  }),
);
app.use(
  '/consultations/:id/notes',
  createConsultationNotesRouter({
    resolveUserId: async (req) => (await requireCurrentUser(req)).id,
  }),
);
app.use(
  '/doctor/consultations/:id/notes',
  createDoctorNotesRouter({
    resolveConsultationScope: (req) => doctorConsultationScope(requireDoctorIdentity(req)),
  }),
);

// Reports for the doctor — self-contained module under apps/api/src/reportShares/. Her detailed
// assessment, 14-day report and weekly and monthly reports, each shared with one consultation only
// when she ticks it, frozen when shared, and revocable at any time.
app.use(
  '/consultations/:id/reports',
  createConsultationReportsRouter({
    resolveUserId: async (req) => (await requireCurrentUser(req)).id,
  }),
);
app.use(
  '/doctor/consultations/:id/reports',
  createDoctorReportsRouter({
    resolveConsultationScope: (req) => doctorConsultationScope(requireDoctorIdentity(req)),
  }),
);

// Visit summary — self-contained module under apps/api/src/visitSummary/. Her data since her last
// visit, built as a draft she reviews, shared with one consultation's doctor only with her consent.
app.use(
  '/consultations/:id/summary',
  createVisitSummaryRouter({
    resolveUserId: async (req) => (await requireCurrentUser(req)).id,
  }),
);
app.use(
  '/doctor/consultations/:id/summary',
  createDoctorVisitSummaryRouter({
    resolveConsultationScope: (req) => doctorConsultationScope(requireDoctorIdentity(req)),
  }),
);

class HttpError extends Error {
  status: number;
  /**
   * For a message with a value in it, the key and values to localise it with. Plain messages need
   * neither: the error handler finds them in the `errors` bundle by their English text, so the
   * throw sites — and the English in the logs — stay as they are.
   */
  i18n?: { key: string; vars?: Vars };

  constructor(status: number, message: string, i18n?: { key: string; vars?: Vars }) {
    super(message);
    this.status = status;
    this.i18n = i18n;
  }

  /** The body text in the request's language; English when no translation exists. */
  localized(): string {
    return this.i18n ? t(this.i18n.key, this.i18n.vars, { fallback: this.message }) : translateMessage(this.message);
  }
}

function normalizePhone(phone: string): string {
  const trimmed = phone.trim();
  const hasPlus = trimmed.startsWith('+');
  const digitsOnly = trimmed.replace(/\D/g, '');

  if (hasPlus) {
    if (digitsOnly.length < 10 || digitsOnly.length > 15) {
      throw new HttpError(400, 'Enter a valid phone number.');
    }
    return `+${digitsOnly}`;
  }

  if (digitsOnly.length === 10) {
    return `+91${digitsOnly}`;
  }

  if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
    return `+${digitsOnly}`;
  }

  throw new HttpError(400, 'Enter a valid Indian phone number.');
}

/**
 * Patient sign-up and login take an Indian mobile only — 10 digits, the same rule the sign-in form
 * checks before it sends. Family numbers keep `normalizePhone`, which also accepts international
 * ones: a relative abroad is a real case, a patient abroad is not one this service is built for.
 */
function normalizeSignInPhone(phone: string): string {
  const e164 = toIndianMobile(phone);
  if (!e164) {
    throw new HttpError(400, 'Enter a valid 10-digit mobile number.');
  }
  return e164;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length <= 4) {
    return phone;
  }

  return `${phone.slice(0, Math.max(0, phone.length - 6))}${'*'.repeat(Math.max(0, phone.length - 6))}${phone.slice(-2)}`;
}

function addSeconds(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * 1000);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function localYmd(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseYmdAtLocalMidnight(ymd: string): Date {
  const [year, month, day] = ymd.split('-').map(Number);
  if (!year || !month || !day) {
    throw new HttpError(400, 'Invalid date.');
  }
  return new Date(year, month - 1, day, 0, 0, 0, 0);
}

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function parseCookies(header: string | undefined): Record<string, string> {
  if (!header) {
    return {};
  }

  return header.split(';').reduce<Record<string, string>>((acc, part) => {
    const [rawName, ...rawValue] = part.trim().split('=');
    if (!rawName) {
      return acc;
    }
    acc[rawName] = decodeURIComponent(rawValue.join('='));
    return acc;
  }, {});
}

function getSessionToken(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

function getSessionCookieOptions(expiresAt?: Date) {
  const secure = SESSION_COOKIE_SAME_SITE === 'none' ? true : SESSION_COOKIE_SECURE;

  return {
    httpOnly: true,
    sameSite: SESSION_COOKIE_SAME_SITE,
    secure,
    ...(SESSION_COOKIE_DOMAIN ? { domain: SESSION_COOKIE_DOMAIN } : {}),
    ...(expiresAt ? { expires: expiresAt } : {}),
    path: '/',
  } as const;
}

function setSessionCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(SESSION_COOKIE_NAME, token, getSessionCookieOptions(expiresAt));
}

function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions());
}

/**
 * The doctor portal is a separate origin from the API in production, so its cookie needs the same
 * SameSite/domain treatment as the patient one and reuses that configuration wholesale. Only the
 * name differs, which keeps a doctor session and a patient session independent on one browser.
 */
function getDoctorSessionToken(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[DOCTOR_COOKIE_NAME] || null;
}

function setDoctorSessionCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(DOCTOR_COOKIE_NAME, token, getSessionCookieOptions(expiresAt));
}

function clearDoctorSessionCookie(res: Response): void {
  res.clearCookie(DOCTOR_COOKIE_NAME, getSessionCookieOptions());
}

function setNoStoreHeaders(res: Response): void {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
}

type UserWithSubscription = {
  id: string;
  alphaCode: string | null;
  phone: string;
  name: string | null;
  email: string | null;
  onboardingCompleted: boolean;
  phoneVerifiedAt: Date | null;
  /** Null for English; see the schema. */
  preferredLanguage?: string | null;
  report14OpenedAt: Date | null;
  createdAt: Date;
  subscription: {
    plan: 'monthly' | 'annual' | null;
    status: 'trialing' | 'active' | 'past_due' | 'canceled';
    startedAt: Date;
    trialEndsAt: Date | null;
    renewsAt: Date | null;
  } | null;
  detailedAssessment: {
    status: 'in_progress' | 'completed';
    /** Keys only — enough to count progress without loading values (a signature is a PNG). */
    answers?: { questionKey: string }[];
  } | null;
  /** In-app guide keys she has seen (see @anuva/shared guide.ts). */
  guideSeen?: string[];
  /** For the first-steps checklist: days she engaged with, and messages she sent ANU. */
  _count?: { nudgeDailyStates: number; anuChatTurns: number };
  /** Her open agreement to the current health-data consent, if any (healthDataConsentInclude). */
  consentRecords: { id: string }[];
};

function getSubscriptionAccessState(subscription: UserWithSubscription['subscription']) {
  const now = new Date();

  if (!subscription) {
    return {
      hasActiveAccess: false,
      trialAvailable: true,
      requiresPayment: false,
    };
  }

  if (subscription.status === 'active') {
    return {
      hasActiveAccess: true,
      trialAvailable: false,
      requiresPayment: false,
    };
  }

  if (subscription.status === 'trialing') {
    const hasActiveTrial = !!subscription.trialEndsAt && subscription.trialEndsAt > now;
    return {
      hasActiveAccess: hasActiveTrial,
      trialAvailable: false,
      requiresPayment: !hasActiveTrial,
    };
  }

  return {
    hasActiveAccess: false,
    trialAvailable: false,
    requiresPayment: true,
  };
}

function serializeUser(user: {
  id: string;
  /** The alpha access code the account signed up with; drives `consultationBookingLocked`. */
  alphaCode: string | null;
  phone: string;
  name: string | null;
  email: string | null;
  onboardingCompleted: boolean;
  phoneVerifiedAt: Date | null;
  report14OpenedAt: Date | null;
  createdAt: Date;
  // Required, not optional: a bare `prisma.user` row has neither, and serialising one reports "no
  // trial" — which sent every returning user to the activate-trial screen after signing in. Pass a
  // row from loadUserWithSubscription.
  subscription: UserWithSubscription['subscription'];
  detailedAssessment: UserWithSubscription['detailedAssessment'];
  consentRecords: UserWithSubscription['consentRecords'];
  guideSeen?: UserWithSubscription['guideSeen'];
  _count?: UserWithSubscription['_count'];
}): AuthUser {
  const access = getSubscriptionAccessState(user.subscription ?? null);

  return authUserSchema.parse({
    id: user.id,
    phone: user.phone,
    name: user.name,
    email: user.email,
    onboardingCompleted: user.onboardingCompleted,
    detailedAssessmentStatus: user.detailedAssessment?.status ?? 'not_started',
    detailedAssessmentAnswered: (user.detailedAssessment?.answers ?? []).filter((answer) =>
      DETAILED_REQUIRED_KEYS.has(answer.questionKey),
    ).length,
    guideSeen: (user.guideSeen ?? []).filter((key) => GUIDE_KEYS.has(key)),
    firstSteps: {
      checkedIn: (user._count?.nudgeDailyStates ?? 0) > 0,
      chattedWithAnu: (user._count?.anuChatTurns ?? 0) > 0,
    },
    subscriptionPlan: user.subscription?.plan ?? null,
    subscriptionStatus: user.subscription?.status ?? null,
    subscriptionStartedAt: user.subscription?.startedAt.toISOString() ?? null,
    trialEndsAt: user.subscription?.trialEndsAt?.toISOString() ?? null,
    renewsAt: user.subscription?.renewsAt?.toISOString() ?? null,
    hasActiveAccess: access.hasActiveAccess,
    trialAvailable: access.trialAvailable,
    requiresPayment: access.requiresPayment,
    consultationBookingLocked: isConsultationBookingLocked({
      alphaCode: user.alphaCode,
      subscriptionStatus: user.subscription?.status ?? null,
    }),
    healthDataConsent: hasHealthDataConsent(user.consentRecords),
    phoneVerifiedAt: user.phoneVerifiedAt?.toISOString() ?? null,
    report14OpenedAt: user.report14OpenedAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  });
}

/** Health data is stored only once she has agreed to the current health-data consent. */
function assertHealthDataConsent(user: Pick<UserWithSubscription, 'consentRecords'>): void {
  if (!hasHealthDataConsent(user.consentRecords)) {
    throw new HttpError(403, HEALTH_DATA_CONSENT_REQUIRED_MESSAGE);
  }
}

/** An answer is stored only while it is non-empty, so a stored required key is an answered one. */
const DETAILED_REQUIRED_KEYS = new Set(detailedAssessmentRequiredKeys);
/** Keys a client may hold; anything else in the column (a key since retired) is not sent. */
const GUIDE_KEYS = new Set<string>(guideKeys);

async function loadUserWithSubscription(userId: string): Promise<UserWithSubscription> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      subscription: {
        select: {
          plan: true,
          status: true,
          startedAt: true,
          trialEndsAt: true,
          renewsAt: true,
        },
      },
      detailedAssessment: {
        select: {
          status: true,
          answers: { select: { questionKey: true } },
        },
      },
      consentRecords: healthDataConsentInclude,
      // Counts, not rows: the checklist only asks whether there is at least one.
      _count: {
        select: {
          nudgeDailyStates: { where: { lastEngagedAt: { not: null } } },
          anuChatTurns: true,
        },
      },
    },
  });

  if (!user) {
    throw new HttpError(404, 'User not found.');
  }

  // A tombstone from a completed erasure. Its sessions are deleted with everything else, so nothing
  // should reach here — this is the guard that holds if a session ever survives, and it covers every
  // authenticated route at once rather than one at a time.
  if (user.erasedAt) {
    throw new HttpError(401, 'This account has been deleted.');
  }

  return user;
}

function getTwoFactorApiKey(): string {
  const apiKey = process.env.TWOFACTOR_API_KEY;
  if (!apiKey) {
    throw new HttpError(500, '2Factor is not configured on the server.');
  }
  return apiKey;
}

type TwoFactorResponse = {
  Status?: string;
  Details?: string;
};

/**
 * 2Factor answers a rejected code ("OTP Mismatch", "OTP Expired") with a non-2xx status *and* a
 * JSON body saying why, so the status alone cannot tell "wrong code" from "provider down". Only a
 * reply we cannot read at all is treated as unreachable; callers decide what `Status: Error` means.
 */
async function callTwoFactor(url: string, init?: RequestInit): Promise<TwoFactorResponse> {
  let response: Awaited<ReturnType<typeof fetch>>;
  try {
    response = await fetch(url, init);
  } catch {
    throw new HttpError(502, 'Unable to reach the OTP provider right now.');
  }

  let payload: TwoFactorResponse | null = null;

  try {
    payload = (await response.json()) as TwoFactorResponse;
  } catch {
    payload = null;
  }

  if (!payload?.Status) {
    throw new HttpError(502, 'Unable to reach the OTP provider right now.');
  }

  return payload;
}

async function sendOtpWithTwoFactor(phone: string): Promise<string> {
  const apiKey = getTwoFactorApiKey();
  const encodedPhone = encodeURIComponent(phone);
  const templateSegment = TWOFACTOR_OTP_TEMPLATE_NAME ? `/${encodeURIComponent(TWOFACTOR_OTP_TEMPLATE_NAME)}` : '';
  const url = `${TWOFACTOR_BASE_URL}/${apiKey}/SMS/${encodedPhone}/AUTOGEN${templateSegment}`;
  const payload = await callTwoFactor(url, { method: 'GET' });

  if (payload.Status?.toLowerCase() !== 'success' || !payload.Details) {
    logger.warn({ details: payload.Details }, '2Factor refused to send an OTP');
    throw new HttpError(502, 'Unable to send OTP right now.');
  }

  return payload.Details;
}

async function verifyOtpWithTwoFactor(providerSessionId: string, otp: string): Promise<void> {
  const apiKey = getTwoFactorApiKey();
  const url = `${TWOFACTOR_BASE_URL}/${apiKey}/SMS/VERIFY/${providerSessionId}/${otp}`;
  const payload = await callTwoFactor(url);

  if (payload.Status?.toLowerCase() === 'success') {
    return;
  }

  // Never pass `Details` through: it is the provider's English ("OTP Mismatch"), not ours to show.
  const details = payload.Details?.toLowerCase() ?? '';
  if (details.includes('expired')) {
    throw new HttpError(400, OTP_EXPIRED_MESSAGE);
  }
  if (details.includes('mismatch') || details.includes('invalid otp')) {
    throw new HttpError(400, 'Incorrect OTP. Please check the code and try again.');
  }
  logger.warn({ details: payload.Details }, '2Factor rejected an OTP verify for an unknown reason');
  throw new HttpError(502, 'Unable to verify the OTP right now. Please try again.');
}

async function requireCurrentUser(req: Request) {
  const sessionToken = getSessionToken(req);
  if (!sessionToken) {
    throw new HttpError(401, 'You are not signed in.');
  }

  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(sessionToken) },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      lastSeenAt: true,
      loginSessionId: true,
    },
  });

  const now = new Date();
  if (!session || session.expiresAt <= now) {
    throw new HttpError(401, 'Your session has expired. Please sign in again.');
  }

  // Throttled and fire-and-forget: "last active" does not need a write on every request, and a
  // failed write must not fail one.
  if (shouldTouch(session.lastSeenAt, now)) {
    void prisma.session
      .update({ where: { id: session.id }, data: { lastSeenAt: now } })
      .catch(() => undefined);
    touchLoginSession(session.loginSessionId, req, now);
  }

  // Every later log line on this request — including the completion line and any error —
  // carries the user it belonged to.
  req.log = req.log.child({ userId: session.userId });

  const user = await loadUserWithSubscription(session.userId);

  // Remember the language she chose, so pushes and background jobs — which have no request to
  // read it from — can use it. Only an explicit header counts (a client that sends none leaves the
  // stored choice alone), and only a change is written.
  const requested = requestedLanguage(req.headers);
  if (requested && requested !== user.preferredLanguage) {
    await prisma.user
      .update({ where: { id: user.id }, data: { preferredLanguage: requested } })
      .catch((error) => req.log.warn({ err: error }, 'Could not store preferred language'));
  }

  return user;
}

function requireBroadcastSecret(req: Request) {
  if (!PUSH_BROADCAST_SECRET) {
    throw new HttpError(503, 'PUSH_BROADCAST_SECRET is not configured.');
  }

  const provided = typeof req.query.secret === 'string' ? req.query.secret : '';
  if (provided !== PUSH_BROADCAST_SECRET) {
    throw new HttpError(401, 'Invalid or missing secret query parameter.');
  }
}

/**
 * Who is behind an authenticated /doctor request. `doctor` is a practitioner and only ever sees
 * their own consultations; `admin` is an ops login — a Specialist row with `portalRole = admin`,
 * kept out of every patient-facing query — and sees every booking. Both are named rows, so either
 * is attributable in logs.
 */
type DoctorIdentity = {
  /** The Specialist row behind the session — the same row for both scopes. */
  specialistRowId: string;
  username: string;
} & (
  | { scope: 'admin'; specialistId: null; specialistKey: null; specialistName: null }
  | { scope: 'doctor'; specialistId: string; specialistKey: string; specialistName: string }
);

// Keyed by request object rather than a global Express type augmentation, so the identity cannot
// be read on a request that never went through the guard.
const doctorIdentities = new WeakMap<Request, DoctorIdentity>();

function requireDoctorIdentity(req: Request): DoctorIdentity {
  const identity = doctorIdentities.get(req);
  if (!identity) {
    throw new HttpError(401, 'Sign in to continue.');
  }

  return identity;
}

/** Only the doctor's own consultations, or every one of them for the admin key. */
function doctorConsultationScope(identity: DoctorIdentity): { specialistId?: string } {
  return identity.scope === 'doctor' ? { specialistId: identity.specialistId } : {};
}

/**
 * Resolves the session cookie to the account behind it, or null when there is no usable session.
 * A `doctor` account whose specialist row has been deactivated resolves to null: deactivating the
 * specialist is how a doctor is taken off the portal, and it must not silently keep working.
 */
async function resolveDoctorIdentity(token: string, req: Request): Promise<DoctorIdentity | null> {
  const session = await prisma.specialistSession.findUnique({
    where: { tokenHash: sha256(token) },
    include: {
      specialist: {
        select: {
          id: true,
          key: true,
          name: true,
          username: true,
          portalRole: true,
          active: true,
        },
      },
    },
  });

  if (!session) {
    return null;
  }

  if (session.expiresAt.getTime() <= Date.now()) {
    await endLoginSessions({ liveSpecialistSession: { is: { id: session.id } } }, 'expired').catch(
      () => undefined,
    );
    await prisma.specialistSession.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }

  const specialist = session.specialist;
  if (!specialist.active) {
    return null;
  }

  // lastSeenAt is best-effort telemetry; a failed write must not fail the request.
  const now = new Date();
  if (shouldTouch(session.lastSeenAt, now)) {
    void prisma.specialistSession
      .update({ where: { id: session.id }, data: { lastSeenAt: now } })
      .catch(() => undefined);
    touchLoginSession(session.loginSessionId, req, now);
  }

  return toDoctorIdentity(specialist);
}

/** The one place a Specialist row becomes an identity, so login and the guard cannot disagree. */
function toDoctorIdentity(specialist: {
  id: string;
  key: string;
  name: string;
  username: string | null;
  portalRole: 'doctor' | 'admin';
}): DoctorIdentity {
  const username = specialist.username ?? '';

  return specialist.portalRole === 'admin'
    ? {
        specialistRowId: specialist.id,
        username,
        scope: 'admin',
        specialistId: null,
        specialistKey: null,
        specialistName: null,
      }
    : {
        specialistRowId: specialist.id,
        username,
        scope: 'doctor',
        specialistId: specialist.id,
        specialistKey: specialist.key,
        specialistName: specialist.name,
      };
}

/**
 * Every /doctor route exposes patient names, phone numbers, and the ability to mint a LiveKit
 * token, so they are gated behind a signed-in session. The login and logout routes are the only
 * exceptions — they are what creates and destroys the session in the first place.
 *
 * Fails closed: a missing cookie, an expired or unknown session, a deactivated account, or a
 * deactivated specialist is a 401.
 */
const DOCTOR_PUBLIC_PATHS = new Set(['/auth/login', '/auth/logout']);

async function requireDoctorAccess(req: Request, _res: Response, next: NextFunction) {
  try {
    if (DOCTOR_PUBLIC_PATHS.has(req.path)) {
      next();
      return;
    }

    const token = getDoctorSessionToken(req);
    const identity = token ? await resolveDoctorIdentity(token, req) : null;
    if (!identity) {
      throw new HttpError(401, 'Sign in to continue.');
    }

    doctorIdentities.set(req, identity);
    req.log = req.log.child({
      doctorScope: identity.scope,
      doctorUsername: identity.username,
      ...(identity.specialistKey ? { specialistKey: identity.specialistKey } : {}),
    });

    next();
  } catch (error) {
    next(error);
  }
}

function isBookableDoctorKey(key: string): boolean {
  return BOOKABLE_DOCTOR_KEYS.has(key);
}

/**
 * Patients can book a specialist only when they are a bookable doctor AND an admin has verified
 * their registration (legal and compliance review: verify practitioner credentials before
 * consultations). Doctors can still set up their slots before that; nobody can book them.
 */
function isBookableSpecialist(specialist: { key: string; verifiedAt: Date | null }): boolean {
  return isBookableDoctorKey(specialist.key) && specialist.verifiedAt !== null;
}

const SPECIALIST_NOT_VERIFIED_MESSAGE = 'Booking is not available for this specialist yet.';

async function readyBookingCatalog() {
  await ensureBookingCatalog(prisma);
}

function getLiveKitConfig() {
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    throw new HttpError(503, 'LiveKit is not configured on the server.');
  }

  return {
    url: LIVEKIT_URL,
    apiKey: LIVEKIT_API_KEY,
    apiSecret: LIVEKIT_API_SECRET,
  };
}

function getRoomServiceClient() {
  const config = getLiveKitConfig();
  return new RoomServiceClient(config.url, config.apiKey, config.apiSecret);
}

function getEgressClient() {
  const config = getLiveKitConfig();
  return new EgressClient(config.url, config.apiKey, config.apiSecret);
}

function consultationRoomName(consultationId: string): string {
  return `consultation_${consultationId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
}

type ConsultationCallRecord = {
  id: string;
  consultationId: string;
  roomName: string;
  status: 'waiting' | 'active' | 'ended' | 'failed';
  doctorStartedAt: Date | null;
  patientJoinedAt: Date | null;
  recordingStartedAt: Date | null;
  endedAt: Date | null;
  recordings?: ConsultationRecordingRecord[];
  consents?: {
    userId: string;
  }[];
};

type ConsultationRecordingRecord = {
  id: string;
  consultationCallId: string;
  participantRole: 'doctor' | 'patient' | 'mixed';
  participantIdentity: string;
  egressId: string | null;
  status: 'starting' | 'recording' | 'processing' | 'ready' | 'failed';
  storagePath: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  durationSeconds: number | null;
  errorMessage: string | null;
};

type DoctorConsultationRow = {
  id: string;
  specialist: {
    key: string;
    name: string;
  };
  user: {
    id: string;
    name: string | null;
  };
  slot: {
    endsAt: Date;
  } | null;
  documents: { id: string }[];
  doctorNotes: { id: string }[];
  call: {
    status: 'waiting' | 'active' | 'ended' | 'failed';
    recordings: ConsultationRecordingRecord[];
  } | null;
  scheduledAt: Date;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  isFree: boolean;
  createdAt: Date;
};

const RECORDING_STATUS_PRECEDENCE = [
  'failed',
  'recording',
  'starting',
  'processing',
  'ready',
] as const;

/**
 * Each participant is recorded to its own file, but clients only care whether the
 * consultation as a whole is being captured. Collapse the per-participant rows into
 * the single recording view both PWAs already render.
 */
function aggregateRecording(allRecordings: ConsultationRecordingRecord[] | undefined) {
  // The mixed track is a derived artifact, not a capture. Clients ask "is this consultation being
  // recorded", so a still-running ffmpeg must not hold the status at `processing`, and a failed
  // mixdown must not report `failed` while both real recordings are safely on disk.
  const recordings = allRecordings?.filter((r) => r.participantRole !== 'mixed');

  if (!recordings?.length) {
    return null;
  }

  const status =
    RECORDING_STATUS_PRECEDENCE.find((candidate) =>
      recordings.some((recording) => recording.status === candidate),
    ) ?? 'starting';

  const startedAt = recordings
    .map((recording) => recording.startedAt)
    .filter((value): value is Date => value !== null)
    .sort((a, b) => a.getTime() - b.getTime())[0];

  const allSettled = recordings.every(
    (recording) => recording.status === 'ready' || recording.status === 'failed',
  );
  const completedAt = allSettled
    ? recordings
        .map((recording) => recording.completedAt)
        .filter((value): value is Date => value !== null)
        .sort((a, b) => b.getTime() - a.getTime())[0]
    : undefined;

  const durations = recordings
    .map((recording) => recording.durationSeconds)
    .filter((value): value is number => value !== null);

  return {
    status,
    // Recordings are per participant now, so there is no single storage path to expose.
    storagePath: null,
    startedAt: startedAt?.toISOString() ?? null,
    completedAt: completedAt?.toISOString() ?? null,
    durationSeconds: durations.length ? Math.max(...durations) : null,
    errorMessage: recordings.find((recording) => recording.errorMessage)?.errorMessage ?? null,
  };
}

/** Who is on the call, for the avatar each side shows while video is off. */
type CallPeople = {
  specialist: { name: string; imageUrl: string | null };
  user: { name: string | null } | null;
};

function serializeConsultationCallState(
  consultationId: string,
  call: ConsultationCallRecord | null,
  patientConsented: boolean,
  people: CallPeople,
): ConsultationCallState {
  return consultationCallStateSchema.parse({
    consultationId,
    videoEnabled: consultationVideoEnabled(),
    doctor: { name: people.specialist.name, imageUrl: people.specialist.imageUrl },
    patientName: people.user?.name?.trim() || null,
    roomName: call?.roomName ?? null,
    status: call?.status ?? null,
    doctorStartedAt: call?.doctorStartedAt?.toISOString() ?? null,
    patientJoinedAt: call?.patientJoinedAt?.toISOString() ?? null,
    recordingStartedAt: call?.recordingStartedAt?.toISOString() ?? null,
    endedAt: call?.endedAt?.toISOString() ?? null,
    patientConsentRequired: LIVEKIT_RECORDING_ENABLED,
    patientConsented: !LIVEKIT_RECORDING_ENABLED || patientConsented,
    recording: aggregateRecording(call?.recordings),
  });
}

async function createJoinToken(args: {
  roomName: string;
  consultationId: string;
  role: 'doctor' | 'patient';
  identity: string;
  name: string;
}): Promise<string> {
  const config = getLiveKitConfig();
  const token = new AccessToken(config.apiKey, config.apiSecret, {
    identity: args.identity,
    name: args.name,
    ttl: LIVEKIT_TOKEN_TTL,
    metadata: JSON.stringify({
      consultationId: args.consultationId,
      role: args.role,
    }),
  });

  token.addGrant({
    roomJoin: true,
    room: args.roomName,
    // Microphone only while video is off, enforced by LiveKit rather than trusted to the app.
    ...consultationPublishGrant(),
    canSubscribe: true,
    canPublishData: true,
  });

  return token.toJwt();
}

async function ensureLiveKitRoom(roomName: string, consultationId: string): Promise<void> {
  const roomClient = getRoomServiceClient();

  try {
    await roomClient.createRoom({
      name: roomName,
      emptyTimeout: 10 * 60,
      departureTimeout: 2 * 60,
      maxParticipants: 2,
      metadata: JSON.stringify({ consultationId }),
    });
  } catch (error) {
    if (error instanceof Error && /already exists|exists|already/i.test(error.message)) {
      return;
    }
    throw error;
  }
}

/**
 * Scoped by identity: a doctor asking for someone else's consultation gets the same 404 as one
 * that does not exist, so the portal cannot be used to enumerate other doctors' bookings.
 */
async function getDoctorConsultation(consultationId: string, identity: DoctorIdentity) {
  const consultation = await prisma.consultation.findFirst({
    where: { id: consultationId, ...doctorConsultationScope(identity) },
    include: {
      specialist: { select: { name: true, imageUrl: true } },
      // No phone: the doctor portal never shows patient contact details.
      user: { select: { id: true, name: true } },
      call: {
        include: {
          recordings: true,
          consents: { select: { userId: true } },
        },
      },
    },
  });

  if (!consultation) {
    throw new HttpError(404, 'Consultation not found.');
  }

  if (consultation.status === 'cancelled') {
    throw new HttpError(400, 'This consultation cannot be called.');
  }

  return consultation;
}

async function getPatientConsultation(consultationId: string, userId: string) {
  const consultation = await prisma.consultation.findFirst({
    where: {
      id: consultationId,
      userId,
    },
    include: {
      specialist: { select: { name: true, imageUrl: true } },
      // Her own name, for her avatar on the call screen.
      user: { select: { name: true } },
      call: {
        include: {
          recordings: true,
          consents: { select: { userId: true } },
        },
      },
    },
  });

  if (!consultation) {
    throw new HttpError(404, 'Consultation not found.');
  }

  return consultation;
}

function hasPatientConsent(call: ConsultationCallRecord | null | undefined, userId: string): boolean {
  return call?.consents?.some((consent) => consent.userId === userId) ?? false;
}

async function ensureConsultationCall(consultationId: string): Promise<ConsultationCallRecord> {
  const roomName = consultationRoomName(consultationId);
  const now = new Date();

  const existing = await prisma.consultationCall.findUnique({
    where: { consultationId },
    include: {
      recordings: true,
      consents: { select: { userId: true } },
    },
  });

  if (existing) {
    if (existing.status === 'ended') {
      throw new HttpError(400, 'This consultation call has already ended.');
    }

    const call = await prisma.consultationCall.update({
      where: { id: existing.id },
      data: { doctorStartedAt: now },
      include: {
        recordings: true,
        consents: { select: { userId: true } },
      },
    });

    await ensureLiveKitRoom(call.roomName, consultationId);
    return call;
  }

  const call = await prisma.consultationCall.create({
    data: {
      consultationId,
      roomName,
      status: 'waiting',
      doctorStartedAt: now,
    },
    include: {
      recordings: true,
      consents: { select: { userId: true } },
    },
  });

  await ensureLiveKitRoom(roomName, consultationId);
  return call;
}

function recordingStoragePath(roomName: string, role: 'doctor' | 'patient'): string {
  const extension = LIVEKIT_RECORDING_AUDIO_ONLY ? 'ogg' : 'mp4';
  return `${LIVEKIT_RECORDING_FILE_PREFIX}/${roomName}-${role}-{time}.${extension}`;
}

/**
 * Participant identities are minted in createJoinToken as `doctor:<consultationId>`
 * and `patient:<userId>:<consultationId>`.
 */
function roleFromIdentity(identity: string): 'doctor' | 'patient' | null {
  if (identity.startsWith('doctor:')) {
    return 'doctor';
  }
  if (identity.startsWith('patient:')) {
    return 'patient';
  }
  return null;
}

function durationFromEgress(startedAt: bigint, endedAt: bigint): number | null {
  if (startedAt <= 0n || endedAt <= startedAt) {
    return null;
  }

  return Number((endedAt - startedAt) / 1_000_000_000n);
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2002'
  );
}

async function syncRecordingStatus(recording: ConsultationRecordingRecord) {
  if (!recording.egressId) {
    return recording;
  }

  if (recording.status === 'ready' || recording.status === 'failed') {
    return recording;
  }

  const [egress] = await getEgressClient().listEgress({ egressId: recording.egressId });
  if (!egress) {
    return recording;
  }

  if (egress.status === EgressStatus.EGRESS_COMPLETE) {
    // storagePath was written with LiveKit's `{time}` placeholder still in it, so it does not
    // name a real file. Egress reports the resolved filename once it finishes — record that,
    // otherwise nothing downstream (mixdown, archival, playback) can find the recording.
    const filename = egress.fileResults?.[0]?.filename;

    return prisma.consultationRecording.update({
      where: { id: recording.id },
      data: {
        status: 'ready',
        completedAt: new Date(),
        durationSeconds: durationFromEgress(egress.startedAt, egress.endedAt),
        ...(filename ? { storagePath: filename } : {}),
      },
    });
  }

  if (
    egress.status === EgressStatus.EGRESS_FAILED ||
    egress.status === EgressStatus.EGRESS_ABORTED
  ) {
    return prisma.consultationRecording.update({
      where: { id: recording.id },
      data: {
        status: 'failed',
        completedAt: new Date(),
        errorMessage: egress.error || 'Recording failed.',
      },
    });
  }

  if (egress.status === EgressStatus.EGRESS_ENDING && recording.status !== 'processing') {
    return prisma.consultationRecording.update({
      where: { id: recording.id },
      data: { status: 'processing' },
    });
  }

  return recording;
}

async function syncCallRecordings(recordings: ConsultationRecordingRecord[]): Promise<void> {
  await Promise.all(recordings.map((recording) => syncRecordingStatus(recording)));
}

/**
 * Egress writes to a path that is only meaningful inside its own container (LIVEKIT_RECORDING_FILE_PREFIX,
 * e.g. `/out`). RECORDING_LOCAL_DIR is where that volume actually lands on the API's filesystem,
 * which is the only way this process can open the files to mix them.
 */
function localRecordingPath(storagePath: string): string | null {
  if (!RECORDING_LOCAL_DIR) {
    return null;
  }

  return path.join(RECORDING_LOCAL_DIR, path.basename(storagePath));
}

/**
 * Mixes the two per-speaker files into one combined track.
 *
 * No egress type can do this for us: track composite takes a single audio track, and room
 * composite — the only one that mixes a whole room — is the headless-Chrome path we moved off.
 * So the participant files are mixed after the fact, which keeps recording cheap and preserves
 * the speaker-separated originals for transcription.
 *
 * Idempotent: the unique (consultationCallId, participantRole) index makes the `mixed` row the
 * lock, so concurrent egress_ended webhooks cannot start two ffmpeg runs for one call.
 */
async function maybeMixCallRecording(consultationCallId: string): Promise<void> {
  if (!RECORDING_LOCAL_DIR) {
    return;
  }

  const call = await prisma.consultationCall.findUnique({
    where: { id: consultationCallId },
    include: { recordings: true },
  });

  if (!call) {
    return;
  }

  const doctor = call.recordings.find((r) => r.participantRole === 'doctor');
  const patient = call.recordings.find((r) => r.participantRole === 'patient');
  const alreadyMixed = call.recordings.some((r) => r.participantRole === 'mixed');

  // Both sides have to be finished; a mix of a half-written file is worthless.
  if (alreadyMixed || !doctor?.storagePath || !patient?.storagePath) {
    return;
  }
  if (doctor.status !== 'ready' || patient.status !== 'ready') {
    return;
  }

  const doctorFile = localRecordingPath(doctor.storagePath);
  const patientFile = localRecordingPath(patient.storagePath);
  if (!doctorFile || !patientFile) {
    return;
  }

  const outputName = `${call.roomName}-mixed.ogg`;
  const outputFile = path.join(RECORDING_LOCAL_DIR, outputName);

  try {
    await Promise.all([fs.access(doctorFile), fs.access(patientFile)]);
  } catch {
    logger.warn(
      { room: call.roomName, doctorFile, patientFile },
      'Cannot mix recording: participant files are not readable from the API',
    );
    return;
  }

  try {
    await prisma.consultationRecording.create({
      data: {
        consultationCallId: call.id,
        participantRole: 'mixed',
        participantIdentity: 'mixed',
        status: 'processing',
        storagePath: path.join(LIVEKIT_RECORDING_FILE_PREFIX, outputName),
      },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return;
    }
    throw error;
  }

  const where = {
    consultationCallId_participantRole: {
      consultationCallId: call.id,
      participantRole: 'mixed' as const,
    },
  };

  try {
    // normalize=0 keeps each speaker at their original level; amix otherwise attenuates every
    // input, which makes a two-person consultation noticeably quiet.
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      doctorFile,
      '-i',
      patientFile,
      '-filter_complex',
      'amix=inputs=2:duration=longest:normalize=0',
      '-c:a',
      'libopus',
      outputFile,
    ]);

    await prisma.consultationRecording.update({
      where,
      data: {
        status: 'ready',
        completedAt: new Date(),
        durationSeconds: Math.max(doctor.durationSeconds ?? 0, patient.durationSeconds ?? 0) || null,
      },
    });

    logger.info({ room: call.roomName, file: outputName }, 'Recording mixdown complete');
  } catch (error) {
    logger.error({ err: error, room: call.roomName }, 'ffmpeg mixdown failed');
    await prisma.consultationRecording.update({
      where,
      data: {
        status: 'failed',
        completedAt: new Date(),
        errorMessage: error instanceof Error ? error.message : 'ffmpeg mixdown failed.',
      },
    });
  }
}

async function stopCallRecordings(recordings: ConsultationRecordingRecord[]): Promise<void> {
  const live = recordings.filter(
    (recording) =>
      recording.egressId && ['starting', 'recording', 'processing'].includes(recording.status),
  );

  await Promise.all(
    live.map(async (recording) => {
      try {
        await getEgressClient().stopEgress(recording.egressId as string);
        await prisma.consultationRecording.update({
          where: { id: recording.id },
          data: { status: 'processing' },
        });
      } catch (error) {
        logger.error(
          { err: error, role: recording.participantRole, egressId: recording.egressId },
          'Unable to stop recording',
        );
      }
    }),
  );
}

async function startParticipantRecording(
  call: { id: string; roomName: string },
  identity: string,
  role: 'doctor' | 'patient',
  audioTrackSid: string,
): Promise<void> {
  const filepath = recordingStoragePath(call.roomName, role);
  const where = {
    consultationCallId_participantRole: {
      consultationCallId: call.id,
      participantRole: role,
    },
  };

  // The unique (consultationCallId, participantRole) index is the lock. Concurrent
  // webhooks for the same participant race here, and the loser bails out.
  try {
    await prisma.consultationRecording.create({
      data: {
        consultationCallId: call.id,
        participantRole: role,
        participantIdentity: identity,
        status: 'starting',
        storagePath: filepath,
      },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return;
    }
    throw error;
  }

  try {
    let egress;

    if (LIVEKIT_RECORDING_AUDIO_ONLY) {
      // Track egress on the mic track alone. Participant egress cannot do this: it has no
      // audio-only flag, so it always plans for video too, and then fails with "no
      // supported codec is compatible with all outputs" against an audio container.
      //
      // A DirectFileOutput writes the publisher's Opus straight to disk with no transcode
      // and no Chrome, which is both the cheapest option available and natively ingestible
      // by speech-to-text.
      egress = await getEgressClient().startTrackEgress(
        call.roomName,
        new DirectFileOutput({ filepath }),
        audioTrackSid,
      );
    } else {
      egress = await getEgressClient().startParticipantEgress(call.roomName, identity, {
        file: new EncodedFileOutput({ fileType: EncodedFileType.MP4, filepath }),
      });
    }

    const startedAt = new Date();

    await prisma.$transaction([
      prisma.consultationCall.updateMany({
        where: { id: call.id, recordingStartedAt: null },
        data: { recordingStartedAt: startedAt },
      }),
      prisma.consultationRecording.update({
        where,
        data: {
          egressId: egress.egressId,
          status: 'recording',
          startedAt,
          errorMessage: null,
        },
      }),
    ]);

    logger.info(
      { room: call.roomName, role, egressId: egress.egressId, audioOnly: LIVEKIT_RECORDING_AUDIO_ONLY },
      'Recording started',
    );
  } catch (error) {
    // One participant failing to record must not tear down the call or the request that
    // triggered this. The failure surfaces through the aggregated recording status.
    logger.error({ err: error, role, room: call.roomName }, 'Unable to start recording');
    await prisma.consultationRecording.update({
      where,
      data: {
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : 'Unable to start recording.',
      },
    });
  }
}

/**
 * Tears a consultation call down. Either side can end the call, so this runs for both the
 * doctor's End and the patient's Leave, and is idempotent for an already-ended call.
 *
 * Deleting the room is what disconnects whoever is still in it — that is how the other side
 * learns the call is over. Recordings are stopped first so egress finalises its files rather
 * than being cut off mid-write.
 */
async function endConsultationCall(
  call: ConsultationCallRecord,
): Promise<ConsultationCallRecord | null> {
  await stopCallRecordings(call.recordings ?? []);

  try {
    await getRoomServiceClient().deleteRoom(call.roomName);
  } catch (error) {
    logger.error({ err: error, room: call.roomName }, 'Unable to delete LiveKit room on call end');
  }

  const endedCall = await prisma.consultationCall.update({
    where: { id: call.id },
    data: {
      status: 'ended',
      endedAt: call.endedAt ?? new Date(),
    },
    include: {
      recordings: true,
      consents: { select: { userId: true } },
    },
  });

  await syncCallRecordings(endedCall.recordings);

  logger.info(
    {
      room: endedCall.roomName,
      callId: endedCall.id,
      recordings: endedCall.recordings.length,
    },
    'Consultation call ended',
  );

  // Usually a no-op here — egress is still finalising, so the mix is normally kicked off by the
  // egress_ended webhook instead. This covers the case where both files were already complete.
  await maybeMixCallRecording(endedCall.id);

  return prisma.consultationCall.findUnique({
    where: { id: endedCall.id },
    include: {
      recordings: true,
      consents: { select: { userId: true } },
    },
  });
}

/**
 * Starts participant egress for everyone in the room who is publishing audio and is not
 * recorded yet. Idempotent, so it is safe to call from both the join route and the LiveKit
 * webhook — whoever gets there first wins, and late publishers are picked up on their
 * track_published event.
 */
async function reconcileCallRecordings(roomName: string): Promise<void> {
  if (!LIVEKIT_RECORDING_ENABLED) {
    return;
  }

  const call = await prisma.consultationCall.findUnique({
    where: { roomName },
    include: {
      recordings: true,
      consents: { select: { userId: true } },
      consultation: { select: { userId: true } },
    },
  });

  if (!call || call.status === 'ended') {
    return;
  }

  // Consent gates every recording in the room, the doctor's included.
  if (!hasPatientConsent(call, call.consultation.userId)) {
    return;
  }

  let participants;
  try {
    participants = await getRoomServiceClient().listParticipants(roomName);
  } catch (error) {
    logger.error(
      { err: error, room: roomName },
      'Unable to list participants while reconciling recordings',
    );
    return;
  }

  for (const participant of participants) {
    const role = roleFromIdentity(participant.identity);
    if (!role || call.recordings.some((recording) => recording.participantRole === role)) {
      continue;
    }

    // Egress attaches to a live audio track, so anyone who has joined but not yet published
    // a mic is skipped here and picked up on their track_published webhook instead.
    const audioTrack = participant.tracks.find((track) => track.type === TrackType.AUDIO);
    if (!audioTrack) {
      continue;
    }

    await startParticipantRecording(call, participant.identity, role, audioTrack.sid);
  }
}

async function notifyPatientCallStarted(consultationId: string, patientId: string, doctorName: string) {
  try {
    const result = await sendToAudience(
      { kind: 'user', userId: patientId },
      // Her language, not the doctor's — the doctor's request is what triggers this.
      withLanguage(await languageForUser(patientId), () => ({
        title: PATIENT_PUSH.callReady.title,
        body: fill(PATIENT_PUSH.callReady.body, { doctor: doctorName }),
      })),
      {
        url: `/consultations/${consultationId}/call`,
        type: 'consultation-call',
        consultationId,
      },
    );
    logger.info(
      { consultationId, userId: patientId, delivered: result.successCount, type: 'consultation-call' },
      'Push sent',
    );
  } catch (error) {
    logger.error(
      { err: error, consultationId, userId: patientId },
      'Unable to send consultation call push notification',
    );
  }
}

// notifyAskerQuestionAnswered lives in ./qaNotifications.js — the admin panel's Expert Answers
// create needs the same push, and it cannot import this file.

function serializeSpecialist(specialist: {
  key: string;
  name: string;
  subtitle: string | null;
  role: string | null;
  specialization: string | null;
  summary: string | null;
  experience: string | null;
  tag: string | null;
  imageUrl: string | null;
  qualifications: { label: string }[];
  registrationNumber: string | null;
  registrationCouncil: string | null;
  verifiedAt: Date | null;
}) {
  const bookable = isBookableSpecialist(specialist);

  return {
    key: specialist.key,
    name: specialist.name,
    subtitle: localizeSpecialistField(specialist.key, 'subtitle', specialist.subtitle),
    role: localizeSpecialistField(specialist.key, 'role', specialist.role),
    specialization: localizeSpecialistField(specialist.key, 'specialization', specialist.specialization),
    summary: localizeSpecialistField(specialist.key, 'summary', specialist.summary),
    experience: localizeSpecialistField(specialist.key, 'experience', specialist.experience),
    tag: localizeSpecialistField(specialist.key, 'tag', specialist.tag),
    imageUrl: specialist.imageUrl,
    qualifications: specialist.qualifications.map((qualification) => qualification.label),
    registrationNumber: specialist.registrationNumber,
    registrationCouncil: specialist.registrationCouncil,
    bookable,
    bookingDisabledReason: bookable ? null : PATIENT_TEXT.bookingComingSoon,
  };
}

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// ─────────────────────────────────────────────
// Patient's own bookings
// ─────────────────────────────────────────────

type DoctorNotificationRow = {
  id: string;
  type: 'consultation_booked' | 'consultation_cancelled' | 'consultation_rescheduled' | 'question_asked';
  title: string;
  body: string;
  url: string | null;
  consultationId: string | null;
  questionId: string | null;
  readAt: Date | null;
  createdAt: Date;
};

type MyConsultationRow = {
  id: string;
  specialistId: string;
  scheduledAt: Date;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  isFree: boolean;
  specialist: { key: string; name: string; role: string | null; imageUrl: string | null };
  slot: { endsAt: Date } | null;
  documents: { id: string }[];
  doctorNotes: { id: string }[];
  call:
    | {
        status: 'waiting' | 'active' | 'ended' | 'failed';
        recordings: { participantRole: string; status: string; durationSeconds: number | null }[];
      }
    | null;
};

/**
 * A booking can only be changed while it is still confirmed, still in the future, and the call
 * has not started. Once the doctor opens the room the appointment is effectively underway, so
 * letting the patient move or cancel it would strand the doctor in a live call.
 */
function isConsultationMutable(row: MyConsultationRow, now: Date): boolean {
  if (row.status !== 'confirmed' && row.status !== 'pending') {
    return false;
  }
  if (row.scheduledAt <= now) {
    return false;
  }
  return row.call === null || row.call.status === 'waiting';
}

function serializeMyConsultation(row: MyConsultationRow, now: Date) {
  // Only the combined track is offered to the patient. The per-speaker files exist for
  // transcription, and handing them out separately would expose more than the consultation.
  const mixed = row.call?.recordings.find((r) => r.participantRole === 'mixed') ?? null;
  const mutable = isConsultationMutable(row, now);
  const joinWindowOpen = row.scheduledAt > new Date(now.getTime() - 2 * 60 * 60 * 1000);

  return myConsultationSchema.parse({
    consultationId: row.id,
    specialistKey: row.specialist.key,
    specialistName: row.specialist.name,
    specialistRole: row.specialist.role,
    specialistImageUrl: row.specialist.imageUrl,
    scheduledAt: row.scheduledAt.toISOString(),
    endsAt: row.slot?.endsAt.toISOString() ?? null,
    status: row.status,
    isFree: row.isFree,
    callStatus: row.call?.status ?? null,
    canCancel: mutable,
    canReschedule: mutable,
    canJoin:
      row.status === 'confirmed' &&
      joinWindowOpen &&
      (row.call?.status === 'waiting' || row.call?.status === 'active'),
    recordingAvailable: mixed?.status === 'ready',
    recordingStatus: (mixed?.status as never) ?? null,
    recordingDurationSeconds: mixed?.durationSeconds ?? null,
    // Files and typed notes together: either is something from the doctor to open.
    documentCount: row.documents.length + row.doctorNotes.length,
  });
}

/** The client handed to an interactive transaction: the full client minus the top-level-only calls. */
type BookingTx = Omit<
  typeof prisma,
  '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'
>;

/**
 * Serializes one patient's concurrent booking attempts. The overlap check below is a
 * read-then-write race on its own: two requests firing at once both see a clear calendar and both
 * insert. Locking the patient's own row is enough — bookings for different patients never contend,
 * and every booking path takes this lock before touching a slot, so the lock order is consistent.
 */
async function lockUserForBooking(tx: BookingTx, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
}

/**
 * Stops a patient holding two appointments at the same time. The slot guard only prevents two
 * patients claiming one slot — nothing stopped one patient claiming overlapping slots from two
 * different doctors.
 *
 * Overlap is measured against the slot each existing booking holds; rows booked outside the slot
 * flow (seeds, admin fixtures) carry no slot, so their scheduledAt is treated as a point in time.
 * `excludeConsultationId` lets a reschedule ignore the booking it is about to move.
 */
async function assertNoOverlappingBooking(
  tx: BookingTx,
  args: { userId: string; startsAt: Date; endsAt: Date; excludeConsultationId?: string },
): Promise<void> {
  const clash = await tx.consultation.findFirst({
    where: {
      userId: args.userId,
      status: { in: ['pending', 'confirmed'] },
      ...(args.excludeConsultationId ? { id: { not: args.excludeConsultationId } } : {}),
      OR: [
        { slot: { is: { startsAt: { lt: args.endsAt }, endsAt: { gt: args.startsAt } } } },
        { slot: { is: null }, scheduledAt: { gte: args.startsAt, lt: args.endsAt } },
      ],
    },
    select: { id: true },
  });

  if (clash) {
    throw new HttpError(409, 'You already have an appointment at this time.');
  }
}

const MY_CONSULTATION_INCLUDE = {
  specialist: { select: { key: true, name: true, role: true, imageUrl: true } },
  slot: { select: { endsAt: true } },
  documents: { where: { deletedAt: null }, select: { id: true } },
  doctorNotes: { where: { deletedAt: null }, select: { id: true } },
  call: {
    select: {
      status: true,
      recordings: {
        select: { participantRole: true, status: true, durationSeconds: true },
      },
    },
  },
} as const;

app.get('/consultations/mine', async (req, res, next) => {
  try {
    await readyBookingCatalog();
    const user = await requireCurrentUser(req);
    const now = new Date();

    const rows = (await prisma.consultation.findMany({
      where: { userId: user.id },
      include: MY_CONSULTATION_INCLUDE,
      orderBy: { scheduledAt: 'desc' },
    })) as MyConsultationRow[];

    // A cancelled booking is history no matter when it was scheduled — showing it under
    // "upcoming" would imply it is still going to happen.
    const isPast = (row: MyConsultationRow) =>
      row.scheduledAt <= now || row.status === 'completed' || row.status === 'cancelled';

    res.json(
      myConsultationsResponseSchema.parse({
        upcoming: rows
          .filter((row) => !isPast(row))
          .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime())
          .map((row) => serializeMyConsultation(row, now)),
        past: rows.filter(isPast).map((row) => serializeMyConsultation(row, now)),
      }),
    );
  } catch (e) {
    next(e);
  }
});

app.post('/consultations/:id/cancel', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const now = new Date();

    const existing = (await prisma.consultation.findFirst({
      where: { id: req.params.id, userId: user.id },
      include: MY_CONSULTATION_INCLUDE,
    })) as MyConsultationRow | null;

    if (!existing) {
      throw new HttpError(404, 'Consultation not found.');
    }
    if (!isConsultationMutable(existing, now)) {
      throw new HttpError(400, 'This consultation can no longer be cancelled.');
    }

    const updated = (await prisma.$transaction(async (tx: any) => {
      // Releasing the slot is the point of cancelling — it has to go back on sale.
      await tx.consultationSlot.updateMany({
        where: { consultationId: existing.id },
        data: { isBooked: false, consultationId: null },
      });

      return tx.consultation.update({
        where: { id: existing.id },
        data: { status: 'cancelled' },
        include: MY_CONSULTATION_INCLUDE,
      });
    })) as MyConsultationRow;

    void notifyDoctorConsultationCancelled({
      specialistId: existing.specialistId,
      consultationId: existing.id,
      patientName: user.name,
      scheduledAt: existing.scheduledAt,
    });

    res.json(
      cancelConsultationResponseSchema.parse({
        ok: true,
        consultation: serializeMyConsultation(updated, now),
      }),
    );
  } catch (e) {
    next(e);
  }
});

/**
 * Rescheduling and changing doctor are the same operation: the patient picks a different slot,
 * and the slot carries its own specialist.
 */
app.post('/consultations/:id/reschedule', async (req, res, next) => {
  try {
    await readyBookingCatalog();
    const user = await requireCurrentUser(req);
    const parsed = rescheduleConsultationBodySchema.parse(req.body);
    const now = new Date();

    const existing = (await prisma.consultation.findFirst({
      where: { id: req.params.id, userId: user.id },
      include: MY_CONSULTATION_INCLUDE,
    })) as MyConsultationRow | null;

    if (!existing) {
      throw new HttpError(404, 'Consultation not found.');
    }
    if (!isConsultationMutable(existing, now)) {
      throw new HttpError(400, 'This consultation can no longer be rescheduled.');
    }

    const updated = (await prisma.$transaction(async (tx: any) => {
      await lockUserForBooking(tx, user.id);

      const slot = await tx.consultationSlot.findUnique({
        where: { id: parsed.slotId },
        include: { specialist: true },
      });

      if (!slot) {
        throw new HttpError(404, 'Slot not found.');
      }
      if (slot.consultationId === existing.id) {
        throw new HttpError(400, 'This is already your booked slot.');
      }
      if (!isBookableSpecialist(slot.specialist)) {
        throw new HttpError(400, SPECIALIST_NOT_VERIFIED_MESSAGE);
      }
      if (slot.isBooked || slot.consultationId) {
        throw new HttpError(409, 'This slot has already been booked.');
      }
      if (slot.startsAt <= now) {
        throw new HttpError(400, 'This slot is no longer available.');
      }

      // The booking being moved is excluded — its own old window is not a clash.
      await assertNoOverlappingBooking(tx, {
        userId: user.id,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        excludeConsultationId: existing.id,
      });

      // Free the old slot first so it becomes bookable again.
      await tx.consultationSlot.updateMany({
        where: { consultationId: existing.id },
        data: { isBooked: false, consultationId: null },
      });

      // Guarded update: if another patient claimed this slot in the meantime the count is 0
      // and the whole transaction rolls back, leaving the original booking untouched.
      const claimed = await tx.consultationSlot.updateMany({
        where: { id: slot.id, isBooked: false, consultationId: null },
        data: { isBooked: true, consultationId: existing.id },
      });

      if (claimed.count !== 1) {
        throw new HttpError(409, 'This slot has already been booked.');
      }

      return tx.consultation.update({
        where: { id: existing.id },
        data: {
          specialistId: slot.specialistId,
          scheduledAt: slot.startsAt,
          status: 'confirmed',
          reminderSentFor: initialReminderSentFor(slot.startsAt, now),
        },
        include: MY_CONSULTATION_INCLUDE,
      });
    })) as MyConsultationRow;

    void notifyDoctorsConsultationRescheduled({
      previousSpecialistId: existing.specialistId,
      nextSpecialistId: updated.specialistId,
      consultationId: existing.id,
      patientName: user.name,
      previousScheduledAt: existing.scheduledAt,
      nextScheduledAt: updated.scheduledAt,
    });

    res.json(
      rescheduleConsultationResponseSchema.parse({
        ok: true,
        consultation: serializeMyConsultation(updated, now),
      }),
    );
  } catch (e) {
    next(e);
  }
});

/**
 * Streams the combined consultation audio to the patient who owns it.
 *
 * The file is served through this route rather than as a static path so ownership is checked on
 * every request — these are medical recordings, and storagePath is never exposed to clients.
 * res.sendFile handles Range requests, which is what lets the browser seek.
 */
app.get('/consultations/:id/recording', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);

    const consultation = await prisma.consultation.findFirst({
      where: { id: req.params.id, userId: user.id },
      select: { id: true, call: { select: { recordings: true } } },
    });

    if (!consultation) {
      throw new HttpError(404, 'Consultation not found.');
    }

    const mixed = consultation.call?.recordings.find(
      (r: { participantRole: string }) => r.participantRole === 'mixed',
    );

    if (!mixed || mixed.status !== 'ready' || !mixed.storagePath) {
      throw new HttpError(404, 'No recording is available for this consultation.');
    }

    const localPath = localRecordingPath(mixed.storagePath);
    if (!localPath) {
      throw new HttpError(503, 'Recording storage is not configured on this server.');
    }

    try {
      await fs.access(localPath);
    } catch {
      throw new HttpError(404, 'The recording file is missing from storage.');
    }

    res.type('audio/ogg');
    res.sendFile(localPath, (error?: Error) => {
      if (error && !res.headersSent) {
        next(error);
      }
    });
  } catch (e) {
    next(e);
  }
});

// ─────────────────────────────────────────────
// Consultation documents (prescriptions, diet plans)
// ─────────────────────────────────────────────

/**
 * A cap per consultation, not per upload: a prescription is a page or two, and an unbounded list
 * would let a compromised doctor key fill the volume.
 */
const CONSULTATION_DOCUMENT_MAX_PER_CONSULTATION = 20;

const CONSULTATION_DOCUMENT_SELECT = {
  id: true,
  consultationId: true,
  kind: true,
  title: true,
  originalName: true,
  mimeType: true,
  sizeBytes: true,
  storagePath: true,
  createdAt: true,
  uploadedBy: { select: { name: true } },
} as const;

type ConsultationDocumentRow = {
  id: string;
  consultationId: string;
  kind: 'prescription' | 'diet_plan' | 'care_plan' | 'suggestion';
  title: string | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  createdAt: Date;
  uploadedBy: { name: string } | null;
};

const CONSULTATION_NOTE_MAX_PER_CONSULTATION = 20;

const CONSULTATION_NOTE_SELECT = {
  id: true,
  consultationId: true,
  body: true,
  createdAt: true,
  author: { select: { name: true } },
} as const;

type ConsultationNoteRow = {
  id: string;
  consultationId: string;
  body: string;
  createdAt: Date;
  author: { name: string } | null;
};

function serializeConsultationNote(row: ConsultationNoteRow) {
  return consultationNoteSchema.parse({
    id: row.id,
    consultationId: row.consultationId,
    body: row.body,
    authorName: row.author?.name ?? null,
    createdAt: row.createdAt.toISOString(),
  });
}

function serializeConsultationDocument(row: ConsultationDocumentRow) {
  // storagePath is deliberately dropped — clients address the file by document id only.
  return consultationDocumentSchema.parse({
    id: row.id,
    consultationId: row.consultationId,
    kind: row.kind,
    title: row.title,
    originalName: row.originalName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    uploadedByName: row.uploadedBy?.name ?? null,
    createdAt: row.createdAt.toISOString(),
  });
}

/**
 * Streams one document once the caller's claim to it has been checked. Served through a route
 * rather than a static mount for the same reason as the recordings: these are medical records, and
 * the on-disk layout must never become guessable.
 */
async function sendConsultationDocumentFile(
  res: Response,
  next: NextFunction,
  doc: Pick<ConsultationDocumentRow, 'storagePath' | 'mimeType' | 'originalName'>,
) {
  const absolutePath = resolveConsultationDocumentPath(doc.storagePath);
  if (!absolutePath) {
    throw new HttpError(500, 'This document is stored outside the configured directory.');
  }

  try {
    await fs.access(absolutePath);
  } catch {
    throw new HttpError(404, 'The document file is missing from storage.');
  }

  res.type(doc.mimeType);
  // Inline so an image or PDF opens in place; the filename is rebuilt from a sanitized base.
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${safeDownloadName(doc.originalName, doc.mimeType)}"`,
  );
  // The PWAs fetch this as a blob, which strips every header unless CORS exposes it — without
  // this the filename is lost and a shared file arrives as "unknown".
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
  // A prescription must not sit in a shared cache.
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(absolutePath, (error?: Error) => {
    if (error && !res.headersSent) {
      next(error);
    }
  });
}

/** Display text only, but it still goes into a header, so control characters come out. */
function sanitizeOriginalName(value: string | undefined): string {
  const cleaned = (value ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f"\\]/g, '')
    .trim()
    .slice(0, 160);

  return cleaned || 'document';
}

async function notifyPatientDocumentShared(args: {
  consultationId: string;
  patientId: string;
  doctorName: string;
  kind: 'prescription' | 'diet_plan' | 'care_plan' | 'suggestion' | 'note';
}) {
  // Warm, plain-language copy: this lands on a phone right after a consultation, so it says what
  // arrived and who sent it without sounding like a system alert.
  // In her language — this is sent from the doctor's request, not hers. See PATIENT_PUSH.
  const copy = withLanguage(await languageForUser(args.patientId), () => {
    const text = args.kind === 'note' ? PATIENT_PUSH.note : PATIENT_PUSH.documents[args.kind];
    return { title: text.title, body: fill(text.body, { doctor: args.doctorName }) };
  });

  try {
    const result = await sendToAudience(
      { kind: 'user', userId: args.patientId },
      copy,
      {
        url: '/my-bookings',
        type: 'consultation-document',
        consultationId: args.consultationId,
      },
    );
    logger.info(
      {
        consultationId: args.consultationId,
        userId: args.patientId,
        delivered: result.successCount,
        type: 'consultation-document',
      },
      'Push sent',
    );
  } catch (error) {
    logger.error(
      { err: error, consultationId: args.consultationId, userId: args.patientId },
      'Unable to send consultation document push notification',
    );
  }
}

/** The patient's own prescriptions and plans for one consultation. */
app.get('/consultations/:id/documents', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);

    const consultation = await prisma.consultation.findFirst({
      where: { id: req.params.id, userId: user.id },
      select: { id: true },
    });

    if (!consultation) {
      throw new HttpError(404, 'Consultation not found.');
    }

    // Newest first — the prescription from the consultation that just ended is the one being
    // looked for, not the one from three visits ago.
    const [documents, notes] = (await Promise.all([
      prisma.consultationDocument.findMany({
        where: { consultationId: consultation.id, deletedAt: null },
        select: CONSULTATION_DOCUMENT_SELECT,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.consultationNote.findMany({
        where: { consultationId: consultation.id, deletedAt: null },
        select: CONSULTATION_NOTE_SELECT,
        orderBy: { createdAt: 'desc' },
      }),
    ])) as [ConsultationDocumentRow[], ConsultationNoteRow[]];

    res.json(
      consultationDocumentsResponseSchema.parse({
        documents: documents.map(serializeConsultationDocument),
        notes: notes.map(serializeConsultationNote),
      }),
    );
  } catch (e) {
    next(e);
  }
});

app.get('/consultations/:id/documents/:docId/file', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);

    // Ownership is asserted through the consultation relation, so a valid document id belonging to
    // someone else is a 404 rather than a leak.
    const doc = (await prisma.consultationDocument.findFirst({
      where: {
        id: req.params.docId,
        consultationId: req.params.id,
        deletedAt: null,
        consultation: { userId: user.id },
      },
      select: CONSULTATION_DOCUMENT_SELECT,
    })) as ConsultationDocumentRow | null;

    if (!doc) {
      throw new HttpError(404, 'Document not found.');
    }

    await sendConsultationDocumentFile(res, next, doc);
  } catch (e) {
    next(e);
  }
});

app.get('/doctor/consultations/:id/documents', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);

    const consultation = await prisma.consultation.findFirst({
      where: { id: req.params.id, ...doctorConsultationScope(identity) },
      select: { id: true },
    });

    if (!consultation) {
      throw new HttpError(404, 'Consultation not found.');
    }

    const [documents, notes] = (await Promise.all([
      prisma.consultationDocument.findMany({
        where: { consultationId: consultation.id, deletedAt: null },
        select: CONSULTATION_DOCUMENT_SELECT,
        orderBy: { createdAt: 'asc' },
      }),
      prisma.consultationNote.findMany({
        where: { consultationId: consultation.id, deletedAt: null },
        select: CONSULTATION_NOTE_SELECT,
        orderBy: { createdAt: 'asc' },
      }),
    ])) as [ConsultationDocumentRow[], ConsultationNoteRow[]];

    res.json(
      consultationDocumentsResponseSchema.parse({
        documents: documents.map(serializeConsultationDocument),
        notes: notes.map(serializeConsultationNote),
      }),
    );
  } catch (e) {
    next(e);
  }
});

/**
 * Uploads one prescription or diet plan. The file is held in memory by multer and only written once
 * this doctor's claim to the consultation has been checked, so an unauthorized id never touches the
 * filesystem. The declared Content-Type is re-derived from the leading bytes before anything is
 * stored — that sniffed type, not the client's claim, is what the file is later served as.
 */
app.post(
  '/doctor/consultations/:id/documents',
  uploadConsultationDocument,
  async (req, res, next) => {
    try {
      const identity = requireDoctorIdentity(req);
      const file = req.file;

      if (!file) {
        throw new HttpError(400, 'Attach a file to upload.');
      }

      const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const body = uploadConsultationDocumentBodySchema.parse({
        kind: req.body?.kind,
        ...(rawTitle ? { title: rawTitle } : {}),
      });

      const consultation = await prisma.consultation.findFirst({
        where: { id: req.params.id, ...doctorConsultationScope(identity) },
        select: {
          id: true,
          userId: true,
          specialistId: true,
          status: true,
          specialist: { select: { name: true } },
        },
      });

      if (!consultation) {
        throw new HttpError(404, 'Consultation not found.');
      }

      if (consultation.status === 'cancelled') {
        throw new HttpError(400, 'This consultation was cancelled.');
      }

      const existing = await prisma.consultationDocument.count({
        where: { consultationId: consultation.id, deletedAt: null },
      });

      if (existing >= CONSULTATION_DOCUMENT_MAX_PER_CONSULTATION) {
        throw new HttpError(
          409,
          `This consultation already has ${CONSULTATION_DOCUMENT_MAX_PER_CONSULTATION} documents. Remove one first.`,
        );
      }

      const sniffed = sniffDocumentMimeType(file.buffer);
      if (!sniffed) {
        throw new HttpError(415, 'That file is not a readable image or PDF.');
      }

      const storagePath = await writeConsultationDocument({
        consultationId: consultation.id,
        mimeType: sniffed,
        buffer: file.buffer,
      });

      // The admin key is not a specialist, so uploads made with it are attributed to the doctor
      // the consultation belongs to.
      const uploadedById = identity.specialistId ?? consultation.specialistId;

      const document = (await prisma.consultationDocument.create({
        data: {
          consultationId: consultation.id,
          kind: body.kind,
          title: body.title ?? null,
          originalName: sanitizeOriginalName(file.originalname),
          mimeType: sniffed,
          sizeBytes: file.size,
          storagePath,
          uploadedById,
        },
        select: CONSULTATION_DOCUMENT_SELECT,
      })) as ConsultationDocumentRow;

      req.log.info(
        { consultationId: consultation.id, documentId: document.id, kind: body.kind },
        'Consultation document uploaded',
      );

      void notifyPatientDocumentShared({
        consultationId: consultation.id,
        patientId: consultation.userId,
        doctorName: consultation.specialist.name,
        kind: body.kind,
      });

      res.status(201).json(
        uploadConsultationDocumentResponseSchema.parse({
          ok: true,
          document: serializeConsultationDocument(document),
        }),
      );
    } catch (e) {
      next(e);
    }
  },
);

app.get('/doctor/consultations/:id/documents/:docId/file', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);

    const doc = (await prisma.consultationDocument.findFirst({
      where: {
        id: req.params.docId,
        consultationId: req.params.id,
        deletedAt: null,
        consultation: doctorConsultationScope(identity),
      },
      select: CONSULTATION_DOCUMENT_SELECT,
    })) as ConsultationDocumentRow | null;

    if (!doc) {
      throw new HttpError(404, 'Document not found.');
    }

    await sendConsultationDocumentFile(res, next, doc);
  } catch (e) {
    next(e);
  }
});

/**
 * Withdraws a document. Soft delete: the row is hidden from both portals but the file and the
 * record of who uploaded it stay, because a prescription that was briefly visible to a patient is
 * part of the medico-legal trail.
 */
app.delete('/doctor/consultations/:id/documents/:docId', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);

    const removed = await prisma.consultationDocument.updateMany({
      where: {
        id: req.params.docId,
        consultationId: req.params.id,
        deletedAt: null,
        consultation: doctorConsultationScope(identity),
      },
      data: { deletedAt: new Date() },
    });

    if (removed.count === 0) {
      throw new HttpError(404, 'Document not found.');
    }

    req.log.info(
      { consultationId: req.params.id, documentId: req.params.docId },
      'Consultation document withdrawn',
    );

    res.json(deleteConsultationDocumentResponseSchema.parse({ ok: true }));
  } catch (e) {
    next(e);
  }
});

/**
 * A typed note to the patient for one consultation. She is notified, as for a document. Not under
 * `/notes`: that path is the notes *she* shares with the doctor (healthNotes/router.ts).
 */
app.post('/doctor/consultations/:id/doctor-notes', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);
    const body = createConsultationNoteBodySchema.parse(req.body ?? {});

    const consultation = await prisma.consultation.findFirst({
      where: { id: req.params.id, ...doctorConsultationScope(identity) },
      select: {
        id: true,
        userId: true,
        specialistId: true,
        status: true,
        specialist: { select: { name: true } },
      },
    });

    if (!consultation) {
      throw new HttpError(404, 'Consultation not found.');
    }

    if (consultation.status === 'cancelled') {
      throw new HttpError(400, 'This consultation was cancelled.');
    }

    const existing = await prisma.consultationNote.count({
      where: { consultationId: consultation.id, deletedAt: null },
    });

    if (existing >= CONSULTATION_NOTE_MAX_PER_CONSULTATION) {
      throw new HttpError(
        409,
        `This consultation already has ${CONSULTATION_NOTE_MAX_PER_CONSULTATION} notes. Remove one first.`,
      );
    }

    // As for uploads: the admin key is not a specialist, so its notes are the consultation's doctor's.
    const note = (await prisma.consultationNote.create({
      data: {
        consultationId: consultation.id,
        body: body.body,
        authorId: identity.specialistId ?? consultation.specialistId,
      },
      select: CONSULTATION_NOTE_SELECT,
    })) as ConsultationNoteRow;

    req.log.info({ consultationId: consultation.id, noteId: note.id }, 'Consultation note shared');

    void notifyPatientDocumentShared({
      consultationId: consultation.id,
      patientId: consultation.userId,
      doctorName: consultation.specialist.name,
      kind: 'note',
    });

    res.status(201).json(
      createConsultationNoteResponseSchema.parse({ ok: true, note: serializeConsultationNote(note) }),
    );
  } catch (e) {
    next(e);
  }
});

/** Withdraws a note. Soft delete, like a document: hidden from both sides, kept for the record. */
app.delete('/doctor/consultations/:id/doctor-notes/:noteId', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);

    const removed = await prisma.consultationNote.updateMany({
      where: {
        id: req.params.noteId,
        consultationId: req.params.id,
        deletedAt: null,
        consultation: doctorConsultationScope(identity),
      },
      data: { deletedAt: new Date() },
    });

    if (removed.count === 0) {
      throw new HttpError(404, 'Note not found.');
    }

    req.log.info({ consultationId: req.params.id, noteId: req.params.noteId }, 'Consultation note withdrawn');

    res.json(deleteConsultationDocumentResponseSchema.parse({ ok: true }));
  } catch (e) {
    next(e);
  }
});

app.get('/consultations/specialists', async (_req, res, next) => {
  try {
    await readyBookingCatalog();

    const specialists = await prisma.specialist.findMany({
      // portalRole 'admin' rows are ops logins, not practitioners — they have no profile worth
      // showing and must never appear in the booking catalog.
      where: { active: true, portalRole: 'doctor' },
      include: {
        qualifications: {
          orderBy: { label: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });

    res.json(
      consultationSpecialistsResponseSchema.parse(
        specialists.map((specialist: Parameters<typeof serializeSpecialist>[0]) =>
          serializeSpecialist(specialist),
        ),
      ),
    );
  } catch (e) {
    next(e);
  }
});

app.get('/consultations/slots', async (req, res, next) => {
  try {
    // Which times are free changes the moment anyone books: never serve a stored copy.
    setNoStoreHeaders(res);
    await readyBookingCatalog();

    const parsed = consultationSlotsQuerySchema.parse(req.query);
    const specialist = await prisma.specialist.findUnique({
      where: { key: parsed.specialistKey },
      select: { id: true, key: true, active: true, verifiedAt: true },
    });

    if (!specialist || !specialist.active) {
      throw new HttpError(404, 'Specialist not found.');
    }

    if (!isBookableSpecialist(specialist)) {
      throw new HttpError(400, SPECIALIST_NOT_VERIFIED_MESSAGE);
    }

    const rangeStart = parseYmdAtLocalMidnight(parsed.from);
    const rangeEnd = addDays(rangeStart, parsed.days);
    const now = new Date();
    const slotLowerBound = rangeStart.getTime() > now.getTime() ? rangeStart : now;

    const slots = await prisma.consultationSlot.findMany({
      where: {
        specialistId: specialist.id,
        isBooked: false,
        startsAt: { gte: slotLowerBound, lt: rangeEnd },
      },
      orderBy: { startsAt: 'asc' },
    });

    const groups = new Map<string, { date: string; slots: { id: string; startsAt: string; endsAt: string }[] }>();

    for (const slot of slots) {
      const date = localYmd(slot.startsAt);
      const current = groups.get(date) ?? { date, slots: [] };
      current.slots.push({
        id: slot.id,
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
      });
      groups.set(date, current);
    }

    res.json(
      consultationSlotsResponseSchema.parse({
        specialistKey: specialist.key,
        from: parsed.from,
        days: parsed.days,
        dates: Array.from(groups.values()),
      }),
    );
  } catch (e) {
    next(e);
  }
});

app.post('/consultations/book', async (req, res, next) => {
  try {
    await readyBookingCatalog();

    const user = await requireCurrentUser(req);
    if (
      isConsultationBookingLocked({
        alphaCode: user.alphaCode,
        subscriptionStatus: user.subscription?.status ?? null,
      })
    ) {
      throw new HttpError(403, CONSULTATION_BOOKING_LOCKED_MESSAGE);
    }
    const parsed = createConsultationBookingBodySchema.parse(req.body);

    const booked = await prisma.$transaction(async (tx: any) => {
      await lockUserForBooking(tx, user.id);

      const slot = await tx.consultationSlot.findUnique({
        where: { id: parsed.slotId },
        include: { specialist: true },
      });

      if (!slot) {
        throw new HttpError(404, 'Slot not found.');
      }

      if (!isBookableSpecialist(slot.specialist)) {
        throw new HttpError(400, SPECIALIST_NOT_VERIFIED_MESSAGE);
      }

      if (slot.isBooked || slot.consultationId) {
        throw new HttpError(409, 'This slot has already been booked.');
      }

      if (slot.startsAt <= new Date()) {
        throw new HttpError(400, 'This slot is no longer available.');
      }

      await assertNoOverlappingBooking(tx, {
        userId: user.id,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
      });

      const consultation = await tx.consultation.create({
        data: {
          userId: user.id,
          specialistId: slot.specialistId,
          scheduledAt: slot.startsAt,
          status: 'confirmed',
          isFree: true,
          reminderSentFor: initialReminderSentFor(slot.startsAt),
        },
      });

      const updated = await tx.consultationSlot.updateMany({
        where: {
          id: slot.id,
          isBooked: false,
          consultationId: null,
        },
        data: {
          isBooked: true,
          consultationId: consultation.id,
        },
      });

      if (updated.count !== 1) {
        throw new HttpError(409, 'This slot has already been booked.');
      }

      return {
        consultationId: consultation.id,
        specialistId: slot.specialistId,
        specialistKey: slot.specialist.key,
        specialistName: slot.specialist.name,
        scheduledAt: slot.startsAt,
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
      };
    });

    // The doctor is told after the slot is safely claimed, and out of band: a push problem must
    // never turn a successful booking into an error for the patient.
    void notifyDoctorConsultationBooked({
      specialistId: booked.specialistId,
      consultationId: booked.consultationId,
      patientName: user.name,
      scheduledAt: booked.scheduledAt,
    });

    res.json(consultationBookingResponseSchema.parse(booked));
  } catch (e) {
    next(e);
  }
});

function doctorIdentityPayload(identity: DoctorIdentity) {
  return doctorIdentityResponseSchema.parse({
    scope: identity.scope,
    username: identity.username,
    specialistKey: identity.specialistKey,
    specialistName: identity.specialistName,
  });
}

/**
 * Username + password sign-in for the doctor portal. The same 401 covers an unknown username, a
 * wrong password, and a deactivated specialist, so the response never confirms which usernames
 * exist. Repeated failures lock the account for a while; the counters live on the row.
 */
app.post('/doctor/auth/login', async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const body = doctorLoginRequestSchema.parse(req.body);
    const username = normaliseDoctorUsername(body.username);

    const specialist = await prisma.specialist.findUnique({
      where: { username },
      select: {
        id: true,
        key: true,
        name: true,
        username: true,
        portalRole: true,
        active: true,
        passwordHash: true,
        failedLoginCount: true,
        lockedUntil: true,
      },
    });

    if (specialist) {
      const lockedFor = lockoutSecondsRemaining(specialist);
      if (lockedFor > 0) {
        res.set('Retry-After', String(lockedFor));
        req.log.warn({ doctorUsername: username }, 'Doctor sign-in rejected while locked out');
        throw new HttpError(429, 'Too many failed sign-in attempts. Try again later.');
      }
    }

    // Verified even when the row is missing or inactive, so a wrong username and a wrong password
    // take the same amount of time and cannot be told apart by timing.
    const passwordOk = await verifyDoctorPassword(
      body.password,
      specialist?.passwordHash ?? DUMMY_DOCTOR_PASSWORD_HASH,
    );

    if (!specialist || !specialist.active || !specialist.passwordHash || !passwordOk) {
      if (specialist) {
        await prisma.specialist.update({
          where: { id: specialist.id },
          data: nextFailureState(specialist),
        });
      }
      req.log.warn({ doctorUsername: username }, 'Doctor sign-in rejected');
      throw new HttpError(401, 'Incorrect username or password.');
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + DOCTOR_SESSION_TTL_HOURS * 60 * 60 * 1000);

    const now = new Date();
    await prisma.$transaction([
      prisma.specialistSession.create({
        data: {
          tokenHash: sha256(token),
          specialist: { connect: { id: specialist.id } },
          expiresAt,
          loginSession: loginSessionCreate(
            loginContext(req),
            { principal: 'specialist', specialistId: specialist.id },
            'password',
            expiresAt,
          ),
        },
      }),
      prisma.specialist.update({
        where: { id: specialist.id },
        data: { lastLoginAt: now, ...CLEARED_LOCK_STATE },
      }),
      // Housekeeping: expired rows for this account would otherwise accumulate forever. Their
      // history rows are closed first, while the live row still says which ones they were.
      endLoginSessions(
        { liveSpecialistSession: { is: { specialistId: specialist.id, expiresAt: { lte: now } } } },
        'expired',
        now,
      ),
      prisma.specialistSession.deleteMany({
        where: { specialistId: specialist.id, expiresAt: { lte: now } },
      }),
    ]);

    setDoctorSessionCookie(res, token, expiresAt);
    req.log.info(
      { doctorUsername: username, doctorScope: specialist.portalRole },
      'Doctor signed in',
    );

    res.json(doctorIdentityPayload(toDoctorIdentity(specialist)));
  } catch (e) {
    next(e);
  }
});

/** Idempotent: signing out without a session is still a 204, so the client can always clear up. */
app.post('/doctor/auth/logout', async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const token = getDoctorSessionToken(req);
    if (token) {
      await endLoginSessions({ liveSpecialistSession: { is: { tokenHash: sha256(token) } } }, 'logout');
      await prisma.specialistSession.deleteMany({ where: { tokenHash: sha256(token) } });
    }

    clearDoctorSessionCookie(res);
    res.status(204).end();
  } catch (e) {
    next(e);
  }
});

/**
 * Changing a password invalidates every other session for that person — a password is usually
 * changed because the old one leaked, so leaving other devices signed in would defeat the point.
 * The current session survives so the doctor is not thrown out of the screen they are on.
 */
app.post('/doctor/auth/password', async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const identity = requireDoctorIdentity(req);
    const body = doctorPasswordChangeRequestSchema.parse(req.body);

    const specialist = await prisma.specialist.findUnique({
      where: { id: identity.specialistRowId },
      select: { id: true, passwordHash: true },
    });

    if (
      !specialist?.passwordHash ||
      !(await verifyDoctorPassword(body.currentPassword, specialist.passwordHash))
    ) {
      throw new HttpError(401, 'Current password is incorrect.');
    }

    if (await verifyDoctorPassword(body.newPassword, specialist.passwordHash)) {
      throw new HttpError(400, 'Choose a password you have not used here before.');
    }

    const currentToken = getDoctorSessionToken(req);
    const passwordHash = await hashDoctorPassword(body.newPassword);

    const otherSessions = {
      specialistId: specialist.id,
      ...(currentToken ? { tokenHash: { not: sha256(currentToken) } } : {}),
    };

    await prisma.$transaction([
      prisma.specialist.update({
        where: { id: specialist.id },
        data: { passwordHash, passwordUpdatedAt: new Date(), ...CLEARED_LOCK_STATE },
      }),
      endLoginSessions({ liveSpecialistSession: { is: otherSessions } }, 'password_changed'),
      prisma.specialistSession.deleteMany({ where: otherSessions }),
    ]);

    req.log.info({ doctorUsername: identity.username }, 'Doctor password changed');
    res.status(204).end();
  } catch (e) {
    next(e);
  }
});

/**
 * A device registering for doctor push. The token is bound to the Specialist row behind the
 * session, so signing out on a shared device and signing in as someone else re-points it rather
 * than leaving one doctor's bookings pushing to another's phone.
 */
app.post('/doctor/push/register', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);
    const parsed = registerFcmBodySchema.parse(req.body);

    await prisma.specialistFcmToken.upsert({
      where: { token: parsed.fcmToken },
      update: {
        specialistId: identity.specialistRowId,
        platform: parsed.platform,
        status: 'ACTIVE',
        deviceId: parsed.deviceId ?? null,
      },
      create: {
        specialistId: identity.specialistRowId,
        token: parsed.fcmToken,
        platform: parsed.platform,
        status: 'ACTIVE',
        deviceId: parsed.deviceId ?? null,
      },
    });

    res.json(registerFcmResponseSchema.parse({ ok: true }));
  } catch (e) {
    next(e);
  }
});

app.post('/doctor/push/unregister', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);
    const parsed = unregisterFcmBodySchema.parse(req.body);

    if (!parsed.fcmToken && !parsed.deviceId) {
      throw new HttpError(400, 'Provide fcmToken or deviceId.');
    }

    await prisma.specialistFcmToken.updateMany({
      where: {
        specialistId: identity.specialistRowId,
        ...(parsed.fcmToken ? { token: parsed.fcmToken } : {}),
        ...(parsed.deviceId ? { deviceId: parsed.deviceId } : {}),
      },
      data: { status: 'INACTIVE' },
    });

    res.json(unregisterFcmResponseSchema.parse({ ok: true }));
  } catch (e) {
    next(e);
  }
});

/** The doctor's own feed. Scoped to the session's Specialist row for admin logins too. */
app.get('/doctor/notifications', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);
    const { limit } = doctorNotificationsQuerySchema.parse(req.query);
    setNoStoreHeaders(res);

    const [rows, unreadCount] = await Promise.all([
      prisma.doctorNotification.findMany({
        where: { specialistId: identity.specialistRowId },
        orderBy: { createdAt: 'desc' },
        take: limit ?? 40,
      }),
      prisma.doctorNotification.count({
        where: { specialistId: identity.specialistRowId, readAt: null },
      }),
    ]);

    res.json(
      doctorNotificationsResponseSchema.parse({
        notifications: (rows as DoctorNotificationRow[]).map((row) => ({
          id: row.id,
          type: row.type,
          title: row.title,
          body: row.body,
          url: row.url,
          consultationId: row.consultationId,
          questionId: row.questionId,
          readAt: row.readAt?.toISOString() ?? null,
          createdAt: row.createdAt.toISOString(),
        })),
        unreadCount,
      }),
    );
  } catch (e) {
    next(e);
  }
});

/** No ids marks the whole feed read — which is what opening the notifications tab does. */
app.post('/doctor/notifications/read', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);
    const parsed = markDoctorNotificationsReadBodySchema.parse(req.body ?? {});

    await prisma.doctorNotification.updateMany({
      where: {
        specialistId: identity.specialistRowId,
        readAt: null,
        ...(parsed.ids?.length ? { id: { in: parsed.ids } } : {}),
      },
      data: { readAt: new Date() },
    });

    const unreadCount = await prisma.doctorNotification.count({
      where: { specialistId: identity.specialistRowId, readAt: null },
    });

    res.json(markDoctorNotificationsReadResponseSchema.parse({ ok: true, unreadCount }));
  } catch (e) {
    next(e);
  }
});

/** Tells the portal whose bookings it is about to show, and whether the session is still valid. */
app.get('/doctor/me', (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    res.json(doctorIdentityPayload(requireDoctorIdentity(req)));
  } catch (e) {
    next(e);
  }
});

app.get('/doctor/consultations', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);
    await readyBookingCatalog();

    const bookings = await prisma.consultation.findMany({
      where: doctorConsultationScope(identity),
      include: {
        specialist: {
          select: {
            key: true,
            name: true,
          },
        },
        // Deliberately no phone: a patient's contact number stays out of the doctor portal.
        user: {
          select: {
            id: true,
            name: true,
          },
        },
        slot: {
          select: {
            endsAt: true,
          },
        },
        documents: {
          where: { deletedAt: null },
          select: { id: true },
        },
        doctorNotes: {
          where: { deletedAt: null },
          select: { id: true },
        },
        call: {
          select: {
            status: true,
            recordings: true,
          },
        },
      },
      orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'desc' }],
    });

    res.json(
      doctorConsultationBookingsResponseSchema.parse({
        bookings: (bookings as DoctorConsultationRow[]).map((booking) => ({
          consultationId: booking.id,
          specialistKey: booking.specialist.key,
          specialistName: booking.specialist.name,
          patientId: booking.user.id,
          patientName: booking.user.name,
          scheduledAt: booking.scheduledAt.toISOString(),
          endsAt: booking.slot?.endsAt.toISOString() ?? null,
          status: booking.status,
          isFree: booking.isFree,
          createdAt: booking.createdAt.toISOString(),
          callStatus: booking.call?.status ?? null,
          recordingStatus: aggregateRecording(booking.call?.recordings)?.status ?? null,
          documentCount: booking.documents.length + booking.doctorNotes.length,
        })),
      }),
    );
  } catch (e) {
    next(e);
  }
});

app.post('/doctor/consultations/:id/call/start', async (req, res, next) => {
  try {
    await readyBookingCatalog();

    const consultationId = req.params.id;
    const consultation = await getDoctorConsultation(consultationId, requireDoctorIdentity(req));

    if (consultation.status !== 'confirmed') {
      throw new HttpError(400, 'Only confirmed consultations can be started.');
    }

    const call = await ensureConsultationCall(consultation.id);
    const token = await createJoinToken({
      roomName: call.roomName,
      consultationId: consultation.id,
      role: 'doctor',
      identity: `doctor:${consultation.id}`,
      name: consultation.specialist.name,
    });

    await notifyPatientCallStarted(consultation.id, consultation.user.id, consultation.specialist.name);

    res.json(
      consultationCallJoinResponseSchema.parse({
        livekitUrl: LIVEKIT_URL,
        token,
        call: serializeConsultationCallState(
          consultation.id,
          call,
          hasPatientConsent(call, consultation.user.id),
          consultation,
        ),
      }),
    );
  } catch (e) {
    next(e);
  }
});

app.get('/doctor/consultations/:id/call', async (req, res, next) => {
  try {
    const consultation = await getDoctorConsultation(req.params.id, requireDoctorIdentity(req));
    if (!consultation.call) {
      throw new HttpError(404, 'Call has not been started yet.');
    }

    const token = await createJoinToken({
      roomName: consultation.call.roomName,
      consultationId: consultation.id,
      role: 'doctor',
      identity: `doctor:${consultation.id}`,
      name: consultation.specialist.name,
    });

    res.json(
      consultationCallJoinResponseSchema.parse({
        livekitUrl: LIVEKIT_URL,
        token,
        call: serializeConsultationCallState(
          consultation.id,
          consultation.call,
          hasPatientConsent(consultation.call, consultation.user.id),
          consultation,
        ),
      }),
    );
  } catch (e) {
    next(e);
  }
});

app.post('/doctor/consultations/:id/call/end', async (req, res, next) => {
  try {
    const consultation = await getDoctorConsultation(req.params.id, requireDoctorIdentity(req));
    if (!consultation.call) {
      throw new HttpError(404, 'Call has not been started yet.');
    }

    const refreshed = await endConsultationCall(consultation.call);

    res.json(
      consultationCallEndResponseSchema.parse({
        ok: true,
        call: serializeConsultationCallState(
          consultation.id,
          refreshed,
          hasPatientConsent(refreshed, consultation.user.id),
          consultation,
        ),
      }),
    );
  } catch (e) {
    next(e);
  }
});

/**
 * The patient leaving ends the consultation for both sides. A 1:1 call with one party gone is
 * over, and leaving it open would keep egress recording an empty room.
 */
app.post('/consultations/:id/call/end', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const consultation = await getPatientConsultation(req.params.id, user.id);

    if (!consultation.call) {
      throw new HttpError(404, 'Call has not been started yet.');
    }

    const refreshed = await endConsultationCall(consultation.call);

    res.json(
      consultationCallEndResponseSchema.parse({
        ok: true,
        call: serializeConsultationCallState(consultation.id, refreshed, true, consultation),
      }),
    );
  } catch (e) {
    next(e);
  }
});

app.get('/consultations/:id/call', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const consultation = await getPatientConsultation(req.params.id, user.id);

    res.json(
      consultationCallStateResponseSchema.parse({
        call: serializeConsultationCallState(
          consultation.id,
          consultation.call,
          hasPatientConsent(consultation.call, user.id),
          consultation,
        ),
      }),
    );
  } catch (e) {
    next(e);
  }
});

app.post('/consultations/:id/call/consent', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const parsed = consultationCallConsentBodySchema.parse({
      consentTextVersion: CALL_CONSENT_TEXT_VERSION,
      ...(req.body ?? {}),
    });
    const consultation = await getPatientConsultation(req.params.id, user.id);

    if (!consultation.call || consultation.call.status === 'ended') {
      throw new HttpError(404, 'Call has not been started yet.');
    }

    await prisma.consultationCallConsent.upsert({
      where: {
        consultationCallId_userId: {
          consultationCallId: consultation.call.id,
          userId: user.id,
        },
      },
      create: {
        consultationCallId: consultation.call.id,
        userId: user.id,
        consentTextVersion: parsed.consentTextVersion,
      },
      update: {
        consentTextVersion: parsed.consentTextVersion,
        consentedAt: new Date(),
      },
    });

    const refreshed = await prisma.consultationCall.findUnique({
      where: { id: consultation.call.id },
      include: {
        recordings: true,
        consents: { select: { userId: true } },
      },
    });

    res.json(
      consultationCallConsentResponseSchema.parse({
        ok: true,
        call: serializeConsultationCallState(consultation.id, refreshed, true, consultation),
      }),
    );
  } catch (e) {
    next(e);
  }
});

app.post('/consultations/:id/call/join', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const consultation = await getPatientConsultation(req.params.id, user.id);

    if (!consultation.call || consultation.call.status === 'ended') {
      throw new HttpError(404, 'Call has not been started yet.');
    }

    if (LIVEKIT_RECORDING_ENABLED && !hasPatientConsent(consultation.call, user.id)) {
      throw new HttpError(403, 'Recording consent is required before joining.');
    }

    await ensureLiveKitRoom(consultation.call.roomName, consultation.id);

    const joinedCall = await prisma.consultationCall.update({
      where: { id: consultation.call.id },
      data: {
        status: 'active',
        patientJoinedAt: consultation.call.patientJoinedAt ?? new Date(),
      },
      include: {
        recordings: true,
        consents: { select: { userId: true } },
      },
    });

    // Best effort: the doctor may already be publishing, so start their egress now. The
    // patient has not connected yet — their track_published webhook picks them up.
    await reconcileCallRecordings(joinedCall.roomName);

    const refreshed = await prisma.consultationCall.findUnique({
      where: { id: joinedCall.id },
      include: {
        recordings: true,
        consents: { select: { userId: true } },
      },
    });

    const token = await createJoinToken({
      roomName: consultation.call.roomName,
      consultationId: consultation.id,
      role: 'patient',
      identity: `patient:${user.id}:${consultation.id}`,
      // The doctor's client receives this as the participant label, so an unnamed patient falls
      // back to a generic word rather than to their phone number.
      name: user.name || 'Patient',
    });

    res.json(
      consultationCallJoinResponseSchema.parse({
        livekitUrl: LIVEKIT_URL,
        token,
        call: serializeConsultationCallState(consultation.id, refreshed, true, consultation),
      }),
    );
  } catch (e) {
    next(e);
  }
});

/**
 * Creating and deleting slots changes what every patient can book, so it takes a doctor-portal
 * session: a doctor for their own slots, the admin login for anyone's. These routes sit outside the
 * /doctor prefix, so the guard is applied to each of them directly.
 */
function withDoctorAccess(req: Request, res: Response, next: NextFunction) {
  void requireDoctorAccess(req, res, next);
}

function assertOwnSlots(identity: DoctorIdentity, specialistId: string) {
  if (identity.scope === 'doctor' && identity.specialistId !== specialistId) {
    throw new HttpError(403, 'You can only change your own slots.');
  }
}

app.post('/consultations/slots', withDoctorAccess, async (req, res, next) => {
  try {
    await readyBookingCatalog();

    const parsed = createConsultationSlotsBodySchema.parse(req.body);
    const specialist = await prisma.specialist.findUnique({
      where: { key: parsed.specialistKey },
      select: { id: true, key: true, active: true },
    });

    if (!specialist || !specialist.active) {
      throw new HttpError(404, 'Specialist not found.');
    }
    assertOwnSlots(requireDoctorIdentity(req), specialist.id);

    if (!isBookableDoctorKey(specialist.key)) {
      throw new HttpError(400, 'Slots can only be created for doctor specialists.');
    }

    const now = new Date();
    const data = parsed.slots.map((slot) => {
      const startsAt = new Date(slot.startsAt);
      const endsAt = new Date(slot.endsAt);

      if (!(startsAt < endsAt)) {
        throw new HttpError(400, 'Each slot must end after it starts.');
      }

      if (startsAt <= now) {
        throw new HttpError(400, 'Slots must be in the future.');
      }

      return {
        specialistId: specialist.id,
        startsAt,
        endsAt,
      };
    });

    // An exact repeat inside one request stays idempotent, the way skipDuplicates already made it.
    const seen = new Set<string>();
    const unique = data.filter((slot) => {
      const key = `${slot.startsAt.toISOString()}|${slot.endsAt.toISOString()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // @@unique([specialistId, startsAt]) only rejects an exact repeat, so 10:00-10:30 and
    // 10:15-10:45 would both go on sale for the same doctor and the same quarter hour.
    const ordered = [...unique].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    let windowStart: Date | null = null;
    let windowEnd: Date | null = null;

    for (const slot of ordered) {
      if (windowEnd && slot.startsAt < windowEnd) {
        throw new HttpError(400, 'Slots in this request overlap each other.');
      }
      windowStart ??= slot.startsAt;
      windowEnd = slot.endsAt;
    }

    if (!windowStart || !windowEnd) {
      throw new HttpError(400, 'At least one slot is required.');
    }

    const rangeStartAt = windowStart;
    const rangeEndAt = windowEnd;

    const created = await prisma.$transaction(async (tx: BookingTx) => {
      const neighbours: { startsAt: Date; endsAt: Date }[] = await tx.consultationSlot.findMany({
        where: {
          specialistId: specialist.id,
          startsAt: { lt: rangeEndAt },
          endsAt: { gt: rangeStartAt },
        },
        select: { startsAt: true, endsAt: true },
      });

      const clash = ordered.find((slot) =>
        neighbours.some(
          (existing) =>
            existing.startsAt < slot.endsAt &&
            existing.endsAt > slot.startsAt &&
            // An exact repeat of an existing slot is skipped below, not an error.
            !(
              existing.startsAt.getTime() === slot.startsAt.getTime() &&
              existing.endsAt.getTime() === slot.endsAt.getTime()
            ),
        ),
      );

      if (clash) {
        throw new HttpError(
          409,
          `Slot ${clash.startsAt.toISOString()} overlaps an existing slot for this specialist.`,
        );
      }

      return tx.consultationSlot.createMany({
        data: unique,
        skipDuplicates: true,
      });
    });

    res.json(
      createConsultationSlotsResponseSchema.parse({
        ok: true,
        createdCount: created.count,
      }),
    );
  } catch (e) {
    next(e);
  }
});

app.delete('/consultations/slots/:id', withDoctorAccess, async (req, res, next) => {
  try {
    await readyBookingCatalog();

    const parsed = deleteConsultationSlotParamsSchema.parse(req.params);
    const slot = await prisma.consultationSlot.findUnique({
      where: { id: parsed.id },
      select: {
        id: true,
        specialistId: true,
        isBooked: true,
        consultationId: true,
        startsAt: true,
      },
    });

    if (!slot) {
      throw new HttpError(404, 'Slot not found.');
    }
    assertOwnSlots(requireDoctorIdentity(req), slot.specialistId);

    if (slot.isBooked || slot.consultationId) {
      throw new HttpError(400, 'Booked slots cannot be deleted.');
    }

    if (slot.startsAt <= new Date()) {
      throw new HttpError(400, 'Past slots cannot be deleted.');
    }

    await prisma.consultationSlot.delete({
      where: { id: slot.id },
    });

    res.json(deleteConsultationSlotResponseSchema.parse({ ok: true }));
  } catch (e) {
    next(e);
  }
});

/**
 * Every path that creates an account checks this first. A missing or stale version is refused, so
 * no account exists without a recorded agreement to the documents as they currently stand.
 */
function assertTermsAccepted(termsVersion: string | undefined): asserts termsVersion is string {
  if (!hasAcceptedCurrentTerms(termsVersion)) {
    throw new HttpError(400, TERMS_REQUIRED_MESSAGE);
  }
}

/** Every path that creates an account checks this too: accounts are for adults only. */
function assertAgeConfirmed(ageConfirmed: boolean | undefined): void {
  if (!hasConfirmedAge(ageConfirmed)) {
    throw new HttpError(400, AGE_REQUIRED_MESSAGE);
  }
}

/**
 * The alpha access code to store on a new account: null while alpha testing is off, otherwise one
 * of the configured codes or a 403. Called wherever an account can be created, and on the OTP
 * request too so a wrong code is caught before an SMS is sent.
 */
function alphaCodeForNewAccount(raw: string | undefined): string | null {
  const result = resolveAlphaCode(ALPHA_ACCESS, raw);
  if (!result.ok) {
    throw new HttpError(403, ALPHA_CODE_REQUIRED_MESSAGE);
  }
  return result.code;
}

/** Who handles privacy grievances, for the Privacy Policy. Public: shown before sign-up too. */
app.get('/legal/grievance-officer', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json(GRIEVANCE_OFFICER);
});

/** Whether the sign-up form should ask for an alpha access code. Public; read on every visit. */
app.get('/auth/signup-config', (_req, res) => {
  setNoStoreHeaders(res);
  res.json(signupConfigResponseSchema.parse({ alphaCodeRequired: ALPHA_ACCESS.enabled }));
});

app.post('/auth/request-otp', async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const parsed = requestOtpBodySchema.parse(req.body);
    const phone = normalizeSignInPhone(parsed.phone);
    const now = new Date();
    const cooldownStart = addSeconds(now, -OTP_RESEND_COOLDOWN_SECONDS);
    const fifteenMinutesAgo = addSeconds(now, -(15 * 60));

    const [user, recentSendCount, recentChallenge] = await Promise.all([
      prisma.user.findUnique({ where: { phone } }),
      prisma.otpChallenge.count({
        where: {
          phone,
          createdAt: { gte: fifteenMinutesAgo },
        },
      }),
      prisma.otpChallenge.findFirst({
        where: {
          phone,
          purpose: parsed.purpose,
          createdAt: { gte: cooldownStart },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    if (parsed.purpose === 'login' && !user) {
      throw new HttpError(404, 'No account found for this phone number.');
    }

    if (parsed.purpose === 'signup' && user) {
      throw new HttpError(409, 'An account already exists for this phone number.');
    }

    // Checked before an SMS goes out, not only when the account is created.
    if (parsed.purpose === 'signup') {
      assertTermsAccepted(parsed.termsVersion);
      assertAgeConfirmed(parsed.ageConfirmed);
      alphaCodeForNewAccount(parsed.alphaCode);
    }

    if (recentSendCount >= OTP_MAX_SENDS_PER_15_MINUTES) {
      throw new HttpError(429, 'Too many OTP requests. Please wait a few minutes and try again.');
    }

    if (recentChallenge) {
      const availableAt = addSeconds(recentChallenge.createdAt, OTP_RESEND_COOLDOWN_SECONDS);
      const retryInSeconds = Math.max(0, Math.ceil((availableAt.getTime() - now.getTime()) / 1000));

      if (retryInSeconds > 0) {
        throw new HttpError(429, `Please wait ${retryInSeconds} seconds before requesting another OTP.`, {
          key: 'errors.otpWaitSeconds',
          vars: { count: retryInSeconds },
        });
      }
    }

    const providerSessionId = await sendOtpWithTwoFactor(phone);
    const challenge = await prisma.otpChallenge.create({
      data: {
        phone,
        userId: user?.id,
        purpose: parsed.purpose,
        provider: '2factor',
        providerSessionId,
        expiresAt: addSeconds(now, OTP_EXPIRY_MINUTES * 60),
      },
    });

    // Phone numbers are masked in logs — an OTP flow is traceable without the log becoming a
    // list of user phone numbers.
    req.log.info(
      { purpose: parsed.purpose, phone: maskPhone(phone), challengeId: challenge.id },
      'OTP sent',
    );

    res.json(
      requestOtpResponseSchema.parse({
        challengeId: challenge.id,
        phone,
        maskedPhone: maskPhone(phone),
        resendAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      })
    );
  } catch (e) {
    next(e);
  }
});

app.post('/auth/verify-otp', async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const validated = verifyOtpBodySchema.parse(req.body);
    const phone = normalizeSignInPhone(validated.phone);

    const challenge = await prisma.otpChallenge.findUnique({
      where: { id: validated.challengeId },
    });

    if (!challenge || challenge.phone !== phone || challenge.purpose !== validated.purpose) {
      throw new HttpError(404, 'OTP challenge not found.');
    }

    const now = new Date();
    if (challenge.status !== 'pending') {
      const rejection = spentChallengeRejection(challenge.status);
      throw new HttpError(rejection.status, rejection.message);
    }

    if (challenge.expiresAt <= now) {
      await prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { status: 'expired' },
      });
      throw new HttpError(400, OTP_EXPIRED_MESSAGE);
    }

    if (challenge.attemptCount >= OTP_MAX_VERIFY_ATTEMPTS) {
      await prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { status: 'failed' },
      });
      throw new HttpError(429, OTP_TOO_MANY_ATTEMPTS_MESSAGE);
    }

    let user = await prisma.user.findUnique({ where: { phone } });
    if (validated.purpose === 'login' && !user) {
      throw new HttpError(404, 'No account found for this phone number.');
    }

    if (validated.purpose === 'signup' && user) {
      throw new HttpError(409, 'An account already exists for this phone number.');
    }

    // Resolved before the OTP is spent, so a bad code leaves the challenge usable once fixed.
    let alphaCode: string | null = null;
    if (validated.purpose === 'signup') {
      assertTermsAccepted(validated.termsVersion);
      assertAgeConfirmed(validated.ageConfirmed);
      alphaCode = alphaCodeForNewAccount(validated.alphaCode);
    }

    try {
      await verifyOtpWithTwoFactor(challenge.providerSessionId, validated.otp);
    } catch (error) {
      await prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: {
          attemptCount: { increment: 1 },
          status: challenge.attemptCount + 1 >= OTP_MAX_VERIFY_ATTEMPTS ? 'failed' : 'pending',
        },
      });
      throw error;
    }

    const isNewUser = !user;

    if (!user) {
      // Only a sign-up reaches here without an account (a login 404s above), so the terms were
      // checked; asserted again because this is the line that creates the account.
      assertTermsAccepted(validated.termsVersion);
      assertAgeConfirmed(validated.ageConfirmed);
      user = await prisma.user.create({
        data: {
          phone,
          name: validated.name?.trim(),
          phoneVerifiedAt: now,
          alphaCode,
          consentRecords: signupConsentsCreate(validated.termsVersion),
        },
      });
    } else if (!user.phoneVerifiedAt) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { phoneVerifiedAt: now },
      });
    }

    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: {
        status: 'verified',
        verifiedAt: now,
      },
    });

    const sessionToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = addDays(now, SESSION_TTL_DAYS);

    await prisma.session.create({
      data: {
        tokenHash: sha256(sessionToken),
        user: { connect: { id: user.id } },
        expiresAt,
        loginSession: loginSessionCreate(loginContext(req), { principal: 'patient', userId: user.id }, 'otp', expiresAt),
      },
    });

    req.log = req.log.child({ userId: user.id });
    req.log.info({ isNewUser, phone: maskPhone(phone), alphaCode: isNewUser ? user.alphaCode : undefined }, 'Session created');

    setSessionCookie(res, sessionToken, expiresAt);
    res.json(
      authSessionResponseSchema.parse({
        user: serializeUser(await loadUserWithSubscription(user.id)),
        isNewUser,
      })
    );
  } catch (e) {
    next(e);
  }
});

/**
 * Beta-only email login, no OTP: looks a user up (or creates one) by email and signs them in
 * directly. Gated behind BETA_EMAIL_LOGIN_ENABLED — disabled means production's phone/OTP path
 * is the only way in. A beta account gets a synthetic, non-routable `phone` (never sent an SMS,
 * never a real number) purely to satisfy the column's NOT NULL + unique constraint.
 */
app.post('/auth/beta-login', async (req, res, next) => {
  try {
    setNoStoreHeaders(res);

    if (!BETA_EMAIL_LOGIN_ENABLED) {
      throw new HttpError(404, 'Not found.');
    }

    const parsed = betaLoginBodySchema.parse(req.body);
    const now = new Date();

    let user = await prisma.user.findUnique({ where: { email: parsed.email } });

    if (user?.erasedAt) {
      throw new HttpError(404, 'No account found for this email.');
    }

    const isNewUser = !user;

    if (!user) {
      assertTermsAccepted(parsed.termsVersion);
      assertAgeConfirmed(parsed.ageConfirmed);
      const alphaCode = alphaCodeForNewAccount(parsed.alphaCode);
      user = await prisma.user.create({
        data: {
          phone: `beta:${crypto.randomUUID()}`,
          email: parsed.email,
          name: parsed.name?.trim(),
          alphaCode,
          consentRecords: signupConsentsCreate(parsed.termsVersion),
        },
      });
    }

    const sessionToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = addDays(now, SESSION_TTL_DAYS);

    await prisma.session.create({
      data: {
        tokenHash: sha256(sessionToken),
        user: { connect: { id: user.id } },
        expiresAt,
        loginSession: loginSessionCreate(
          loginContext(req),
          { principal: 'patient', userId: user.id },
          'email_beta',
          expiresAt,
        ),
      },
    });

    req.log = req.log.child({ userId: user.id });
    req.log.info({ isNewUser }, 'Beta email session created');

    setSessionCookie(res, sessionToken, expiresAt);
    res.json(
      authSessionResponseSchema.parse({
        user: serializeUser(await loadUserWithSubscription(user.id)),
        isNewUser,
      })
    );
  } catch (e) {
    next(e);
  }
});

/**
 * Alpha testing (Nov 2026): the trial starts by itself once the assessment is done, instead of on the
 * "Start trial" / activate page, which nobody is shown for now. Without this, someone who closed the
 * app on the result screen had no trial at all — no Day 1, and (before the page was hidden) the
 * activate page on every open. Creates only: an existing subscription, trial or not, is untouched.
 * Returns whether one was created.
 */
async function startTrialIfMissing(user: Pick<UserWithSubscription, 'id' | 'onboardingCompleted' | 'subscription'>): Promise<boolean> {
  if (!user.onboardingCompleted || user.subscription) return false;
  const now = new Date();
  await prisma.subscription.upsert({
    where: { userId: user.id },
    create: { userId: user.id, status: 'trialing', startedAt: now, trialEndsAt: addDays(now, FREE_TRIAL_DAYS) },
    // Another request got there first: leave theirs as it is.
    update: {},
  });
  return true;
}

app.get('/auth/me', async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    let user = await requireCurrentUser(req);
    // Accounts that finished the assessment before the trial started by itself get it on their next open.
    if (await startTrialIfMissing(user)) {
      req.log.info('Trial started on open (assessment done, no trial)');
      user = await loadUserWithSubscription(user.id);
    }
    res.json(authUserSchema.parse(serializeUser(user)));
  } catch (e) {
    next(e);
  }
});

// She agrees to how Anuva uses her health information (the screen before the assessment).
app.post('/consents/health-data', async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const user = await requireCurrentUser(req);
    const { version } = healthDataConsentBodySchema.parse(req.body);
    if ((await grantHealthDataConsent(user.id, version)) === 'stale') {
      throw new HttpError(409, HEALTH_DATA_CONSENT_STALE_MESSAGE);
    }
    req.log.info({ version }, 'Health-data consent granted');
    res.json(authUserSchema.parse(serializeUser(await loadUserWithSubscription(user.id))));
  } catch (e) {
    next(e);
  }
});

app.post('/onboarding/complete', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    assertHealthDataConsent(user);

    if (user.onboardingCompleted) {
      res.json(authUserSchema.parse(serializeUser(user)));
      return;
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { onboardingCompleted: true },
    });
    await startTrialIfMissing({ ...user, onboardingCompleted: true });

    res.json(authUserSchema.parse(serializeUser(await loadUserWithSubscription(updated.id))));
  } catch (e) {
    next(e);
  }
});

// She has opened her 14-day report, so Home stops guiding her to it. Only the first opening is
// recorded: `updateMany` on a null column makes a second call (another tab, a retry) a no-op.
// Lives here rather than in the report14 module, which reads and never writes.
// She has seen one part of the in-app guide (the Home tour, a screen tip) or hidden the first-steps
// checklist. Appended once: the `has` guard makes a repeat (a second tab, a retry) a no-op.
app.post('/guide/seen', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { key } = markGuideSeenBodySchema.parse(req.body);
    await prisma.user.updateMany({
      where: { id: user.id, NOT: { guideSeen: { has: key } } },
      data: { guideSeen: { push: key } },
    });
    res.json(authUserSchema.parse(serializeUser(await loadUserWithSubscription(user.id))));
  } catch (e) {
    next(e);
  }
});

app.post('/report14-opened', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    await prisma.user.updateMany({
      where: { id: user.id, report14OpenedAt: null },
      data: { report14OpenedAt: new Date() },
    });
    res.json(authUserSchema.parse(serializeUser(await loadUserWithSubscription(user.id))));
  } catch (e) {
    next(e);
  }
});

app.post('/subscription/start-trial', async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const user = await requireCurrentUser(req);

    if (!user.onboardingCompleted) {
      throw new HttpError(400, 'Complete onboarding before starting your trial.');
    }

    if (!user.subscription) {
      const now = new Date();
      await prisma.subscription.create({
        data: {
          userId: user.id,
          status: 'trialing',
          startedAt: now,
          trialEndsAt: addDays(now, FREE_TRIAL_DAYS),
        },
      });

      res.json(startTrialResponseSchema.parse(serializeUser(await loadUserWithSubscription(user.id))));
      return;
    }

    if (user.subscription.status === 'trialing') {
      res.json(startTrialResponseSchema.parse(serializeUser(user)));
      return;
    }

    if (user.subscription.status === 'active') {
      res.json(startTrialResponseSchema.parse(serializeUser(user)));
      return;
    }

    throw new HttpError(409, 'Your free trial has already ended. Please choose a plan to continue.');
  } catch (e) {
    next(e);
  }
});

app.post('/subscription/activate-one-day', async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const user = await requireCurrentUser(req);

    if (!user.onboardingCompleted) {
      throw new HttpError(400, 'Complete onboarding before activating access.');
    }

    const now = new Date();
    const trialEndsAt = addDays(now, FREE_TRIAL_DAYS);

    await prisma.subscription.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        status: 'trialing',
        startedAt: now,
        trialEndsAt,
      },
      // `startedAt` is deliberately absent. It is the anchor the whole
      // journey counts from — calibration, "Day N · Week N", the summary's
      // coverage window — so a re-activation must extend access without
      // rewinding the clock. Writing `now` here sent everyone back to day 1
      // every time their access lapsed and they tapped the button again.
      update: {
        status: 'trialing',
        trialEndsAt,
      },
    });

    res.json(
      activateOneDaySubscriptionResponseSchema.parse(
        serializeUser(await loadUserWithSubscription(user.id)),
      ),
    );
  } catch (e) {
    next(e);
  }
});

app.post('/auth/logout', async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const sessionToken = getSessionToken(req);
    let userId: string | null = null;

    if (sessionToken) {
      const session = await prisma.session.findUnique({
        where: { tokenHash: sha256(sessionToken) },
        select: { userId: true },
      });
      userId = session?.userId ?? null;

      await endLoginSessions({ liveSession: { is: { tokenHash: sha256(sessionToken) } } }, 'logout');
      await prisma.session.deleteMany({
        where: { tokenHash: sha256(sessionToken) },
      });
    }

    if (userId) {
      const parsed = unregisterFcmBodySchema.safeParse(req.body);
      if (parsed.success) {
        const { fcmToken, deviceId } = parsed.data;
        if (fcmToken) {
          await prisma.fcmToken.updateMany({
            where: { userId, token: fcmToken },
            data: { status: 'INACTIVE' },
          });
        } else if (deviceId) {
          await prisma.fcmToken.updateMany({
            where: { userId, deviceId },
            data: { status: 'INACTIVE' },
          });
        }
        // On web push `fcmToken` carries the subscription endpoint, which matches no FcmToken row:
        // without this a signed-out phone went on receiving her notifications.
        const pushMatch = [
          ...(fcmToken ? [{ endpoint: fcmToken }] : []),
          ...(deviceId ? [{ deviceId }] : []),
        ];
        if (pushMatch.length > 0) {
          await prisma.webPushSubscription.deleteMany({ where: { userId, OR: pushMatch } });
        }
      }
    }

    clearSessionCookie(res);
    res.json(logoutResponseSchema.parse({ ok: true }));
  } catch (e) {
    next(e);
  }
});

/** How many ended sign-ins "Devices and sign-ins" shows below the active ones. */
const LOGIN_HISTORY_LIMIT = 20;

/**
 * Her devices: every sign-in still active, then the most recent ended ones. A sign-in from before
 * login history existed has no row and is not listed — it ends on its own within the session TTL.
 */
app.get('/auth/sessions', async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const user = await requireCurrentUser(req);
    const currentHash = sha256(getSessionToken(req) ?? '');

    const select = {
      id: true,
      deviceType: true,
      os: true,
      osVersion: true,
      browser: true,
      appPlatform: true,
      ipAddress: true,
      startedAt: true,
      lastSeenAt: true,
      endedAt: true,
      endReason: true,
      liveSession: { select: { tokenHash: true } },
    } as const;

    const [active, ended] = await Promise.all([
      prisma.loginSession.findMany({
        where: { userId: user.id, endedAt: null, liveSession: { isNot: null } },
        select,
        orderBy: { lastSeenAt: 'desc' },
      }),
      prisma.loginSession.findMany({
        where: { userId: user.id, endedAt: { not: null } },
        select,
        orderBy: { endedAt: 'desc' },
        take: LOGIN_HISTORY_LIMIT,
      }),
    ]);

    res.json(
      loginSessionsResponseSchema.parse({
        sessions: [...active, ...ended].map(({ liveSession, ...row }) => ({
          ...row,
          current: liveSession?.tokenHash === currentHash,
          active: row.endedAt === null && liveSession !== null,
          startedAt: row.startedAt.toISOString(),
          lastSeenAt: row.lastSeenAt.toISOString(),
          endedAt: row.endedAt?.toISOString() ?? null,
        })),
      }),
    );
  } catch (e) {
    next(e);
  }
});

/**
 * Signs one of her other devices out. The device she is holding signs out through /auth/logout,
 * which also unregisters its push token; ending it here would leave that token live.
 */
app.delete('/auth/sessions/:id', async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    const user = await requireCurrentUser(req);
    const currentHash = sha256(getSessionToken(req) ?? '');

    const target = await prisma.loginSession.findFirst({
      where: { id: req.params.id, userId: user.id },
      select: { id: true, liveSession: { select: { id: true, tokenHash: true } } },
    });

    if (!target) {
      throw new HttpError(404, 'Sign-in not found.');
    }

    if (target.liveSession?.tokenHash === currentHash) {
      throw new HttpError(400, 'Use sign out to end the session on this device.');
    }

    if (target.liveSession) {
      await prisma.$transaction([
        endLoginSessions({ id: target.id }, 'revoked_by_user'),
        prisma.session.delete({ where: { id: target.liveSession.id } }),
      ]);
      req.log.info({ loginSessionId: target.id }, 'Sign-in ended from another device');
    }

    res.status(204).end();
  } catch (e) {
    next(e);
  }
});

app.post('/register-fcm', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const parsed = registerFcmBodySchema.parse(req.body);

    await prisma.fcmToken.upsert({
      where: { token: parsed.fcmToken },
      create: {
        userId: user.id,
        token: parsed.fcmToken,
        platform: parsed.platform,
        status: 'ACTIVE',
        deviceId: parsed.deviceId ?? null,
      },
      update: {
        userId: user.id,
        platform: parsed.platform,
        status: 'ACTIVE',
        deviceId: parsed.deviceId ?? null,
      },
    });

    res.json(registerFcmResponseSchema.parse({ ok: true }));
  } catch (e) {
    next(e);
  }
});

app.post('/unregister-fcm', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const parsed = unregisterFcmBodySchema.parse(req.body);

    if (!parsed.fcmToken && !parsed.deviceId) {
      throw new HttpError(400, 'Provide fcmToken or deviceId.');
    }

    await prisma.fcmToken.updateMany({
      where: {
        userId: user.id,
        ...(parsed.fcmToken ? { token: parsed.fcmToken } : {}),
        ...(parsed.deviceId ? { deviceId: parsed.deviceId } : {}),
      },
      data: { status: 'INACTIVE' },
    });

    res.json(unregisterFcmResponseSchema.parse({ ok: true }));
  } catch (e) {
    next(e);
  }
});

/**
 * Which push transport to use, and the key to subscribe with.
 *
 * Public and unauthenticated on purpose: a browser needs this before it has done anything, and it
 * reveals nothing — the VAPID public key is meant for clients, and the provider name is not a
 * secret. Served by the API rather than compiled into the apps so the transport can be switched
 * without releasing them.
 */
app.get('/push/config', (_req, res) => {
  res.json(pushConfigResponseSchema.parse(clientPushConfig()));
});

app.post('/push/web/register', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const parsed = registerWebPushBodySchema.parse(req.body);
    const { endpoint, keys } = parsed.subscription;

    // Keyed by endpoint: a browser that re-subscribes gets the same row, and a device that has
    // moved to another account is reassigned rather than duplicated.
    await prisma.webPushSubscription.upsert({
      where: { endpoint },
      create: {
        userId: user.id,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        platform: parsed.platform,
        status: 'ACTIVE',
        deviceId: parsed.deviceId ?? null,
      },
      update: {
        userId: user.id,
        p256dh: keys.p256dh,
        auth: keys.auth,
        platform: parsed.platform,
        status: 'ACTIVE',
        deviceId: parsed.deviceId ?? null,
      },
    });

    res.json(registerWebPushResponseSchema.parse({ ok: true }));
  } catch (e) {
    next(e);
  }
});

app.post('/push/web/unregister', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const parsed = unregisterWebPushBodySchema.parse(req.body);

    if (!parsed.endpoint && !parsed.deviceId) {
      throw new HttpError(400, 'Provide endpoint or deviceId.');
    }

    // Deleted rather than deactivated: unlike an FCM token, a browser subscription that has been
    // unsubscribed can never be revived, and keeping it would only mean sending to a dead endpoint.
    await prisma.webPushSubscription.deleteMany({
      where: {
        userId: user.id,
        ...(parsed.endpoint ? { endpoint: parsed.endpoint } : {}),
        ...(parsed.deviceId ? { deviceId: parsed.deviceId } : {}),
      },
    });

    res.json(unregisterWebPushResponseSchema.parse({ ok: true }));
  } catch (e) {
    next(e);
  }
});

app.post('/doctor/push/web/register', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);
    const parsed = registerWebPushBodySchema.parse(req.body);
    const { endpoint, keys } = parsed.subscription;

    await prisma.specialistWebPushSubscription.upsert({
      where: { endpoint },
      create: {
        specialistId: identity.specialistRowId,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        platform: parsed.platform,
        status: 'ACTIVE',
        deviceId: parsed.deviceId ?? null,
      },
      update: {
        specialistId: identity.specialistRowId,
        p256dh: keys.p256dh,
        auth: keys.auth,
        platform: parsed.platform,
        status: 'ACTIVE',
        deviceId: parsed.deviceId ?? null,
      },
    });

    res.json(registerWebPushResponseSchema.parse({ ok: true }));
  } catch (e) {
    next(e);
  }
});

app.post('/doctor/push/web/unregister', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);
    const parsed = unregisterWebPushBodySchema.parse(req.body);

    if (!parsed.endpoint && !parsed.deviceId) {
      throw new HttpError(400, 'Provide endpoint or deviceId.');
    }

    await prisma.specialistWebPushSubscription.deleteMany({
      where: {
        specialistId: identity.specialistRowId,
        ...(parsed.endpoint ? { endpoint: parsed.endpoint } : {}),
        ...(parsed.deviceId ? { deviceId: parsed.deviceId } : {}),
      },
    });

    res.json(unregisterWebPushResponseSchema.parse({ ok: true }));
  } catch (e) {
    next(e);
  }
});


/**
 * The Declarative Web Push spike.
 *
 * Sends one declarative push to whoever is named, so the one question the documentation does not
 * answer can be settled on a real device: when the app is already open in the background, does
 * Safari navigate it to `navigate`, or does it only bring it forward as it does today?
 *
 * Guarded by the broadcast secret, like the other manual push tools. Temporary — delete it once the
 * answer is known and the behaviour is either adopted or abandoned.
 */
app.post('/push/declarative-test', async (req, res, next) => {
  try {
    requireBroadcastSecret(req);

    const body = z
      .object({
        userId: z.string().trim().min(1).optional(),
        familyMemberId: z.string().trim().min(1).optional(),
        navigate: z.string().trim().url(),
        title: z.string().trim().min(1).default('Declarative push test'),
        body: z.string().trim().min(1).default('Tap me with the app open in the background.'),
      })
      .parse(req.body);

    if (!body.userId && !body.familyMemberId) {
      throw new HttpError(400, 'Provide userId or familyMemberId.');
    }

    const select = { id: true, endpoint: true, p256dh: true, auth: true, deviceId: true } as const;
    const subscriptions = body.userId
      ? await prisma.webPushSubscription.findMany({
          where: { userId: body.userId, status: 'ACTIVE' },
          select,
        })
      : await prisma.familyWebPushSubscription.findMany({
          where: { familyMemberId: body.familyMemberId!, status: 'ACTIVE' },
          select,
        });

    const result = await sendDeclarativeWebPush(
      subscriptions,
      { title: body.title, body: body.body },
      body.navigate,
    );

    res.json({
      ok: true,
      subscriptions: subscriptions.length,
      successCount: result.successCount,
      failureCount: result.failureCount,
    });
  } catch (e) {
    next(e);
  }
});

app.get('/push/hello-world', async (req, res, next) => {
  try {
    requireBroadcastSecret(req);

    const rows: Array<{ token: string }> = await prisma.fcmToken.findMany({
      where: { status: 'ACTIVE' },
      select: { token: true },
    });
    const tokens: string[] = [...new Set(rows.map((row) => row.token))];

    const title = 'Anuva';
    const body = 'Hello world';
    const { successCount, failureCount } = await sendPushToAllTokens(tokens, { title, body }, { url: '/home' });

    res.json(
      pushBroadcastResponseSchema.parse({
        ok: true,
        title,
        body,
        targeted: tokens.length,
        successCount,
        failureCount,
      }),
    );
  } catch (e) {
    if (e instanceof Error && e.message.includes('FIREBASE_SERVICE_ACCOUNT')) {
      next(new HttpError(503, e.message));
      return;
    }
    next(e);
  }
});

/**
 * Sends one Web Push notification to every active subscriber, for manual announcements.
 *
 * Guarded by the broadcast secret, like the other manual push tools:
 *   curl -X POST "$API/push/web/broadcast?secret=$PUSH_BROADCAST_SECRET" \
 *     -H 'Content-Type: application/json' -d '{"title":"Anuva","body":"Hello"}'
 *
 * `audience` picks the subscription tables: patients by default, or `family`, `doctors`, `all`.
 * A device subscribed in more than one table is sent to once.
 */
app.post('/push/web/broadcast', async (req, res, next) => {
  try {
    requireBroadcastSecret(req);

    const body = z
      .object({
        title: z.string().trim().min(1).max(120).default('Anuva'),
        body: z.string().trim().min(1).max(500),
        url: z.string().trim().min(1).default('/home'),
        audience: z.enum(['users', 'family', 'doctors', 'all']).default('users'),
      })
      .parse(req.body ?? {});

    if (!vapidKeys()) {
      throw new HttpError(503, 'VAPID keys are not configured.');
    }

    const select = { id: true, endpoint: true, p256dh: true, auth: true } as const;
    const where = { status: 'ACTIVE' } as const;
    const includes = (kind: 'users' | 'family' | 'doctors') =>
      body.audience === 'all' || body.audience === kind;

    const [users, family, doctors] = await Promise.all([
      includes('users') ? prisma.webPushSubscription.findMany({ where, select }) : [],
      includes('family') ? prisma.familyWebPushSubscription.findMany({ where, select }) : [],
      includes('doctors') ? prisma.specialistWebPushSubscription.findMany({ where, select }) : [],
    ]);

    const byEndpoint = new Map<string, StoredSubscription>();
    for (const row of [...users, ...family, ...doctors]) byEndpoint.set(row.endpoint, row);
    const subscriptions = [...byEndpoint.values()];

    // Batched so a large list does not open thousands of connections to the push services at once.
    const BATCH = 100;
    let successCount = 0;
    let failureCount = 0;
    const goneEndpoints: string[] = [];
    for (let i = 0; i < subscriptions.length; i += BATCH) {
      const result = await sendWebPush(
        subscriptions.slice(i, i + BATCH),
        { title: body.title, body: body.body },
        { url: body.url },
      );
      successCount += result.successCount;
      failureCount += result.failureCount;
      goneEndpoints.push(...result.goneEndpoints);
    }

    if (goneEndpoints.length > 0) {
      const gone = { endpoint: { in: goneEndpoints } };
      await Promise.all([
        prisma.webPushSubscription.deleteMany({ where: gone }),
        prisma.familyWebPushSubscription.deleteMany({ where: gone }),
        prisma.specialistWebPushSubscription.deleteMany({ where: gone }),
      ]).catch((error) => req.log.warn({ err: error }, 'Could not drop expired subscriptions'));
    }

    req.log.info(
      { audience: body.audience, targeted: subscriptions.length, successCount, failureCount },
      'Web push broadcast sent',
    );

    res.json(
      pushBroadcastResponseSchema.parse({
        ok: true,
        title: body.title,
        body: body.body,
        targeted: subscriptions.length,
        successCount,
        failureCount,
      }),
    );
  } catch (e) {
    next(e);
  }
});

// ─────────────────────────────────────────────
// Nudge engine
// ─────────────────────────────────────────────

// What the client should surface right now (current slot's card bundle).
app.get('/nudge/today', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const now = new Date();
    const requestedSlot =
      req.query.slot === undefined ? undefined : nudgeSlotSchema.parse(req.query.slot);
    const slot = requestedSlot ?? currentSlot(now);
    const dispatch = await buildDispatch(user.id, slot, now, { purpose: 'render' });

    const todayState = await prisma.nudgeDailyState.findUnique({
      where: { userId_date: { userId: user.id, date: dayKey(now) } },
    });
    const budgetRemaining = Math.max(0, 3 - (todayState?.nudgeCount ?? 0));

    res.json(
      nudgeTodayResponseSchema.parse({
        slot: dispatch.cards.length ? slot : null,
        bundleTitle: dispatch.cards.length ? dispatch.bundleTitle : null,
        budgetRemaining,
        cards: dispatch.cards,
      }),
    );
  } catch (e) {
    next(e);
  }
});

// Store an answer to a nudge card and return ANU's tone reply.
app.post('/nudge/respond', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { nudgeId, answer, loggedAt } = submitNudgeResponseBodySchema.parse(req.body);
    const now = new Date();
    const when = trackingTime(loggedAt, now);
    if (!when) throw new HttpError(400, TRACKING_DAY_TEXT.trackingDayOutOfRange);
    const result = await storeResponse(user.id, nudgeId, answer, when, now);
    res.status(201).json(
      nudgeRespondResponseSchema.parse({
        ok: true,
        toneTemplateId: result.toneTemplateId,
        message: result.message,
        distressFlag: result.distressFlag,
      }),
    );
  } catch (e) {
    next(e);
  }
});

// Public self-test of the MVP nudge decision logic. No auth, no DB.
app.get('/nudge/selftest', (_req, res) => {
  const report = runNudgeSelfTest();
  res.status(report.ok ? 200 : 500).json(report);
});

// Unified daily tracker sheet — powers the /track Today view. Includes answers
// already captured via nudges so /track shows them without re-asking.
app.get('/nudge/day', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    // `?day=yesterday` is the one day back she may still fill in (see trackingDay.ts).
    const day = new Date();
    if (req.query.day === 'yesterday') day.setDate(day.getDate() - 1);
    const sheet = await getDaySheet(user.id, day);
    res.json(nudgeDayResponseSchema.parse(sheet));
  } catch (e) {
    next(e);
  }
});

// Governor state for the current day (debug/admin).
app.get('/nudge/state', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const startOfToday = startOfDay(new Date());
    const state = await prisma.nudgeDailyState.findUnique({
      where: { userId_date: { userId: user.id, date: dayKey(startOfToday) } },
    });
    res.json(
      nudgeStateResponseSchema.parse({
        date: startOfToday.toISOString().split('T')[0],
        nudgeCount: state?.nudgeCount ?? 0,
        morningAnchorResponded: state?.morningAnchorResponded ?? false,
        afternoonResponded: state?.afternoonResponded ?? false,
        distressFlag: state?.distressFlag ?? false,
        lastEngagedAt: state?.lastEngagedAt ? state.lastEngagedAt.toISOString() : null,
      }),
    );
  } catch (e) {
    next(e);
  }
});

// Manual slot dispatch for testing (guarded by the broadcast secret).
app.post('/nudge/dispatch', async (req, res, next) => {
  try {
    requireBroadcastSecret(req);
    const slot = nudgeSlotSchema.parse(req.query.slot);
    const result = await dispatchSlot(slot);
    res.json({ ok: true, slot, ...result });
  } catch (e) {
    if (e instanceof Error && e.message.includes('FIREBASE_SERVICE_ACCOUNT')) {
      next(new HttpError(503, e.message));
      return;
    }
    next(e);
  }
});

// Send one user a slot's nudge now, even if she has already had today's three (guarded by the
// broadcast secret). `user` is her id, email or phone. Trackers she has logged today are still left
// out, so if she has logged them all there is nothing to send. See scripts/send-nudge.sh, or run
// dist/nudge/sendToUser.js inside the container to do the same without the secret.
app.post('/nudge/dispatch/user', async (req, res, next) => {
  try {
    requireBroadcastSecret(req);
    const slot = nudgeSlotSchema.parse(req.query.slot ?? 'morning');
    const who = typeof req.query.user === 'string' ? req.query.user.trim() : '';
    if (!who) throw new HttpError(400, 'Pass ?user= with her id, email or phone.');

    const lookup = await findNudgeUser(who);
    if (!lookup.found) throw new HttpError(404, 'No such user.');
    if (!lookup.reachable) throw new HttpError(409, 'She has no device registered for notifications.');

    const result = await dispatchSlotToUser(lookup.user, slot, new Date(), { ignoreDailyCap: true });
    res.json({ ok: true, slot, userId: lookup.user.id, ...result });
  } catch (e) {
    next(e);
  }
});

// ─────────────────────────────────────────────
// ANU chat
// ─────────────────────────────────────────────

// Ask ANU a question. Red-flag messages are answered from clinician-authored
// safety text without the model being called at all.
app.post('/anu/chat', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    if (!isAnuChatConfigured()) {
      throw new HttpError(503, 'ANU chat is not configured.');
    }
    const { message } = anuChatBodySchema.parse(req.body);
    const result = await anuAnswer(user.id, message, user.name);
    res.json(anuChatResponseSchema.parse(result));
  } catch (e) {
    next(e);
  }
});

// Past exchanges, oldest first, so the client can render the thread as-is.
app.get('/anu/chat', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const turns = await prisma.anuChatTurn.findMany({
      // v3 keeps its own thread at /anu/v3/chat.
      where: { userId: user.id, mode: { not: V3_MODE } },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        userMessage: true,
        reply: true,
        suggestions: true,
        source: true,
        familyAlerted: true,
        createdAt: true,
      },
    });

    res.json(
      anuChatHistoryResponseSchema.parse({
        turns: turns.reverse().map((turn) => ({
          id: turn.id,
          userMessage: turn.userMessage,
          reply: turn.reply,
          suggestions: turn.suggestions,
          source: turn.source,
          familyAlerted: turn.familyAlerted,
          createdAt: turn.createdAt.toISOString(),
        })),
      }),
    );
  } catch (e) {
    next(e);
  }
});

// ANU v3 — a separate engine with its own thread (see anu/v3/engine.ts). The
// chat screen switches between this and /anu/chat; neither sees the other's turns.
app.post('/anu/v3/chat', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    if (!isAnuChatConfigured()) {
      throw new HttpError(503, 'ANU chat is not configured.');
    }
    const { message } = anuChatBodySchema.parse(req.body);
    const result = await anuV3Answer(user.id, message, user.name);
    res.json(anuChatV3ResponseSchema.parse(result));
  } catch (e) {
    next(e);
  }
});

// The doctors and free times the in-chat booking card offers. Read when the card
// opens rather than carried on the reply, so a reloaded thread never shows a
// time that has gone since.
app.get('/anu/v3/booking-options', async (req, res, next) => {
  try {
    setNoStoreHeaders(res);
    await requireCurrentUser(req);
    const { doctors } = await loadAnuV3BookingCatalog();
    res.json(anuV3BookingOptionsResponseSchema.parse({ doctors }));
  } catch (e) {
    next(e);
  }
});

// After she books a time in the v3 booking card (through /consultations/book,
// like the booking screen), ANU writes the confirmation.
// The booking is read back from the database, never taken from the client.
app.post('/anu/v3/chat/booking', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    if (!isAnuChatConfigured()) {
      throw new HttpError(503, 'ANU chat is not configured.');
    }
    const { consultationId, turnId } = anuChatV3BookingBodySchema.parse(req.body);
    const result = await anuV3ConfirmBooking(user.id, consultationId, turnId, user.name);
    if (!result) {
      throw new HttpError(404, 'Booking not found.');
    }
    res.json(anuChatV3ResponseSchema.parse(result));
  } catch (e) {
    next(e);
  }
});

// She tapped "Not now" on the summary offer under a booking confirmation.
app.post('/anu/v3/chat/summary-offer/decline', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { turnId } = anuChatV3SummaryOfferBodySchema.parse(req.body);
    if (!(await anuV3DeclineSummaryOffer(user.id, turnId))) {
      throw new HttpError(404, 'Turn not found.');
    }
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

app.get('/anu/v3/chat', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    res.json(anuChatV3HistoryResponseSchema.parse({ turns: await anuV3History(user.id) }));
  } catch (e) {
    next(e);
  }
});

app.get('/anu/cache-stats', (_req, res) => {
  res.json(cacheStats());
});

// ─────────────────────────────────────────────
// Cycle tracking
// ─────────────────────────────────────────────

async function cycleStatePayload(userId: string, now = new Date()) {
  const { settings, periods, flows } = await getCycleData(userId);
  const serializedPeriods = periods.map(serializePeriodLog);
  const state = buildCycleStateResponse(serializedPeriods, settings, now);
  const flowLogs = flows.map(serializePeriodFlowLog);

  const answered = flowLogs.map((f) => f.date);

  return cycleStateResponseSchema.parse({
    settings: settings
      ? { cycleLength: settings.cycleLength, periodLength: settings.periodLength }
      : null,
    ...state,
    recentPeriods: serializedPeriods,
    editablePeriodId: resolveEditablePeriodId(serializedPeriods),
    flowLogs,
    pendingFlowDates: pendingFlowDates(
      promptableBleedingDays(serializedPeriods, state.effectivePeriodLength, answered, now),
      answered,
      now,
    ),
  });
}

app.get('/cycle', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    res.json(await cycleStatePayload(user.id));
  } catch (e) {
    next(e);
  }
});

app.post('/cycle/setup', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { lastPeriodStart, startTimeOfDay, cycleLength, periodLength } = cycleSetupBodySchema.parse(req.body);

    await prisma.$transaction([
      prisma.cycleSettings.upsert({
        where: { userId: user.id },
        create: { userId: user.id, cycleLength, periodLength },
        update: { cycleLength, periodLength },
      }),
      prisma.periodLog.upsert({
        where: { userId_startDate: { userId: user.id, startDate: new Date(lastPeriodStart) } },
        create: {
          userId: user.id,
          startDate: new Date(lastPeriodStart),
          endDate: new Date(assumedEndDate(lastPeriodStart, periodLength)),
          endDateSource: 'inferred',
          startTimeOfDay: startTimeOfDay ?? null,
        },
        // Setting up again on a day she once removed brings that record back
        // rather than leaving a tombstone holding the date.
        update: { deletedAt: null, ...(startTimeOfDay ? { startTimeOfDay } : {}) },
      }),
    ]);

    res.status(201).json(await cycleStatePayload(user.id));
  } catch (e) {
    next(e);
  }
});

app.put('/cycle/settings', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { cycleLength, periodLength } = cycleSettingsBodySchema.parse(req.body);
    await prisma.cycleSettings.upsert({
      where: { userId: user.id },
      create: { userId: user.id, cycleLength, periodLength },
      update: { cycleLength, periodLength },
    });
    res.json({ cycleLength, periodLength });
  } catch (e) {
    next(e);
  }
});

/**
 * The period immediately before `startDate`, ignoring `excludeId`.
 *
 * Used for the one boundary every write has to respect: a period may not begin
 * on or before the day the previous one ended.
 */
function previousPeriodOf(
  periods: { id: string; startDate: string; endDate: string | null; endDateSource?: string }[],
  startDate: string,
  excludeId?: string,
) {
  return periods
    .filter((p) => p.id !== excludeId && p.startDate < startDate)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
}

/** Where a period effectively ends: the day she gave us, or the day we assume. */
function effectiveEndOf(
  period: { startDate: string; endDate: string | null },
  effectivePeriodLength: number,
): string {
  return period.endDate ?? assumedEndDate(period.startDate, effectivePeriodLength);
}

/**
 * Re-file this period's flow answers after its dates change.
 *
 * Answers are statements about particular days — "the 6th was heavy" stays true
 * whatever the period's boundaries turn out to be — so they are never moved and
 * never deleted. They are only re-filed: days now inside the period belong to
 * it, days now outside are detached and kept. Widen the period again and they
 * come back on their own.
 */
async function refileFlowLogs(
  userId: string,
  period: { id: string; startDate: string; endDate: string | null },
  effectivePeriodLength: number,
): Promise<void> {
  const from = period.startDate;
  const to = effectiveEndOf(period, effectivePeriodLength);

  await prisma.$transaction([
    // Detach anything of ours that no longer falls inside the period.
    prisma.periodFlowLog.updateMany({
      where: {
        userId,
        periodLogId: period.id,
        OR: [{ date: { lt: dayKey(new Date(`${from}T00:00:00`)) } }, { date: { gt: dayKey(new Date(`${to}T00:00:00`)) } }],
      },
      data: { periodLogId: null },
    }),
    // Adopt anything unowned that now does.
    prisma.periodFlowLog.updateMany({
      where: {
        userId,
        periodLogId: null,
        date: {
          gte: dayKey(new Date(`${from}T00:00:00`)),
          lte: dayKey(new Date(`${to}T00:00:00`)),
        },
      },
      data: { periodLogId: period.id },
    }),
  ]);
}

/**
 * Log the day a period started.
 *
 * Two things happen together. The new period is recorded, and the previous one is
 * sealed: if she never closed it, we write down the end we assume from her usual
 * period length and mark it inferred, so her history stops being a live
 * calculation and cannot shift under her when a setting changes later.
 */
app.post('/cycle/period', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { startDate, startTimeOfDay } = logPeriodBodySchema.parse(req.body);
    const now = new Date();

    // A start date in the future would poison every prediction downstream.
    // One day of slack absorbs the client being ahead of the server's timezone.
    const maxStart = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0]!;
    if (startDate > maxStart) {
      throw new HttpError(400, 'Period start date cannot be in the future.');
    }

    const { settings, periods } = await getCycleData(user.id);
    const serializedPeriods = periods.map(serializePeriodLog);
    const { effectivePeriodLength } = buildCycleStateResponse(serializedPeriods, settings, now);

    const previous = previousPeriodOf(serializedPeriods, startDate);
    if (previous) {
      const previousEnd = effectiveEndOf(previous, effectivePeriodLength);
      // A period cannot begin inside one she has already recorded. Without this
      // an ongoing period could be logged a second time and become the anchor
      // for every date the app shows her.
      if (startDate <= previousEnd) {
        throw new HttpError(409, `That day falls inside your period starting ${previous.startDate}. Change that period's dates instead.`, { key: 'errors.dayInsidePeriod', vars: { date: previous.startDate } });
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      // Her own end date always stands. A prediction that would run into the new
      // period is pulled back to the day before it.
      const previousNeedsSealing =
        previous != null &&
        previous.endDateSource !== 'user' &&
        (previous.endDate == null || previous.endDate >= startDate);
      if (previous && previousNeedsSealing) {
        await tx.periodLog.update({
          where: { id: previous.id },
          data: {
            endDate: new Date(
              assumedEndDate(
                previous.startDate,
                effectivePeriodLength,
                addDaysISO(startDate, -1),
              ),
            ),
            endDateSource: 'inferred',
          },
        });
      }
      // Every period carries an end from the moment it is logged: ours until she
      // closes it herself. Without one it would go on claiming every day that
      // followed, and the calendar would keep offering to end a period she
      // finished cycles ago.
      const predictedEnd = new Date(assumedEndDate(startDate, effectivePeriodLength));
      // Re-logging a day she previously removed brings that record back rather
      // than colliding with the tombstone still holding the date.
      return tx.periodLog.upsert({
        where: { userId_startDate: { userId: user.id, startDate: new Date(startDate) } },
        create: {
          userId: user.id,
          startDate: new Date(startDate),
          endDate: predictedEnd,
          endDateSource: 'inferred',
          startTimeOfDay: startTimeOfDay ?? null,
        },
        update: { deletedAt: null, ...(startTimeOfDay ? { startTimeOfDay } : {}) },
      });
    });

    if (previous && previous.endDateSource !== 'user') {
      await refileFlowLogs(
        user.id,
        {
          id: previous.id,
          startDate: previous.startDate,
          endDate: assumedEndDate(previous.startDate, effectivePeriodLength, addDaysISO(startDate, -1)),
        },
        effectivePeriodLength,
      );
    }
    req.log.info({ periodId: created.id, startDate, startTimeOfDay }, 'Period logged');

    res.status(201).json(await cycleStatePayload(user.id, now));
  } catch (e) {
    next(e);
  }
});

/**
 * Correct her current period's dates.
 *
 * Only her most recent period can be corrected — everything older is a permanent
 * record. Both dates are validated as one interval rather than field by field,
 * because whether a change is legal depends on the pair.
 */
app.patch('/cycle/period/:id', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { id } = req.params;
    const { startDate, endDate, startTimeOfDay } = updatePeriodBodySchema.parse(req.body);
    const now = new Date();
    const todayStr = todayDateOnly(now);

    const { settings, periods } = await getCycleData(user.id);
    const serializedPeriods = periods.map(serializePeriodLog);
    const existing = serializedPeriods.find((p) => p.id === id);
    if (!existing) throw new HttpError(404, 'Period log not found.');

    if (resolveEditablePeriodId(serializedPeriods) !== id) {
      throw new HttpError(409, 'Only your most recent period can be changed.');
    }

    const nextStart = startDate ?? existing.startDate;

    if (nextStart > todayStr) {
      throw new HttpError(400, 'Period start date cannot be in the future.');
    }

    const { effectivePeriodLength: currentPeriodLength } = buildCycleStateResponse(
      serializedPeriods,
      settings,
      now,
    );

    /*
     * An end date she gave us is a fact and stays where she put it: moving a
     * start means "it began earlier than I said", not "it ran longer".
     *
     * A predicted end is not a fact — it is derived from the start — so moving
     * the start moves it too. Holding it still would stretch the period instead
     * of relocating it, and a prediction reaching past today would fail the
     * future-date check below on our own data rather than on anything she did.
     */
    const endIsHers = existing.endDateSource === 'user';
    const nextEnd = endDate ?? (endIsHers ? existing.endDate : assumedEndDate(nextStart, currentPeriodLength));
    const endIsConfirmed = endDate != null || endIsHers;

    if (nextEnd != null) {
      // Only a date she chose has to be in the past; a prediction is allowed to
      // reach into the days ahead, which is what makes it a prediction.
      if (endIsConfirmed && nextEnd > todayStr) {
        throw new HttpError(400, 'Period end date cannot be in the future.');
      }
      if (nextEnd < nextStart) {
        throw new HttpError(400, 'Period end date cannot be before its start date.');
      }
      const span = diffDaysISO(nextStart, nextEnd) + 1;
      if (span > PERIOD_LENGTH_MAX) {
        throw new HttpError(400, `A period cannot run longer than ${PERIOD_LENGTH_MAX} days.`, {
          key: 'errors.periodTooLong',
          vars: { count: PERIOD_LENGTH_MAX },
        });
      }
      if (span < PERIOD_LENGTH_MIN) {
        throw new HttpError(400, 'A period must cover at least one day.');
      }
    }

    const effectivePeriodLength = currentPeriodLength;
    const previous = previousPeriodOf(serializedPeriods, nextStart, id);
    if (previous && nextStart <= effectiveEndOf(previous, effectivePeriodLength)) {
      throw new HttpError(409, `Those dates overlap your period starting ${previous.startDate}.`, { key: 'errors.datesOverlapPeriod', vars: { date: previous.startDate } });
    }
    if (serializedPeriods.some((p) => p.id !== id && p.startDate === nextStart)) {
      throw new HttpError(409, 'You already have a period recorded on that day.');
    }

    const updated = await prisma.periodLog.update({
      where: { id },
      data: {
        startDate: new Date(nextStart),
        endDate: nextEnd == null ? null : new Date(nextEnd),
        // Any date she sets herself is hers, not an assumption of ours.
        endDateSource: endIsConfirmed ? 'user' : 'inferred',
        // A new start day gets her new answer; the old one was about another day.
        ...(startTimeOfDay
          ? { startTimeOfDay }
          : nextStart !== existing.startDate
            ? { startTimeOfDay: null }
            : {}),
      },
    });

    await refileFlowLogs(
      user.id,
      { id: updated.id, startDate: nextStart, endDate: nextEnd },
      effectivePeriodLength,
    );
    req.log.info({ periodId: id, startDate: nextStart, endDate: nextEnd }, 'Period corrected');

    res.json(await cycleStatePayload(user.id, now));
  } catch (e) {
    next(e);
  }
});

/**
 * Remove her most recent period.
 *
 * Marked, never erased: an accidental confirm is undoable and her flow answers
 * ride along under the tombstone. Removing repeatedly walks backwards through
 * her history, which is how a mistake noticed several cycles late stays
 * reachable without making older periods editable.
 */
app.delete('/cycle/period/:id', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { id } = req.params;
    const { periods } = await getCycleData(user.id);
    const serializedPeriods = periods.map(serializePeriodLog);

    const existing = serializedPeriods.find((p) => p.id === id);
    if (!existing) throw new HttpError(404, 'Period log not found.');
    if (resolveEditablePeriodId(serializedPeriods) !== id) {
      throw new HttpError(409, 'Only your most recent period can be removed.');
    }

    await prisma.periodLog.update({ where: { id }, data: { deletedAt: new Date() } });
    req.log.info({ periodId: id }, 'Period removed');

    res.json(await cycleStatePayload(user.id));
  } catch (e) {
    next(e);
  }
});

/** Undo a removal — what the undo affordance on the confirmation calls. */
app.post('/cycle/period/:id/restore', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { id } = req.params;
    const now = new Date();

    const removed = await prisma.periodLog.findUnique({ where: { id } });
    if (!removed || removed.userId !== user.id || removed.deletedAt == null) {
      throw new HttpError(404, 'No removed period to restore.');
    }

    const { settings, periods } = await getCycleData(user.id);
    const serializedPeriods = periods.map(serializePeriodLog);
    const { effectivePeriodLength } = buildCycleStateResponse(serializedPeriods, settings, now);
    const restored = serializePeriodLog(removed);

    // Anything logged since the removal may now sit where this period was.
    const previous = previousPeriodOf(serializedPeriods, restored.startDate, id);
    const clashesBefore =
      previous != null && restored.startDate <= effectiveEndOf(previous, effectivePeriodLength);
    const next = serializedPeriods
      .filter((p) => p.startDate > restored.startDate)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
    const clashesAfter =
      next != null && next.startDate <= effectiveEndOf(restored, effectivePeriodLength);

    if (clashesBefore || clashesAfter) {
      throw new HttpError(409, 'That period overlaps one you have logged since.');
    }

    await prisma.periodLog.update({ where: { id }, data: { deletedAt: null } });
    req.log.info({ periodId: id }, 'Period restored');

    res.json(await cycleStatePayload(user.id, now));
  } catch (e) {
    next(e);
  }
});

/**
 * Flow intensity for one bleeding day, from the in-app home prompt or a
 * correction tapped on the calendar. Not a notification — nothing here schedules
 * or sends anything; the client decides when to ask.
 */
app.post('/cycle/flow', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { date, flow, source } = logPeriodFlowBodySchema.parse(req.body);

    const now = new Date();
    const { settings, periods } = await getCycleData(user.id);
    const serializedPeriods = periods.map(serializePeriodLog);
    const { effectivePeriodLength } = buildCycleStateResponse(serializedPeriods, settings, now);

    // Flow is only meaningful on a day she actually bled, and only logged periods
    // make a day a bleeding day. Enforced here, not just in the UI, so a stale
    // client cannot write flow onto a predicted or future day.
    if (!isBleedingDay(date, serializedPeriods, effectivePeriodLength, now)) {
      throw new HttpError(400, 'Flow can only be logged for a day inside a logged period.');
    }

    // The answer is filed under the period it falls in, so a later correction to
    // that period's dates can re-file it instead of stranding it on a calendar day.
    const owner = serializedPeriods.find(
      (p) => date >= p.startDate && date <= effectiveEndOf(p, effectivePeriodLength),
    );

    await prisma.periodFlowLog.upsert({
      // `dayKey`, not local midnight: the column is `@db.Date`, and Prisma writes
      // the UTC date part — local midnight in IST lands on the previous day.
      where: { userId_date: { userId: user.id, date: dayKey(new Date(`${date}T00:00:00`)) } },
      create: {
        userId: user.id,
        date: dayKey(new Date(`${date}T00:00:00`)),
        flow,
        source,
        periodLogId: owner?.id ?? null,
      },
      update: { flow, source, loggedAt: now, periodLogId: owner?.id ?? null },
    });

    // Same engagement credit the manual /mood and /sleep logs take, so the nudge
    // governor counts her as having shown up today.
    await markTrackerEngagement(user.id, now);
    req.log.info({ date, flow, source }, 'Period flow logged');

    res.status(201).json(await cycleStatePayload(user.id, now));
  } catch (e) {
    next(e);
  }
});

// ─────────────────────────────────────────────
// Mood tracking
// ─────────────────────────────────────────────

function serializeMoodLog(m: { id: string; feeling: number | null; emotions: string[]; loggedAt: Date }) {
  return moodLogSchema.parse({
    id: m.id,
    feeling: m.feeling,
    emotions: m.emotions,
    loggedAt: m.loggedAt.toISOString(),
  });
}

app.get('/mood', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [today, recent] = await Promise.all([
      // Manual mood logs only (nudge L1-003/008 rows leave feeling null).
      prisma.moodLog.findFirst({
        where: { userId: user.id, feeling: { not: null }, loggedAt: { gte: startOfDay } },
        orderBy: { loggedAt: 'desc' },
      }),
      prisma.moodLog.findMany({
        where: { userId: user.id, feeling: { not: null } },
        orderBy: { loggedAt: 'desc' },
        take: 14,
      }),
    ]);

    res.json(
      moodStateResponseSchema.parse({
        today: today ? serializeMoodLog(today) : null,
        recent: recent.map(serializeMoodLog),
      }),
    );
  } catch (e) {
    next(e);
  }
});

app.post('/mood', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { feeling, emotions, loggedAt } = logMoodBodySchema.parse(req.body);
    const now = new Date();
    const when = trackingTime(loggedAt, now);
    if (!when) throw new HttpError(400, TRACKING_DAY_TEXT.trackingDayOutOfRange);
    const created = await prisma.moodLog.create({
      data: { userId: user.id, feeling, emotions, loggedAt: when },
    });
    await markTrackerEngagement(user.id, now, when);
    res.status(201).json(serializeMoodLog(created));
  } catch (e) {
    next(e);
  }
});

// ─────────────────────────────────────────────
// Sleep tracking
// ─────────────────────────────────────────────

function serializeSleepLog(s: {
  id: string;
  quality: number | null;
  hours: string | null;
  disruptions: string[];
  loggedAt: Date;
}) {
  return sleepLogSchema.parse({
    id: s.id,
    quality: s.quality,
    hours: s.hours,
    disruptions: s.disruptions,
    loggedAt: s.loggedAt.toISOString(),
  });
}

app.get('/sleep', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [today, recent] = await Promise.all([
      // Manual sleep logs only (nudge L1-001 rows leave quality null).
      prisma.sleepLog.findFirst({
        where: { userId: user.id, quality: { not: null }, loggedAt: { gte: startOfDay } },
        orderBy: { loggedAt: 'desc' },
      }),
      prisma.sleepLog.findMany({
        where: { userId: user.id, quality: { not: null } },
        orderBy: { loggedAt: 'desc' },
        take: 14,
      }),
    ]);

    res.json(
      sleepStateResponseSchema.parse({
        today: today ? serializeSleepLog(today) : null,
        recent: recent.map(serializeSleepLog),
      }),
    );
  } catch (e) {
    next(e);
  }
});

app.post('/sleep', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { quality, hours, disruptions, loggedAt } = logSleepBodySchema.parse(req.body);
    const now = new Date();
    const when = trackingTime(loggedAt, now);
    if (!when) throw new HttpError(400, TRACKING_DAY_TEXT.trackingDayOutOfRange);
    const created = await prisma.sleepLog.create({
      data: { userId: user.id, quality, hours, disruptions, loggedAt: when },
    });
    await markTrackerEngagement(user.id, now, when);
    res.status(201).json(serializeSleepLog(created));
  } catch (e) {
    next(e);
  }
});

// ─────────────────────────────────────────────
// Joints & Stiffness (Track > Body)
// ─────────────────────────────────────────────
//
// The one daily tracker with no nudge behind it: nothing dispatches it, and it is
// not in the nudge day sheet. The Track page is the only surface that writes it.

function serializeJointLog(j: {
  date: Date;
  severity: string;
  areas: string[];
  symptoms: string[];
  impact: string | null;
  timeOfDay: string | null;
  triggers: string[];
  score: number;
}) {
  const severity = j.severity as JointSeverity;
  return jointLogSchema.parse({
    date: j.date.toISOString().split('T')[0]!,
    severity,
    areas: j.areas,
    symptoms: j.symptoms,
    impact: j.impact,
    timeOfDay: j.timeOfDay,
    triggers: j.triggers,
    score: j.score,
    summary: JOINT_TEXT.severity[severity],
  });
}

app.get('/joints', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const today = dayKey(new Date());

    const recent = await prisma.jointLog.findMany({
      where: { userId: user.id },
      orderBy: { date: 'desc' },
      take: 14,
    });

    const todayRow = recent.find((r) => r.date.getTime() === today.getTime()) ?? null;

    res.json(
      jointStateResponseSchema.parse({
        today: todayRow ? serializeJointLog(todayRow) : null,
        recent: recent.map(serializeJointLog),
      }),
    );
  } catch (e) {
    next(e);
  }
});

app.post('/joints', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const body = logJointBodySchema.parse(req.body);

    const now = new Date();
    const todayStr = todayDateOnly(now);
    const dateStr = body.date ?? todayStr;
    // A day in the future would sit ahead of every trend that reads this table.
    if (dateStr > todayStr) {
      throw new HttpError(400, 'Joint discomfort cannot be logged for a future day.');
    }
    if (!isTrackingDate(dateStr, now)) {
      throw new HttpError(400, TRACKING_DAY_TEXT.trackingDayOutOfRange);
    }

    // "No discomfort" ends the tracker, so the follow-ups are legitimately empty
    // — and must be *stored* empty, or a corrected answer would keep yesterday's
    // areas. Any other severity has answered Q2-Q4, so a missing impact means a
    // client that skipped the flow rather than a user who had nothing to say.
    const isNone = body.severity === 'none';
    if (!isNone && body.impact === null) {
      throw new HttpError(400, 'Tell us how much it is affecting your day.');
    }

    const data = {
      severity: body.severity,
      areas: isNone ? [] : body.areas,
      symptoms: isNone ? [] : body.symptoms,
      impact: isNone ? null : body.impact,
      timeOfDay: isNone ? null : body.timeOfDay,
      triggers: isNone ? [] : body.triggers,
      score: jointDiscomfortScore(body.severity, isNone ? null : body.impact),
    };

    const date = dayKey(new Date(`${dateStr}T00:00:00`));
    const saved = await prisma.jointLog.upsert({
      where: { userId_date: { userId: user.id, date } },
      create: { userId: user.id, date, ...data },
      update: { ...data, loggedAt: now },
    });

    // Same engagement credit the other manual trackers take, on the day it is for.
    await markTrackerEngagement(user.id, now, new Date(`${dateStr}T12:00:00`));
    req.log.info(
      { date: dateStr, severity: data.severity, score: data.score },
      'Joint discomfort logged',
    );

    res.status(201).json(serializeJointLog(saved));
  } catch (e) {
    next(e);
  }
});

// ─────────────────────────────────────────────
// Quick symptom logging (multiple per day)
// ─────────────────────────────────────────────

const QUICK_SYMPTOMS: QuickSymptom[] = ['hot_flash', 'anxiety', 'chills', 'irritability'];

/** Taps per symptom on the day of `day` (today by default). */
async function getTodayQuickLogCounts(userId: string, day: Date = new Date()) {
  const startOfDay = new Date(day);
  startOfDay.setHours(0, 0, 0, 0);
  const nextDay = new Date(startOfDay);
  nextDay.setDate(nextDay.getDate() + 1);

  const grouped = await prisma.quickSymptomLog.groupBy({
    by: ['symptom'],
    where: { userId, loggedAt: { gte: startOfDay, lt: nextDay } },
    _count: { symptom: true },
  });

  const counts = { hot_flash: 0, anxiety: 0, chills: 0, irritability: 0 } as Record<
    QuickSymptom,
    number
  >;
  for (const row of grouped) {
    if ((QUICK_SYMPTOMS as string[]).includes(row.symptom)) {
      counts[row.symptom as QuickSymptom] = row._count.symptom;
    }
  }
  return counts;
}

app.get('/report', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { period, offset } = weeklyReportQuerySchema.parse(req.query);
    // Windows are calendar-aligned (Mon-Sun weeks, 1st-EOM months); the trial
    // start only clamps how far back the user can travel and how much of a
    // period counts as coverage.
    const anchor = summaryAnchor(user);
    const report = await buildSummary(user.id, anchor, period, offset, new Date(), journeyStart(user));
    res.json(weeklyReportResponseSchema.parse(report));
  } catch (e) {
    next(e);
  }
});

/**
 * A completed week or month as a PDF: the same summary `/report` serves for it, built in English
 * (the PDF's fonts have no Indic glyphs) and drawn by `periodReport/render.ts`. Not offered for the
 * period in progress, nor for one with too few logged days — the summary page shows a tracking
 * reminder there instead of the download.
 */
app.get('/report/pdf', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { period, offset } = periodReportPdfQuerySchema.parse(req.query);
    const now = new Date();
    const report = await withLanguage('en', () =>
      buildSummary(user.id, summaryAnchor(user), period, offset, now, journeyStart(user)),
    );
    // `buildSummary` clamps an offset older than her history; a clamp back to the current period
    // must not hand out a report for a week that is not over.
    if (!report.pdf || report.offset < 1) {
      throw new HttpError(404, 'There is no report for this period.');
    }
    if (report.pdf.tier === 'insufficient') {
      throw new HttpError(409, 'Not enough days were logged in this period for a report.');
    }
    const bytes = await renderPeriodReportPdf(report, now);
    setNoStoreHeaders(res);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(bytes.length));
    res.setHeader('Content-Disposition', `inline; filename="${periodReportFilename(report)}"`);
    res.end(bytes);
  } catch (e) {
    next(e);
  }
});

/**
 * Month grid for the summary's date picker (daily view only). Same anchor rule
 * as `/report`, so a day the picker offers is a day the report can render.
 */
app.get('/summary/calendar', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { month } = summaryCalendarQuerySchema.parse(req.query);
    const anchor = summaryAnchor(user);
    const calendar = await buildSummaryCalendar(user.id, month, anchor);
    res.json(summaryCalendarResponseSchema.parse(calendar));
  } catch (e) {
    next(e);
  }
});

app.get('/quick-log', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const counts = await getTodayQuickLogCounts(user.id);
    res.json(quickLogStateResponseSchema.parse({ counts }));
  } catch (e) {
    next(e);
  }
});

app.post('/quick-log', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { symptom, loggedAt } = logQuickSymptomBodySchema.parse(req.body);
    const now = new Date();
    const when = trackingTime(loggedAt, now);
    if (!when) throw new HttpError(400, TRACKING_DAY_TEXT.trackingDayOutOfRange);
    // Routed through the write-through module so the tap reaches the daily logs
    // the summary reads, not just the event table.
    await recordQuickSymptom(user.id, symptom, when);
    // A tap counts as tracking that day, like the other trackers — the missed-day reminder reads it.
    await markTrackerEngagement(user.id, now, when);
    const counts = await getTodayQuickLogCounts(user.id, when);
    res.status(201).json(
      logQuickSymptomResponseSchema.parse({
        symptom,
        todayCount: counts[symptom],
        message: randomQuickLogMessage(symptom),
      }),
    );
  } catch (e) {
    next(e);
  }
});

type DetailedAssessmentWithAnswers = {
  status: 'in_progress' | 'completed';
  completedAt: Date | null;
  answers: { questionKey: string; value: string }[];
};

function serializeDetailedAssessment(assessment: DetailedAssessmentWithAnswers | null) {
  const answers: Record<string, string> = {};
  if (assessment) {
    for (const answer of assessment.answers) {
      answers[answer.questionKey] = answer.value;
    }
  }
  return detailedAssessmentStateResponseSchema.parse({
    status: assessment?.status ?? 'not_started',
    completedAt: assessment?.completedAt?.toISOString() ?? null,
    answers,
  });
}

/** Keep only answers whose key exists in the shared question catalog. */
function filterValidAnswers(answers: { questionKey: string; value: string }[]) {
  return answers.filter((answer) => detailedAssessmentQuestionKeys.has(answer.questionKey));
}

/**
 * Applies one batch of answers. An empty value is a deletion, not a no-op: the client sends a
 * blank string when the user clears a field, and without the delete the old value would survive
 * and reappear on the next load. Writes and deletes share one transaction so a partial save can
 * never leave a cleared field looking answered.
 */
async function upsertDetailedAnswers(userId: string, answers: { questionKey: string; value: string }[]) {
  const assessment = await prisma.detailedAssessment.upsert({
    where: { userId },
    create: { userId },
    // Touched on every save, even one that changes no answer: `updatedAt` is when she was last in
    // the assessment, and the reminders to finish it count from there.
    update: { updatedAt: new Date() },
    select: { id: true },
  });

  const valid = filterValidAnswers(answers);
  const cleared = valid.filter((answer) => answer.value === '').map((answer) => answer.questionKey);
  const written = valid.filter((answer) => answer.value !== '');

  const operations = [
    ...written.map((answer) =>
      prisma.detailedAnswer.upsert({
        where: { assessmentId_questionKey: { assessmentId: assessment.id, questionKey: answer.questionKey } },
        create: { assessmentId: assessment.id, questionKey: answer.questionKey, value: answer.value },
        update: { value: answer.value },
      }),
    ),
    ...(cleared.length > 0
      ? [
          prisma.detailedAnswer.deleteMany({
            where: { assessmentId: assessment.id, questionKey: { in: cleared } },
          }),
        ]
      : []),
  ];

  if (operations.length > 0) {
    await prisma.$transaction(operations);
  }

  return assessment.id;
}

async function readDetailedAssessment(userId: string) {
  return prisma.detailedAssessment.findUnique({
    where: { userId },
    select: { status: true, completedAt: true, answers: { select: { questionKey: true, value: true } } },
  });
}

app.get('/detailed-assessment', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    res.json(serializeDetailedAssessment(await readDetailedAssessment(user.id)));
  } catch (e) {
    next(e);
  }
});

app.put('/detailed-assessment', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    assertHealthDataConsent(user);
    const { answers } = saveDetailedAssessmentBodySchema.parse(req.body);
    await upsertDetailedAnswers(user.id, answers);
    res.json(serializeDetailedAssessment(await readDetailedAssessment(user.id)));
  } catch (e) {
    next(e);
  }
});

/**
 * Marks the assessment complete only once every required question — the signature included — holds
 * a value. The batch is saved either way so a rejected submit never costs anyone their progress;
 * completeness is judged on what is stored afterwards, not on the batch alone, because the client
 * sends only what changed since its last save.
 */
app.post('/detailed-assessment/submit', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    assertHealthDataConsent(user);
    const { answers } = submitDetailedAssessmentBodySchema.parse(req.body);
    await upsertDetailedAnswers(user.id, answers);

    const saved = await readDetailedAssessment(user.id);
    const stored: Record<string, string> = {};
    for (const answer of saved?.answers ?? []) {
      stored[answer.questionKey] = answer.value;
    }

    const missing = findMissingDetailedAnswers(stored);
    if (missing.length > 0) {
      req.log.warn({ missing: missing.length }, 'Detailed assessment submit rejected: incomplete');
      res.status(400).json({
        error: translateMessage('Some required questions are still unanswered.'),
        missing,
      });
      return;
    }

    await prisma.detailedAssessment.update({
      where: { userId: user.id },
      data: { status: 'completed', completedAt: new Date() },
    });
    res.json(serializeDetailedAssessment(await readDetailedAssessment(user.id)));
  } catch (e) {
    next(e);
  }
});

/**
 * The reviewer's read of one user's detailed assessment, narrowed to the sections their lens
 * covers. Three gates apply in order: the consultation must be this doctor's (or the caller must
 * hold the admin key); she must have shared her assessment with this consultation and not taken it
 * back; and the answers are then cut down to the questions their lens owns. A doctor reads the copy
 * frozen when she shared it, never her live answers. The narrowing happens here rather than in the
 * portal, so no client bug can widen what is returned.
 *
 * The admin key is the operations key and is not a doctor of hers: it reads her live answers, as
 * it reads every consultation.
 *
 * A specialist with no lens assigned sees no sections at all — the map in bookingCatalog denies
 * by default rather than granting.
 */
app.get('/doctor/consultations/:id/detailed-assessment', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);

    const consultation = await prisma.consultation.findFirst({
      where: { id: req.params.id, ...doctorConsultationScope(identity) },
      select: { userId: true },
    });

    if (!consultation) {
      throw new HttpError(404, 'Consultation not found.');
    }

    // The admin key is the operations key and already reads every consultation; it reads the whole
    // assessment too. A specialist gets only the lenses their catalog entry grants.
    const lenses =
      identity.scope === 'admin' ? (['all'] as const) : lensesForSpecialist(identity.specialistKey);

    const visible = detailedSectionsForLenses(lenses);
    const visibleKeys = new Set(visible.flatMap((section) => section.questions.map((q) => q.key)));

    if (visible.length === 0) {
      req.log.warn(
        { specialistKey: identity.scope === 'doctor' ? identity.specialistKey : null },
        'Detailed assessment requested by a specialist with no lens assigned',
      );
    }

    let source: {
      shared: boolean;
      sharedAt: string | null;
      status: 'not_started' | 'in_progress' | 'completed';
      completedAt: string | null;
      answers: Record<string, string>;
    };
    if (identity.scope === 'admin') {
      const live = await readDetailedAssessment(consultation.userId);
      source = {
        shared: true,
        sharedAt: null,
        status: live?.status ?? 'not_started',
        completedAt: live?.completedAt?.toISOString() ?? null,
        answers: Object.fromEntries((live?.answers ?? []).map((answer) => [answer.questionKey, answer.value])),
      };
    } else {
      const shared = await readSharedDetailedAssessment(req.params.id);
      source = shared
        ? {
            shared: true,
            sharedAt: shared.sharedAt.toISOString(),
            status: shared.assessment.status,
            completedAt: shared.assessment.completedAt,
            answers: shared.assessment.answers,
          }
        : { shared: false, sharedAt: null, status: 'not_started', completedAt: null, answers: {} };
    }

    const answers: Record<string, string> = {};
    for (const [questionKey, value] of Object.entries(source.answers)) {
      if (visibleKeys.has(questionKey)) {
        answers[questionKey] = value;
      }
    }

    setNoStoreHeaders(res);
    res.json(
      doctorDetailedAssessmentResponseSchema.parse({
        shared: source.shared,
        sharedAt: source.sharedAt,
        status: source.status,
        completedAt: source.completedAt,
        lenses: [...lenses],
        sectionKeys: visible.map((section) => section.key),
        answers,
      }),
    );
  } catch (e) {
    next(e);
  }
});

// ─────────────────────────────────────────────
// Anonymous Q&A
//
// The asker's identity is stored (so she can follow her own thread) but never served. Every
// response below is built from ANONYMOUS_QUESTION_SELECT, which has no `userId` and no `user`
// relation — so a doctor route cannot leak the asker even by accident.
// ─────────────────────────────────────────────

/** The only shape a question is ever serialized from. Deliberately omits userId. */
const ANONYMOUS_QUESTION_SELECT = {
  id: true,
  topic: true,
  body: true,
  status: true,
  createdAt: true,
  answers: {
    select: {
      id: true,
      expertName: true,
      expertRole: true,
      body: true,
      verified: true,
      answeredAt: true,
    },
    orderBy: { answeredAt: 'asc' },
  },
} as const;

type AnonymousQuestionRow = {
  id: string;
  topic: string;
  body: string;
  status: 'pending' | 'answered';
  createdAt: Date;
  answers: {
    id: string;
    expertName: string;
    expertRole: string | null;
    body: string;
    verified: boolean;
    answeredAt: Date;
  }[];
};

/** `topic` is a free-text column, so anything seeded outside the enum degrades to `other`. */
function toQuestionTopic(value: string): AnonymousQuestionTopic {
  const parsed = anonymousQuestionTopicSchema.safeParse(value);
  return parsed.success ? parsed.data : 'other';
}

function serializeAnonymousQuestion(row: AnonymousQuestionRow) {
  return {
    id: row.id,
    topic: toQuestionTopic(row.topic),
    body: row.body,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    answers: row.answers.map((answer) => ({
      id: answer.id,
      expertName: answer.expertName,
      expertRole: answer.expertRole,
      body: answer.body,
      verified: answer.verified,
      answeredAt: answer.answeredAt.toISOString(),
    })),
  };
}

/** Keeps one account from flooding the shared specialist queue. */
async function remainingQuestionsToday(userId: string): Promise<number> {
  const asked = await prisma.anonymousQuestion.count({
    where: { userId, createdAt: { gte: addDays(new Date(), -1) } },
  });

  return Math.max(0, ANONYMOUS_QA_DAILY_LIMIT - asked);
}

app.post('/questions', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { topic, body } = createAnonymousQuestionBodySchema.parse(req.body);

    if ((await remainingQuestionsToday(user.id)) <= 0) {
      throw new HttpError(429, `You can ask up to ${ANONYMOUS_QA_DAILY_LIMIT} questions a day. Please come back tomorrow.`, { key: 'errors.questionsDailyLimit', vars: { count: ANONYMOUS_QA_DAILY_LIMIT } });
    }

    const question = await prisma.anonymousQuestion.create({
      data: { userId: user.id, topic, body },
      select: ANONYMOUS_QUESTION_SELECT,
    });

    // Only the topic travels to the doctors — the question text stays in the portal, and the
    // asker is never identified in either direction.
    void notifyDoctorsQuestionAsked(question.id, anonymousQuestionTopicLabel(topic));

    res.status(201).json(
      createAnonymousQuestionResponseSchema.parse({
        question: serializeAnonymousQuestion(question as AnonymousQuestionRow),
        remainingToday: await remainingQuestionsToday(user.id),
      }),
    );
  } catch (e) {
    next(e);
  }
});

app.get('/questions/mine', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);

    const questions = await prisma.anonymousQuestion.findMany({
      where: { userId: user.id },
      select: ANONYMOUS_QUESTION_SELECT,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.json(
      myAnonymousQuestionsResponseSchema.parse({
        questions: (questions as AnonymousQuestionRow[]).map(serializeAnonymousQuestion),
        remainingToday: await remainingQuestionsToday(user.id),
      }),
    );
  } catch (e) {
    next(e);
  }
});

/**
 * The public wall of answered questions. Every asker is anonymous to every reader, including the
 * asker's own questions — they are indistinguishable here, and found under /questions/mine.
 */
app.get('/questions/feed', async (req, res, next) => {
  try {
    await requireCurrentUser(req);
    const { topic, limit } = anonymousQuestionFeedQuerySchema.parse(req.query);

    const questions = await prisma.anonymousQuestion.findMany({
      where: {
        status: 'answered',
        ...(topic ? { topic } : {}),
      },
      select: ANONYMOUS_QUESTION_SELECT,
      orderBy: { answeredAt: 'desc' },
      take: limit ?? 20,
    });

    res.json(
      anonymousQuestionFeedResponseSchema.parse({
        questions: (questions as AnonymousQuestionRow[]).map(serializeAnonymousQuestion),
      }),
    );
  } catch (e) {
    next(e);
  }
});

/**
 * The specialist queue. Unlike consultations, questions are not assigned to a doctor — the queue
 * is shared and whoever is qualified picks one up, so both scopes see the same list.
 */
app.get('/doctor/questions', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);
    const { status, topic, limit } = doctorQuestionsQuerySchema.parse(req.query);

    const where = {
      ...(status ? { status } : {}),
      ...(topic ? { topic } : {}),
    };

    const [questions, pendingCount, answeredCount] = await Promise.all([
      prisma.anonymousQuestion.findMany({
        where,
        select: ANONYMOUS_QUESTION_SELECT,
        // Pending first, oldest first inside each group: the longest wait is answered next.
        orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
        take: limit ?? 100,
      }),
      prisma.anonymousQuestion.count({ where: { status: 'pending' } }),
      prisma.anonymousQuestion.count({ where: { status: 'answered' } }),
    ]);

    res.json(
      doctorQuestionsResponseSchema.parse({
        questions: (questions as AnonymousQuestionRow[]).map(serializeAnonymousQuestion),
        pendingCount,
        answeredCount,
        canAnswer: identity.scope === 'doctor',
      }),
    );
  } catch (e) {
    next(e);
  }
});

/**
 * Answers are signed with the specialist behind the key, never with a name from the request, so
 * an answer cannot be attributed to a doctor who did not write it. The shared admin key has no
 * specialist to sign as and is read-only here.
 */
app.post('/doctor/questions/:id/answer', async (req, res, next) => {
  try {
    const identity = requireDoctorIdentity(req);
    if (identity.scope !== 'doctor') {
      throw new HttpError(403, 'Answers must be written from a specialist’s own portal key.');
    }

    const { body } = answerAnonymousQuestionBodySchema.parse(req.body);

    const specialist = await prisma.specialist.findUnique({
      where: { id: identity.specialistId },
      select: { id: true, name: true, role: true, subtitle: true },
    });

    if (!specialist) {
      throw new HttpError(401, 'Invalid or missing doctor access key.');
    }

    const existing = await prisma.anonymousQuestion.findUnique({
      where: { id: req.params.id },
      select: { id: true, userId: true, answeredAt: true },
    });

    if (!existing) {
      throw new HttpError(404, 'Question not found.');
    }

    const answeredAt = new Date();

    const question = await prisma.$transaction(async (tx) => {
      await tx.expertAnswer.create({
        data: {
          questionId: existing.id,
          specialistId: specialist.id,
          expertName: specialist.name,
          expertRole: specialist.role ?? specialist.subtitle ?? null,
          body,
          verified: true,
          answeredAt,
        },
      });

      return tx.anonymousQuestion.update({
        where: { id: existing.id },
        data: {
          status: 'answered',
          // Stamped once: it marks when the question stopped waiting, so a second answer on the
          // same thread does not push it back to the top of the feed.
          answeredAt: existing.answeredAt ?? answeredAt,
        },
        select: ANONYMOUS_QUESTION_SELECT,
      });
    });

    if (existing.userId) {
      void notifyAskerQuestionAnswered(existing.userId, specialist.name);
    }

    res.json(
      answerAnonymousQuestionResponseSchema.parse({
        question: serializeAnonymousQuestion(question as AnonymousQuestionRow),
      }),
    );
  } catch (e) {
    next(e);
  }
});

// ─────────────────────────────────────────────
// Help & support
// ─────────────────────────────────────────────

const SUPPORT_TICKET_SELECT = {
  id: true,
  reference: true,
  category: true,
  subject: true,
  message: true,
  contactEmail: true,
  status: true,
  response: true,
  respondedAt: true,
  createdAt: true,
} as const;

type SupportTicketRow = {
  id: string;
  reference: string;
  category: 'account' | 'consultation' | 'subscription' | 'technical' | 'privacy' | 'other';
  subject: string;
  message: string;
  contactEmail: string | null;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  response: string | null;
  respondedAt: Date | null;
  createdAt: Date;
};

function serializeSupportTicket(row: SupportTicketRow) {
  return supportTicketSchema.parse({
    id: row.id,
    reference: row.reference,
    category: row.category,
    subject: row.subject,
    message: row.message,
    contactEmail: row.contactEmail,
    status: row.status,
    response: row.response,
    respondedAt: row.respondedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  });
}

/**
 * A short reference she can quote back to us. Crockford-ish alphabet: no O/I/1/0, because these
 * get read out over a call. Collisions are retried by the caller against the unique index.
 */
function generateSupportReference(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (const byte of bytes) {
    suffix += alphabet[byte % alphabet.length];
  }
  return `ANV-${suffix}`;
}

/** Keeps one account from flooding the support queue. */
async function remainingSupportTicketsToday(userId: string): Promise<number> {
  const opened = await prisma.supportTicket.count({
    where: { userId, createdAt: { gte: addDays(new Date(), -1) } },
  });

  return Math.max(0, SUPPORT_TICKET_DAILY_LIMIT - opened);
}

/**
 * Opens a help request. It is stored here and answered from the admin panel — nothing is emailed,
 * so what she writes never reaches a third party and stays erasable on request.
 *
 * `purgeAfter` is stamped at creation rather than derived at delete time: the retention promise in
 * the consent notice then lives on the row itself, and changing the policy later cannot silently
 * extend the life of tickets already collected under the old one.
 */
app.post('/support/tickets', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const body = createSupportTicketBodySchema.parse(req.body);

    if ((await remainingSupportTicketsToday(user.id)) <= 0) {
      throw new HttpError(429, `You can open up to ${SUPPORT_TICKET_DAILY_LIMIT} requests a day. We are already looking at the ones you sent.`, { key: 'errors.ticketsDailyLimit', vars: { count: SUPPORT_TICKET_DAILY_LIMIT } });
    }

    const contactEmail = body.contactEmail?.trim() ? body.contactEmail.trim().toLowerCase() : null;
    const appVersion =
      typeof req.headers['x-app-version'] === 'string'
        ? req.headers['x-app-version'].slice(0, 40)
        : null;

    // The unique reference is generated, not derived, so a retry on the astronomically unlikely
    // collision is cheaper than coordinating a sequence.
    let ticket: SupportTicketRow | null = null;
    for (let attempt = 0; attempt < 5 && !ticket; attempt += 1) {
      try {
        ticket = (await prisma.supportTicket.create({
          data: {
            reference: generateSupportReference(),
            userId: user.id,
            category: body.category,
            subject: body.subject,
            message: body.message,
            contactEmail,
            consentVersion: body.consentVersion,
            appVersion,
            purgeAfter: addDays(new Date(), SUPPORT_TICKET_RETENTION_DAYS),
          },
          select: SUPPORT_TICKET_SELECT,
        })) as SupportTicketRow;
      } catch (error) {
        if (!isUniqueConstraintError(error)) {
          throw error;
        }
      }
    }

    if (!ticket) {
      throw new HttpError(500, 'Could not open your request. Please try again.');
    }

    // Subject and message are deliberately absent from the log line — a support note may describe
    // symptoms, and logs are the one place that outlives the purge job.
    req.log.info(
      { ticketId: ticket.id, reference: ticket.reference, category: ticket.category },
      'Support ticket opened',
    );

    res.status(201).json(
      createSupportTicketResponseSchema.parse({
        ticket: serializeSupportTicket(ticket),
        remainingToday: await remainingSupportTicketsToday(user.id),
      }),
    );
  } catch (e) {
    next(e);
  }
});

/** Her own requests and any replies, newest first. */
app.get('/support/tickets', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);

    const tickets = (await prisma.supportTicket.findMany({
      where: { userId: user.id },
      select: SUPPORT_TICKET_SELECT,
      orderBy: { createdAt: 'desc' },
      take: 50,
    })) as SupportTicketRow[];

    res.json(
      mySupportTicketsResponseSchema.parse({
        tickets: tickets.map(serializeSupportTicket),
        remainingToday: await remainingSupportTicketsToday(user.id),
      }),
    );
  } catch (e) {
    next(e);
  }
});

// ─────────────────────────────────────────────
// Home
// ─────────────────────────────────────────────

// The ANU card on the home screen. Rule-picked from her own logs — see
// homeCard/signals.ts for why this is not a model call.
app.get('/home/anu-card', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const card = await buildHomeCard(
      { id: user.id, name: user.name },
      new Date(),
      prismaHomeCardStore,
    );
    res.json(homeCardResponseSchema.parse({ card }));
  } catch (e) {
    next(e);
  }
});

// What she did with the card. Fire-and-forget from the client: the tap has
// already navigated by the time this lands, and a lost event costs a row in the
// tap-through numbers, nothing she can see.
app.post('/home/anu-card/event', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    const { signalId, event } = homeCardEventBodySchema.parse(req.body);
    const recorded = await recordHomeCardEvent(user.id, signalId, event);
    res.json({ recorded });
  } catch (e) {
    next(e);
  }
});

// ─────────────────────────────────────────────
// Library
// ─────────────────────────────────────────────

// Editorial feed. Public — the library is readable without a session so it can
// be linked to from onboarding and marketing.
app.get('/library', (req, res, next) => {
  try {
    const query = libraryFeedQuerySchema.parse(req.query);
    res.json(libraryFeedResponseSchema.parse(getLibraryFeed(query)));
  } catch (e) {
    next(e);
  }
});

// The dashboard's "Today's insight". Same pick for every user on a given day —
// see `getDailyInsight`. Declared before `/library/articles/:slug` only for
// reading order; the paths do not overlap.
app.get('/library/daily-insight', (_req, res, next) => {
  try {
    const insight = getDailyInsight();
    if (!insight) {
      throw new HttpError(404, 'No insight available.');
    }
    res.json(libraryDailyInsightResponseSchema.parse(insight));
  } catch (e) {
    next(e);
  }
});

app.get('/library/articles/:slug', (req, res, next) => {
  try {
    const { slug } = libraryArticleParamsSchema.parse(req.params);
    const result = getLibraryArticle(slug);
    if (!result) {
      throw new HttpError(404, 'Article not found.');
    }
    res.json(libraryArticleResponseSchema.parse(result));
  } catch (e) {
    next(e);
  }
});

// ─────────────────────────────────────────────
// Privacy & data rights (DPDP §11 access, §12 erasure)
// ─────────────────────────────────────────────

function serializeDeletionRequest(row: {
  id: string;
  scope: string;
  status: string;
  requestedAt: Date;
  scheduledFor: Date;
  completedAt: Date | null;
  itemCounts: unknown;
}) {
  return {
    id: row.id,
    scope: row.scope,
    status: row.status,
    requestedAt: row.requestedAt.toISOString(),
    scheduledFor: row.scheduledFor.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
    itemCounts: (row.itemCounts as Record<string, number> | null) ?? null,
  };
}

function serializeDataExport(row: {
  id: string;
  status: string;
  createdAt: Date;
  expiresAt: Date;
  downloadedAt: Date | null;
  sizeBytes: number | null;
}) {
  return {
    id: row.id,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    downloadedAt: row.downloadedAt?.toISOString() ?? null,
    sizeBytes: row.sizeBytes,
  };
}

/**
 * Re-verifies possession of her phone before an irreversible erasure or before minting a copy of her
 * whole history. A valid session is not enough for either: one is destructive and the other is an
 * exfiltration primitive, and both should cost an attacker with a stolen cookie something.
 *
 * Same checks as /auth/verify-otp, with the purpose pinned and the challenge required to belong to
 * this account — otherwise a code issued for a different flow, or a different user, would pass.
 */
async function consumePrivacyOtp(
  userId: string,
  phone: string,
  challengeId: string,
  otp: string,
  purpose: 'account_deletion' | 'data_export',
): Promise<void> {
  const challenge = await prisma.otpChallenge.findUnique({ where: { id: challengeId } });

  if (!challenge || challenge.userId !== userId || challenge.phone !== phone || challenge.purpose !== purpose) {
    throw new HttpError(404, 'OTP challenge not found.');
  }

  if (challenge.status !== 'pending') {
    const rejection = spentChallengeRejection(challenge.status);
    throw new HttpError(rejection.status, rejection.message);
  }

  if (challenge.expiresAt <= new Date()) {
    await prisma.otpChallenge.update({ where: { id: challenge.id }, data: { status: 'expired' } });
    throw new HttpError(400, OTP_EXPIRED_MESSAGE);
  }

  if (challenge.attemptCount >= OTP_MAX_VERIFY_ATTEMPTS) {
    await prisma.otpChallenge.update({ where: { id: challenge.id }, data: { status: 'failed' } });
    throw new HttpError(429, OTP_TOO_MANY_ATTEMPTS_MESSAGE);
  }

  try {
    await verifyOtpWithTwoFactor(challenge.providerSessionId, otp);
  } catch (error) {
    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: {
        attemptCount: { increment: 1 },
        status: challenge.attemptCount + 1 >= OTP_MAX_VERIFY_ATTEMPTS ? 'failed' : 'pending',
      },
    });
    throw error;
  }

  await prisma.otpChallenge.update({
    where: { id: challenge.id },
    data: { status: 'verified', verifiedAt: new Date() },
  });
}

/**
 * What we hold, why, and what has already been asked for. The counts are what make the delete
 * buttons on this screen honest, so they are computed live rather than cached.
 */
app.get('/privacy/summary', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    setNoStoreHeaders(res);

    const [categories, recipients, pendingDeletion, history, latestExport, recentExport] =
      await Promise.all([
      buildPrivacyCategories(user.id),
      buildPrivacyRecipients(user.id),
      prisma.dataDeletionRequest.findFirst({
        where: { userId: user.id, status: { in: ['pending', 'processing'] } },
        orderBy: { requestedAt: 'desc' },
      }),
      prisma.dataDeletionRequest.findMany({
        where: { userId: user.id, status: { in: ['completed', 'cancelled', 'failed'] } },
        orderBy: { requestedAt: 'desc' },
        take: 20,
      }),
      prisma.dataExportRequest.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.dataExportRequest.findFirst({
        where: {
          userId: user.id,
          createdAt: { gte: addSeconds(new Date(), -(DATA_EXPORT_COOLDOWN_HOURS * 60 * 60)) },
          // A failed generation should not cost her the day's allowance.
          status: { not: 'failed' },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    res.json(
      privacySummaryResponseSchema.parse({
        categories,
        recipients,
        pendingDeletion: pendingDeletion ? serializeDeletionRequest(pendingDeletion) : null,
        history: history.map(serializeDeletionRequest),
        latestExport: latestExport ? serializeDataExport(latestExport) : null,
        exportAvailableAt: recentExport
          ? addSeconds(recentExport.createdAt, DATA_EXPORT_COOLDOWN_HOURS * 60 * 60).toISOString()
          : null,
        graceDays: ACCOUNT_DELETION_GRACE_DAYS,
        slaDays: ERASURE_SLA_DAYS,
      }),
    );
  } catch (e) {
    next(e);
  }
});

/** Sends the confirmation code for a deletion or an export, to the phone already on the account. */
app.post('/privacy/otp', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    setNoStoreHeaders(res);
    const body = privacyOtpBodySchema.parse(req.body);
    const now = new Date();

    // Shares the sign-in rate limits deliberately: this is the same SMS budget and the same abuse
    // surface, counted per phone rather than per purpose.
    const recentSendCount = await prisma.otpChallenge.count({
      where: { phone: user.phone, createdAt: { gte: addSeconds(now, -(15 * 60)) } },
    });

    if (recentSendCount >= OTP_MAX_SENDS_PER_15_MINUTES) {
      throw new HttpError(429, 'Too many OTP requests. Please wait a few minutes and try again.');
    }

    const recentChallenge = await prisma.otpChallenge.findFirst({
      where: {
        phone: user.phone,
        purpose: body.intent,
        createdAt: { gte: addSeconds(now, -OTP_RESEND_COOLDOWN_SECONDS) },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (recentChallenge) {
      const retryInSeconds = Math.max(
        0,
        Math.ceil(
          (addSeconds(recentChallenge.createdAt, OTP_RESEND_COOLDOWN_SECONDS).getTime() -
            now.getTime()) /
            1000,
        ),
      );
      if (retryInSeconds > 0) {
        throw new HttpError(429, `Please wait ${retryInSeconds} seconds before requesting another OTP.`, { key: 'errors.otpWaitSeconds', vars: { count: retryInSeconds } });
      }
    }

    const providerSessionId = await sendOtpWithTwoFactor(user.phone);
    const challenge = await prisma.otpChallenge.create({
      data: {
        phone: user.phone,
        userId: user.id,
        purpose: body.intent,
        provider: '2factor',
        providerSessionId,
        expiresAt: addSeconds(now, OTP_EXPIRY_MINUTES * 60),
      },
    });

    req.log.info({ intent: body.intent, challengeId: challenge.id }, 'Privacy OTP sent');

    res.json(
      privacyOtpResponseSchema.parse({
        challengeId: challenge.id,
        maskedPhone: maskPhone(user.phone),
        resendAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      }),
    );
  } catch (e) {
    next(e);
  }
});

/**
 * Asks for an erasure.
 *
 * The narrow scopes run inline and return their counts — a pending state on "delete my recordings"
 * would be confusing, and there is nothing to reconsider. Account deletion is the opposite: it is
 * scheduled, not executed, so the seven days are hers to change her mind in. She stays signed in
 * throughout, because the cancel button is on this screen and locking her out to protect her from a
 * decision she just confirmed would only make it harder to undo.
 */
app.post('/privacy/deletion-requests', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    setNoStoreHeaders(res);
    const body = createDeletionRequestBodySchema.parse(req.body);
    const now = new Date();

    const existing = await prisma.dataDeletionRequest.findFirst({
      where: { userId: user.id, status: { in: ['pending', 'processing'] } },
    });

    if (existing) {
      throw new HttpError(
        409,
        'A deletion is already scheduled on this account. Cancel it first if you want to change it.',
      );
    }

    if (body.scope === 'account') {
      // superRefine has already established both are present for this scope.
      await consumePrivacyOtp(
        user.id,
        user.phone,
        body.challengeId as string,
        body.otp as string,
        'account_deletion',
      );

      // A future consultation would otherwise be erased out from under the doctor's calendar, and
      // she may be owed a refund on it. Hers to resolve, not ours to guess at.
      const upcoming = await prisma.consultation.count({
        where: { userId: user.id, scheduledAt: { gt: now }, status: { in: ['pending', 'confirmed'] } },
      });

      if (upcoming > 0) {
        throw new HttpError(
          409,
          'You have an upcoming consultation. Please cancel it first, then delete your account.',
        );
      }

      const request = await prisma.dataDeletionRequest.create({
        data: {
          userId: user.id,
          phoneHash: sha256(user.phone),
          scope: 'account',
          scheduledFor: addDays(now, ACCOUNT_DELETION_GRACE_DAYS),
        },
      });

      req.log.info({ requestId: request.id }, 'Account deletion scheduled');

      res.status(201).json(
        createDeletionRequestResponseSchema.parse({
          request: serializeDeletionRequest(request),
          accountScheduled: true,
        }),
      );
      return;
    }

    const counts = await eraseScope(user.id, body.scope);
    const request = await prisma.dataDeletionRequest.create({
      data: {
        userId: user.id,
        phoneHash: sha256(user.phone),
        scope: body.scope,
        status: 'completed',
        scheduledFor: now,
        completedAt: new Date(),
        itemCounts: counts,
      },
    });

    req.log.info({ requestId: request.id, scope: body.scope }, 'Scoped erasure completed');

    res.status(201).json(
      createDeletionRequestResponseSchema.parse({
        request: serializeDeletionRequest(request),
        accountScheduled: false,
      }),
    );
  } catch (e) {
    next(e);
  }
});

/** Cancels a scheduled account deletion. Only while it is still pending — once it runs, it is gone. */
app.delete('/privacy/deletion-requests/:id', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    setNoStoreHeaders(res);

    const request = await prisma.dataDeletionRequest.findUnique({ where: { id: req.params.id } });

    if (!request || request.userId !== user.id) {
      throw new HttpError(404, 'That request could not be found.');
    }

    if (request.status !== 'pending') {
      throw new HttpError(409, 'That deletion is already being processed and cannot be cancelled.');
    }

    const cancelled = await prisma.dataDeletionRequest.update({
      where: { id: request.id },
      data: { status: 'cancelled', cancelledAt: new Date() },
    });

    req.log.info({ requestId: request.id }, 'Account deletion cancelled');

    res.json(
      cancelDeletionRequestResponseSchema.parse({
        request: serializeDeletionRequest(cancelled),
      }),
    );
  } catch (e) {
    next(e);
  }
});

/**
 * Stages a copy of everything we hold about her and returns a single-use link.
 *
 * OTP-gated and rate-limited to one a day: this is the one endpoint that turns a session into a
 * portable copy of a complete health history. The link is returned here and nowhere else — it is
 * never emailed, because that would put her health data in a third-party mailbox outside anything
 * this screen can promise about retention.
 */
app.post('/privacy/exports', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    setNoStoreHeaders(res);
    const body = createDataExportBodySchema.parse(req.body);

    const recent = await prisma.dataExportRequest.findFirst({
      where: {
        userId: user.id,
        createdAt: { gte: addSeconds(new Date(), -(DATA_EXPORT_COOLDOWN_HOURS * 60 * 60)) },
        status: { not: 'failed' },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (recent) {
      throw new HttpError(429, `You can download your data once every ${DATA_EXPORT_COOLDOWN_HOURS} hours. Please try again later.`, { key: 'errors.exportCooldown', vars: { count: DATA_EXPORT_COOLDOWN_HOURS } });
    }

    await consumePrivacyOtp(user.id, user.phone, body.challengeId, body.otp, 'data_export');

    const created = await createDataExport(user.id, DATA_EXPORT_TTL_HOURS);
    const row = await prisma.dataExportRequest.findUniqueOrThrow({ where: { id: created.id } });

    req.log.info({ exportId: created.id, sizeBytes: created.sizeBytes }, 'Data export requested');

    res.status(201).json(
      createDataExportResponseSchema.parse({
        export: serializeDataExport(row),
        downloadUrl: `/privacy/exports/${created.id}/download?token=${created.token}`,
      }),
    );
  } catch (e) {
    next(e);
  }
});

/**
 * Hands over the staged file, once. The token is compared by hash and the file is unlinked as soon
 * as it has been sent — a health-history archive should not sit on disk waiting for a second
 * request. Session-authenticated as well as tokenised, so a leaked link is useless on its own.
 */
app.get('/privacy/exports/:id/download', async (req, res, next) => {
  try {
    const user = await requireCurrentUser(req);
    setNoStoreHeaders(res);

    const token = typeof req.query.token === 'string' ? req.query.token : '';
    if (!token) {
      throw new HttpError(400, 'That download link is incomplete.');
    }

    const row = await prisma.dataExportRequest.findUnique({ where: { id: req.params.id } });

    if (!row || row.userId !== user.id || row.tokenHash !== sha256(token)) {
      throw new HttpError(404, 'That download could not be found.');
    }

    if (row.status !== 'ready' || !row.storagePath) {
      throw new HttpError(410, 'That download has already been used or has expired.');
    }

    if (row.expiresAt <= new Date()) {
      throw new HttpError(410, 'That download has expired. Please ask for your data again.');
    }

    const absolute = resolveExportPath(row.storagePath);
    if (!absolute) {
      throw new HttpError(410, 'That download is no longer available.');
    }

    // Marked before the send, not after: if the transfer dies halfway the copy is still considered
    // handed over. Re-issuing it would mean keeping the file alive on a promise of one download.
    await prisma.dataExportRequest.update({
      where: { id: row.id },
      data: { status: 'downloaded', downloadedAt: new Date(), storagePath: null },
    });

    res.download(absolute, `anuva-data-export-${row.createdAt.toISOString().slice(0, 10)}.json`, (error) => {
      void unlinkExportFile(row.storagePath);
      if (error) {
        req.log.error({ err: error, exportId: row.id }, 'Data export download failed');
      }
    });
  } catch (e) {
    next(e);
  }
});

/** body-parser tags its size rejection with this type; it carries no dedicated error class. */
function isPayloadTooLarge(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    (err as { type?: unknown }).type === 'entity.too.large'
  );
}

/**
 * Reports a failed request, then hands it straight on to the handler below, which is what actually
 * answers the client.
 *
 * Mounted here rather than at the end because an error handler only sees what reaches it: after
 * every route, so it catches all of them, and before ours, which terminates the chain.
 *
 * It reports more than we want. Sentry's Express handler captures any error with a 5xx-ish shape,
 * which here includes `ZodError` and the `HttpError`/`AdminError`/`FamilyError` family — a 400 for
 * a malformed body is a client mistake, not a bug, and a project full of them is a project nobody
 * reads. `shouldHandleError` narrows it to genuine faults: the ones our own handler is about to
 * turn into a 500.
 */
if (sentryEnabled) {
  Sentry.setupExpressErrorHandler(app, {
    shouldHandleError(error) {
      const status = (error as { status?: unknown; statusCode?: unknown }).status
        ?? (error as { statusCode?: unknown }).statusCode;

      // A deliberate, classified rejection carries a status. Anything with a 4xx on it was the
      // client being told no, which is the system working.
      if (typeof status === 'number') {
        return status >= 500;
      }

      // Validation and over-large bodies are both client faults that arrive without a status.
      if (error instanceof ZodError || isPayloadTooLarge(error)) {
        return false;
      }

      // Everything else is unclassified, which is the definition of a bug worth seeing.
      return true;
    },
  });
}

app.use(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  (err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    // Expected rejections are logged at warn with the reason, so a 400/401/404 is no longer
    // invisible — the request line alone never explained why the client was turned away.
    if (err instanceof ZodError) {
      req.log.warn({ issues: err.flatten() }, 'Request rejected: validation failed');
      res.status(400).json({ error: translateMessage('Validation failed'), issues: err.flatten() });
      return;
    }

    if (err instanceof AdminError) {
      req.log.warn({ status: err.status, code: err.code }, `Request rejected: ${err.message}`);
      res.status(err.status).json({
        error: err.message,
        code: err.code,
        ...(err.details !== undefined ? { details: err.details } : {}),
      });
      return;
    }

    if (err instanceof HttpError) {
      req.log.warn({ status: err.status }, `Request rejected: ${err.message}`);
      res.status(err.status).json({ error: err.localized() });
      return;
    }

    // body-parser rejects an oversized JSON body before any route sees it. Without this branch it
    // falls through to the 500 below and reads as a server fault rather than an over-large request.
    if (isPayloadTooLarge(err)) {
      req.log.warn('Request rejected: body exceeds the JSON size limit');
      res.status(413).json({
        error: translateMessage('That request was too large. Try again with less data.'),
      });
      return;
    }

    // Upload failures are the client's fault, not the server's: too big, too many, wrong field.
    if (err instanceof MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? translateMessage('That file is larger than 10MB. Retake the photo or compress the PDF.')
          : t('errors.uploadRejected', { reason: err.message }, {
              fallback: `Upload rejected: ${err.message}`,
            });
      req.log.warn({ code: err.code }, `Request rejected: ${err.message}`);
      res.status(status).json({ error: message });
      return;
    }

    if (err instanceof UnsupportedDocumentTypeError) {
      req.log.warn({ status: 415 }, `Request rejected: ${err.message}`);
      res.status(415).json({ error: err.message });
      return;
    }

    req.log.error({ err }, 'Unhandled error');
    res.status(500).json({ error: translateMessage('Internal server error') });
  }
);

async function startServer() {
  await readyBookingCatalog();

  startNudgeScheduler();
  startMedicationReminderJob();
  startConsultationReminderJob();
  startMissedTrackingJob();
  startDetailedAssessmentReminderJob();
  startPeriodReportJobs();
  startSupportRetentionJob();
  startPrivacyRetentionJobs();
  startFamilyJobs();

  // Warm the ANU semantic cache so a restart does not send every question
  // straight to the model until the index refills.
  if (isAnuChatConfigured()) {
    try {
      const size = await loadCache();
      logger.info({ entries: size }, 'ANU response cache loaded');
    } catch (e) {
      logger.error({ err: e }, '[anu] failed to load response cache');
    }
  } else {
    logger.warn('OPENAI_API_KEY is not set — POST /anu/chat will return 503');
  }

  // Admin-edited copy, over the bundled JSON. Optional: if the table cannot be read the API serves
  // the files, so translations never gate the boot.
  await startTranslationOverrides();

  // Asking for Web Push without VAPID keys silently falls back to FCM, which is the right
  // behaviour and the wrong thing to discover from a user's bug report.
  if (webPushMisconfigured()) {
    logger.error(
      'PUSH_PROVIDER asks for Web Push but VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY are not set — serving FCM instead.',
    );
  }

  const server = app.listen(port, () => {
    logger.info(
      {
        port,
        env: process.env.NODE_ENV ?? 'development',
        logLevel: logger.level,
        recordingDir: RECORDING_LOCAL_DIR || null,
        consultationDocDir: CONSULTATION_DOC_DIR,
      },
      'API listening',
    );
  });

  // A port clash or permission error on listen() emits on the server, not the promise, so
  // without this it surfaces as an unhandled 'error' event with no log line of our own.
  server.on('error', (err) => {
    logger.fatal({ err, port }, 'Server failed to bind');
    process.exit(1);
  });

  // Coolify sends SIGTERM on redeploy. Without a handler the process is killed outright and the
  // shutdown is invisible in the logs, which reads identically to a crash.
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(signal, () => {
      logger.info({ signal }, 'Shutting down');
      server.close(() => process.exit(0));
      // node-cron timers and open Prisma handles can hold the loop open past close().
      setTimeout(() => process.exit(0), 10_000).unref();
    });
  }
}

// Both are silent today: an unhandled rejection prints a bare V8 warning to stderr with no
// context, and an uncaught exception kills the container with nothing in the log to explain it.
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled promise rejection');
});

process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception — exiting');
  process.exit(1);
});

startServer().catch((err) => {
  logger.fatal({ err }, 'API failed to start');
  process.exit(1);
});
