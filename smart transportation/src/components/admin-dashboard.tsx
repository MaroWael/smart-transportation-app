import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';

import { Avatar, Card, Screen } from '@/components/ui';
import { TransitLoadingScreen } from '@/components/transit-loading-screen';
import { fontFamily, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { ApiError } from '@/lib/api';
import {
  AdminStats,
  fetchAdminStats,
  fetchTrafficOverview,
  TrafficOverview,
} from '@/lib/transport-api';

function formatCompactNumber(value: number | undefined | null): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  if (value >= 1_000_000) {
    const num = value / 1_000_000;
    return `${num >= 10 ? Math.round(num) : num.toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (value >= 1_000) {
    const num = value / 1_000;
    return `${num >= 10 ? Math.round(num) : num.toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(value);
}

function formatTrafficMood(
  summary?: { high: number; moderate: number; low: number } | null
): string {
  if (!summary) return 'Ring Road live';
  if (summary.high > 0 && summary.moderate > 0) {
    return `${summary.high} High · ${summary.moderate} Medium`;
  }
  if (summary.high > 0) {
    return `${summary.high} High · ${summary.low} Low`;
  }
  if (summary.moderate > 0) {
    return `${summary.moderate} Medium · ${summary.low} Low`;
  }
  return 'All Low';
}

function SpringTile({
  children,
  onPress,
  style,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  onPress: () => void;
  style?: any;
  accessibilityLabel?: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;

  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        onPressIn={() =>
          Animated.spring(scale, {
            toValue: 0.965,
            tension: 280,
            friction: 18,
            useNativeDriver: true,
          }).start()
        }
        onPressOut={() =>
          Animated.spring(scale, {
            toValue: 1,
            tension: 240,
            friction: 15,
            useNativeDriver: true,
          }).start()
        }
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

export function AdminDashboard() {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.language === 'ar';
  const theme = useTheme();
  const router = useRouter();

  const translatePeriod = (raw?: string): string => {
    switch (raw) {
      case 'Morning Rush':
        return t('admin.periodMorningRush');
      case 'Afternoon Rush':
        return t('admin.periodAfternoonRush');
      case 'Weekend Traffic':
        return t('admin.periodWeekendTraffic');
      case 'Thursday Evening':
        return t('admin.periodThursdayEvening');
      case 'Night Traffic':
        return t('admin.periodNightTraffic');
      case 'Evening Traffic':
        return t('admin.periodEveningTraffic');
      case 'Midday Traffic':
        return t('admin.periodMiddayTraffic');
      default:
        return raw ?? t('admin.metroBrtTraffic');
    }
  };

  const formatLocalizedTrafficMood = (
    summary?: { high: number; moderate: number; low: number } | null
  ): string => {
    if (!summary) return t('admin.metroBrtTraffic');
    if (summary.high > 0 && summary.moderate > 0) {
      return t('admin.trafficHighMed', {
        high: summary.high,
        med: summary.moderate,
      });
    }
    if (summary.high > 0) {
      return t('admin.trafficHighLow', {
        high: summary.high,
        low: summary.low,
      });
    }
    if (summary.moderate > 0) {
      return t('admin.trafficMedLow', {
        med: summary.moderate,
        low: summary.low,
      });
    }
    return t('admin.trafficAllLow');
  };
  const { user, token, logout } = useAuth();

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [traffic, setTraffic] = useState<TrafficOverview | null>(null);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const isInitialLoading = Boolean(user?.id && loadedUserId !== user.id);

  // Staggered entrance + calm live dot breathing
  const enterHeader = useRef(new Animated.Value(0)).current;
  const enterHero = useRef(new Animated.Value(0)).current;
  const enterGrid = useRef(new Animated.Value(0)).current;
  const liveDotOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isInitialLoading) return;
    enterHeader.setValue(0);
    enterHero.setValue(0);
    enterGrid.setValue(0);

    Animated.stagger(70, [
      Animated.spring(enterHeader, {
        toValue: 1,
        tension: 75,
        friction: 12,
        useNativeDriver: true,
      }),
      Animated.spring(enterHero, {
        toValue: 1,
        tension: 72,
        friction: 11,
        useNativeDriver: true,
      }),
      Animated.spring(enterGrid, {
        toValue: 1,
        tension: 72,
        friction: 11,
        useNativeDriver: true,
      }),
    ]).start();

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(liveDotOpacity, {
          toValue: 0.25,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(liveDotOpacity, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [isInitialLoading, enterHeader, enterHero, enterGrid, liveDotOpacity]);

  const loadSummary = useCallback(async () => {
    if (!token || !user?.id) return;
    const targetUserId = user.id;
    try {
      const [statsRes, trafficRes] = await Promise.all([
        fetchAdminStats(token),
        fetchTrafficOverview(token),
      ]);
      setStats(statsRes);
      setTraffic(trafficRes);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
    } finally {
      setLoadedUserId(targetUserId);
    }
  }, [token, user?.id, logout]);

  useFocusEffect(
    useCallback(() => {
      void loadSummary();
    }, [loadSummary])
  );

  const sectionAnim = (anim: Animated.Value) => ({
    opacity: anim,
    transform: [
      {
        translateY: anim.interpolate({
          inputRange: [0, 1],
          outputRange: [14, 0],
        }),
      },
    ],
  });

  if (isInitialLoading) {
    return (
      <Modal
        visible
        transparent={false}
        animationType="none"
        statusBarTranslucent
      >
        <TransitLoadingScreen
          isAdmin
          userName={user?.fullName ?? undefined}
        />
      </Modal>
    );
  }

  const firstName = user?.fullName?.trim()?.split(/\s+/)?.[0] ?? 'Admin';

  return (
    <Screen scrollable contentContainerStyle={styles.dashboardScrollContent}>
      {/* Top Executive Header */}
      <Animated.View style={[styles.topHeader, sectionAnim(enterHeader)]}>
        <View style={{ flex: 1 }}>
          <View style={styles.rolePillRow}>
            <View style={[styles.rolePill, { backgroundColor: theme.accentSoft }]}>
              <Ionicons name="shield-checkmark" size={11} color={theme.primary} />
              <Text style={[styles.rolePillText, { color: theme.primary }]}>
                {t('admin.commandCenter')}
              </Text>
            </View>
          </View>
          <Text style={[styles.greetingTitle, { color: theme.textPrimary }]}>
            {t('home.greeting', { name: firstName })}
          </Text>
          <Text style={[styles.greetingSub, { color: theme.textSecondary }]}>
            {t('admin.operations')}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(app)/(tabs)/profile' as any)}
        >
          <Avatar name={user?.fullName ?? user?.email ?? ''} size={46} />
        </Pressable>
      </Animated.View>

      {/* Hero Telemetry Card */}
      <Animated.View style={[styles.heroWrap, sectionAnim(enterHero)]}>
        <View style={[styles.heroCard, { backgroundColor: theme.primary }]}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroStatusPill}>
              <Animated.View
                style={[styles.heroLiveDot, { opacity: liveDotOpacity }]}
              />
              <Text style={styles.heroStatusText}>{t('admin.networkLive')}</Text>
            </View>
            <Text style={styles.heroPeriod} numberOfLines={1}>
              {translatePeriod(traffic?.context.periodLabel)}
            </Text>
          </View>

          <View style={styles.kpiGrid}>
            <View style={styles.kpiTile}>
              <View style={styles.kpiTileHeader}>
                <Ionicons name="people" size={14} color="#93C5FD" />
                <Text style={styles.kpiLabel} numberOfLines={1}>
                  {t('admin.users')}
                </Text>
              </View>
              <Text
                style={styles.kpiValue}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {formatCompactNumber(stats?.users.total)}
              </Text>
              <Text style={styles.kpiMeta} numberOfLines={1}>
                {stats
                  ? t('admin.ridersStaff', {
                      riders: formatCompactNumber(stats.users.passengers),
                      staff: formatCompactNumber(stats.users.stationEmployees),
                    })
                  : t('common.loading')}
              </Text>
            </View>

            <View style={styles.kpiTile}>
              <View style={styles.kpiTileHeader}>
                <Ionicons name="ticket" size={14} color="#86EFAC" />
                <Text style={styles.kpiLabel} numberOfLines={1}>
                  {t('admin.tickets')}
                </Text>
              </View>
              <Text
                style={styles.kpiValue}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {formatCompactNumber(stats?.bookings.confirmed)}
              </Text>
              <Text style={styles.kpiMeta} numberOfLines={1}>
                {stats
                  ? t('admin.totalBookings', {
                      count: formatCompactNumber(stats.bookings.total),
                    })
                  : t('common.loading')}
              </Text>
            </View>

            <View style={styles.kpiTile}>
              <View style={styles.kpiTileHeader}>
                <Ionicons name="cash" size={14} color="#FDE68A" />
                <Text style={styles.kpiLabel} numberOfLines={1}>
                  {t('admin.revenue')}
                </Text>
              </View>
              <View style={styles.kpiValueRow}>
                <Text
                  style={styles.kpiValue}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                >
                  {formatCompactNumber(stats?.revenue.totalEgp)}
                </Text>
                {stats ? (
                  <Text style={styles.kpiUnit}>{t('admin.egp')}</Text>
                ) : null}
              </View>
              <Text style={styles.kpiMeta} numberOfLines={1}>
                {stats
                  ? t('admin.gateScans', {
                      count: formatCompactNumber(stats.validations.total),
                    })
                  : t('common.loading')}
              </Text>
            </View>

            <View style={styles.kpiTile}>
              <View style={styles.kpiTileHeader}>
                <Ionicons name="pulse" size={14} color="#FCA5A5" />
                <Text style={styles.kpiLabel} numberOfLines={1}>
                  {t('admin.traffic')}
                </Text>
              </View>
              <Text
                style={styles.kpiValue}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {formatCompactNumber(stats?.trafficSegments)}
              </Text>
              <Text style={styles.kpiMeta} numberOfLines={1}>
                {formatLocalizedTrafficMood(traffic?.summary)}
              </Text>
            </View>
          </View>
        </View>
      </Animated.View>

      {/* Clean Uniform 3x2 Control Modules Grid */}
      <Animated.View style={[styles.section, sectionAnim(enterGrid)]}>
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
          {t('admin.controlModules')}
        </Text>

        <View style={styles.gridWrap}>
          {/* Row 1: Fare Pricing & Traffic Monitor */}
          <View style={styles.gridRow}>
            <SpringTile
              onPress={() => router.push('/admin?section=fares' as any)}
              accessibilityLabel="Manage Fare Pricing"
              style={styles.gridCell}
            >
              <Card style={styles.hubCard} contentStyle={styles.hubCardContent}>
                <View style={styles.hubTopRow}>
                  <View
                    style={[styles.hubIconWrap, { backgroundColor: '#DBEAFE' }]}
                  >
                    <Ionicons name="pricetag" size={18} color="#0B4F8A" />
                  </View>
                  <Ionicons
                    name={isRtl ? 'chevron-back' : 'chevron-forward'}
                    size={15}
                    color={theme.textSecondary}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.hubTitle, { color: theme.textPrimary }]}
                >
                  {t('admin.farePricing')}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.hubSub, { color: theme.textSecondary }]}
                >
                  {stats
                    ? t('admin.activeTiers', { count: stats.activeFareRules })
                    : t('admin.editMetroBrt')}
                </Text>
              </Card>
            </SpringTile>

            <SpringTile
              onPress={() => router.push('/admin?section=traffic' as any)}
              accessibilityLabel="Open Traffic Monitor"
              style={styles.gridCell}
            >
              <Card style={styles.hubCard} contentStyle={styles.hubCardContent}>
                <View style={styles.hubTopRow}>
                  <View
                    style={[styles.hubIconWrap, { backgroundColor: '#FEF3C7' }]}
                  >
                    <Ionicons name="pulse" size={18} color="#D97706" />
                  </View>
                  <Ionicons
                    name={isRtl ? 'chevron-back' : 'chevron-forward'}
                    size={15}
                    color={theme.textSecondary}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.hubTitle, { color: theme.textPrimary }]}
                >
                  {t('admin.trafficMonitor')}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.hubSub, { color: theme.textSecondary }]}
                >
                  {formatLocalizedTrafficMood(traffic?.summary)}
                </Text>
              </Card>
            </SpringTile>
          </View>

          {/* Row 2: Users & Access + Live Map */}
          <View style={styles.gridRow}>
            <SpringTile
              onPress={() => router.push('/admin?section=users' as any)}
              accessibilityLabel="Manage Users and Access"
              style={styles.gridCell}
            >
              <Card style={styles.hubCard} contentStyle={styles.hubCardContent}>
                <View style={styles.hubTopRow}>
                  <View
                    style={[styles.hubIconWrap, { backgroundColor: '#EDE9FE' }]}
                  >
                    <Ionicons name="people" size={18} color="#7C3AED" />
                  </View>
                  <Ionicons
                    name={isRtl ? 'chevron-back' : 'chevron-forward'}
                    size={15}
                    color={theme.textSecondary}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.hubTitle, { color: theme.textPrimary }]}
                >
                  {t('admin.usersAccess')}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.hubSub, { color: theme.textSecondary }]}
                >
                  {stats
                    ? stats.users.blocked > 0
                      ? t('admin.accountsBlocked', {
                          total: formatCompactNumber(stats.users.total),
                          blocked: stats.users.blocked,
                        })
                      : t('admin.accountsCount', {
                          count: formatCompactNumber(stats.users.total),
                        })
                    : t('admin.usersAccess')}
                </Text>
              </Card>
            </SpringTile>

            <SpringTile
              onPress={() => router.push('/map' as any)}
              accessibilityLabel="Open Live Transit Map"
              style={styles.gridCell}
            >
              <Card style={styles.hubCard} contentStyle={styles.hubCardContent}>
                <View style={styles.hubTopRow}>
                  <View
                    style={[styles.hubIconWrap, { backgroundColor: '#DCFCE7' }]}
                  >
                    <Ionicons name="map" size={18} color="#16A34A" />
                  </View>
                  <Animated.View
                    style={[styles.hubLiveDot, { opacity: liveDotOpacity }]}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.hubTitle, { color: theme.textPrimary }]}
                >
                  {t('admin.liveMap')}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.hubSub, { color: theme.textSecondary }]}
                >
                  {t('admin.metroBrtTraffic')}
                </Text>
              </Card>
            </SpringTile>
          </View>

          {/* Row 3: Audit Log + Rules & Fines */}
          <View style={styles.gridRow}>
            <SpringTile
              onPress={() => router.push('/admin?section=audit' as any)}
              accessibilityLabel="Open Bookings and Gate Audit"
              style={styles.gridCell}
            >
              <Card style={styles.hubCard} contentStyle={styles.hubCardContent}>
                <View style={styles.hubTopRow}>
                  <View
                    style={[styles.hubIconWrap, { backgroundColor: '#E0F2FE' }]}
                  >
                    <Ionicons name="receipt" size={18} color="#0284C7" />
                  </View>
                  <Ionicons
                    name={isRtl ? 'chevron-back' : 'chevron-forward'}
                    size={15}
                    color={theme.textSecondary}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.hubTitle, { color: theme.textPrimary }]}
                >
                  {t('admin.auditLog')}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.hubSub, { color: theme.textSecondary }]}
                >
                  {t('admin.bookingsScans')}
                </Text>
              </Card>
            </SpringTile>

            <SpringTile
              onPress={() => router.push('/admin?section=rules' as any)}
              accessibilityLabel="Manage Transit Rules and Fines"
              style={styles.gridCell}
            >
              <Card style={styles.hubCard} contentStyle={styles.hubCardContent}>
                <View style={styles.hubTopRow}>
                  <View
                    style={[styles.hubIconWrap, { backgroundColor: '#FEE2E2' }]}
                  >
                    <Ionicons name="document-text" size={18} color="#DC2626" />
                  </View>
                  <Ionicons
                    name={isRtl ? 'chevron-back' : 'chevron-forward'}
                    size={15}
                    color={theme.textSecondary}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.hubTitle, { color: theme.textPrimary }]}
                >
                  {t('admin.rulesFines')}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.hubSub, { color: theme.textSecondary }]}
                >
                  {t('admin.editMetroBrt')}
                </Text>
              </Card>
            </SpringTile>
          </View>

          {/* Featured Full-Width Subscriptions Management Module */}
          <SpringTile
            onPress={() => router.push('/admin?section=subscriptions' as any)}
            accessibilityLabel={
              isRtl
                ? 'إدارة الاشتراكات الشهرية والربع سنوية'
                : 'Manage Monthly and Quarterly Subscriptions'
            }
            style={styles.subModuleWrap}
          >
            <View style={styles.subModuleCard}>
              <View style={styles.subModuleIconWrap}>
                <Ionicons name="card" size={20} color="#FDE68A" />
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.subModuleTitle}>
                  {isRtl
                    ? 'الاشتراكات الشهرية والربع سنوية'
                    : 'Monthly & Quarterly Subscriptions'}
                </Text>
                <Text numberOfLines={1} style={styles.subModuleSub}>
                  {stats?.subscriptions
                    ? isRtl
                      ? `${stats.subscriptions.active} اشتراك نشط · ${stats.subscriptions.plans} خطة رسمية`
                      : `${stats.subscriptions.active} active passes · ${stats.subscriptions.plans} official plans`
                    : isRtl
                      ? 'إدارة أسعار اشتراكات المترو والترددي'
                      : 'Manage official Metro & BRT pass pricing'}
                </Text>
              </View>
              <Ionicons
                name={isRtl ? 'chevron-back' : 'chevron-forward'}
                size={18}
                color="#FDE68A"
              />
            </View>
          </SpringTile>
        </View>
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  dashboardScrollContent: {
    paddingBottom: spacing.lg,
  },
  subModuleWrap: {
    width: '100%',
    marginTop: 2,
  },
  subModuleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#0F172A',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 14,
    shadowColor: '#0F172A',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  subModuleIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(253, 230, 138, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subModuleTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  subModuleSub: {
    fontFamily: fontFamily.regular,
    fontSize: 11.5,
    color: 'rgba(255, 255, 255, 0.78)',
    marginTop: 2,
    includeFontPadding: false,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  rolePillRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  rolePillText: {
    fontFamily: fontFamily.bold,
    fontSize: 10,
    includeFontPadding: false,
  },
  greetingTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 22,
    includeFontPadding: false,
  },
  greetingSub: {
    fontFamily: fontFamily.regular,
    fontSize: 12.5,
    marginTop: 1,
    includeFontPadding: false,
  },
  heroWrap: {
    marginBottom: spacing.md,
  },
  heroCard: {
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 14,
    shadowColor: '#0B4F8A',
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  heroStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroLiveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#4ADE80',
  },
  heroStatusText: {
    fontFamily: fontFamily.bold,
    fontSize: 10,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  heroPeriod: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
    flexShrink: 1,
    includeFontPadding: false,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiTile: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: 'rgba(255,255,255,0.11)',
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  kpiTileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  kpiValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  kpiValue: {
    fontFamily: fontFamily.bold,
    fontSize: 23,
    color: '#FFFFFF',
    letterSpacing: -0.4,
    flexShrink: 1,
  },
  kpiUnit: {
    fontFamily: fontFamily.semiBold,
    fontSize: 11,
    color: 'rgba(255,255,255,0.72)',
    letterSpacing: 0.4,
  },
  kpiLabel: {
    fontFamily: fontFamily.semiBold,
    fontSize: 11,
    color: 'rgba(255,255,255,0.82)',
    letterSpacing: 0.3,
  },
  kpiMeta: {
    fontFamily: fontFamily.regular,
    fontSize: 11,
    color: 'rgba(255,255,255,0.72)',
    marginTop: 2,
  },
  section: {
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontFamily: fontFamily.semiBold,
    fontSize: 11.5,
    letterSpacing: 0.6,
    marginBottom: spacing.sm,
  },
  gridWrap: {
    gap: spacing.sm,
  },
  gridRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  gridCell: {
    flex: 1,
  },
  hubCard: {
    width: '100%',
  },
  hubCardContent: {
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  hubTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  hubIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hubLiveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#16A34A',
  },
  hubTitle: {
    fontFamily: fontFamily.semiBold,
    fontSize: 14.5,
    letterSpacing: -0.2,
  },
  hubSub: {
    fontFamily: fontFamily.regular,
    fontSize: 11.5,
    marginTop: 2,
  },
  auditBarWrap: {
    marginTop: spacing.sm,
  },
  auditCard: {
    width: '100%',
  },
  auditCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },
  auditIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  auditTitle: {
    fontFamily: fontFamily.semiBold,
    fontSize: 14.5,
  },
  auditSub: {
    fontFamily: fontFamily.regular,
    fontSize: 11.5,
    marginTop: 1,
  },
});
