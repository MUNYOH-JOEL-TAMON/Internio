import { BranchStatus, Prisma } from '@prisma/client';
import {
  ERROR_CODES,
  formatInTimezone,
  getEffectiveTimezone,
  getLocalDateString,
  type BranchDashboardDto,
  type BranchLocationDto,
  type BranchSummaryDto,
  type CreateBranchInput,
  type CreateBranchLocationInput,
  type UpdateBranchInput,
  type UpdateBranchLocationInput,
  type WorkingScheduleDto,
} from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { prisma } from '../../lib/prisma.js';
import type { RbacRequestContext } from '../../middleware/authorizePermission.js';
import { recordAuditLog } from '../audit/audit.service.js';

function assertBranchScope(rbac: RbacRequestContext, branchId: string): void {
  if (!rbac.isCompanyWide && !rbac.assignedBranchIds.includes(branchId)) {
    throw new AppError(
      'You do not have access to this branch',
      403,
      ERROR_CODES.BRANCH_SCOPE_VIOLATION,
    );
  }
}

function mapLocation(loc: {
  id: string;
  branchId: string;
  companyId: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  timezone: string | null;
  isActive: boolean;
  createdAt: Date;
}): BranchLocationDto {
  return {
    id: loc.id,
    branchId: loc.branchId,
    companyId: loc.companyId,
    name: loc.name,
    address: loc.address,
    latitude: loc.latitude,
    longitude: loc.longitude,
    geofenceRadiusMeters: loc.geofenceRadiusMeters,
    timezone: loc.timezone,
    isActive: loc.isActive,
    createdAt: loc.createdAt.toISOString(),
  };
}

function mapBranch(
  b: {
    id: string;
    companyId: string;
    name: string;
    code: string;
    timezone: string | null;
    address: string | null;
    phone: string | null;
    email: string | null;
    workingSchedule: Prisma.JsonValue;
    status: BranchStatus;
    createdAt: Date;
    _count: { locations: number; branchMemberships: number };
  },
  companyDefaultTimezone: string,
): BranchSummaryDto {
  return {
    id: b.id,
    companyId: b.companyId,
    name: b.name,
    code: b.code,
    timezone: b.timezone,
    effectiveTimezone: getEffectiveTimezone(b.timezone, companyDefaultTimezone),
    address: b.address,
    phone: b.phone,
    email: b.email,
    workingSchedule: (b.workingSchedule as WorkingScheduleDto | null) ?? null,
    status: b.status,
    locationCount: b._count.locations,
    assignedMemberCount: b._count.branchMemberships,
    createdAt: b.createdAt.toISOString(),
  };
}

async function syncBranchUsageCount(
  tx: Prisma.TransactionClient,
  companyId: string,
): Promise<void> {
  const activeCount = await tx.branch.count({
    where: { companyId, status: BranchStatus.ACTIVE },
  });

  const branchSub = await tx.companySubscription.findFirst({
    where: { companyId, product: { code: 'BRANCH_MANAGEMENT' } },
    select: { id: true },
  });

  if (branchSub) {
    await tx.subscriptionUsage.upsert({
      where: {
        companySubscriptionId_metricKey: {
          companySubscriptionId: branchSub.id,
          metricKey: 'branches',
        },
      },
      update: { currentCount: activeCount },
      create: {
        companySubscriptionId: branchSub.id,
        companyId,
        metricKey: 'branches',
        currentCount: activeCount,
      },
    });
  }
}

export async function listBranches(
  companyId: string,
  companyDefaultTimezone: string,
  rbac: RbacRequestContext,
): Promise<BranchSummaryDto[]> {
  const where: Prisma.BranchWhereInput = {
    companyId,
    ...(rbac.isCompanyWide ? {} : { id: { in: rbac.assignedBranchIds } }),
  };

  const branches = await prisma.branch.findMany({
    where,
    include: {
      _count: {
        select: {
          locations: true,
          branchMemberships: { where: { effectiveTo: null } },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  return branches.map((b) => mapBranch(b, companyDefaultTimezone));
}

export async function createBranch(
  companyId: string,
  companyDefaultTimezone: string,
  input: CreateBranchInput,
  actorUserId: string,
): Promise<BranchSummaryDto> {
  const existingCode = await prisma.branch.findUnique({
    where: { companyId_code: { companyId, code: input.code } },
  });

  if (existingCode) {
    throw new AppError(
      `Branch code ${input.code} already exists in this company`,
      409,
      ERROR_CODES.RESOURCE_CONFLICT,
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    const branch = await tx.branch.create({
      data: {
        companyId,
        name: input.name,
        code: input.code,
        timezone: input.timezone ?? null,
        address: input.address ?? null,
        phone: input.phone ?? null,
        email: input.email || null,
        workingSchedule: input.workingSchedule
          ? (input.workingSchedule as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      },
      include: {
        _count: {
          select: {
            locations: true,
            branchMemberships: { where: { effectiveTo: null } },
          },
        },
      },
    });

    await syncBranchUsageCount(tx, companyId);

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId: branch.id,
        action: 'branch.created',
        resourceType: 'branch',
        resourceId: branch.id,
        afterState: { name: branch.name, code: branch.code, timezone: branch.timezone },
      },
      tx,
    );

    return branch;
  });

  return mapBranch(created, companyDefaultTimezone);
}

export async function getBranchById(
  companyId: string,
  companyDefaultTimezone: string,
  branchId: string,
  rbac: RbacRequestContext,
): Promise<BranchSummaryDto> {
  assertBranchScope(rbac, branchId);

  const branch = await prisma.branch.findFirst({
    where: { id: branchId, companyId },
    include: {
      _count: {
        select: {
          locations: true,
          branchMemberships: { where: { effectiveTo: null } },
        },
      },
    },
  });

  if (!branch) {
    throw new AppError('Branch not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  return mapBranch(branch, companyDefaultTimezone);
}

export async function updateBranch(
  companyId: string,
  companyDefaultTimezone: string,
  branchId: string,
  rbac: RbacRequestContext,
  input: UpdateBranchInput,
  actorUserId: string,
): Promise<BranchSummaryDto> {
  assertBranchScope(rbac, branchId);

  const existing = await prisma.branch.findFirst({
    where: { id: branchId, companyId },
  });

  if (!existing) {
    throw new AppError('Branch not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const branch = await tx.branch.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.email !== undefined ? { email: input.email || null } : {}),
        ...(input.workingSchedule !== undefined
          ? {
              workingSchedule: input.workingSchedule
                ? (input.workingSchedule as unknown as Prisma.InputJsonValue)
                : Prisma.JsonNull,
            }
          : {}),
        ...(input.status !== undefined ? { status: input.status as BranchStatus } : {}),
      },
      include: {
        _count: {
          select: {
            locations: true,
            branchMemberships: { where: { effectiveTo: null } },
          },
        },
      },
    });

    await syncBranchUsageCount(tx, companyId);

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId: branch.id,
        action: 'branch.updated',
        resourceType: 'branch',
        resourceId: branch.id,
        beforeState: { status: existing.status, timezone: existing.timezone },
        afterState: { status: branch.status, timezone: branch.timezone },
      },
      tx,
    );

    return branch;
  });

  return mapBranch(updated, companyDefaultTimezone);
}

export async function listBranchLocations(
  companyId: string,
  branchId: string,
  rbac: RbacRequestContext,
): Promise<BranchLocationDto[]> {
  assertBranchScope(rbac, branchId);

  const branch = await prisma.branch.findFirst({
    where: { id: branchId, companyId },
    select: { id: true },
  });

  if (!branch) {
    throw new AppError('Branch not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const locations = await prisma.branchLocation.findMany({
    where: { branchId, companyId },
    orderBy: { createdAt: 'asc' },
  });

  return locations.map(mapLocation);
}

export async function createBranchLocation(
  companyId: string,
  branchId: string,
  rbac: RbacRequestContext,
  input: CreateBranchLocationInput,
  actorUserId: string,
): Promise<BranchLocationDto> {
  assertBranchScope(rbac, branchId);

  const branch = await prisma.branch.findFirst({
    where: { id: branchId, companyId },
    select: { id: true },
  });

  if (!branch) {
    throw new AppError('Branch not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const created = await prisma.$transaction(async (tx) => {
    const loc = await tx.branchLocation.create({
      data: {
        branchId,
        companyId,
        name: input.name,
        address: input.address ?? null,
        latitude: input.latitude,
        longitude: input.longitude,
        geofenceRadiusMeters: input.geofenceRadiusMeters,
        timezone: input.timezone ?? null,
      },
    });

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId,
        action: 'branch_location.created',
        resourceType: 'branch_location',
        resourceId: loc.id,
        afterState: { name: loc.name, geofenceRadiusMeters: loc.geofenceRadiusMeters },
      },
      tx,
    );

    return loc;
  });

  return mapLocation(created);
}

export async function updateBranchLocation(
  companyId: string,
  branchId: string,
  locationId: string,
  rbac: RbacRequestContext,
  input: UpdateBranchLocationInput,
  actorUserId: string,
): Promise<BranchLocationDto> {
  assertBranchScope(rbac, branchId);

  const existing = await prisma.branchLocation.findFirst({
    where: { id: locationId, branchId, companyId },
  });

  if (!existing) {
    throw new AppError('Branch location not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const loc = await tx.branchLocation.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.latitude !== undefined ? { latitude: input.latitude } : {}),
        ...(input.longitude !== undefined ? { longitude: input.longitude } : {}),
        ...(input.geofenceRadiusMeters !== undefined
          ? { geofenceRadiusMeters: input.geofenceRadiusMeters }
          : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId,
        action: 'branch_location.updated',
        resourceType: 'branch_location',
        resourceId: loc.id,
        beforeState: {
          isActive: existing.isActive,
          geofenceRadiusMeters: existing.geofenceRadiusMeters,
        },
        afterState: { isActive: loc.isActive, geofenceRadiusMeters: loc.geofenceRadiusMeters },
      },
      tx,
    );

    return loc;
  });

  return mapLocation(updated);
}

export async function getBranchDashboard(
  companyId: string,
  companyDefaultTimezone: string,
  branchId: string,
  rbac: RbacRequestContext,
): Promise<BranchDashboardDto> {
  const [branch, locations] = await Promise.all([
    getBranchById(companyId, companyDefaultTimezone, branchId, rbac),
    listBranchLocations(companyId, branchId, rbac),
  ]);

  const now = new Date();
  return {
    branch,
    locations,
    localDate: getLocalDateString(now, branch.effectiveTimezone),
    localTimeFormatted: formatInTimezone(now, branch.effectiveTimezone),
  };
}
