// ---------------------------------------------------------------
// Smart Transportation — Official Egyptian Transit Rules Controller
// ---------------------------------------------------------------

import { RuleCategory } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../middlewares/error.middleware';
import {
  createTransitRule,
  deleteTransitRule,
  listTransitRules,
  updateTransitRule,
} from '../services/rules.service';

const uuidParamSchema = z.string().uuid('Invalid rule id');

const createRuleSchema = z.object({
  category: z.nativeEnum(RuleCategory),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(140),
  description: z
    .string()
    .trim()
    .min(5, 'Description must be at least 5 characters')
    .max(600),
  fineAmount: z.string().trim().max(40).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
});

const updateRuleSchema = z
  .object({
    category: z.nativeEnum(RuleCategory).optional(),
    title: z.string().trim().min(3).max(140).optional(),
    description: z.string().trim().min(5).max(600).optional(),
    fineAmount: z.string().trim().max(40).nullable().optional(),
    sortOrder: z.coerce.number().int().min(0).max(999).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided',
  });

export const listRulesHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const includeInactive =
      req.user?.role === 'ADMIN' && req.query.includeInactive === 'true';
    const data = await listTransitRules(includeInactive);
    res.status(200).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};

export const createRuleHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const parsed = createRuleSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          'Invalid rule input',
          400,
          parsed.error.flatten().fieldErrors
        )
      );
      return;
    }

    const data = await createTransitRule(parsed.data);
    res.status(201).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};

export const updateRuleHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const idCheck = uuidParamSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      next(new AppError('Invalid rule id', 400));
      return;
    }

    const parsed = updateRuleSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          'Invalid rule update input',
          400,
          parsed.error.flatten().fieldErrors
        )
      );
      return;
    }

    const data = await updateTransitRule(idCheck.data, parsed.data);
    res.status(200).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};

export const deleteRuleHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const idCheck = uuidParamSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      next(new AppError('Invalid rule id', 400));
      return;
    }

    const data = await deleteTransitRule(idCheck.data);
    res.status(200).json({ status: 'ok', data });
  } catch (err) {
    next(err);
  }
};
