import type {
  GuideKey,
  MarkGuideSeenBody,
  ActivateOneDaySubscriptionResponse,
  AuthSessionResponse,
  AuthUser,
  BetaLoginBody,
  HealthDataConsentBody,
  RequestOtpBody,
  RequestOtpResponse,
  SignupConfigResponse,
  StartTrialResponse,
  VerifyOtpBody,
} from '@anuva/shared';
import { apiFetch } from '../../shared/lib/api';
import { getOrCreateDeviceId } from '../../lib/notifications/deviceId';

/** Whether sign-up needs an alpha access code. Asked on every visit: the API's env decides. */
export async function fetchSignupConfig(): Promise<SignupConfigResponse> {
  return apiFetch<SignupConfigResponse>('/api/auth/signup-config', { cache: 'no-store' });
}

export async function requestOtp(body: RequestOtpBody): Promise<RequestOtpResponse> {
  return apiFetch<RequestOtpResponse>('/api/auth/request-otp', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function verifyOtp(body: VerifyOtpBody): Promise<AuthSessionResponse> {
  return apiFetch<AuthSessionResponse>('/api/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function betaLogin(body: BetaLoginBody): Promise<AuthSessionResponse> {
  return apiFetch<AuthSessionResponse>('/api/auth/beta-login', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  return apiFetch<AuthUser>('/api/auth/me', {
    cache: 'no-store',
  });
}

/** She agrees to the health-data consent screen; returns her updated user. */
export async function grantHealthDataConsent(version: string): Promise<AuthUser> {
  const body: HealthDataConsentBody = { version };
  return apiFetch<AuthUser>('/api/consents/health-data', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function completeOnboarding(): Promise<AuthUser> {
  return apiFetch<AuthUser>('/api/onboarding/complete', {
    method: 'POST',
  });
}

/** She has seen one part of the in-app guide. Only the first call for a key records. */
export async function markGuideSeen(key: GuideKey): Promise<AuthUser> {
  const body: MarkGuideSeenBody = { key };
  return apiFetch<AuthUser>('/api/guide/seen', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/** She has opened her 14-day report; Home stops guiding her to it. Only the first call records. */
export async function markReport14Opened(): Promise<AuthUser> {
  return apiFetch<AuthUser>('/api/report14-opened', {
    method: 'POST',
  });
}

export async function startTrial(): Promise<StartTrialResponse> {
  return apiFetch<StartTrialResponse>('/api/subscription/start-trial', {
    method: 'POST',
  });
}

export async function activateOneDaySubscription(): Promise<ActivateOneDaySubscriptionResponse> {
  return apiFetch<ActivateOneDaySubscriptionResponse>('/api/subscription/activate-one-day', {
    method: 'POST',
  });
}

export async function logoutSession(): Promise<void> {
  let fcmToken: string | undefined;
  try {
    fcmToken = localStorage.getItem('anuva-fcm-token') ?? undefined;
  } catch {
    /* ignore */
  }

  await apiFetch('/api/auth/logout', {
    method: 'POST',
    body: JSON.stringify({
      deviceId: getOrCreateDeviceId(),
      ...(fcmToken ? { fcmToken } : {}),
    }),
  });

  try {
    localStorage.removeItem('anuva-fcm-token');
  } catch {
    /* ignore */
  }
}
