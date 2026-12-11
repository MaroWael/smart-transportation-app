// ---------------------------------------------------------------
// Smart Transportation — Official Egyptian Transit Rules Service
// ---------------------------------------------------------------

import { RuleCategory } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../middlewares/error.middleware';

export async function listTransitRules(includeInactive = false) {
  return prisma.transitRule.findMany({
    where: includeInactive ? undefined : { isActive: true },
    orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
}

export async function createTransitRule(input: {
  category: RuleCategory;
  title: string;
  description: string;
  fineAmount?: string | null;
  sortOrder?: number;
}) {
  return prisma.transitRule.create({
    data: {
      category: input.category,
      title: input.title.trim(),
      description: input.description.trim(),
      fineAmount: input.fineAmount?.trim() ? input.fineAmount.trim() : null,
      sortOrder: input.sortOrder ?? 99,
      isActive: true,
    },
  });
}

export async function updateTransitRule(
  ruleId: string,
  input: {
    category?: RuleCategory;
    title?: string;
    description?: string;
    fineAmount?: string | null;
    sortOrder?: number;
    isActive?: boolean;
  }
) {
  const existing = await prisma.transitRule.findUnique({
    where: { id: ruleId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError('Transit rule not found', 404);
  }

  return prisma.transitRule.update({
    where: { id: ruleId },
    data: {
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.description !== undefined
        ? { description: input.description.trim() }
        : {}),
      ...(input.fineAmount !== undefined
        ? {
            fineAmount: input.fineAmount?.trim()
              ? input.fineAmount.trim()
              : null,
          }
        : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
}

export async function deleteTransitRule(ruleId: string) {
  const existing = await prisma.transitRule.findUnique({
    where: { id: ruleId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError('Transit rule not found', 404);
  }

  await prisma.transitRule.delete({ where: { id: ruleId } });
  return { id: ruleId, deleted: true };
}
