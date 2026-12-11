// ---------------------------------------------------------------
// Smart Transportation — Transit Rules & Admin CRUD Tests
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
import { Role, RuleCategory } from '@prisma/client';

const ADMIN_ID = '11111111-1111-1111-1111-111111111111';
const PASSENGER_ID = '22222222-2222-2222-2222-222222222222';
const RULE_ID = '55555555-5555-5555-5555-555555555555';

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

describe('Transit Rules API (/api/rules)', () => {
  it('allows any authenticated passenger to read active transit rules', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockPassenger);
    vi.spyOn(prisma.transitRule, 'findMany').mockResolvedValue([
      {
        id: RULE_ID,
        category: RuleCategory.METRO_RULE,
        title: 'Strictly Non-Refundable Tickets',
        description: 'Tickets are non-refundable.',
        fineAmount: null,
        sortOrder: 1,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const res = await supertest(app)
      .get('/api/rules')
      .set('Authorization', passengerAuth);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].title).toBe('Strictly Non-Refundable Tickets');
  });

  it('blocks PASSENGER from creating a rule (403)', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockPassenger);

    const res = await supertest(app)
      .post('/api/rules')
      .set('Authorization', passengerAuth)
      .send({
        category: 'FINE',
        title: 'Test Fine',
        description: 'Test fine description',
        fineAmount: '50 EGP',
      });

    expect(res.status).toBe(403);
  });

  it('allows ADMIN to create and update a transit rule', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockAdmin);
    vi.spyOn(prisma.transitRule, 'create').mockResolvedValue({
      id: RULE_ID,
      category: RuleCategory.FINE,
      title: 'Lost Ticket Fine',
      description: 'Fine for losing your ticket before exit.',
      fineAmount: '100 EGP',
      sortOrder: 99,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const createRes = await supertest(app)
      .post('/api/rules')
      .set('Authorization', adminAuth)
      .send({
        category: 'FINE',
        title: 'Lost Ticket Fine',
        description: 'Fine for losing your ticket before exit.',
        fineAmount: '100 EGP',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.fineAmount).toBe('100 EGP');

    vi.spyOn(prisma.transitRule, 'findUnique').mockResolvedValue({
      id: RULE_ID,
    } as any);
    vi.spyOn(prisma.transitRule, 'update').mockResolvedValue({
      id: RULE_ID,
      category: RuleCategory.FINE,
      title: 'Lost Ticket Fine',
      description: 'Updated description.',
      fineAmount: '150 EGP',
      sortOrder: 99,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const updateRes = await supertest(app)
      .patch(`/api/rules/${RULE_ID}`)
      .set('Authorization', adminAuth)
      .send({ fineAmount: '150 EGP', description: 'Updated description.' });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.fineAmount).toBe('150 EGP');
  });

  it('allows ADMIN to delete a transit rule', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockAdmin);
    vi.spyOn(prisma.transitRule, 'findUnique').mockResolvedValue({
      id: RULE_ID,
    } as any);
    vi.spyOn(prisma.transitRule, 'delete').mockResolvedValue({
      id: RULE_ID,
    } as any);

    const res = await supertest(app)
      .delete(`/api/rules/${RULE_ID}`)
      .set('Authorization', adminAuth);

    expect(res.status).toBe(200);
    expect(res.body.data.deleted).toBe(true);
  });
});
