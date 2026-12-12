import { Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/hooks/use-theme';
import { fontSize, fontFamily } from '@/constants/theme';

export type WordmarkProps = {
  style?: Parameters<typeof Text>[0]['style'];
};

/**
 * 2026 App Wordmark: t('common.appName') in bold brand primary with tight letter-spacing.
 */
export function Wordmark({ style }: WordmarkProps) {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.language === 'ar';
  const theme = useTheme();

  return (
    <Text
      style={[
        styles.wordmark,
        {
          color: theme.primary,
          fontSize: fontSize.title,
          letterSpacing: isRtl ? 0 : -0.6,
        },
        style,
      ]}
    >
      {t('common.appName')}
    </Text>
  );
}

const styles = StyleSheet.create({
  wordmark: {
    fontFamily: fontFamily.bold,
    fontWeight: '700',
  },
});
