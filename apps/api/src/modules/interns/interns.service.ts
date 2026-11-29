import {
  ActivityReviewDecision,
  DailyActivityStatus,
  InternshipStatus,
  MembershipStatus,
  Prisma,
  UserAccountStatus,
  VerificationTokenType,
} from '@prisma/client';
import crypto from 'node:crypto';
import {
  ERROR_CODES,
  type CompleteInternshipInput,
  type CreateDailyActivityInput,
  type CreateInternEvaluationInput,
  type DailyActivityDto,
  type ExtendInternshipInput,
  type InternEvaluationDto,
  type InternSummaryDto,
  type RegisterInternInput,
  type ReviewDailyActivityInput,
  type TerminateInternshipInput,
} from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import type { RbacRequestContext } from '../../middleware/authorizePermission.js';
import { queueAndDeliverEmail } from '../../services/email/email.service.js';
import { generateOpaqueToken, hashToken } from '../../utils/crypto.js';
import { recordAuditLog } from '../audit/audit.service.js';

const INVITATION_HOURS = 72;

async function generateGloballyUniqueInternCode(tx: Prisma.TransactionClient): Promise<string> {
  const year = new Date().getUTCFullYear();
  for (let i = 0; i < 10; i += 1) {
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const candidate = `INT-${year}-${suffix}`;
    const [existingIntern, existingUser] = await Promise.all([
      tx.intern.findUnique({ where: { internCode: candidate } }),
      tx.user.findUnique({ where: { internLoginId: candidate } }),
    ]);
    if (!existingIntern && !existingUser) {
      return candidate;
    }
  }
  return `INT-${year}-${Date.now().toString(36).toUpperCase()}`;
}

async function syncActiveInternUsage(
  tx: Prisma.TransactionClient,
  companyId: string,
): Promise<void> {
  const activeCount = await tx.internship.count({
    where: {
      companyId,
      status: {
        in: [InternshipStatus.UPCOMING, InternshipStatus.ACTIVE, InternshipStatus.EXTENDED],
      },
    },
  });

  const sub = await tx.companySubscription.findFirst({
    where: { companyId, product: { code: 'INTERN_MANAGEMENT' } },
    select: { id: true },
  });

  if (sub) {
    await tx.subscriptionUsage.upsert({
      where: {
        companySubscriptionId_metricKey: {
          companySubscriptionId: sub.id,
          metricKey: 'active_interns',
        },
      },
      update: { currentCount: activeCount },
      create: {
        companySubscriptionId: sub.id,
        companyId,
        metricKey: 'active_interns',
        currentCount: activeCount,
      },
    });
  }
}

function assertInternAccess(
  intern: {
    companyMembershipId: string;
    branchId: string | null;
    internships: Array<{ supervisorMembershipId: string | null }>;
  },
  membershipId: string,
  rbac: RbacRequestContext,
): void {
  if (rbac.isCompanyWide) return;

  const hasBranchRole = rbac.roles.some((r) => r.scopeType === 'ASSIGNED_BRANCHES');
  if (hasBranchRole && intern.branchId && rbac.assignedBranchIds.includes(intern.branchId)) {
    return;
  }

  if (intern.companyMembershipId === membershipId) {
    return;
  }

  if (intern.internships.some((i) => i.supervisorMembershipId === membershipId)) {
    return;
  }

  throw new AppError(
    'You do not have access to this intern record',
    403,
    ERROR_CODES.PERMISSION_DENIED,
  );
}

export async function listInterns(
  companyId: string,
  membershipId: string,
  rbac: RbacRequestContext,
): Promise<InternSummaryDto[]> {
  const hasBranchRole = rbac.roles.some((r) => r.scopeType === 'ASSIGNED_BRANCHES');

  const where: Prisma.InternWhereInput = {
    companyId,
    ...(rbac.isCompanyWide
      ? {}
      : hasBranchRole
        ? {
            OR: [
              { branchId: { in: rbac.assignedBranchIds } },
              { companyMembershipId: membershipId },
              { internships: { some: { supervisorMembershipId: membershipId } } },
            ],
          }
        : {
            OR: [
              { companyMembershipId: membershipId },
              { internships: { some: { supervisorMembershipId: membershipId } } },
            ],
          }),
  };

  const interns = await prisma.intern.findMany({
    where,
    include: {
      branch: { select: { name: true } },
      internships: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
    orderBy: { createdAt: 'desc' },
  });

  const membershipIds = interns.map((i) => i.companyMembershipId);
  const memberships = await prisma.companyMembership.findMany({
    where: { id: { in: membershipIds }, companyId },
    include: {
      user: { select: { firstName: true, lastName: true, email: true } },
    },
  });
  const membershipMap = new Map(memberships.map((m) => [m.id, m]));

  return interns.map((intern) => {
    const mem = membershipMap.get(intern.companyMembershipId);
    const active = intern.internships[0] ?? null;
    return {
      id: intern.id,
      companyId: intern.companyId,
      companyMembershipId: intern.companyMembershipId,
      internCode: intern.internCode,
      firstName: mem?.user.firstName ?? '',
      lastName: mem?.user.lastName ?? '',
      email: mem?.user.email ?? '',
      branchId: intern.branchId,
      branchName: intern.branch?.name ?? null,
      department: intern.department,
      educationalInstitution: intern.educationalInstitution,
      programme: intern.programme,
      membershipStatus: mem?.status ?? 'ACTIVE',
      activeInternship: active
        ? {
            id: active.id,
            title: active.title,
            internshipType: active.internshipType,
            status: active.status,
            startDate: active.startDate.toISOString().slice(0, 10),
            expectedEndDate: active.expectedEndDate.toISOString().slice(0, 10),
            actualEndDate: active.actualEndDate
              ? active.actualEndDate.toISOString().slice(0, 10)
              : null,
            supervisorMembershipId: active.supervisorMembershipId,
          }
        : null,
    };
  });
}

export async function registerIntern(
  companyId: string,
  input: RegisterInternInput,
  actorUserId: string,
): Promise<InternSummaryDto> {
  if (input.branchId) {
    const branch = await prisma.branch.findFirst({
      where: { id: input.branchId, companyId },
    });
    if (!branch) {
      throw new AppError(
        'Branch does not belong to this company',
        403,
        ERROR_CODES.TENANT_SCOPE_VIOLATION,
      );
    }
  }

  if (input.supervisorMembershipId) {
    const sup = await prisma.companyMembership.findFirst({
      where: { id: input.supervisorMembershipId, companyId, status: MembershipStatus.ACTIVE },
    });
    if (!sup) {
      throw new AppError(
        'Supervisor does not belong to this company',
        403,
        ERROR_CODES.TENANT_SCOPE_VIOLATION,
      );
    }
  }

  const start = new Date(`${input.startDate}T00:00:00.000Z`);
  const end = new Date(`${input.expectedEndDate}T00:00:00.000Z`);
  if (end < start) {
    throw new AppError(
      'Expected end date cannot be earlier than start date',
      400,
      ERROR_CODES.VALIDATION_ERROR,
    );
  }

  const company = await prisma.company.findUniqueOrThrow({
    where: { id: companyId },
    select: { name: true },
  });

  const internRole = await prisma.role.findFirst({
    where: { companyId: null, code: 'INTERN' },
  });

  const existingUser = await prisma.user.findUnique({ where: { email: input.email } });
  if (existingUser) {
    const existingMem = await prisma.companyMembership.findUnique({
      where: { userId_companyId: { userId: existingUser.id, companyId } },
    });
    if (existingMem) {
      const existingIntern = await prisma.intern.findFirst({
        where: { companyId, companyMembershipId: existingMem.id },
      });
      if (existingIntern) {
        throw new AppError(
          'An intern record already exists for this user in this company',
          409,
          ERROR_CODES.RESOURCE_CONFLICT,
        );
      }
    }
  }

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + INVITATION_HOURS * 60 * 60 * 1000);
  const todayUtc = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z');
  const initialStatus = start > todayUtc ? InternshipStatus.UPCOMING : InternshipStatus.ACTIVE;

  const userAlreadyActivated = Boolean(
    existingUser &&
    existingUser.accountStatus === UserAccountStatus.ACTIVE &&
    existingUser.emailVerifiedAt,
  );

  const created = await prisma.$transaction(async (tx) => {
    const internCode = await generateGloballyUniqueInternCode(tx);

    const user = existingUser
      ? await tx.user.update({
          where: { id: existingUser.id },
          data: { internLoginId: existingUser.internLoginId ?? internCode },
        })
      : await tx.user.create({
          data: {
            email: input.email,
            internLoginId: internCode,
            firstName: input.firstName,
            lastName: input.lastName,
            accountStatus: UserAccountStatus.PENDING_ACTIVATION,
          },
        });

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

    if (internRole) {
      await tx.userRole.createMany({
        data: [{ companyMembershipId: membership.id, roleId: internRole.id }],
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

    const intern = await tx.intern.create({
      data: {
        companyId,
        companyMembershipId: membership.id,
        branchId: input.branchId ?? null,
        internCode,
        department: input.department ?? null,
        educationalInstitution: input.educationalInstitution ?? null,
        programme: input.programme ?? null,
        phone: input.phone ?? null,
      },
      include: { branch: { select: { name: true } } },
    });

    const internship = await tx.internship.create({
      data: {
        companyId,
        internId: intern.id,
        branchId: input.branchId ?? null,
        supervisorMembershipId: input.supervisorMembershipId ?? null,
        internshipType: input.internshipType,
        title: input.title,
        objectives: input.objectives
          ? (input.objectives as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        status: initialStatus,
        startDate: start,
        expectedEndDate: end,
      },
    });

    await syncActiveInternUsage(tx, companyId);

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId: input.branchId ?? null,
        action: 'intern.registered',
        resourceType: 'intern',
        resourceId: intern.id,
        afterState: { internCode, title: internship.title, status: internship.status },
      },
      tx,
    );

    return { user, membership, intern, internship };
  });

  if (!userAlreadyActivated) {
    await queueAndDeliverEmail(created.user.email, 'invitation', {
      firstName: created.user.firstName,
      companyName: company.name,
      activateUrl: `${env.APP_URL}/activate?token=${rawToken}`,
      internLoginId: created.intern.internCode,
      expiresHours: INVITATION_HOURS,
    });
  }

  return {
    id: created.intern.id,
    companyId,
    companyMembershipId: created.membership.id,
    internCode: created.intern.internCode,
    firstName: created.user.firstName,
    lastName: created.user.lastName,
    email: created.user.email,
    branchId: created.intern.branchId,
    branchName: created.intern.branch?.name ?? null,
    department: created.intern.department,
    educationalInstitution: created.intern.educationalInstitution,
    programme: created.intern.programme,
    membershipStatus: created.membership.status,
    activeInternship: {
      id: created.internship.id,
      title: created.internship.title,
      internshipType: created.internship.internshipType,
      status: created.internship.status,
      startDate: created.internship.startDate.toISOString().slice(0, 10),
      expectedEndDate: created.internship.expectedEndDate.toISOString().slice(0, 10),
      actualEndDate: null,
      supervisorMembershipId: created.internship.supervisorMembershipId,
    },
  };
}

export async function extendInternship(
  companyId: string,
  internshipId: string,
  input: ExtendInternshipInput,
  actorUserId: string,
) {
  const internship = await prisma.internship.findFirst({
    where: { id: internshipId, companyId },
  });
  if (!internship) {
    throw new AppError('Internship not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }
  if (
    internship.status === InternshipStatus.COMPLETED ||
    internship.status === InternshipStatus.TERMINATED
  ) {
    throw new AppError(
      'Cannot extend a completed or terminated internship',
      400,
      ERROR_CODES.STATE_TRANSITION_INVALID,
    );
  }

  const newEnd = new Date(`${input.newExpectedEndDate}T00:00:00.000Z`);
  if (newEnd <= internship.expectedEndDate) {
    throw new AppError(
      'New expected end date must be after current expected end date',
      400,
      ERROR_CODES.VALIDATION_ERROR,
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.internship.update({
      where: { id: internship.id },
      data: {
        expectedEndDate: newEnd,
        status: InternshipStatus.EXTENDED,
      },
    });
    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId: internship.branchId,
        action: 'internship.extended',
        resourceType: 'internship',
        resourceId: internship.id,
        beforeState: { expectedEndDate: internship.expectedEndDate, status: internship.status },
        afterState: { expectedEndDate: newEnd, status: res.status, reason: input.reason ?? null },
      },
      tx,
    );
    return res;
  });

  return updated;
}

export async function completeInternship(
  companyId: string,
  internshipId: string,
  input: CompleteInternshipInput,
  actorUserId: string,
) {
  const internship = await prisma.internship.findFirst({
    where: { id: internshipId, companyId },
  });
  if (!internship) {
    throw new AppError('Internship not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }
  if (internship.status === InternshipStatus.TERMINATED) {
    throw new AppError(
      'Cannot complete a terminated internship',
      400,
      ERROR_CODES.STATE_TRANSITION_INVALID,
    );
  }

  const actualEnd = new Date(`${input.actualEndDate}T00:00:00.000Z`);
  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.internship.update({
      where: { id: internship.id },
      data: {
        status: InternshipStatus.COMPLETED,
        actualEndDate: actualEnd,
        completionNotes: input.completionNotes ?? null,
      },
    });
    await syncActiveInternUsage(tx, companyId);
    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId: internship.branchId,
        action: 'internship.completed',
        resourceType: 'internship',
        resourceId: internship.id,
        beforeState: { status: internship.status },
        afterState: { status: res.status, actualEndDate: actualEnd },
      },
      tx,
    );
    return res;
  });

  return updated;
}

export async function terminateInternship(
  companyId: string,
  internshipId: string,
  input: TerminateInternshipInput,
  actorUserId: string,
) {
  const internship = await prisma.internship.findFirst({
    where: { id: internshipId, companyId },
  });
  if (!internship) {
    throw new AppError('Internship not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }
  if (internship.status === InternshipStatus.COMPLETED) {
    throw new AppError(
      'Cannot terminate an already completed internship',
      400,
      ERROR_CODES.STATE_TRANSITION_INVALID,
    );
  }

  const actualEnd = new Date(`${input.actualEndDate}T00:00:00.000Z`);
  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.internship.update({
      where: { id: internship.id },
      data: {
        status: InternshipStatus.TERMINATED,
        actualEndDate: actualEnd,
        terminationReason: input.reason,
      },
    });
    await syncActiveInternUsage(tx, companyId);
    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId: internship.branchId,
        action: 'internship.terminated',
        resourceType: 'internship',
        resourceId: internship.id,
        beforeState: { status: internship.status },
        afterState: { status: res.status, reason: input.reason },
      },
      tx,
    );
    return res;
  });

  return updated;
}

export async function listDailyActivities(
  companyId: string,
  internshipId: string,
  membershipId: string,
  rbac: RbacRequestContext,
): Promise<DailyActivityDto[]> {
  const internship = await prisma.internship.findFirst({
    where: { id: internshipId, companyId },
    include: {
      intern: { select: { companyMembershipId: true, branchId: true } },
    },
  });

  if (!internship) {
    throw new AppError('Internship not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  assertInternAccess(
    {
      companyMembershipId: internship.intern.companyMembershipId,
      branchId: internship.intern.branchId,
      internships: [{ supervisorMembershipId: internship.supervisorMembershipId }],
    },
    membershipId,
    rbac,
  );

  const activities = await prisma.internDailyActivity.findMany({
    where: { companyId, internshipId },
    include: {
      reviews: { orderBy: { createdAt: 'desc' } },
    },
    orderBy: { activityDate: 'desc' },
  });

  return activities.map((a) => ({
    id: a.id,
    internshipId: a.internshipId,
    internId: a.internId,
    activityDate: a.activityDate.toISOString().slice(0, 10),
    activitiesPerformed: a.activitiesPerformed,
    skillsAcquired: a.skillsAcquired,
    challenges: a.challenges,
    solutions: a.solutions,
    remarks: a.remarks,
    status: a.status,
    submittedAt: a.submittedAt ? a.submittedAt.toISOString() : null,
    reviewedAt: a.reviewedAt ? a.reviewedAt.toISOString() : null,
    reviews: a.reviews.map((r) => ({
      id: r.id,
      decision: r.decision,
      feedback: r.feedback,
      createdAt: r.createdAt.toISOString(),
    })),
  }));
}

export async function createDailyActivity(
  companyId: string,
  internshipId: string,
  membershipId: string,
  input: CreateDailyActivityInput,
): Promise<DailyActivityDto> {
  const internship = await prisma.internship.findFirst({
    where: { id: internshipId, companyId },
    include: { intern: true },
  });

  if (!internship) {
    throw new AppError('Internship not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  if (internship.intern.companyMembershipId !== membershipId) {
    throw new AppError(
      'Only the assigned intern can log daily activities',
      403,
      ERROR_CODES.PERMISSION_DENIED,
    );
  }

  const now = new Date();
  const created = await prisma.internDailyActivity.create({
    data: {
      companyId,
      internshipId: internship.id,
      internId: internship.internId,
      branchId: internship.branchId,
      activityDate: new Date(`${input.activityDate}T00:00:00.000Z`),
      activitiesPerformed: input.activitiesPerformed,
      skillsAcquired: input.skillsAcquired ?? null,
      challenges: input.challenges ?? null,
      solutions: input.solutions ?? null,
      remarks: input.remarks ?? null,
      status: input.submitImmediately ? DailyActivityStatus.SUBMITTED : DailyActivityStatus.DRAFT,
      submittedAt: input.submitImmediately ? now : null,
    },
    include: { reviews: true },
  });

  return {
    id: created.id,
    internshipId: created.internshipId,
    internId: created.internId,
    activityDate: created.activityDate.toISOString().slice(0, 10),
    activitiesPerformed: created.activitiesPerformed,
    skillsAcquired: created.skillsAcquired,
    challenges: created.challenges,
    solutions: created.solutions,
    remarks: created.remarks,
    status: created.status,
    submittedAt: created.submittedAt ? created.submittedAt.toISOString() : null,
    reviewedAt: null,
    reviews: [],
  };
}

export async function submitOrResubmitActivity(
  companyId: string,
  activityId: string,
  membershipId: string,
) {
  const activity = await prisma.internDailyActivity.findFirst({
    where: { id: activityId, companyId },
    include: { intern: true },
  });

  if (!activity) {
    throw new AppError('Daily activity not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  if (activity.intern.companyMembershipId !== membershipId) {
    throw new AppError(
      'Only the assigned intern can submit this activity',
      403,
      ERROR_CODES.PERMISSION_DENIED,
    );
  }

  if (
    activity.status !== DailyActivityStatus.DRAFT &&
    activity.status !== DailyActivityStatus.REJECTED
  ) {
    throw new AppError(
      'Only draft or rejected activities can be submitted',
      400,
      ERROR_CODES.STATE_TRANSITION_INVALID,
    );
  }

  const nextStatus =
    activity.status === DailyActivityStatus.REJECTED
      ? DailyActivityStatus.RESUBMITTED
      : DailyActivityStatus.SUBMITTED;

  return prisma.internDailyActivity.update({
    where: { id: activity.id },
    data: {
      status: nextStatus,
      submittedAt: new Date(),
    },
  });
}

export async function reviewDailyActivity(
  companyId: string,
  activityId: string,
  reviewerMembershipId: string,
  rbac: RbacRequestContext,
  input: ReviewDailyActivityInput,
  actorUserId: string,
) {
  const activity = await prisma.internDailyActivity.findFirst({
    where: { id: activityId, companyId },
    include: { internship: true },
  });

  if (!activity) {
    throw new AppError('Daily activity not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const isSupervisor = activity.internship.supervisorMembershipId === reviewerMembershipId;
  const isBranchAllowed =
    rbac.isCompanyWide ||
    (activity.branchId !== null && rbac.assignedBranchIds.includes(activity.branchId));

  if (!isSupervisor && !isBranchAllowed) {
    throw new AppError(
      'Not authorized to review this activity',
      403,
      ERROR_CODES.PERMISSION_DENIED,
    );
  }

  if (
    activity.status !== DailyActivityStatus.SUBMITTED &&
    activity.status !== DailyActivityStatus.RESUBMITTED &&
    activity.status !== DailyActivityStatus.UNDER_REVIEW
  ) {
    throw new AppError(
      'Activity is not awaiting review',
      400,
      ERROR_CODES.STATE_TRANSITION_INVALID,
    );
  }

  const nextActivityStatus =
    input.decision === 'APPROVED' ? DailyActivityStatus.APPROVED : DailyActivityStatus.REJECTED;
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    await tx.internActivityReview.create({
      data: {
        companyId,
        activityId: activity.id,
        reviewerMembershipId,
        decision: input.decision as ActivityReviewDecision,
        feedback: input.feedback,
      },
    });

    const updated = await tx.internDailyActivity.update({
      where: { id: activity.id },
      data: {
        status: nextActivityStatus,
        reviewedAt: now,
      },
      include: { reviews: { orderBy: { createdAt: 'desc' } } },
    });

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId: activity.branchId,
        action: 'intern_activity.reviewed',
        resourceType: 'intern_daily_activity',
        resourceId: activity.id,
        afterState: { decision: input.decision, status: nextActivityStatus },
      },
      tx,
    );

    return updated;
  });
}

export async function listInternEvaluations(
  companyId: string,
  internshipId: string,
  membershipId: string,
  rbac: RbacRequestContext,
): Promise<InternEvaluationDto[]> {
  const internship = await prisma.internship.findFirst({
    where: { id: internshipId, companyId },
    include: { intern: { select: { companyMembershipId: true, branchId: true } } },
  });
  if (!internship) {
    throw new AppError('Internship not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  assertInternAccess(
    {
      companyMembershipId: internship.intern.companyMembershipId,
      branchId: internship.intern.branchId,
      internships: [{ supervisorMembershipId: internship.supervisorMembershipId }],
    },
    membershipId,
    rbac,
  );

  const evals = await prisma.internEvaluation.findMany({
    where: { companyId, internshipId },
    orderBy: { createdAt: 'desc' },
  });

  return evals.map((e) => ({
    id: e.id,
    internshipId: e.internshipId,
    title: e.title,
    criteriaScores: e.criteriaScores as InternEvaluationDto['criteriaScores'],
    overallScore: e.overallScore,
    summaryFeedback: e.summaryFeedback,
    isFinal: e.isFinal,
    publishedAt: e.publishedAt ? e.publishedAt.toISOString() : null,
    createdAt: e.createdAt.toISOString(),
  }));
}

export async function createInternEvaluation(
  companyId: string,
  internshipId: string,
  evaluatorMembershipId: string,
  input: CreateInternEvaluationInput,
  actorUserId: string,
): Promise<InternEvaluationDto> {
  const internship = await prisma.internship.findFirst({
    where: { id: internshipId, companyId },
  });
  if (!internship) {
    throw new AppError('Internship not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const totalScore = input.criteriaScores.reduce((sum, item) => sum + item.score, 0);
  const totalMax = input.criteriaScores.reduce((sum, item) => sum + item.maxScore, 0);
  const overallScore = totalMax > 0 ? Math.round((totalScore / totalMax) * 10000) / 100 : null;
  const now = new Date();

  const created = await prisma.$transaction(async (tx) => {
    const evalRecord = await tx.internEvaluation.create({
      data: {
        companyId,
        internshipId: internship.id,
        evaluatorMembershipId,
        title: input.title,
        criteriaScores: input.criteriaScores as unknown as Prisma.InputJsonValue,
        overallScore,
        summaryFeedback: input.summaryFeedback,
        isFinal: input.isFinal,
        publishedAt: now,
      },
    });

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId: internship.branchId,
        action: 'intern.evaluated',
        resourceType: 'intern_evaluation',
        resourceId: evalRecord.id,
        afterState: { internshipId: internship.id, overallScore, isFinal: input.isFinal },
      },
      tx,
    );

    return evalRecord;
  });

  return {
    id: created.id,
    internshipId: created.internshipId,
    title: created.title,
    criteriaScores: created.criteriaScores as InternEvaluationDto['criteriaScores'],
    overallScore: created.overallScore,
    summaryFeedback: created.summaryFeedback,
    isFinal: created.isFinal,
    publishedAt: created.publishedAt ? created.publishedAt.toISOString() : null,
    createdAt: created.createdAt.toISOString(),
  };
}
