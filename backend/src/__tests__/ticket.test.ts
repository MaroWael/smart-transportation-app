// ---------------------------------------------------------------
// Smart Transportation — Staff QR Ticket Validation Tests (O8)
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
import { createSignedQrPayload } from '../utils/qr';
import { app } from '../app';
import { Role } from '@prisma/client';

const PASSENGER_ID = '11111111-1111-1111-1111-111111111111';
const STAFF_ID = '22222222-2222-2222-2222-222222222222';
const BOOKING_ID = '33333333-3333-3333-3333-333333333333';
const TICKET_ID = '44444444-4444-4444-4444-444444444444';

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

const mockStaff = {
  id: STAFF_ID,
  fullName: 'Station Staff',
  email: 'staff@smarttransit.eg',
  passwordHash: 'hashed',
  role: 'STATION_EMPLOYEE' as Role,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const passengerAuth = `Bearer ${signToken(PASSENGER_ID)}`;
const staffAuth = `Bearer ${signToken(STAFF_ID)}`;

function buildTicketRecord(overrides: Record<string, any> = {}) {
  const ticketCode = 'ST-ABCD1234';
  const qrPayload = createSignedQrPayload(ticketCode, BOOKING_ID);
  return {
    id: TICKET_ID,
    bookingId: BOOKING_ID,
    ticketCode,
    qrPayload,
    status: 'ACTIVE',
    issuedAt: new Date(),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    usedAt: null,
    booking: {
      id: BOOKING_ID,
      transportType: 'METRO',
      status: 'CONFIRMED',
      stopCount: 5,
      totalAmount: 10,
      currency: 'EGP',
      user: { id: PASSENGER_ID, fullName: 'Passenger One', email: 'p1@example.com' },
      originStation: { id: 's1', nameEn: 'Sadat' },
      destinationStation: { id: 's2', nameEn: 'Maadi' },
      busRoute: null,
      originStop: null,
      destinationStop: null,
    },
    ...overrides,
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('Staff QR Ticket Validation (/api/tickets)', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await supertest(app)
      .post('/api/tickets/validate')
      .send({ ticketCode: 'ST-ABCD1234' });
    expect(res.status).toBe(401);
  });

  it('returns 403 when ADMIN attempts to scan a ticket (strict Separation of Duties)', async () => {
    const adminId = '99999999-9999-9999-9999-999999999999';
    const adminAuth = `Bearer ${signToken(adminId)}`;
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      ...mockStaff,
      id: adminId,
      email: 'admin@smarttransit.eg',
      role: 'ADMIN' as Role,
    });

    const res = await supertest(app)
      .post('/api/tickets/validate')
      .set('Authorization', adminAuth)
      .send({ ticketCode: 'ST-ABCD1234' });
    expect(res.status).toBe(403);
  });

  it('rejects a Ring Road BRT ticket when scanned by METRO_STAFF (WRONG_TRANSPORT_MODE)', async () => {
    const metroStaffId = '77777777-7777-7777-7777-777777777777';
    const metroStaffAuth = `Bearer ${signToken(metroStaffId)}`;
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      ...mockStaff,
      id: metroStaffId,
      email: 'metro.staff@smarttransit.eg',
      role: 'METRO_STAFF' as Role,
    });
    vi.spyOn(prisma.ticket, 'findUnique').mockResolvedValue(
      buildTicketRecord({
        booking: {
          ...buildTicketRecord().booking,
          transportType: 'BUS',
          originStation: null,
          destinationStation: null,
          busRoute: { id: 'brt-1', code: 'BRT-1', nameEn: 'Ring Road BRT Phase 1' },
          originStop: { id: 'bs1', nameEn: 'Adly Mansour' },
          destinationStop: { id: 'bs2', nameEn: 'Police Academy' },
        },
      }) as any
    );
    vi.spyOn(prisma.ticketValidation, 'create').mockResolvedValue({
      id: 'val-wrong-1',
      ticketId: TICKET_ID,
      employeeId: metroStaffId,
      scannedCode: 'ST-ABCD1234',
      result: 'WRONG_TRANSPORT_MODE',
      stationName: null,
      notes: 'BRT ticket rejected at Cairo Metro gate',
      validatedAt: new Date(),
    } as any);

    const res = await supertest(app)
      .post('/api/tickets/validate')
      .set('Authorization', metroStaffAuth)
      .send({ ticketCode: 'ST-ABCD1234' });

    expect(res.status).toBe(200);
    expect(res.body.data.valid).toBe(false);
    expect(res.body.data.result).toBe('WRONG_TRANSPORT_MODE');
  });

  it('rejects a Cairo Metro ticket when scanned by BRT_STAFF (WRONG_TRANSPORT_MODE)', async () => {
    const brtStaffId = '88888888-8888-8888-8888-888888888888';
    const brtStaffAuth = `Bearer ${signToken(brtStaffId)}`;
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      ...mockStaff,
      id: brtStaffId,
      email: 'brt.staff@smarttransit.eg',
      role: 'BRT_STAFF' as Role,
    });
    vi.spyOn(prisma.ticket, 'findUnique').mockResolvedValue(
      buildTicketRecord() as any
    );
    vi.spyOn(prisma.ticketValidation, 'create').mockResolvedValue({
      id: 'val-wrong-2',
      ticketId: TICKET_ID,
      employeeId: brtStaffId,
      scannedCode: 'ST-ABCD1234',
      result: 'WRONG_TRANSPORT_MODE',
      stationName: null,
      notes: 'Metro ticket rejected at Ring Road BRT gate',
      validatedAt: new Date(),
    } as any);

    const res = await supertest(app)
      .post('/api/tickets/validate')
      .set('Authorization', brtStaffAuth)
      .send({ ticketCode: 'ST-ABCD1234' });

    expect(res.status).toBe(200);
    expect(res.body.data.valid).toBe(false);
    expect(res.body.data.result).toBe('WRONG_TRANSPORT_MODE');
  });

  it('returns 403 when a PASSENGER attempts to validate a ticket', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockPassenger);

    const res = await supertest(app)
      .post('/api/tickets/validate')
      .set('Authorization', passengerAuth)
      .send({ ticketCode: 'ST-ABCD1234' });

    expect(res.status).toBe(403);
  });

  it('1st scan: checks in an ACTIVE signed QR ticket (ACTIVE -> CHECKED_IN) and logs CHECK_IN', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockStaff);
    const ticket = buildTicketRecord();

    vi.spyOn(prisma.ticket, 'findUnique').mockResolvedValue(ticket as any);
    const updateSpy = vi.spyOn(prisma.ticket, 'update').mockResolvedValue({
      ...ticket,
      status: 'CHECKED_IN',
      checkedInAt: new Date(),
    } as any);
    const logSpy = vi
      .spyOn(prisma.ticketValidation, 'create')
      .mockResolvedValue({
        id: 'val-1',
        ticketId: TICKET_ID,
        employeeId: STAFF_ID,
        scannedCode: ticket.qrPayload,
        result: 'CHECK_IN',
        stationName: 'Sadat',
        notes: 'Check-in granted (Entry)',
        validatedAt: new Date(),
      } as any);

    const res = await supertest(app)
      .post('/api/tickets/validate')
      .set('Authorization', staffAuth)
      .send({ qrPayload: ticket.qrPayload, stationName: 'Sadat' });

    expect(res.status).toBe(200);
    expect(res.body.data.valid).toBe(true);
    expect(res.body.data.result).toBe('CHECK_IN');
    expect(res.body.data.ticket.status).toBe('CHECKED_IN');
    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          result: 'CHECK_IN',
          employeeId: STAFF_ID,
          ticketId: TICKET_ID,
        }),
      })
    );
  });

  it('2nd scan: checks out a CHECKED_IN ticket (CHECKED_IN -> USED) and logs CHECK_OUT', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockStaff);
    const checkedInTicket = buildTicketRecord({
      status: 'CHECKED_IN',
      checkedInAt: new Date(Date.now() - 10 * 60 * 1000),
    });

    vi.spyOn(prisma.ticket, 'findUnique').mockResolvedValue(checkedInTicket as any);
    const updateSpy = vi.spyOn(prisma.ticket, 'update').mockResolvedValue({
      ...checkedInTicket,
      status: 'USED',
      usedAt: new Date(),
    } as any);
    const logSpy = vi
      .spyOn(prisma.ticketValidation, 'create')
      .mockResolvedValue({
        id: 'val-1b',
        ticketId: TICKET_ID,
        employeeId: STAFF_ID,
        scannedCode: checkedInTicket.qrPayload,
        result: 'CHECK_OUT',
        stationName: 'Maadi',
        notes: 'Check-out granted (Exit)',
        validatedAt: new Date(),
      } as any);

    const res = await supertest(app)
      .post('/api/tickets/validate')
      .set('Authorization', staffAuth)
      .send({ qrPayload: checkedInTicket.qrPayload, stationName: 'Maadi' });

    expect(res.status).toBe(200);
    expect(res.body.data.valid).toBe(true);
    expect(res.body.data.result).toBe('CHECK_OUT');
    expect(res.body.data.ticket.status).toBe('USED');
    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          result: 'CHECK_OUT',
          employeeId: STAFF_ID,
          ticketId: TICKET_ID,
        }),
      })
    );
  });

  it('rejects a ticket that is ALREADY_USED and logs ALREADY_USED', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockStaff);
    const usedTicket = buildTicketRecord({ status: 'USED', usedAt: new Date() });

    vi.spyOn(prisma.ticket, 'findUnique').mockResolvedValue(usedTicket as any);
    const logSpy = vi
      .spyOn(prisma.ticketValidation, 'create')
      .mockResolvedValue({
        id: 'val-2',
        ticketId: TICKET_ID,
        employeeId: STAFF_ID,
        scannedCode: usedTicket.ticketCode,
        result: 'ALREADY_USED',
        stationName: null,
        notes: 'Ticket already used',
        validatedAt: new Date(),
      } as any);

    const res = await supertest(app)
      .post('/api/tickets/validate')
      .set('Authorization', staffAuth)
      .send({ ticketCode: usedTicket.ticketCode });

    expect(res.status).toBe(200);
    expect(res.body.data.valid).toBe(false);
    expect(res.body.data.result).toBe('ALREADY_USED');
    expect(logSpy).toHaveBeenCalledTimes(1);
  });

  it('rejects a forged QR signature as INVALID without querying DB ticket', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockStaff);
    const findSpy = vi.spyOn(prisma.ticket, 'findUnique');
    vi.spyOn(prisma.ticketValidation, 'create').mockResolvedValue({
      id: 'val-3',
      ticketId: null,
      employeeId: STAFF_ID,
      scannedCode: 'ST1.ST-FAKE0000.12345678.deadbeef00000000',
      result: 'INVALID',
      stationName: null,
      notes: 'Invalid or tampered QR signature',
      validatedAt: new Date(),
    } as any);

    const res = await supertest(app)
      .post('/api/tickets/validate')
      .set('Authorization', staffAuth)
      .send({ qrPayload: 'ST1.ST-FAKE0000.12345678.deadbeef00000000' });

    expect(res.status).toBe(200);
    expect(res.body.data.valid).toBe(false);
    expect(res.body.data.result).toBe('INVALID');
    expect(findSpy).not.toHaveBeenCalled();
  });

  it('rejects an EXPIRED ticket and logs EXPIRED', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockStaff);
    const expiredTicket = buildTicketRecord({
      status: 'ACTIVE',
      expiresAt: new Date(Date.now() - 60 * 1000),
    });

    vi.spyOn(prisma.ticket, 'findUnique').mockResolvedValue(expiredTicket as any);
    vi.spyOn(prisma.ticket, 'update').mockResolvedValue({
      ...expiredTicket,
      status: 'EXPIRED',
    } as any);
    vi.spyOn(prisma.ticketValidation, 'create').mockResolvedValue({
      id: 'val-4',
      ticketId: TICKET_ID,
      employeeId: STAFF_ID,
      scannedCode: expiredTicket.ticketCode,
      result: 'EXPIRED',
      stationName: null,
      notes: 'Ticket expired',
      validatedAt: new Date(),
    } as any);

    const res = await supertest(app)
      .post('/api/tickets/validate')
      .set('Authorization', staffAuth)
      .send({ ticketCode: expiredTicket.ticketCode });

    expect(res.status).toBe(200);
    expect(res.body.data.valid).toBe(false);
    expect(res.body.data.result).toBe('EXPIRED');
  });

  it('lists recent validations for the authenticated station employee', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockStaff);
    const findManySpy = vi
      .spyOn(prisma.ticketValidation, 'findMany')
      .mockResolvedValue([]);

    const res = await supertest(app)
      .get('/api/tickets/validations')
      .set('Authorization', staffAuth);

    expect(res.status).toBe(200);
    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { employeeId: STAFF_ID },
      })
    );
  });
});
