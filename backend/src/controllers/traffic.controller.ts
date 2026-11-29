// ---------------------------------------------------------------
// Smart Transportation — Traffic Simulation Controller (O10)
// ---------------------------------------------------------------

import { CongestionLevel } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../middlewares/error.middleware';
import {
  getTrafficOverview,
  overrideTrafficSegment,
} from '../services/traffic.service';

const trafficQuerySchema = z.object({
  busRouteId: z.string().uuid().optional(),
  simulateDay: z.coerce.number().int().min(0).max(6).optional(),
  simulateHour: z.coerce.number().int().min(0).max(23).optional(),
});

const overrideSchema = z.object({
  congestionLevel: z.nativeEnum(CongestionLevel),
});

export const getTrafficHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const parsed = trafficQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      next(
        new AppError(
          'Invalid traffic query parameters',
          400,
          parsed.error.flatten().fieldErrors
        )
      );
      return;
    }

    const data = await getTrafficOverview(parsed.data);
    res.status(200).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};

export const simulateTrafficHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const parsed = trafficQuerySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      next(
        new AppError(
          'Invalid simulation parameters',
          400,
          parsed.error.flatten().fieldErrors
        )
      );
      return;
    }

    const data = await getTrafficOverview({
      ...parsed.data,
      forceRandomTick: true,
    });
    res.status(200).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};

export const overrideTrafficHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = req.params.id;
    const parsed = overrideSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          'Invalid congestion level',
          400,
          parsed.error.flatten().fieldErrors
        )
      );
      return;
    }

    const data = await overrideTrafficSegment(id, parsed.data.congestionLevel);
    res.status(200).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};
