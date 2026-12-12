// ---------------------------------------------------------------
// Smart Transportation — Admin Control Service (O12)
// ---------------------------------------------------------------
// Provides ADMIN-only operations:
//   - System overview stats (users, bookings, validations, fares)
//   - User listing & role management (PASSENGER / STATION_EMPLOYEE / ADMIN)
//   - Fare rule price management (Metro & Egyptian Ring Road BRT)
// ---------------------------------------------------------------

import { Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../middlewares/error.middleware';

export async function getAdminStats() {
  const [
    totalUsers,
    passengers,
    stationEmployees,
    admins,
    blockedUsers,
    totalBookings,
    confirmedBookings,
    metroBookings,
    busBookings,
    revenueAgg,
    totalValidations,
    activeFareRules,
    trafficSegments,
    activeSubscriptions,
    subscriptionPlans,
    subRevenueAgg,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'PASSENGER' } }),
    prisma.user.count({
      where: { role: { in: ['STATION_EMPLOYEE', 'METRO_STAFF', 'BRT_STAFF'] } },
    }),
    prisma.user.count({ where: { role: 'ADMIN' } }),
    prisma.user.count({ where: { isActive: false } }),
    prisma.booking.count(),
    prisma.booking.count({ where: { status: 'CONFIRMED' } }),
    prisma.booking.count({ where: { status: 'CONFIRMED', transportType: 'METRO' } }),
    prisma.booking.count({ where: { status: 'CONFIRMED', transportType: 'BUS' } }),
    prisma.booking.aggregate({
      where: { status: 'CONFIRMED' },
      _sum: { totalAmount: true },
    }),
    prisma.ticketValidation.count(),
    prisma.fareRule.count({ where: { isActive: true } }),
    prisma.trafficSegment.count(),
    prisma.userSubscription.count({ where: { status: 'ACTIVE' } }),
    prisma.subscriptionPlan.count({ where: { isActive: true } }),
    prisma.userSubscription.aggregate({
      where: { status: { in: ['ACTIVE', 'EXPIRED'] } },
      _sum: { amountPaid: true },
    }),
  ]);

  const combinedRevenue =
    (revenueAgg._sum.totalAmount ?? 0) + (subRevenueAgg._sum.amountPaid ?? 0);

  return {
    users: {
      total: totalUsers,
      passengers,
      stationEmployees,
      admins,
      blocked: blockedUsers,
    },
    bookings: {
      total: totalBookings,
      confirmed: confirmedBookings,
      metro: metroBookings,
      bus: busBookings,
    },
    revenue: {
      totalEgp: Math.round(combinedRevenue * 100) / 100,
    },
    validations: {
      total: totalValidations,
    },
    activeFareRules,
    trafficSegments,
    subscriptions: {
      active: activeSubscriptions,
      plans: subscriptionPlans,
    },
  };
}

export async function listUsers() {
  return prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function updateUserRole(
  actingAdminId: string,
  targetUserId: string,
  nextRole: Role
) {
  if (actingAdminId === targetUserId && nextRole !== 'ADMIN') {
    throw new AppError('You cannot remove your own ADMIN role', 400);
  }

  const existing = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError('User not found', 404);
  }

  return prisma.user.update({
    where: { id: targetUserId },
    data: { role: nextRole },
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function listActiveFareRules() {
  return prisma.fareRule.findMany({
    where: { isActive: true },
    orderBy: [{ transportType: 'asc' }, { minStops: 'asc' }],
  });
}

export async function updateFareRulePrice(fareRuleId: string, price: number) {
  const existing = await prisma.fareRule.findUnique({
    where: { id: fareRuleId },
  });

  if (!existing) {
    throw new AppError('Fare rule not found', 404);
  }

  return prisma.fareRule.update({
    where: { id: fareRuleId },
    data: { price },
  });
}

export async function updateUserStatus(
  actingAdminId: string,
  targetUserId: string,
  isActive: boolean
) {
  if (actingAdminId === targetUserId && !isActive) {
    throw new AppError('You cannot block your own admin account', 400);
  }

  const existing = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError('User not found', 404);
  }

  return prisma.user.update({
    where: { id: targetUserId },
    data: { isActive },
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function listRecentBookings(limit = 30) {
  const bookings = await prisma.booking.findMany({
    orderBy: { createdAt: 'desc' },
    take: Math.min(Math.max(limit, 1), 100),
    include: {
      user: { select: { id: true, fullName: true, email: true } },
      originStation: { select: { nameEn: true } },
      destinationStation: { select: { nameEn: true } },
      originStop: { select: { nameEn: true } },
      destinationStop: { select: { nameEn: true } },
      busRoute: { select: { code: true, nameEn: true } },
      ticket: {
        select: {
          id: true,
          ticketCode: true,
          status: true,
          issuedAt: true,
          expiresAt: true,
          checkedInAt: true,
          usedAt: true,
        },
      },
    },
  });

  return bookings.map((b) => ({
    id: b.id,
    transportType: b.transportType,
    originName: b.originStation?.nameEn ?? b.originStop?.nameEn ?? 'Origin',
    destinationName:
      b.destinationStation?.nameEn ?? b.destinationStop?.nameEn ?? 'Destination',
    busRouteCode: b.busRoute?.code ?? null,
    stopCount: b.stopCount,
    totalAmount: b.totalAmount,
    currency: b.currency,
    status: b.status,
    createdAt: b.createdAt,
    passenger: b.user,
    ticket: b.ticket,
  }));
}

export async function revokeTicket(ticketId: string) {
  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    select: { id: true, status: true, ticketCode: true },
  });

  if (!ticket) {
    throw new AppError('Ticket not found', 404);
  }

  if (ticket.status !== 'ACTIVE' && ticket.status !== 'CHECKED_IN') {
    throw new AppError(
      `Only ACTIVE or CHECKED_IN tickets can be revoked (current: ${ticket.status})`,
      400
    );
  }

  return prisma.ticket.update({
    where: { id: ticketId },
    data: { status: 'REVOKED' },
    select: {
      id: true,
      ticketCode: true,
      status: true,
      issuedAt: true,
      expiresAt: true,
      checkedInAt: true,
      usedAt: true,
    },
  });
}
