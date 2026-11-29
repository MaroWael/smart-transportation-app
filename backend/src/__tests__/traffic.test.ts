// ---------------------------------------------------------------
// Smart Transportation — Cairo Traffic Simulation Tests (O10)
// ---------------------------------------------------------------

import { describe, it, expect, beforeEach, vi } from 'vitest';
import supertest from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://user:pass@localhost/test?pgbouncer=true&sslmode=require';
process.env.DIRECT_URL = 'postgresql://user:pass@localhost/test?sslmode=require';
process.env.JWT_SECRET = 'test-secret-key-for-testing-at-least-32-chars';
process.env.FRONTEND_URL = 'http://localhost:8081';

import { prisma } from '../config/prisma';
import { signToken } from '../utils/jwt';
import { app } from '../app';
import {
  computeCairoBaseScore,
  getCairoTimeContext,
} from '../services/traffic.service';
import { Role } from '@prisma/client';

const USER_ID = '11111111-1111-1111-1111-111111111111';
const mockPassenger = {
  id: USER_ID,
  fullName: 'Cairo Commuter',
  email: 'commuter@example.com',
  passwordHash: 'hashed',
  role: 'PASSENGER' as Role,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const authHeader = `Bearer ${signToken(USER_ID)}`;

const mockSegments = [
  {
    id: 'seg-1',
    busRouteId: 'bus-1',
    segmentName: 'Tahrir Square — Ramses — Abbassiya',
    corridorWeight: 0.11,
    congestionLevel: 'MODERATE',
    congestionScore: 0.5,
    averageSpeedKmh: 22,
    delayMinutes: 5,
    startLat: 30.0444,
    startLng: 31.2357,
    endLat: 30.0682,
    endLng: 31.2829,
    updatedAt: new Date(),
    busRoute: { id: 'bus-1', code: 'BUS-101', nameEn: 'Tahrir - Nasr City - New Cairo' },
  },
  {
    id: 'seg-2',
    busRouteId: 'bus-2',
    segmentName: 'Giza Square — Cairo University — Dokki',
    corridorWeight: 0.08,
    congestionLevel: 'MODERATE',
    congestionScore: 0.5,
    averageSpeedKmh: 22,
    delayMinutes: 5,
    startLat: 30.0106,
    startLng: 31.2069,
    endLat: 30.0384,
    endLng: 31.2119,
    updatedAt: new Date(),
    busRoute: { id: 'bus-2', code: 'BUS-102', nameEn: 'Giza Square - Dokki - Heliopolis' },
  },
];

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockPassenger);
});

describe('Cairo Traffic Congestion Simulation (/api/traffic)', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await supertest(app).get('/api/traffic');
    expect(res.status).toBe(401);
  });

  it('models Sun–Thu 6–9 AM and 3–6 PM as HIGH rush hour, Fri/Sat as intermediate MODERATE, and 2 AM as LOW', () => {
    const sunMorning = getCairoTimeContext(0, 8); // Sunday 8 AM
    const wedAfternoon = getCairoTimeContext(3, 16); // Wednesday 4 PM
    const friDay = getCairoTimeContext(5, 14); // Friday 2 PM
    const satEvening = getCairoTimeContext(6, 17); // Saturday 5 PM
    const lateNight = getCairoTimeContext(1, 2); // Monday 2 AM

    expect(sunMorning.isRushHour).toBe(true);
    expect(computeCairoBaseScore(sunMorning)).toBeGreaterThanOrEqual(0.75);

    expect(wedAfternoon.isRushHour).toBe(true);
    expect(computeCairoBaseScore(wedAfternoon)).toBeGreaterThanOrEqual(0.75);

    expect(friDay.isWeekendOrHoliday).toBe(true);
    expect(computeCairoBaseScore(friDay)).toBeGreaterThanOrEqual(0.35);
    expect(computeCairoBaseScore(friDay)).toBeLessThan(0.65);

    expect(satEvening.isWeekendOrHoliday).toBe(true);
    expect(computeCairoBaseScore(satEvening)).toBeGreaterThanOrEqual(0.35);
    expect(computeCairoBaseScore(satEvening)).toBeLessThan(0.65);

    expect(computeCairoBaseScore(lateNight)).toBeLessThan(0.3);
  });

  it('returns HIGH congestion on GET /api/traffic?simulateDay=0&simulateHour=8 (Sun 8 AM rush)', async () => {
    vi.spyOn(prisma.trafficSegment, 'findMany').mockResolvedValue(mockSegments as any);

    const res = await supertest(app)
      .get('/api/traffic?simulateDay=0&simulateHour=8')
      .set('Authorization', authHeader);

    expect(res.status).toBe(200);
    expect(res.body.data.context.isRushHour).toBe(true);
    expect(res.body.data.summary.high).toBe(2);
    expect(res.body.data.segments[0].congestionLevel).toBe('HIGH');
  });

  it('returns MODERATE intermediate congestion on GET /api/traffic?simulateDay=5&simulateHour=14 (Friday holiday)', async () => {
    vi.spyOn(prisma.trafficSegment, 'findMany').mockResolvedValue(mockSegments as any);

    const res = await supertest(app)
      .get('/api/traffic?simulateDay=5&simulateHour=14')
      .set('Authorization', authHeader);

    expect(res.status).toBe(200);
    expect(res.body.data.context.isWeekendOrHoliday).toBe(true);
    expect(res.body.data.segments.every((s: any) => s.congestionLevel === 'MODERATE' || s.congestionLevel === 'HIGH')).toBe(true);
  });

  it('returns 403 when a PASSENGER attempts to manually override traffic (Admin only)', async () => {
    const res = await supertest(app)
      .patch('/api/traffic/seg-1')
      .set('Authorization', authHeader)
      .send({ congestionLevel: 'HIGH' });

    expect(res.status).toBe(403);
  });
});
