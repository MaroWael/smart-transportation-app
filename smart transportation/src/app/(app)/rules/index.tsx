import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';

import { Card, Screen, ScreenHeader } from '@/components/ui';
import { fontFamily, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { ApiError } from '@/lib/api';
import {
  fetchTransitRules,
  RuleCategory,
  TransitRuleItem,
} from '@/lib/transport-api';
import { localizeTransitText } from '@/lib/transit-ar';

const CATEGORY_TABS: {
  key: RuleCategory;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  bg: string;
}[] = [
  {
    key: 'METRO_RULE',
    label: 'Metro',
    icon: 'subway',
    accent: '#0B4F8A',
    bg: '#DBEAFE',
  },
  {
    key: 'BRT_RULE',
    label: 'BRT',
    icon: 'bus',
    accent: '#D97706',
    bg: '#FEF3C7',
  },
  {
    key: 'FINE',
    label: 'Fines',
    icon: 'alert-circle',
    accent: '#DC2626',
    bg: '#FEE2E2',
  },
];

export default function TransitRulesScreen() {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language === 'ar';
  const theme = useTheme();
  const router = useRouter();
  const { user, token, logout } = useAuth();

  const isAdmin = user?.role === 'ADMIN';
  const [selectedCategory, setSelectedCategory] =
    useState<RuleCategory>('METRO_RULE');
  const [rules, setRules] = useState<TransitRuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadRules = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const data = await fetchTransitRules(token);
      setRules(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, logout]);

  useFocusEffect(
    useCallback(() => {
      void loadRules();
    }, [loadRules])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadRules();
  };

  const getCategoryLabel = (key: RuleCategory) => {
    if (key === 'METRO_RULE') return t('rules.tabMetro');
    if (key === 'BRT_RULE') return t('rules.tabBrt');
    return t('rules.tabFines');
  };

  const activeMeta =
    CATEGORY_TABS.find((tItem) => tItem.key === selectedCategory) ??
    CATEGORY_TABS[0];
  const visibleRules = rules.filter((r) => r.category === selectedCategory);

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
        title={t('rules.title')}
        subtitle={t('rules.subtitle')}
        trailing={
          isAdmin ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/admin?section=rules' as any)}
              style={[styles.editPill, { backgroundColor: theme.accentSoft }]}
            >
              <Ionicons name="create-outline" size={14} color={theme.primary} />
              <Text style={[styles.editPillText, { color: theme.primary }]}>
                {t('common.edit')}
              </Text>
            </Pressable>
          ) : null
        }
      />

      {/* Authority Banner */}
      <View style={[styles.heroBanner, { backgroundColor: theme.primary }]}>
        <View style={styles.heroIconWrap}>
          <Ionicons name="shield-checkmark" size={21} color={theme.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>{t('rules.bannerTitle')}</Text>
          <Text style={styles.heroSub}>{t('rules.bannerSub')}</Text>
        </View>
      </View>

      {/* Category Switcher: Metro | BRT | Fines */}
      <View
        style={[
          styles.tabWrap,
          { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
        ]}
      >
        {CATEGORY_TABS.map((tab) => {
          const active = selectedCategory === tab.key;
          const count = rules.filter((r) => r.category === tab.key).length;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setSelectedCategory(tab.key)}
              style={[
                styles.tabBtn,
                active && { backgroundColor: theme.surface },
              ]}
            >
              <Ionicons
                name={tab.icon}
                size={14}
                color={active ? tab.accent : theme.textSecondary}
              />
              <Text
                style={[
                  styles.tabText,
                  {
                    color: active ? theme.textPrimary : theme.textSecondary,
                    fontFamily: active ? fontFamily.semiBold : fontFamily.regular,
                  },
                ]}
              >
                {getCategoryLabel(tab.key)} ({count})
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : visibleRules.length === 0 ? (
        <Card style={styles.card} contentStyle={styles.emptyBox}>
          <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
            {t('rules.emptyCategory', {
              category: getCategoryLabel(activeMeta.key),
            })}
          </Text>
        </Card>
      ) : (
        <View style={styles.listGap}>
          {visibleRules.map((rule) => (
            <Card
              key={rule.id}
              style={[
                styles.card,
                { borderLeftWidth: 3.5, borderLeftColor: activeMeta.accent },
              ]}
              contentStyle={styles.ruleCardContent}
            >
              <View style={styles.ruleTopRow}>
                <View
                  style={[
                    styles.ruleIconWrap,
                    { backgroundColor: activeMeta.bg },
                  ]}
                >
                  <Ionicons
                    name={activeMeta.icon}
                    size={16}
                    color={activeMeta.accent}
                  />
                </View>
                <Text
                  style={[styles.ruleTitle, { color: theme.textPrimary }]}
                >
                  {localizeTransitText(rule.title, isAr)}
                </Text>
                {rule.fineAmount ? (
                  <View style={styles.fineAmountPill}>
                    <Text style={styles.fineAmountText}>
                      {localizeTransitText(rule.fineAmount, isAr)}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.ruleDesc, { color: theme.textSecondary }]}>
                {localizeTransitText(rule.description, isAr)}
              </Text>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  editPillText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
  },
  heroBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    padding: 15,
    marginBottom: spacing.md,
  },
  heroIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  heroSub: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 2,
    lineHeight: 17,
  },
  tabWrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: spacing.md,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 9,
  },
  tabText: {
    fontSize: 12.5,
  },
  loadingWrap: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  listGap: {
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  card: {
    width: '100%',
    overflow: 'hidden',
  },
  ruleCardContent: {
    padding: 13,
    gap: 7,
  },
  ruleTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  ruleIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleTitle: {
    flex: 1,
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
  },
  fineAmountPill: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  fineAmountText: {
    fontFamily: fontFamily.bold,
    fontSize: 11.5,
    color: '#B91C1C',
  },
  ruleDesc: {
    fontFamily: fontFamily.regular,
    fontSize: 12.5,
    lineHeight: 18,
  },
  emptyBox: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: fontFamily.regular,
    fontSize: 13,
  },
});
