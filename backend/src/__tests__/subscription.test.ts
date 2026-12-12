import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  'postgresql://user:pass@localhost/test?pgbouncer=true&sslmode=require';
process.env.DIRECT_URL = 'postgresql://user:pass@localhost/test?sslmode=require';
process.env.JWT_SECRET = 'test-secret-key-for-testing-at-least-32-chars';
process.env.FRONTEND_URL = 'http://localhost:8081';

import {
  Role,
  SubscriptionAudience,
  SubscriptionPeriod,
  SubscriptionStatus,
  TransportType,
  ValidationResult,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import { signToken } from '../utils/jwt';
import { createSignedSubscriptionQrPayload } from '../utils/qr';
import * as stripeService from '../services/stripe.service';
import { app } from '../app';

const passengerUser = {
  id: '11111111-1111-4111-8111-111111111111',
  fullName: 'Omar Rider',
  email: 'omar@smarttransit.eg',
  passwordHash: 'hashed',
  role: Role.PASSENGER,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const adminUser = {
  id: '22222222-2222-4222-8222-222222222222',
  fullName: 'Admin User',
  email: 'admin@smarttransit.eg',
  passwordHash: 'hashed',
  role: Role.ADMIN,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const metroStaffUser = {
  id: '33333333-3333-4333-8333-333333333333',
  fullName: 'Metro Gate Staff',
  email: 'metro.staff@smarttransit.eg',
  passwordHash: 'hashed',
  role: Role.METRO_STAFF,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const brtStaffUser = {
  id: '44444444-4444-4444-8444-444444444444',
  fullName: 'BRT Gate Staff',
  email: 'brt.staff@smarttransit.eg',
  passwordHash: 'hashed',
  role: Role.BRT_STAFF,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const samplePlan = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  code: 'METRO_PUB_M_Z1',
  transportType: TransportType.METRO,
  audience: SubscriptionAudience.PUBLIC,
  period: SubscriptionPeriod.MONTHLY,
  nameEn: 'Metro Monthly · 1 Zone',
  nameAr: 'اشتراك مترو شهري · منطقة واحدة',
  zoneLabelEn: '1 Zone (Up to 9 stations)',
  zoneLabelAr: 'منطقة واحدة (حتى 9 محطات)',
  descriptionEn: 'Official NAT monthly pass.',
  descriptionAr: 'اشتراك شهري رسمي.',
  maxZones: 1,
  tripsLimit: 60,
  durationDays: 30,
  price: 390,
  currency: 'EGP',
  isActive: true,
  sortOrder: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('Egyptian Metro & BRT Subscriptions (/api/subscriptions)', () => {
  const passengerToken = signToken(passengerUser.id);
  const adminToken = signToken(adminUser.id);
  const metroStaffToken = signToken(metroStaffUser.id);
  const brtStaffToken = signToken(brtStaffUser.id);

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('lists active subscription plans for authenticated users', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(passengerUser);
    vi.spyOn(prisma.subscriptionPlan, 'findMany').mockResolvedValue([samplePlan]);

    const res = await request(app)
      .get('/api/subscriptions/plans')
      .set('Authorization', `Bearer ${passengerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].code).toBe('METRO_PUB_M_Z1');
    expect(res.body.data[0].price).toBe(390);
  });

  it('creates a pending subscription and activates it on Stripe confirmation', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(passengerUser);
    vi.spyOn(prisma.subscriptionPlan, 'findUnique').mockResolvedValue(samplePlan);
    vi.spyOn(stripeService, 'createTestPaymentIntent').mockResolvedValue({
      paymentIntentId: 'pi_test_sub_123',
      clientSecret: 'pi_test_sub_123_secret',
      mode: 'stripe_test_simulator',
    });
    vi.spyOn(stripeService, 'confirmTestPaymentIntent').mockResolvedValue({
      paymentIntentId: 'pi_test_sub_123',
      outcome: 'SUCCEEDED',
      mode: 'stripe_test_simulator',
    });

    const subId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const passCode = 'SUB-1234ABCD';
    const qrPayload = createSignedSubscriptionQrPayload(passCode, subId);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const pendingSub: any = {
      id: subId,
      userId: passengerUser.id,
      planId: samplePlan.id,
      passCode,
      qrPayload,
      status: SubscriptionStatus.PENDING,
      tripsLimit: 60,
      tripsUsed: 0,
      amountPaid: 390,
      currency: 'EGP',
      stripePaymentIntentId: 'pi_test_sub_123',
      startsAt: now,
      expiresAt,
      createdAt: now,
      updatedAt: now,
      plan: samplePlan,
    };

    vi.spyOn(prisma.userSubscription, 'create').mockResolvedValue(pendingSub);

    const createRes = await request(app)
      .post('/api/subscriptions')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ planId: samplePlan.id });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.subscription.status).toBe('PENDING');

    vi.spyOn(prisma.userSubscription, 'findUnique').mockResolvedValue(pendingSub);
    vi.spyOn(prisma.userSubscription, 'update').mockResolvedValue({
      ...pendingSub,
      status: SubscriptionStatus.ACTIVE,
    });

    const confirmRes = await request(app)
      .post(`/api/subscriptions/${subId}/confirm-payment`)
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ outcome: 'SUCCEEDED', paymentMethodToken: 'pm_card_visa' });

    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.status).toBe('ACTIVE');
    expect(confirmRes.body.data.qrImageDataUrl).toContain('data:image/png');
  });

  it('forbids PASSENGER from editing plans and allows ADMIN', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(passengerUser);
    const forbidden = await request(app)
      .patch(`/api/subscriptions/plans/${samplePlan.id}`)
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ price: 410 });
    expect(forbidden.status).toBe(403);

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(adminUser);
    vi.spyOn(prisma.subscriptionPlan, 'findUnique').mockResolvedValue(samplePlan);
    vi.spyOn(prisma.subscriptionPlan, 'update').mockResolvedValue({
      ...samplePlan,
      price: 410,
    });

    const ok = await request(app)
      .patch(`/api/subscriptions/plans/${samplePlan.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ price: 410 });

    expect(ok.status).toBe(200);
    expect(ok.body.data.price).toBe(410);
  });

  it('validates Metro subscription QR for METRO_STAFF and blocks BRT_STAFF', async () => {
    const subId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const passCode = 'SUB-9988AABB';
    const qrPayload = createSignedSubscriptionQrPayload(passCode, subId);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 20 * 24 * 60 * 60 * 1000);

    const activeSub: any = {
      id: subId,
      userId: passengerUser.id,
      planId: samplePlan.id,
      passCode,
      qrPayload,
      status: SubscriptionStatus.ACTIVE,
      tripsLimit: 60,
      tripsUsed: 5,
      amountPaid: 390,
      currency: 'EGP',
      startsAt: now,
      expiresAt,
      plan: samplePlan,
      user: passengerUser,
    };

    // 1. BRT Staff scanning a Metro subscription -> WRONG_TRANSPORT_MODE
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(brtStaffUser);
    vi.spyOn(prisma.userSubscription, 'findUnique').mockResolvedValue(activeSub);
    vi.spyOn(prisma.ticketValidation, 'create').mockResolvedValue({
      id: 'val-1',
      ticketId: null,
      employeeId: brtStaffUser.id,
      scannedCode: qrPayload,
      result: ValidationResult.WRONG_TRANSPORT_MODE,
      stationName: null,
      notes: 'mismatch',
      validatedAt: now,
    });

    const mismatchRes = await request(app)
      .post('/api/tickets/validate')
      .set('Authorization', `Bearer ${brtStaffToken}`)
      .send({ qrPayload });

    expect(mismatchRes.status).toBe(200);
    expect(mismatchRes.body.data.valid).toBe(false);
    expect(mismatchRes.body.data.result).toBe('WRONG_TRANSPORT_MODE');

    // 2. Metro Staff Scan 1 (Entry) -> CHECK_IN (does not deduct trip yet)
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(metroStaffUser);
    vi.spyOn(prisma.userSubscription, 'findUnique').mockResolvedValue({
      ...activeSub,
      isCheckedIn: false,
    });
    vi.spyOn(prisma.userSubscription, 'update').mockResolvedValue({
      ...activeSub,
      isCheckedIn: true,
      lastCheckedInAt: now,
    });
    vi.spyOn(prisma.ticketValidation, 'create').mockResolvedValue({
      id: 'val-2',
      ticketId: null,
      employeeId: metroStaffUser.id,
      scannedCode: qrPayload,
      result: ValidationResult.CHECK_IN,
      stationName: null,
      notes: 'check-in',
      validatedAt: now,
    });

    const checkInRes = await request(app)
      .post('/api/tickets/validate')
      .set('Authorization', `Bearer ${metroStaffToken}`)
      .send({ qrPayload });

    expect(checkInRes.status).toBe(200);
    expect(checkInRes.body.data.valid).toBe(true);
    expect(checkInRes.body.data.result).toBe('CHECK_IN');
    expect(checkInRes.body.data.message).toContain('55 of 60');

    // 3. Metro Staff Scan 2 (Exit) -> CHECK_OUT & deducts 1 trip
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(metroStaffUser);
    vi.spyOn(prisma.userSubscription, 'findUnique').mockResolvedValue({
      ...activeSub,
      isCheckedIn: true,
      lastCheckedInAt: now,
    });
    vi.spyOn(prisma.userSubscription, 'update').mockResolvedValue({
      ...activeSub,
      isCheckedIn: false,
      tripsUsed: 6,
    });
    vi.spyOn(prisma.ticketValidation, 'create').mockResolvedValue({
      id: 'val-3',
      ticketId: null,
      employeeId: metroStaffUser.id,
      scannedCode: qrPayload,
      result: ValidationResult.CHECK_OUT,
      stationName: null,
      notes: 'check-out',
      validatedAt: now,
    });

    const checkOutRes = await request(app)
      .post('/api/tickets/validate')
      .set('Authorization', `Bearer ${metroStaffToken}`)
      .send({ qrPayload });

    expect(checkOutRes.status).toBe(200);
    expect(checkOutRes.body.data.valid).toBe(true);
    expect(checkOutRes.body.data.result).toBe('CHECK_OUT');
    expect(checkOutRes.body.data.message).toContain('54 of 60');
  });
});
