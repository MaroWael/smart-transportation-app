import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';

import {
  Badge,
  Button,
  Card,
  Screen,
  ScreenHeader,
} from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { fontFamily, fontSize, spacing, Theme } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { ApiError } from '@/lib/api';
import {
  fetchTicketValidations,
  getStatusErrorKey,
  TicketValidationLogItem,
  TicketValidationResponse,
  validateTicketApi,
  ValidationResultType,
} from '@/lib/transport-api';
import { localizeTransitText } from '@/lib/transit-ar';

type StaffTab = 'SCAN' | 'HISTORY';

export default function StaffScannerScreen() {
  const { i18n } = useTranslation();
  const isAr = i18n.language === 'ar';
  const dirStyle = { direction: (isAr ? 'rtl' : 'ltr') as 'rtl' | 'ltr' };
  const theme = useTheme();
  const router = useRouter();
  const { tab: initialTab } = useLocalSearchParams<{ tab?: string }>();
  const { user, token, logout } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();

  const [activeTab, setActiveTab] = useState<StaffTab>(
    initialTab === 'HISTORY' ? 'HISTORY' : 'SCAN'
  );
  const [torchOn, setTorchOn] = useState(false);
  const [scanLocked, setScanLocked] = useState(false);
  const [validating, setValidating] = useState(false);

  const [manualCode, setManualCode] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<TicketValidationResponse | null>(
    null
  );

  const [logs, setLogs] = useState<TicketValidationLogItem[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [refreshingLogs, setRefreshingLogs] = useState(false);

  const isMetroStaff = user?.role === 'METRO_STAFF';
  const isBrtStaff = user?.role === 'BRT_STAFF';
  const isStaff =
    user?.role === 'STATION_EMPLOYEE' || isMetroStaff || isBrtStaff;

  const loadLogs = useCallback(async () => {
    if (!token || !isStaff) return;
    setLoadingLogs(true);
    try {
      const data = await fetchTicketValidations(token);
      setLogs(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
      }
    } finally {
      setLoadingLogs(false);
      setRefreshingLogs(false);
    }
  }, [token, isStaff, logout]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const submitValidation = async (payload: {
    qrPayload?: string;
    ticketCode?: string;
  }) => {
    if (!token || validating) return;
    setScanLocked(true);
    setValidating(true);
    setScanError(null);
    try {
      const res = await validateTicketApi(payload, token);
      if (res.ticket?.ticketCode) {
        setManualCode(res.ticket.ticketCode);
      }
      setLastResult(res);
      void loadLogs();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
      const key = getStatusErrorKey(err);
      setScanError(
        key === 'errors.networkError'
          ? isAr
            ? 'مشكلة في النت، اتأكد من الاتصال وجرّب تاني.'
            : 'Network error. Please check your connection and try again.'
          : isAr
            ? 'مقدرناش نفحص التذكرة، جرّب تاني.'
            : 'Could not validate ticket. Please try again.'
      );
      setScanLocked(false);
    } finally {
      setValidating(false);
    }
  };

  const handleBarcodeScanned = ({ data }: { data: string }) => {
    if (scanLocked || validating || !data?.trim()) return;
    const raw = data.trim();
    if (raw.startsWith('ST1.') || raw.startsWith('STSUB1.')) {
      const parts = raw.split('.');
      if (parts[1]) {
        setManualCode(parts[1]);
      }
      void submitValidation({ qrPayload: raw });
    } else {
      setManualCode(raw.toUpperCase());
      void submitValidation({ ticketCode: raw });
    }
  };

  const handleManualSubmit = () => {
    const trimmed = manualCode.trim();
    if (!trimmed) {
      setScanError(
        isAr
          ? 'اكتب كود التذكرة الأول (مثال: ST-A1B2C3D4).'
          : 'Enter a ticket code (e.g. ST-A1B2C3D4).'
      );
      return;
    }
    if (trimmed.startsWith('ST1.') || trimmed.startsWith('STSUB1.')) {
      void submitValidation({ qrPayload: trimmed });
    } else {
      void submitValidation({ ticketCode: trimmed });
    }
  };

  const handleCloseResult = () => {
    setLastResult(null);
    setManualCode('');
    setScanLocked(false);
  };

  const getResultVisuals = (result: ValidationResultType) => {
    switch (result) {
      case 'CHECK_IN':
        return {
          icon: 'enter-outline' as const,
          color: '#0B4F8A',
          bg: '#DBEAFE',
          title: isAr ? 'تم الدخول · البوابة مفتوحة' : 'Checked In · Entry Granted',
          badgeLabel: isAr ? 'دخول' : 'CHECK IN',
          arabicMsg: 'تم تسجيل دخول الراكب بنجاح. التذكرة هتتسجل خروج عند الوصول.',
          badgeVariant: 'accent' as const,
        };
      case 'CHECK_OUT':
        return {
          icon: 'checkmark-done-circle' as const,
          color: '#16A34A',
          bg: '#DCFCE7',
          title: isAr ? 'تم الخروج · الرحلة خلصت' : 'Checked Out · Exit Granted',
          badgeLabel: isAr ? 'خروج' : 'CHECK OUT',
          arabicMsg: 'تم تسجيل خروج الراكب بنجاح وانتهت صلاحية التذكرة.',
          badgeVariant: 'success' as const,
        };
      case 'VALID':
        return {
          icon: 'checkmark-circle' as const,
          color: '#16A34A',
          bg: '#DCFCE7',
          title: isAr ? 'تذكرة سليمة' : 'Valid Ticket',
          badgeLabel: isAr ? 'سليمة' : 'VALID',
          arabicMsg: 'التذكرة صالحة للاستخدام.',
          badgeVariant: 'success' as const,
        };
      case 'ALREADY_USED':
        return {
          icon: 'alert-circle' as const,
          color: '#D97706',
          bg: '#FEF3C7',
          title: isAr ? 'مستخدمة قبل كده' : 'Already Used',
          badgeLabel: isAr ? 'مستخدمة' : 'ALREADY USED',
          arabicMsg: 'التذكرة دي اتستخدمت قبل كده ومش صالحة لدخول تاني.',
          badgeVariant: 'neutral' as const,
        };
      case 'EXPIRED':
        return {
          icon: 'time' as const,
          color: '#EA580C',
          bg: '#FFEDD5',
          title: isAr ? 'التذكرة منتهية' : 'Ticket Expired',
          badgeLabel: isAr ? 'منتهية' : 'EXPIRED',
          arabicMsg: 'صلاحية التذكرة انتهت ومش مسموح بالمرور بيها.',
          badgeVariant: 'neutral' as const,
        };
      case 'WRONG_TRANSPORT_MODE':
        return {
          icon: 'swap-horizontal' as const,
          color: '#B91C1C',
          bg: '#FEE2E2',
          title: isAr ? 'بوابة غلط · وسيلة مختلفة' : 'Wrong Gate · Mode Mismatch',
          badgeLabel: isAr ? 'وسيلة غلط' : 'WRONG MODE',
          arabicMsg: isMetroStaff
            ? 'دي تذكرة أتوبيس ترددي، مش تذكرة مترو القاهرة.'
            : isBrtStaff
              ? 'دي تذكرة مترو القاهرة، مش تذكرة الأتوبيس الترددي.'
              : 'التذكرة دي لوسيلة مواصلات مختلفة عن البوابة دي.',
          badgeVariant: 'neutral' as const,
        };
      default:
        return {
          icon: 'close-circle' as const,
          color: '#DC2626',
          bg: '#FEE2E2',
          title: isAr ? 'تذكرة غير صالحة' : 'Invalid Ticket',
          badgeLabel: isAr ? 'مرفوضة' : 'INVALID',
          arabicMsg: 'كود التذكرة غير صحيح أو مش موجود في النظام.',
          badgeVariant: 'neutral' as const,
        };
    }
  };

  if (!isStaff) {
    return (
      <Screen contentContainerStyle={styles.container}>
        <ScreenHeader
          title={isAr ? 'ماسح الموظفين' : 'Staff Scanner'}
          subtitle={
            isAr
              ? 'لموظفي المحطات المصرح لهم فقط'
              : 'Authorized station personnel only'
          }
        />
        <Card contentStyle={styles.restrictedCard}>
          <View style={styles.restrictedIcon}>
            <Ionicons name="shield-outline" size={30} color={theme.primary} />
          </View>
          <Text style={[styles.restrictedTitle, { color: theme.textPrimary }]}>
            {isAr ? 'صلاحية موظف المحطة مطلوبة' : 'Station Staff Access Required'}
          </Text>
          <Text style={[styles.restrictedSub, { color: theme.textSecondary }]}>
            {isAr
              ? 'سجّل دخول بحساب موظف محطة عشان تقدر تفحص تذاكر الـ QR.'
              : 'Sign in with a Station Employee or Admin account to validate passenger QR tickets.'}
          </Text>
          <Button onPress={() => router.back()}>
            {isAr ? 'رجوع' : 'Go Back'}
          </Button>
        </Card>
      </Screen>
    );
  }

  const resultVisual = lastResult ? getResultVisuals(lastResult.result) : null;
  const isSubResult = Boolean(
    lastResult?.ticket?.ticketCode?.startsWith('SUB-')
  );

  const formatSubLogDisplay = (log: TicketValidationLogItem) => {
    const raw = log.scannedCode ?? '';
    const isSub = raw.startsWith('STSUB1.') || raw.startsWith('SUB-');
    if (!isSub) return null;
    const passCode = raw.startsWith('STSUB1.') ? (raw.split('.')[1] ?? raw) : raw;
    const quotaMatch = log.notes?.match(/(\d+\/\d+)/);
    const quota = quotaMatch ? quotaMatch[1] : null;
    const title = isAr
      ? `اشتراك رقمي · ${passCode}`
      : `Subscription Pass · ${passCode}`;
    let subtitle = '';
    if (log.result === 'CHECK_IN') {
      subtitle = isAr
        ? quota
          ? `دخول بالاشتراك · متبقي ${quota} رحلة`
          : 'دخول بالاشتراك'
        : quota
          ? `Check-In · ${quota} trips left`
          : 'Subscription Check-In';
    } else if (log.result === 'CHECK_OUT') {
      subtitle = isAr
        ? quota
          ? `خروج بالاشتراك · اتخصمت رحلة (متبقي ${quota})`
          : 'خروج بالاشتراك · اتخصمت رحلة'
        : quota
          ? `Check-Out · 1 trip deducted (${quota} left)`
          : 'Subscription Check-Out · 1 trip deducted';
    } else if (log.result === 'WRONG_TRANSPORT_MODE') {
      subtitle = isAr ? 'وسيلة مواصلات مختلفة عن البوابة' : 'Transport mode mismatch';
    } else if (log.result === 'EXPIRED') {
      subtitle = isAr ? 'اشتراك منتهي الصلاحية' : 'Subscription expired';
    } else if (log.result === 'ALREADY_USED') {
      subtitle = isAr ? 'رصيد الرحلات خلص' : 'Trip quota exhausted';
    } else {
      subtitle = isAr ? 'اشتراك غير صالح' : 'Invalid subscription pass';
    }
    return { title, subtitle };
  };

  return (
    <View style={[styles.root, dirStyle]}>
      <Screen
        scrollable
        contentContainerStyle={styles.container}
        refreshControl={
          activeTab === 'HISTORY' ? (
            <RefreshControl
              refreshing={refreshingLogs}
              onRefresh={() => {
                setRefreshingLogs(true);
                void loadLogs();
              }}
              tintColor={theme.primary}
              colors={[theme.primary]}
            />
          ) : undefined
        }
      >
        <ScreenHeader
          title={
            isMetroStaff
              ? isAr
                ? 'ماسح بوابة المترو'
                : 'Metro Gate Scanner'
              : isBrtStaff
                ? isAr
                  ? 'ماسح بوابة الترددي'
                  : 'BRT Gate Scanner'
                : isAr
                  ? 'ماسح التذاكر'
                  : 'Ticket Scanner'
          }
          subtitle={
            isMetroStaff
              ? isAr
                ? 'يفحص تذاكر مترو القاهرة فقط'
                : 'Validates Cairo Metro QR passes only'
              : isBrtStaff
                ? isAr
                  ? 'يفحص تذاكر الأتوبيس الترددي فقط'
                  : 'Validates Ring Road BRT QR passes only'
                : isAr
                  ? 'امسح تذكرة الراكب أو اكتب الكود'
                  : 'Scan passenger QR pass or enter code'
          }
        />

        {/* Segmented Switcher: Scanner | Recent Scans */}
        <View
          style={[
            styles.tabBar,
            { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
          ]}
        >
          {(
            [
              { key: 'SCAN', label: isAr ? 'ماسح الـ QR' : 'QR Scanner' },
              {
                key: 'HISTORY',
                label: isAr
                  ? `آخر المسح (${logs.length})`
                  : `Recent Scans (${logs.length})`,
              },
            ] as const
          ).map((tab) => {
            const selected = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="button"
                onPress={() => setActiveTab(tab.key)}
                style={[
                  styles.tabBtn,
                  selected && { backgroundColor: theme.primary },
                ]}
              >
                <Text
                  style={[
                    styles.tabText,
                    {
                      color: selected
                        ? Theme.light.onPrimary
                        : theme.textPrimary,
                    },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {activeTab === 'SCAN' ? (
          <View style={styles.scanSection}>
            {/* Camera Viewfinder Card */}
            <View
              style={[
                styles.cameraCard,
                { backgroundColor: '#0F172A', borderColor: theme.border },
              ]}
            >
              {Platform.OS === 'web' ? (
                <View style={styles.permissionBox}>
                  <Ionicons name="qr-code-outline" size={34} color="#94A3B8" />
                  <Text style={styles.permissionTitle}>
                    {isAr ? 'الكاميرا غير متاحة على الويب' : 'Camera unavailable on Web'}
                  </Text>
                  <Text style={styles.permissionSub}>
                    {isAr
                      ? 'استخدم Expo Go على موبايلك للمسح المباشر، أو اكتب كود التذكرة تحت.'
                      : 'Use Expo Go on your phone for live QR scanning, or enter the ticket code below.'}
                  </Text>
                </View>
              ) : !permission ? (
                <View style={styles.permissionBox}>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                </View>
              ) : !permission.granted ? (
                <View style={styles.permissionBox}>
                  <Ionicons name="camera-outline" size={36} color="#FFFFFF" />
                  <Text style={styles.permissionTitle}>
                    {isAr ? 'محتاجين صلاحية الكاميرا' : 'Camera access needed'}
                  </Text>
                  <Text style={styles.permissionSub}>
                    {isAr
                      ? 'اسمح بالوصول للكاميرا عشان تقدر تمسح تذاكر الـ QR.'
                      : 'Allow camera access to scan passenger QR boarding passes.'}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void requestPermission()}
                    style={[
                      styles.grantBtn,
                      { backgroundColor: theme.primary },
                    ]}
                  >
                    <Text style={styles.grantBtnText}>
                      {isAr ? 'تفعيل الكاميرا' : 'Enable Camera'}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.cameraWrap}>
                  <CameraView
                    style={styles.camera}
                    facing="back"
                    enableTorch={torchOn}
                    barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                    onBarcodeScanned={
                      scanLocked || validating
                        ? undefined
                        : handleBarcodeScanned
                    }
                  />
                  {/* Viewfinder Overlay */}
                  <View pointerEvents="box-none" style={styles.cameraOverlay}>
                    <View style={styles.cameraTopBar}>
                      <View style={styles.livePill}>
                        <View style={styles.liveDot} />
                        <Text style={styles.liveText}>
                          {validating
                            ? isAr
                              ? 'جاري الفحص...'
                              : 'Validating...'
                            : isAr
                              ? 'جاهز للمسح'
                              : 'Ready to scan'}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={isAr ? 'تشغيل الكشاف' : 'Toggle flashlight'}
                        onPress={() => setTorchOn((prev) => !prev)}
                        style={styles.torchBtn}
                      >
                        <Ionicons
                          name={torchOn ? 'flash' : 'flash-outline'}
                          size={18}
                          color="#FFFFFF"
                        />
                      </Pressable>
                    </View>

                    <View style={[styles.reticleBox, { direction: 'ltr' }]}>
                      <View style={[styles.corner, styles.cornerTL]} />
                      <View style={[styles.corner, styles.cornerTR]} />
                      <View style={[styles.corner, styles.cornerBL]} />
                      <View style={[styles.corner, styles.cornerBR]} />
                    </View>

                    <Text style={styles.cameraHint}>
                      {isAr
                        ? 'ظبّط كود الـ QR بتاع الراكب جوّه الإطار'
                        : 'Align the passenger QR code inside the frame'}
                    </Text>
                  </View>
                </View>
              )}
            </View>

            {/* Manual Ticket Code Fallback (for 1-phone testing or cracked screens) */}
            <Card contentStyle={styles.manualCardBody}>
              <Text style={[styles.manualLabel, { color: theme.textSecondary }]}>
                {isAr ? 'كود التذكرة اليدوي' : 'MANUAL TICKET CODE'}
              </Text>
              <View style={styles.manualRow}>
                <TextInput
                  value={manualCode}
                  onChangeText={(val) => {
                    setManualCode(val);
                    setScanError(null);
                  }}
                  placeholder={isAr ? 'مثال: ST-A1B2C3D4' : 'e.g. ST-A1B2C3D4'}
                  placeholderTextColor={theme.textSecondary}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  style={[
                    styles.manualInput,
                    {
                      backgroundColor: theme.surfaceAlt,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                      textAlign: isAr ? 'right' : 'left',
                    },
                  ]}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={validating}
                  onPress={handleManualSubmit}
                  style={({ pressed }) => [
                    styles.manualSubmitBtn,
                    {
                      backgroundColor: theme.primary,
                      opacity: validating ? 0.6 : pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  {validating ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.manualSubmitText}>
                      {isAr ? 'فحص' : 'Verify'}
                    </Text>
                  )}
                </Pressable>
              </View>
              {scanError ? (
                <Text style={[styles.errorText, { color: theme.error }]}>
                  {scanError}
                </Text>
              ) : null}
            </Card>
          </View>
        ) : (
          /* Recent Scans History */
          <View style={styles.historySection}>
            {loadingLogs && logs.length === 0 ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="small" color={theme.primary} />
              </View>
            ) : logs.length === 0 ? (
              <Card contentStyle={styles.emptyCard}>
                <Ionicons
                  name="scan-outline"
                  size={30}
                  color={theme.textSecondary}
                />
                <Text
                  style={[styles.emptyTitle, { color: theme.textPrimary }]}
                >
                  {isAr ? 'لسه مفيش عمليات مسح' : 'No scans yet'}
                </Text>
                <Text
                  style={[styles.emptySub, { color: theme.textSecondary }]}
                >
                  {isAr
                    ? 'التذاكر اللي اتفحصت هتظهر هنا بحالتها والوقت بتاعها.'
                    : 'Validated tickets will appear here with their status and time.'}
                </Text>
              </Card>
            ) : (
              logs.map((log) => {
                const vis = getResultVisuals(log.result);
                const subDisplay = !log.ticket ? formatSubLogDisplay(log) : null;
                return (
                  <Card key={log.id} contentStyle={styles.logCard}>
                    <View style={styles.logTop}>
                      <View
                        style={[
                          styles.logIconCircle,
                          { backgroundColor: vis.bg },
                        ]}
                      >
                        <Ionicons name={vis.icon} size={18} color={vis.color} />
                      </View>
                      <View style={styles.logMain}>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.logTitle,
                            { color: theme.textPrimary },
                          ]}
                        >
                          {log.ticket
                            ? `${localizeTransitText(log.ticket.booking.originName, isAr)} ${isAr ? '←' : '→'} ${localizeTransitText(log.ticket.booking.destinationName, isAr)}`
                            : subDisplay
                              ? subDisplay.title
                              : log.scannedCode}
                        </Text>
                        <Text
                          style={[
                            styles.logSub,
                            { color: theme.textSecondary },
                          ]}
                        >
                          {log.ticket
                            ? `${log.ticket.ticketCode} · ${log.ticket.booking.passengerName}`
                            : subDisplay
                              ? subDisplay.subtitle
                              : (log.notes ?? (isAr ? 'كود غير معروف' : 'Unknown code'))}
                        </Text>
                      </View>
                      <Badge
                        label={vis.badgeLabel}
                        variant={vis.badgeVariant}
                        size="sm"
                      />
                    </View>
                    <Text style={[styles.logTime, { color: theme.textSecondary }]}>
                      {new Date(log.validatedAt).toLocaleString(
                        isAr ? 'ar-EG' : 'en-US'
                      )}
                    </Text>
                  </Card>
                );
              })
            )}
          </View>
        )}
      </Screen>

      {/* Centered Validation Result Dialog */}
      <Modal
        visible={Boolean(lastResult)}
        transparent
        animationType="fade"
        onRequestClose={handleCloseResult}
      >
        <View style={[styles.resultOverlay, dirStyle]}>
          <Pressable style={styles.resultBackdrop} onPress={handleCloseResult} />
          {lastResult && resultVisual ? (
            <View style={styles.resultDialog}>
              <View
                style={[
                  styles.resultIconCircle,
                  { backgroundColor: resultVisual.bg },
                ]}
              >
                <Ionicons
                  name={resultVisual.icon}
                  size={34}
                  color={resultVisual.color}
                />
              </View>

              <Text style={styles.resultTitle}>{resultVisual.title}</Text>
              <Text style={styles.resultMessage}>
                {isSubResult && isAr
                  ? lastResult.result === 'CHECK_IN'
                    ? `تم تسجيل الدخول بالاشتراك بنجاح. امسح الكود عند الخروج لخصم رحلة واحدة (متبقي ${lastResult.ticket?.booking.stopCount ?? 0} رحلة).`
                    : lastResult.result === 'CHECK_OUT'
                      ? `تم تسجيل الخروج وخصم رحلة واحدة بنجاح — متبقي ${lastResult.ticket?.booking.stopCount ?? 0} رحلة في اشتراكك.`
                      : resultVisual.arabicMsg
                  : isAr
                    ? resultVisual.arabicMsg
                    : lastResult.message}
              </Text>

              {lastResult.ticket ? (
                <View style={styles.resultDetailBox}>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>
                      {isAr ? 'الراكب' : 'Passenger'}
                    </Text>
                    <Text style={styles.detailValue}>
                      {lastResult.ticket.booking.passengerName}
                    </Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>
                      {isSubResult
                        ? isAr
                          ? 'خطة الاشتراك'
                          : 'Subscription'
                        : isAr
                          ? 'المسار'
                          : 'Route'}
                    </Text>
                    <Text numberOfLines={1} style={styles.detailValue}>
                      {isSubResult
                        ? localizeTransitText(
                            lastResult.ticket.booking.originName,
                            isAr
                          )
                        : `${localizeTransitText(lastResult.ticket.booking.originName, isAr)} ${isAr ? '←' : '→'} ${localizeTransitText(lastResult.ticket.booking.destinationName, isAr)}`}
                    </Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>
                      {isSubResult
                        ? isAr
                          ? 'كود الاشتراك'
                          : 'Pass Code'
                        : isAr
                          ? 'كود التذكرة'
                          : 'Ticket Code'}
                    </Text>
                    <Text style={styles.detailValue}>
                      {lastResult.ticket.ticketCode}
                    </Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>
                      {isSubResult
                        ? isAr
                          ? 'الرحلات المتبقية'
                          : 'Trips Left'
                        : isAr
                          ? 'الأجرة'
                          : 'Fare'}
                    </Text>
                    <Text style={styles.detailValue}>
                      {isSubResult
                        ? isAr
                          ? `${lastResult.ticket.booking.stopCount} رحلة`
                          : `${lastResult.ticket.booking.stopCount} trips`
                        : `${lastResult.ticket.booking.totalAmount} ${isAr ? 'ج.م' : lastResult.ticket.booking.currency}`}
                    </Text>
                  </View>
                  {lastResult.ticket.checkedInAt ? (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>
                        {isAr ? 'وقت الدخول' : 'Checked In'}
                      </Text>
                      <Text style={styles.detailValue}>
                        {new Date(lastResult.ticket.checkedInAt).toLocaleTimeString(
                          isAr ? 'ar-EG' : 'en-US'
                        )}
                      </Text>
                    </View>
                  ) : null}
                  {lastResult.ticket.usedAt ? (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>
                        {isAr ? 'وقت الخروج' : 'Checked Out'}
                      </Text>
                      <Text style={styles.detailValue}>
                        {new Date(lastResult.ticket.usedAt).toLocaleTimeString(
                          isAr ? 'ar-EG' : 'en-US'
                        )}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={handleCloseResult}
                style={({ pressed }) => [
                  styles.resultDoneBtn,
                  { backgroundColor: theme.primary },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text style={styles.resultDoneText}>
                  {isAr ? 'امسح التذكرة الجاية' : 'Scan Next Ticket'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  container: {
    paddingBottom: spacing.xl,
  },
  tabBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: spacing.md,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 9,
  },
  tabText: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.sm,
    fontWeight: '600',
  },
  scanSection: {
    gap: spacing.md,
  },
  cameraCard: {
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    height: 330,
  },
  cameraWrap: {
    flex: 1,
  },
  camera: {
    flex: 1,
  },
  cameraOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  cameraTopBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#22C55E',
  },
  liveText: {
    color: '#F8FAFC',
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
    fontWeight: '600',
  },
  torchBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticleBox: {
    width: 190,
    height: 190,
  },
  corner: {
    position: 'absolute',
    width: 26,
    height: 26,
    borderColor: '#FFFFFF',
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: 3.5,
    borderLeftWidth: 3.5,
    borderTopLeftRadius: 10,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: 3.5,
    borderRightWidth: 3.5,
    borderTopRightRadius: 10,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3.5,
    borderLeftWidth: 3.5,
    borderBottomLeftRadius: 10,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomRightRadius: 10,
  },
  cameraHint: {
    color: '#F8FAFC',
    fontFamily: fontFamily.semiBold,
    fontSize: 12.5,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  permissionBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  permissionTitle: {
    color: '#FFFFFF',
    fontFamily: fontFamily.bold,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  permissionSub: {
    color: '#CBD5E1',
    fontFamily: fontFamily.regular,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  grantBtn: {
    marginTop: 6,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 12,
  },
  grantBtnText: {
    color: '#FFFFFF',
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
    fontWeight: '600',
  },
  manualCardBody: {
    padding: spacing.md,
    gap: 10,
  },
  manualLabel: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  manualRow: {
    flexDirection: 'row',
    gap: 10,
  },
  manualInput: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
  },
  manualSubmitBtn: {
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 84,
  },
  manualSubmitText: {
    color: '#FFFFFF',
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
    fontWeight: '600',
  },
  errorText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12.5,
  },
  historySection: {
    gap: spacing.sm,
  },
  loadingWrap: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyCard: {
    padding: spacing.xl,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    fontWeight: '700',
  },
  emptySub: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.caption,
    textAlign: 'center',
  },
  logCard: {
    padding: spacing.md,
    gap: 8,
  },
  logTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logMain: {
    flex: 1,
    gap: 2,
  },
  logTitle: {
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
    fontWeight: '600',
  },
  logSub: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
  },
  logTime: {
    fontFamily: fontFamily.regular,
    fontSize: 11.5,
  },
  restrictedCard: {
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  restrictedIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  restrictedTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  restrictedSub: {
    fontFamily: fontFamily.regular,
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 8,
  },
  resultOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  resultBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  resultDialog: {
    width: '100%',
    maxWidth: 350,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    padding: 22,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 14,
  },
  resultIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  resultTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 19,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 4,
  },
  resultMessage: {
    fontFamily: fontFamily.regular,
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 16,
  },
  resultDetailBox: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 8,
    marginBottom: 18,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  detailLabel: {
    fontFamily: fontFamily.regular,
    fontSize: 12.5,
    color: '#64748B',
  },
  detailValue: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    flexShrink: 1,
    textAlign: 'right',
  },
  resultDoneBtn: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultDoneText: {
    color: '#FFFFFF',
    fontFamily: fontFamily.semiBold,
    fontSize: 14.5,
    fontWeight: '600',
  },
});
