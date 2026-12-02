// ---------------------------------------------------------------
// Smart Transportation — Admin Control Controller (O12)
// ---------------------------------------------------------------

import { Role } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../middlewares/error.middleware';
import {
  getAdminStats,
  listActiveFareRules,
  listRecentBookings,
  listUsers,
  revokeTicket,
  updateFareRulePrice,
  updateUserRole,
  updateUserStatus,
} from '../services/admin.service';

const uuidParamSchema = z.string().uuid('Invalid UUID parameter');

const updateRoleSchema = z.object({
  role: z.nativeEnum(Role),
});

const updateStatusSchema = z.object({
  isActive: z.boolean(),
});

const updateFareSchema = z.object({
  price: z.coerce.number().positive('Price must be positive').max(500),
});

export const getAdminStatsHandler = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const data = await getAdminStats();
    res.status(200).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};

export const listUsersHandler = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const data = await listUsers();
    res.status(200).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};

export const updateUserRoleHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const idCheck = uuidParamSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      next(new AppError('Invalid user id', 400));
      return;
    }

    const parsed = updateRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          'Invalid role input',
          400,
          parsed.error.flatten().fieldErrors
        )
      );
      return;
    }

    const data = await updateUserRole(
      req.user!.id,
      idCheck.data,
      parsed.data.role
    );
    res.status(200).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};

export const listFareRulesHandler = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const data = await listActiveFareRules();
    res.status(200).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};

export const updateFareRuleHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const idCheck = uuidParamSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      next(new AppError('Invalid fare rule id', 400));
      return;
    }

    const parsed = updateFareSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          'Invalid fare price',
          400,
          parsed.error.flatten().fieldErrors
        )
      );
      return;
    }

    const data = await updateFareRulePrice(idCheck.data, parsed.data.price);
    res.status(200).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};

export const updateUserStatusHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const idCheck = uuidParamSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      next(new AppError('Invalid user id', 400));
      return;
    }

    const parsed = updateStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          'Invalid status input',
          400,
          parsed.error.flatten().fieldErrors
        )
      );
      return;
    }

    const data = await updateUserStatus(
      req.user!.id,
      idCheck.data,
      parsed.data.isActive
    );
    res.status(200).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};

export const listRecentBookingsHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : 30;
    const data = await listRecentBookings(limit);
    res.status(200).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};

export const revokeTicketHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const idCheck = uuidParamSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      next(new AppError('Invalid ticket id', 400));
      return;
    }

    const data = await revokeTicket(idCheck.data);
    res.status(200).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};
