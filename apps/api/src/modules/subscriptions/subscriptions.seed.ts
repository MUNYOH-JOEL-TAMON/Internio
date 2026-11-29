import { BillingCycle, PrismaClient } from '@prisma/client';

interface PlanSeed {
  code: string;
  name: string;
  description: string;
  billingCycle: BillingCycle;
  priceMinor: number;
  currency: string;
  isTrialDefault: boolean;
  features: Array<{ featureKey: string; isEnabled: boolean; limitValue: number | null }>;
}

interface ProductSeed {
  code: string;
  name: string;
  description: string;
  isIndependentlyPurchasable: boolean;
  isOptionalCapability: boolean;
  trialEnabled: boolean;
  trialDays: number;
  plans: PlanSeed[];
}

export const PRODUCT_CATALOG: ProductSeed[] = [
  {
    code: 'INTERN_MANAGEMENT',
    name: 'Intern Management',
    description: 'End-to-end internship programmes from invitation to final evaluation.',
    isIndependentlyPurchasable: true,
    isOptionalCapability: false,
    trialEnabled: true,
    trialDays: 14,
    plans: [
      {
        code: 'INTERN_STARTER',
        name: 'Intern Starter',
        description: 'Core internship tracking for growing teams.',
        billingCycle: BillingCycle.MONTHLY,
        priceMinor: 15000,
        currency: 'XAF',
        isTrialDefault: true,
        features: [
          { featureKey: 'intern.onboarding', isEnabled: true, limitValue: null },
          { featureKey: 'intern.daily_activities', isEnabled: true, limitValue: null },
          { featureKey: 'intern.evaluations', isEnabled: true, limitValue: null },
          { featureKey: 'max_active_interns', isEnabled: true, limitValue: 25 },
        ],
      },
      {
        code: 'INTERN_GROWTH',
        name: 'Intern Growth',
        description: 'Expanded capacity for multi-cohort internship programmes.',
        billingCycle: BillingCycle.MONTHLY,
        priceMinor: 45000,
        currency: 'XAF',
        isTrialDefault: false,
        features: [
          { featureKey: 'intern.onboarding', isEnabled: true, limitValue: null },
          { featureKey: 'intern.daily_activities', isEnabled: true, limitValue: null },
          { featureKey: 'intern.evaluations', isEnabled: true, limitValue: null },
          { featureKey: 'max_active_interns', isEnabled: true, limitValue: 250 },
        ],
      },
    ],
  },
  {
    code: 'EMPLOYEE_MANAGEMENT',
    name: 'Employee Management',
    description: 'Ongoing workforce lifecycle, leave ledgers, and performance cycles.',
    isIndependentlyPurchasable: true,
    isOptionalCapability: false,
    trialEnabled: true,
    trialDays: 14,
    plans: [
      {
        code: 'EMPLOYEE_STARTER',
        name: 'Employee Starter',
        description: 'Core employee records, leave requests, and performance reviews.',
        billingCycle: BillingCycle.MONTHLY,
        priceMinor: 25000,
        currency: 'XAF',
        isTrialDefault: true,
        features: [
          { featureKey: 'employee.records', isEnabled: true, limitValue: null },
          { featureKey: 'employee.leave', isEnabled: true, limitValue: null },
          { featureKey: 'employee.performance', isEnabled: true, limitValue: null },
          { featureKey: 'max_active_employees', isEnabled: true, limitValue: 25 },
        ],
      },
      {
        code: 'EMPLOYEE_GROWTH',
        name: 'Employee Growth',
        description: 'Expanded workforce capacity and advanced leave/performance policies.',
        billingCycle: BillingCycle.MONTHLY,
        priceMinor: 65000,
        currency: 'XAF',
        isTrialDefault: false,
        features: [
          { featureKey: 'employee.records', isEnabled: true, limitValue: null },
          { featureKey: 'employee.leave', isEnabled: true, limitValue: null },
          { featureKey: 'employee.performance', isEnabled: true, limitValue: null },
          { featureKey: 'max_active_employees', isEnabled: true, limitValue: 250 },
        ],
      },
    ],
  },
  {
    code: 'BRANCH_MANAGEMENT',
    name: 'Branch Management',
    description: 'Optional multi-office administration, local timezones, and geofencing.',
    isIndependentlyPurchasable: false,
    isOptionalCapability: true,
    trialEnabled: true,
    trialDays: 14,
    plans: [
      {
        code: 'BRANCH_STANDARD',
        name: 'Branch Standard',
        description: 'Up to 5 active branches with branch-scoped admins and geofences.',
        billingCycle: BillingCycle.MONTHLY,
        priceMinor: 0,
        currency: 'XAF',
        isTrialDefault: true,
        features: [
          { featureKey: 'branches.enabled', isEnabled: true, limitValue: null },
          { featureKey: 'max_branches', isEnabled: true, limitValue: 5 },
        ],
      },
    ],
  },
];

export async function seedSubscriptionCatalog(prismaClient: PrismaClient): Promise<void> {
  for (const prodSeed of PRODUCT_CATALOG) {
    const product = await prismaClient.product.upsert({
      where: { code: prodSeed.code },
      update: {
        name: prodSeed.name,
        description: prodSeed.description,
        isIndependentlyPurchasable: prodSeed.isIndependentlyPurchasable,
        isOptionalCapability: prodSeed.isOptionalCapability,
        trialEnabled: prodSeed.trialEnabled,
        trialDays: prodSeed.trialDays,
        isActive: true,
      },
      create: {
        code: prodSeed.code,
        name: prodSeed.name,
        description: prodSeed.description,
        isIndependentlyPurchasable: prodSeed.isIndependentlyPurchasable,
        isOptionalCapability: prodSeed.isOptionalCapability,
        trialEnabled: prodSeed.trialEnabled,
        trialDays: prodSeed.trialDays,
        isActive: true,
      },
    });

    for (const planSeed of prodSeed.plans) {
      const plan = await prismaClient.subscriptionPlan.upsert({
        where: {
          productId_code: {
            productId: product.id,
            code: planSeed.code,
          },
        },
        update: {
          name: planSeed.name,
          description: planSeed.description,
          billingCycle: planSeed.billingCycle,
          priceMinor: planSeed.priceMinor,
          currency: planSeed.currency,
          isTrialDefault: planSeed.isTrialDefault,
          isActive: true,
        },
        create: {
          productId: product.id,
          code: planSeed.code,
          name: planSeed.name,
          description: planSeed.description,
          billingCycle: planSeed.billingCycle,
          priceMinor: planSeed.priceMinor,
          currency: planSeed.currency,
          isTrialDefault: planSeed.isTrialDefault,
          isActive: true,
        },
      });

      for (const feat of planSeed.features) {
        await prismaClient.planFeature.upsert({
          where: {
            planId_featureKey: {
              planId: plan.id,
              featureKey: feat.featureKey,
            },
          },
          update: {
            isEnabled: feat.isEnabled,
            limitValue: feat.limitValue,
          },
          create: {
            planId: plan.id,
            featureKey: feat.featureKey,
            isEnabled: feat.isEnabled,
            limitValue: feat.limitValue,
          },
        });
      }
    }
  }
}
