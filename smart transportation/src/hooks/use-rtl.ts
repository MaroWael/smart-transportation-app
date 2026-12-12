import { I18nManager } from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * Deterministic RTL layout hook that works identically:
 * - On live language switch (before native I18nManager reload)
 * - After native reload (when I18nManager.isRTL === true)
 * - Inside Stack screens, Modals, FlatLists, and ScrollViews on Android & iOS
 *
 * Avoids CSS `direction: 'rtl'` inconsistencies and double-flip bugs.
 */
export function useRtl() {
  const { i18n } = useTranslation();
  const isRtl = i18n.language === 'ar';
  const needsFlip = isRtl !== I18nManager.isRTL;

  return {
    isRtl,
    needsFlip,
    rowDirection: (needsFlip ? 'row-reverse' : 'row') as 'row' | 'row-reverse',
    textAlign: (isRtl ? 'right' : 'left') as 'right' | 'left',
    oppositeTextAlign: (isRtl ? 'left' : 'right') as 'right' | 'left',
    writingDirection: (isRtl ? 'rtl' : 'ltr') as 'rtl' | 'ltr',
    alignStart: (needsFlip ? 'flex-end' : 'flex-start') as 'flex-start' | 'flex-end',
    alignEnd: (needsFlip ? 'flex-start' : 'flex-end') as 'flex-start' | 'flex-end',
  };
}
