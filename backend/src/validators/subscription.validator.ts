import { z } from 'zod';

export const createSubscriptionSchema = z.object({
  planId: z.string().uuid('Invalid subscription plan ID'),
});

export const confirmSubscriptionPaymentSchema = z.object({
  outcome: z.enum(['SUCCEEDED', 'FAILED', 'CANCELLED']),
  paymentMethodToken: z
    .enum([
      'pm_card_visa',
      'pm_card_mastercard',
      'pm_card_chargeDeclined',
      'pm_card_chargeDeclinedInsufficientFunds',
      'pm_card_chargeDeclinedExpiredCard',
      'pm_card_cvcCheckFail',
    ])
    .optional(),
});

export const updateSubscriptionPlanSchema = z.object({
  price: z.number().positive().max(20000).optional(),
  tripsLimit: z.number().int().positive().max(1000).optional(),
  durationDays: z.number().int().positive().max(365).optional(),
  maxZones: z.number().int().min(1).max(20).optional(),
  isActive: z.boolean().optional(),
  nameEn: z.string().trim().min(2).max(120).optional(),
  nameAr: z.string().trim().min(2).max(120).optional(),
  zoneLabelEn: z.string().trim().min(2).max(160).optional(),
  zoneLabelAr: z.string().trim().min(2).max(160).optional(),
  descriptionEn: z.string().trim().min(2).max(320).optional(),
  descriptionAr: z.string().trim().min(2).max(320).optional(),
});

export type CreateSubscriptionInput = z.infer<typeof createSubscriptionSchema>;
export type ConfirmSubscriptionPaymentInput = z.infer<
  typeof confirmSubscriptionPaymentSchema
>;
export type UpdateSubscriptionPlanInput = z.infer<
  typeof updateSubscriptionPlanSchema
>;
