import { NextFunction, Request, Response } from 'express';
import { Role } from '@prisma/client';
import { AppError } from '../middlewares/error.middleware';
import {
  confirmSubscriptionPaymentSchema,
  createSubscriptionSchema,
  updateSubscriptionPlanSchema,
} from '../validators/subscription.validator';
import * as subscriptionService from '../services/subscription.service';

export async function getPlans(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const includeInactive =
      req.query.includeInactive === 'true' && req.user?.role === Role.ADMIN;
    const plans = await subscriptionService.listSubscriptionPlans(includeInactive);
    res.status(200).json({ status: 'ok', data: plans });
  } catch (err) {
    next(err);
  }
}

export async function getPlanById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const plan = await subscriptionService.getSubscriptionPlanById(
      String(req.params.id)
    );
    res.status(200).json({ status: 'ok', data: plan });
  } catch (err) {
    next(err);
  }
}

export async function getMySubscriptions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const subscriptions = await subscriptionService.listMySubscriptions(
      req.user!.id
    );
    res.status(200).json({ status: 'ok', data: subscriptions });
  } catch (err) {
    next(err);
  }
}

export async function createSubscription(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = createSubscriptionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        'Invalid subscription payload',
        400,
        parsed.error.flatten().fieldErrors as Record<string, string[]>
      );
    }

    const result = await subscriptionService.createUserSubscription(
      req.user!.id,
      parsed.data.planId
    );
    res.status(201).json({ status: 'ok', data: result });
  } catch (err) {
    next(err);
  }
}

export async function confirmPayment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = confirmSubscriptionPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        'Invalid payment confirmation payload',
        400,
        parsed.error.flatten().fieldErrors as Record<string, string[]>
      );
    }

    const subscription = await subscriptionService.confirmSubscriptionPayment(
      req.user!.id,
      String(req.params.id),
      parsed.data.outcome,
      parsed.data.paymentMethodToken
    );
    res.status(200).json({ status: 'ok', data: subscription });
  } catch (err) {
    next(err);
  }
}

export async function cancelSubscription(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const subscription = await subscriptionService.cancelUserSubscription(
      req.user!.id,
      String(req.params.id)
    );
    res.status(200).json({ status: 'ok', data: subscription });
  } catch (err) {
    next(err);
  }
}

export async function updatePlan(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = updateSubscriptionPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        'Invalid subscription plan update',
        400,
        parsed.error.flatten().fieldErrors as Record<string, string[]>
      );
    }

    const plan = await subscriptionService.updateSubscriptionPlan(
      String(req.params.id),
      parsed.data
    );
    res.status(200).json({ status: 'ok', data: plan });
  } catch (err) {
    next(err);
  }
}

export async function getAdminSubscribers(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const subscribers = await subscriptionService.listAllSubscriptionsForAdmin();
    res.status(200).json({ status: 'ok', data: subscribers });
  } catch (err) {
    next(err);
  }
}
