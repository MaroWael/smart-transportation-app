// ---------------------------------------------------------------
// Smart Transportation — Cairo Metro & Ring Road BRT Traffic Seed (O10)
// ---------------------------------------------------------------
// Seeds 12 realistic Cairo traffic corridors:
//   - 6 Egyptian Ring Road BRT corridors (BRT-1 & BRT-2)
//   - 6 Cairo Metro corridors across Lines 1, 2 & 3 (Attaba, Sadat,
//     Al-Shohadaa, Giza/Cairo Univ, Maadi, Heliopolis/Adly Mansour)
// ---------------------------------------------------------------

import { CongestionLevel, PrismaClient, TransportType } from '@prisma/client';

const prisma = new PrismaClient();

interface BrtTrafficSeedSpec {
  busRouteCode: string;
  segmentName: string;
  corridorWeight: number;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
}

interface MetroTrafficSeedSpec {
  metroLineNumber: number;
  segmentName: string;
  corridorWeight: number;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
}

const BRT_CORRIDORS: BrtTrafficSeedSpec[] = [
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

const METRO_CORRIDORS: MetroTrafficSeedSpec[] = [
  // ---- LINE 1 (Helwan <-> New El-Marg) ----
  {
    metroLineNumber: 1,
    segmentName: 'New El-Marg — El-Marg — Ain Shams — El-Matareya',
    corridorWeight: 0.14,
    startLat: 30.1636,
    startLng: 31.3383,
    endLat: 30.1213,
    endLng: 31.3137,
  },
  {
    metroLineNumber: 1,
    segmentName: 'Saray El-Qobba — Demerdash — Ghamra',
    corridorWeight: 0.13,
    startLat: 30.0981,
    startLng: 31.3046,
    endLat: 30.0689,
    endLng: 31.2646,
  },
  {
    metroLineNumber: 1,
    segmentName: 'Sadat — Nasser — Orabi Central',
    corridorWeight: 0.2,
    startLat: 30.0444,
    startLng: 31.2356,
    endLat: 30.0574,
    endLng: 31.2424,
  },
  {
    metroLineNumber: 1,
    segmentName: 'Maadi — Dar El-Salam — Mar Girgis',
    corridorWeight: 0.09,
    startLat: 29.9603,
    startLng: 31.2576,
    endLat: 30.0061,
    endLng: 31.2296,
  },
  {
    metroLineNumber: 1,
    segmentName: 'Helwan — Tora El-Balad — Maadi',
    corridorWeight: 0.07,
    startLat: 29.8489,
    startLng: 31.3342,
    endLat: 29.9603,
    endLng: 31.2576,
  },

  // ---- LINE 2 (Shubra El-Kheima <-> El-Moneib) ----
  {
    metroLineNumber: 2,
    segmentName: 'Shubra El-Kheima — Mezallat — Rod El-Farag',
    corridorWeight: 0.15,
    startLat: 30.1225,
    startLng: 31.2446,
    endLat: 30.0806,
    endLng: 31.2454,
  },
  {
    metroLineNumber: 2,
    segmentName: 'Attaba — Al-Shohadaa — Ramses Hub',
    corridorWeight: 0.28,
    startLat: 30.0524,
    startLng: 31.2468,
    endLat: 30.062,
    endLng: 31.2461,
  },
  {
    metroLineNumber: 2,
    segmentName: 'Giza — Cairo University — Dokki — El-Moneib',
    corridorWeight: 0.16,
    startLat: 29.9813,
    startLng: 31.2119,
    endLat: 30.0385,
    endLng: 31.2121,
  },

  // ---- LINE 3 (Adly Mansour <-> Kit Kat -> Rod El-Farag / Cairo Univ) ----
  {
    metroLineNumber: 3,
    segmentName: 'Abbassia — Heliopolis — Adly Mansour',
    corridorWeight: 0.04,
    startLat: 30.072,
    startLng: 31.2834,
    endLat: 30.1472,
    endLng: 31.4206,
  },
  {
    metroLineNumber: 3,
    segmentName: 'Attaba — Gamal Abdel Nasser — Kit Kat',
    corridorWeight: 0.24,
    startLat: 30.0524,
    startLng: 31.2468,
    endLat: 30.0666,
    endLng: 31.2131,
  },
  {
    metroLineNumber: 3,
    segmentName: 'Kit Kat — Imbaba — Rod El-Farag Corridor',
    corridorWeight: 0.11,
    startLat: 30.0666,
    startLng: 31.2131,
    endLat: 30.1019,
    endLng: 31.1843,
  },
  {
    metroLineNumber: 3,
    segmentName: 'Kit Kat — Mohandessin — Cairo University',
    corridorWeight: 0.12,
    startLat: 30.0666,
    startLng: 31.2131,
    endLat: 30.026,
    endLng: 31.2011,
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

  let brtCount = 0;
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
        transportType_segmentName: {
          transportType: TransportType.BUS,
          segmentName: item.segmentName,
        },
      },
      create: {
        transportType: TransportType.BUS,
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
        busRouteId: route.id,
        corridorWeight: item.corridorWeight,
        startLat: item.startLat,
        startLng: item.startLng,
        endLat: item.endLat,
        endLng: item.endLng,
      },
    });
    brtCount++;
  }

  // Clean up any renamed/retired Metro corridors before upserting the full 12-corridor set
  await prisma.trafficSegment.deleteMany({
    where: {
      transportType: TransportType.METRO,
      segmentName: { notIn: METRO_CORRIDORS.map((m) => m.segmentName) },
    },
  });

  let metroCount = 0;
  for (const item of METRO_CORRIDORS) {
    const line = await prisma.metroLine.findUnique({
      where: { number: item.metroLineNumber },
    });

    if (!line) {
      console.warn(`⚠️  MetroLine ${item.metroLineNumber} not found, skipping.`);
      continue;
    }

    await prisma.trafficSegment.upsert({
      where: {
        transportType_segmentName: {
          transportType: TransportType.METRO,
          segmentName: item.segmentName,
        },
      },
      create: {
        transportType: TransportType.METRO,
        metroLineId: line.id,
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
        metroLineId: line.id,
        corridorWeight: item.corridorWeight,
        startLat: item.startLat,
        startLng: item.startLng,
        endLat: item.endLat,
        endLng: item.endLng,
      },
    });
    metroCount++;
  }

  console.log(
    `✅  Seeded ${brtCount} Ring Road BRT + ${metroCount} Cairo Metro traffic corridors (${brtCount + metroCount} total).`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
