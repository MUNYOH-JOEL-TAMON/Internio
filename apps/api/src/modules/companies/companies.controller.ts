import type { Request, Response } from 'express';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { sendSuccess } from '../../common/httpResponse.js';
import * as companiesService from './companies.service.js';

export async function getCurrentCompany(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await companiesService.getCurrentCompany(req.tenant.companyId);
  sendSuccess(res, data, 'Company profile retrieved');
}

export async function updateCurrentCompany(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await companiesService.updateCurrentCompany(
    req.tenant.companyId,
    req.tenant.isOwner,
    req.body,
  );
  sendSuccess(res, data, 'Company profile updated');
}
