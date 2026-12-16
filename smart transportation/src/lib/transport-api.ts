/**
 * Smart Transportation — Metro & Bus Transit Data Layer
 *
 * Provides typed API functions and React hooks for Metro and Bus endpoints.
 * All requests are authenticated with the passenger's Bearer token.
 * 401 errors trigger logout immediately.
 * Backend error messages are never shown directly; errors are mapped
 * by HTTP status code to i18n translation keys.
 */

import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { API_BASE_URL, ApiError } from './api';
import { useAuth } from '@/context/auth-context';

// ---------------------------------------------------------------------------
// TypeScript Models
// ---------------------------------------------------------------------------

export interface StationLineSummary {
  id: string;
  number: number;
  color: string;
}

export interface MetroLineSummary {
  id: string;
  number: number;
  nameEn: string;
  color: string;
  stationCount: number;
}

export interface MetroLineStationItem {
  id: string;
  nameEn: string;
  lat: number;
  lng: number;
  order: number;
  branch?: string | null;
  isInterchange: boolean;
  lines: StationLineSummary[];
}

export interface MetroLineDetail {
  id: string;
  number: number;
  nameEn: string;
  color: string;
  branches?: string[];
  stations: MetroLineStationItem[];
}

export interface StationItem {
  id: string;
  nameEn: string;
  lat: number;
  lng: number;
  isInterchange: boolean;
  lines: StationLineSummary[];
}

export interface BusRouteSummary {
  id: string;
  code: string;
  nameEn: string;
  stopCount: number;
}

export interface BusStopItem {
  id: string;
  nameEn: string;
  lat: number;
  lng: number;
  order: number;
}

export interface BusRouteDetail {
  id: string;
  code: string;
  nameEn: string;
  stops: BusStopItem[];
}

export type TransportType = 'METRO' | 'BUS';

export interface JourneyFareInfo {
  fareRuleId: string;
  amount: number;
  currency: string;
  pricingModel?: 'STATION_TIERS' | 'DISTANCE_BASED';
  minStops: number;
  maxStops: number;
  baseFare?: number;
  ratePerKm?: number;
}

export interface JourneyLineBadge {
  id: string;
  number: number;
  nameEn: string;
  color: string;
}

export interface JourneyTransfer {
  stationId: string;
  stationName: string;
  fromLine: JourneyLineBadge;
  toLine: JourneyLineBadge;
}

export interface JourneyStopNode {
  id: string;
  nameEn: string;
  lat: number;
  lng: number;
  order: number;
  line?: JourneyLineBadge;
}

export interface JourneyCalculationResult {
  transportType: TransportType;
  origin: { id: string; nameEn: string };
  destination: { id: string; nameEn: string };
  busRoute?: { id: string; code: string; nameEn: string };
  stopCount: number;
  distanceKm?: number;
  estimatedMinutes: number;
  fare: JourneyFareInfo;
  transfers: JourneyTransfer[];
  path: JourneyStopNode[];
}

export type CalculateJourneyPayload =
  | {
      transportType: 'METRO';
      originStationId: string;
      destinationStationId: string;
    }
  | {
      transportType: 'BUS';
      busRouteId: string;
      originStopId: string;
      destinationStopId: string;
    };

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'FAILED';
export type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
export type TicketStatus = 'ACTIVE' | 'CHECKED_IN' | 'USED' | 'EXPIRED' | 'REVOKED';
export type TestPaymentOutcome = 'SUCCEEDED' | 'FAILED' | 'CANCELLED';

export type StripeTestCardToken =
  | 'pm_card_visa'
  | 'pm_card_mastercard'
  | 'pm_card_chargeDeclined'
  | 'pm_card_chargeDeclinedInsufficientFunds'
  | 'pm_card_chargeDeclinedExpiredCard'
  | 'pm_card_cvcCheckFail';

export interface BookingPaymentItem {
  id: string;
  stripePaymentIntentId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  paidAt: string | null;
}

export interface BookingTicketItem {
  id: string;
  ticketCode: string;
  qrPayload: string;
  qrImageDataUrl?: string;
  status: TicketStatus;
  issuedAt: string;
  expiresAt: string;
  checkedInAt?: string | null;
  usedAt: string | null;
}

export interface BookingRecord {
  id: string;
  userId: string;
  transportType: TransportType;
  originName: string;
  destinationName: string;
  busRoute: { id: string; code: string; nameEn: string } | null;
  stopCount: number;
  distanceKm: number | null;
  totalAmount: number;
  currency: string;
  status: BookingStatus;
  createdAt: string;
  updatedAt: string;
  payment: BookingPaymentItem | null;
  ticket: BookingTicketItem | null;
  failureReason?: string | null;
}

export interface CreateBookingResponse {
  booking: BookingRecord;
  stripe: {
    paymentIntentId: string;
    clientSecret: string;
    mode: 'stripe_test_api' | 'stripe_test_simulator';
  };
}

// ---------------------------------------------------------------------------
// Error Mapping
// ---------------------------------------------------------------------------

export function getStatusErrorKey(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.status) {
      case 400:
        return 'errors.invalidInput';
      case 401:
        return 'errors.sessionExpired';
      case 403:
        return 'errors.forbidden';
      case 404:
        return 'errors.notFound';
      case 429:
        return 'errors.tooManyRequests';
      case 500:
      default:
        return 'errors.serverError';
    }
  }
  return 'errors.networkError';
}

// ---------------------------------------------------------------------------
// Authenticated API Request Helper
// ---------------------------------------------------------------------------

async function fetchWithAuth<T>(
  path: string,
  token: string,
  signal?: AbortSignal
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(0, 'Network request failed', err);
  }

  if (!response.ok) {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    throw new ApiError(response.status, response.statusText, body);
  }

  const json = (await response.json()) as { status: string; data: T };
  return json.data;
}

// ---------------------------------------------------------------------------
// API Functions
// ---------------------------------------------------------------------------

export async function fetchMetroLines(
  token: string,
  signal?: AbortSignal
): Promise<MetroLineSummary[]> {
  return fetchWithAuth<MetroLineSummary[]>('/metro/lines', token, signal);
}

export async function fetchMetroLineById(
  id: string,
  token: string,
  signal?: AbortSignal
): Promise<MetroLineDetail> {
  return fetchWithAuth<MetroLineDetail>(`/metro/lines/${id}`, token, signal);
}

export async function fetchStations(
  token: string,
  params?: { q?: string; lineId?: string },
  signal?: AbortSignal
): Promise<StationItem[]> {
  const query = new URLSearchParams();
  if (params?.q) query.append('q', params.q);
  if (params?.lineId) query.append('lineId', params.lineId);
  const qs = query.toString();
  const path = qs ? `/stations?${qs}` : '/stations';
  return fetchWithAuth<StationItem[]>(path, token, signal);
}

export async function fetchBusRoutes(
  token: string,
  signal?: AbortSignal
): Promise<BusRouteSummary[]> {
  return fetchWithAuth<BusRouteSummary[]>('/bus/routes', token, signal);
}

export async function fetchBusRouteById(
  id: string,
  token: string,
  signal?: AbortSignal
): Promise<BusRouteDetail> {
  return fetchWithAuth<BusRouteDetail>(`/bus/routes/${id}`, token, signal);
}

export async function calculateJourney(
  payload: CalculateJourneyPayload,
  token: string,
  signal?: AbortSignal
): Promise<JourneyCalculationResult> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/journeys/calculate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(0, 'Network request failed', err);
  }

  if (!response.ok) {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    throw new ApiError(response.status, response.statusText, body);
  }

  const json = (await response.json()) as {
    status: string;
    data: JourneyCalculationResult;
  };
  return json.data;
}

async function postWithAuth<T>(
  path: string,
  body: unknown,
  token: string,
  signal?: AbortSignal
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(0, 'Network request failed', err);
  }

  if (!response.ok) {
    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
    throw new ApiError(response.status, response.statusText, parsed);
  }

  const json = (await response.json()) as { status: string; data: T };
  return json.data;
}

export async function createBooking(
  payload: CalculateJourneyPayload,
  token: string,
  signal?: AbortSignal
): Promise<CreateBookingResponse> {
  return postWithAuth<CreateBookingResponse>('/bookings', payload, token, signal);
}

export async function confirmBookingPayment(
  bookingId: string,
  outcome: TestPaymentOutcome,
  token: string,
  paymentMethodToken?: StripeTestCardToken,
  signal?: AbortSignal
): Promise<BookingRecord> {
  return postWithAuth<BookingRecord>(
    `/bookings/${bookingId}/confirm-payment`,
    paymentMethodToken ? { outcome, paymentMethodToken } : { outcome },
    token,
    signal
  );
}

export async function fetchMyBookings(
  token: string,
  signal?: AbortSignal
): Promise<BookingRecord[]> {
  return fetchWithAuth<BookingRecord[]>('/bookings/me', token, signal);
}

export async function fetchBookingById(
  bookingId: string,
  token: string,
  signal?: AbortSignal
): Promise<BookingRecord> {
  return fetchWithAuth<BookingRecord>(`/bookings/${bookingId}`, token, signal);
}

export async function createStripeCheckoutSession(
  bookingId: string,
  token: string,
  appReturnUrl?: string,
  signal?: AbortSignal
): Promise<{ sessionId: string; checkoutUrl: string; mode: string }> {
  return postWithAuth<{ sessionId: string; checkoutUrl: string; mode: string }>(
    `/bookings/${bookingId}/checkout-session`,
    appReturnUrl ? { appReturnUrl } : {},
    token,
    signal
  );
}

export async function verifyStripeCheckoutSession(
  bookingId: string,
  token: string,
  signal?: AbortSignal
): Promise<BookingRecord> {
  return postWithAuth<BookingRecord>(
    `/bookings/${bookingId}/verify-stripe-session`,
    {},
    token,
    signal
  );
}

// ---------------------------------------------------------------------------
// Hook Layer
// ---------------------------------------------------------------------------

export function useMetroLines() {
  const { token, logout } = useAuth();
  const { t } = useTranslation();
  const [data, setData] = useState<MetroLineSummary[] | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const executeFetch = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) return;
      try {
        const result = await fetchMetroLines(token, signal);
        if (!signal?.aborted) {
          setData(result);
          setError(null);
          setErrorKey(null);
          setLoading(false);
        }
      } catch (err) {
        if (signal?.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          await logout();
          return;
        }
        const key = getStatusErrorKey(err);
        setErrorKey(key);
        setError(t(key as any) as string);
        setLoading(false);
      }
    },
    [token, logout, t]
  );

  useEffect(() => {
    if (!token) return;
    let isMounted = true;
    const controller = new AbortController();

    fetchMetroLines(token, controller.signal)
      .then((result) => {
        if (!isMounted) return;
        setData(result);
        setError(null);
        setErrorKey(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!isMounted || controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          void logout();
          return;
        }
        const key = getStatusErrorKey(err);
        setErrorKey(key);
        setError(t(key as any) as string);
        setLoading(false);
      });

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [token, logout, t]);

  const refetch = useCallback(async () => {
    setLoading(true);
    await executeFetch();
  }, [executeFetch]);

  return { data, loading, error, errorKey, refetch };
}

export function useMetroLine(id: string | undefined) {
  const { token, logout } = useAuth();
  const { t } = useTranslation();
  const [data, setData] = useState<MetroLineDetail | null>(null);
  const [loading, setLoading] = useState(Boolean(token && id));
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const executeFetch = useCallback(
    async (signal?: AbortSignal) => {
      if (!token || !id) return;
      try {
        const result = await fetchMetroLineById(id, token, signal);
        if (!signal?.aborted) {
          setData(result);
          setError(null);
          setErrorKey(null);
          setLoading(false);
        }
      } catch (err) {
        if (signal?.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          await logout();
          return;
        }
        const key = getStatusErrorKey(err);
        setErrorKey(key);
        setError(t(key as any) as string);
        setLoading(false);
      }
    },
    [token, id, logout, t]
  );

  useEffect(() => {
    if (!token || !id) return;
    let isMounted = true;
    const controller = new AbortController();

    fetchMetroLineById(id, token, controller.signal)
      .then((result) => {
        if (!isMounted) return;
        setData(result);
        setError(null);
        setErrorKey(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!isMounted || controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          void logout();
          return;
        }
        const key = getStatusErrorKey(err);
        setErrorKey(key);
        setError(t(key as any) as string);
        setLoading(false);
      });

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [token, id, logout, t]);

  const refetch = useCallback(async () => {
    setLoading(true);
    await executeFetch();
  }, [executeFetch]);

  return {
    data,
    loading,
    error,
    errorKey,
    refetch,
  };
}

export function useBusRoutes() {
  const { token, logout } = useAuth();
  const { t } = useTranslation();
  const [data, setData] = useState<BusRouteSummary[] | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const executeFetch = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) return;
      try {
        const result = await fetchBusRoutes(token, signal);
        if (!signal?.aborted) {
          setData(result);
          setError(null);
          setErrorKey(null);
          setLoading(false);
        }
      } catch (err) {
        if (signal?.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          await logout();
          return;
        }
        const key = getStatusErrorKey(err);
        setErrorKey(key);
        setError(t(key as any) as string);
        setLoading(false);
      }
    },
    [token, logout, t]
  );

  useEffect(() => {
    if (!token) return;
    let isMounted = true;
    const controller = new AbortController();

    fetchBusRoutes(token, controller.signal)
      .then((result) => {
        if (!isMounted) return;
        setData(result);
        setError(null);
        setErrorKey(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!isMounted || controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          void logout();
          return;
        }
        const key = getStatusErrorKey(err);
        setErrorKey(key);
        setError(t(key as any) as string);
        setLoading(false);
      });

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [token, logout, t]);

  const refetch = useCallback(async () => {
    setLoading(true);
    await executeFetch();
  }, [executeFetch]);

  return { data, loading, error, errorKey, refetch };
}

export function useBusRoute(id: string | undefined) {
  const { token, logout } = useAuth();
  const { t } = useTranslation();
  const [data, setData] = useState<BusRouteDetail | null>(null);
  const [loading, setLoading] = useState(Boolean(token && id));
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const executeFetch = useCallback(
    async (signal?: AbortSignal) => {
      if (!token || !id) return;
      try {
        const result = await fetchBusRouteById(id, token, signal);
        if (!signal?.aborted) {
          setData(result);
          setError(null);
          setErrorKey(null);
          setLoading(false);
        }
      } catch (err) {
        if (signal?.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          await logout();
          return;
        }
        const key = getStatusErrorKey(err);
        setErrorKey(key);
        setError(t(key as any) as string);
        setLoading(false);
      }
    },
    [token, id, logout, t]
  );

  useEffect(() => {
    if (!token || !id) return;
    let isMounted = true;
    const controller = new AbortController();

    fetchBusRouteById(id, token, controller.signal)
      .then((result) => {
        if (!isMounted) return;
        setData(result);
        setError(null);
        setErrorKey(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!isMounted || controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          void logout();
          return;
        }
        const key = getStatusErrorKey(err);
        setErrorKey(key);
        setError(t(key as any) as string);
        setLoading(false);
      });

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [token, id, logout, t]);

  const refetch = useCallback(async () => {
    setLoading(true);
    await executeFetch();
  }, [executeFetch]);

  return { data, loading, error, errorKey, refetch };
}

// ---------------------------------------------------------------------------
// Staff Ticket Validation API (O8)
// ---------------------------------------------------------------------------

export type ValidationResultType =
  | 'CHECK_IN'
  | 'CHECK_OUT'
  | 'VALID'
  | 'ALREADY_USED'
  | 'EXPIRED'
  | 'WRONG_TRANSPORT_MODE'
  | 'INVALID';

export type ValidatedTicketSummary = {
  id: string;
  ticketCode: string;
  status: 'ACTIVE' | 'CHECKED_IN' | 'USED' | 'EXPIRED' | 'REVOKED';
  issuedAt: string;
  expiresAt: string;
  checkedInAt: string | null;
  usedAt: string | null;
  booking: {
    id: string;
    transportType: TransportType;
    originName: string;
    destinationName: string;
    busRoute: { id: string; code: string; nameEn: string } | null;
    stopCount: number;
    totalAmount: number;
    currency: string;
    passengerName: string;
  };
};

export type TicketValidationResponse = {
  valid: boolean;
  result: ValidationResultType;
  message: string;
  ticket: ValidatedTicketSummary | null;
  validation: {
    id: string;
    result: ValidationResultType;
    scannedCode: string;
    stationName: string | null;
    notes: string | null;
    validatedAt: string;
  };
};

export type TicketValidationLogItem = {
  id: string;
  result: ValidationResultType;
  scannedCode: string;
  stationName: string | null;
  notes: string | null;
  validatedAt: string;
  employee: { id: string; fullName: string; email: string };
  ticket: ValidatedTicketSummary | null;
};

export async function validateTicketApi(
  payload: { qrPayload?: string; ticketCode?: string; stationName?: string },
  token: string
): Promise<TicketValidationResponse> {
  return postWithAuth<TicketValidationResponse>('/tickets/validate', payload, token);
}

export async function fetchTicketValidations(
  token: string,
  signal?: AbortSignal
): Promise<TicketValidationLogItem[]> {
  return fetchWithAuth<TicketValidationLogItem[]>('/tickets/validations', token, signal);
}

// ---------------------------------------------------------------------------
// Cairo Traffic Congestion Simulation API (O10)
// ---------------------------------------------------------------------------

export type CongestionLevel = 'LOW' | 'MODERATE' | 'HIGH';

export interface CairoTimeContext {
  dayOfWeek: number;
  hour: number;
  minute: number;
  dayName: string;
  periodLabel: string;
  isWeekendOrHoliday: boolean;
  isRushHour: boolean;
}

export interface TrafficSegmentItem {
  id: string;
  transportType?: TransportType;
  busRouteId: string | null;
  metroLineId?: string | null;
  busRouteCode: string;
  busRouteName: string;
  segmentName: string;
  corridorWeight: number;
  congestionLevel: CongestionLevel;
  congestionScore: number;
  averageSpeedKmh: number;
  delayMinutes: number;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  updatedAt: string;
}

export interface TrafficOverview {
  context: CairoTimeContext;
  summary: {
    total: number;
    high: number;
    moderate: number;
    low: number;
  };
  segments: TrafficSegmentItem[];
}

export async function fetchTrafficOverview(
  token: string,
  params?: { busRouteId?: string; simulateDay?: number; simulateHour?: number },
  signal?: AbortSignal
): Promise<TrafficOverview> {
  const query = new URLSearchParams();
  if (params?.busRouteId) query.append('busRouteId', params.busRouteId);
  if (typeof params?.simulateDay === 'number') {
    query.append('simulateDay', String(params.simulateDay));
  }
  if (typeof params?.simulateHour === 'number') {
    query.append('simulateHour', String(params.simulateHour));
  }
  const qs = query.toString();
  return fetchWithAuth<TrafficOverview>(qs ? `/traffic?${qs}` : '/traffic', token, signal);
}

export async function simulateTrafficRefresh(
  token: string,
  params?: { simulateDay?: number; simulateHour?: number }
): Promise<TrafficOverview> {
  return postWithAuth<TrafficOverview>('/traffic/simulate', params ?? {}, token);
}

async function patchWithAuth<T>(
  path: string,
  body: unknown,
  token: string,
  signal?: AbortSignal
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(0, 'Network request failed', err);
  }

  if (!response.ok) {
    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
    throw new ApiError(response.status, response.statusText, parsed);
  }

  const json = (await response.json()) as { status: string; data: T };
  return json.data;
}

export async function overrideTrafficSegmentApi(
  segmentId: string,
  congestionLevel: CongestionLevel,
  token: string
): Promise<TrafficSegmentItem> {
  return patchWithAuth<TrafficSegmentItem>(
    `/traffic/${segmentId}`,
    { congestionLevel },
    token
  );
}

// ---------------------------------------------------------------------------
// Admin Control Panel API (O12)
// ---------------------------------------------------------------------------

export type AdminUserRole =
  | 'PASSENGER'
  | 'STATION_EMPLOYEE'
  | 'METRO_STAFF'
  | 'BRT_STAFF'
  | 'ADMIN';

export interface AdminStats {
  users: {
    total: number;
    passengers: number;
    stationEmployees: number;
    admins: number;
    blocked: number;
  };
  bookings: {
    total: number;
    confirmed: number;
    metro: number;
    bus: number;
  };
  revenue: {
    totalEgp: number;
  };
  validations: {
    total: number;
  };
  activeFareRules: number;
  trafficSegments: number;
  subscriptions?: {
    active: number;
    plans: number;
  };
}

export interface AdminBookingItem {
  id: string;
  transportType: TransportType;
  originName: string;
  destinationName: string;
  busRouteCode: string | null;
  stopCount: number;
  totalAmount: number;
  currency: string;
  status: BookingStatus;
  createdAt: string;
  passenger: {
    id: string;
    fullName: string;
    email: string;
  };
  ticket: {
    id: string;
    ticketCode: string;
    status: TicketStatus;
    issuedAt: string;
    expiresAt: string;
    checkedInAt: string | null;
    usedAt: string | null;
  } | null;
}

export interface AdminUserItem {
  id: string;
  fullName: string;
  email: string;
  role: AdminUserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminFareRuleItem {
  id: string;
  transportType: TransportType;
  minStops: number;
  maxStops: number;
  price: number;
  currency: string;
  isActive: boolean;
}

export async function fetchAdminStats(
  token: string,
  signal?: AbortSignal
): Promise<AdminStats> {
  return fetchWithAuth<AdminStats>('/admin/stats', token, signal);
}

export async function fetchAdminUsers(
  token: string,
  signal?: AbortSignal
): Promise<AdminUserItem[]> {
  return fetchWithAuth<AdminUserItem[]>('/admin/users', token, signal);
}

export async function updateAdminUserRole(
  userId: string,
  role: AdminUserRole,
  token: string
): Promise<AdminUserItem> {
  return patchWithAuth<AdminUserItem>(`/admin/users/${userId}/role`, { role }, token);
}

export async function fetchAdminFareRules(
  token: string,
  signal?: AbortSignal
): Promise<AdminFareRuleItem[]> {
  return fetchWithAuth<AdminFareRuleItem[]>('/admin/fare-rules', token, signal);
}

export async function updateAdminFareRulePrice(
  fareRuleId: string,
  price: number,
  token: string
): Promise<AdminFareRuleItem> {
  return patchWithAuth<AdminFareRuleItem>(`/admin/fare-rules/${fareRuleId}`, { price }, token);
}

export async function updateAdminUserStatus(
  userId: string,
  isActive: boolean,
  token: string
): Promise<AdminUserItem> {
  return patchWithAuth<AdminUserItem>(
    `/admin/users/${userId}/status`,
    { isActive },
    token
  );
}

export async function fetchAdminBookings(
  token: string,
  signal?: AbortSignal
): Promise<AdminBookingItem[]> {
  return fetchWithAuth<AdminBookingItem[]>('/admin/bookings', token, signal);
}

export async function revokeAdminTicket(
  ticketId: string,
  token: string
): Promise<{ id: string; ticketCode: string; status: TicketStatus }> {
  return patchWithAuth<{ id: string; ticketCode: string; status: TicketStatus }>(
    `/admin/tickets/${ticketId}/revoke`,
    {},
    token
  );
}

// ---------------------------------------------------------------------------
// Official Egyptian Transit Rules & Fines API
// ---------------------------------------------------------------------------

export type RuleCategory = 'METRO_RULE' | 'BRT_RULE' | 'FINE';

export interface TransitRuleItem {
  id: string;
  category: RuleCategory;
  title: string;
  description: string;
  fineAmount: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

async function deleteWithAuth<T>(
  path: string,
  token: string,
  signal?: AbortSignal
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(0, 'Network request failed', err);
  }

  if (!response.ok) {
    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
    throw new ApiError(response.status, response.statusText, parsed);
  }

  const json = (await response.json()) as { status: string; data: T };
  return json.data;
}

export async function fetchTransitRules(
  token: string,
  includeInactive = false,
  signal?: AbortSignal
): Promise<TransitRuleItem[]> {
  const qs = includeInactive ? '?includeInactive=true' : '';
  return fetchWithAuth<TransitRuleItem[]>(`/rules${qs}`, token, signal);
}

export async function createTransitRuleApi(
  payload: {
    category: RuleCategory;
    title: string;
    description: string;
    fineAmount?: string | null;
  },
  token: string
): Promise<TransitRuleItem> {
  return postWithAuth<TransitRuleItem>('/rules', payload, token);
}

export async function updateTransitRuleApi(
  ruleId: string,
  payload: {
    category?: RuleCategory;
    title?: string;
    description?: string;
    fineAmount?: string | null;
    isActive?: boolean;
  },
  token: string
): Promise<TransitRuleItem> {
  return patchWithAuth<TransitRuleItem>(`/rules/${ruleId}`, payload, token);
}

export async function deleteTransitRuleApi(
  ruleId: string,
  token: string
): Promise<{ id: string; deleted: boolean }> {
  return deleteWithAuth<{ id: string; deleted: boolean }>(`/rules/${ruleId}`, token);
}

// ---------------------------------------------------------------------------
// Official Egyptian Metro & BRT Subscriptions API
// ---------------------------------------------------------------------------

export type SubscriptionPeriod = 'MONTHLY' | 'QUARTERLY';
export type SubscriptionAudience = 'PUBLIC' | 'STUDENT' | 'SENIOR';
export type SubscriptionStatus = 'PENDING' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED';

export type SubscriptionPlanItem = {
  id: string;
  code: string;
  transportType: TransportType;
  audience: SubscriptionAudience;
  period: SubscriptionPeriod;
  nameEn: string;
  nameAr: string;
  zoneLabelEn: string;
  zoneLabelAr: string;
  descriptionEn: string;
  descriptionAr: string;
  maxZones: number;
  tripsLimit: number;
  durationDays: number;
  price: number;
  currency: string;
  isActive: boolean;
  sortOrder: number;
};

export type UserSubscriptionItem = {
  id: string;
  passCode: string;
  qrPayload: string;
  qrImageDataUrl: string | null;
  status: SubscriptionStatus;
  tripsLimit: number;
  tripsUsed: number;
  tripsRemaining: number;
  isCheckedIn: boolean;
  lastCheckedInAt: string | null;
  amountPaid: number;
  currency: string;
  startsAt: string;
  expiresAt: string;
  createdAt: string;
  failureReason?: string;
  plan: SubscriptionPlanItem;
};

export async function fetchSubscriptionPlans(
  token: string,
  includeInactive = false,
  signal?: AbortSignal
): Promise<SubscriptionPlanItem[]> {
  const qs = includeInactive ? '?includeInactive=true' : '';
  return fetchWithAuth<SubscriptionPlanItem[]>(
    `/subscriptions/plans${qs}`,
    token,
    signal
  );
}

export async function fetchMySubscriptions(
  token: string,
  signal?: AbortSignal
): Promise<UserSubscriptionItem[]> {
  return fetchWithAuth<UserSubscriptionItem[]>('/subscriptions/me', token, signal);
}

export async function createSubscriptionApi(
  planId: string,
  token: string
): Promise<{
  subscription: UserSubscriptionItem;
  stripe: { paymentIntentId: string; clientSecret: string; mode: string };
}> {
  return postWithAuth('/subscriptions', { planId }, token);
}

export async function confirmSubscriptionPaymentApi(
  subscriptionId: string,
  outcome: TestPaymentOutcome,
  token: string,
  paymentMethodToken?: StripeTestCardToken
): Promise<UserSubscriptionItem> {
  return postWithAuth<UserSubscriptionItem>(
    `/subscriptions/${subscriptionId}/confirm-payment`,
    { outcome, paymentMethodToken },
    token
  );
}

export async function cancelSubscriptionApi(
  subscriptionId: string,
  token: string
): Promise<UserSubscriptionItem> {
  return postWithAuth<UserSubscriptionItem>(
    `/subscriptions/${subscriptionId}/cancel`,
    {},
    token
  );
}

export async function fetchSubscriptionPlanById(
  planId: string,
  token: string,
  signal?: AbortSignal
): Promise<SubscriptionPlanItem> {
  return fetchWithAuth<SubscriptionPlanItem>(
    `/subscriptions/plans/${planId}`,
    token,
    signal
  );
}

export async function updateSubscriptionPlanApi(
  planId: string,
  payload: {
    price?: number;
    tripsLimit?: number;
    durationDays?: number;
    maxZones?: number;
    isActive?: boolean;
    nameEn?: string;
    nameAr?: string;
    zoneLabelEn?: string;
    zoneLabelAr?: string;
    descriptionEn?: string;
    descriptionAr?: string;
  },
  token: string
): Promise<SubscriptionPlanItem> {
  return patchWithAuth<SubscriptionPlanItem>(
    `/subscriptions/plans/${planId}`,
    payload,
    token
  );
}

export type AdminSubscriberItem = {
  id: string;
  passCode: string;
  status: SubscriptionStatus;
  tripsLimit: number;
  tripsUsed: number;
  tripsRemaining: number;
  isCheckedIn: boolean;
  lastCheckedInAt: string | null;
  amountPaid: number;
  currency: string;
  startsAt: string;
  expiresAt: string;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    email: string;
  };
  plan: SubscriptionPlanItem;
};

export async function fetchAdminSubscribers(
  token: string,
  signal?: AbortSignal
): Promise<AdminSubscriberItem[]> {
  return fetchWithAuth<AdminSubscriberItem[]>(
    '/subscriptions/admin/subscribers',
    token,
    signal
  );
}




