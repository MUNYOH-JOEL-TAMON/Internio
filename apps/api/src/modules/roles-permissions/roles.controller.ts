import type { Request, Response } from 'express';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { sendSuccess } from '../../common/httpResponse.js';
import * as rolesService from './roles.service.js';

export async function listRoles(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await rolesService.listRolesAndCatalog(req.tenant.companyId);
  sendSuccess(res, data, 'Roles and permission catalog retrieved');
}

export async function getMyRbac(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await rolesService.getMyRbacContext(req.tenant.membershipId, req.tenant.companyId);
  sendSuccess(res, data, 'Effective permissions retrieved');
}

export async function createCustomRole(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await rolesService.createCustomRole(req.tenant.companyId, req.body);
  sendSuccess(res, data, 'Custom role created', 201);
}

export async function updateRolePermissions(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const roleId = String(req.params.id ?? '');
  const data = await rolesService.updateCustomRolePermissions(
    req.tenant.companyId,
    roleId,
    req.body,
  );
  sendSuccess(res, data, 'Role permissions updated');
}

export async function assignMembershipRoles(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const membershipId = String(req.params.id ?? '');
  const data = await rolesService.assignRolesToMembership(
    req.tenant.companyId,
    membershipId,
    req.body,
  );
  sendSuccess(res, data, 'Membership roles updated');
}
