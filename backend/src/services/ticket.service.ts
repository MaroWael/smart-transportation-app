// ---------------------------------------------------------------
// Smart Transportation — Ticket Validation Service (O8)
// ---------------------------------------------------------------
// Verifies HMAC-SHA256 signed QR payloads (or manual ticket codes),
// transitions valid ACTIVE tickets to USED to prevent reuse, and
// logs every validation attempt in TicketValidation.
// ---------------------------------------------------------------

import { Role, SubscriptionStatus, ValidationResult } from '@prisma/client';
import { prisma } from '../config/prisma';
import {
  verifySignedQrPayload,
  verifySignedSubscriptionQrPayload,
} from '../utils/qr';
import type { ValidateTicketInput } from '../validators/ticket.validator';

const ticketInclude = {
  booking: {
    include: {
      user: { select: { id: true, fullName: true, email: true } },
      originStation: { select: { id: true, nameEn: true } },
      destinationStation: { select: { id: true, nameEn: true } },
      busRoute: { select: { id: true, code: true, nameEn: true } },
      originStop: { select: { id: true, nameEn: true } },
      destinationStop: { select: { id: true, nameEn: true } },
    },
  },
} as const;

function formatTicketSummary(ticket: any) {
  if (!ticket) return null;
  const b = ticket.booking;
  const originName =
    b.transportType === 'METRO'
      ? (b.originStation?.nameEn ?? '')
      : (b.originStop?.nameEn ?? '');
  const destinationName =
    b.transportType === 'METRO'
      ? (b.destinationStation?.nameEn ?? '')
      : (b.destinationStop?.nameEn ?? '');

  return {
    id: ticket.id,
    ticketCode: ticket.ticketCode,
    status: ticket.status,
    issuedAt: ticket.issuedAt,
    expiresAt: ticket.expiresAt,
    checkedInAt: ticket.checkedInAt ?? null,
    usedAt: ticket.usedAt ?? null,
    booking: {
      id: b.id,
      transportType: b.transportType,
      originName,
      destinationName,
      busRoute: b.busRoute ?? null,
      stopCount: b.stopCount,
      totalAmount: b.totalAmount,
      currency: b.currency,
      passengerName: b.user?.fullName ?? 'Passenger',
    },
  };
}

export async function validateTicket(
  employeeId: string,
  employeeRole: Role,
  input: ValidateTicketInput
) {
  const scannedCode = input.qrPayload
    ? input.qrPayload.trim()
    : input.ticketCode!.trim().toUpperCase();
  const stationName = input.stationName?.trim() || null;

  // 0. Check if this is a Monthly / Quarterly Subscription Pass (STSUB1.* or SUB-*)
  const isSubscriptionQr = Boolean(
    input.qrPayload && scannedCode.startsWith('STSUB1.')
  );
  const isSubscriptionCode = Boolean(
    !input.qrPayload && scannedCode.startsWith('SUB-')
  );
  if (isSubscriptionQr || isSubscriptionCode) {
    if (isSubscriptionQr && !verifySignedSubscriptionQrPayload(scannedCode)) {
      const validation = await prisma.ticketValidation.create({
        data: {
          ticketId: null,
          employeeId,
          scannedCode,
          result: ValidationResult.INVALID,
          stationName,
          notes: 'Invalid or tampered subscription QR signature',
        },
      });
      return {
        valid: false,
        result: ValidationResult.INVALID,
        message: 'Invalid or tampered subscription QR code.',
        ticket: null,
        validation,
      };
    }

    const sub = isSubscriptionQr
      ? await prisma.userSubscription.findUnique({
          where: { qrPayload: scannedCode },
          include: {
            plan: true,
            user: { select: { id: true, fullName: true, email: true } },
          },
        })
      : await prisma.userSubscription.findUnique({
          where: { passCode: scannedCode },
          include: {
            plan: true,
            user: { select: { id: true, fullName: true, email: true } },
          },
        });

    if (!sub) {
      const validation = await prisma.ticketValidation.create({
        data: {
          ticketId: null,
          employeeId,
          scannedCode,
          result: ValidationResult.INVALID,
          stationName,
          notes: 'Subscription pass not found',
        },
      });
      return {
        valid: false,
        result: ValidationResult.INVALID,
        message: 'Subscription pass not found.',
        ticket: null,
        validation,
      };
    }

    const subTicketSummary = {
      id: sub.id,
      ticketCode: sub.passCode,
      status: sub.status,
      issuedAt: sub.startsAt,
      expiresAt: sub.expiresAt,
      checkedInAt: null,
      usedAt: null,
      booking: {
        id: sub.id,
        transportType: sub.plan.transportType,
        originName: sub.plan.nameEn,
        destinationName: sub.plan.zoneLabelEn,
        busRoute: null,
        stopCount: Math.max(0, sub.tripsLimit - sub.tripsUsed),
        totalAmount: sub.amountPaid,
        currency: sub.currency,
        passengerName: sub.user?.fullName ?? 'Subscriber',
      },
    };

    // Enforce Metro Staff vs BRT Staff separation of duties
    if (
      (employeeRole === Role.METRO_STAFF && sub.plan.transportType !== 'METRO') ||
      (employeeRole === Role.BRT_STAFF && sub.plan.transportType !== 'BUS')
    ) {
      const validation = await prisma.ticketValidation.create({
        data: {
          ticketId: null,
          employeeId,
          scannedCode,
          result: ValidationResult.WRONG_TRANSPORT_MODE,
          stationName,
          notes: `Subscription mode mismatch (${sub.plan.transportType} pass scanned by ${employeeRole})`,
        },
      });
      return {
        valid: false,
        result: ValidationResult.WRONG_TRANSPORT_MODE,
        message:
          sub.plan.transportType === 'METRO'
            ? 'This is a Cairo Metro subscription pass and cannot be used at a BRT gate.'
            : 'This is a Ring Road BRT subscription pass and cannot be used at a Metro gate.',
        ticket: subTicketSummary,
        validation,
      };
    }

    const now = new Date();
    if (sub.status !== SubscriptionStatus.ACTIVE || sub.expiresAt < now) {
      if (sub.status === SubscriptionStatus.ACTIVE && sub.expiresAt < now) {
        await prisma.userSubscription.update({
          where: { id: sub.id },
          data: { status: SubscriptionStatus.EXPIRED },
        });
      }
      const validation = await prisma.ticketValidation.create({
        data: {
          ticketId: null,
          employeeId,
          scannedCode,
          result: ValidationResult.EXPIRED,
          stationName,
          notes: 'Subscription pass expired or inactive',
        },
      });
      return {
        valid: false,
        result: ValidationResult.EXPIRED,
        message: 'Subscription pass has expired or is not active.',
        ticket: subTicketSummary,
        validation,
      };
    }

    // 2-Scan Gate Cycle for Subscriptions:
    // Scan 1 (Entry) -> CHECK_IN (marks isCheckedIn = true, does not deduct yet)
    // Scan 2 (Exit)  -> CHECK_OUT (marks isCheckedIn = false, deducts 1 trip)
    if (!sub.isCheckedIn) {
      if (sub.tripsUsed >= sub.tripsLimit) {
        const validation = await prisma.ticketValidation.create({
          data: {
            ticketId: null,
            employeeId,
            scannedCode,
            result: ValidationResult.ALREADY_USED,
            stationName,
            notes: 'Subscription trip quota exhausted',
          },
        });
        return {
          valid: false,
          result: ValidationResult.ALREADY_USED,
          message: 'All trips on this subscription pass have been used.',
          ticket: subTicketSummary,
          validation,
        };
      }

      const checkedInSub = await prisma.userSubscription.update({
        where: { id: sub.id },
        data: { isCheckedIn: true, lastCheckedInAt: now },
      });
      const remaining = Math.max(
        0,
        checkedInSub.tripsLimit - checkedInSub.tripsUsed
      );

      const validation = await prisma.ticketValidation.create({
        data: {
          ticketId: null,
          employeeId,
          scannedCode,
          result: ValidationResult.CHECK_IN,
          stationName,
          notes: `Subscription Check-In ${sub.passCode} · ${remaining}/${checkedInSub.tripsLimit} trips left`,
        },
      });

      return {
        valid: true,
        result: ValidationResult.CHECK_IN,
        message: `Subscription Check-In granted! Scan again at exit to complete trip (${remaining} of ${checkedInSub.tripsLimit} remaining).`,
        ticket: {
          ...subTicketSummary,
          status: 'CHECKED_IN',
          checkedInAt: now,
          booking: {
            ...subTicketSummary.booking,
            stopCount: remaining,
          },
        },
        validation,
      };
    }

    // 2nd scan -> CHECK_OUT & deduct 1 trip
    const updatedSub = await prisma.userSubscription.update({
      where: { id: sub.id },
      data: {
        isCheckedIn: false,
        tripsUsed: { increment: 1 },
      },
    });
    const remaining = Math.max(0, updatedSub.tripsLimit - updatedSub.tripsUsed);

    const validation = await prisma.ticketValidation.create({
      data: {
        ticketId: null,
        employeeId,
        scannedCode,
        result: ValidationResult.CHECK_OUT,
        stationName,
        notes: `Subscription Check-Out ${sub.passCode} · 1 trip deducted (${remaining}/${updatedSub.tripsLimit} left)`,
      },
    });

    return {
      valid: true,
      result: ValidationResult.CHECK_OUT,
      message: `Subscription Check-Out complete! 1 trip deducted (${remaining} of ${updatedSub.tripsLimit} trips remaining).`,
      ticket: {
        ...subTicketSummary,
        checkedInAt: sub.lastCheckedInAt ?? null,
        usedAt: now,
        booking: {
          ...subTicketSummary.booking,
          stopCount: remaining,
        },
      },
      validation,
    };
  }

  // 1. If a QR payload was scanned, verify its HMAC-SHA256 signature first
  if (input.qrPayload) {
    const isSigned = verifySignedQrPayload(scannedCode);
    if (!isSigned) {
      const validation = await prisma.ticketValidation.create({
        data: {
          ticketId: null,
          employeeId,
          scannedCode,
          result: ValidationResult.INVALID,
          stationName,
          notes: 'Invalid or tampered QR signature',
        },
      });
      return {
        valid: false,
        result: ValidationResult.INVALID,
        message: 'Invalid or tampered QR code.',
        ticket: null,
        validation,
      };
    }
  }

  // 2. Look up the ticket by signed QR payload or manual ticketCode
  const ticket = input.qrPayload
    ? await prisma.ticket.findUnique({
        where: { qrPayload: scannedCode },
        include: ticketInclude,
      })
    : await prisma.ticket.findUnique({
        where: { ticketCode: scannedCode },
        include: ticketInclude,
      });

  if (!ticket) {
    const validation = await prisma.ticketValidation.create({
      data: {
        ticketId: null,
        employeeId,
        scannedCode,
        result: ValidationResult.INVALID,
        stationName,
        notes: 'Ticket not found',
      },
    });
    return {
      valid: false,
      result: ValidationResult.INVALID,
      message: 'Ticket not found.',
      ticket: null,
      validation,
    };
  }

  // 2.5 Enforce Metro Staff vs BRT Staff transport-mode isolation
  if (
    employeeRole === 'METRO_STAFF' &&
    ticket.booking.transportType !== 'METRO'
  ) {
    const validation = await prisma.ticketValidation.create({
      data: {
        ticketId: ticket.id,
        employeeId,
        scannedCode,
        result: ValidationResult.WRONG_TRANSPORT_MODE,
        stationName,
        notes: 'BRT ticket rejected at Cairo Metro gate',
      },
    });
    return {
      valid: false,
      result: ValidationResult.WRONG_TRANSPORT_MODE,
      message:
        'Wrong gate: This is a Ring Road BRT ticket and cannot be validated by Cairo Metro staff.',
      ticket: formatTicketSummary(ticket),
      validation,
    };
  }

  if (
    employeeRole === 'BRT_STAFF' &&
    ticket.booking.transportType !== 'BUS'
  ) {
    const validation = await prisma.ticketValidation.create({
      data: {
        ticketId: ticket.id,
        employeeId,
        scannedCode,
        result: ValidationResult.WRONG_TRANSPORT_MODE,
        stationName,
        notes: 'Metro ticket rejected at Ring Road BRT gate',
      },
    });
    return {
      valid: false,
      result: ValidationResult.WRONG_TRANSPORT_MODE,
      message:
        'Wrong gate: This is a Cairo Metro ticket and cannot be validated by Ring Road BRT staff.',
      ticket: formatTicketSummary(ticket),
      validation,
    };
  }

  // 3. Reject already-used tickets (completed both check-in and check-out)
  if (ticket.status === 'USED') {
    const validation = await prisma.ticketValidation.create({
      data: {
        ticketId: ticket.id,
        employeeId,
        scannedCode,
        result: ValidationResult.ALREADY_USED,
        stationName,
        notes: 'Ticket already used (checked in and checked out)',
      },
    });
    return {
      valid: false,
      result: ValidationResult.ALREADY_USED,
      message: 'Ticket has already been used for check-in and check-out.',
      ticket: formatTicketSummary(ticket),
      validation,
    };
  }

  // 4. Reject expired tickets (and persist EXPIRED status if still ACTIVE)
  const now = new Date();
  if (ticket.status === 'EXPIRED' || (ticket.status === 'ACTIVE' && ticket.expiresAt < now)) {
    const expiredTicket =
      ticket.status === 'ACTIVE'
        ? await prisma.ticket.update({
            where: { id: ticket.id },
            data: { status: 'EXPIRED' },
            include: ticketInclude,
          })
        : ticket;

    const validation = await prisma.ticketValidation.create({
      data: {
        ticketId: ticket.id,
        employeeId,
        scannedCode,
        result: ValidationResult.EXPIRED,
        stationName,
        notes: 'Ticket expired',
      },
    });
    return {
      valid: false,
      result: ValidationResult.EXPIRED,
      message: 'Ticket has expired.',
      ticket: formatTicketSummary(expiredTicket),
      validation,
    };
  }

  // 5. Reject revoked tickets or non-confirmed bookings
  if (ticket.status === 'REVOKED' || ticket.booking.status !== 'CONFIRMED') {
    const validation = await prisma.ticketValidation.create({
      data: {
        ticketId: ticket.id,
        employeeId,
        scannedCode,
        result: ValidationResult.INVALID,
        stationName,
        notes: 'Ticket revoked or unpaid',
      },
    });
    return {
      valid: false,
      result: ValidationResult.INVALID,
      message: 'Ticket is not valid for travel.',
      ticket: formatTicketSummary(ticket),
      validation,
    };
  }

  // 6. 1st Scan: ACTIVE -> CHECKED_IN (Entry granted)
  if (ticket.status === 'ACTIVE') {
    const checkedInTicket = await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        status: 'CHECKED_IN',
        checkedInAt: now,
      },
      include: ticketInclude,
    });

    const validation = await prisma.ticketValidation.create({
      data: {
        ticketId: ticket.id,
        employeeId,
        scannedCode,
        result: ValidationResult.CHECK_IN,
        stationName,
        notes: 'Check-in granted (Entry)',
      },
    });

    return {
      valid: true,
      result: ValidationResult.CHECK_IN,
      message: 'Check-in successful. Entry granted.',
      ticket: formatTicketSummary(checkedInTicket),
      validation,
    };
  }

  // 7. 2nd Scan: CHECKED_IN -> USED (Exit granted, trip completed)
  const checkedOutTicket = await prisma.ticket.update({
    where: { id: ticket.id },
    data: {
      status: 'USED',
      usedAt: now,
    },
    include: ticketInclude,
  });

  const validation = await prisma.ticketValidation.create({
    data: {
      ticketId: ticket.id,
      employeeId,
      scannedCode,
      result: ValidationResult.CHECK_OUT,
      stationName,
      notes: 'Check-out granted (Exit)',
    },
  });

  return {
    valid: true,
    result: ValidationResult.CHECK_OUT,
    message: 'Check-out successful. Exit granted.',
    ticket: formatTicketSummary(checkedOutTicket),
    validation,
  };
}

export async function getRecentValidations(employeeId: string, role: string) {
  const logs = await prisma.ticketValidation.findMany({
    where: role === 'ADMIN' ? {} : { employeeId },
    orderBy: { validatedAt: 'desc' },
    take: 50,
    include: {
      employee: { select: { id: true, fullName: true, email: true } },
      ticket: {
        include: ticketInclude,
      },
    },
  });

  return logs.map((log) => ({
    id: log.id,
    result: log.result,
    scannedCode: log.scannedCode,
    stationName: log.stationName,
    notes: log.notes,
    validatedAt: log.validatedAt,
    employee: log.employee,
    ticket: formatTicketSummary(log.ticket),
  }));
}
