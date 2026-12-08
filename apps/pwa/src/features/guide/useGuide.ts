import { useCallback, useEffect, useReducer } from 'react';
import type { GuideKey } from '@anuva/shared';
import { useAuth } from '../auth/auth-context';
import { markGuideSeen } from '../auth/session';

/**
 * Keys marked seen in this app open, ahead of the server's answer: a tip she has just closed must
 * not come back on the next screen while the request is still in flight, or if it fails. Sign-out
 * reloads the page, so this never carries one account's keys into another's.
 */
const locallySeen = new Set<GuideKey>();
const listeners = new Set<() => void>();

export function useGuide() {
  const { user, refreshUser } = useAuth();
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    listeners.add(rerender);
    return () => {
      listeners.delete(rerender);
    };
  }, []);

  // No list at all means an API that predates the guide: treat everything as seen, so nobody is
  // shown a tour the server cannot record.
  const seen = useCallback(
    (key: GuideKey) => locallySeen.has(key) || !user?.guideSeen || user.guideSeen.includes(key),
    [user],
  );

  const markSeen = useCallback(
    (key: GuideKey) => {
      if (locallySeen.has(key)) return;
      locallySeen.add(key);
      listeners.forEach((listener) => listener());
      void markGuideSeen(key)
        .then(() => refreshUser())
        .catch(() => undefined);
    },
    [refreshUser],
  );

  return { seen, markSeen };
}
