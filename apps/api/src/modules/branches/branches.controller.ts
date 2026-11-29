import type { Request, Response } from 'express';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { sendSuccess } from '../../common/httpResponse.js';
import * as branchesService from './branches.service.js';

export async function listBranches(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac) {
    throw new AppError('Tenant or RBAC context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await branchesService.listBranches(
    req.tenant.companyId,
    req.tenant.defaultTimezone,
    req.rbac,
  );
  sendSuccess(res, data, 'Branches retrieved');
}

export async function createBranch(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await branchesService.createBranch(
    req.tenant.companyId,
    req.tenant.defaultTimezone,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Branch created', 201);
}

export async function getBranch(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const branchId = String(req.params.branchId ?? '');
  const data = await branchesService.getBranchById(
    req.tenant.companyId,
    req.tenant.defaultTimezone,
    branchId,
    req.rbac,
  );
  sendSuccess(res, data, 'Branch retrieved');
}

export async function updateBranch(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const branchId = String(req.params.branchId ?? '');
  const data = await branchesService.updateBranch(
    req.tenant.companyId,
    req.tenant.defaultTimezone,
    branchId,
    req.rbac,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Branch updated');
}

export async function listBranchLocations(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const branchId = String(req.params.branchId ?? '');
  const data = await branchesService.listBranchLocations(
    req.tenant.companyId,
    branchId,
    req.rbac,
  );
  sendSuccess(res, data, 'Branch locations retrieved');
}

export async function createBranchLocation(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const branchId = String(req.params.branchId ?? '');
  const data = await branchesService.createBranchLocation(
    req.tenant.companyId,
    branchId,
    req.rbac,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Branch location created', 201);
}

export async function updateBranchLocation(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const branchId = String(req.params.branchId ?? '');
  const locationId = String(req.params.locationId ?? '');
  const data = await branchesService.updateBranchLocation(
    req.tenant.companyId,
    branchId,
    locationId,
    req.rbac,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Branch location updated');
}

export async function getBranchDashboard(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const branchId = String(req.params.branchId ?? '');
  const data = await branchesService.getBranchDashboard(
    req.tenant.companyId,
    req.tenant.defaultTimezone,
    branchId,
    req.rbac,
  );
  sendSuccess(res, data, 'Branch dashboard retrieved');
}
