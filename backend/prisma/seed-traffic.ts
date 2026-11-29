// ---------------------------------------------------------------
// Smart Transportation — Cairo Traffic Corridors Seed Script (O10)
// ---------------------------------------------------------------
// Seeds 10 realistic Cairo bus traffic segments across BUS-101..BUS-105
// with corridor congestion weights and real GPS endpoints.
// Idempotent via upsert on (busRouteId, segmentName).
// ---------------------------------------------------------------

import { CongestionLevel, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface TrafficSeedSpec {
  busRouteCode: string;
  segmentName: string;
  corridorWeight: number; // -0.10 (lighter) .. +0.12 (heavy bottleneck)
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
}

const CAIRO_CORRIDORS: TrafficSeedSpec[] = [
  // BUS-101: Tahrir - Nasr City - New Cairo
  {
    busRouteCode: 'BUS-101',
    segmentName: 'Tahrir Square — Ramses — Abbassiya',
    corridorWeight: 0.11, // Heavy downtown bottleneck
    startLat: 30.0444,
    startLng: 31.2357,
    endLat: 30.0682,
    endLng: 31.2829,
  },
  {
    busRouteCode: 'BUS-101',
    segmentName: 'Nasr City (Abbas El-Akkad) — New Cairo AUC',
    corridorWeight: 0.04,
    startLat: 30.057,
    startLng: 31.3415,
    endLat: 30.0195,
    endLng: 31.499,
  },
  // BUS-102: Giza Square - Dokki - Heliopolis
  {
    busRouteCode: 'BUS-102',
    segmentName: 'Giza Square — Cairo University — Dokki',
    corridorWeight: 0.1, // University & Giza commute hotspot
    startLat: 30.0106,
    startLng: 31.2069,
    endLat: 30.0384,
    endLng: 31.2119,
  },
  {
    busRouteCode: 'BUS-102',
    segmentName: 'Ramses — Roxy — Triumph Heliopolis',
    corridorWeight: 0.06,
    startLat: 30.0614,
    startLng: 31.2464,
    endLat: 30.0965,
    endLng: 31.338,
  },
  // BUS-103: Maadi Grand Mall - Sayeda Zeinab - Ramses
  {
    busRouteCode: 'BUS-103',
    segmentName: 'Degla Maadi — Dar El-Salam Corniche',
    corridorWeight: 0.02,
    startLat: 29.962,
    startLng: 31.279,
    endLat: 29.987,
    endLng: 31.242,
  },
  {
    busRouteCode: 'BUS-103',
    segmentName: 'Sayeda Zeinab — Tahrir — Ramses',
    corridorWeight: 0.09,
    startLat: 30.0298,
    startLng: 31.236,
    endLat: 30.062,
    endLng: 31.247,
  },
  // BUS-104: Shubra - Zamalek - Mohandessin
  {
    busRouteCode: 'BUS-104',
    segmentName: 'Shubra El-Kheima — Rod El-Farag — Kit Kat',
    corridorWeight: 0.05,
    startLat: 30.1226,
    startLng: 31.2444,
    endLat: 30.0635,
    endLng: 31.2132,
  },
  {
    busRouteCode: 'BUS-104',
    segmentName: '26th July Corridor (Zamalek — Mohandessin)',
    corridorWeight: 0.12, // Famous 26th July / Lebanon Sq bottleneck
    startLat: 30.06,
    startLng: 31.22,
    endLat: 30.048,
    endLng: 31.201,
  },
  // BUS-105: Ring Road Express (Helwan - Maadi - 5th Settlement)
  {
    busRouteCode: 'BUS-105',
    segmentName: 'Helwan — Autostrad — Carrefour Maadi',
    corridorWeight: -0.02,
    startLat: 29.849,
    startLng: 31.334,
    endLat: 29.985,
    endLng: 31.305,
  },
  {
    busRouteCode: 'BUS-105',
    segmentName: 'Ring Road Maadi — Katameya — 90th Street',
    corridorWeight: 0.08, // Ring Road peak congestion
    startLat: 29.998,
    startLng: 31.325,
    endLat: 30.025,
    endLng: 31.485,
  },
];

async function main(): Promise<void> {
  let count = 0;

  for (const item of CAIRO_CORRIDORS) {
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
        averageSpeedKmh: 22,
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

  console.log(`✅  Seeded ${count} Cairo traffic segments.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
