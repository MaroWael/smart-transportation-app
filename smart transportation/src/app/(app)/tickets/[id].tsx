import React, { useCallback, useEffect, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';

import {
  Badge,
  Button,
  Card,
  Screen,
  ScreenHeader,
  Skeleton,
} from '@/components/ui';
import { StripePaymentSheet } from '@/components/stripe-payment-sheet';
import { useTheme } from '@/hooks/use-theme';
import { useRtl } from '@/hooks/use-rtl';
import { fontFamily, fontSize, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { ApiError } from '@/lib/api';
import {
  BookingRecord,
  confirmBookingPayment,
  fetchBookingById,
  getStatusErrorKey,
  StripeTestCardToken,
  TestPaymentOutcome,
} from '@/lib/transport-api';
import { localizeTransitText } from '@/lib/transit-ar';

export default function TicketDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { isRtl: isAr, rowDirection, textAlign, oppositeTextAlign, alignStart, alignEnd } = useRtl();
  const rowStyle = { flexDirection: rowDirection };
  const theme = useTheme();
  const router = useRouter();
  const { token, logout } = useAuth();

  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [sheetVisible, setSheetVisible] = useState(false);
  const [paying, setPaying] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const loadBooking = useCallback(async () => {
    if (!token || !id) return;
    try {
      const data = await fetchBookingById(id, token);
      setBooking(data);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
      const key = getStatusErrorKey(err);
      setError(t(key as any) as string);
    } finally {
      setLoading(false);
    }
  }, [token, id, logout, t]);

  useEffect(() => {
    void loadBooking();
  }, [loadBooking]);

  const handlePaySubmit = async (
    outcome: TestPaymentOutcome,
    paymentMethodToken: StripeTestCardToken
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!token || !id) return { ok: false };
    setPaying(true);
    setSheetError(null);
    try {
      const updated = await confirmBookingPayment(
        id,
        outcome,
        token,
        paymentMethodToken
      );
      setBooking(updated);
      if (updated.status === 'CONFIRMED') {
        setSheetVisible(false);
        return { ok: true };
      }
      return {
        ok: false,
        error:
          updated.failureReason ||
          'Your card was declined by Stripe. Please try another card.',
      };
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setSheetVisible(false);
        await logout();
        return { ok: false };
      }
      const key = getStatusErrorKey(err);
      const msg = t(key as any) as string;
      setSheetError(msg);
      return { ok: false, error: msg };
    } finally {
      setPaying(false);
    }
  };

  const handleCancelBooking = async () => {
    if (!token || !id) return;
    setPaying(true);
    setShowCancelConfirm(false);
    try {
      await confirmBookingPayment(id, 'CANCELLED', token);
      setSheetVisible(false);
      router.replace('/journey?cancelled=1' as any);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
        return;
      }
      const key = getStatusErrorKey(err);
      setError(t(key as any) as string);
    } finally {
      setPaying(false);
    }
  };

  const isPayable =
    booking?.status === 'PENDING' || booking?.status === 'FAILED';
  const isConfirmed = booking?.status === 'CONFIRMED' && Boolean(booking.ticket);
  const startAlign = { textAlign };
  const endAlign = { textAlign: oppositeTextAlign };

  const formatTicketStatus = (status: string) => {
    if (!isAr) return status;
    if (status === 'ACTIVE') return 'نشطة';
    if (status === 'CHECKED_IN') return 'تم الدخول';
    if (status === 'USED') return 'مستخدمة';
    if (status === 'EXPIRED') return 'منتهية';
    if (status === 'PENDING') return 'معلق';
    if (status === 'FAILED') return 'فشل الدفع';
    if (status === 'CANCELLED') return 'ملغي';
    return status;
  };

  return (
    <Screen scrollable contentContainerStyle={styles.container}>
      <ScreenHeader
        title={
          isConfirmed
            ? isAr
              ? 'تذكرة الصعود'
              : 'Boarding Pass'
            : isPayable
              ? isAr
                ? 'الدفع'
                : 'Checkout'
              : t('tickets.detailTitle')
        }
      />

      {loading ? (
        <Card contentStyle={styles.cardBody}>
          <Skeleton width="60%" height={22} borderRadius={4} />
          <Skeleton width="40%" height={16} borderRadius={4} />
          <Skeleton width="100%" height={240} borderRadius={12} />
        </Card>
      ) : error && !booking ? (
        <Card contentStyle={styles.centeredCard}>
          <Ionicons name="alert-circle" size={28} color={theme.error} />
          <Text style={[styles.errorText, { color: theme.textPrimary }]}>
            {error}
          </Text>
          <Button variant="secondary" onPress={() => void loadBooking()}>
            {t('common.tryAgain')}
          </Button>
        </Card>
      ) : booking ? (
        <View style={styles.contentWrap}>
          {/* CONFIRMED -> Apple-Wallet style Boarding Pass */}
          {isConfirmed && booking.ticket ? (
            <>
              <View
                style={[
                  styles.passCard,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                  },
                ]}
              >
                {/* Branded Pass Header: Metro Blue (#0B4F8A) vs Ring Road BRT Royal Purple (#6D28D9) */}
                <View
                  style={[
                    styles.passHeader,
                    {
                      backgroundColor:
                        booking.transportType === 'METRO'
                          ? theme.primary
                          : '#6D28D9',
                    },
                  ]}
                >
                  <View style={[styles.passHeaderTop, rowStyle]}>
                    <View style={[styles.passModeBadge, rowStyle]}>
                      <Ionicons
                        name={booking.transportType === 'METRO' ? 'subway' : 'bus'}
                        size={14}
                        color="#FFFFFF"
                      />
                      <Text style={styles.passModeText}>
                        {booking.transportType === 'METRO'
                          ? isAr
                            ? 'تذكرة مترو القاهرة'
                            : 'CAIRO METRO PASS'
                          : isAr
                            ? `الأتوبيس الترددي · ${localizeTransitText(booking.busRoute?.code ?? 'BRT', true)}`
                            : `RING ROAD BRT · ${booking.busRoute?.code ?? 'BRT'}`}
                      </Text>
                    </View>
                    <View style={styles.passStatusPill}>
                      <Text style={styles.passStatusText}>
                        {formatTicketStatus(booking.ticket.status)}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.passRouteRow, rowStyle]}>
                    <View style={[styles.passEndpoint, { alignItems: alignStart }]}>
                      <Text style={[styles.passEndpointLabel, startAlign]}>
                        {isAr ? 'من' : 'FROM'}
                      </Text>
                      <Text numberOfLines={2} style={[styles.passEndpointName, startAlign]}>
                        {localizeTransitText(booking.originName, isAr)}
                      </Text>
                    </View>
                    <Ionicons
                      name={isAr ? 'arrow-back' : 'arrow-forward'}
                      size={20}
                      color="#A7F3D0"
                      style={styles.passArrow}
                    />
                    <View style={[styles.passEndpoint, { alignItems: alignEnd }]}>
                      <Text style={[styles.passEndpointLabel, endAlign]}>
                        {isAr ? 'إلى' : 'TO'}
                      </Text>
                      <Text
                        numberOfLines={2}
                        style={[styles.passEndpointName, endAlign]}
                      >
                        {localizeTransitText(booking.destinationName, isAr)}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Perforated Divider with Side Notches */}
                <View style={styles.perforationRow}>
                  <View
                    style={[
                      styles.notchLeft,
                      { backgroundColor: theme.background },
                    ]}
                  />
                  <View
                    style={[styles.dashedLine, { borderColor: theme.border }]}
                  />
                  <View
                    style={[
                      styles.notchRight,
                      { backgroundColor: theme.background },
                    ]}
                  />
                </View>

                {/* QR Code & Details Body */}
                <View style={styles.passBody}>
                  {booking.ticket.qrImageDataUrl ? (
                    <View style={styles.qrFrame}>
                      <Image
                        source={{ uri: booking.ticket.qrImageDataUrl }}
                        style={styles.qrImage}
                        resizeMode="contain"
                      />
                    </View>
                  ) : null}

                  <Text
                    style={[styles.qrCaption, { color: theme.textSecondary }]}
                  >
                    {isAr
                      ? 'امسح الكود عند البوابة أو اعرضه للمفتش'
                      : 'Scan at station gate or show to ticket inspector'}
                  </Text>

                  <View
                    style={[styles.metaGrid, rowStyle, { borderTopColor: theme.border }]}
                  >
                    <View style={[styles.metaCell, { alignItems: alignStart }]}>
                      <Text
                        style={[styles.metaLabel, startAlign, { color: theme.textSecondary }]}
                      >
                        {isAr ? 'كود التذكرة' : 'TICKET CODE'}
                      </Text>
                      <Text
                        style={[styles.metaValue, startAlign, { color: theme.textPrimary }]}
                      >
                        {booking.ticket.ticketCode}
                      </Text>
                    </View>
                    <View style={[styles.metaCell, { alignItems: alignEnd }]}>
                      <Text
                        style={[styles.metaLabel, endAlign, { color: theme.textSecondary }]}
                      >
                        {isAr ? 'الأجرة المدفوعة' : 'FARE PAID'}
                      </Text>
                      <Text
                        style={[styles.metaValue, endAlign, { color: theme.primary }]}
                      >
                        {booking.totalAmount} {isAr ? 'ج.م' : booking.currency}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.metaGridBottom, rowStyle]}>
                    <View style={[styles.metaCell, { alignItems: alignStart }]}>
                      <Text
                        style={[styles.metaLabel, startAlign, { color: theme.textSecondary }]}
                      >
                        {isAr ? 'المحطات' : 'STOPS'}
                      </Text>
                      <Text
                        style={[styles.metaValueSmall, startAlign, { color: theme.textPrimary }]}
                      >
                        {booking.transportType === 'METRO'
                          ? isAr
                            ? `${booking.stopCount} محطة`
                            : `${booking.stopCount} stations`
                          : booking.distanceKm !== null
                            ? isAr
                              ? `${booking.stopCount} محطة • ${booking.distanceKm} كم`
                              : `${booking.stopCount} stops • ${booking.distanceKm} km`
                            : isAr
                              ? `${booking.stopCount} محطة`
                              : `${booking.stopCount} stops`}
                      </Text>
                    </View>
                    <View style={[styles.metaCell, { alignItems: alignEnd }]}>
                      <Text
                        style={[styles.metaLabel, endAlign, { color: theme.textSecondary }]}
                      >
                        {isAr ? 'صالحة حتى' : 'VALID UNTIL'}
                      </Text>
                      <Text
                        style={[styles.metaValueSmall, endAlign, { color: theme.textPrimary }]}
                      >
                        {new Date(booking.ticket.expiresAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </Text>
                    </View>
                  </View>

                  {/* Ticket Policy Strip + Rules Link */}
                  <View
                    style={[styles.policyStrip, { borderTopColor: theme.border }]}
                  >
                    <View style={[styles.policyChipsRow, rowStyle]}>
                      {(isAr
                        ? ['غير قابلة للاسترداد', 'استخدام مرة واحدة', 'شخصية']
                        : ['Non-refundable', 'Single-use', 'Non-transferable']
                      ).map((tag) => (
                        <View
                          key={tag}
                          style={[
                            styles.policyChip,
                            { backgroundColor: theme.surfaceAlt },
                          ]}
                        >
                          <Text
                            style={[
                              styles.policyChipText,
                              { color: theme.textSecondary },
                            ]}
                          >
                            {tag}
                          </Text>
                        </View>
                      ))}
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => router.push('/rules' as any)}
                      style={[styles.policyRulesBtn, rowStyle]}
                    >
                      <Ionicons
                        name="document-text-outline"
                        size={14}
                        color={theme.primary}
                      />
                      <Text
                        style={[styles.policyRulesText, { color: theme.primary }]}
                      >
                        {isAr ? 'قواعد وغرامات النقل' : 'Transit Rules & Fines'}
                      </Text>
                      <Ionicons
                        name={isAr ? 'chevron-back' : 'chevron-forward'}
                        size={14}
                        color={theme.primary}
                      />
                    </Pressable>
                  </View>
                </View>
              </View>

              {/* Clean Post-Booking Navigation Actions */}
              <View style={styles.doneActions}>
                <Button onPress={() => router.replace('/(app)/(tabs)' as any)}>
                  {isAr ? 'العودة للرئيسية' : 'Back to Home'}
                </Button>
                <Button
                  variant="secondary"
                  onPress={() => router.replace('/tickets' as any)}
                >
                  {isAr ? 'عرض كل التذاكر' : 'View All Tickets'}
                </Button>
              </View>
            </>
          ) : null}

          {/* PENDING / FAILED -> Clean Retry Checkout */}
          {isPayable ? (
            <>
              <Card contentStyle={styles.cardBody}>
                <View style={[styles.topRow, rowStyle]}>
                  <Badge
                    label={formatTicketStatus(booking.status)}
                    variant="neutral"
                    size="sm"
                  />
                  <Text style={[styles.priceTop, { color: theme.primary }]}>
                    {booking.totalAmount} {isAr ? 'ج.م' : booking.currency}
                  </Text>
                </View>
                <Text style={[styles.routeTitle, startAlign, { color: theme.textPrimary }]}>
                  {localizeTransitText(booking.originName, isAr)} {isAr ? '←' : '→'}{' '}
                  {localizeTransitText(booking.destinationName, isAr)}
                </Text>
                <Text style={[styles.routeSub, startAlign, { color: theme.textSecondary }]}>
                  {booking.stopCount}{' '}
                  {isAr
                    ? 'محطة'
                    : booking.transportType === 'METRO'
                      ? 'stations'
                      : 'stops'}
                </Text>
              </Card>

              <View style={styles.doneActions}>
                <Button
                  onPress={() => {
                    setSheetError(null);
                    setSheetVisible(true);
                  }}
                >
                  {isAr
                    ? `ادفع ${booking.totalAmount} ج.م`
                    : `Pay ${booking.totalAmount} ${booking.currency}`}
                </Button>
                <Pressable
                  accessibilityRole="button"
                  disabled={paying}
                  onPress={() => setShowCancelConfirm(true)}
                  style={styles.cancelLink}
                >
                  <Text
                    style={[styles.cancelText, { color: theme.textSecondary }]}
                  >
                    {isAr ? 'إلغاء الحجز' : 'Cancel booking'}
                  </Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {/* CANCELLED */}
          {booking.status === 'CANCELLED' ? (
            <Card contentStyle={styles.centeredCard}>
              <Ionicons
                name="close-circle-outline"
                size={34}
                color={theme.textSecondary}
              />
              <Text style={[styles.errorText, { color: theme.textPrimary }]}>
                {t('tickets.paymentCancelledNotice')}
              </Text>
              <Button
                variant="secondary"
                onPress={() => router.replace('/journey' as any)}
              >
                {isAr ? 'خطّط مشوار تاني' : 'Plan another journey'}
              </Button>
            </Card>
          ) : null}
        </View>
      ) : null}

      <StripePaymentSheet
        visible={sheetVisible}
        amount={booking?.totalAmount ?? 0}
        currency={booking?.currency ?? 'EGP'}
        subtitle={
          booking
            ? `${localizeTransitText(booking.originName, isAr)} ${isAr ? '←' : '→'} ${localizeTransitText(booking.destinationName, isAr)}`
            : undefined
        }
        processing={paying}
        externalError={sheetError}
        onClose={() => setSheetVisible(false)}
        onCancel={async () => {
          setSheetVisible(false);
          await handleCancelBooking();
        }}
        onSubmit={handlePaySubmit}
      />

      {/* Centered Cancel Confirmation Dialog */}
      <Modal
        visible={showCancelConfirm}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!paying) setShowCancelConfirm(false);
        }}
      >
        <View style={styles.confirmOverlay}>
          <Pressable
            style={styles.confirmBackdrop}
            onPress={() => {
              if (!paying) setShowCancelConfirm(false);
            }}
          />
          <View style={styles.confirmDialog}>
            <View style={styles.confirmIconCircle}>
              <Ionicons name="alert-circle" size={26} color="#DC2626" />
            </View>
            <Text style={styles.confirmTitle}>
              {isAr ? 'تلغي الدفع؟' : 'Cancel payment?'}
            </Text>
            <Text style={styles.confirmMessage}>
              {isAr
                ? 'الحجز المعلق هيتلغي ومفيش أي مبلغ هيتخصم منك.'
                : 'Your pending reservation will be cancelled and no charge will be made.'}
            </Text>
            <View style={[styles.confirmActions, rowStyle]}>
              <Pressable
                accessibilityRole="button"
                disabled={paying}
                onPress={() => setShowCancelConfirm(false)}
                style={({ pressed }) => [
                  styles.confirmKeepBtn,
                  pressed && { opacity: 0.75 },
                ]}
              >
                <Text style={styles.confirmKeepText}>
                  {isAr ? 'خليه' : 'Keep'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={paying}
                onPress={() => void handleCancelBooking()}
                style={({ pressed }) => [
                  styles.confirmCancelBtn,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text style={styles.confirmCancelText}>
                  {paying
                    ? isAr
                      ? 'جاري الإلغاء...'
                      : 'Cancelling...'
                    : isAr
                      ? 'أيوة، الغي'
                      : 'Yes, cancel'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: spacing.xl,
  },
  contentWrap: {
    gap: spacing.md,
  },
  cardBody: {
    padding: spacing.md,
    gap: spacing.xs,
  },
  centeredCard: {
    alignItems: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priceTop: {
    fontFamily: fontFamily.bold,
    fontSize: 20,
    fontWeight: '800',
  },
  routeTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    fontWeight: '700',
    marginTop: 4,
  },
  routeSub: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.caption,
  },
  errorText: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.body,
    textAlign: 'center',
  },

  // --- Boarding Pass Card ---
  passCard: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  passHeader: {
    padding: 18,
    gap: 14,
  },
  passHeaderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  passModeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  passModeText: {
    color: '#FFFFFF',
    fontFamily: fontFamily.bold,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  passStatusPill: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  passStatusText: {
    color: '#065F46',
    fontFamily: fontFamily.bold,
    fontSize: 10.5,
    fontWeight: '800',
  },
  passRouteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  passEndpoint: {
    flex: 1,
  },
  passEndpointRight: {
    alignItems: 'flex-end',
  },
  passEndpointLabel: {
    color: '#A7F3D0',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  passEndpointName: {
    color: '#FFFFFF',
    fontFamily: fontFamily.bold,
    fontSize: 16,
    fontWeight: '700',
  },
  textRight: {
    textAlign: 'right',
  },
  passArrow: {
    marginTop: 12,
  },
  perforationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 22,
    marginVertical: -11,
    zIndex: 2,
  },
  notchLeft: {
    width: 22,
    height: 22,
    borderRadius: 11,
    marginLeft: -11,
  },
  notchRight: {
    width: 22,
    height: 22,
    borderRadius: 11,
    marginRight: -11,
  },
  dashedLine: {
    flex: 1,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    marginHorizontal: 6,
  },
  passBody: {
    padding: 18,
    paddingTop: 22,
    alignItems: 'center',
  },
  qrFrame: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  qrImage: {
    width: 210,
    height: 210,
  },
  policyStrip: {
    width: '100%',
    borderTopWidth: 1,
    marginTop: 14,
    paddingTop: 12,
    gap: 10,
    alignItems: 'center',
  },
  policyChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  policyChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  policyChipText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 11,
  },
  policyRulesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 2,
  },
  policyRulesText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12.5,
  },
  qrCaption: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.xs,
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 16,
  },
  metaGrid: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 14,
    borderTopWidth: 1,
    marginBottom: 12,
  },
  metaGridBottom: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metaCell: {
    flex: 1,
  },
  metaCellRight: {
    alignItems: 'flex-end',
  },
  metaLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  metaValue: {
    fontFamily: fontFamily.bold,
    fontSize: 15,
    fontWeight: '800',
  },
  metaValueSmall: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    fontWeight: '600',
  },
  doneActions: {
    gap: spacing.sm,
  },
  cancelLink: {
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  cancelText: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.caption,
  },
  confirmOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  confirmBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  confirmDialog: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    padding: 22,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 12,
  },
  confirmIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  confirmTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 6,
  },
  confirmMessage: {
    fontFamily: fontFamily.regular,
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  confirmKeepBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmKeepText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  confirmCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
