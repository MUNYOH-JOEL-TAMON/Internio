import {
  EmploymentStatus,
  EmploymentType,
  LeaveRequestStatus,
  LeaveTransactionType,
  MembershipStatus,
  Prisma,
  UserAccountStatus,
  VerificationTokenType,
} from '@prisma/client';
import crypto from 'node:crypto';
import {
  ERROR_CODES,
  type CreateLeaveRequestInput,
  type CreateLeaveTypeInput,
  type CreatePerformanceCycleInput,
  type CreatePerformanceReviewInput,
  type EmployeeSummaryDto,
  type LeaveRequestDto,
  type PerformanceCycleDto,
  type RegisterEmployeeInput,
  type TransferEmployeeInput,
} from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import type { RbacRequestContext } from '../../middleware/authorizePermission.js';
import { queueAndDeliverEmail } from '../../services/email/email.service.js';
import { generateOpaqueToken, hashToken } from '../../utils/crypto.js';
import { recordAuditLog } from '../audit/audit.service.js';

const INVITATION_HOURS = 72;

async function syncActiveEmployeeUsage(
  tx: Prisma.TransactionClient,
  companyId: string,
): Promise<void> {
  const activeCount = await tx.employee.count({
    where: {
      companyId,
      employmentStatus: { in: [EmploymentStatus.ACTIVE, EmploymentStatus.ON_LEAVE] },
    },
  });

  const sub = await tx.companySubscription.findFirst({
    where: { companyId, product: { code: 'EMPLOYEE_MANAGEMENT' } },
    select: { id: true },
  });

  if (sub) {
    await tx.subscriptionUsage.upsert({
      where: {
        companySubscriptionId_metricKey: {
          companySubscriptionId: sub.id,
          metricKey: 'active_employees',
        },
      },
      update: { currentCount: activeCount },
      create: {
        companySubscriptionId: sub.id,
        companyId,
        metricKey: 'active_employees',
        currentCount: activeCount,
      },
    });
  }
}

export async function listEmployees(
  companyId: string,
  membershipId: string,
  rbac: RbacRequestContext,
): Promise<EmployeeSummaryDto[]> {
  const hasBranchRole = rbac.roles.some((r) => r.scopeType === 'ASSIGNED_BRANCHES');

  const employees = await prisma.employee.findMany({
    where: {
      companyId,
      ...(rbac.isCompanyWide
        ? {}
        : hasBranchRole
          ? { branchId: { in: rbac.assignedBranchIds } }
          : {
              OR: [{ companyMembershipId: membershipId }, { managerMembershipId: membershipId }],
            }),
    },
    orderBy: { createdAt: 'desc' },
  });

  const [memberships, branches] = await Promise.all([
    prisma.companyMembership.findMany({
      where: { companyId, id: { in: employees.map((e) => e.companyMembershipId) } },
      include: { user: { select: { firstName: true, lastName: true, email: true } } },
    }),
    prisma.branch.findMany({
      where: { companyId },
      select: { id: true, name: true },
    }),
  ]);

  const memMap = new Map(memberships.map((m) => [m.id, m]));
  const branchMap = new Map(branches.map((b) => [b.id, b.name]));

  return employees.map((emp) => {
    const mem = memMap.get(emp.companyMembershipId);
    return {
      id: emp.id,
      companyId: emp.companyId,
      companyMembershipId: emp.companyMembershipId,
      employeeCode: emp.employeeCode,
      firstName: mem?.user.firstName ?? '',
      lastName: mem?.user.lastName ?? '',
      email: mem?.user.email ?? '',
      jobTitle: emp.jobTitle,
      employmentType: emp.employmentType,
      employmentStatus: emp.employmentStatus,
      branchId: emp.branchId,
      branchName: emp.branchId ? (branchMap.get(emp.branchId) ?? null) : null,
      startDate: emp.startDate.toISOString().slice(0, 10),
    };
  });
}

export async function registerEmployee(
  companyId: string,
  input: RegisterEmployeeInput,
  actorUserId: string,
): Promise<EmployeeSummaryDto> {
  if (input.branchId) {
    const branch = await prisma.branch.findFirst({ where: { id: input.branchId, companyId } });
    if (!branch) {
      throw new AppError(
        'Branch does not belong to this company',
        403,
        ERROR_CODES.TENANT_SCOPE_VIOLATION,
      );
    }
  }

  const company = await prisma.company.findUniqueOrThrow({
    where: { id: companyId },
    select: { name: true },
  });
  const employeeRole = await prisma.role.findFirst({
    where: { companyId: null, code: 'EMPLOYEE' },
  });

  const existingUser = await prisma.user.findUnique({ where: { email: input.email } });
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + INVITATION_HOURS * 60 * 60 * 1000);
  const userAlreadyActivated = Boolean(
    existingUser &&
    existingUser.accountStatus === UserAccountStatus.ACTIVE &&
    existingUser.emailVerifiedAt,
  );

  const employeeCode =
    input.employeeCode ?? `EMP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const created = await prisma.$transaction(async (tx) => {
    const user =
      existingUser ??
      (await tx.user.create({
        data: {
          email: input.email,
          firstName: input.firstName,
          lastName: input.lastName,
          accountStatus: UserAccountStatus.PENDING_ACTIVATION,
        },
      }));

    let membership = await tx.companyMembership.findUnique({
      where: { userId_companyId: { userId: user.id, companyId } },
    });

    if (!membership) {
      membership = await tx.companyMembership.create({
        data: {
          userId: user.id,
          companyId,
          status: userAlreadyActivated ? MembershipStatus.ACTIVE : MembershipStatus.INVITED,
          joinedAt: userAlreadyActivated ? new Date() : null,
        },
      });
    }

    if (employeeRole) {
      await tx.userRole.createMany({
        data: [{ companyMembershipId: membership.id, roleId: employeeRole.id }],
        skipDuplicates: true,
      });
    }

    if (input.branchId) {
      await tx.branchMembership.createMany({
        data: [
          {
            companyMembershipId: membership.id,
            branchId: input.branchId,
            companyId,
            effectiveFrom: new Date(),
          },
        ],
        skipDuplicates: true,
      });
    }

    if (!userAlreadyActivated) {
      await tx.verificationToken.create({
        data: {
          userId: user.id,
          companyId,
          type: VerificationTokenType.INVITATION,
          tokenHash,
          expiresAt,
        },
      });
    }

    const startDate = new Date(`${input.startDate}T00:00:00.000Z`);
    const employee = await tx.employee.create({
      data: {
        companyId,
        companyMembershipId: membership.id,
        branchId: input.branchId ?? null,
        departmentId: input.departmentId ?? null,
        managerMembershipId: input.managerMembershipId ?? null,
        employeeCode,
        jobTitle: input.jobTitle,
        employmentType: input.employmentType as EmploymentType,
        startDate,
        contractEndDate: input.contractEndDate
          ? new Date(`${input.contractEndDate}T00:00:00.000Z`)
          : null,
        phone: input.phone ?? null,
      },
    });

    await tx.employmentHistory.create({
      data: {
        companyId,
        employeeId: employee.id,
        eventType: 'HIRED',
        effectiveDate: startDate,
        newBranchId: input.branchId ?? null,
        newJobTitle: input.jobTitle,
        actorUserId,
      },
    });

    await syncActiveEmployeeUsage(tx, companyId);

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId: input.branchId ?? null,
        action: 'employee.registered',
        resourceType: 'employee',
        resourceId: employee.id,
        afterState: { employeeCode, jobTitle: employee.jobTitle },
      },
      tx,
    );

    return { user, employee };
  });

  if (!userAlreadyActivated) {
    await queueAndDeliverEmail(created.user.email, 'invitation', {
      firstName: created.user.firstName,
      companyName: company.name,
      activateUrl: `${env.APP_URL}/activate?token=${rawToken}`,
      expiresHours: INVITATION_HOURS,
    });
  }

  return {
    id: created.employee.id,
    companyId,
    companyMembershipId: created.employee.companyMembershipId,
    employeeCode: created.employee.employeeCode,
    firstName: created.user.firstName,
    lastName: created.user.lastName,
    email: created.user.email,
    jobTitle: created.employee.jobTitle,
    employmentType: created.employee.employmentType,
    employmentStatus: created.employee.employmentStatus,
    branchId: created.employee.branchId,
    branchName: null,
    startDate: created.employee.startDate.toISOString().slice(0, 10),
  };
}

export async function transferEmployee(
  companyId: string,
  employeeId: string,
  input: TransferEmployeeInput,
  actorUserId: string,
) {
  const existing = await prisma.employee.findFirst({ where: { id: employeeId, companyId } });
  if (!existing) {
    throw new AppError('Employee not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  if (input.newBranchId) {
    const branch = await prisma.branch.findFirst({ where: { id: input.newBranchId, companyId } });
    if (!branch) {
      throw new AppError('Destination branch invalid', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.employee.update({
      where: { id: existing.id },
      data: {
        ...(input.newBranchId !== undefined ? { branchId: input.newBranchId } : {}),
        ...(input.newJobTitle !== undefined ? { jobTitle: input.newJobTitle } : {}),
      },
    });

    await tx.employmentHistory.create({
      data: {
        companyId,
        employeeId: existing.id,
        eventType: input.newBranchId !== undefined ? 'TRANSFERRED' : 'PROMOTED',
        effectiveDate: new Date(`${input.effectiveDate}T00:00:00.000Z`),
        previousBranchId: existing.branchId,
        newBranchId: updated.branchId,
        previousJobTitle: existing.jobTitle,
        newJobTitle: updated.jobTitle,
        notes: input.notes ?? null,
        actorUserId,
      },
    });

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId: updated.branchId,
        action: 'employee.transferred',
        resourceType: 'employee',
        resourceId: existing.id,
        beforeState: { branchId: existing.branchId, jobTitle: existing.jobTitle },
        afterState: { branchId: updated.branchId, jobTitle: updated.jobTitle },
      },
      tx,
    );

    return updated;
  });
}

export async function createLeaveType(companyId: string, input: CreateLeaveTypeInput) {
  return prisma.leaveType.create({
    data: {
      companyId,
      code: input.code,
      name: input.name,
      isPaid: input.isPaid,
      defaultDaysPerYear: input.defaultDaysPerYear,
      requiresEvidence: input.requiresEvidence,
    },
  });
}

export async function listLeaveTypes(companyId: string) {
  return prisma.leaveType.findMany({
    where: { companyId, isActive: true },
    orderBy: { name: 'asc' },
  });
}

export async function submitLeaveRequest(
  companyId: string,
  membershipId: string,
  input: CreateLeaveRequestInput,
): Promise<LeaveRequestDto> {
  const employee = await prisma.employee.findFirst({
    where: { companyId, companyMembershipId: membershipId },
  });
  if (!employee) {
    throw new AppError('Employee profile not found', 403, ERROR_CODES.PERMISSION_DENIED);
  }

  const leaveType = await prisma.leaveType.findFirst({
    where: { id: input.leaveTypeId, companyId, isActive: true },
  });
  if (!leaveType) {
    throw new AppError('Leave type not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const year = Number(input.startDate.slice(0, 4));
  const balance = await prisma.leaveBalance.findUnique({
    where: {
      employeeId_leaveTypeId_year: {
        employeeId: employee.id,
        leaveTypeId: leaveType.id,
        year,
      },
    },
  });

  const availableDays = balance ? balance.balanceDays : leaveType.defaultDaysPerYear;
  if (input.totalDays > availableDays) {
    throw new AppError(
      `Insufficient leave balance (available: ${availableDays} days)`,
      400,
      ERROR_CODES.VALIDATION_ERROR,
    );
  }

  const created = await prisma.leaveRequest.create({
    data: {
      companyId,
      employeeId: employee.id,
      branchId: employee.branchId,
      leaveTypeId: leaveType.id,
      startDate: new Date(`${input.startDate}T00:00:00.000Z`),
      endDate: new Date(`${input.endDate}T00:00:00.000Z`),
      totalDays: input.totalDays,
      reason: input.reason,
    },
    include: { leaveType: { select: { name: true } } },
  });

  return {
    id: created.id,
    employeeId: created.employeeId,
    leaveTypeName: created.leaveType.name,
    startDate: created.startDate.toISOString().slice(0, 10),
    endDate: created.endDate.toISOString().slice(0, 10),
    totalDays: created.totalDays,
    reason: created.reason,
    status: created.status,
    reviewComment: created.reviewComment,
  };
}

export async function listLeaveRequests(
  companyId: string,
  membershipId: string,
  rbac: RbacRequestContext,
): Promise<LeaveRequestDto[]> {
  const hasBranchRole = rbac.roles.some((r) => r.scopeType === 'ASSIGNED_BRANCHES');
  const employee = await prisma.employee.findFirst({
    where: { companyId, companyMembershipId: membershipId },
    select: { id: true },
  });

  const rows = await prisma.leaveRequest.findMany({
    where: {
      companyId,
      ...(rbac.isCompanyWide
        ? {}
        : hasBranchRole
          ? { branchId: { in: rbac.assignedBranchIds } }
          : { employeeId: employee?.id ?? '00000000-0000-0000-0000-000000000000' }),
    },
    include: { leaveType: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
  });

  return rows.map((r) => ({
    id: r.id,
    employeeId: r.employeeId,
    leaveTypeName: r.leaveType.name,
    startDate: r.startDate.toISOString().slice(0, 10),
    endDate: r.endDate.toISOString().slice(0, 10),
    totalDays: r.totalDays,
    reason: r.reason,
    status: r.status,
    reviewComment: r.reviewComment,
  }));
}

export async function approveLeaveRequest(
  companyId: string,
  requestId: string,
  reviewerMembershipId: string,
  comment: string | undefined,
  actorUserId: string,
): Promise<LeaveRequestDto> {
  const result = await prisma.$transaction(async (tx) => {
    const reqRecord = await tx.leaveRequest.findFirst({
      where: { id: requestId, companyId },
      include: { leaveType: true },
    });
    if (!reqRecord) {
      throw new AppError('Leave request not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
    }

    // Idempotency guard: transition only from PENDING
    const transitioned = await tx.leaveRequest.updateMany({
      where: { id: reqRecord.id, status: LeaveRequestStatus.PENDING },
      data: {
        status: LeaveRequestStatus.APPROVED,
        reviewedByMembershipId: reviewerMembershipId,
        reviewComment: comment ?? null,
        reviewedAt: new Date(),
      },
    });

    if (transitioned.count !== 1) {
      throw new AppError(
        'Leave request has already been processed',
        409,
        ERROR_CODES.STATE_TRANSITION_INVALID,
      );
    }

    const year = reqRecord.startDate.getUTCFullYear();
    let balance = await tx.leaveBalance.findUnique({
      where: {
        employeeId_leaveTypeId_year: {
          employeeId: reqRecord.employeeId,
          leaveTypeId: reqRecord.leaveTypeId,
          year,
        },
      },
    });

    if (!balance) {
      balance = await tx.leaveBalance.create({
        data: {
          companyId,
          employeeId: reqRecord.employeeId,
          leaveTypeId: reqRecord.leaveTypeId,
          year,
          balanceDays: reqRecord.leaveType.defaultDaysPerYear,
        },
      });
      await tx.leaveBalanceTransaction.create({
        data: {
          companyId,
          leaveBalanceId: balance.id,
          employeeId: reqRecord.employeeId,
          transactionType: LeaveTransactionType.ENTITLEMENT,
          daysDelta: reqRecord.leaveType.defaultDaysPerYear,
          reason: `Annual ${year} entitlement`,
          actorUserId,
        },
      });
    }

    await tx.leaveBalance.update({
      where: { id: balance.id },
      data: { balanceDays: { decrement: reqRecord.totalDays } },
    });

    await tx.leaveBalanceTransaction.create({
      data: {
        companyId,
        leaveBalanceId: balance.id,
        employeeId: reqRecord.employeeId,
        transactionType: LeaveTransactionType.USAGE,
        daysDelta: -reqRecord.totalDays,
        referenceId: reqRecord.id,
        reason: `Leave approved (${reqRecord.startDate.toISOString().slice(0, 10)})`,
        actorUserId,
      },
    });

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId: reqRecord.branchId,
        action: 'leave.approved',
        resourceType: 'leave_request',
        resourceId: reqRecord.id,
        afterState: { totalDays: reqRecord.totalDays },
      },
      tx,
    );

    return tx.leaveRequest.findUniqueOrThrow({
      where: { id: reqRecord.id },
      include: { leaveType: { select: { name: true } } },
    });
  });

  return {
    id: result.id,
    employeeId: result.employeeId,
    leaveTypeName: result.leaveType.name,
    startDate: result.startDate.toISOString().slice(0, 10),
    endDate: result.endDate.toISOString().slice(0, 10),
    totalDays: result.totalDays,
    reason: result.reason,
    status: result.status,
    reviewComment: result.reviewComment,
  };
}

export async function createPerformanceCycle(
  companyId: string,
  input: CreatePerformanceCycleInput,
): Promise<PerformanceCycleDto> {
  const cycle = await prisma.performanceCycle.create({
    data: {
      companyId,
      name: input.name,
      startDate: new Date(`${input.startDate}T00:00:00.000Z`),
      endDate: new Date(`${input.endDate}T00:00:00.000Z`),
      criteria: input.criteria as unknown as Prisma.InputJsonValue,
    },
  });

  return {
    id: cycle.id,
    name: cycle.name,
    startDate: cycle.startDate.toISOString().slice(0, 10),
    endDate: cycle.endDate.toISOString().slice(0, 10),
    status: cycle.status,
    criteria: cycle.criteria as PerformanceCycleDto['criteria'],
  };
}

export async function createPerformanceReview(
  companyId: string,
  cycleId: string,
  reviewerMembershipId: string,
  input: CreatePerformanceReviewInput,
  actorUserId: string,
) {
  const [cycle, employee] = await Promise.all([
    prisma.performanceCycle.findFirst({ where: { id: cycleId, companyId } }),
    prisma.employee.findFirst({ where: { id: input.employeeId, companyId } }),
  ]);

  if (!cycle || !employee) {
    throw new AppError(
      'Performance cycle or employee not found',
      404,
      ERROR_CODES.RESOURCE_NOT_FOUND,
    );
  }

  const totalScore = input.scores.reduce((s, x) => s + x.score, 0);
  const totalMax = input.scores.reduce((s, x) => s + x.maxScore, 0);
  const overallScore = totalMax > 0 ? Math.round((totalScore / totalMax) * 10000) / 100 : null;

  return prisma.$transaction(async (tx) => {
    const review = await tx.performanceReview.create({
      data: {
        companyId,
        cycleId: cycle.id,
        employeeId: employee.id,
        reviewerMembershipId,
        achievements: input.achievements ?? null,
        scores: input.scores as unknown as Prisma.InputJsonValue,
        overallScore,
        managerFeedback: input.managerFeedback,
        publishedAt: new Date(),
      },
    });

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId: employee.branchId,
        action: 'performance.reviewed',
        resourceType: 'performance_review',
        resourceId: review.id,
        afterState: { employeeId: employee.id, overallScore },
      },
      tx,
    );

    return review;
  });
}
