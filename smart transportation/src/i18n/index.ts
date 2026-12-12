import { I18nManager, Platform } from 'react-native';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getLocales } from 'expo-localization';

import en from '@/i18n/locales/en.json';
import ar from '@/i18n/locales/ar.json';
import { storage } from '@/lib/storage';

export const SUPPORTED_LANGUAGES = ['en', 'ar'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

type EnLocales = typeof en;

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: {
      translation: EnLocales;
    };
  }
}

const detectedLanguage = getLocales()[0]?.languageTag?.split('-')[0] ?? 'en';
const initialLanguage: SupportedLanguage = SUPPORTED_LANGUAGES.includes(
  detectedLanguage as SupportedLanguage
)
  ? (detectedLanguage as SupportedLanguage)
  : 'en';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ar: { translation: ar },
  },
  lng: initialLanguage,
  fallbackLng: 'en',
  supportedLngs: SUPPORTED_LANGUAGES,
  defaultNS: 'translation',
  ns: ['translation'],
  interpolation: {
    escapeValue: false,
  },
});

function applyDirection(lang: SupportedLanguage): boolean {
  const shouldBeRtl = lang === 'ar';
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = shouldBeRtl ? 'rtl' : 'ltr';
      document.documentElement.lang = lang;
    }
    return false;
  }

  I18nManager.allowRTL(true);
  const changed = I18nManager.isRTL !== shouldBeRtl;
  if (changed) {
    I18nManager.forceRTL(shouldBeRtl);
  }
  return changed;
}

/**
 * Hydrates persisted user language preference on app boot.
 */
export async function hydrateLanguage(): Promise<SupportedLanguage> {
  const saved = await storage.getLanguage();
  const target: SupportedLanguage = saved ?? initialLanguage;
  if (i18n.language !== target) {
    await i18n.changeLanguage(target);
  }
  applyDirection(target);
  return target;
}

/**
 * Switches app language live, persists preference, and configures RTL.
 * Returns whether a native app reload is needed to flip native RTL layout.
 */
export async function setAppLanguage(
  lang: SupportedLanguage
): Promise<{ needsRestart: boolean }> {
  await storage.setLanguage(lang);
  await i18n.changeLanguage(lang);
  const needsRestart = applyDirection(lang);
  return { needsRestart };
}

export default i18n;
