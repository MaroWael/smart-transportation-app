import { SubscriptionStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../middlewares/error.middleware';
import {
  confirmTestPaymentIntent,
  createTestPaymentIntent,
  StripeTestCardToken,
  TestPaymentOutcome,
} from './stripe.service';
import {
  createSignedSubscriptionQrPayload,
  generateQrDataUrl,
  generateSubscriptionPassCode,
} from '../utils/qr';
import type { UpdateSubscriptionPlanInput } from '../validators/subscription.validator';

export async function listSubscriptionPlans(includeInactive = false) {
  return prisma.subscriptionPlan.findMany({
    where: includeInactive ? undefined : { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { price: 'asc' }],
  });
}

export async function getSubscriptionPlanById(planId: string) {
  const plan = await prisma.subscriptionPlan.findUnique({
    where: { id: planId },
  });
  if (!plan) {
    throw new AppError('Subscription plan not found', 404);
  }
  return plan;
}

async function formatSubscription(sub: any) {
  const tripsRemaining = Math.max(0, sub.tripsLimit - sub.tripsUsed);
  const qrImageDataUrl =
    sub.status === SubscriptionStatus.ACTIVE
      ? await generateQrDataUrl(sub.qrPayload)
      : null;

  return {
    id: sub.id,
    passCode: sub.passCode,
    qrPayload: sub.qrPayload,
    qrImageDataUrl,
    status: sub.status,
    tripsLimit: sub.tripsLimit,
    tripsUsed: sub.tripsUsed,
    tripsRemaining,
    isCheckedIn: Boolean(sub.isCheckedIn),
    lastCheckedInAt: sub.lastCheckedInAt ?? null,
    amountPaid: sub.amountPaid,
    currency: sub.currency,
    startsAt: sub.startsAt,
    expiresAt: sub.expiresAt,
    createdAt: sub.createdAt,
    plan: sub.plan,
  };
}

export async function listMySubscriptions(userId: string) {
  const now = new Date();
  // Auto-expire any active subscriptions past expiresAt
  await prisma.userSubscription.updateMany({
    where: {
      userId,
      status: SubscriptionStatus.ACTIVE,
      expiresAt: { lt: now },
    },
    data: { status: SubscriptionStatus.EXPIRED },
  });

  const subs = await prisma.userSubscription.findMany({
    where: { userId },
    include: { plan: true },
    orderBy: { createdAt: 'desc' },
    take: 25,
  });

  return Promise.all(subs.map(formatSubscription));
}

export async function createUserSubscription(userId: string, planId: string) {
  const plan = await prisma.subscriptionPlan.findUnique({
    where: { id: planId },
  });
  if (!plan || !plan.isActive) {
    throw new AppError('Subscription plan not found or inactive', 404);
  }

  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + plan.durationDays * 24 * 60 * 60 * 1000
  );
  const passCode = generateSubscriptionPassCode();
  const tempId = `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
  const qrPayload = createSignedSubscriptionQrPayload(passCode, tempId);

  const intent = await createTestPaymentIntent(plan.price, plan.currency, {
    type: 'SUBSCRIPTION',
    userId,
    planId: plan.id,
    planCode: plan.code,
  });

  const created = await prisma.userSubscription.create({
    data: {
      userId,
      planId: plan.id,
      passCode,
      qrPayload,
      status: SubscriptionStatus.PENDING,
      tripsLimit: plan.tripsLimit,
      tripsUsed: 0,
      amountPaid: plan.price,
      currency: plan.currency,
      stripePaymentIntentId: intent.paymentIntentId,
      startsAt: now,
      expiresAt,
    },
    include: { plan: true },
  });

  return {
    subscription: await formatSubscription(created),
    stripe: intent,
  };
}

export async function confirmSubscriptionPayment(
  userId: string,
  subscriptionId: string,
  outcome: TestPaymentOutcome,
  paymentMethodToken?: StripeTestCardToken
) {
  const existing = await prisma.userSubscription.findUnique({
    where: { id: subscriptionId },
    include: { plan: true },
  });

  if (!existing || existing.userId !== userId) {
    throw new AppError('Subscription not found', 404);
  }

  if (existing.status === SubscriptionStatus.ACTIVE) {
    return {
      ...(await formatSubscription(existing)),
      failureReason: undefined,
    };
  }

  if (outcome === 'CANCELLED') {
    const cancelled = await prisma.userSubscription.update({
      where: { id: existing.id },
      data: { status: SubscriptionStatus.CANCELLED },
      include: { plan: true },
    });
    return {
      ...(await formatSubscription(cancelled)),
      failureReason: undefined,
    };
  }

  const paymentRes = await confirmTestPaymentIntent(
    existing.stripePaymentIntentId ?? `pi_test_sub_${existing.id}`,
    outcome,
    paymentMethodToken
  );

  if (paymentRes.outcome === 'SUCCEEDED') {
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + existing.plan.durationDays * 24 * 60 * 60 * 1000
    );
    const updated = await prisma.userSubscription.update({
      where: { id: existing.id },
      data: {
        status: SubscriptionStatus.ACTIVE,
        startsAt: now,
        expiresAt,
      },
      include: { plan: true },
    });
    return {
      ...(await formatSubscription(updated)),
      failureReason: undefined,
    };
  }

  return {
    ...(await formatSubscription(existing)),
    failureReason:
      paymentRes.failureReason ??
      'Your card was declined by Stripe. Please try another card.',
  };
}

export async function cancelUserSubscription(
  userId: string,
  subscriptionId: string
) {
  const existing = await prisma.userSubscription.findUnique({
    where: { id: subscriptionId },
    include: { plan: true },
  });

  if (!existing || existing.userId !== userId) {
    throw new AppError('Subscription not found', 404);
  }

  const cancelled = await prisma.userSubscription.update({
    where: { id: existing.id },
    data: { status: SubscriptionStatus.CANCELLED },
    include: { plan: true },
  });

  return formatSubscription(cancelled);
}

export async function updateSubscriptionPlan(
  planId: string,
  input: UpdateSubscriptionPlanInput
) {
  const existing = await prisma.subscriptionPlan.findUnique({
    where: { id: planId },
  });
  if (!existing) {
    throw new AppError('Subscription plan not found', 404);
  }

  return prisma.subscriptionPlan.update({
    where: { id: planId },
    data: input,
  });
}

export async function listAllSubscriptionsForAdmin() {
  const now = new Date();
  await prisma.userSubscription.updateMany({
    where: {
      status: SubscriptionStatus.ACTIVE,
      expiresAt: { lt: now },
    },
    data: { status: SubscriptionStatus.EXPIRED },
  });

  const subs = await prisma.userSubscription.findMany({
    include: {
      plan: true,
      user: { select: { id: true, fullName: true, email: true } },
    },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    take: 100,
  });

  return subs.map((sub) => ({
    id: sub.id,
    passCode: sub.passCode,
    status: sub.status,
    tripsLimit: sub.tripsLimit,
    tripsUsed: sub.tripsUsed,
    tripsRemaining: Math.max(0, sub.tripsLimit - sub.tripsUsed),
    isCheckedIn: Boolean(sub.isCheckedIn),
    lastCheckedInAt: sub.lastCheckedInAt ?? null,
    amountPaid: sub.amountPaid,
    currency: sub.currency,
    startsAt: sub.startsAt,
    expiresAt: sub.expiresAt,
    createdAt: sub.createdAt,
    user: sub.user,
    plan: sub.plan,
  }));
}
