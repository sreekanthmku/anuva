import { useEffect, useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Eyebrow } from '../../shared/components/Eyebrow';
import { useAuth } from '../auth/auth-context';
import { firstStepItems, notificationsGranted, type FirstStepId } from './firstSteps';
import { useGuide } from './useGuide';

const SERIF = '"Fraunces", serif';
const SANS = '"Mulish", sans-serif';

const ROUTES: Partial<Record<FirstStepId, string>> = {
  detailed: '/detailed-assessment',
  checkIn: '/track',
  anu: '/chat',
};

/**
 * Home's "your first steps" list. Each undone step is a tap away; the card goes once every step is
 * done, or when she hides it.
 */
export function FirstStepsCard({ onEnableReminders }: { onEnableReminders: () => Promise<void> }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const guide = useGuide();
  const [remindersOn, setRemindersOn] = useState(notificationsGranted);

  const hidden = guide.seen('first-steps-hidden');

  // Home is where she comes back to after a check-in or a chat: pick those up when she does.
  useEffect(() => {
    if (hidden) return;
    void refreshUser().catch(() => undefined);
    const onFocus = () => setRemindersOn(notificationsGranted());
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidden]);

  if (!user || !user.onboardingCompleted || hidden) return null;

  const items = firstStepItems(user, remindersOn);
  const done = items.filter((item) => item.done).length;
  if (done === items.length) return null;

  const open = async (id: FirstStepId) => {
    if (id === 'reminders') {
      await onEnableReminders();
      setRemindersOn(notificationsGranted());
      return;
    }
    const route = ROUTES[id];
    if (route) navigate(route);
  };

  return (
    <article className="rounded-[20px] border border-border-default bg-surface-raised px-[18px] py-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Eyebrow tone="gold">{t('guide.firstSteps.eyebrow')}</Eyebrow>
          <p className="text-[19px] leading-[1.25] text-primary" style={{ fontFamily: SERIF, fontWeight: 500 }}>
            {t('guide.firstSteps.title')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => guide.markSeen('first-steps-hidden')}
          className="-mr-2 -mt-1 min-h-[44px] rounded-full px-3 text-[12.5px] font-semibold text-on-surface-variant"
          style={{ fontFamily: SANS }}
        >
          {t('guide.firstSteps.hide')}
        </button>
      </div>

      <div className="mt-2 flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-primary/10">
          <div
            className="h-full rounded-full bg-tertiary transition-[width] duration-500 motion-reduce:transition-none"
            style={{ width: `${(done / items.length) * 100}%` }}
          />
        </div>
        <span className="text-[12px] font-semibold text-on-surface-variant" style={{ fontFamily: SANS }}>
          {t('guide.firstSteps.progress', { done, total: items.length })}
        </span>
      </div>

      <ul className="mt-2">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              disabled={item.done}
              onClick={() => void open(item.id)}
              className="flex min-h-[48px] w-full items-center gap-3 py-1.5 text-left disabled:cursor-default"
            >
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                style={
                  item.done
                    ? { background: '#B8923C' }
                    : { border: '1.5px solid rgba(94, 53, 102, 0.35)' }
                }
              >
                {item.done && <Check size={14} strokeWidth={3} color="#FBF6F0" />}
              </span>
              <span
                className={`flex-1 text-[14.5px] ${item.done ? 'text-on-surface-variant line-through decoration-on-surface-variant/40' : 'font-semibold text-on-surface'}`}
                style={{ fontFamily: SANS }}
              >
                {t(`guide.firstSteps.items.${item.id}`)}
                <span className="sr-only">
                  {item.done ? ` — ${t('guide.firstSteps.doneA11y')}` : ''}
                </span>
              </span>
              {!item.done && <ChevronRight aria-hidden="true" size={18} className="text-primary" />}
            </button>
          </li>
        ))}
      </ul>
    </article>
  );
}
