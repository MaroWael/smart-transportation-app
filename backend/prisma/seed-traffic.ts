// ---------------------------------------------------------------
// Smart Transportation — Cairo Ring Road BRT Traffic Seed (O10)
// ---------------------------------------------------------------
// Seeds 6 realistic Cairo Ring Road BRT traffic segments across
// BRT-1 (Phase 1) and BRT-2 (Phase 2), replacing legacy BUS-* segments.
// ---------------------------------------------------------------

import { CongestionLevel, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface TrafficSeedSpec {
  busRouteCode: string;
  segmentName: string;
  corridorWeight: number;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
}

const BRT_CORRIDORS: TrafficSeedSpec[] = [
  // BRT-1: Alexandria Agricultural Road -> Police Academy
  {
    busRouteCode: 'BRT-1',
    segmentName: 'Alexandria Agric. Rd — Shubra — Mostorod',
    corridorWeight: 0.1,
    startLat: 30.1408,
    startLng: 31.2398,
    endLat: 30.1458,
    endLng: 31.3105,
  },
  {
    busRouteCode: 'BRT-1',
    segmentName: 'El-Khosous — El-Marg — El-Salam',
    corridorWeight: 0.12,
    startLat: 30.1505,
    startLng: 31.326,
    endLat: 30.149,
    endLng: 31.4105,
  },
  {
    busRouteCode: 'BRT-1',
    segmentName: 'Adly Mansour — Suez Road — Police Academy',
    corridorWeight: 0.05,
    startLat: 30.1472,
    startLng: 31.4206,
    endLat: 30.0435,
    endLng: 31.419,
  },
  // BRT-2: Police Academy -> Maadi -> Moneib -> Grand Egyptian Museum
  {
    busRouteCode: 'BRT-2',
    segmentName: 'Police Academy — 90th Street — Katameya',
    corridorWeight: 0.06,
    startLat: 30.0435,
    startLng: 31.419,
    endLat: 29.9975,
    endLng: 31.383,
  },
  {
    busRouteCode: 'BRT-2',
    segmentName: 'Carrefour Maadi — Autostrad — El-Moneib',
    corridorWeight: 0.11,
    startLat: 29.983,
    startLng: 31.317,
    endLat: 29.9813,
    endLng: 31.2053,
  },
  {
    busRouteCode: 'BRT-2',
    segmentName: 'El-Mariouteya — El-Haram — Grand Egyptian Museum',
    corridorWeight: 0.08,
    startLat: 29.9885,
    startLng: 31.164,
    endLat: 29.9942,
    endLng: 31.1194,
  },
];

async function main(): Promise<void> {
  // Remove legacy BUS-* traffic segments & unused legacy BUS-* routes
  const legacyRoutes = await prisma.busRoute.findMany({
    where: { code: { startsWith: 'BUS-' } },
    include: { _count: { select: { bookings: true } } },
  });

  for (const legacy of legacyRoutes) {
    await prisma.trafficSegment.deleteMany({ where: { busRouteId: legacy.id } });
    if (legacy._count.bookings === 0) {
      await prisma.busRoute.delete({ where: { id: legacy.id } });
    }
  }

  let count = 0;
  for (const item of BRT_CORRIDORS) {
    const route = await prisma.busRoute.findUnique({
      where: { code: item.busRouteCode },
    });

    if (!route) {
      console.warn(`⚠️  BusRoute ${item.busRouteCode} not found, skipping.`);
      continue;
    }

    await prisma.trafficSegment.upsert({
      where: {
        busRouteId_segmentName: {
          busRouteId: route.id,
          segmentName: item.segmentName,
        },
      },
      create: {
        busRouteId: route.id,
        segmentName: item.segmentName,
        corridorWeight: item.corridorWeight,
        congestionLevel: CongestionLevel.MODERATE,
        congestionScore: 0.5,
        averageSpeedKmh: 24,
        delayMinutes: 5,
        startLat: item.startLat,
        startLng: item.startLng,
        endLat: item.endLat,
        endLng: item.endLng,
      },
      update: {
        corridorWeight: item.corridorWeight,
        startLat: item.startLat,
        startLng: item.startLng,
        endLat: item.endLat,
        endLng: item.endLng,
      },
    });
    count++;
  }

  console.log(`✅  Seeded ${count} Egyptian Ring Road BRT traffic segments.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
