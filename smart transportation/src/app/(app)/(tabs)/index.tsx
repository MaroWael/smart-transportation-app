import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { Screen, Card, Badge, Avatar } from '@/components/ui';
import { AdminDashboard } from '@/components/admin-dashboard';
import { TransitLoadingScreen } from '@/components/transit-loading-screen';
import { useTheme } from '@/hooks/use-theme';
import { fontFamily, fontSize, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { ApiError } from '@/lib/api';
import {
  BookingRecord,
  fetchMyBookings,
  fetchMySubscriptions,
  fetchTicketValidations,
  TicketValidationLogItem,
  UserSubscriptionItem,
} from '@/lib/transport-api';
import { localizeTransitText } from '@/lib/transit-ar';

/**
 * Lightweight 60fps spring-press wrapper for tactile card taps on Home.
 */
function SpringPressable({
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

  const handlePressIn = () => {
    Animated.spring(scale, {
      toValue: 0.965,
      tension: 280,
      friction: 18,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      tension: 240,
      friction: 15,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

export default function HomeScreen() {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.language === 'ar';
  const theme = useTheme();
  const { user, token, logout } = useAuth();
  const router = useRouter();
  const { height: windowHeight } = useWindowDimensions();

  // Adapt visible recent journeys to screen height so Home fits cleanly with zero scrolling
  const maxRecentVisible = windowHeight >= 940 ? 3 : windowHeight >= 680 ? 2 : 1;

  const isAdminOnly = user?.role === 'ADMIN';
  const isMetroStaff = user?.role === 'METRO_STAFF';
  const isBrtStaff = user?.role === 'BRT_STAFF';
  const isStaffOnly =
    user?.role === 'STATION_EMPLOYEE' || isMetroStaff || isBrtStaff;

  const [recentBookings, setRecentBookings] = useState<BookingRecord[]>([]);
  const [activeSub, setActiveSub] = useState<UserSubscriptionItem | null>(null);
  const [recentScans, setRecentScans] = useState<TicketValidationLogItem[]>([]);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const isInitialLoading = Boolean(
    user?.id && !isAdminOnly && loadedUserId !== user.id
  );

  // Calm green opacity-breathing live dot (starts once Home is mounted)
  const liveDotOpacity = useRef(new Animated.Value(1)).current;

  // Staggered RGB Metro dot wave + gentle CTA arrow nudge inside the Hero Card
  const dotWave1 = useRef(new Animated.Value(0)).current;
  const dotWave2 = useRef(new Animated.Value(0)).current;
  const dotWave3 = useRef(new Animated.Value(0)).current;
  const arrowNudge = useRef(new Animated.Value(0)).current;

  // Choreographed staggered section entrance (Header -> Hero -> Grid -> Recent)
  const enterHeader = useRef(new Animated.Value(0)).current;
  const enterHero = useRef(new Animated.Value(0)).current;
  const enterGrid = useRef(new Animated.Value(0)).current;
  const enterRecent = useRef(new Animated.Value(0)).current;

  // Catchy typewriter animation for Hero CTA (localized for EN & AR)
  const ctaPhrase1 = t('home.ctaPlanJourney');
  const ctaPhrase2 = t('home.ctaBookMetro');
  const ctaPhrase3 = t('home.ctaRideBrt');
  const [typedCta, setTypedCta] = useState(ctaPhrase1);
  const [cursorVisible, setCursorVisible] = useState(true);

  useEffect(() => {
    setTypedCta(ctaPhrase1);
  }, [ctaPhrase1]);

  useEffect(() => {
    if (isInitialLoading || isStaffOnly) return;

    const phrases = [ctaPhrase1, ctaPhrase2, ctaPhrase3];
    let phraseIdx = 0;
    let charIdx = phrases[0].length;
    let deleting = false;
    let timer: ReturnType<typeof setTimeout>;

    const tick = () => {
      const current = phrases[phraseIdx];
      if (!deleting) {
        if (charIdx < current.length) {
          charIdx++;
          setTypedCta(current.slice(0, charIdx));
          timer = setTimeout(tick, 68);
        } else {
          // Pause nicely on the completed phrase
          deleting = true;
          timer = setTimeout(tick, 2200);
        }
      } else {
        if (charIdx > 0) {
          charIdx--;
          setTypedCta(current.slice(0, charIdx));
          timer = setTimeout(tick, 38);
        } else {
          deleting = false;
          phraseIdx = (phraseIdx + 1) % phrases.length;
          timer = setTimeout(tick, 260);
        }
      }
    };

    timer = setTimeout(tick, 1800);
    const cursorInterval = setInterval(() => {
      setCursorVisible((prev) => !prev);
    }, 520);

    return () => {
      clearTimeout(timer);
      clearInterval(cursorInterval);
    };
  }, [isInitialLoading, isStaffOnly, ctaPhrase1, ctaPhrase2, ctaPhrase3]);

  useEffect(() => {
    if (isInitialLoading) return;
    liveDotOpacity.setValue(1);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(liveDotOpacity, {
          toValue: 0.2,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(liveDotOpacity, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const makeWave = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 420,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 420,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay(1400 - delay),
        ])
      );

    const arrowLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(1400),
        Animated.timing(arrowNudge, {
          toValue: 3.5,
          duration: 380,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(arrowNudge, {
          toValue: 0,
          duration: 380,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const w1 = makeWave(dotWave1, 0);
    const w2 = makeWave(dotWave2, 180);
    const w3 = makeWave(dotWave3, 360);

    loop.start();
    w1.start();
    w2.start();
    w3.start();
    arrowLoop.start();

    return () => {
      loop.stop();
      w1.stop();
      w2.stop();
      w3.stop();
      arrowLoop.stop();
    };
  }, [liveDotOpacity, dotWave1, dotWave2, dotWave3, arrowNudge, isInitialLoading]);

  // Reset cached state whenever a different user logs in
  useEffect(() => {
    if (user?.id && loadedUserId && loadedUserId !== user.id) {
      setRecentBookings([]);
      setActiveSub(null);
      setRecentScans([]);
      fadeAnim.setValue(0);
    }
  }, [user?.id, loadedUserId, fadeAnim]);

  const loadHomeData = useCallback(async () => {
    if (!token || !user?.id || isAdminOnly) return;
    const targetUserId = user.id;
    try {
      if (isStaffOnly) {
        const scans = await fetchTicketValidations(token);
        setRecentScans(scans);
      } else {
        const [data, subs] = await Promise.all([
          fetchMyBookings(token),
          fetchMySubscriptions(token).catch(() => [] as UserSubscriptionItem[]),
        ]);
        setRecentBookings(data.slice(0, 4));
        setActiveSub(subs.find((s) => s.status === 'ACTIVE') ?? null);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
    } finally {
      setLoadedUserId(targetUserId);
      setRefreshing(false);
    }
  }, [token, user?.id, isAdminOnly, isStaffOnly, logout]);

  useEffect(() => {
    if (!isInitialLoading) {
      enterHeader.setValue(0);
      enterHero.setValue(0);
      enterGrid.setValue(0);
      enterRecent.setValue(0);

      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }).start();

      Animated.stagger(75, [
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
        Animated.spring(enterRecent, {
          toValue: 1,
          tension: 72,
          friction: 11,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [isInitialLoading, fadeAnim, enterHeader, enterHero, enterGrid, enterRecent]);

  useFocusEffect(
    useCallback(() => {
      void loadHomeData();
    }, [loadHomeData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadHomeData();
  };

  // Dedicated Admin Command Center Home (no passenger booking/my-tickets clutter)
  if (isAdminOnly) {
    return <AdminDashboard />;
  }

  if (isInitialLoading) {
    return (
      <Modal
        visible
        transparent={false}
        animationType="none"
        statusBarTranslucent
      >
        <TransitLoadingScreen
          isStaff={isStaffOnly}
          userName={user?.fullName ?? undefined}
        />
      </Modal>
    );
  }

  const firstName = user?.fullName?.trim()?.split(/\s+/)?.[0] ?? '';
  const greeting = firstName
    ? t('home.greeting', { name: firstName })
    : t('home.greetingGuest');

  // Dedicated Station Employee Dashboard (Metro Gate Staff vs BRT Gate Staff)
  if (isStaffOnly) {
    const isValidScan = (res: string) =>
      res === 'CHECK_IN' || res === 'CHECK_OUT' || res === 'VALID';
    const validCount = recentScans.filter((s) => isValidScan(s.result)).length;
    const rejectedCount = recentScans.length - validCount;
    const staffAccent = isBrtStaff ? '#6D28D9' : theme.primary;
    const staffPillBg = isBrtStaff ? '#EDE9FE' : '#E0EEFA';
    const staffBadgeLabel = isMetroStaff
      ? t('home.staffBadgeMetro')
      : isBrtStaff
        ? t('home.staffBadgeBrt')
        : t('home.staffBadgeGeneral');
    const staffSubtitle = isMetroStaff
      ? t('home.staffSubMetro')
      : isBrtStaff
        ? t('home.staffSubBrt')
        : t('home.staffSubGeneral');
    const staffHeroTitle = isMetroStaff
      ? t('home.staffHeroMetro')
      : isBrtStaff
        ? t('home.staffHeroBrt')
        : t('home.staffHeroGeneral');

    return (
      <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
      <Screen
        scrollable
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={staffAccent}
            colors={[staffAccent]}
          />
        }
      >
        {/* Top Bar: Staff Greeting + Role Badge + Avatar */}
        <View style={styles.topHeader}>
          <View style={styles.greetingContainer}>
            <View
              style={[styles.staffRolePill, { backgroundColor: staffPillBg }]}
            >
              <Ionicons
                name={isBrtStaff ? 'bus' : isMetroStaff ? 'subway' : 'shield-checkmark'}
                size={12}
                color={staffAccent}
              />
              <Text style={[styles.staffRoleText, { color: staffAccent }]}>
                {staffBadgeLabel}
              </Text>
            </View>
            <Text style={[styles.greetingTitle, { color: theme.textPrimary }]}>
              {greeting}
            </Text>
            <Text
              style={[styles.greetingSubtitle, { color: theme.textSecondary }]}
            >
              {staffSubtitle}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/(app)/(tabs)/profile' as any)}
          >
            <Avatar name={user?.fullName ?? user?.email ?? ''} size={44} />
          </Pressable>
        </View>

        {/* Primary Hero Action: Scan Passenger Ticket */}
        <View style={styles.searchSection}>
          <Card
            onPress={() => router.push('/staff/scanner' as any)}
            accessibilityLabel={staffHeroTitle}
            style={[styles.staffHeroCard, { backgroundColor: staffAccent }]}
            contentStyle={styles.staffHeroContent}
          >
            <View style={styles.staffHeroIconWrap}>
              <Ionicons name="qr-code" size={24} color={staffAccent} />
            </View>
            <View style={styles.searchTextWrapper}>
              <Text style={styles.staffHeroTitle}>{staffHeroTitle}</Text>
              <Text style={styles.staffHeroSub} numberOfLines={1}>
                {t('home.staffHeroSub')}
              </Text>
            </View>
            <Ionicons
              name={isRtl ? 'arrow-back-circle' : 'arrow-forward-circle'}
              size={28}
              color="#FFFFFF"
            />
          </Card>
        </View>

        {/* Scan Stats Strip */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            {t('home.validationSummary')}
          </Text>
          <View style={styles.statsRow}>
            <Card style={styles.statCard} contentStyle={styles.statCardContent}>
              <Text style={[styles.statNumber, { color: theme.textPrimary }]}>
                {recentScans.length}
              </Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
                {t('home.totalScans')}
              </Text>
            </Card>
            <Card style={styles.statCard} contentStyle={styles.statCardContent}>
              <Text style={[styles.statNumber, { color: '#16A34A' }]}>
                {validCount}
              </Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
                {t('home.validScans')}
              </Text>
            </Card>
            <Card style={styles.statCard} contentStyle={styles.statCardContent}>
              <Text style={[styles.statNumber, { color: '#DC2626' }]}>
                {rejectedCount}
              </Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
                {t('home.rejectedScans')}
              </Text>
            </Card>
          </View>
        </View>

        {/* Network Reference (Metro & Bus only — no passenger ticket booking) */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            {t('home.networkReference')}
          </Text>
          <View style={styles.quickActionsRow}>
            {!isBrtStaff ? (
              <Card
                variant="default"
                onPress={() => router.push('/metro' as any)}
                accessibilityLabel={t('home.metroLines')}
                style={styles.actionCard}
                contentStyle={styles.actionCardContent}
              >
                <View
                  style={[
                    styles.actionIconCircle,
                    { backgroundColor: theme.accentSoft },
                  ]}
                >
                  <Ionicons name="subway" size={20} color={theme.primary} />
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.actionLabel, { color: theme.textPrimary }]}
                >
                  {t('home.metroLines')}
                </Text>
              </Card>
            ) : null}

            {!isMetroStaff ? (
              <Card
                variant="default"
                onPress={() => router.push('/bus' as any)}
                accessibilityLabel={t('home.buses')}
                style={styles.actionCard}
                contentStyle={styles.actionCardContent}
              >
                <View
                  style={[
                    styles.actionIconCircle,
                    { backgroundColor: '#EDE9FE' },
                  ]}
                >
                  <Ionicons name="bus" size={20} color="#6D28D9" />
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.actionLabel, { color: theme.textPrimary }]}
                >
                  {t('home.buses')}
                </Text>
              </Card>
            ) : null}

            <Card
              variant="default"
              onPress={() =>
                router.push(
                  (isBrtStaff
                    ? '/map?layer=BRT'
                    : isMetroStaff
                      ? '/map?layer=METRO'
                      : '/map') as any
                )
              }
              accessibilityLabel={t('home.liveMap')}
              style={styles.actionCard}
              contentStyle={styles.actionCardContent}
            >
              <View
                style={[
                  styles.actionIconCircle,
                  { backgroundColor: '#DCFCE7' },
                ]}
              >
                <Ionicons name="map" size={20} color="#16A34A" />
              </View>
              <Text
                numberOfLines={1}
                style={[styles.actionLabel, { color: theme.textPrimary }]}
              >
                {t('home.liveMap')}
              </Text>
            </Card>
          </View>
        </View>

        {/* Recent Ticket Validations */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
              {t('home.recentScans')}
            </Text>
            {recentScans.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/staff/scanner?tab=HISTORY' as any)}
              >
                <Text style={[styles.seeAllText, { color: theme.primary }]}>
                  {isRtl ? 'عرض الكل' : t('home.seeAll')}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {recentScans.length === 0 ? (
            <Card style={styles.emptyCard} contentStyle={styles.emptyCardContent}>
              <View
                style={[
                  styles.emptyIconCircle,
                  { backgroundColor: theme.accentSoft },
                ]}
              >
                <Ionicons name="scan-outline" size={26} color={theme.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
                {t('home.noScansYet')}
              </Text>
              <Text
                style={[styles.emptySubtitle, { color: theme.textSecondary }]}
              >
                {t('home.noScansSub')}
              </Text>
            </Card>
          ) : (
            <View style={styles.recentList}>
              {recentScans.slice(0, 2).map((scan) => {
                const isCheckIn = scan.result === 'CHECK_IN';
                const isValid = isValidScan(scan.result);
                const iconBg = isCheckIn
                  ? '#DBEAFE'
                  : isValid
                    ? '#DCFCE7'
                    : scan.result === 'ALREADY_USED'
                      ? '#FEF3C7'
                      : '#FEE2E2';
                const iconColor = isCheckIn
                  ? '#0B4F8A'
                  : isValid
                    ? '#16A34A'
                    : scan.result === 'ALREADY_USED'
                      ? '#D97706'
                      : '#DC2626';
                return (
                  <Card
                    key={scan.id}
                    onPress={() => router.push('/staff/scanner' as any)}
                    style={styles.recentCard}
                    contentStyle={styles.recentCardContent}
                  >
                    <View
                      style={[
                        styles.recentIconWrap,
                        { backgroundColor: iconBg },
                      ]}
                    >
                      <Ionicons
                        name={isValid ? 'checkmark-circle' : 'alert-circle'}
                        size={19}
                        color={iconColor}
                      />
                    </View>
                    <View style={styles.recentTextCol}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.recentRoute,
                          { color: theme.textPrimary },
                        ]}
                      >
                        {scan.ticket
                          ? `${localizeTransitText(scan.ticket.booking.originName, isRtl)} ${isRtl ? '←' : '→'} ${localizeTransitText(scan.ticket.booking.destinationName, isRtl)}`
                          : scan.scannedCode}
                      </Text>
                      <Text
                        style={[
                          styles.recentMeta,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {scan.ticket
                          ? `${scan.ticket.ticketCode} • ${scan.ticket.booking.passengerName}`
                          : (scan.notes ?? (isRtl ? 'كود مش سليم' : 'Invalid code'))}
                      </Text>
                    </View>
                    <Badge
                      label={
                        isRtl
                          ? scan.result === 'CHECK_IN'
                            ? 'دخول'
                            : scan.result === 'CHECK_OUT'
                              ? 'خروج'
                              : scan.result === 'VALID'
                                ? 'سليمة'
                                : scan.result === 'ALREADY_USED'
                                  ? 'مستخدمة'
                                  : scan.result === 'WRONG_TRANSPORT_MODE'
                                    ? 'وسيلة غلط'
                                    : 'مرفوضة'
                          : scan.result.replace(/_/g, ' ')
                      }
                      variant={isValid ? 'success' : 'neutral'}
                      size="sm"
                    />
                  </Card>
                );
              })}
            </View>
          )}
        </View>
      </Screen>
      </Animated.View>
    );
  }

  const sectionAnimStyle = (anim: Animated.Value) => ({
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

  return (
    <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
    <Screen
      scrollable
      contentContainerStyle={styles.homeScrollContent}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={theme.primary}
          colors={[theme.primary]}
        />
      }
    >
      {/* Top Bar: User Greeting + Avatar */}
      <Animated.View style={[styles.topHeader, sectionAnimStyle(enterHeader)]}>
        <View style={styles.greetingContainer}>
          <Text style={[styles.greetingTitle, { color: theme.textPrimary }]}>
            {greeting}
          </Text>
          <Text style={[styles.greetingSubtitle, { color: theme.textSecondary }]}>
            {t('home.subtitle')}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(app)/(tabs)/profile' as any)}
        >
          <Avatar name={user?.fullName ?? user?.email ?? ''} size={44} />
        </Pressable>
      </Animated.View>

      {/* Branded Hero "Where to?" Card */}
      <Animated.View style={[styles.searchSection, sectionAnimStyle(enterHero)]}>
        <SpringPressable
          accessibilityLabel={t('home.whereTo')}
          onPress={() => router.push('/journey' as any)}
        >
          <View style={[styles.heroCard, { backgroundColor: theme.primary }]}>
          <View style={styles.heroTopRow}>
            <Text style={styles.heroEyebrow}>{t('home.heroEyebrow')}</Text>
            <View style={styles.heroLineDots}>
              {[
                { color: '#60A5FA', anim: dotWave1 },
                { color: '#F87171', anim: dotWave2 },
                { color: '#4ADE80', anim: dotWave3 },
              ].map((dot, idx) => (
                <Animated.View
                  key={idx}
                  style={[
                    styles.heroLineDot,
                    {
                      backgroundColor: dot.color,
                      transform: [
                        {
                          translateY: dot.anim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0, -4],
                          }),
                        },
                        {
                          scale: dot.anim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 1.25],
                          }),
                        },
                      ],
                    },
                  ]}
                />
              ))}
            </View>
          </View>
          <Text numberOfLines={1} style={styles.heroTitle}>{t('home.whereTo')}</Text>
          <Text numberOfLines={1} style={styles.heroSubtitle}>{t('home.heroSubtitle')}</Text>
          <View style={styles.heroCtaBtn}>
            <Ionicons name="navigate" size={17} color={theme.primary} />
            <Text
              numberOfLines={1}
              style={[styles.heroCtaText, { color: theme.primary }]}
            >
              {typedCta}
              <Text style={{ opacity: cursorVisible ? 0.85 : 0 }}>|</Text>
            </Text>
            <Animated.View
              style={[
                styles.heroGoCircle,
                {
                  backgroundColor: theme.primary,
                  transform: [{ translateX: arrowNudge }],
                },
              ]}
            >
              <Ionicons
                name={isRtl ? 'arrow-back' : 'arrow-forward'}
                size={14}
                color="#FFFFFF"
              />
            </Animated.View>
          </View>
          </View>
        </SpringPressable>
      </Animated.View>

      {/* Clean 2x2 Quick Actions Grid */}
      <Animated.View style={[styles.section, sectionAnimStyle(enterGrid)]}>
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
          {t('home.quickActions')}
        </Text>
        <View style={styles.gridWrap}>
          <View style={styles.gridRow}>
            <SpringPressable
              onPress={() => router.push('/metro' as any)}
              accessibilityLabel={t('home.metroLines')}
              style={styles.gridCard}
            >
            <Card
              variant="default"
              style={styles.gridCardInner}
              contentStyle={styles.gridCardContent}
            >
              <View style={[styles.gridIconWrap, { backgroundColor: '#DBEAFE' }]}>
                <Ionicons name="subway" size={20} color="#0B4F8A" />
              </View>
              <View style={styles.gridTextCol}>
                <Text
                  numberOfLines={1}
                  style={[styles.gridTitle, { color: theme.textPrimary }]}
                >
                  {t('home.metroLines')}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.gridSub, { color: theme.textSecondary }]}
                >
                  {t('home.metroLinesSub')}
                </Text>
              </View>
            </Card>
            </SpringPressable>

            <SpringPressable
              onPress={() => router.push('/bus' as any)}
              accessibilityLabel={t('home.buses')}
              style={styles.gridCard}
            >
            <Card
              variant="default"
              style={styles.gridCardInner}
              contentStyle={styles.gridCardContent}
            >
              <View style={[styles.gridIconWrap, { backgroundColor: '#E0E7FF' }]}>
                <Ionicons name="bus" size={20} color="#4338CA" />
              </View>
              <View style={styles.gridTextCol}>
                <Text
                  numberOfLines={1}
                  style={[styles.gridTitle, { color: theme.textPrimary }]}
                >
                  {t('home.buses')}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.gridSub, { color: theme.textSecondary }]}
                >
                  {t('home.busesSub')}
                </Text>
              </View>
            </Card>
            </SpringPressable>
          </View>

          <View style={styles.gridRow}>
            <SpringPressable
              onPress={() => router.push('/map' as any)}
              accessibilityLabel={t('home.liveMap')}
              style={styles.gridCard}
            >
            <Card
              variant="default"
              style={styles.gridCardInner}
              contentStyle={styles.gridCardContent}
            >
              <View style={[styles.gridIconWrap, { backgroundColor: '#DCFCE7' }]}>
                <Ionicons name="map" size={20} color="#16A34A" />
              </View>
              <View style={styles.gridTextCol}>
                <View style={styles.gridTitleRow}>
                  <Text
                    numberOfLines={1}
                    style={[styles.gridTitle, { color: theme.textPrimary }]}
                  >
                    {t('home.liveMap')}
                  </Text>
                  <Animated.View
                    style={[
                      styles.liveGreenDot,
                      { opacity: liveDotOpacity },
                    ]}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.gridSub, { color: theme.textSecondary }]}
                >
                  {t('home.liveMapSub')}
                </Text>
              </View>
            </Card>
            </SpringPressable>

            <SpringPressable
              onPress={() => router.push('/tickets' as any)}
              accessibilityLabel={t('home.myTickets')}
              style={styles.gridCard}
            >
            <Card
              variant="default"
              style={styles.gridCardInner}
              contentStyle={styles.gridCardContent}
            >
              <View style={[styles.gridIconWrap, { backgroundColor: '#FEF3C7' }]}>
                <Ionicons name="ticket" size={20} color="#D97706" />
              </View>
              <View style={styles.gridTextCol}>
                <Text
                  numberOfLines={1}
                  style={[styles.gridTitle, { color: theme.textPrimary }]}
                >
                  {t('home.myTickets')}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.gridSub, { color: theme.textSecondary }]}
                >
                  {t('home.myTicketsSub')}
                </Text>
              </View>
            </Card>
            </SpringPressable>
          </View>
        </View>
      </Animated.View>

      {/* Featured Monthly & Quarterly Subscription Pass Card (distinctive dark-gold wallet look) */}
      <Animated.View style={[styles.section, sectionAnimStyle(enterGrid)]}>
        <SpringPressable
          onPress={() =>
            router.push(
              (activeSub
                ? '/subscriptions?view=pass'
                : '/subscriptions?view=plans') as any
            )
          }
          accessibilityLabel={
            isRtl ? 'الاشتراكات الشهرية والربع سنوية' : 'Monthly & Quarterly Passes'
          }
        >
          {activeSub ? (
            <View
              style={[
                styles.subFeaturedCard,
                {
                  backgroundColor:
                    activeSub.plan.transportType === 'METRO'
                      ? '#0F172A'
                      : '#3B0764',
                },
              ]}
            >
              <View style={styles.subFeaturedTopRow}>
                <View style={styles.subGoldBadge}>
                  <Ionicons
                    name={
                      activeSub.plan.transportType === 'METRO' ? 'subway' : 'bus'
                    }
                    size={12}
                    color="#FDE68A"
                  />
                  <Text style={styles.subGoldBadgeText}>
                    {isRtl ? 'اشتراكك النشط' : 'ACTIVE PASS'}
                  </Text>
                </View>
                <View
                  style={[
                    styles.subQuotaPill,
                    activeSub.isCheckedIn && { backgroundColor: '#FEF3C7' },
                  ]}
                >
                  <Text
                    style={[
                      styles.subQuotaPillText,
                      activeSub.isCheckedIn && { color: '#B45309' },
                    ]}
                  >
                    {activeSub.isCheckedIn
                      ? isRtl
                        ? 'داخل المحطة'
                        : 'Checked In'
                      : isRtl
                        ? `${activeSub.tripsRemaining}/${activeSub.tripsLimit} رحلة`
                        : `${activeSub.tripsRemaining}/${activeSub.tripsLimit} trips`}
                  </Text>
                </View>
              </View>

              <View style={styles.subFeaturedMainRow}>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={styles.subFeaturedTitle}>
                    {isRtl ? activeSub.plan.nameAr : activeSub.plan.nameEn}
                  </Text>
                  <Text numberOfLines={1} style={styles.subFeaturedSub}>
                    {activeSub.passCode} ·{' '}
                    {isRtl
                      ? 'اضغط لعرض كود الـ QR للدخول والخروج'
                      : 'Tap to show QR pass for Check-In / Out'}
                  </Text>
                </View>
                <View style={styles.subQrChip}>
                  <Ionicons name="qr-code" size={16} color="#0F172A" />
                  <Text style={styles.subQrChipText}>QR</Text>
                </View>
              </View>
            </View>
          ) : (
            <View
              style={[
                styles.subFeaturedCard,
                { backgroundColor: '#0F172A' },
              ]}
            >
              <View style={styles.subFeaturedTopRow}>
                <View style={styles.subGoldBadge}>
                  <Ionicons name="sparkles" size={12} color="#FDE68A" />
                  <Text style={styles.subGoldBadgeText}>
                    {isRtl ? 'وفّر حتى 60%' : 'SAVE UP TO 60%'}
                  </Text>
                </View>
                <Ionicons
                  name={isRtl ? 'arrow-back-circle' : 'arrow-forward-circle'}
                  size={22}
                  color="#FDE68A"
                />
              </View>
              <Text numberOfLines={1} style={styles.subFeaturedTitle}>
                {isRtl
                  ? 'الاشتراكات الشهرية والربع سنوية'
                  : 'Monthly & Quarterly Passes'}
              </Text>
              <Text numberOfLines={1} style={styles.subFeaturedSub}>
                {isRtl
                  ? 'مترو القاهرة والترددي · جمهور · طلبة · كبار السن +60'
                  : 'Official Metro & BRT · Public · Students · Seniors 60+'}
              </Text>
            </View>
          )}
        </SpringPressable>
      </Animated.View>

      {/* Live Recent Journeys & Active Tickets */}
      <Animated.View style={[styles.section, sectionAnimStyle(enterRecent)]}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            {t('home.recentJourneys')}
          </Text>
          {recentBookings.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/tickets' as any)}
            >
              <Text style={[styles.seeAllText, { color: theme.primary }]}>
                {t('home.seeAll')}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {recentBookings.length === 0 ? (
          <Card style={styles.emptyCard} contentStyle={styles.emptyCardContent}>
            <View
              style={[
                styles.emptyIconCircle,
                { backgroundColor: theme.accentSoft },
              ]}
            >
              <Ionicons name="navigate-outline" size={26} color={theme.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
              {t('home.noRecentJourneys')}
            </Text>
            <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
              {t('home.noRecentJourneysSubtitle')}
            </Text>
          </Card>
        ) : (
          <View style={styles.recentList}>
            {recentBookings.slice(0, maxRecentVisible).map((b) => {
              const isActive =
                b.status === 'CONFIRMED' &&
                (b.ticket?.status === 'ACTIVE' ||
                  b.ticket?.status === 'CHECKED_IN');
              return (
                <Card
                  key={b.id}
                  onPress={() => router.push(`/tickets/${b.id}` as any)}
                  style={styles.recentCard}
                  contentStyle={styles.recentCardContent}
                >
                  <View
                    style={[
                      styles.recentIconWrap,
                      {
                        backgroundColor: isActive
                          ? theme.accentSoft
                          : theme.surfaceAlt,
                      },
                    ]}
                  >
                    <Ionicons
                      name={b.transportType === 'METRO' ? 'subway' : 'bus'}
                      size={18}
                      color={isActive ? theme.primary : theme.textSecondary}
                    />
                  </View>

                  <View style={styles.recentTextCol}>
                    <Text
                      numberOfLines={1}
                      style={[styles.recentRoute, { color: theme.textPrimary }]}
                    >
                      {localizeTransitText(b.originName, isRtl)} {isRtl ? '←' : '→'}{' '}
                      {localizeTransitText(b.destinationName, isRtl)}
                    </Text>
                    <Text
                      style={[styles.recentMeta, { color: theme.textSecondary }]}
                    >
                      {b.ticket
                        ? b.ticket.ticketCode
                        : isRtl
                          ? b.status === 'CONFIRMED'
                            ? 'مؤكدة'
                            : b.status === 'PENDING'
                              ? 'قيد الانتظار'
                              : b.status === 'CANCELLED'
                                ? 'ملغية'
                                : b.status
                          : b.status}{' '}
                      • {b.totalAmount} {isRtl ? 'ج.م' : b.currency}
                    </Text>
                  </View>

                  <Badge
                    label={
                      b.ticket?.status === 'CHECKED_IN'
                        ? isRtl
                          ? 'تم الدخول'
                          : 'Checked In'
                        : isActive
                          ? isRtl
                            ? 'التذكرة جاهزة'
                            : 'QR Ready'
                          : isRtl
                            ? (b.ticket?.status ?? b.status) === 'USED'
                              ? 'مستخدمة'
                              : (b.ticket?.status ?? b.status) === 'EXPIRED'
                                ? 'منتهية'
                                : (b.ticket?.status ?? b.status) === 'CANCELLED'
                                  ? 'ملغية'
                                  : (b.ticket?.status ?? b.status) === 'PENDING'
                                    ? 'قيد الانتظار'
                                    : 'مؤكدة'
                            : (b.ticket?.status ?? b.status)
                    }
                    variant={isActive ? 'accent' : 'neutral'}
                    size="sm"
                  />
                </Card>
              );
            })}
          </View>
        )}
      </Animated.View>
    </Screen>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  homeScrollContent: {
    paddingBottom: spacing.md,
  },
  subFeaturedCard: {
    borderRadius: 18,
    paddingVertical: 13,
    paddingHorizontal: 15,
    gap: 6,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 4,
  },
  subFeaturedTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  subGoldBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(253, 230, 138, 0.16)',
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  subGoldBadgeText: {
    fontFamily: fontFamily.bold,
    fontSize: 10.5,
    fontWeight: '700',
    color: '#FDE68A',
    includeFontPadding: false,
  },
  subQuotaPill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  subQuotaPillText: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
    includeFontPadding: false,
  },
  subFeaturedMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  subFeaturedTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 15.5,
    fontWeight: '700',
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  subFeaturedSub: {
    fontFamily: fontFamily.regular,
    fontSize: 11.5,
    color: 'rgba(255, 255, 255, 0.78)',
    marginTop: 1,
    includeFontPadding: false,
  },
  subQrChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
  },
  subQrChipText: {
    fontFamily: fontFamily.bold,
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    includeFontPadding: false,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  greetingContainer: {
    flex: 1,
    marginEnd: spacing.md,
  },
  greetingTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.display,
    fontWeight: '700',
    includeFontPadding: false,
  },
  greetingSubtitle: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    marginTop: spacing.xs,
    includeFontPadding: false,
  },
  staffRolePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#E0F2FE',
    marginBottom: 6,
  },
  staffRoleText: {
    fontFamily: fontFamily.bold,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  staffHeroCard: {
    width: '100%',
    borderWidth: 0,
  },
  staffHeroContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 16,
  },
  staffHeroIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginEnd: 14,
  },
  staffHeroTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  staffHeroSub: {
    fontFamily: fontFamily.regular,
    fontSize: 12.5,
    color: 'rgba(255, 255, 255, 0.85)',
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  statCard: {
    flex: 1,
  },
  statCardContent: {
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  statNumber: {
    fontFamily: fontFamily.bold,
    fontSize: 22,
    fontWeight: '700',
  },
  statLabel: {
    fontFamily: fontFamily.regular,
    fontSize: 11.5,
    marginTop: 2,
  },
  searchSection: {
    marginBottom: spacing.md,
  },
  heroCard: {
    borderRadius: 22,
    padding: 16,
    gap: 8,
    shadowColor: '#0B4F8A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 6,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroEyebrow: {
    fontFamily: fontFamily.bold,
    fontSize: 10.5,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.78)',
    includeFontPadding: false,
  },
  heroLineDots: {
    flexDirection: 'row',
    gap: 5,
  },
  heroLineDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  heroTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  heroSubtitle: {
    fontFamily: fontFamily.regular,
    fontSize: 12.5,
    color: 'rgba(255, 255, 255, 0.84)',
    marginBottom: 4,
    includeFontPadding: false,
  },
  heroCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 10,
    paddingStart: 14,
    paddingEnd: 8,
  },
  heroCtaText: {
    flex: 1,
    fontFamily: fontFamily.bold,
    fontSize: 14.5,
    fontWeight: '700',
    includeFontPadding: false,
  },
  heroGoCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridWrap: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  gridRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  gridCard: {
    flex: 1,
  },
  gridCardInner: {
    width: '100%',
  },
  gridCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    gap: 11,
  },
  gridIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridTextCol: {
    flex: 1,
    gap: 2,
  },
  gridTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  gridTitle: {
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
    fontWeight: '600',
  },
  gridSub: {
    fontFamily: fontFamily.regular,
    fontSize: 11.5,
  },
  liveDotStage: {
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDotRing: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  liveGreenDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#16A34A',
  },
  searchCard: {
    width: '100%',
  },
  searchCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  searchIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginEnd: spacing.md,
  },
  searchTextWrapper: {
    flex: 1,
    justifyContent: 'center',
  },
  searchTitle: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.title,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  searchPlaceholder: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.caption,
    marginTop: 2,
  },
  searchTrailing: {
    marginStart: spacing.sm,
  },
  section: {
    marginBottom: spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.label,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  seeAllText: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.caption,
    fontWeight: '600',
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  actionCard: {
    flex: 1,
  },
  actionCardContent: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  actionIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  actionLabel: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  recentList: {
    gap: spacing.sm,
  },
  recentCard: {
    width: '100%',
  },
  recentCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.sm,
  },
  recentIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recentTextCol: {
    flex: 1,
  },
  recentRoute: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.sm,
    fontWeight: '700',
  },
  recentMeta: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.xs,
    marginTop: 2,
  },
  emptyCard: {
    width: '100%',
  },
  emptyCardContent: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  emptyTitle: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.body,
    fontWeight: '600',
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.caption,
    textAlign: 'center',
    lineHeight: 18,
  },
});
