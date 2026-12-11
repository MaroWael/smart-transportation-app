// ---------------------------------------------------------------
// Smart Transportation — Official Egyptian Metro & Ring Road BRT Rules Seed
// ---------------------------------------------------------------

import { PrismaClient, RuleCategory } from '@prisma/client';

const prisma = new PrismaClient();

const INITIAL_RULES: Array<{
  category: RuleCategory;
  title: string;
  description: string;
  fineAmount?: string | null;
  sortOrder: number;
}> = [
  // ---- CAIRO METRO RULES (NAT) ----
  {
    category: RuleCategory.METRO_RULE,
    title: 'Strictly Non-Refundable Tickets',
    description:
      'Single-journey Cairo Metro tickets are non-refundable and cannot be returned or exchanged for cash once issued, per National Authority for Tunnels (NAT) regulations.',
    sortOrder: 1,
  },
  {
    category: RuleCategory.METRO_RULE,
    title: 'Single Continuous Journey (2-Hour Gate Limit)',
    description:
      'Each QR pass is valid for one passenger (Check-In at entry, Check-Out at exit). Staying inside the paid metro gate area for more than 2 hours without exiting incurs a fine.',
    sortOrder: 2,
  },
  {
    category: RuleCategory.METRO_RULE,
    title: 'Free Interchanges Across Lines 1, 2 & 3',
    description:
      'Transfer freely at Al-Shohadaa, Sadat, Attaba, Nasser, and Cairo University without exiting turnstiles, provided total stations remain within your purchased ticket tier.',
    sortOrder: 3,
  },
  {
    category: RuleCategory.METRO_RULE,
    title: '4-Zone Station-Tier Pricing',
    description:
      'Cairo Metro uses 4 station tiers: 1–9 stations, 10–16 stations, 17–23 stations, and 24+ stations. Unused QR passes expire 24 hours after purchase and are non-transferable.',
    sortOrder: 4,
  },

  // ---- EGYPTIAN RING ROAD BRT RULES ----
  {
    category: RuleCategory.BRT_RULE,
    title: 'Official Ring Road Station Boarding Only',
    description:
      'Egyptian Ring Road BRT buses operate in dedicated lanes and stop exclusively at official elevated stations. Boarding or alighting outside stations is strictly prohibited.',
    sortOrder: 1,
  },
  {
    category: RuleCategory.BRT_RULE,
    title: 'Pre-Boarding Gate Validation & Non-Refundable',
    description:
      'Validate your QR pass at the BRT station gate before boarding and upon exit. BRT tickets are single-use, non-refundable, and valid for 24 hours from issue.',
    sortOrder: 2,
  },
  {
    category: RuleCategory.BRT_RULE,
    title: 'Official BRT Station-Tier Fares',
    description:
      'Ring Road BRT Phase 1 & Phase 2 use 3 official station tiers: 1–4 stops (5 EGP), 5–9 stops (10 EGP), and 10+ stops (15 EGP).',
    sortOrder: 3,
  },
  {
    category: RuleCategory.BRT_RULE,
    title: 'Onboard Safety & Priority Seating',
    description:
      'Keep automatic doors clear at all times, observe priority seating for seniors and people with disabilities, and refrain from smoking or eating inside BRT vehicles.',
    sortOrder: 4,
  },

  // ---- OFFICIAL NAT FINES & PENALTIES ----
  {
    category: RuleCategory.FINE,
    title: 'Riding Without a Valid Ticket',
    description:
      'Issued by station inspectors for fare evasion, expired QR passes, or failing to present a valid ticket during inspection.',
    fineAmount: '100 EGP',
    sortOrder: 1,
  },
  {
    category: RuleCategory.FINE,
    title: 'Exceeding Purchased Station Zone',
    description:
      'Applied when exiting at a station beyond the stop-tier limit covered by your ticket.',
    fineAmount: '50 EGP',
    sortOrder: 2,
  },
  {
    category: RuleCategory.FINE,
    title: 'Exceeding 2-Hour Gate Stay Window',
    description:
      'Applied when remaining inside the paid metro gate area beyond the permitted 2-hour journey window without exiting.',
    fineAmount: '50 EGP',
    sortOrder: 3,
  },
  {
    category: RuleCategory.FINE,
    title: 'Smoking, Peddling or Safety Violations',
    description:
      'Smoking in stations or trains, unauthorized selling, obstructing train doors, crossing tracks, or tampering with safety equipment.',
    fineAmount: '250 EGP',
    sortOrder: 4,
  },
  {
    category: RuleCategory.FINE,
    title: 'Causing Train Schedule Delays',
    description:
      'Punitive fine charged per minute of service disruption caused by passenger misconduct.',
    fineAmount: '300 EGP / min',
    sortOrder: 5,
  },
];

async function main(): Promise<void> {
  for (const rule of INITIAL_RULES) {
    await prisma.transitRule.upsert({
      where: {
        category_title: {
          category: rule.category,
          title: rule.title,
        },
      },
      create: {
        category: rule.category,
        title: rule.title,
        description: rule.description,
        fineAmount: rule.fineAmount ?? null,
        sortOrder: rule.sortOrder,
        isActive: true,
      },
      update: {
        description: rule.description,
        fineAmount: rule.fineAmount ?? null,
        sortOrder: rule.sortOrder,
        isActive: true,
      },
    });
  }

  console.log(`✅  Seeded ${INITIAL_RULES.length} official Egyptian Metro & BRT rules.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
