import type { Request, Response } from 'express';
import { ERROR_CODES, paginationQuerySchema } from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { sendSuccess } from '../../common/httpResponse.js';
import * as membershipsService from './memberships.service.js';

export async function listMembers(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const { page, pageSize } = paginationQuerySchema.parse(req.query);
  const { items, meta } = await membershipsService.listCompanyMembers(
    req.tenant.companyId,
    page,
    pageSize,
  );
  sendSuccess(res, items, 'Company members retrieved', 200, meta);
}

export async function inviteMember(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await membershipsService.inviteCompanyUser(
    req.tenant.companyId,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'User invited to company workspace', 201);
}

export async function updateMemberStatus(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const membershipId = String(req.params.id ?? '');
  const data = await membershipsService.updateMembershipStatus(
    req.tenant.companyId,
    membershipId,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Membership status updated');
}
