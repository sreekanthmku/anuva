import type { GuideKey } from '@anuva/shared';
import { useTranslation } from 'react-i18next';
import { useGuide } from './useGuide';

const SERIF = '"Fraunces", serif';
const SANS = '"Mulish", sans-serif';

type TipKey = Extract<GuideKey, `tip-${string}`>;

/**
 * ANU's one-line hello the first time she opens a screen. Inline, not a popup: it sits at the top
 * of the page and goes for good once she taps "Got it".
 */
export function FirstVisitTip({ tip, className = 'px-3 pt-3' }: { tip: TipKey; className?: string }) {
  const { t } = useTranslation();
  const { seen, markSeen } = useGuide();
  if (seen(tip)) return null;

  const name = tip.slice('tip-'.length);

  return (
    <div className={className}>
      <aside
        aria-labelledby={`tip-${name}-title`}
        className="flex items-start gap-3 rounded-[18px] bg-primary-container px-4 py-3.5"
      >
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface">
          <img src="/anu.png" alt="" className="h-6 w-6 object-contain" />
        </span>
        <div className="min-w-0 flex-1">
          <p
            id={`tip-${name}-title`}
            className="text-[15.5px] leading-[1.3] text-primary"
            style={{ fontFamily: SERIF, fontWeight: 500 }}
          >
            {t(`guide.tips.${name}.title`)}
          </p>
          <p className="mt-1 text-[13px] leading-[1.5] text-on-surface-variant" style={{ fontFamily: SANS }}>
            {t(`guide.tips.${name}.body`)}
          </p>
          <button
            type="button"
            onClick={() => markSeen(tip)}
            className="-ml-1 mt-1 min-h-[44px] rounded-full px-1 text-[13px] font-semibold text-primary"
            style={{ fontFamily: SANS }}
          >
            {t('guide.tips.gotIt')}
          </button>
        </div>
      </aside>
    </div>
  );
}
