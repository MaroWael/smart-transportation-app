// ---------------------------------------------------------------
// Smart Transportation — Admin Control API Tests (O12)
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
import { Role } from '@prisma/client';

const ADMIN_ID = '11111111-1111-1111-1111-111111111111';
const PASSENGER_ID = '22222222-2222-2222-2222-222222222222';
const FARE_ID = '33333333-3333-3333-3333-333333333333';

const mockAdmin = {
  id: ADMIN_ID,
  fullName: 'System Admin',
  email: 'admin@smarttransit.eg',
  passwordHash: 'hashed',
  role: 'ADMIN' as Role,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockPassenger = {
  id: PASSENGER_ID,
  fullName: 'Passenger One',
  email: 'p1@example.com',
  passwordHash: 'hashed',
  role: 'PASSENGER' as Role,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const adminAuth = `Bearer ${signToken(ADMIN_ID)}`;
const passengerAuth = `Bearer ${signToken(PASSENGER_ID)}`;

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('Admin Control Panel API (/api/admin)', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await supertest(app).get('/api/admin/stats');
    expect(res.status).toBe(401);
  });

  it('returns 403 when a PASSENGER accesses /api/admin/stats', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockPassenger);
    const res = await supertest(app)
      .get('/api/admin/stats')
      .set('Authorization', passengerAuth);
    expect(res.status).toBe(403);
  });

  it('returns system stats for ADMIN', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockAdmin);
    vi.spyOn(prisma.user, 'count').mockResolvedValue(10);
    vi.spyOn(prisma.booking, 'count').mockResolvedValue(25);
    vi.spyOn(prisma.booking, 'aggregate').mockResolvedValue({
      _sum: { totalAmount: 340 },
    } as any);
    vi.spyOn(prisma.ticketValidation, 'count').mockResolvedValue(18);
    vi.spyOn(prisma.fareRule, 'count').mockResolvedValue(7);
    vi.spyOn(prisma.trafficSegment, 'count').mockResolvedValue(6);
    vi.spyOn(prisma.userSubscription, 'count').mockResolvedValue(3);
    vi.spyOn(prisma.subscriptionPlan, 'count').mockResolvedValue(17);
    vi.spyOn(prisma.userSubscription, 'aggregate').mockResolvedValue({
      _sum: { amountPaid: 0 },
    } as any);

    const res = await supertest(app)
      .get('/api/admin/stats')
      .set('Authorization', adminAuth);

    expect(res.status).toBe(200);
    expect(res.body.data.users.total).toBe(10);
    expect(res.body.data.bookings.total).toBe(25);
    expect(res.body.data.revenue.totalEgp).toBe(340);
    expect(res.body.data.activeFareRules).toBe(7);
  });

  it('prevents an ADMIN from demoting themselves (400)', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockAdmin);

    const res = await supertest(app)
      .patch(`/api/admin/users/${ADMIN_ID}/role`)
      .set('Authorization', adminAuth)
      .send({ role: 'PASSENGER' });

    expect(res.status).toBe(400);
  });

  it('promotes a PASSENGER to STATION_EMPLOYEE', async () => {
    vi.spyOn(prisma.user, 'findUnique')
      .mockResolvedValueOnce(mockAdmin)
      .mockResolvedValueOnce({ id: PASSENGER_ID } as any);
    vi.spyOn(prisma.user, 'update').mockResolvedValue({
      ...mockPassenger,
      role: 'STATION_EMPLOYEE',
    } as any);

    const res = await supertest(app)
      .patch(`/api/admin/users/${PASSENGER_ID}/role`)
      .set('Authorization', adminAuth)
      .send({ role: 'STATION_EMPLOYEE' });

    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe('STATION_EMPLOYEE');
  });

  it('updates a fare rule price', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockAdmin);
    vi.spyOn(prisma.fareRule, 'findUnique').mockResolvedValue({
      id: FARE_ID,
      transportType: 'BUS',
      minStops: 1,
      maxStops: 4,
      price: 5,
      currency: 'EGP',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    vi.spyOn(prisma.fareRule, 'update').mockResolvedValue({
      id: FARE_ID,
      transportType: 'BUS',
      minStops: 1,
      maxStops: 4,
      price: 7,
      currency: 'EGP',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const res = await supertest(app)
      .patch(`/api/admin/fare-rules/${FARE_ID}`)
      .set('Authorization', adminAuth)
      .send({ price: 7 });

    expect(res.status).toBe(200);
    expect(res.body.data.price).toBe(7);
  });

  it('prevents an ADMIN from blocking their own account (400)', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockAdmin);

    const res = await supertest(app)
      .patch(`/api/admin/users/${ADMIN_ID}/status`)
      .set('Authorization', adminAuth)
      .send({ isActive: false });

    expect(res.status).toBe(400);
  });

  it('blocks (soft-disables) a user account', async () => {
    vi.spyOn(prisma.user, 'findUnique')
      .mockResolvedValueOnce(mockAdmin)
      .mockResolvedValueOnce({ id: PASSENGER_ID } as any);
    vi.spyOn(prisma.user, 'update').mockResolvedValue({
      ...mockPassenger,
      isActive: false,
    } as any);

    const res = await supertest(app)
      .patch(`/api/admin/users/${PASSENGER_ID}/status`)
      .set('Authorization', adminAuth)
      .send({ isActive: false });

    expect(res.status).toBe(200);
    expect(res.body.data.isActive).toBe(false);
  });

  it('revokes an ACTIVE ticket', async () => {
    const TICKET_ID = '44444444-4444-4444-4444-444444444444';
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockAdmin);
    vi.spyOn(prisma.ticket, 'findUnique').mockResolvedValue({
      id: TICKET_ID,
      ticketCode: 'ST-REVOKE01',
      status: 'ACTIVE',
    } as any);
    vi.spyOn(prisma.ticket, 'update').mockResolvedValue({
      id: TICKET_ID,
      ticketCode: 'ST-REVOKE01',
      status: 'REVOKED',
      issuedAt: new Date(),
      expiresAt: new Date(),
      checkedInAt: null,
      usedAt: null,
    } as any);

    const res = await supertest(app)
      .patch(`/api/admin/tickets/${TICKET_ID}/revoke`)
      .set('Authorization', adminAuth);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('REVOKED');
  });
});
