// ---------------------------------------------------------------
// Smart Transportation — Cairo Traffic Congestion Simulation (O10)
// ---------------------------------------------------------------
// Realistic time-aware, semi-stochastic traffic model for Cairo:
//   - Sun–Thu 06:00–09:59: Morning rush (school & work) -> mostly HIGH
//   - Sun–Thu 15:00–18:59: Afternoon rush (school & work) -> mostly HIGH
//   - Thu evening, Fri, Sat: Holiday/weekend -> intermediate MODERATE
//   - Late night (22:00–05:59): Off-peak -> LOW
//   - Combines time-window baseline + corridor bottleneck weight +
//     bounded stochastic variation so traffic is neither static nor
//     purely random.
// ---------------------------------------------------------------

import { CongestionLevel, TransportType } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../middlewares/error.middleware';

export interface CairoTimeContext {
  dayOfWeek: number; // 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat
  hour: number; // 0..23
  minute: number; // 0..59
  dayName: string;
  periodLabel: string;
  isWeekendOrHoliday: boolean;
  isRushHour: boolean;
}

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/**
 * Returns current Cairo local time (Africa/Cairo) or a preview override.
 */
export function getCairoTimeContext(
  simulateDay?: number,
  simulateHour?: number
): CairoTimeContext {
  const now = new Date();

  let dayOfWeek: number;
  let hour: number;
  let minute: number;

  if (
    typeof simulateDay === 'number' &&
    simulateDay >= 0 &&
    simulateDay <= 6 &&
    typeof simulateHour === 'number' &&
    simulateHour >= 0 &&
    simulateHour <= 23
  ) {
    dayOfWeek = Math.floor(simulateDay);
    hour = Math.floor(simulateHour);
    minute = 0;
  } else {
    // Extract wall-clock fields in Africa/Cairo timezone
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Cairo',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const weekdayStr = parts.find((p) => p.type === 'weekday')?.value ?? 'Sun';
    const weekdayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    dayOfWeek = weekdayMap[weekdayStr] ?? now.getUTCDay();
    hour = Number(parts.find((p) => p.type === 'hour')?.value ?? now.getUTCHours()) % 24;
    minute = Number(parts.find((p) => p.type === 'minute')?.value ?? now.getUTCMinutes());
  }

  const isFriOrSat = dayOfWeek === 5 || dayOfWeek === 6;
  const isThuEvening = dayOfWeek === 4 && hour >= 19;
  const isWorkday = dayOfWeek >= 0 && dayOfWeek <= 4; // Sun–Thu
  const isMorningRush = isWorkday && hour >= 6 && hour < 10;
  const isAfternoonRush = isWorkday && hour >= 15 && hour < 19;
  const isWeekendOrHoliday = isFriOrSat || isThuEvening;
  const isRushHour = isMorningRush || isAfternoonRush;

  let periodLabel = 'Midday Traffic';
  if (isMorningRush) {
    periodLabel = 'Morning Rush';
  } else if (isAfternoonRush) {
    periodLabel = 'Afternoon Rush';
  } else if (isFriOrSat && hour >= 9 && hour < 23) {
    periodLabel = 'Weekend Traffic';
  } else if (isThuEvening) {
    periodLabel = 'Thursday Evening';
  } else if (hour >= 22 || hour < 6) {
    periodLabel = 'Night Traffic';
  } else if (hour >= 19 && hour < 22) {
    periodLabel = 'Evening Traffic';
  }

  return {
    dayOfWeek,
    hour,
    minute,
    dayName: DAY_NAMES[dayOfWeek],
    periodLabel,
    isWeekendOrHoliday,
    isRushHour,
  };
}

/**
 * Computes base congestion score [0..1] from Cairo day-of-week & hour.
 */
export function computeCairoBaseScore(ctx: CairoTimeContext): number {
  const { dayOfWeek, hour } = ctx;
  const isWorkday = dayOfWeek >= 0 && dayOfWeek <= 4; // Sun–Thu
  const isFriOrSat = dayOfWeek === 5 || dayOfWeek === 6;

  // Late night / pre-dawn is always light across all days
  if (hour >= 23 || hour < 6) {
    return 0.18;
  }

  // Sun–Thu rush windows (6–9 AM and 3–6 PM) -> almost always HIGH
  if (isWorkday && hour >= 6 && hour < 10) {
    // Peak at 7–8 AM
    return hour === 7 || hour === 8 ? 0.84 : 0.77;
  }
  if (isWorkday && hour >= 15 && hour < 19) {
    // Peak at 4–5 PM
    return hour === 16 || hour === 17 ? 0.82 : 0.76;
  }

  // Thursday afternoon/evening transitions into weekend holiday intermediate flow
  if (dayOfWeek === 4 && hour >= 19) {
    return 0.56;
  }

  // Friday & Saturday (weekend / holiday) -> intermediate MODERATE traffic
  if (isFriOrSat) {
    if (hour >= 6 && hour < 10) return 0.36; // quiet weekend morning
    if (hour >= 10 && hour < 18) return 0.49; // intermediate daytime
    return 0.55; // evening outings (still intermediate)
  }

  // Sun–Thu midday (10 AM – 3 PM) -> moderate
  if (hour >= 10 && hour < 15) {
    return 0.5;
  }

  // Sun–Wed evening (7 PM – 11 PM)
  return hour >= 22 ? 0.3 : 0.46;
}

/**
 * Deterministic smooth hash in [-1, 1] per segment + 10-minute bucket so
 * repeated GETs within the same window feel stable, while evolving smoothly
 * over time (and randomizing cleanly when simulate=true).
 */
function smoothSegmentNoise(
  segmentKey: string,
  bucketSeed: number,
  useLiveRandom: boolean
): number {
  if (useLiveRandom) {
    return (Math.random() * 2 - 1) * 0.11;
  }
  let hash = 2166136261 ^ bucketSeed;
  for (let i = 0; i < segmentKey.length; i++) {
    hash ^= segmentKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normalized = ((hash >>> 0) % 1000) / 1000; // [0..1)
  return (normalized * 2 - 1) * 0.11; // bounded ±0.11
}

export function scoreToTrafficMetrics(score: number): {
  congestionLevel: CongestionLevel;
  congestionScore: number;
  averageSpeedKmh: number;
  delayMinutes: number;
} {
  const clamped = Math.max(0.05, Math.min(0.98, Math.round(score * 100) / 100));

  if (clamped >= 0.68) {
    // HIGH congestion: 10–15 km/h, +10..18 min delay
    const ratio = (clamped - 0.68) / 0.3;
    return {
      congestionLevel: CongestionLevel.HIGH,
      congestionScore: clamped,
      averageSpeedKmh: Math.round((15 - ratio * 5) * 10) / 10,
      delayMinutes: Math.round(10 + ratio * 8),
    };
  }

  if (clamped >= 0.35) {
    // MODERATE congestion: 18–26 km/h, +4..9 min delay
    const ratio = (clamped - 0.35) / 0.33;
    return {
      congestionLevel: CongestionLevel.MODERATE,
      congestionScore: clamped,
      averageSpeedKmh: Math.round((26 - ratio * 8) * 10) / 10,
      delayMinutes: Math.round(4 + ratio * 5),
    };
  }

  // LOW congestion: 32–42 km/h, 0..2 min delay
  const ratio = clamped / 0.35;
  return {
    congestionLevel: CongestionLevel.LOW,
    congestionScore: clamped,
    averageSpeedKmh: Math.round((42 - ratio * 10) * 10) / 10,
    delayMinutes: Math.round(ratio * 2),
  };
}

export interface TrafficOverviewResponse {
  context: CairoTimeContext;
  summary: {
    total: number;
    high: number;
    moderate: number;
    low: number;
  };
  segments: Array<{
    id: string;
    transportType: TransportType;
    busRouteId: string | null;
    metroLineId: string | null;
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
    updatedAt: Date;
  }>;
}

function formatSegmentRouteMeta(seg: {
  transportType: TransportType;
  busRoute: { id: string; code: string; nameEn: string } | null;
  metroLine: { id: string; number: number; nameEn: string } | null;
}) {
  if (seg.transportType === 'METRO' && seg.metroLine) {
    return {
      busRouteCode: `M${seg.metroLine.number}`,
      busRouteName: seg.metroLine.nameEn,
    };
  }
  return {
    busRouteCode: seg.busRoute?.code ?? 'BRT',
    busRouteName: seg.busRoute?.nameEn ?? 'Ring Road BRT',
  };
}

export async function getTrafficOverview(options?: {
  busRouteId?: string;
  simulateDay?: number;
  simulateHour?: number;
  forceRandomTick?: boolean;
}): Promise<TrafficOverviewResponse> {
  const ctx = getCairoTimeContext(options?.simulateDay, options?.simulateHour);
  const baseScore = computeCairoBaseScore(ctx);
  const tenMinuteBucket = Math.floor(Date.now() / (10 * 60 * 1000));
  const isTimePreview =
    typeof options?.simulateDay === 'number' &&
    typeof options?.simulateHour === 'number';

  const dbSegments = await prisma.trafficSegment.findMany({
    where: options?.busRouteId ? { busRouteId: options.busRouteId } : undefined,
    orderBy: [{ transportType: 'asc' }, { segmentName: 'asc' }],
    include: {
      busRoute: { select: { id: true, code: true, nameEn: true } },
      metroLine: { select: { id: true, number: true, nameEn: true } },
    },
  });

  const computedSegments = dbSegments.map((seg) => {
    const noise = smoothSegmentNoise(
      seg.id,
      isTimePreview ? ctx.dayOfWeek * 100 + ctx.hour : tenMinuteBucket,
      Boolean(options?.forceRandomTick)
    );
    const metrics = scoreToTrafficMetrics(baseScore + seg.corridorWeight + noise);
    const routeMeta = formatSegmentRouteMeta(seg);

    return {
      id: seg.id,
      transportType: seg.transportType,
      busRouteId: seg.busRouteId,
      metroLineId: seg.metroLineId,
      busRouteCode: routeMeta.busRouteCode,
      busRouteName: routeMeta.busRouteName,
      segmentName: seg.segmentName,
      corridorWeight: seg.corridorWeight,
      ...metrics,
      startLat: seg.startLat,
      startLng: seg.startLng,
      endLat: seg.endLat,
      endLng: seg.endLng,
      updatedAt: new Date(),
    };
  });

  // Persist when running a live simulation tick (not a time-preview query)
  if (options?.forceRandomTick && !isTimePreview && computedSegments.length > 0) {
    await Promise.all(
      computedSegments.map((s) =>
        prisma.trafficSegment.update({
          where: { id: s.id },
          data: {
            congestionLevel: s.congestionLevel,
            congestionScore: s.congestionScore,
            averageSpeedKmh: s.averageSpeedKmh,
            delayMinutes: s.delayMinutes,
          },
        })
      )
    );
  }

  const summary = {
    total: computedSegments.length,
    high: computedSegments.filter((s) => s.congestionLevel === 'HIGH').length,
    moderate: computedSegments.filter((s) => s.congestionLevel === 'MODERATE')
      .length,
    low: computedSegments.filter((s) => s.congestionLevel === 'LOW').length,
  };

  return {
    context: ctx,
    summary,
    segments: computedSegments,
  };
}

export async function overrideTrafficSegment(
  segmentId: string,
  congestionLevel: CongestionLevel
) {
  const existing = await prisma.trafficSegment.findUnique({
    where: { id: segmentId },
    include: { busRoute: { select: { id: true, code: true, nameEn: true } } },
  });

  if (!existing) {
    throw new AppError('Traffic segment not found', 404);
  }

  const targetScore =
    congestionLevel === 'HIGH' ? 0.85 : congestionLevel === 'MODERATE' ? 0.5 : 0.2;
  const metrics = scoreToTrafficMetrics(targetScore);

  const updated = await prisma.trafficSegment.update({
    where: { id: segmentId },
    data: {
      congestionLevel: metrics.congestionLevel,
      congestionScore: metrics.congestionScore,
      averageSpeedKmh: metrics.averageSpeedKmh,
      delayMinutes: metrics.delayMinutes,
    },
    include: {
      busRoute: { select: { id: true, code: true, nameEn: true } },
      metroLine: { select: { id: true, number: true, nameEn: true } },
    },
  });

  const routeMeta = formatSegmentRouteMeta(updated);

  return {
    id: updated.id,
    transportType: updated.transportType,
    busRouteId: updated.busRouteId,
    metroLineId: updated.metroLineId,
    busRouteCode: routeMeta.busRouteCode,
    busRouteName: routeMeta.busRouteName,
    segmentName: updated.segmentName,
    corridorWeight: updated.corridorWeight,
    congestionLevel: updated.congestionLevel,
    congestionScore: updated.congestionScore,
    averageSpeedKmh: updated.averageSpeedKmh,
    delayMinutes: updated.delayMinutes,
    startLat: updated.startLat,
    startLng: updated.startLng,
    endLat: updated.endLat,
    endLng: updated.endLng,
    updatedAt: updated.updatedAt,
  };
}
