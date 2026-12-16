import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';

import {
  Badge,
  Button,
  Card,
  Screen,
  ScreenHeader,
  TextField,
} from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { fontFamily, fontSize, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { ApiError } from '@/lib/api';
import {
  fetchSubscriptionPlanById,
  SubscriptionPlanItem,
  updateSubscriptionPlanApi,
} from '@/lib/transport-api';

export default function AdminEditSubscriptionPlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { i18n } = useTranslation();
  const isAr = i18n.language === 'ar';
  const theme = useTheme();
  const router = useRouter();
  const { user, token, logout } = useAuth();

  const [plan, setPlan] = useState<SubscriptionPlanItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Editable fields
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [zoneLabelAr, setZoneLabelAr] = useState('');
  const [zoneLabelEn, setZoneLabelEn] = useState('');
  const [price, setPrice] = useState('');
  const [tripsLimit, setTripsLimit] = useState('');
  const [durationDays, setDurationDays] = useState('');
  const [maxZones, setMaxZones] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (!token || !id || user?.role !== 'ADMIN') {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    fetchSubscriptionPlanById(id, token, controller.signal)
      .then((loaded) => {
        setPlan(loaded);
        setNameAr(loaded.nameAr);
        setNameEn(loaded.nameEn);
        setZoneLabelAr(loaded.zoneLabelAr);
        setZoneLabelEn(loaded.zoneLabelEn);
        setPrice(String(loaded.price));
        setTripsLimit(String(loaded.tripsLimit));
        setDurationDays(String(loaded.durationDays));
        setMaxZones(String(loaded.maxZones));
        setDescriptionAr(loaded.descriptionAr);
        setDescriptionEn(loaded.descriptionEn);
        setIsActive(loaded.isActive);
        setError(null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          void logout();
          return;
        }
        setError(
          isAr ? 'مقدرناش نحمّل بيانات الخطة.' : 'Could not load subscription plan.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [id, token, user?.role, logout, isAr]);

  const handleSave = async () => {
    if (!token || !plan) return;
    setError(null);
    setSuccessMsg(null);

    const parsedPrice = Number(price);
    const parsedTrips = Number(tripsLimit);
    const parsedDays = Number(durationDays);
    const parsedZones = Number(maxZones);

    if (!nameAr.trim() || !nameEn.trim()) {
      setError(
        isAr
          ? 'اكتب اسم الخطة بالعربي والإنجليزي.'
          : 'Enter both Arabic and English plan names.'
      );
      return;
    }
    if (!zoneLabelAr.trim() || !zoneLabelEn.trim()) {
      setError(
        isAr
          ? 'اكتب وصف المحطات / المناطق بالعربي والإنجليزي.'
          : 'Enter both Arabic and English station/zone labels.'
      );
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > 20000) {
      setError(isAr ? 'اكتب سعر صحيح (1 – 20000 ج.م).' : 'Enter a valid price (1 – 20,000 EGP).');
      return;
    }
    if (!Number.isInteger(parsedTrips) || parsedTrips <= 0 || parsedTrips > 1000) {
      setError(isAr ? 'اكتب عدد رحلات صحيح.' : 'Enter a valid trip limit.');
      return;
    }
    if (!Number.isInteger(parsedDays) || parsedDays <= 0 || parsedDays > 365) {
      setError(isAr ? 'اكتب مدة صلاحية صحيحة بالأيام.' : 'Enter valid duration days (1 – 365).');
      return;
    }
    if (!Number.isInteger(parsedZones) || parsedZones < 1 || parsedZones > 20) {
      setError(isAr ? 'اكتب عدد مناطق صحيح (1 – 20).' : 'Enter valid zone count (1 – 20).');
      return;
    }

    setSaving(true);
    try {
      const updated = await updateSubscriptionPlanApi(
        plan.id,
        {
          nameAr: nameAr.trim(),
          nameEn: nameEn.trim(),
          zoneLabelAr: zoneLabelAr.trim(),
          zoneLabelEn: zoneLabelEn.trim(),
          descriptionAr: descriptionAr.trim(),
          descriptionEn: descriptionEn.trim(),
          price: parsedPrice,
          tripsLimit: parsedTrips,
          durationDays: parsedDays,
          maxZones: parsedZones,
          isActive,
        },
        token
      );
      setPlan(updated);
      setSuccessMsg(
        isAr ? 'تم حفظ تعديلات الخطة بنجاح!' : 'Subscription plan updated!'
      );
      setTimeout(() => {
        router.back();
      }, 650);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
      setError(
        isAr
          ? 'حصلت مشكلة أثناء حفظ التعديلات، جرّب تاني.'
          : 'Failed to save changes. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const isMetro = plan?.transportType === 'METRO';
  const accent = isMetro ? theme.primary : '#6D28D9';

  return (
    <Screen scrollable contentContainerStyle={styles.container}>
      <ScreenHeader
        title={isAr ? 'تعديل خطة الاشتراك' : 'Edit Subscription Plan'}
        subtitle={
          plan
            ? isAr
              ? plan.nameAr
              : plan.nameEn
            : undefined
        }
      />

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : !plan ? (
        <Card contentStyle={styles.centerBox}>
          <Ionicons name="alert-circle" size={30} color={theme.error} />
          <Text style={[styles.errorMsg, { color: theme.textPrimary }]}>
            {error ?? (isAr ? 'الخطة غير موجودة.' : 'Plan not found.')}
          </Text>
          <Button variant="secondary" onPress={() => router.back()}>
            {isAr ? 'رجوع' : 'Go Back'}
          </Button>
        </Card>
      ) : (
        <View style={styles.formWrap}>
          {/* Plan Summary Strip */}
          <Card
            style={{ borderStartWidth: 4, borderStartColor: accent }}
            contentStyle={styles.summaryStrip}
          >
            <View style={styles.summaryBadges}>
              <Badge
                label={
                  isMetro
                    ? isAr
                      ? 'مترو القاهرة'
                      : 'Cairo Metro'
                    : isAr
                      ? 'الأتوبيس الترددي'
                      : 'Ring Road BRT'
                }
                variant="accent"
                size="sm"
              />
              <Badge label={plan.code} variant="neutral" size="sm" />
            </View>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.switchTitle, { color: theme.textPrimary }]}>
                  {isAr ? 'حالة الخطة للركاب' : 'Plan Active for Riders'}
                </Text>
                <Text style={[styles.switchSub, { color: theme.textSecondary }]}>
                  {isActive
                    ? isAr
                      ? 'ظاهرة ومتاحة للاشتراك'
                      : 'Visible and available to purchase'
                    : isAr
                      ? 'مخفية عن الركاب مؤقتاً'
                      : 'Hidden from passengers'}
                </Text>
              </View>
              <Switch
                value={isActive}
                onValueChange={setIsActive}
                trackColor={{ false: theme.border, true: accent }}
                thumbColor="#FFFFFF"
              />
            </View>
          </Card>

          {/* Pricing, Trips, Duration & Zones Card */}
          <Card contentStyle={styles.sectionCard}>
            <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
              {isAr ? 'السعر والرحلات والمناطق' : 'PRICING, TRIPS & ZONES'}
            </Text>

            <View style={styles.twoColRow}>
              <View style={styles.halfCol}>
                <TextField
                  label={isAr ? 'السعر (ج.م)' : 'Price (EGP)'}
                  value={price}
                  onChangeText={(txt) => setPrice(txt.replace(/[^0-9.]/g, ''))}
                  keyboardType="numeric"
                  placeholder="390"
                />
              </View>
              <View style={styles.halfCol}>
                <TextField
                  label={isAr ? 'عدد الرحلات' : 'Trips Limit'}
                  value={tripsLimit}
                  onChangeText={(txt) => setTripsLimit(txt.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  placeholder="60"
                />
              </View>
            </View>

            <View style={styles.twoColRow}>
              <View style={styles.halfCol}>
                <TextField
                  label={isAr ? 'المدة (بالأيام)' : 'Duration (Days)'}
                  value={durationDays}
                  onChangeText={(txt) => setDurationDays(txt.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  placeholder="30"
                />
              </View>
              <View style={styles.halfCol}>
                <TextField
                  label={isAr ? 'عدد المناطق / المراحل' : 'Max Zones / Stages'}
                  value={maxZones}
                  onChangeText={(txt) => setMaxZones(txt.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  placeholder="1"
                />
              </View>
            </View>
          </Card>

          {/* Stations / Zones Coverage Labels */}
          <Card contentStyle={styles.sectionCard}>
            <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
              {isAr ? 'المحطات والمناطق المغطاة' : 'STATIONS & ZONES COVERAGE'}
            </Text>

            <TextField
              label={isAr ? 'وصف المحطات / المناطق (عربي)' : 'Stations / Zones Label (Arabic)'}
              value={zoneLabelAr}
              onChangeText={setZoneLabelAr}
              placeholder="منطقة واحدة (حتى 9 محطات)"
            />
            <TextField
              label={isAr ? 'وصف المحطات / المناطق (إنجليزي)' : 'Stations / Zones Label (English)'}
              value={zoneLabelEn}
              onChangeText={setZoneLabelEn}
              placeholder="1 Zone (Up to 9 stations)"
            />
          </Card>

          {/* Plan Names & Descriptions */}
          <Card contentStyle={styles.sectionCard}>
            <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
              {isAr ? 'اسم الخطة والوصف' : 'PLAN NAME & DESCRIPTION'}
            </Text>

            <TextField
              label={isAr ? 'اسم الخطة (عربي)' : 'Plan Name (Arabic)'}
              value={nameAr}
              onChangeText={setNameAr}
            />
            <TextField
              label={isAr ? 'اسم الخطة (إنجليزي)' : 'Plan Name (English)'}
              value={nameEn}
              onChangeText={setNameEn}
            />
            <TextField
              label={isAr ? 'الوصف (عربي)' : 'Description (Arabic)'}
              value={descriptionAr}
              onChangeText={setDescriptionAr}
              multiline
            />
            <TextField
              label={isAr ? 'الوصف (إنجليزي)' : 'Description (English)'}
              value={descriptionEn}
              onChangeText={setDescriptionEn}
              multiline
            />
          </Card>

          {error ? (
            <View style={[styles.banner, { backgroundColor: theme.errorSoft }]}>
              <Ionicons name="alert-circle" size={18} color={theme.error} />
              <Text style={[styles.bannerText, { color: theme.error }]}>
                {error}
              </Text>
            </View>
          ) : null}

          {successMsg ? (
            <View style={[styles.banner, { backgroundColor: '#DCFCE7' }]}>
              <Ionicons name="checkmark-circle" size={18} color="#15803D" />
              <Text style={[styles.bannerText, { color: '#15803D' }]}>
                {successMsg}
              </Text>
            </View>
          ) : null}

          <View style={styles.actionsRow}>
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => router.back()}
              style={[
                styles.cancelBtn,
                { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.cancelBtnText, { color: theme.textPrimary }]}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Text>
            </Pressable>
            <View style={{ flex: 1 }}>
              <Button
                loading={saving}
                disabled={saving}
                onPress={() => void handleSave()}
              >
                {isAr ? 'حفظ التعديلات' : 'Save Changes'}
              </Button>
            </View>
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: spacing.xl * 2,
  },
  centerBox: {
    paddingVertical: 56,
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorMsg: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.body,
    textAlign: 'center',
  },
  formWrap: {
    gap: spacing.md,
  },
  summaryStrip: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  summaryBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: 4,
  },
  switchTitle: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.sm,
    fontWeight: '600',
  },
  switchSub: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
    marginTop: 1,
  },
  sectionCard: {
    padding: spacing.md,
  },
  sectionHeading: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  halfCol: {
    flex: 1,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
  },
  bannerText: {
    flex: 1,
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  cancelBtn: {
    height: 52,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
    fontWeight: '600',
  },
});
