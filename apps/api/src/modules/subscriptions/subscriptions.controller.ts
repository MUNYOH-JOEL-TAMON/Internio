import type { Request, Response } from 'express';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { sendSuccess } from '../../common/httpResponse.js';
import * as subscriptionsService from './subscriptions.service.js';

export async function getCurrentSubscriptions(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await subscriptionsService.getCompanySubscriptions(req.tenant.companyId);
  sendSuccess(res, data, 'Company module subscriptions retrieved');
}

export async function listPlans(_req: Request, res: Response): Promise<void> {
  const data = await subscriptionsService.listAvailablePlans();
  sendSuccess(res, data, 'Subscription plans retrieved');
}

export async function changeModulePlan(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const moduleCode = String(req.params.moduleCode ?? '').toUpperCase();
  const data = await subscriptionsService.selectOrUpgradeModulePlan(
    req.tenant.companyId,
    moduleCode,
    req.body.planId,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Module subscription updated');
}
