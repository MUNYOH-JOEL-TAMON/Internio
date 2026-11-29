import {
  MembershipStatus,
  UserAccountStatus,
  VerificationTokenType,
} from '@prisma/client';
import {
  buildPaginationMeta,
  ERROR_CODES,
  type CompanyMemberSummaryDto,
  type InviteCompanyUserInput,
  type UpdateMembershipStatusInput,
} from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { queueAndDeliverEmail } from '../../services/email/email.service.js';
import { generateOpaqueToken, hashToken } from '../../utils/crypto.js';
import { recordAuditLog } from '../audit/audit.service.js';

const INVITATION_HOURS = 72;

function mapMemberSummary(m: {
  id: string;
  userId: string;
  status: MembershipStatus;
  isOwner: boolean;
  joinedAt: Date | null;
  user: {
    email: string;
    firstName: string;
    lastName: string;
    accountStatus: UserAccountStatus;
  };
  userRoles: Array<{
    role: { id: string; code: string; name: string; scopeType: string };
  }>;
  branchMemberships: Array<{ branchId: string }>;
}): CompanyMemberSummaryDto {
  return {
    membershipId: m.id,
    userId: m.userId,
    email: m.user.email,
    firstName: m.user.firstName,
    lastName: m.user.lastName,
    accountStatus: m.user.accountStatus,
    membershipStatus: m.status,
    isOwner: m.isOwner,
    joinedAt: m.joinedAt ? m.joinedAt.toISOString() : null,
    roles: m.userRoles.map((ur) => ({
      id: ur.role.id,
      code: ur.role.code,
      name: ur.role.name,
      scopeType: ur.role.scopeType,
    })),
    branchIds: m.branchMemberships.map((bm) => bm.branchId),
  };
}

export async function listCompanyMembers(companyId: string, page = 1, pageSize = 20) {
  const skip = (page - 1) * pageSize;

  const [members, totalItems] = await Promise.all([
    prisma.companyMembership.findMany({
      where: { companyId },
      skip,
      take: pageSize,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            email: true,
            firstName: true,
            lastName: true,
            accountStatus: true,
          },
        },
        userRoles: {
          include: {
            role: { select: { id: true, code: true, name: true, scopeType: true } },
          },
        },
        branchMemberships: {
          where: { effectiveTo: null },
          select: { branchId: true },
        },
      },
    }),
    prisma.companyMembership.count({ where: { companyId } }),
  ]);

  return {
    items: members.map(mapMemberSummary),
    meta: buildPaginationMeta(page, pageSize, totalItems),
  };
}

export async function inviteCompanyUser(
  companyId: string,
  input: InviteCompanyUserInput,
  actorUserId: string,
): Promise<CompanyMemberSummaryDto> {
  const uniqueRoleIds = Array.from(new Set(input.roleIds));
  const roles = await prisma.role.findMany({
    where: {
      id: { in: uniqueRoleIds },
      OR: [{ companyId: null, isSystem: true }, { companyId }],
    },
  });

  if (roles.length !== uniqueRoleIds.length) {
    throw new AppError(
      'One or more roles are invalid for this company',
      403,
      ERROR_CODES.TENANT_SCOPE_VIOLATION,
    );
  }

  const uniqueBranchIds = input.branchIds ? Array.from(new Set(input.branchIds)) : [];
  if (uniqueBranchIds.length > 0) {
    const branches = await prisma.branch.findMany({
      where: { id: { in: uniqueBranchIds }, companyId },
      select: { id: true },
    });
    if (branches.length !== uniqueBranchIds.length) {
      throw new AppError(
        'One or more branches do not belong to this company',
        403,
        ERROR_CODES.TENANT_SCOPE_VIOLATION,
      );
    }
  }

  const company = await prisma.company.findUniqueOrThrow({
    where: { id: companyId },
    select: { name: true },
  });

  const existingUser = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (existingUser) {
    const existingMembership = await prisma.companyMembership.findUnique({
      where: { userId_companyId: { userId: existingUser.id, companyId } },
    });
    if (existingMembership) {
      throw new AppError(
        'User is already a member or has a pending invitation in this company',
        409,
        ERROR_CODES.RESOURCE_CONFLICT,
      );
    }
  }

  const rawInviteToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawInviteToken);
  const expiresAt = new Date(Date.now() + INVITATION_HOURS * 60 * 60 * 1000);
  const effectiveFrom = new Date();
  const userAlreadyActivated = Boolean(
    existingUser &&
      existingUser.accountStatus === UserAccountStatus.ACTIVE &&
      existingUser.emailVerifiedAt,
  );

  const createdMembership = await prisma.$transaction(async (tx) => {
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

    const membership = await tx.companyMembership.create({
      data: {
        userId: user.id,
        companyId,
        status: userAlreadyActivated ? MembershipStatus.ACTIVE : MembershipStatus.INVITED,
        joinedAt: userAlreadyActivated ? effectiveFrom : null,
      },
    });

    await tx.userRole.createMany({
      data: uniqueRoleIds.map((roleId) => ({
        companyMembershipId: membership.id,
        roleId,
      })),
    });

    if (uniqueBranchIds.length > 0) {
      await tx.branchMembership.createMany({
        data: uniqueBranchIds.map((branchId) => ({
          companyMembershipId: membership.id,
          branchId,
          companyId,
          effectiveFrom,
        })),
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

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        action: 'membership.invited',
        resourceType: 'company_membership',
        resourceId: membership.id,
        afterState: { email: user.email, roleIds: uniqueRoleIds, branchIds: uniqueBranchIds },
      },
      tx,
    );

    return tx.companyMembership.findUniqueOrThrow({
      where: { id: membership.id },
      include: {
        user: {
          select: {
            email: true,
            firstName: true,
            lastName: true,
            accountStatus: true,
          },
        },
        userRoles: {
          include: {
            role: { select: { id: true, code: true, name: true, scopeType: true } },
          },
        },
        branchMemberships: {
          where: { effectiveTo: null },
          select: { branchId: true },
        },
      },
    });
  });

  if (!userAlreadyActivated) {
    await queueAndDeliverEmail(createdMembership.user.email, 'invitation', {
      firstName: createdMembership.user.firstName,
      companyName: company.name,
      activateUrl: `${env.APP_URL}/activate?token=${rawInviteToken}`,
      expiresHours: INVITATION_HOURS,
    });
  }

  return mapMemberSummary(createdMembership);
}

export async function updateMembershipStatus(
  companyId: string,
  membershipId: string,
  input: UpdateMembershipStatusInput,
  actorUserId: string,
): Promise<CompanyMemberSummaryDto> {
  const existing = await prisma.companyMembership.findFirst({
    where: { id: membershipId, companyId },
  });

  if (!existing) {
    throw new AppError('Company membership not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  if (existing.isOwner && input.status !== 'ACTIVE') {
    throw new AppError(
      'Cannot suspend or deactivate the primary company owner membership',
      400,
      ERROR_CODES.STATE_TRANSITION_INVALID,
    );
  }

  const nextStatus = input.status as MembershipStatus;
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const member = await tx.companyMembership.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        ...(nextStatus === MembershipStatus.DEACTIVATED ? { leftAt: now } : { leftAt: null }),
      },
      include: {
        user: {
          select: {
            email: true,
            firstName: true,
            lastName: true,
            accountStatus: true,
          },
        },
        userRoles: {
          include: {
            role: { select: { id: true, code: true, name: true, scopeType: true } },
          },
        },
        branchMemberships: {
          where: { effectiveTo: null },
          select: { branchId: true },
        },
      },
    });

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        action: 'membership.status_changed',
        resourceType: 'company_membership',
        resourceId: member.id,
        beforeState: { status: existing.status },
        afterState: { status: nextStatus },
      },
      tx,
    );

    return member;
  });

  return mapMemberSummary(updated);
}
