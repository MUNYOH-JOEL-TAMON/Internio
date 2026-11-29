import {
  BillingTransactionStatus,
  Prisma,
  SubscriptionEventType,
  SubscriptionStatus,
} from '@prisma/client';
import {
  ERROR_CODES,
  type CompanySubscriptionSummaryDto,
  type PlanSummaryDto,
  type ProductModuleCode,
  type SubscriptionStatusDto,
} from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { prisma } from '../../lib/prisma.js';

export async function activateInitialTrialsForCompany(
  tx: Prisma.TransactionClient,
  companyId: string,
  actorUserId: string,
  billingEmail?: string,
): Promise<void> {
  await tx.billingAccount.upsert({
    where: { companyId },
    update: {},
    create: {
      companyId,
      billingEmail: billingEmail ?? null,
    },
  });

  const products = await tx.product.findMany({
    where: {
      isActive: true,
      trialEnabled: true,
    },
    include: {
      plans: {
        where: { isActive: true, isTrialDefault: true },
        take: 1,
      },
    },
  });

  const now = new Date();

  for (const product of products) {
    const defaultPlan = product.plans[0];
    if (!defaultPlan) continue;

    const existingSub = await tx.companySubscription.findUnique({
      where: {
        companyId_productId: {
          companyId,
          productId: product.id,
        },
      },
    });
    if (existingSub) continue;

    const trialEndsAt = new Date(now.getTime() + product.trialDays * 24 * 60 * 60 * 1000);

    const createdSub = await tx.companySubscription.create({
      data: {
        companyId,
        productId: product.id,
        planId: defaultPlan.id,
        status: SubscriptionStatus.TRIALING,
        trialStartsAt: now,
        trialEndsAt,
      },
    });

    await tx.subscriptionEvent.create({
      data: {
        companySubscriptionId: createdSub.id,
        companyId,
        eventType: SubscriptionEventType.TRIAL_STARTED,
        actorUserId,
        metadata: {
          productCode: product.code,
          planCode: defaultPlan.code,
          trialDays: product.trialDays,
        },
      },
    });
  }
}

export async function expireDueTrials(referenceTime = new Date()): Promise<number> {
  const dueSubs = await prisma.companySubscription.findMany({
    where: {
      status: SubscriptionStatus.TRIALING,
      trialEndsAt: { lte: referenceTime },
    },
  });

  if (dueSubs.length === 0) return 0;

  await prisma.$transaction(async (tx) => {
    for (const sub of dueSubs) {
      const updated = await tx.companySubscription.updateMany({
        where: {
          id: sub.id,
          status: SubscriptionStatus.TRIALING,
        },
        data: {
          status: SubscriptionStatus.EXPIRED,
        },
      });

      if (updated.count === 1) {
        await tx.subscriptionEvent.create({
          data: {
            companySubscriptionId: sub.id,
            companyId: sub.companyId,
            eventType: SubscriptionEventType.TRIAL_EXPIRED,
            metadata: { expiredAt: referenceTime.toISOString() },
          },
        });
      }
    }
  });

  return dueSubs.length;
}

export async function getCompanySubscriptions(
  companyId: string,
): Promise<CompanySubscriptionSummaryDto[]> {
  await expireDueTrials();

  const subs = await prisma.companySubscription.findMany({
    where: { companyId },
    include: {
      product: true,
      plan: {
        include: { features: true },
      },
      usage: true,
    },
    orderBy: { product: { code: 'asc' } },
  });

  return subs.map((sub) => ({
    id: sub.id,
    productCode: sub.product.code as ProductModuleCode,
    productName: sub.product.name,
    planId: sub.planId,
    planCode: sub.plan.code,
    planName: sub.plan.name,
    status: sub.status as SubscriptionStatusDto,
    trialStartsAt: sub.trialStartsAt ? sub.trialStartsAt.toISOString() : null,
    trialEndsAt: sub.trialEndsAt ? sub.trialEndsAt.toISOString() : null,
    currentPeriodStart: sub.currentPeriodStart ? sub.currentPeriodStart.toISOString() : null,
    currentPeriodEnd: sub.currentPeriodEnd ? sub.currentPeriodEnd.toISOString() : null,
    features: sub.plan.features.map((f) => ({
      featureKey: f.featureKey,
      isEnabled: f.isEnabled,
      limitValue: f.limitValue,
    })),
    usage: sub.usage.map((u) => ({
      metricKey: u.metricKey,
      currentCount: u.currentCount,
    })),
  }));
}

export async function listAvailablePlans(): Promise<PlanSummaryDto[]> {
  const plans = await prisma.subscriptionPlan.findMany({
    where: {
      isActive: true,
      isPublic: true,
      product: { isActive: true },
    },
    include: {
      product: true,
      features: true,
    },
    orderBy: [{ product: { code: 'asc' } }, { priceMinor: 'asc' }],
  });

  return plans.map((p) => ({
    id: p.id,
    productCode: p.product.code as ProductModuleCode,
    productName: p.product.name,
    code: p.code,
    name: p.name,
    description: p.description,
    billingCycle: p.billingCycle,
    priceMinor: p.priceMinor,
    currency: p.currency,
    isTrialDefault: p.isTrialDefault,
    features: p.features.map((f) => ({
      featureKey: f.featureKey,
      isEnabled: f.isEnabled,
      limitValue: f.limitValue,
    })),
  }));
}

export async function selectOrUpgradeModulePlan(
  companyId: string,
  moduleCode: string,
  planId: string,
  actorUserId: string,
): Promise<CompanySubscriptionSummaryDto> {
  const product = await prisma.product.findUnique({
    where: { code: moduleCode },
  });

  if (!product || !product.isActive) {
    throw new AppError('Module product not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const plan = await prisma.subscriptionPlan.findFirst({
    where: {
      id: planId,
      productId: product.id,
      isActive: true,
    },
    include: { features: true },
  });

  if (!plan) {
    throw new AppError(
      'Selected plan does not belong to this module',
      400,
      ERROR_CODES.VALIDATION_ERROR,
    );
  }

  const now = new Date();
  const periodDays = plan.billingCycle === 'ANNUAL' ? 365 : 30;
  const periodEnd = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);

  const updatedSub = await prisma.$transaction(async (tx) => {
    const billingAccount = await tx.billingAccount.upsert({
      where: { companyId },
      update: {},
      create: { companyId },
    });

    const existing = await tx.companySubscription.findUnique({
      where: {
        companyId_productId: {
          companyId,
          productId: product.id,
        },
      },
    });

    const sub = existing
      ? await tx.companySubscription.update({
          where: { id: existing.id },
          data: {
            planId: plan.id,
            status: SubscriptionStatus.ACTIVE,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
            cancelledAt: null,
          },
          include: { product: true, plan: { include: { features: true } }, usage: true },
        })
      : await tx.companySubscription.create({
          data: {
            companyId,
            productId: product.id,
            planId: plan.id,
            status: SubscriptionStatus.ACTIVE,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
          },
          include: { product: true, plan: { include: { features: true } }, usage: true },
        });

    await tx.billingTransaction.create({
      data: {
        billingAccountId: billingAccount.id,
        companyId,
        companySubscriptionId: sub.id,
        provider: 'manual_stub',
        amountMinor: plan.priceMinor,
        currency: plan.currency,
        status: BillingTransactionStatus.SUCCEEDED,
        description: `Activated ${product.name} (${plan.name})`,
      },
    });

    await tx.subscriptionEvent.create({
      data: {
        companySubscriptionId: sub.id,
        companyId,
        eventType: existing
          ? SubscriptionEventType.PLAN_CHANGED
          : SubscriptionEventType.ACTIVATED,
        actorUserId,
        metadata: {
          productCode: product.code,
          planCode: plan.code,
          priceMinor: plan.priceMinor,
        },
      },
    });

    return sub;
  });

  return {
    id: updatedSub.id,
    productCode: updatedSub.product.code as ProductModuleCode,
    productName: updatedSub.product.name,
    planId: updatedSub.planId,
    planCode: updatedSub.plan.code,
    planName: updatedSub.plan.name,
    status: updatedSub.status as SubscriptionStatusDto,
    trialStartsAt: updatedSub.trialStartsAt ? updatedSub.trialStartsAt.toISOString() : null,
    trialEndsAt: updatedSub.trialEndsAt ? updatedSub.trialEndsAt.toISOString() : null,
    currentPeriodStart: updatedSub.currentPeriodStart
      ? updatedSub.currentPeriodStart.toISOString()
      : null,
    currentPeriodEnd: updatedSub.currentPeriodEnd
      ? updatedSub.currentPeriodEnd.toISOString()
      : null,
    features: updatedSub.plan.features.map((f) => ({
      featureKey: f.featureKey,
      isEnabled: f.isEnabled,
      limitValue: f.limitValue,
    })),
    usage: updatedSub.usage.map((u) => ({
      metricKey: u.metricKey,
      currentCount: u.currentCount,
    })),
  };
}

export interface EntitlementOptions {
  featureKey?: string;
  usageMetricKey?: string;
  limitFeatureKey?: string;
  requestedIncrement?: number;
}

export async function evaluateModuleEntitlement(
  companyId: string,
  productCode: ProductModuleCode,
  options: EntitlementOptions = {},
): Promise<void> {
  const subscription = await prisma.companySubscription.findFirst({
    where: {
      companyId,
      product: { code: productCode },
    },
    include: {
      plan: { include: { features: true } },
      usage: true,
    },
  });

  if (!subscription) {
    throw new AppError(
      `${productCode} subscription is not active for this company`,
      403,
      ERROR_CODES.MODULE_NOT_ACTIVE,
    );
  }

  const now = new Date();
  if (
    subscription.status === SubscriptionStatus.TRIALING &&
    subscription.trialEndsAt &&
    subscription.trialEndsAt <= now
  ) {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.companySubscription.updateMany({
        where: { id: subscription.id, status: SubscriptionStatus.TRIALING },
        data: { status: SubscriptionStatus.EXPIRED },
      });
      if (updated.count === 1) {
        await tx.subscriptionEvent.create({
          data: {
            companySubscriptionId: subscription.id,
            companyId,
            eventType: SubscriptionEventType.TRIAL_EXPIRED,
            metadata: { expiredAt: now.toISOString() },
          },
        });
      }
    });

    throw new AppError(
      `${productCode} trial has expired. Please upgrade to continue.`,
      403,
      ERROR_CODES.MODULE_NOT_ACTIVE,
    );
  }

  const allowedStatuses: SubscriptionStatus[] = [
    SubscriptionStatus.TRIALING,
    SubscriptionStatus.ACTIVE,
  ];
  if (!allowedStatuses.includes(subscription.status)) {
    throw new AppError(
      `${productCode} subscription is ${subscription.status.toLowerCase()}`,
      403,
      ERROR_CODES.MODULE_NOT_ACTIVE,
    );
  }

  if (options.featureKey) {
    const feat = subscription.plan.features.find((f) => f.featureKey === options.featureKey);
    if (!feat || !feat.isEnabled) {
      throw new AppError(
        `Feature ${options.featureKey} is not included in the current plan`,
        403,
        ERROR_CODES.MODULE_NOT_ACTIVE,
      );
    }
  }

  if (options.usageMetricKey) {
    const limitKey = options.limitFeatureKey ?? `max_${options.usageMetricKey}`;
    const limitFeature = subscription.plan.features.find((f) => f.featureKey === limitKey);
    if (limitFeature && limitFeature.limitValue !== null) {
      const usageRow = subscription.usage.find((u) => u.metricKey === options.usageMetricKey);
      const currentCount = usageRow?.currentCount ?? 0;
      const nextCount = currentCount + (options.requestedIncrement ?? 1);
      if (nextCount > limitFeature.limitValue) {
        throw new AppError(
          `Usage limit reached for ${options.usageMetricKey} (${limitFeature.limitValue})`,
          403,
          ERROR_CODES.USAGE_LIMIT_REACHED,
        );
      }
    }
  }
}
