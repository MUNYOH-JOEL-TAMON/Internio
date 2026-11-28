import { CompanyStatus, MembershipStatus } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../common/AppError.js';
import { prisma } from '../lib/prisma.js';

export interface TenantRequestContext {
  companyId: string;
  membershipId: string;
  isOwner: boolean;
  companyStatus: CompanyStatus;
  defaultTimezone: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    tenant?: TenantRequestContext;
  }
}

const uuidSchema = z.string().uuid();

export async function resolveTenantContext(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.auth) {
      throw new AppError('Authentication is required', 401, ERROR_CODES.AUTH_REQUIRED);
    }

    const headerCompanyId = req.get('x-company-id')?.trim();
    let targetCompanyId: string | null = null;

    if (headerCompanyId) {
      const parsed = uuidSchema.safeParse(headerCompanyId);
      if (!parsed.success) {
        throw new AppError(
          'Invalid company context header',
          403,
          ERROR_CODES.TENANT_SCOPE_VIOLATION,
        );
      }
      targetCompanyId = parsed.data;
    } else {
      const session = await prisma.refreshSession.findUnique({
        where: { id: req.auth.sessionId },
        select: { activeCompanyId: true },
      });
      targetCompanyId = session?.activeCompanyId ?? null;
    }

    if (!targetCompanyId) {
      const activeMemberships = await prisma.companyMembership.findMany({
        where: {
          userId: req.auth.userId,
          status: MembershipStatus.ACTIVE,
          company: { status: CompanyStatus.ACTIVE },
        },
        select: { companyId: true },
        take: 2,
      });

      if (activeMemberships.length === 1) {
        targetCompanyId = activeMemberships[0]!.companyId;
      } else {
        throw new AppError(
          'Active company workspace must be selected',
          400,
          ERROR_CODES.VALIDATION_ERROR,
        );
      }
    }

    const membership = await prisma.companyMembership.findFirst({
      where: {
        userId: req.auth.userId,
        companyId: targetCompanyId,
        status: MembershipStatus.ACTIVE,
        company: {
          status: CompanyStatus.ACTIVE,
        },
      },
      include: {
        company: {
          select: {
            id: true,
            status: true,
            defaultTimezone: true,
          },
        },
      },
    });

    if (!membership) {
      throw new AppError(
        'Access to the requested company workspace is denied',
        403,
        ERROR_CODES.TENANT_SCOPE_VIOLATION,
      );
    }

    req.tenant = {
      companyId: membership.company.id,
      membershipId: membership.id,
      isOwner: membership.isOwner,
      companyStatus: membership.company.status,
      defaultTimezone: membership.company.defaultTimezone,
    };

    next();
  } catch (error) {
    next(error);
  }
}
