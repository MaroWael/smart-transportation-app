import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';

import {
  Badge,
  Button,
  Card,
  Screen,
  ScreenHeader,
} from '@/components/ui';
import { StripePaymentSheet } from '@/components/stripe-payment-sheet';
import { useTheme } from '@/hooks/use-theme';
import { fontFamily, fontSize, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { ApiError } from '@/lib/api';
import {
  confirmSubscriptionPaymentApi,
  createSubscriptionApi,
  fetchMySubscriptions,
  fetchSubscriptionPlans,
  getStatusErrorKey,
  StripeTestCardToken,
  SubscriptionPeriod,
  SubscriptionPlanItem,
  TestPaymentOutcome,
  UserSubscriptionItem,
} from '@/lib/transport-api';

type AudienceFilter = 'PUBLIC' | 'STUDENT' | 'SENIOR' | 'BRT';
type SubViewTab = 'pass' | 'plans';

export default function SubscriptionsScreen() {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language === 'ar';
  const theme = useTheme();
  const { token, logout } = useAuth();
  const { view } = useLocalSearchParams<{ view?: string }>();

  const [activeView, setActiveView] = useState<SubViewTab>(
    view === 'pass' ? 'pass' : 'plans'
  );
  const [viewInitialized, setViewInitialized] = useState(Boolean(view));

  const [plans, setPlans] = useState<SubscriptionPlanItem[]>([]);
  const [mySubs, setMySubs] = useState<UserSubscriptionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [filter, setFilter] = useState<AudienceFilter>('PUBLIC');
  const [period, setPeriod] = useState<SubscriptionPeriod>('MONTHLY');

  // Stripe Checkout Sheet state
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanItem | null>(null);
  const [pendingSubId, setPendingSubId] = useState<string | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [paying, setPaying] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!token) return;
    try {
      const [loadedPlans, loadedSubs] = await Promise.all([
        fetchSubscriptionPlans(token),
        fetchMySubscriptions(token),
      ]);
      setPlans(loadedPlans);
      setMySubs(loadedSubs);
      if (!viewInitialized) {
        const hasActive = loadedSubs.some((s) => s.status === 'ACTIVE');
        setActiveView(hasActive ? 'pass' : 'plans');
        setViewInitialized(true);
      }
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
      setError(t(getStatusErrorKey(err) as any) as string);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, logout, t]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const activeSubs = useMemo(
    () => mySubs.filter((s) => s.status === 'ACTIVE'),
    [mySubs]
  );

  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      if (filter === 'BRT') return p.transportType === 'BUS';
      if (p.transportType !== 'METRO') return false;
      if (p.audience !== filter) return false;
      if (filter === 'PUBLIC') return p.period === period;
      return true;
    });
  }, [plans, filter, period]);

  const handleOpenSubscribe = (plan: SubscriptionPlanItem) => {
    setSelectedPlan(plan);
    setPendingSubId(null);
    setSheetError(null);
    setSheetVisible(true);
  };

  const handlePayNow = async (
    outcome: TestPaymentOutcome,
    paymentMethodToken: StripeTestCardToken
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!token || !selectedPlan) {
      return {
        ok: false,
        error: isAr
          ? 'جلسة الاشتراك انتهت، جرّب تاني.'
          : 'Subscription session expired. Please try again.',
      };
    }

    setPaying(true);
    setSheetError(null);
    try {
      let subId = pendingSubId;
      if (!subId) {
        const created = await createSubscriptionApi(selectedPlan.id, token);
        subId = created.subscription.id;
        setPendingSubId(subId);
      }

      const confirmed = await confirmSubscriptionPaymentApi(
        subId,
        outcome,
        token,
        paymentMethodToken
      );

      if (confirmed.status === 'ACTIVE') {
        setSheetVisible(false);
        setSelectedPlan(null);
        setPendingSubId(null);
        await loadData();
        setActiveView('pass');
        return { ok: true };
      }

      return {
        ok: false,
        error:
          confirmed.failureReason ||
          (isAr
            ? 'الكارت اترفض من Stripe. جرّب كارت تاني.'
            : 'Your card was declined by Stripe. Please try another card.'),
      };
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setSheetVisible(false);
        await logout();
        return { ok: false };
      }
      const msg = t(getStatusErrorKey(err) as any) as string;
      setSheetError(msg);
      return { ok: false, error: msg };
    } finally {
      setPaying(false);
    }
  };

  const handleCancelCheckout = async () => {
    if (token && pendingSubId) {
      try {
        await confirmSubscriptionPaymentApi(pendingSubId, 'CANCELLED', token);
      } catch {
        // Ignore cleanup errors
      }
    }
    setSheetVisible(false);
    setPendingSubId(null);
    setSelectedPlan(null);
  };

  const audienceLabel = (aud: SubscriptionPlanItem['audience']) => {
    if (aud === 'STUDENT') return isAr ? 'طلبة وذوي همم' : 'Students & PWD';
    if (aud === 'SENIOR') return isAr ? 'كبار السن +60' : 'Seniors 60+';
    return isAr ? 'جمهور' : 'General Public';
  };

  const periodLabel = (p: SubscriptionPeriod) =>
    p === 'QUARTERLY'
      ? isAr
        ? 'ربع سنوي (3 شهور)'
        : 'Quarterly (3 mos)'
      : isAr
        ? 'شهري (30 يوم)'
        : 'Monthly (30 days)';

  return (
    <Screen
      scrollable
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void loadData();
          }}
          tintColor={theme.primary}
          colors={[theme.primary]}
        />
      }
    >
      <ScreenHeader
        title={
          activeView === 'pass'
            ? isAr
              ? 'كارت اشتراكي'
              : 'My Subscription Pass'
            : isAr
              ? 'شراء اشتراك جديد'
              : 'Transit Subscriptions'
        }
        subtitle={
          activeView === 'pass'
            ? isAr
              ? 'امسح الـ QR عند بوابة الدخول والخروج'
              : 'Scan QR at station entry & exit gates'
            : isAr
              ? 'اشتراكات مترو القاهرة والأتوبيس الترددي الرسمية'
              : 'Official Cairo Metro & Ring Road BRT passes'
        }
      />

      {/* Clean Separation: My QR Pass | Buy New Subscription */}
      <View
        style={[
          styles.periodBar,
          {
            backgroundColor: theme.surfaceAlt,
            borderColor: theme.border,
            marginBottom: spacing.md,
          },
        ]}
      >
        {(
          [
            {
              key: 'pass',
              label: isAr
                ? `كارت اشتراكي (${activeSubs.length})`
                : `My Pass (${activeSubs.length})`,
            },
            {
              key: 'plans',
              label: isAr ? 'شراء اشتراك' : 'Buy Plan',
            },
          ] as const
        ).map((tab) => {
          const selected = activeView === tab.key;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="button"
              onPress={() => setActiveView(tab.key)}
              style={[
                styles.periodBtn,
                selected && { backgroundColor: theme.primary },
              ]}
            >
              <Text
                style={[
                  styles.periodBtnText,
                  { color: selected ? '#FFFFFF' : theme.textPrimary },
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading && !refreshing ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
            {isAr ? 'جاري تحميل خطط الاشتراكات...' : 'Loading subscription plans...'}
          </Text>
        </View>
      ) : error ? (
        <Card contentStyle={styles.errorCard}>
          <Ionicons name="alert-circle" size={28} color={theme.error} />
          <Text style={[styles.errorText, { color: theme.textPrimary }]}>
            {error}
          </Text>
          <Button variant="secondary" onPress={() => void loadData()}>
            {t('common.tryAgain')}
          </Button>
        </Card>
      ) : activeView === 'pass' ? (
        /* VIEW 1: DEDICATED DIGITAL SUBSCRIPTION QR PASS WALLET */
        <View style={styles.section}>
          {activeSubs.length === 0 ? (
            <Card contentStyle={styles.errorCard}>
              <Ionicons
                name="card-outline"
                size={34}
                color={theme.textSecondary}
              />
              <Text style={[styles.errorText, { color: theme.textPrimary }]}>
                {isAr
                  ? 'معندكش اشتراك نشط دلوقتي'
                  : 'No active subscription pass yet'}
              </Text>
              <Button onPress={() => setActiveView('plans')}>
                {isAr ? 'تصفح خطط الاشتراكات' : 'Browse Subscription Plans'}
              </Button>
            </Card>
          ) : (
            activeSubs.map((sub) => {
                const isMetro = sub.plan.transportType === 'METRO';
                const cardColor = isMetro ? theme.primary : '#6D28D9';
                const pct =
                  sub.tripsLimit > 0
                    ? Math.min(100, Math.round((sub.tripsRemaining / sub.tripsLimit) * 100))
                    : 0;

                return (
                  <View
                    key={sub.id}
                    style={[
                      styles.passCard,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <View
                      style={[styles.passHeader, { backgroundColor: cardColor }]}
                    >
                      <View style={styles.passHeaderTop}>
                        <View style={styles.passModeBadge}>
                          <Ionicons
                            name={isMetro ? 'subway' : 'bus'}
                            size={14}
                            color="#FFFFFF"
                          />
                          <Text style={styles.passModeText}>
                            {isMetro
                              ? isAr
                                ? 'اشتراك مترو القاهرة'
                                : 'CAIRO METRO PASS'
                              : isAr
                                ? 'اشتراك الأتوبيس الترددي'
                                : 'RING ROAD BRT PASS'}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.activePill,
                            sub.isCheckedIn && { backgroundColor: '#FEF3C7' },
                          ]}
                        >
                          <Text
                            style={[
                              styles.activePillText,
                              sub.isCheckedIn && { color: '#B45309' },
                            ]}
                          >
                            {sub.isCheckedIn
                              ? isAr
                                ? 'داخل المحطة'
                                : 'CHECKED IN'
                              : isAr
                                ? 'نشط'
                                : 'ACTIVE'}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.passPlanTitle}>
                        {isAr ? sub.plan.nameAr : sub.plan.nameEn}
                      </Text>
                      <Text style={styles.passZoneSub}>
                        {isAr ? sub.plan.zoneLabelAr : sub.plan.zoneLabelEn}
                      </Text>

                      {/* Trips Remaining Progress Bar */}
                      <View style={styles.quotaWrap}>
                        <View style={styles.quotaRow}>
                          <Text style={styles.quotaLabel}>
                            {isAr
                              ? `متبقي ${sub.tripsRemaining} من ${sub.tripsLimit} رحلة`
                              : `${sub.tripsRemaining} of ${sub.tripsLimit} trips left`}
                          </Text>
                          <Text style={styles.quotaLabel}>{pct}%</Text>
                        </View>
                        <View style={styles.quotaTrack}>
                          <View
                            style={[styles.quotaFill, { width: `${pct}%` }]}
                          />
                        </View>
                      </View>
                    </View>

                    {/* QR Code Body */}
                    <View style={styles.passBody}>
                      {sub.qrImageDataUrl ? (
                        <View style={styles.qrFrame}>
                          <Image
                            source={{ uri: sub.qrImageDataUrl }}
                            style={styles.qrImage}
                            resizeMode="contain"
                          />
                        </View>
                      ) : null}
                      <Text
                        style={[styles.qrCaption, { color: theme.textSecondary }]}
                      >
                        {sub.isCheckedIn
                          ? isAr
                            ? 'إنت دلوقتي داخل المحطة — امسح الكود عند الخروج لخصم رحلة واحدة'
                            : 'Currently checked in — scan at exit gate to deduct 1 trip'
                          : isAr
                            ? 'امسح الكود عند الدخول وعند الخروج (الرحلة بتتخصم عند الخروج)'
                            : 'Scan at entry & exit gates (1 trip is deducted upon Check-Out)'}
                      </Text>

                      <View
                        style={[
                          styles.metaRow,
                          { borderTopColor: theme.border },
                        ]}
                      >
                        <View style={styles.metaCell}>
                          <Text
                            style={[
                              styles.metaLabel,
                              { color: theme.textSecondary },
                            ]}
                          >
                            {isAr ? 'كود الاشتراك' : 'PASS CODE'}
                          </Text>
                          <Text
                            style={[
                              styles.metaVal,
                              { color: theme.textPrimary },
                            ]}
                          >
                            {sub.passCode}
                          </Text>
                        </View>
                        <View style={[styles.metaCell, styles.metaCellEnd]}>
                          <Text
                            style={[
                              styles.metaLabel,
                              styles.endText,
                              { color: theme.textSecondary },
                            ]}
                          >
                            {isAr ? 'صالح حتى' : 'VALID UNTIL'}
                          </Text>
                          <Text
                            style={[
                              styles.metaVal,
                              styles.endText,
                              { color: theme.textPrimary },
                            ]}
                          >
                            {new Date(sub.expiresAt).toLocaleDateString(
                              isAr ? 'ar-EG' : 'en-US',
                              { year: 'numeric', month: 'short', day: 'numeric' }
                            )}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>
                );
              })
          )}
        </View>
      ) : (
        /* VIEW 2: DEDICATED SUBSCRIPTION PLANS STORE */
        <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
              {isAr ? 'اختار الفئة المناسبة ليك' : 'CHOOSE SUBSCRIPTION CATEGORY'}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              {(
                [
                  {
                    key: 'PUBLIC',
                    label: isAr ? 'الجمهور' : 'Public',
                    icon: 'people-outline',
                  },
                  {
                    key: 'STUDENT',
                    label: isAr ? 'الطلبة وذوي الهمم' : 'Students',
                    icon: 'school-outline',
                  },
                  {
                    key: 'SENIOR',
                    label: isAr ? 'كبار السن +60' : 'Seniors 60+',
                    icon: 'heart-outline',
                  },
                  {
                    key: 'BRT',
                    label: isAr ? 'الأتوبيس الترددي' : 'Ring Road BRT',
                    icon: 'bus-outline',
                  },
                ] as const
              ).map((item) => {
                const active = filter === item.key;
                const pillColor =
                  item.key === 'BRT' && active ? '#6D28D9' : theme.primary;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    onPress={() => setFilter(item.key)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? pillColor : theme.surface,
                        borderColor: active ? pillColor : theme.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={item.icon}
                      size={15}
                      color={active ? '#FFFFFF' : theme.textSecondary}
                    />
                    <Text
                      style={[
                        styles.filterChipText,
                        { color: active ? '#FFFFFF' : theme.textPrimary },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Monthly / Quarterly Period Switcher (for General Public Metro) */}
            {filter === 'PUBLIC' ? (
              <View
                style={[
                  styles.periodBar,
                  {
                    backgroundColor: theme.surfaceAlt,
                    borderColor: theme.border,
                  },
                ]}
              >
                {(
                  [
                    {
                      key: 'MONTHLY',
                      label: isAr ? 'شهري · 60 رحلة' : 'Monthly · 60 trips',
                    },
                    {
                      key: 'QUARTERLY',
                      label: isAr ? 'ربع سنوي · 180 رحلة' : 'Quarterly · 180 trips',
                    },
                  ] as const
                ).map((opt) => {
                  const active = period === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      accessibilityRole="button"
                      onPress={() => setPeriod(opt.key)}
                      style={[
                        styles.periodBtn,
                        active && { backgroundColor: theme.primary },
                      ]}
                    >
                      <Text
                        style={[
                          styles.periodBtnText,
                          { color: active ? '#FFFFFF' : theme.textPrimary },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {/* Official Subsidy Notice for Students & Seniors */}
            {filter === 'STUDENT' || filter === 'SENIOR' ? (
              <View
                style={[
                  styles.infoBanner,
                  {
                    backgroundColor: theme.accentSoft,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Ionicons
                  name="information-circle"
                  size={18}
                  color={theme.primary}
                />
                <Text
                  style={[styles.infoBannerText, { color: theme.textPrimary }]}
                >
                  {filter === 'STUDENT'
                    ? isAr
                      ? 'اشتراكات الطلبة وذوي الهمم مدعمة بنسبة تصل لـ 90% من الهيئة القومية للأنفاق (ربع سنوي · 180 رحلة).'
                      : 'Student & People of Determination passes are subsidized up to 90% by NAT (3 months · 180 trips).'
                    : isAr
                      ? 'أسعار مخفّضة لكبار السن (60–70 سنة). المواطنين فوق 70 سنة بيركبوا المترو مجاناً بالبطاقة.'
                      : 'Discounted fares for seniors aged 60–70. Citizens aged 70+ ride Cairo Metro free.'}
                </Text>
              </View>
            ) : null}

            {/* Plans List */}
            <View style={styles.plansList}>
              {filteredPlans.map((plan) => {
                const isMetro = plan.transportType === 'METRO';
                const accent = isMetro ? theme.primary : '#6D28D9';
                return (
                  <Card
                    key={plan.id}
                    style={[
                      styles.planCard,
                      { borderStartWidth: 4, borderStartColor: accent },
                    ]}
                    contentStyle={styles.planCardContent}
                  >
                    <View style={styles.planTopRow}>
                      <View style={styles.planTitleCol}>
                        <Text
                          style={[
                            styles.planName,
                            { color: theme.textPrimary },
                          ]}
                        >
                          {isAr ? plan.nameAr : plan.nameEn}
                        </Text>
                        <Text
                          style={[
                            styles.planZone,
                            { color: theme.textSecondary },
                          ]}
                        >
                          {isAr ? plan.zoneLabelAr : plan.zoneLabelEn}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.pricePill,
                          {
                            backgroundColor: isMetro
                              ? theme.accentSoft
                              : '#EDE9FE',
                          },
                        ]}
                      >
                        <Text style={[styles.priceValue, { color: accent }]}>
                          {plan.price} {isAr ? 'ج.م' : plan.currency}
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={[styles.planDesc, { color: theme.textSecondary }]}
                    >
                      {isAr ? plan.descriptionAr : plan.descriptionEn}
                    </Text>

                    <View style={styles.planBadgesRow}>
                      <Badge
                        label={periodLabel(plan.period)}
                        variant="neutral"
                        size="sm"
                      />
                      <Badge
                        label={
                          isAr
                            ? `${plan.tripsLimit} رحلة`
                            : `${plan.tripsLimit} trips`
                        }
                        variant="accent"
                        size="sm"
                      />
                      <Badge
                        label={audienceLabel(plan.audience)}
                        variant="neutral"
                        size="sm"
                      />
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      onPress={() => handleOpenSubscribe(plan)}
                      style={({ pressed }) => [
                        styles.subscribeBtn,
                        {
                          backgroundColor: accent,
                          opacity: pressed ? 0.88 : 1,
                        },
                      ]}
                    >
                      <Ionicons name="card-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.subscribeBtnText}>
                        {isAr
                          ? `اشترك الآن · ${plan.price} ج.م`
                          : `Subscribe · ${plan.price} ${plan.currency}`}
                      </Text>
                    </Pressable>
                  </Card>
                );
              })}
            </View>
        </View>
      )}

      {/* Direct In-App Stripe Test Checkout */}
      <StripePaymentSheet
        visible={sheetVisible}
        amount={selectedPlan?.price ?? 0}
        currency={selectedPlan?.currency ?? 'EGP'}
        subtitle={
          selectedPlan
            ? isAr
              ? selectedPlan.nameAr
              : selectedPlan.nameEn
            : undefined
        }
        processing={paying}
        externalError={sheetError}
        onClose={() => setSheetVisible(false)}
        onCancel={handleCancelCheckout}
        onSubmit={handlePayNow}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: spacing.xl * 2,
  },
  centerBox: {
    paddingVertical: 64,
    alignItems: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.sm,
  },
  errorCard: {
    alignItems: 'center',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  errorText: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.body,
    textAlign: 'center',
  },
  section: {
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.xs,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  passCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  passHeader: {
    padding: spacing.md,
    gap: 6,
  },
  passHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  passModeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  passModeText: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  activePill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  activePillText: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  passPlanTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 4,
  },
  passZoneSub: {
    fontFamily: fontFamily.regular,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.85)',
  },
  quotaWrap: {
    marginTop: 8,
    gap: 5,
  },
  quotaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quotaLabel: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  quotaTrack: {
    height: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.24)',
    overflow: 'hidden',
  },
  quotaFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#4ADE80',
  },
  passBody: {
    padding: spacing.md,
    alignItems: 'center',
  },
  qrFrame: {
    padding: 12,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
  },
  qrImage: {
    width: 170,
    height: 170,
  },
  qrCaption: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  metaRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
    borderTopWidth: 1,
  },
  metaCell: {
    flex: 1,
  },
  metaCellEnd: {
    alignItems: 'flex-end',
  },
  metaLabel: {
    fontFamily: fontFamily.regular,
    fontSize: 11,
  },
  metaVal: {
    fontFamily: fontFamily.bold,
    fontSize: 13.5,
    fontWeight: '700',
    marginTop: 2,
  },
  endText: {
    textAlign: 'right',
  },
  filterRow: {
    gap: 8,
    paddingBottom: spacing.sm,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterChipText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    fontWeight: '600',
  },
  periodBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
    marginBottom: spacing.sm,
  },
  periodBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodBtnText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12.5,
    fontWeight: '600',
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: spacing.sm,
  },
  infoBannerText: {
    flex: 1,
    fontFamily: fontFamily.regular,
    fontSize: 12.5,
    lineHeight: 18,
  },
  plansList: {
    gap: spacing.sm,
  },
  planCard: {
    width: '100%',
  },
  planCardContent: {
    padding: spacing.md,
    gap: 10,
  },
  planTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  planTitleCol: {
    flex: 1,
  },
  planName: {
    fontFamily: fontFamily.bold,
    fontSize: 15.5,
    fontWeight: '700',
  },
  planZone: {
    fontFamily: fontFamily.regular,
    fontSize: 12.5,
    marginTop: 2,
  },
  pricePill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
  },
  priceValue: {
    fontFamily: fontFamily.bold,
    fontSize: 14.5,
    fontWeight: '700',
  },
  planDesc: {
    fontFamily: fontFamily.regular,
    fontSize: 12.5,
    lineHeight: 18,
  },
  planBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  subscribeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: 12,
    marginTop: 2,
  },
  subscribeBtnText: {
    fontFamily: fontFamily.bold,
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
