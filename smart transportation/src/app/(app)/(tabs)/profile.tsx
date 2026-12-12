import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { setAppLanguage, type SupportedLanguage } from '@/i18n';

import {
  Avatar,
  Badge,
  Button,
  Card,
  ListRow,
  Screen,
  Skeleton,
  TextField,
} from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { fontSize, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';

const ROLE_LABELS: Record<string, string> = {
  PASSENGER: 'profile.rolePassenger',
  STATION_EMPLOYEE: 'profile.roleStationEmployee',
  METRO_STAFF: 'profile.roleMetroStaff',
  BRT_STAFF: 'profile.roleBrtStaff',
  ADMIN: 'profile.roleAdmin',
};

export default function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { user, logout, updateProfile, status } = useAuth();

  const [submitting, setSubmitting] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'success' | 'error' | null>(
    null
  );
  const [rtlHintVisible, setRtlHintVisible] = useState(false);

  const currentLang: SupportedLanguage = i18n.language === 'ar' ? 'ar' : 'en';

  const handleLanguageSwitch = async (nextLang: SupportedLanguage) => {
    if (nextLang === currentLang) return;
    await setAppLanguage(nextLang);
  };
  const [editFullName, setEditFullName] = useState(user?.fullName ?? '');
  const [isEditingName, setIsEditingName] = useState(false);
  const [localFieldErrors, setLocalFieldErrors] = useState<Record<string, string>>({});

  const isLoading = status === 'loading';

  const roleKey = user?.role ? ROLE_LABELS[user.role] : null;
  const roleLabel = (roleKey ? t(roleKey as any) : t('profile.role')) as string;

  const memberSince = user?.createdAt
    ? new Intl.DateTimeFormat(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(new Date(user.createdAt))
    : null;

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

  const handleSave = async () => {
    setLocalFieldErrors({});
    setSaveStatus(null);

    const trimmed = editFullName.trim();
    if (!trimmed) {
      setFieldError('fullName', t('validation.required'));
      return;
    }
    if (trimmed.length < 2) {
      setFieldError('fullName', t('validation.fullNameTooShort'));
      return;
    }
    if (trimmed.length > 100) {
      setFieldError('fullName', t('validation.fullNameTooLong'));
      return;
    }

    setSubmitting(true);
    try {
      await updateProfile(trimmed);
      setSaveStatus('success');
      setIsEditingName(false);
    } catch {
      setSaveStatus('error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>
        {t('profile.title')}
      </Text>

      {/* Loading Skeleton State */}
      {isLoading ? (
        <View style={styles.contentGroup}>
          <Card style={styles.headerCard} contentStyle={styles.headerCardContent}>
            <Skeleton width={72} height={72} borderRadius={36} />
            <Skeleton width={180} height={24} style={styles.skeletonMargin} />
            <Skeleton width={220} height={16} style={styles.skeletonMarginSmall} />
            <Skeleton width={100} height={28} borderRadius={14} style={styles.skeletonMargin} />
          </Card>
          <Card style={styles.settingsCard} contentStyle={styles.cardPadding}>
            <Skeleton width="100%" height={48} style={styles.skeletonMarginSmall} />
            <Skeleton width="100%" height={48} />
          </Card>
        </View>
      ) : !user ? (
        /* Error fallback state */
        <Card style={styles.headerCard} contentStyle={styles.headerCardContent}>
          <Text style={[styles.errorSubdued, { color: theme.textSecondary }]}>
            {t('errors.somethingWentWrong')}
          </Text>
        </Card>
      ) : (
        /* Authenticated Profile Content */
        <View style={styles.contentGroup}>
          {/* Header Card: Initials Avatar, Name, Email, Role, Member Since */}
          <Card style={styles.headerCard} contentStyle={styles.headerCardContent}>
            <Avatar name={user.fullName ?? user.email} size={72} />

            <Text style={[styles.nameText, { color: theme.textPrimary }]}>
              {user.fullName || t('profile.fullName')}
            </Text>

            <Text style={[styles.emailText, { color: theme.textSecondary }]}>
              {user.email}
            </Text>

            <View style={styles.badgeRow}>
              <Badge label={roleLabel} variant="accent" size="sm" />
            </View>

            {memberSince ? (
              <Text style={[styles.memberSinceText, { color: theme.textSecondary }]}>
                {t('profile.memberSince')}: {memberSince}
              </Text>
            ) : null}
          </Card>

          {/* Settings Section: Edit name, Language, Logout */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
              {t('profile.settings')}
            </Text>

            <Card style={styles.settingsCard} contentStyle={styles.cardPadding}>
              {/* Row 1: Edit Name */}
              <ListRow
                title={t('profile.editName')}
                subtitle={user.fullName}
                leading={
                  <Ionicons name="person-outline" size={20} color={theme.primary} />
                }
                onPress={() => {
                  setIsEditingName((prev) => !prev);
                  setEditFullName(user.fullName ?? '');
                  setSaveStatus(null);
                }}
              />

              {/* Inline Edit Name Form Drawer */}
              {isEditingName ? (
                <View
                  style={[
                    styles.editDrawer,
                    {
                      borderTopColor: theme.surfaceAlt,
                      backgroundColor: theme.surface,
                    },
                  ]}
                >
                  <TextField
                    label={t('profile.editFullName')}
                    value={editFullName}
                    onChangeText={(text) => {
                      setEditFullName(text);
                      clearFieldError('fullName');
                    }}
                    placeholder={t('auth.fullNamePlaceholder')}
                    error={localFieldErrors.fullName}
                    autoCapitalize="words"
                    accessibilityLabel={t('profile.editFullName')}
                  />

                  {saveStatus === 'error' ? (
                    <Text
                      style={[styles.statusError, { color: theme.error }]}
                      accessibilityLabel={t('errors.somethingWentWrong')}
                    >
                      {t('errors.somethingWentWrong')}
                    </Text>
                  ) : null}

                  <View style={styles.editActionsRow}>
                    <Button
                      variant="ghost"
                      onPress={() => {
                        setIsEditingName(false);
                        setEditFullName(user.fullName ?? '');
                        setLocalFieldErrors({});
                      }}
                      style={styles.cancelBtn}
                    >
                      {t('common.cancel')}
                    </Button>
                    <Button
                      loading={submitting}
                      disabled={submitting}
                      onPress={handleSave}
                      style={styles.saveBtn}
                    >
                      {t('common.save')}
                    </Button>
                  </View>
                </View>
              ) : null}

              {saveStatus === 'success' && !isEditingName ? (
                <View style={styles.statusSuccessWrapper}>
                  <Text style={[styles.statusSuccess, { color: theme.success }]}>
                    {t('profile.updateSuccess')}
                  </Text>
                </View>
              ) : null}

              <View style={[styles.rowDivider, { backgroundColor: theme.surfaceAlt }]} />

              {/* Row 2: Live Language Switcher (English | العربية) */}
              <ListRow
                title={t('profile.language')}
                leading={
                  <Ionicons name="globe-outline" size={20} color={theme.primary} />
                }
                trailing={
                  <View
                    style={[
                      styles.langSwitchWrap,
                      { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
                    ]}
                  >
                    {(
                      [
                        { code: 'en', label: 'EN' },
                        { code: 'ar', label: 'عربي' },
                      ] as const
                    ).map((opt) => {
                      const active = currentLang === opt.code;
                      return (
                        <Pressable
                          key={opt.code}
                          accessibilityRole="button"
                          onPress={() => void handleLanguageSwitch(opt.code)}
                          style={[
                            styles.langPill,
                            active && { backgroundColor: theme.primary },
                          ]}
                        >
                          <Text
                            style={[
                              styles.langPillText,
                              { color: active ? '#FFFFFF' : theme.textSecondary },
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                }
              />

              {rtlHintVisible ? (
                <View style={styles.rtlHintWrap}>
                  <Text style={[styles.rtlHintText, { color: theme.primary }]}>
                    {t('profile.rtlRestartHint')}
                  </Text>
                </View>
              ) : null}

              <View style={[styles.rowDivider, { backgroundColor: theme.surfaceAlt }]} />

              {/* Row 3: Monthly & Quarterly Subscriptions (Passengers) */}
              {user.role === 'PASSENGER' ? (
                <>
                  <ListRow
                    title={
                      currentLang === 'ar'
                        ? 'الاشتراكات الشهرية والربع سنوية'
                        : 'Monthly & Quarterly Passes'
                    }
                    subtitle={
                      currentLang === 'ar'
                        ? 'اشتراكات مترو القاهرة والأتوبيس الترددي'
                        : 'Official Cairo Metro & Ring Road BRT plans'
                    }
                    leading={
                      <Ionicons
                        name="card-outline"
                        size={20}
                        color={theme.primary}
                      />
                    }
                    onPress={() => router.push('/subscriptions' as any)}
                  />
                  <View
                    style={[
                      styles.rowDivider,
                      { backgroundColor: theme.surfaceAlt },
                    ]}
                  />
                </>
              ) : null}

              {/* Row 4: Official Transit Rules & Fines */}
              <ListRow
                title={t('profile.rulesTitle')}
                subtitle={t('profile.rulesSubtitle')}
                leading={
                  <Ionicons
                    name="document-text-outline"
                    size={20}
                    color={theme.primary}
                  />
                }
                onPress={() => router.push('/rules' as any)}
              />
            </Card>
          </View>

          {/* Account Actions: Logout */}
          <View style={styles.section}>
            <Card style={styles.settingsCard} contentStyle={styles.cardPadding}>
              <ListRow
                title={t('profile.logoutDestructive')}
                leading={
                  <Ionicons name="log-out-outline" size={20} color={theme.error} />
                }
                destructive
                onPress={logout}
                accessibilityLabel={t('common.logout')}
              />
            </Card>
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screenTitle: {
    fontSize: fontSize.display,
    fontWeight: '700',
    letterSpacing: -0.6,
    marginBottom: spacing.lg,
  },
  contentGroup: {
    width: '100%',
  },
  headerCard: {
    width: '100%',
    marginBottom: spacing.xl,
  },
  headerCardContent: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  nameText: {
    fontSize: fontSize.title,
    fontWeight: '700',
    letterSpacing: -0.3,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  emailText: {
    fontSize: fontSize.body,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  badgeRow: {
    marginTop: spacing.md,
    alignItems: 'center',
  },
  memberSinceText: {
    fontSize: fontSize.caption,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    fontSize: fontSize.label,
    fontWeight: '600',
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  settingsCard: {
    width: '100%',
  },
  cardPadding: {
    paddingVertical: spacing.xs,
    paddingHorizontal: 0,
  },
  rowDivider: {
    height: 1,
    marginHorizontal: spacing.md,
  },
  langSwitchWrap: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 999,
    borderWidth: 1,
    gap: 2,
  },
  langPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  langPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  rtlHintWrap: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  rtlHintText: {
    fontSize: 12,
    fontWeight: '500',
  },
  editDrawer: {
    borderTopWidth: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  editActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  cancelBtn: {
    height: 48,
    paddingHorizontal: spacing.md,
  },
  saveBtn: {
    height: 48,
    minWidth: 100,
  },
  statusError: {
    fontSize: fontSize.caption,
    marginBottom: spacing.sm,
  },
  statusSuccessWrapper: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  statusSuccess: {
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  skeletonMargin: {
    marginTop: spacing.md,
  },
  skeletonMarginSmall: {
    marginTop: spacing.xs,
  },
  errorSubdued: {
    fontSize: fontSize.body,
    textAlign: 'center',
  },
});
