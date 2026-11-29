import type {
  AssignMembershipRolesInput,
  CreateCustomRoleInput,
  EffectiveRbacContextDto,
  PermissionCatalogItemDto,
  RoleSummaryDto,
  UpdateRolePermissionsInput,
} from '@internio/shared';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { prisma } from '../../lib/prisma.js';
import { loadMembershipRbac } from '../../middleware/authorizePermission.js';

function slugifyRoleCode(name: string): string {
  return (
    name
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'CUSTOM_ROLE'
  );
}

function mapRoleSummary(role: {
  id: string;
  companyId: string | null;
  code: string;
  name: string;
  description: string | null;
  scopeType: 'COMPANY' | 'ASSIGNED_BRANCHES' | 'OWN';
  isSystem: boolean;
  rolePermissions: Array<{ permission: { code: string } }>;
}): RoleSummaryDto {
  return {
    id: role.id,
    companyId: role.companyId,
    code: role.code,
    name: role.name,
    description: role.description,
    scopeType: role.scopeType,
    isSystem: role.isSystem,
    permissionCodes: role.rolePermissions.map((rp) => rp.permission.code),
  };
}

export async function listRolesAndCatalog(companyId: string): Promise<{
  roles: RoleSummaryDto[];
  permissions: PermissionCatalogItemDto[];
}> {
  const [roles, permissions] = await Promise.all([
    prisma.role.findMany({
      where: {
        OR: [{ companyId: null, isSystem: true }, { companyId }],
      },
      include: {
        rolePermissions: {
          include: {
            permission: { select: { code: true } },
          },
        },
      },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    }),
    prisma.permission.findMany({
      where: { isPlatformOnly: false },
      select: { code: true, moduleCode: true, description: true },
      orderBy: [{ moduleCode: 'asc' }, { code: 'asc' }],
    }),
  ]);

  return {
    roles: roles.map(mapRoleSummary),
    permissions,
  };
}

export async function createCustomRole(
  companyId: string,
  input: CreateCustomRoleInput,
): Promise<RoleSummaryDto> {
  const validPermissions = await prisma.permission.findMany({
    where: {
      code: { in: input.permissionCodes },
      isPlatformOnly: false,
    },
  });

  if (validPermissions.length !== new Set(input.permissionCodes).size) {
    throw new AppError(
      'One or more permission codes are invalid or not assignable to company roles',
      400,
      ERROR_CODES.VALIDATION_ERROR,
    );
  }

  const baseCode = slugifyRoleCode(input.name);
  let code = baseCode;
  const existing = await prisma.role.findFirst({
    where: { companyId, code },
  });
  if (existing) {
    code = `${baseCode}_${Date.now().toString(36).toUpperCase()}`;
  }

  const created = await prisma.$transaction(async (tx) => {
    const role = await tx.role.create({
      data: {
        companyId,
        code,
        name: input.name,
        description: input.description ?? null,
        scopeType: input.scopeType,
        isSystem: false,
      },
    });

    await tx.rolePermission.createMany({
      data: validPermissions.map((p) => ({
        roleId: role.id,
        permissionId: p.id,
      })),
    });

    return tx.role.findUniqueOrThrow({
      where: { id: role.id },
      include: {
        rolePermissions: {
          include: { permission: { select: { code: true } } },
        },
      },
    });
  });

  return mapRoleSummary(created);
}

export async function updateCustomRolePermissions(
  companyId: string,
  roleId: string,
  input: UpdateRolePermissionsInput,
): Promise<RoleSummaryDto> {
  const role = await prisma.role.findUnique({ where: { id: roleId } });

  if (!role) {
    throw new AppError('Role not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  if (role.isSystem || role.companyId === null) {
    throw new AppError(
      'System role templates cannot be modified',
      403,
      ERROR_CODES.PERMISSION_DENIED,
    );
  }

  if (role.companyId !== companyId) {
    throw new AppError('Role not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const validPermissions = await prisma.permission.findMany({
    where: {
      code: { in: input.permissionCodes },
      isPlatformOnly: false,
    },
  });

  if (validPermissions.length !== new Set(input.permissionCodes).size) {
    throw new AppError(
      'One or more permission codes are invalid or not assignable',
      400,
      ERROR_CODES.VALIDATION_ERROR,
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
    await tx.rolePermission.createMany({
      data: validPermissions.map((p) => ({
        roleId: role.id,
        permissionId: p.id,
      })),
    });

    return tx.role.findUniqueOrThrow({
      where: { id: role.id },
      include: {
        rolePermissions: {
          include: { permission: { select: { code: true } } },
        },
      },
    });
  });

  return mapRoleSummary(updated);
}

export async function assignRolesToMembership(
  companyId: string,
  membershipId: string,
  input: AssignMembershipRolesInput,
): Promise<EffectiveRbacContextDto> {
  const membership = await prisma.companyMembership.findFirst({
    where: { id: membershipId, companyId },
  });

  if (!membership) {
    throw new AppError('Company membership not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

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

  const uniqueBranchIds = input.branchIds ? Array.from(new Set(input.branchIds)) : undefined;
  if (uniqueBranchIds && uniqueBranchIds.length > 0) {
    const branches = await prisma.branch.findMany({
      where: {
        id: { in: uniqueBranchIds },
        companyId,
      },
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

  await prisma.$transaction(async (tx) => {
    await tx.userRole.deleteMany({
      where: { companyMembershipId: membership.id },
    });

    await tx.userRole.createMany({
      data: uniqueRoleIds.map((roleId) => ({
        companyMembershipId: membership.id,
        roleId,
      })),
    });

    if (uniqueBranchIds !== undefined) {
      await tx.branchMembership.deleteMany({
        where: { companyMembershipId: membership.id, companyId },
      });

      if (uniqueBranchIds.length > 0) {
        const effectiveFrom = new Date();
        await tx.branchMembership.createMany({
          data: uniqueBranchIds.map((branchId) => ({
            companyMembershipId: membership.id,
            branchId,
            companyId,
            effectiveFrom,
          })),
        });
      }
    }
  });

  const effective = await loadMembershipRbac(membership.id, companyId);
  return {
    permissions: Array.from(effective.permissions),
    roles: effective.roles,
    isCompanyWide: effective.isCompanyWide,
    assignedBranchIds: effective.assignedBranchIds,
  };
}

export async function getMyRbacContext(
  membershipId: string,
  companyId: string,
): Promise<EffectiveRbacContextDto> {
  const effective = await loadMembershipRbac(membershipId, companyId);
  return {
    permissions: Array.from(effective.permissions),
    roles: effective.roles,
    isCompanyWide: effective.isCompanyWide,
    assignedBranchIds: effective.assignedBranchIds,
  };
}
