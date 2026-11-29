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
    req.body,
    req.auth?.userId,
  );
  sendSuccess(res, data, 'Company profile updated');
}

export async function listCompanyNotifications(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await companiesService.getCompanyNotifications(
    req.tenant.companyId,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Company notifications retrieved');
}

export async function readCompanyNotification(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const id = String(req.params.id ?? '');
  await companiesService.markNotificationAsRead(req.tenant.companyId, req.auth.userId, id);
  sendSuccess(res, null, 'Notification marked as read');
}
