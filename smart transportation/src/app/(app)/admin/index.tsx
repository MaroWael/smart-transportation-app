import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';

import { Avatar, Badge, Button, Card, Screen, ScreenHeader } from '@/components/ui';
import { fontFamily, fontSize, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { ApiError } from '@/lib/api';
import { localizeTransitText } from '@/lib/transit-ar';
import {
  AdminBookingItem,
  AdminFareRuleItem,
  AdminSubscriberItem,
  AdminUserItem,
  AdminUserRole,
  CongestionLevel,
  createTransitRuleApi,
  deleteTransitRuleApi,
  fetchAdminBookings,
  fetchAdminFareRules,
  fetchAdminSubscribers,
  fetchAdminUsers,
  fetchSubscriptionPlans,
  fetchTicketValidations,
  fetchTrafficOverview,
  fetchTransitRules,
  RuleCategory,
  simulateTrafficRefresh,
  SubscriptionPlanItem,
  TicketValidationLogItem,
  TrafficOverview,
  TransitRuleItem,
  updateAdminFareRulePrice,
  updateAdminUserRole,
  updateAdminUserStatus,
  updateSubscriptionPlanApi,
  updateTransitRuleApi,
} from '@/lib/transport-api';

type AdminSection =
  | 'fares'
  | 'traffic'
  | 'users'
  | 'audit'
  | 'rules'
  | 'subscriptions';
type AuditSubTab = 'bookings' | 'scans';
type SubsSubTab = 'subscribers' | 'pricing';
type TrafficFilter = 'ALL' | 'METRO' | 'BUS';

const SECTION_META: Record<AdminSection, { title: string; subtitle: string }> = {
  fares: {
    title: 'Fare Pricing',
    subtitle: 'Manage Cairo Metro & Ring Road BRT tiers',
  },
  traffic: {
    title: 'Traffic Monitor',
    subtitle: 'Live Cairo Metro & Ring Road BRT traffic',
  },
  users: {
    title: 'Users & Access',
    subtitle: 'Manage roles & block or unblock accounts',
  },
  audit: {
    title: 'Bookings & Audit',
    subtitle: 'Inspect platform bookings & gate scan log',
  },
  rules: {
    title: 'Rules & Fines',
    subtitle: 'Edit official Egyptian Metro & BRT policies',
  },
  subscriptions: {
    title: 'Subscription Plans',
    subtitle: 'Manage official Metro & BRT monthly & quarterly passes',
  },
};

const RULE_CATEGORIES: { key: RuleCategory; label: string; accent: string }[] = [
  { key: 'METRO_RULE', label: 'Metro', accent: '#0B4F8A' },
  { key: 'BRT_RULE', label: 'BRT', accent: '#D97706' },
  { key: 'FINE', label: 'Fines', accent: '#DC2626' },
];

const ROLE_OPTIONS: {
  value: AdminUserRole;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { value: 'PASSENGER', label: 'Rider', icon: 'person-outline' },
  { value: 'METRO_STAFF', label: 'Metro', icon: 'subway-outline' },
  { value: 'BRT_STAFF', label: 'BRT', icon: 'bus-outline' },
  { value: 'ADMIN', label: 'Admin', icon: 'shield-checkmark-outline' },
];

const TRAFFIC_LEVELS: {
  value: CongestionLevel;
  label: string;
  color: string;
  bg: string;
  border: string;
}[] = [
  { value: 'LOW', label: 'Low', color: '#15803D', bg: '#DCFCE7', border: '#86EFAC' },
  { value: 'MODERATE', label: 'Medium', color: '#B45309', bg: '#FEF3C7', border: '#FCD34D' },
  { value: 'HIGH', label: 'High', color: '#B91C1C', bg: '#FEE2E2', border: '#FCA5A5' },
];

function formatStopTier(
  minStops: number,
  maxStops: number,
  isAr = false
): string {
  if (isAr) {
    if (maxStops >= 99) return `${minStops}+ محطة`;
    return `${minStops}–${maxStops} محطة`;
  }
  if (maxStops >= 99) return `${minStops}+ stops`;
  return `${minStops}–${maxStops} stops`;
}

function getTrafficAccent(level: CongestionLevel): string {
  if (level === 'HIGH') return '#DC2626';
  if (level === 'MODERATE') return '#D97706';
  return '#16A34A';
}

function formatTimeHM(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Just now';
  }
}

function formatCairoClock(hour: number, minute: number): string {
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const mm = String(minute).padStart(2, '0');
  return `${h12}:${mm} ${period}`;
}

function parseSection(raw?: string | string[]): AdminSection {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (
    val === 'traffic' ||
    val === 'users' ||
    val === 'fares' ||
    val === 'audit' ||
    val === 'rules' ||
    val === 'subscriptions'
  ) {
    return val;
  }
  return 'fares';
}

export default function AdminWorkspaceScreen() {
  const { i18n } = useTranslation();
  const isAr = i18n.language === 'ar';
  const theme = useTheme();
  const router = useRouter();

  const sectionMeta: Record<AdminSection, { title: string; subtitle: string }> = isAr
    ? {
        fares: {
          title: 'أسعار التذاكر',
          subtitle: 'إدارة فئات مترو القاهرة والأتوبيس الترددي',
        },
        traffic: {
          title: 'مراقبة المرور',
          subtitle: 'حالة مرور مترو القاهرة والأتوبيس الترددي المباشرة',
        },
        users: {
          title: 'المستخدمون والصلاحيات',
          subtitle: 'تعديل الأدوار وحظر أو إلغاء حظر الحسابات',
        },
        audit: {
          title: 'الحجوزات وسجل التدقيق',
          subtitle: 'مراجعة حجوزات المنصة وسجل مسح البوابات',
        },
        rules: {
          title: 'القواعد والغرامات',
          subtitle: 'تعديل لوائح المترو والأتوبيس الترددي الرسمية',
        },
        subscriptions: {
          title: 'خطط الاشتراكات',
          subtitle: 'تعديل أسعار اشتراكات المترو والأتوبيس الترددي الرسمية',
        },
      }
    : SECTION_META;

  const roleOptions = ROLE_OPTIONS.map((r) => ({
    ...r,
    label: !isAr
      ? r.label
      : r.value === 'PASSENGER'
        ? 'راكب'
        : r.value === 'METRO_STAFF'
          ? 'مترو'
          : r.value === 'BRT_STAFF'
            ? 'ترددي'
            : 'مدير',
  }));

  const trafficLevels = TRAFFIC_LEVELS.map((l) => ({
    ...l,
    label: !isAr
      ? l.label
      : l.value === 'HIGH'
        ? 'مرتفع'
        : l.value === 'MODERATE'
          ? 'متوسط'
          : 'منخفض',
  }));

  const ruleCategories = RULE_CATEGORIES.map((c) => ({
    ...c,
    label: !isAr
      ? c.label
      : c.key === 'METRO_RULE'
        ? 'المترو'
        : c.key === 'BRT_RULE'
          ? 'الترددي'
          : 'الغرامات',
  }));

  const currencyLabel = isAr ? 'ج.م' : 'EGP';
  const params = useLocalSearchParams<{ section?: string }>();
  const { user, token, logout } = useAuth();

  const isAdmin = user?.role === 'ADMIN';

  const [activeTab, setActiveTab] = useState<AdminSection>(() =>
    parseSection(params.section)
  );
  const [auditTab, setAuditTab] = useState<AuditSubTab>('bookings');
  const [subsTab, setSubsTab] = useState<SubsSubTab>('subscribers');
  const [trafficFilter, setTrafficFilter] = useState<TrafficFilter>('ALL');
  const [ruleCategory, setRuleCategory] = useState<RuleCategory>('METRO_RULE');
  const [userSearch, setUserSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [fareRules, setFareRules] = useState<AdminFareRuleItem[]>([]);
  const [fareDrafts, setFareDrafts] = useState<Record<string, string>>({});
  const [subPlans, setSubPlans] = useState<SubscriptionPlanItem[]>([]);
  const [subDrafts, setSubDrafts] = useState<Record<string, string>>({});
  const [subscribers, setSubscribers] = useState<AdminSubscriberItem[]>([]);
  const [traffic, setTraffic] = useState<TrafficOverview | null>(null);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [bookings, setBookings] = useState<AdminBookingItem[]>([]);
  const [scanLogs, setScanLogs] = useState<TicketValidationLogItem[]>([]);
  const [transitRules, setTransitRules] = useState<TransitRuleItem[]>([]);

  // Rule Editor State (inline create or edit)
  const [editingRuleId, setEditingRuleId] = useState<string | 'NEW' | null>(null);
  const [ruleTitleDraft, setRuleTitleDraft] = useState('');
  const [ruleDescDraft, setRuleDescDraft] = useState('');
  const [ruleFineDraft, setRuleFineDraft] = useState('');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (params.section) {
      setActiveTab(parseSection(params.section));
    }
  }, [params.section]);

  const showBanner = useCallback(
    (type: 'success' | 'error', message: string) => {
      setBanner({ type, message });
    },
    []
  );

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), 3500);
    return () => clearTimeout(timer);
  }, [banner]);

  const loadAll = useCallback(async () => {
    if (!token || !isAdmin) {
      setLoading(false);
      return;
    }

    try {
      const [
        faresRes,
        trafficRes,
        usersRes,
        bookingsRes,
        logsRes,
        rulesRes,
        plansRes,
        subsRes,
      ] = await Promise.all([
        fetchAdminFareRules(token),
        fetchTrafficOverview(token),
        fetchAdminUsers(token),
        fetchAdminBookings(token),
        fetchTicketValidations(token),
        fetchTransitRules(token, true),
        fetchSubscriptionPlans(token, true),
        fetchAdminSubscribers(token),
      ]);

      setFareRules(faresRes);
      setFareDrafts(
        Object.fromEntries(faresRes.map((rule) => [rule.id, String(rule.price)]))
      );
      setSubPlans(plansRes);
      setSubDrafts(
        Object.fromEntries(plansRes.map((p) => [p.id, String(p.price)]))
      );
      setSubscribers(subsRes);
      setTraffic(trafficRes);
      setUsers(usersRes);
      setBookings(bookingsRes);
      setScanLogs(logsRes);
      setTransitRules(rulesRes);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
      showBanner('error', 'Failed to load data. Pull down to retry.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, isAdmin, logout, showBanner]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAll();
  };

  const adjustSubDraft = (planId: string, delta: number) => {
    const current = Number(subDrafts[planId] ?? 0);
    const next = Math.max(
      10,
      Math.min(20000, (Number.isFinite(current) ? current : 0) + delta)
    );
    setSubDrafts((prev) => ({ ...prev, [planId]: String(next) }));
  };

  const handleSaveSubPlan = async (plan: SubscriptionPlanItem) => {
    if (!token) return;
    const parsed = Number(subDrafts[plan.id]);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 20000) {
      showBanner(
        'error',
        isAr ? 'اكتب سعر اشتراك صحيح.' : 'Enter a valid subscription price.'
      );
      return;
    }

    setBusyId(plan.id);
    try {
      const updated = await updateSubscriptionPlanApi(
        plan.id,
        { price: parsed },
        token
      );
      setSubPlans((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p))
      );
      setSubDrafts((prev) => ({ ...prev, [updated.id]: String(updated.price) }));
      showBanner(
        'success',
        isAr
          ? `تم تحديث سعر ${updated.nameAr} إلى ${updated.price} ج.م`
          : `Updated ${updated.nameEn} to ${updated.price} EGP`
      );
    } catch {
      showBanner(
        'error',
        isAr ? 'تعذر تحديث سعر الاشتراك.' : 'Could not update subscription price.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const adjustFareDraft = (ruleId: string, delta: number) => {
    const current = Number(fareDrafts[ruleId] ?? 0);
    const next = Math.max(
      1,
      Math.min(500, (Number.isFinite(current) ? current : 0) + delta)
    );
    setFareDrafts((prev) => ({ ...prev, [ruleId]: String(next) }));
  };

  const handleSaveFare = async (rule: AdminFareRuleItem) => {
    if (!token) return;
    const parsed = Number(fareDrafts[rule.id]);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 500) {
      showBanner('error', 'Enter a valid fare between 1 and 500 EGP.');
      return;
    }

    setBusyId(rule.id);
    try {
      const updated = await updateAdminFareRulePrice(rule.id, parsed, token);
      setFareRules((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setFareDrafts((prev) => ({ ...prev, [updated.id]: String(updated.price) }));
      showBanner(
        'success',
        `${updated.transportType === 'METRO' ? 'Metro' : 'BRT'} (${formatStopTier(updated.minStops, updated.maxStops)}) saved at ${updated.price} ${updated.currency}.`
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
      showBanner('error', 'Could not update fare rule.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetSimulation = async () => {
    if (!token) return;
    setBusyId('simulate');
    try {
      const refreshed = await simulateTrafficRefresh(token);
      setTraffic(refreshed);
      showBanner('success', 'Traffic synced to current Cairo time.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
      showBanner('error', 'Could not refresh traffic simulation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleChange = async (
    target: AdminUserItem,
    nextRole: AdminUserRole
  ) => {
    if (!token || target.role === nextRole) return;
    if (target.id === user?.id && nextRole !== 'ADMIN') {
      showBanner('error', 'You cannot remove your own Admin role.');
      return;
    }

    setBusyId(target.id);
    try {
      const updated = await updateAdminUserRole(target.id, nextRole, token);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      showBanner(
        'success',
        `${updated.fullName} updated to ${nextRole.replace('_', ' ')}.`
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
      showBanner('error', 'Could not update user role.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleUserStatus = async (target: AdminUserItem) => {
    if (!token) return;
    if (target.id === user?.id) {
      showBanner('error', 'You cannot block your own admin account.');
      return;
    }

    const nextActive = !target.isActive;
    setBusyId(`status-${target.id}`);
    try {
      const updated = await updateAdminUserStatus(target.id, nextActive, token);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      showBanner(
        'success',
        nextActive
          ? `${updated.fullName} has been unblocked.`
          : `${updated.fullName} has been blocked.`
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
      showBanner('error', 'Could not update account status.');
    } finally {
      setBusyId(null);
    }
  };

  const openCreateRule = () => {
    setEditingRuleId('NEW');
    setRuleTitleDraft('');
    setRuleDescDraft('');
    setRuleFineDraft('');
  };

  const openEditRule = (rule: TransitRuleItem) => {
    setEditingRuleId(rule.id);
    setRuleCategory(rule.category);
    setRuleTitleDraft(rule.title);
    setRuleDescDraft(rule.description);
    setRuleFineDraft(rule.fineAmount ?? '');
  };

  const handleSaveRule = async () => {
    if (!token || !editingRuleId) return;
    if (ruleTitleDraft.trim().length < 3 || ruleDescDraft.trim().length < 5) {
      showBanner('error', 'Enter a valid title and description.');
      return;
    }

    setBusyId(`rule-${editingRuleId}`);
    try {
      const fineVal =
        ruleCategory === 'FINE' && ruleFineDraft.trim()
          ? ruleFineDraft.trim()
          : null;

      if (editingRuleId === 'NEW') {
        const created = await createTransitRuleApi(
          {
            category: ruleCategory,
            title: ruleTitleDraft.trim(),
            description: ruleDescDraft.trim(),
            fineAmount: fineVal,
          },
          token
        );
        setTransitRules((prev) => [...prev, created]);
        showBanner('success', `Added "${created.title}".`);
      } else {
        const updated = await updateTransitRuleApi(
          editingRuleId,
          {
            category: ruleCategory,
            title: ruleTitleDraft.trim(),
            description: ruleDescDraft.trim(),
            fineAmount: fineVal,
          },
          token
        );
        setTransitRules((prev) =>
          prev.map((r) => (r.id === updated.id ? updated : r))
        );
        showBanner('success', `Updated "${updated.title}".`);
      }
      setEditingRuleId(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
      showBanner('error', 'Could not save rule.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRule = async (rule: TransitRuleItem) => {
    if (!token) return;
    setBusyId(`del-${rule.id}`);
    try {
      await deleteTransitRuleApi(rule.id, token);
      setTransitRules((prev) => prev.filter((r) => r.id !== rule.id));
      if (editingRuleId === rule.id) setEditingRuleId(null);
      showBanner('success', `Deleted "${rule.title}".`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
      showBanner('error', 'Could not delete rule.');
    } finally {
      setBusyId(null);
    }
  };

  if (!isAdmin) {
    return (
      <Screen scrollable={false}>
        <ScreenHeader title="Admin Workspace" />
        <Card style={styles.restrictedCard} contentStyle={styles.restrictedContent}>
          <View style={[styles.restrictedIcon, { backgroundColor: '#FEE2E2' }]}>
            <Ionicons name="lock-closed" size={28} color="#DC2626" />
          </View>
          <Text style={[styles.restrictedTitle, { color: theme.textPrimary }]}>
            Administrator Access Required
          </Text>
          <Text style={[styles.restrictedSub, { color: theme.textSecondary }]}>
            Only accounts with the ADMIN role can manage fares, traffic overrides,
            and user permissions.
          </Text>
          <Button onPress={() => router.back()} style={styles.restrictedBtn}>
            Go Back
          </Button>
        </Card>
      </Screen>
    );
  }

  const meta = sectionMeta[activeTab];
  const metroRules = fareRules.filter((r) => r.transportType === 'METRO');
  const brtRules = fareRules.filter((r) => r.transportType === 'BUS');

  const query = userSearch.trim().toLowerCase();
  const filteredUsers = query
    ? users.filter(
        (u) =>
          u.fullName.toLowerCase().includes(query) ||
          u.email.toLowerCase().includes(query)
      )
    : users;

  return (
    <Screen
      scrollable
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={theme.primary}
          colors={[theme.primary]}
        />
      }
    >
      <ScreenHeader
        title={meta.title}
        subtitle={meta.subtitle}
        trailing={
          activeTab === 'traffic' ? (
            <Pressable
              accessibilityRole="button"
              disabled={busyId === 'simulate'}
              onPress={() => void handleResetSimulation()}
              style={[styles.simPillBtn, { backgroundColor: theme.accentSoft }]}
            >
              {busyId === 'simulate' ? (
                <ActivityIndicator size="small" color={theme.primary} />
              ) : (
                <>
                  <Ionicons name="refresh" size={14} color={theme.primary} />
                  <Text style={[styles.simPillText, { color: theme.primary }]}>
                    {isAr ? 'تحديث' : 'Refresh'}
                  </Text>
                </>
              )}
            </Pressable>
          ) : activeTab === 'rules' ? (
            <Pressable
              accessibilityRole="button"
              onPress={openCreateRule}
              style={[styles.simPillBtn, { backgroundColor: theme.primary }]}
            >
              <Ionicons name="add" size={15} color="#FFFFFF" />
              <Text style={[styles.simPillText, { color: '#FFFFFF' }]}>
                {isAr ? 'إضافة قاعدة' : 'Add Rule'}
              </Text>
            </Pressable>
          ) : null
        }
      />

      {/* Feedback Banner */}
      {banner ? (
        <View
          style={[
            styles.banner,
            {
              backgroundColor:
                banner.type === 'success' ? '#ECFDF5' : '#FEF2F2',
              borderColor: banner.type === 'success' ? '#6EE7B7' : '#FCA5A5',
            },
          ]}
        >
          <Ionicons
            name={banner.type === 'success' ? 'checkmark-circle' : 'alert-circle'}
            size={18}
            color={banner.type === 'success' ? '#059669' : '#DC2626'}
          />
          <Text
            style={[
              styles.bannerText,
              {
                color: banner.type === 'success' ? '#065F46' : '#991B1B',
              },
            ]}
          >
            {banner.message}
          </Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
            {isAr ? `جاري تحميل ${meta.title}…` : `Loading ${meta.title.toLowerCase()}…`}
          </Text>
        </View>
      ) : null}

      {/* FARES EDITOR */}
      {!loading && activeTab === 'fares' ? (
        <View style={styles.tabBody}>
          {[
            {
              title: isAr ? 'فئات أسعار مترو القاهرة' : 'Cairo Metro Fare Tiers',
              subtitle: isAr
                ? 'التسعير حسب عدد المحطات للخطوط 1 و 2 و 3'
                : 'Lines 1, 2 & 3 station-based pricing',
              icon: 'subway' as const,
              accent: '#0B4F8A',
              iconBg: '#DBEAFE',
              rules: metroRules,
            },
            {
              title: isAr
                ? 'الأتوبيس الترددي على الدائري'
                : 'Egyptian Ring Road BRT',
              subtitle: isAr
                ? 'أسعار المرحلتين الأولى والثانية'
                : 'Phase 1 & Phase 2 dedicated-lane fares',
              icon: 'bus' as const,
              accent: '#D97706',
              iconBg: '#FEF3C7',
              rules: brtRules,
            },
          ].map((group) => (
            <View key={group.title} style={styles.groupBlock}>
              <View style={styles.groupHeaderRow}>
                <View
                  style={[
                    styles.groupIconBadge,
                    { backgroundColor: group.iconBg },
                  ]}
                >
                  <Ionicons name={group.icon} size={15} color={group.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.groupTitle, { color: theme.textPrimary }]}>
                    {group.title}
                  </Text>
                  <Text
                    style={[styles.groupSub, { color: theme.textSecondary }]}
                  >
                    {group.subtitle}
                  </Text>
                </View>
              </View>

              {group.rules.map((rule) => {
                const draft = fareDrafts[rule.id] ?? String(rule.price);
                const isDirty = Number(draft) !== rule.price;
                const isBusy = busyId === rule.id;

                return (
                  <Card
                    key={rule.id}
                    style={[
                      styles.itemCard,
                      { borderLeftWidth: 3.5, borderLeftColor: group.accent },
                    ]}
                    contentStyle={styles.fareRowContent}
                  >
                    <View style={styles.fareInfo}>
                      <Text
                        style={[styles.fareTier, { color: theme.textPrimary }]}
                      >
                        {formatStopTier(rule.minStops, rule.maxStops, isAr)}
                      </Text>
                      <Text
                        style={[
                          styles.fareCurrent,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {isAr ? 'الحالي:' : 'Current:'} {rule.price}{' '}
                        {currencyLabel}
                      </Text>
                    </View>

                    <View style={styles.fareControls}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Decrease fare"
                        onPress={() => adjustFareDraft(rule.id, -1)}
                        style={[
                          styles.stepBtn,
                          {
                            backgroundColor: theme.surfaceAlt,
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name="remove"
                          size={16}
                          color={theme.textPrimary}
                        />
                      </Pressable>

                      <TextInput
                        value={draft}
                        onChangeText={(txt) =>
                          setFareDrafts((prev) => ({
                            ...prev,
                            [rule.id]: txt.replace(/[^0-9.]/g, ''),
                          }))
                        }
                        keyboardType="numeric"
                        maxLength={5}
                        style={[
                          styles.fareInput,
                          {
                            color: theme.textPrimary,
                            borderColor: isDirty ? theme.primary : theme.border,
                            backgroundColor: theme.surface,
                          },
                        ]}
                      />

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Increase fare"
                        onPress={() => adjustFareDraft(rule.id, 1)}
                        style={[
                          styles.stepBtn,
                          {
                            backgroundColor: theme.surfaceAlt,
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name="add"
                          size={16}
                          color={theme.textPrimary}
                        />
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        disabled={!isDirty || isBusy}
                        onPress={() => void handleSaveFare(rule)}
                        style={[
                          styles.saveBtn,
                          {
                            backgroundColor: isDirty
                              ? theme.primary
                              : theme.surfaceAlt,
                          },
                        ]}
                      >
                        {isBusy ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Text
                            style={[
                              styles.saveBtnText,
                              {
                                color: isDirty
                                  ? '#FFFFFF'
                                  : theme.textSecondary,
                              },
                            ]}
                          >
                            {isAr ? 'حفظ' : 'Save'}
                          </Text>
                        )}
                      </Pressable>
                    </View>
                  </Card>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}

      {/* SUBSCRIPTION PLANS & ACTIVE SUBSCRIBERS WORKSPACE */}
      {!loading && activeTab === 'subscriptions' ? (
        <View style={styles.tabBody}>
          {/* Clean 2-Tab Separation: Active Subscribers | Plan Pricing */}
          <View
            style={[
              styles.subToggleWrap,
              { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
            ]}
          >
            {(
              [
                {
                  key: 'subscribers',
                  label: isAr
                    ? `المشتركون (${subscribers.length})`
                    : `Subscribers (${subscribers.length})`,
                },
                {
                  key: 'pricing',
                  label: isAr
                    ? `أسعار الخطط (${subPlans.length})`
                    : `Plan Pricing (${subPlans.length})`,
                },
              ] as const
            ).map((tab) => {
              const active = subsTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  accessibilityRole="button"
                  onPress={() => setSubsTab(tab.key)}
                  style={[
                    styles.subToggleBtn,
                    active && { backgroundColor: theme.surface },
                  ]}
                >
                  <Text
                    style={[
                      styles.subToggleText,
                      {
                        color: active ? theme.primary : theme.textSecondary,
                        fontFamily: active
                          ? fontFamily.semiBold
                          : fontFamily.regular,
                      },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {subsTab === 'subscribers' ? (
            subscribers.length === 0 ? (
              <Card style={styles.itemCard} contentStyle={styles.emptyBox}>
                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                  {isAr
                    ? 'لسه مفيش مشتركين مسجلين.'
                    : 'No passenger subscriptions yet.'}
                </Text>
              </Card>
            ) : (
              subscribers.map((sub) => {
                const isMetro = sub.plan.transportType === 'METRO';
                const accent = isMetro ? theme.primary : '#6D28D9';
                const pct =
                  sub.tripsLimit > 0
                    ? Math.min(
                        100,
                        Math.round((sub.tripsRemaining / sub.tripsLimit) * 100)
                      )
                    : 0;
                const statusLabel =
                  sub.status === 'ACTIVE'
                    ? sub.isCheckedIn
                      ? isAr
                        ? 'داخل المحطة'
                        : 'Checked In'
                      : isAr
                        ? 'نشط'
                        : 'Active'
                    : sub.status === 'EXPIRED'
                      ? isAr
                        ? 'منتهي'
                        : 'Expired'
                      : sub.status === 'CANCELLED'
                        ? isAr
                          ? 'ملغي'
                          : 'Cancelled'
                        : isAr
                          ? 'معلق'
                          : 'Pending';

                return (
                  <Card
                    key={sub.id}
                    style={[
                      styles.itemCard,
                      { borderStartWidth: 4, borderStartColor: accent },
                    ]}
                    contentStyle={styles.auditItemContent}
                  >
                    <View style={styles.auditTopRow}>
                      <View style={{ flex: 1 }}>
                        <Text
                          numberOfLines={1}
                          style={[styles.auditRoute, { color: theme.textPrimary }]}
                        >
                          {sub.user.fullName}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[styles.auditMeta, { color: theme.textSecondary }]}
                        >
                          {isAr ? sub.plan.nameAr : sub.plan.nameEn} ·{' '}
                          {sub.amountPaid} {currencyLabel}
                        </Text>
                      </View>
                      <Badge
                        label={statusLabel}
                        variant={sub.status === 'ACTIVE' ? 'success' : 'neutral'}
                        size="sm"
                      />
                    </View>

                    {/* Remaining Trips Progress */}
                    <View style={{ marginTop: 8, gap: 4 }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                        }}
                      >
                        <Text
                          style={[
                            styles.ticketCodeText,
                            { color: theme.textSecondary },
                          ]}
                        >
                          {isAr ? 'كود الاشتراك:' : 'Pass:'} {sub.passCode}
                        </Text>
                        <Text
                          style={[
                            styles.ticketCodeText,
                            { color: theme.textPrimary, fontWeight: '600' },
                          ]}
                        >
                          {isAr
                            ? `متبقي ${sub.tripsRemaining}/${sub.tripsLimit} رحلة`
                            : `${sub.tripsRemaining}/${sub.tripsLimit} trips left`}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.loadBarTrack,
                          { backgroundColor: theme.surfaceAlt },
                        ]}
                      >
                        <View
                          style={[
                            styles.loadBarFill,
                            { width: `${pct}%`, backgroundColor: accent },
                          ]}
                        />
                      </View>
                    </View>

                    <View style={styles.auditBottomRow}>
                      <Text
                        style={[
                          styles.ticketCodeText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {sub.user.email}
                      </Text>
                      <Text
                        style={[
                          styles.ticketCodeText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {isAr ? 'حتى ' : 'Exp: '}
                        {new Date(sub.expiresAt).toLocaleDateString(
                          isAr ? 'ar-EG' : 'en-US',
                          { month: 'short', day: 'numeric' }
                        )}
                      </Text>
                    </View>
                  </Card>
                );
              })
            )
          ) : subPlans.length > 0 ? (
            <View style={styles.groupBlock}>
              <View style={styles.groupHeaderRow}>
                <View
                  style={[
                    styles.groupIconBadge,
                    { backgroundColor: '#EDE9FE' },
                  ]}
                >
                  <Ionicons name="card-outline" size={16} color="#6D28D9" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.groupTitle, { color: theme.textPrimary }]}
                  >
                    {isAr
                      ? 'خطط الاشتراكات الشهرية والربع سنوية'
                      : 'Monthly & Quarterly Subscription Plans'}
                  </Text>
                  <Text
                    style={[styles.groupSub, { color: theme.textSecondary }]}
                  >
                    {isAr
                      ? `${subPlans.length} خطة رسمية للمترو والأتوبيس الترددي`
                      : `${subPlans.length} official Metro & BRT subscription tiers`}
                  </Text>
                </View>
              </View>

              {subPlans.map((plan) => {
                const draft = subDrafts[plan.id] ?? String(plan.price);
                const isDirty = Number(draft) !== plan.price;
                const isBusy = busyId === plan.id;
                const accent =
                  plan.transportType === 'METRO' ? theme.primary : '#6D28D9';

                return (
                  <Card
                    key={plan.id}
                    style={[
                      styles.itemCard,
                      { borderStartWidth: 3.5, borderStartColor: accent },
                    ]}
                    contentStyle={styles.fareRowContent}
                  >
                    <View style={styles.fareInfo}>
                      <Text
                        numberOfLines={1}
                        style={[styles.fareTier, { color: theme.textPrimary }]}
                      >
                        {isAr ? plan.nameAr : plan.nameEn}
                      </Text>
                      <Text
                        style={[
                          styles.fareCurrent,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {isAr
                          ? `${plan.tripsLimit} رحلة · الحالي: ${plan.price} ${currencyLabel}`
                          : `${plan.tripsLimit} trips · Current: ${plan.price} ${currencyLabel}`}
                      </Text>
                    </View>

                    <View style={styles.fareControls}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => adjustSubDraft(plan.id, -10)}
                        style={[
                          styles.stepBtn,
                          {
                            backgroundColor: theme.surfaceAlt,
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name="remove"
                          size={16}
                          color={theme.textPrimary}
                        />
                      </Pressable>

                      <TextInput
                        value={draft}
                        onChangeText={(txt) =>
                          setSubDrafts((prev) => ({
                            ...prev,
                            [plan.id]: txt.replace(/[^0-9.]/g, ''),
                          }))
                        }
                        keyboardType="numeric"
                        maxLength={5}
                        style={[
                          styles.fareInput,
                          {
                            color: theme.textPrimary,
                            borderColor: isDirty ? theme.primary : theme.border,
                            backgroundColor: theme.surface,
                          },
                        ]}
                      />

                      <Pressable
                        accessibilityRole="button"
                        onPress={() => adjustSubDraft(plan.id, 10)}
                        style={[
                          styles.stepBtn,
                          {
                            backgroundColor: theme.surfaceAlt,
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name="add"
                          size={16}
                          color={theme.textPrimary}
                        />
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        disabled={!isDirty || isBusy}
                        onPress={() => void handleSaveSubPlan(plan)}
                        style={[
                          styles.saveBtn,
                          {
                            backgroundColor: isDirty
                              ? theme.primary
                              : theme.surfaceAlt,
                          },
                        ]}
                      >
                        {isBusy ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Text
                            style={[
                              styles.saveBtnText,
                              {
                                color: isDirty
                                  ? '#FFFFFF'
                                  : theme.textSecondary,
                              },
                            ]}
                          >
                            {isAr ? 'حفظ' : 'Save'}
                          </Text>
                        )}
                      </Pressable>
                    </View>
                  </Card>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* TRAFFIC MONITOR (Rich read-only system telemetry) */}
      {!loading && activeTab === 'traffic' ? (
        <View style={styles.tabBody}>
          {traffic ? (
            <View
              style={[styles.trafficHeroCard, { backgroundColor: theme.primary }]}
            >
              <View style={styles.trafficHeroTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.trafficHeroEyebrow}>
                    {isAr ? 'محرك مرور القاهرة' : 'CAIRO TRAFFIC ENGINE'} ·{' '}
                    {isAr
                      ? localizeTransitText(traffic.context.dayName, true)
                      : traffic.context.dayName.toUpperCase()}{' '}
                    {formatCairoClock(
                      traffic.context.hour,
                      traffic.context.minute
                    )}
                  </Text>
                  <Text style={styles.trafficHeroTitle}>
                    {localizeTransitText(traffic.context.periodLabel, isAr)}
                  </Text>
                </View>
                <View style={styles.trafficModePill}>
                  <Text style={styles.trafficModeText}>
                    {traffic.context.isRushHour
                      ? isAr
                        ? 'وقت ذروة'
                        : 'RUSH HOUR'
                      : traffic.context.isWeekendOrHoliday
                        ? isAr
                          ? 'عطلة'
                          : 'WEEKEND'
                        : isAr
                          ? 'عادي'
                          : 'STANDARD'}
                  </Text>
                </View>
              </View>

              <View style={styles.trafficSummaryRow}>
                <View style={styles.trafficSummaryBox}>
                  <View style={styles.trafficSummaryDotRow}>
                    <View
                      style={[styles.levelDot, { backgroundColor: '#F87171' }]}
                    />
                    <Text style={styles.trafficSummaryLabel}>
                      {isAr ? 'مرتفع' : 'High'}
                    </Text>
                  </View>
                  <Text style={styles.trafficSummaryVal}>
                    {traffic.summary.high}
                  </Text>
                </View>

                <View style={styles.trafficSummaryBox}>
                  <View style={styles.trafficSummaryDotRow}>
                    <View
                      style={[styles.levelDot, { backgroundColor: '#FBBF24' }]}
                    />
                    <Text style={styles.trafficSummaryLabel}>
                      {isAr ? 'متوسط' : 'Medium'}
                    </Text>
                  </View>
                  <Text style={styles.trafficSummaryVal}>
                    {traffic.summary.moderate}
                  </Text>
                </View>

                <View style={styles.trafficSummaryBox}>
                  <View style={styles.trafficSummaryDotRow}>
                    <View
                      style={[styles.levelDot, { backgroundColor: '#4ADE80' }]}
                    />
                    <Text style={styles.trafficSummaryLabel}>
                      {isAr ? 'منخفض' : 'Low'}
                    </Text>
                  </View>
                  <Text style={styles.trafficSummaryVal}>
                    {traffic.summary.low}
                  </Text>
                </View>

                <View style={styles.trafficSummaryBox}>
                  <Text style={styles.trafficSummaryLabel}>
                    {isAr ? 'متوسط السرعة' : 'Avg Speed'}
                  </Text>
                  <Text style={styles.trafficSummaryVal}>
                    {traffic.segments.length > 0
                      ? Math.round(
                          traffic.segments.reduce(
                            (acc, s) => acc + s.averageSpeedKmh,
                            0
                          ) / traffic.segments.length
                        )
                      : '—'}
                    <Text style={styles.trafficSpeedUnit}>
                      {isAr ? ' كم/س' : ' km/h'}
                    </Text>
                  </Text>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/map?layer=TRAFFIC' as any)}
                style={styles.openMapBtn}
              >
                <Ionicons name="map-outline" size={15} color={theme.primary} />
                <Text style={[styles.openMapBtnText, { color: theme.primary }]}>
                  {isAr
                    ? 'عرض المحاور على الخريطة المباشرة'
                    : 'Inspect Corridors on Live Map'}
                </Text>
                <Ionicons
                  name={isAr ? 'arrow-back' : 'arrow-forward'}
                  size={14}
                  color={theme.primary}
                />
              </Pressable>
            </View>
          ) : null}

          {/* All | Metro | BRT Traffic Filter */}
          <View
            style={[
              styles.subToggleWrap,
              { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
            ]}
          >
            {(
              [
                {
                  key: 'ALL',
                  label: `${isAr ? 'الكل' : 'All'} (${traffic?.segments.length ?? 0})`,
                },
                {
                  key: 'METRO',
                  label: `${isAr ? 'المترو' : 'Metro'} (${(traffic?.segments ?? []).filter((s) => s.transportType === 'METRO' || s.busRouteCode.startsWith('M')).length})`,
                },
                {
                  key: 'BUS',
                  label: `${isAr ? 'الترددي' : 'BRT'} (${(traffic?.segments ?? []).filter((s) => s.transportType !== 'METRO' && !s.busRouteCode.startsWith('M')).length})`,
                },
              ] as const
            ).map((opt) => {
              const active = trafficFilter === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setTrafficFilter(opt.key)}
                  style={[
                    styles.subToggleBtn,
                    active && { backgroundColor: theme.surface },
                  ]}
                >
                  <Text
                    style={[
                      styles.subToggleText,
                      {
                        color: active ? theme.primary : theme.textSecondary,
                        fontFamily: active
                          ? fontFamily.semiBold
                          : fontFamily.regular,
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {(traffic?.segments ?? [])
            .filter((seg) => {
              const isMetro =
                seg.transportType === 'METRO' || seg.busRouteCode.startsWith('M');
              if (trafficFilter === 'METRO') return isMetro;
              if (trafficFilter === 'BUS') return !isMetro;
              return true;
            })
            .map((seg) => {
            const accent = getTrafficAccent(seg.congestionLevel);
            const levelMeta =
              trafficLevels.find((l) => l.value === seg.congestionLevel) ??
              trafficLevels[0];
            const pctRaw =
              seg.congestionScore <= 1
                ? seg.congestionScore * 100
                : seg.congestionScore;
            const scorePct = Math.max(5, Math.min(100, Math.round(pctRaw)));
            return (
              <Card
                key={seg.id}
                style={[
                  styles.itemCard,
                  { borderLeftWidth: 4, borderLeftColor: accent },
                ]}
                contentStyle={styles.trafficRichCard}
              >
                <View style={styles.trafficItemTop}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.trafficTitleRow}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.trafficSegName,
                          { color: theme.textPrimary },
                        ]}
                      >
                        {localizeTransitText(seg.segmentName, isAr)}
                      </Text>
                    </View>
                    <View style={styles.trafficRouteSubRow}>
                      <View
                        style={[
                          styles.routeCodePill,
                          { backgroundColor: theme.accentSoft },
                        ]}
                      >
                        <Text
                          style={[styles.routeCodeText, { color: theme.primary }]}
                        >
                          {localizeTransitText(seg.busRouteCode, isAr)}
                        </Text>
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.trafficRouteName,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {localizeTransitText(seg.busRouteName, isAr)}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.readOnlyTrafficBadge,
                      {
                        backgroundColor: levelMeta.bg,
                        borderColor: levelMeta.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.levelDot,
                        { backgroundColor: levelMeta.color },
                      ]}
                    />
                    <Text
                      style={[
                        styles.readOnlyTrafficText,
                        { color: levelMeta.color },
                      ]}
                    >
                      {levelMeta.label}
                    </Text>
                  </View>
                </View>

                {/* Visual Congestion Load Bar */}
                <View style={styles.loadBarSection}>
                  <View style={styles.loadBarHeader}>
                    <Text
                      style={[
                        styles.loadBarLabel,
                        { color: theme.textSecondary },
                      ]}
                    >
                      {isAr ? 'نسبة الازدحام' : 'Congestion Load'}
                    </Text>
                    <Text
                      style={[styles.loadBarPct, { color: levelMeta.color }]}
                    >
                      {scorePct}%
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.loadBarTrack,
                      { backgroundColor: theme.surfaceAlt },
                    ]}
                  >
                    <View
                      style={[
                        styles.loadBarFill,
                        { width: `${scorePct}%`, backgroundColor: accent },
                      ]}
                    />
                  </View>
                </View>

                {/* 3-Column Metrics Strip */}
                <View
                  style={[
                    styles.metricsStrip,
                    {
                      backgroundColor: theme.surfaceAlt,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <View style={styles.metricCell}>
                    <Ionicons
                      name="speedometer-outline"
                      size={14}
                      color={theme.primary}
                    />
                    <Text
                      style={[styles.metricValue, { color: theme.textPrimary }]}
                    >
                      {seg.averageSpeedKmh} {isAr ? 'كم/س' : 'km/h'}
                    </Text>
                    <Text
                      style={[
                        styles.metricLabel,
                        { color: theme.textSecondary },
                      ]}
                    >
                      {isAr ? 'متوسط السرعة' : 'Avg Speed'}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.metricDivider,
                      { backgroundColor: theme.border },
                    ]}
                  />

                  <View style={styles.metricCell}>
                    <Ionicons
                      name="time-outline"
                      size={14}
                      color={accent}
                    />
                    <Text
                      style={[styles.metricValue, { color: theme.textPrimary }]}
                    >
                      +{seg.delayMinutes} {isAr ? 'د' : 'min'}
                    </Text>
                    <Text
                      style={[
                        styles.metricLabel,
                        { color: theme.textSecondary },
                      ]}
                    >
                      {isAr ? 'التأخير المتوقع' : 'Est. Delay'}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.metricDivider,
                      { backgroundColor: theme.border },
                    ]}
                  />

                  <View style={styles.metricCell}>
                    <Ionicons
                      name="sync-outline"
                      size={14}
                      color={theme.textSecondary}
                    />
                    <Text
                      style={[styles.metricValue, { color: theme.textPrimary }]}
                    >
                      {formatTimeHM(seg.updatedAt)}
                    </Text>
                    <Text
                      style={[
                        styles.metricLabel,
                        { color: theme.textSecondary },
                      ]}
                    >
                      {isAr ? 'آخر تحديث' : 'Updated'}
                    </Text>
                  </View>
                </View>
              </Card>
            );
          })}
        </View>
      ) : null}

      {/* USERS ROLE & ACCESS MANAGER */}
      {!loading && activeTab === 'users' ? (
        <View style={styles.tabBody}>
          {/* Search Bar */}
          <View
            style={[
              styles.searchWrap,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Ionicons name="search" size={16} color={theme.textSecondary} />
            <TextInput
              value={userSearch}
              onChangeText={setUserSearch}
              placeholder={
                isAr
                  ? 'ابحث عن مستخدم بالاسم أو البريد...'
                  : 'Search users by name or email...'
              }
              placeholderTextColor={theme.textSecondary}
              style={[styles.searchInput, { color: theme.textPrimary }]}
            />
            {userSearch.length > 0 ? (
              <Pressable onPress={() => setUserSearch('')}>
                <Ionicons
                  name="close-circle"
                  size={17}
                  color={theme.textSecondary}
                />
              </Pressable>
            ) : null}
          </View>

          {filteredUsers.map((item) => {
            const isSelf = item.id === user?.id;
            const isRoleBusy = busyId === item.id;
            const isStatusBusy = busyId === `status-${item.id}`;
            const isBlocked = !item.isActive;

            return (
              <Card
                key={item.id}
                style={[
                  styles.itemCard,
                  isBlocked && {
                    borderLeftWidth: 3.5,
                    borderLeftColor: '#DC2626',
                  },
                ]}
                contentStyle={styles.userItemContent}
              >
                <View style={styles.userTopRow}>
                  <Avatar name={item.fullName || item.email} size={38} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.userNameRow}>
                      <Text
                        numberOfLines={1}
                        style={[styles.userName, { color: theme.textPrimary }]}
                      >
                        {item.fullName}
                      </Text>
                      {isSelf ? (
                        <Badge
                          label={isAr ? 'أنت' : 'You'}
                          variant="neutral"
                          size="sm"
                        />
                      ) : null}
                      {isBlocked ? (
                        <View style={styles.blockedPill}>
                          <Text style={styles.blockedPillText}>
                            {isAr ? 'محظور' : 'Blocked'}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.userEmail, { color: theme.textSecondary }]}
                    >
                      {item.email}
                    </Text>
                  </View>

                  {!isSelf ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={isStatusBusy || isRoleBusy}
                      onPress={() => void handleToggleUserStatus(item)}
                      style={[
                        styles.blockBtn,
                        {
                          backgroundColor: isBlocked ? '#DCFCE7' : '#FEE2E2',
                          borderColor: isBlocked ? '#86EFAC' : '#FCA5A5',
                        },
                      ]}
                    >
                      {isStatusBusy ? (
                        <ActivityIndicator
                          size="small"
                          color={isBlocked ? '#15803D' : '#DC2626'}
                        />
                      ) : (
                        <>
                          <Ionicons
                            name={isBlocked ? 'checkmark-circle-outline' : 'ban-outline'}
                            size={13}
                            color={isBlocked ? '#15803D' : '#DC2626'}
                          />
                          <Text
                            style={[
                              styles.blockBtnText,
                              { color: isBlocked ? '#15803D' : '#DC2626' },
                            ]}
                          >
                            {isBlocked
                              ? isAr
                                ? 'إلغاء الحظر'
                                : 'Unblock'
                              : isAr
                                ? 'حظر'
                                : 'Block'}
                          </Text>
                        </>
                      )}
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.pillRow}>
                  {roleOptions.map((opt) => {
                    const selected = item.role === opt.value;
                    const disabled =
                      isRoleBusy || isStatusBusy || (isSelf && opt.value !== 'ADMIN');
                    return (
                      <Pressable
                        key={opt.value}
                        accessibilityRole="button"
                        disabled={disabled}
                        onPress={() => void handleRoleChange(item, opt.value)}
                        style={[
                          styles.roleBtnPill,
                          {
                            backgroundColor: selected
                              ? theme.primary
                              : theme.surfaceAlt,
                            borderColor: selected ? theme.primary : theme.border,
                            opacity: disabled && !selected ? 0.45 : 1,
                          },
                        ]}
                      >
                        <Ionicons
                          name={opt.icon}
                          size={13}
                          color={selected ? '#FFFFFF' : theme.textSecondary}
                        />
                        <Text
                          style={[
                            styles.roleBtnText,
                            {
                              color: selected ? '#FFFFFF' : theme.textSecondary,
                              fontFamily: selected
                                ? fontFamily.semiBold
                                : fontFamily.regular,
                            },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </Card>
            );
          })}
        </View>
      ) : null}

      {/* BOOKINGS & GATE AUDIT */}
      {!loading && activeTab === 'audit' ? (
        <View style={styles.tabBody}>
          <View
            style={[
              styles.subToggleWrap,
              { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
            ]}
          >
            {(
              [
                {
                  key: 'bookings',
                  label: `${isAr ? 'الحجوزات' : 'Bookings'} (${bookings.length})`,
                },
                {
                  key: 'scans',
                  label: `${isAr ? 'مسح البوابات' : 'Gate Scans'} (${scanLogs.length})`,
                },
              ] as const
            ).map((tab) => {
              const active = auditTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setAuditTab(tab.key)}
                  style={[
                    styles.subToggleBtn,
                    active && { backgroundColor: theme.surface },
                  ]}
                >
                  <Text
                    style={[
                      styles.subToggleText,
                      {
                        color: active ? theme.primary : theme.textSecondary,
                        fontFamily: active
                          ? fontFamily.semiBold
                          : fontFamily.regular,
                      },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {auditTab === 'bookings' ? (
            bookings.length === 0 ? (
              <Card style={styles.itemCard} contentStyle={styles.emptyBox}>
                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                  {isAr ? 'لا توجد حجوزات مسجلة بعد.' : 'No bookings recorded yet.'}
                </Text>
              </Card>
            ) : (
              bookings.map((b) => {
                const ticket = b.ticket;

                return (
                  <Card
                    key={b.id}
                    style={styles.itemCard}
                    contentStyle={styles.auditItemContent}
                  >
                    <View style={styles.auditTopRow}>
                      <View style={{ flex: 1 }}>
                        <Text
                          numberOfLines={1}
                          style={[styles.auditRoute, { color: theme.textPrimary }]}
                        >
                          {localizeTransitText(b.originName, isAr)}{' '}
                          {isAr ? '←' : '→'}{' '}
                          {localizeTransitText(b.destinationName, isAr)}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[styles.auditMeta, { color: theme.textSecondary }]}
                        >
                          {b.passenger.fullName} ·{' '}
                          {b.transportType === 'METRO'
                            ? isAr
                              ? 'المترو'
                              : 'Metro'
                            : localizeTransitText(b.busRouteCode ?? 'BRT', isAr)}{' '}
                          · {b.totalAmount} {currencyLabel}
                        </Text>
                      </View>
                      <Badge
                        label={(() => {
                          const st = ticket?.status ?? b.status;
                          if (!isAr) return st;
                          if (st === 'ACTIVE') return 'نشطة';
                          if (st === 'CHECKED_IN') return 'تم الدخول';
                          if (st === 'USED') return 'مستخدمة';
                          if (st === 'EXPIRED') return 'منتهية';
                          if (st === 'PENDING') return 'معلقة';
                          if (st === 'CANCELLED') return 'ملغية';
                          if (st === 'FAILED') return 'فشلت';
                          if (st === 'CONFIRMED') return 'مؤكدة';
                          return st;
                        })()}
                        variant={
                          ticket?.status === 'ACTIVE' ||
                          ticket?.status === 'CHECKED_IN'
                            ? 'success'
                            : 'neutral'
                        }
                        size="sm"
                      />
                    </View>

                    {ticket ? (
                      <View style={styles.auditBottomRow}>
                        <Text
                          style={[
                            styles.ticketCodeText,
                            { color: theme.textSecondary },
                          ]}
                        >
                          {isAr ? 'كود التذكرة:' : 'Ticket Code:'}{' '}
                          {ticket.ticketCode}
                        </Text>
                      </View>
                    ) : null}
                  </Card>
                );
              })
            )
          ) : scanLogs.length === 0 ? (
            <Card style={styles.itemCard} contentStyle={styles.emptyBox}>
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                {isAr
                  ? 'لا توجد عمليات مسح مسجلة بعد.'
                  : 'No gate scans recorded yet.'}
              </Text>
            </Card>
          ) : (
            scanLogs.map((scan) => {
              const isValid =
                scan.result === 'CHECK_IN' ||
                scan.result === 'CHECK_OUT' ||
                scan.result === 'VALID';
              return (
                <Card
                  key={scan.id}
                  style={styles.itemCard}
                  contentStyle={styles.auditItemContent}
                >
                  <View style={styles.auditTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={[styles.auditRoute, { color: theme.textPrimary }]}
                      >
                        {scan.ticket
                          ? `${localizeTransitText(scan.ticket.booking.originName, isAr)} → ${localizeTransitText(scan.ticket.booking.destinationName, isAr)}`
                          : scan.scannedCode}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.auditMeta, { color: theme.textSecondary }]}
                      >
                        {isAr ? 'الموظف:' : 'Staff:'} {scan.employee.fullName}
                        {scan.ticket
                          ? ` · ${isAr ? 'الراكب:' : 'Rider:'} ${scan.ticket.booking.passengerName}`
                          : ''}
                      </Text>
                    </View>
                    <Badge
                      label={scan.result.replace('_', ' ')}
                      variant={isValid ? 'success' : 'neutral'}
                      size="sm"
                    />
                  </View>
                </Card>
              );
            })
          )}
        </View>
      ) : null}

      {/* RULES & FINES EDITOR */}
      {!loading && activeTab === 'rules' ? (
        <View style={styles.tabBody}>
          {/* Category Switcher */}
          <View
            style={[
              styles.subToggleWrap,
              { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
            ]}
          >
            {ruleCategories.map((cat) => {
              const active = ruleCategory === cat.key;
              const count = transitRules.filter(
                (r) => r.category === cat.key
              ).length;
              return (
                <Pressable
                  key={cat.key}
                  onPress={() => {
                    setRuleCategory(cat.key);
                    setEditingRuleId(null);
                  }}
                  style={[
                    styles.subToggleBtn,
                    active && { backgroundColor: theme.surface },
                  ]}
                >
                  <Text
                    style={[
                      styles.subToggleText,
                      {
                        color: active ? cat.accent : theme.textSecondary,
                        fontFamily: active
                          ? fontFamily.semiBold
                          : fontFamily.regular,
                      },
                    ]}
                  >
                    {cat.label} ({count})
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Inline Create / Edit Rule Form */}
          {editingRuleId ? (
            <Card
              style={[
                styles.itemCard,
                { borderWidth: 1.5, borderColor: theme.primary },
              ]}
              contentStyle={styles.ruleFormContent}
            >
              <Text style={[styles.ruleFormTitle, { color: theme.textPrimary }]}>
                {editingRuleId === 'NEW'
                  ? isAr
                    ? 'إضافة قاعدة جديدة'
                    : 'Add New Rule'
                  : isAr
                    ? 'تعديل القاعدة'
                    : 'Edit Rule'}
              </Text>

              <TextInput
                value={ruleTitleDraft}
                onChangeText={setRuleTitleDraft}
                placeholder={isAr ? 'عنوان القاعدة...' : 'Rule title...'}
                placeholderTextColor={theme.textSecondary}
                style={[
                  styles.ruleInput,
                  {
                    color: theme.textPrimary,
                    borderColor: theme.border,
                    backgroundColor: theme.surfaceAlt,
                  },
                ]}
              />

              {ruleCategory === 'FINE' ? (
                <TextInput
                  value={ruleFineDraft}
                  onChangeText={setRuleFineDraft}
                  placeholder={
                    isAr
                      ? 'قيمة الغرامة (مثال: 100 ج.م)'
                      : 'Fine amount (e.g. 100 EGP or 300 EGP / min)'
                  }
                  placeholderTextColor={theme.textSecondary}
                  style={[
                    styles.ruleInput,
                    {
                      color: theme.textPrimary,
                      borderColor: theme.border,
                      backgroundColor: theme.surfaceAlt,
                    },
                  ]}
                />
              ) : null}

              <TextInput
                value={ruleDescDraft}
                onChangeText={setRuleDescDraft}
                placeholder={isAr ? 'تفاصيل القاعدة...' : 'Rule description...'}
                placeholderTextColor={theme.textSecondary}
                multiline
                numberOfLines={3}
                style={[
                  styles.ruleInput,
                  styles.ruleTextarea,
                  {
                    color: theme.textPrimary,
                    borderColor: theme.border,
                    backgroundColor: theme.surfaceAlt,
                  },
                ]}
              />

              <View style={styles.ruleFormActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setEditingRuleId(null)}
                  style={[
                    styles.ruleCancelBtn,
                    { backgroundColor: theme.surfaceAlt },
                  ]}
                >
                  <Text
                    style={[
                      styles.ruleCancelText,
                      { color: theme.textSecondary },
                    ]}
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busyId === `rule-${editingRuleId}`}
                  onPress={() => void handleSaveRule()}
                  style={[
                    styles.ruleSaveBtn,
                    { backgroundColor: theme.primary },
                  ]}
                >
                  {busyId === `rule-${editingRuleId}` ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.ruleSaveText}>
                      {isAr ? 'حفظ القاعدة' : 'Save Rule'}
                    </Text>
                  )}
                </Pressable>
              </View>
            </Card>
          ) : null}

          {transitRules
            .filter((r) => r.category === ruleCategory)
            .map((rule) => {
              const catMeta =
                ruleCategories.find((c) => c.key === rule.category) ??
                ruleCategories[0];
              const isDeleting = busyId === `del-${rule.id}`;
              return (
                <Card
                  key={rule.id}
                  style={[
                    styles.itemCard,
                    { borderLeftWidth: 3.5, borderLeftColor: catMeta.accent },
                  ]}
                  contentStyle={styles.ruleAdminCard}
                >
                  <View style={styles.ruleAdminTop}>
                    <Text
                      style={[
                        styles.ruleAdminTitle,
                        { color: theme.textPrimary },
                      ]}
                    >
                      {localizeTransitText(rule.title, isAr)}
                    </Text>
                    {rule.fineAmount ? (
                      <View style={styles.blockedPill}>
                        <Text style={styles.blockedPillText}>
                          {localizeTransitText(rule.fineAmount, isAr)}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <Text
                    style={[
                      styles.ruleAdminDesc,
                      { color: theme.textSecondary },
                    ]}
                  >
                    {localizeTransitText(rule.description, isAr)}
                  </Text>

                  <View style={styles.ruleAdminActions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openEditRule(rule)}
                      style={[
                        styles.ruleActionBtn,
                        { backgroundColor: theme.accentSoft },
                      ]}
                    >
                      <Ionicons
                        name="create-outline"
                        size={13}
                        color={theme.primary}
                      />
                      <Text
                        style={[
                          styles.ruleActionText,
                          { color: theme.primary },
                        ]}
                      >
                        {isAr ? 'تعديل' : 'Edit'}
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      disabled={isDeleting}
                      onPress={() => void handleDeleteRule(rule)}
                      style={[
                        styles.ruleActionBtn,
                        { backgroundColor: '#FEE2E2' },
                      ]}
                    >
                      {isDeleting ? (
                        <ActivityIndicator size="small" color="#DC2626" />
                      ) : (
                        <>
                          <Ionicons
                            name="trash-outline"
                            size={13}
                            color="#DC2626"
                          />
                          <Text
                            style={[
                              styles.ruleActionText,
                              { color: '#DC2626' },
                            ]}
                          >
                            {isAr ? 'حذف' : 'Delete'}
                          </Text>
                        </>
                      )}
                    </Pressable>
                  </View>
                </Card>
              );
            })}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  simPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  simPillText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: spacing.md,
  },
  bannerText: {
    flex: 1,
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.caption,
  },
  loadingWrap: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.caption,
  },
  tabBody: {
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  groupBlock: {
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  groupIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupTitle: {
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
  },
  groupSub: {
    fontFamily: fontFamily.regular,
    fontSize: 11.5,
  },
  itemCard: {
    marginBottom: 2,
    overflow: 'hidden',
  },
  fareRowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  fareInfo: {
    flex: 1,
  },
  fareTier: {
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
  },
  fareCurrent: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
    marginTop: 2,
  },
  fareControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fareInput: {
    width: 52,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    textAlign: 'center',
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
    paddingVertical: 0,
  },
  saveBtn: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
  },
  trafficContextBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  trafficContextText: {
    flex: 1,
    fontFamily: fontFamily.semiBold,
    fontSize: 12.5,
  },
  trafficItemContent: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 10,
  },
  trafficItemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trafficTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trafficSegName: {
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
    flexShrink: 1,
  },
  routeCodePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  routeCodeText: {
    fontFamily: fontFamily.bold,
    fontSize: 10,
  },
  trafficSegMeta: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
    marginTop: 2,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 8,
  },
  levelPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  levelDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  levelText: {
    fontSize: 12,
  },
  readOnlyTrafficBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  readOnlyTrafficText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
  },
  trafficHeroCard: {
    borderRadius: 18,
    padding: 15,
    marginBottom: 4,
    gap: 12,
    shadowColor: '#0B4F8A',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  trafficHeroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  trafficHeroEyebrow: {
    fontFamily: fontFamily.semiBold,
    fontSize: 10,
    color: 'rgba(255,255,255,0.78)',
    letterSpacing: 0.7,
  },
  trafficHeroTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 17,
    color: '#FFFFFF',
    marginTop: 2,
  },
  trafficModePill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  trafficModeText: {
    fontFamily: fontFamily.bold,
    fontSize: 10,
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },
  trafficSummaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  trafficSummaryBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  trafficSummaryDotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  trafficSummaryLabel: {
    fontFamily: fontFamily.regular,
    fontSize: 10.5,
    color: 'rgba(255,255,255,0.82)',
  },
  trafficSummaryVal: {
    fontFamily: fontFamily.bold,
    fontSize: 16,
    color: '#FFFFFF',
    marginTop: 3,
  },
  trafficSpeedUnit: {
    fontFamily: fontFamily.regular,
    fontSize: 10,
    color: 'rgba(255,255,255,0.78)',
  },
  openMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderRadius: 11,
    paddingVertical: 10,
  },
  openMapBtnText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
  },
  trafficRichCard: {
    paddingVertical: 13,
    paddingHorizontal: 14,
    gap: 11,
  },
  trafficRouteSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 4,
  },
  trafficRouteName: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
    flexShrink: 1,
  },
  loadBarSection: {
    gap: 5,
  },
  loadBarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  loadBarLabel: {
    fontFamily: fontFamily.regular,
    fontSize: 11.5,
  },
  loadBarPct: {
    fontFamily: fontFamily.bold,
    fontSize: 12,
  },
  loadBarTrack: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  loadBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  metricsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 11,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
  },
  metricCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metricValue: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12.5,
    marginTop: 1,
  },
  metricLabel: {
    fontFamily: fontFamily.regular,
    fontSize: 10.5,
  },
  metricDivider: {
    width: 1,
    height: 28,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 4,
  },
  searchInput: {
    flex: 1,
    fontFamily: fontFamily.regular,
    fontSize: 13.5,
    paddingVertical: 0,
  },
  userItemContent: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 12,
  },
  userTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  userNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  userName: {
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
    flexShrink: 1,
  },
  userEmail: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
    marginTop: 1,
  },
  blockedPill: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  blockedPillText: {
    fontFamily: fontFamily.bold,
    fontSize: 10,
    color: '#B91C1C',
  },
  blockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  blockBtnText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 11.5,
  },
  roleBtnPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  roleBtnText: {
    fontSize: 12,
  },
  subToggleWrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 4,
  },
  subToggleBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 9,
  },
  subToggleText: {
    fontSize: 12.5,
  },
  auditItemContent: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 8,
  },
  auditTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  auditRoute: {
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
  },
  auditMeta: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
    marginTop: 2,
  },
  auditBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148,163,184,0.18)',
  },
  ticketCodeText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
  },
  revokeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  revokeBtnText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 11.5,
    color: '#DC2626',
  },
  emptyBox: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: fontFamily.regular,
    fontSize: 13,
  },
  restrictedCard: {
    marginTop: spacing.xl,
  },
  restrictedContent: {
    alignItems: 'center',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  restrictedIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restrictedTitle: {
    fontFamily: fontFamily.semiBold,
    fontSize: 17,
    textAlign: 'center',
  },
  restrictedSub: {
    fontFamily: fontFamily.regular,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
  restrictedBtn: {
    marginTop: spacing.sm,
    minWidth: 140,
  },
  ruleFormContent: {
    padding: 14,
    gap: 10,
  },
  ruleFormTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 14.5,
  },
  ruleInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: fontFamily.regular,
    fontSize: 13,
  },
  ruleTextarea: {
    minHeight: 74,
    textAlignVertical: 'top',
  },
  ruleFormActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 2,
  },
  ruleCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
  },
  ruleCancelText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12.5,
  },
  ruleSaveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 9,
    minWidth: 90,
    alignItems: 'center',
  },
  ruleSaveText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12.5,
    color: '#FFFFFF',
  },
  ruleAdminCard: {
    padding: 13,
    gap: 7,
  },
  ruleAdminTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  ruleAdminTitle: {
    flex: 1,
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
  },
  ruleAdminDesc: {
    fontFamily: fontFamily.regular,
    fontSize: 12.5,
    lineHeight: 18,
  },
  ruleAdminActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
  ruleActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  ruleActionText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
  },
});
