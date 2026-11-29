import { RoleScopeType } from '@prisma/client';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../common/AppError.js';
import { prisma } from '../lib/prisma.js';

export interface RbacRequestContext {
  permissions: Set<string>;
  roles: Array<{
    id: string;
    code: string;
    name: string;
    scopeType: RoleScopeType;
  }>;
  isCompanyWide: boolean;
  assignedBranchIds: string[];
}

declare module 'express-serve-static-core' {
  interface Request {
    rbac?: RbacRequestContext;
  }
}

export async function loadMembershipRbac(
  membershipId: string,
  companyId: string,
): Promise<RbacRequestContext> {
  const now = new Date();
  const [userRoles, branchMemberships] = await Promise.all([
    prisma.userRole.findMany({
      where: { companyMembershipId: membershipId },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: {
                permission: {
                  select: { code: true, isPlatformOnly: true },
                },
              },
            },
          },
        },
      },
    }),
    prisma.branchMembership.findMany({
      where: {
        companyMembershipId: membershipId,
        companyId,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      select: { branchId: true },
    }),
  ]);

  const permissions = new Set<string>();
  const roles: RbacRequestContext['roles'] = [];
  let isCompanyWide = false;

  for (const ur of userRoles) {
    if (ur.role.companyId !== null && ur.role.companyId !== companyId) {
      continue;
    }
    roles.push({
      id: ur.role.id,
      code: ur.role.code,
      name: ur.role.name,
      scopeType: ur.role.scopeType,
    });
    if (ur.role.scopeType === RoleScopeType.COMPANY) {
      isCompanyWide = true;
    }
    for (const rp of ur.role.rolePermissions) {
      if (!rp.permission.isPlatformOnly) {
        permissions.add(rp.permission.code);
      }
    }
  }

  return {
    permissions,
    roles,
    isCompanyWide,
    assignedBranchIds: branchMemberships.map((bm) => bm.branchId),
  };
}

export function authorizePermission(...requiredPermissions: string[]): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (!req.tenant) {
        throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
      }

      if (!req.rbac) {
        req.rbac = await loadMembershipRbac(req.tenant.membershipId, req.tenant.companyId);
      }

      const missing = requiredPermissions.filter((perm) => !req.rbac!.permissions.has(perm));
      if (missing.length > 0) {
        throw new AppError(
          'You do not have permission to perform this action',
          403,
          ERROR_CODES.PERMISSION_DENIED,
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
