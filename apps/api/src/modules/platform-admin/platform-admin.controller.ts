import type { Request, Response } from 'express';
import { ERROR_CODES, paginationQuerySchema } from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { sendSuccess } from '../../common/httpResponse.js';
import * as jobsService from '../jobs/jobs.service.js';
import * as platformService from './platform-admin.service.js';

export async function getStats(_req: Request, res: Response): Promise<void> {
  const data = await platformService.getPlatformStats();
  sendSuccess(res, data, 'Platform statistics retrieved');
}

export async function listCompanies(req: Request, res: Response): Promise<void> {
  const { page, pageSize } = paginationQuerySchema.parse(req.query);
  const { items, meta } = await platformService.listPlatformCompanies(page, pageSize);
  sendSuccess(res, items, 'Companies retrieved', 200, meta);
}

export async function updateCompanyStatus(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication is required', 401, ERROR_CODES.AUTH_REQUIRED);
  }
  const companyId = String(req.params.id ?? '');
  const data = await platformService.updatePlatformCompanyStatus(
    companyId,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Company status updated');
}

export async function listProducts(_req: Request, res: Response): Promise<void> {
  const data = await platformService.listPlatformProducts();
  sendSuccess(res, data, 'Platform products retrieved');
}

export async function updateProductTrialPolicy(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication is required', 401, ERROR_CODES.AUTH_REQUIRED);
  }
  const code = String(req.params.code ?? '').toUpperCase();
  const data = await platformService.updateProductTrialPolicy(code, req.body, req.auth.userId);
  sendSuccess(res, data, 'Product trial policy updated');
}

export async function createPlan(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication is required', 401, ERROR_CODES.AUTH_REQUIRED);
  }
  const data = await platformService.createPlatformPlan(req.body, req.auth.userId);
  sendSuccess(res, data, 'Subscription plan created', 201);
}

export async function listAuditLogs(req: Request, res: Response): Promise<void> {
  const { page, pageSize } = paginationQuerySchema.parse(req.query);
  const action = typeof req.query.action === 'string' ? req.query.action : undefined;
  const companyId = typeof req.query.companyId === 'string' ? req.query.companyId : undefined;

  const { items, meta } = await platformService.listAuditLogs({
    page,
    pageSize,
    action,
    companyId,
  });
  sendSuccess(res, items, 'Audit logs retrieved', 200, meta);
}

export async function listNotifications(_req: Request, res: Response): Promise<void> {
  const data = await platformService.listPlatformNotifications();
  sendSuccess(res, data, 'Platform notifications retrieved');
}

export async function listBackgroundJobs(req: Request, res: Response): Promise<void> {
  const companyId = typeof req.query.companyId === 'string' ? req.query.companyId : undefined;
  const data = await jobsService.listJobs(companyId);
  sendSuccess(res, data, 'Background jobs retrieved');
}

export async function runBackgroundJobs(_req: Request, res: Response): Promise<void> {
  await jobsService.enqueueJob({ jobType: 'INTERNSHIP_EXPIRY_REMINDER' });
  await jobsService.enqueueJob({ jobType: 'TRIAL_SUBSCRIPTION_REMINDER' });
  const summary = await jobsService.processDueJobs();
  sendSuccess(res, summary, 'Background jobs processed');
}

export async function retryBackgroundJob(req: Request, res: Response): Promise<void> {
  const data = await jobsService.retryJob(String(req.params.id ?? ''));
  sendSuccess(res, data, 'Background job requeued');
}
