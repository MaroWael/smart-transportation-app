import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Link } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { BrandHeader, Button, Card, Screen, TextField, type TextInputRef } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useRtl } from '@/hooks/use-rtl';
import { fontFamily, fontSize, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { setAppLanguage, type SupportedLanguage } from '@/i18n';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+$/;

export default function RegisterScreen() {
  const { t, i18n } = useTranslation();
  const currentLang: SupportedLanguage = i18n.language === 'ar' ? 'ar' : 'en';
  const { isRtl, rowDirection, textAlign } = useRtl();
  const theme = useTheme();
  const { register, error: apiErrorKey, fieldErrors: apiFieldErrors } = useAuth();

  const handleSwitchLang = async (nextLang: SupportedLanguage) => {
    if (nextLang === currentLang) return;
    await setAppLanguage(nextLang);
  };

  const emailRef = useRef<TextInputRef>(null);
  const passwordRef = useRef<TextInputRef>(null);
  const confirmPasswordRef = useRef<TextInputRef>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localFieldErrors, setLocalFieldErrors] = useState<Record<string, string>>({});

  const mainError = apiErrorKey ? (t(apiErrorKey as any) as string) : null;
  const fullNameError = localFieldErrors.fullName ?? apiFieldErrors?.fullName?.[0];
  const emailError = localFieldErrors.email ?? apiFieldErrors?.email?.[0];
  const passwordError = localFieldErrors.password ?? apiFieldErrors?.password?.[0];
  const confirmPasswordError =
    localFieldErrors.confirmPassword ?? apiFieldErrors?.confirmPassword?.[0];

  const clearFieldError = (field: string) => {
    setLocalFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const setFieldError = (field: string, message: string) => {
    setLocalFieldErrors((prev) => ({ ...prev, [field]: message }));
  };

  const handleSubmit = async () => {
    setLocalFieldErrors({});

    let valid = true;
    if (!fullName) {
      setFieldError('fullName', t('validation.required'));
      valid = false;
    } else if (fullName.length < 2) {
      setFieldError('fullName', t('validation.fullNameTooShort'));
      valid = false;
    } else if (fullName.length > 100) {
      setFieldError('fullName', t('validation.fullNameTooLong'));
      valid = false;
    }
    if (!email) {
      setFieldError('email', t('validation.required'));
      valid = false;
    } else if (!EMAIL_REGEX.test(email)) {
      setFieldError('email', t('validation.invalidEmail'));
      valid = false;
    }
    if (!password) {
      setFieldError('password', t('validation.required'));
      valid = false;
    } else if (password.length < 8) {
      setFieldError('password', t('validation.passwordTooShort'));
      valid = false;
    } else if (password.length > 72) {
      setFieldError('password', t('validation.passwordTooLong'));
      valid = false;
    }
    if (!confirmPassword) {
      setFieldError('confirmPassword', t('validation.required'));
      valid = false;
    } else if (password !== confirmPassword) {
      setFieldError('confirmPassword', t('validation.passwordsDoNotMatch'));
      valid = false;
    }
    if (!valid) return;

    setSubmitting(true);
    try {
      await register(fullName, email, password);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen contentContainerStyle={styles.screenContent}>
      {/* Top Bar: Brand Header + Language Switcher */}
      <View style={[styles.topHeader, { flexDirection: rowDirection }]}>
        <BrandHeader />
        <View
          style={[
            styles.langPill,
            { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
          ]}
        >
          <Pressable
            onPress={() => handleSwitchLang('en')}
            style={[
              styles.langOption,
              currentLang === 'en' && { backgroundColor: theme.primary },
            ]}
          >
            <Text
              style={[
                styles.langOptionText,
                { color: currentLang === 'en' ? '#FFFFFF' : theme.textSecondary },
              ]}
            >
              EN
            </Text>
          </Pressable>
          <Pressable
            onPress={() => handleSwitchLang('ar')}
            style={[
              styles.langOption,
              currentLang === 'ar' && { backgroundColor: theme.primary },
            ]}
          >
            <Text
              style={[
                styles.langOptionText,
                { color: currentLang === 'ar' ? '#FFFFFF' : theme.textSecondary },
              ]}
            >
              عربي
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Hero Title */}
      <View style={styles.heroSection}>
        <Text
          style={[
            styles.title,
            {
              color: theme.textPrimary,
              letterSpacing: isRtl ? 0 : -0.6,
              textAlign: isRtl ? 'right' : 'left',
            },
          ]}
        >
          {t('auth.registerTitle')}
        </Text>
        <Text
          style={[
            styles.subtitle,
            {
              color: theme.textSecondary,
              textAlign: isRtl ? 'right' : 'left',
            },
          ]}
        >
          {t('auth.registerSubtitle')}
        </Text>
      </View>

      {/* Elevated Registration Form Card */}
      <Card style={styles.formCard} contentStyle={styles.formCardContent}>
        <TextField
          label={t('auth.fullName')}
          value={fullName}
          onChangeText={(text) => {
            setFullName(text);
            clearFieldError('fullName');
          }}
          placeholder={t('auth.fullNamePlaceholder')}
          leadingIcon="person-outline"
          autoCapitalize="words"
          autoComplete="name"
          returnKeyType="next"
          onSubmitEditing={() => emailRef.current?.focus()}
          accessibilityLabel={t('auth.fullName')}
          error={fullNameError}
        />

        <TextField
          label={t('auth.email')}
          inputRef={emailRef}
          value={email}
          onChangeText={(text) => {
            setEmail(text);
            clearFieldError('email');
          }}
          placeholder={t('auth.emailPlaceholder')}
          leadingIcon="mail-outline"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          accessibilityLabel={t('auth.email')}
          error={emailError}
        />

        <TextField
          label={t('auth.password')}
          inputRef={passwordRef}
          helper={t('validation.passwordTooShort')}
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            clearFieldError('password');
          }}
          placeholder={t('auth.passwordPlaceholder')}
          leadingIcon="lock-closed-outline"
          autoComplete="new-password"
          returnKeyType="next"
          onSubmitEditing={() => confirmPasswordRef.current?.focus()}
          secureTextEntry
          accessibilityLabel={t('auth.password')}
          error={passwordError}
        />

        <TextField
          label={t('auth.confirmPassword')}
          inputRef={confirmPasswordRef}
          value={confirmPassword}
          onChangeText={(text) => {
            setConfirmPassword(text);
            clearFieldError('confirmPassword');
          }}
          placeholder={t('auth.confirmPasswordPlaceholder')}
          leadingIcon="shield-checkmark-outline"
          autoComplete="new-password"
          onSubmitEditing={handleSubmit}
          returnKeyType="done"
          secureTextEntry
          accessibilityLabel={t('auth.confirmPassword')}
          error={confirmPasswordError}
        />

        {mainError ? (
          <View
            style={[
              styles.formErrorBanner,
              {
                flexDirection: rowDirection,
                backgroundColor: theme.errorSoft,
                borderRadius: theme.radius.input,
              },
            ]}
          >
            <Ionicons
              name="alert-circle-outline"
              size={18}
              color={theme.error}
            />
            <Text
              style={[
                styles.formError,
                {
                  color: theme.error,
                  textAlign,
                },
              ]}
              accessibilityLabel={mainError}
            >
              {mainError}
            </Text>
          </View>
        ) : null}

        <Button
          disabled={submitting}
          loading={submitting}
          onPress={handleSubmit}
          style={styles.submitButton}
        >
          {t('auth.register')}
        </Button>
      </Card>

      {/* Account Switch Footer */}
      <View style={styles.footerSection}>
        <Text style={[styles.footerPrompt, { color: theme.textSecondary }]}>
          {t('auth.alreadyRegistered')}
        </Text>
        <Link href="/login" asChild>
          <Button
            variant="secondary"
            accessibilityLabel={t('auth.login')}
            style={styles.switchButton}
          >
            {t('auth.login')}
          </Button>
        </Link>
      </View>

      <Text style={[styles.legalLine, { color: theme.textSecondary }]}>
        {t('auth.legalLine')}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl * 2,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
  },
  langPill: {
    flexDirection: 'row',
    direction: 'ltr',
    borderRadius: 999,
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  langOption: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  langOptionText: {
    fontFamily: fontFamily.bold,
    fontSize: 12,
    fontWeight: '700',
  },
  heroSection: {
    marginBottom: spacing.lg,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.display,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    lineHeight: 22,
  },
  formCard: {
    width: '100%',
    marginBottom: spacing.xl,
  },
  formCardContent: {
    padding: spacing.lg,
  },
  formErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  formError: {
    flex: 1,
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  submitButton: {
    width: '100%',
    marginTop: spacing.xs,
  },
  footerSection: {
    width: '100%',
    alignItems: 'center',
  },
  footerPrompt: {
    fontSize: fontSize.sm,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  switchButton: {
    width: '100%',
  },
  legalLine: {
    fontSize: fontSize.caption,
    marginTop: spacing.lg,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: spacing.sm,
  },
});
