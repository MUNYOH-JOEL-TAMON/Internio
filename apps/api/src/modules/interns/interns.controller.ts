import type { Request, Response } from 'express';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { sendSuccess } from '../../common/httpResponse.js';
import * as internsService from './interns.service.js';

export async function listInterns(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac) {
    throw new AppError('Tenant or RBAC context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await internsService.listInterns(
    req.tenant.companyId,
    req.tenant.membershipId,
    req.rbac,
  );
  sendSuccess(res, data, 'Interns retrieved');
}

export async function registerIntern(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await internsService.registerIntern(
    req.tenant.companyId,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Intern registered and invitation queued', 201);
}

export async function extendInternship(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const internshipId = String(req.params.internshipId ?? '');
  const data = await internsService.extendInternship(
    req.tenant.companyId,
    internshipId,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Internship extended');
}

export async function completeInternship(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const internshipId = String(req.params.internshipId ?? '');
  const data = await internsService.completeInternship(
    req.tenant.companyId,
    internshipId,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Internship marked completed');
}

export async function terminateInternship(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const internshipId = String(req.params.internshipId ?? '');
  const data = await internsService.terminateInternship(
    req.tenant.companyId,
    internshipId,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Internship terminated');
}

export async function listActivities(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac) {
    throw new AppError('Tenant or RBAC context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const internshipId = String(req.params.internshipId ?? '');
  const data = await internsService.listDailyActivities(
    req.tenant.companyId,
    internshipId,
    req.tenant.membershipId,
    req.rbac,
  );
  sendSuccess(res, data, 'Daily activities retrieved');
}

export async function createActivity(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const internshipId = String(req.params.internshipId ?? '');
  const data = await internsService.createDailyActivity(
    req.tenant.companyId,
    internshipId,
    req.tenant.membershipId,
    req.body,
  );
  sendSuccess(res, data, 'Daily activity saved', 201);
}

export async function submitActivity(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const activityId = String(req.params.activityId ?? '');
  const data = await internsService.submitOrResubmitActivity(
    req.tenant.companyId,
    activityId,
    req.tenant.membershipId,
  );
  sendSuccess(res, data, 'Daily activity submitted for review');
}

export async function reviewActivity(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const activityId = String(req.params.activityId ?? '');
  const data = await internsService.reviewDailyActivity(
    req.tenant.companyId,
    activityId,
    req.tenant.membershipId,
    req.rbac,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Daily activity reviewed');
}

export async function listEvaluations(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac) {
    throw new AppError('Tenant or RBAC context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const internshipId = String(req.params.internshipId ?? '');
  const data = await internsService.listInternEvaluations(
    req.tenant.companyId,
    internshipId,
    req.tenant.membershipId,
    req.rbac,
  );
  sendSuccess(res, data, 'Internship evaluations retrieved');
}

export async function createEvaluation(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const internshipId = String(req.params.internshipId ?? '');
  const data = await internsService.createInternEvaluation(
    req.tenant.companyId,
    internshipId,
    req.tenant.membershipId,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Internship evaluation recorded', 201);
}
