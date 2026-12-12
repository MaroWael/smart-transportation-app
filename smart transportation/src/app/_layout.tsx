import { useEffect, useState } from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider, Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  useFonts,
  Inter_400Regular,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';

import { hydrateLanguage } from '@/i18n';

import { AuthProvider } from '@/context/auth-context';
import { AuthGuard } from '@/components/auth-guard';

void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const { i18n } = useTranslation();
  const [langReady, setLangReady] = useState(false);
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    void hydrateLanguage().finally(() => setLangReady(true));
  }, []);

  useEffect(() => {
    if (fontsLoaded && langReady) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, langReady]);

  // Keep native splash screen visible until Inter fonts & saved language are ready
  if (!fontsLoaded || !langReady) {
    return null;
  }

  const isRtl = i18n.language === 'ar';

  return (
    <View style={{ flex: 1, direction: isRtl ? 'rtl' : 'ltr' }}>
      <AuthProvider>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <AuthGuard>
            <Slot />
          </AuthGuard>
        </ThemeProvider>
      </AuthProvider>
    </View>
  );
}
