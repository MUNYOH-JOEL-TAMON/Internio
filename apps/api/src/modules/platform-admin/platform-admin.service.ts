import { CompanyStatus, SubscriptionStatus, UserAccountStatus } from '@prisma/client';
import {
  buildPaginationMeta,
  ERROR_CODES,
  type AuditLogEntryDto,
  type CreatePlatformPlanInput,
  type PlatformCompanySummaryDto,
  type PlatformNotificationDto,
  type PlatformProductDto,
  type PlatformStatsDto,
  type ProductModuleCode,
  type UpdateCompanyStatusInput,
  type UpdateProductTrialPolicyInput,
} from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { prisma } from '../../lib/prisma.js';
import { recordAuditLog } from '../audit/audit.service.js';

export async function getPlatformStats(): Promise<PlatformStatsDto> {
  const [
    totalCompanies,
    activeCompanies,
    suspendedCompanies,
    totalVerifiedUsers,
    trialingSubscriptions,
    activeSubscriptions,
    expiredSubscriptions,
    unreadPlatformNotifications,
  ] = await Promise.all([
    prisma.company.count(),
    prisma.company.count({ where: { status: CompanyStatus.ACTIVE } }),
    prisma.company.count({ where: { status: CompanyStatus.SUSPENDED } }),
    prisma.user.count({
      where: { accountStatus: UserAccountStatus.ACTIVE, emailVerifiedAt: { not: null } },
    }),
    prisma.companySubscription.count({ where: { status: SubscriptionStatus.TRIALING } }),
    prisma.companySubscription.count({ where: { status: SubscriptionStatus.ACTIVE } }),
    prisma.companySubscription.count({ where: { status: SubscriptionStatus.EXPIRED } }),
    prisma.notification.count({ where: { targetPlatformAdmin: true, readAt: null } }),
  ]);

  return {
    totalCompanies,
    activeCompanies,
    suspendedCompanies,
    totalVerifiedUsers,
    trialingSubscriptions,
    activeSubscriptions,
    expiredSubscriptions,
    unreadPlatformNotifications,
  };
}

export async function listPlatformCompanies(page = 1, pageSize = 20) {
  const skip = (page - 1) * pageSize;

  const [companies, totalItems] = await Promise.all([
    prisma.company.findMany({
      skip,
      take: pageSize,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { memberships: true } },
        subscriptions: {
          include: { product: { select: { code: true } } },
        },
      },
    }),
    prisma.company.count(),
  ]);

  const items: PlatformCompanySummaryDto[] = companies.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    status: c.status,
    defaultTimezone: c.defaultTimezone,
    memberCount: c._count.memberships,
    subscriptionStatuses: c.subscriptions.map((s) => ({
      productCode: s.product.code,
      status: s.status,
    })),
    verifiedAt: c.verifiedAt ? c.verifiedAt.toISOString() : null,
    createdAt: c.createdAt.toISOString(),
  }));

  return {
    items,
    meta: buildPaginationMeta(page, pageSize, totalItems),
  };
}

export async function updatePlatformCompanyStatus(
  companyId: string,
  input: UpdateCompanyStatusInput,
  actorUserId: string,
): Promise<PlatformCompanySummaryDto> {
  const existing = await prisma.company.findUnique({
    where: { id: companyId },
    include: {
      _count: { select: { memberships: true } },
      subscriptions: { include: { product: { select: { code: true } } } },
    },
  });

  if (!existing) {
    throw new AppError('Company not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const nextStatus = input.status === 'SUSPENDED' ? CompanyStatus.SUSPENDED : CompanyStatus.ACTIVE;

  const updated = await prisma.$transaction(async (tx) => {
    const company = await tx.company.update({
      where: { id: companyId },
      data: { status: nextStatus },
      include: {
        _count: { select: { memberships: true } },
        subscriptions: { include: { product: { select: { code: true } } } },
      },
    });

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        action: 'platform.company_status_changed',
        resourceType: 'company',
        resourceId: companyId,
        beforeState: { status: existing.status },
        afterState: { status: nextStatus, reason: input.reason ?? null },
      },
      tx,
    );

    return company;
  });

  return {
    id: updated.id,
    name: updated.name,
    slug: updated.slug,
    status: updated.status,
    defaultTimezone: updated.defaultTimezone,
    memberCount: updated._count.memberships,
    subscriptionStatuses: updated.subscriptions.map((s) => ({
      productCode: s.product.code,
      status: s.status,
    })),
    verifiedAt: updated.verifiedAt ? updated.verifiedAt.toISOString() : null,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function listPlatformProducts(): Promise<PlatformProductDto[]> {
  const products = await prisma.product.findMany({
    include: {
      plans: {
        orderBy: { priceMinor: 'asc' },
      },
    },
    orderBy: { code: 'asc' },
  });

  return products.map((p) => ({
    id: p.id,
    code: p.code as ProductModuleCode,
    name: p.name,
    description: p.description,
    trialEnabled: p.trialEnabled,
    trialDays: p.trialDays,
    isActive: p.isActive,
    plans: p.plans.map((pl) => ({
      id: pl.id,
      code: pl.code,
      name: pl.name,
      billingCycle: pl.billingCycle,
      priceMinor: pl.priceMinor,
      currency: pl.currency,
      isTrialDefault: pl.isTrialDefault,
    })),
  }));
}

export async function updateProductTrialPolicy(
  productCode: string,
  input: UpdateProductTrialPolicyInput,
  actorUserId: string,
): Promise<PlatformProductDto> {
  const existing = await prisma.product.findUnique({
    where: { code: productCode },
    include: { plans: true },
  });

  if (!existing) {
    throw new AppError('Product not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const product = await tx.product.update({
      where: { id: existing.id },
      data: {
        trialEnabled: input.trialEnabled,
        trialDays: input.trialDays,
      },
      include: { plans: { orderBy: { priceMinor: 'asc' } } },
    });

    await recordAuditLog(
      {
        actorUserId,
        action: 'platform.trial_policy_updated',
        resourceType: 'product',
        resourceId: product.code,
        beforeState: { trialEnabled: existing.trialEnabled, trialDays: existing.trialDays },
        afterState: { trialEnabled: product.trialEnabled, trialDays: product.trialDays },
      },
      tx,
    );

    return product;
  });

  return {
    id: updated.id,
    code: updated.code as ProductModuleCode,
    name: updated.name,
    description: updated.description,
    trialEnabled: updated.trialEnabled,
    trialDays: updated.trialDays,
    isActive: updated.isActive,
    plans: updated.plans.map((pl) => ({
      id: pl.id,
      code: pl.code,
      name: pl.name,
      billingCycle: pl.billingCycle,
      priceMinor: pl.priceMinor,
      currency: pl.currency,
      isTrialDefault: pl.isTrialDefault,
    })),
  };
}

export async function createPlatformPlan(input: CreatePlatformPlanInput, actorUserId: string) {
  const product = await prisma.product.findUnique({
    where: { code: input.productCode },
  });
  if (!product) {
    throw new AppError('Product not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const existingCode = await prisma.subscriptionPlan.findUnique({
    where: { productId_code: { productId: product.id, code: input.code } },
  });
  if (existingCode) {
    throw new AppError(
      'Plan code already exists for this product',
      409,
      ERROR_CODES.RESOURCE_CONFLICT,
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    const plan = await tx.subscriptionPlan.create({
      data: {
        productId: product.id,
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        billingCycle: input.billingCycle,
        priceMinor: input.priceMinor,
        currency: input.currency,
        isPublic: input.isPublic,
        isTrialDefault: input.isTrialDefault,
      },
    });

    await recordAuditLog(
      {
        actorUserId,
        action: 'platform.plan_created',
        resourceType: 'subscription_plan',
        resourceId: plan.id,
        afterState: { productCode: product.code, code: plan.code, priceMinor: plan.priceMinor },
      },
      tx,
    );

    return plan;
  });

  return created;
}

export async function listAuditLogs(params: {
  page?: number;
  pageSize?: number;
  action?: string;
  companyId?: string;
}) {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  const skip = (page - 1) * pageSize;

  const where = {
    ...(params.action ? { action: params.action } : {}),
    ...(params.companyId ? { companyId: params.companyId } : {}),
  };

  const [logs, totalItems] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.auditLog.count({ where }),
  ]);

  const items: AuditLogEntryDto[] = logs.map((l) => ({
    id: l.id,
    actorUserId: l.actorUserId,
    companyId: l.companyId,
    action: l.action,
    resourceType: l.resourceType,
    resourceId: l.resourceId,
    beforeState: l.beforeState,
    afterState: l.afterState,
    createdAt: l.createdAt.toISOString(),
  }));

  return {
    items,
    meta: buildPaginationMeta(page, pageSize, totalItems),
  };
}

export async function listPlatformNotifications(): Promise<PlatformNotificationDto[]> {
  const rows = await prisma.notification.findMany({
    where: { targetPlatformAdmin: true },
    orderBy: { createdAt: 'desc' },
    take: 25,
  });

  return rows.map((n) => ({
    id: n.id,
    companyId: n.companyId,
    type: n.type,
    title: n.title,
    message: n.message,
    readAt: n.readAt ? n.readAt.toISOString() : null,
    createdAt: n.createdAt.toISOString(),
  }));
}
