import type { Request, Response } from 'express';
import {
  ERROR_CODES,
  reportExportQuerySchema,
  reportFilterQuerySchema,
} from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { sendSuccess } from '../../common/httpResponse.js';
import * as reportsService from './reports.service.js';

function assertContext(req: Request) {
  if (!req.tenant || !req.rbac || !req.auth) {
    throw new AppError('Tenant or RBAC context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  return { tenant: req.tenant, rbac: req.rbac, auth: req.auth };
}

export async function getOverviewReport(req: Request, res: Response): Promise<void> {
  const { tenant, rbac } = assertContext(req);
  const filters = reportFilterQuerySchema.parse(req.query);
  const data = await reportsService.getOverviewReport(
    tenant.companyId,
    tenant.defaultTimezone,
    tenant.membershipId,
    rbac,
    filters,
  );
  sendSuccess(res, data, 'Overview report generated');
}

export async function getAttendanceReport(req: Request, res: Response): Promise<void> {
  const { tenant, rbac } = assertContext(req);
  const filters = reportFilterQuerySchema.parse(req.query);
  const data = await reportsService.getAttendanceReport(
    tenant.companyId,
    tenant.defaultTimezone,
    tenant.membershipId,
    rbac,
    filters,
  );
  sendSuccess(res, data, 'Attendance report generated');
}

export async function getInternReport(req: Request, res: Response): Promise<void> {
  const { tenant, rbac } = assertContext(req);
  const filters = reportFilterQuerySchema.parse(req.query);
  const data = await reportsService.getInternReport(
    tenant.companyId,
    tenant.defaultTimezone,
    tenant.membershipId,
    rbac,
    filters,
  );
  sendSuccess(res, data, 'Intern report generated');
}

export async function getEmployeeReport(req: Request, res: Response): Promise<void> {
  const { tenant, rbac } = assertContext(req);
  const filters = reportFilterQuerySchema.parse(req.query);
  const data = await reportsService.getEmployeeReport(
    tenant.companyId,
    tenant.defaultTimezone,
    tenant.membershipId,
    rbac,
    filters,
  );
  sendSuccess(res, data, 'Employee report generated');
}

export async function getLeaveReport(req: Request, res: Response): Promise<void> {
  const { tenant, rbac } = assertContext(req);
  const filters = reportFilterQuerySchema.parse(req.query);
  const data = await reportsService.getLeaveReport(
    tenant.companyId,
    tenant.defaultTimezone,
    tenant.membershipId,
    rbac,
    filters,
  );
  sendSuccess(res, data, 'Leave report generated');
}

export async function getPerformanceReport(req: Request, res: Response): Promise<void> {
  const { tenant, rbac } = assertContext(req);
  const filters = reportFilterQuerySchema.parse(req.query);
  const data = await reportsService.getPerformanceReport(
    tenant.companyId,
    tenant.defaultTimezone,
    tenant.membershipId,
    rbac,
    filters,
  );
  sendSuccess(res, data, 'Performance report generated');
}

export async function exportReport(req: Request, res: Response): Promise<void> {
  const { tenant, rbac, auth } = assertContext(req);
  const query = reportExportQuerySchema.parse(req.query);
  const { buffer, filename, mimeType } = await reportsService.exportReport(
    tenant.companyId,
    tenant.defaultTimezone,
    tenant.membershipId,
    rbac,
    query,
    auth.userId,
  );
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(buffer);
}

export async function listExportHistory(req: Request, res: Response): Promise<void> {
  const { tenant } = assertContext(req);
  const data = await reportsService.listExportHistory(tenant.companyId);
  sendSuccess(res, data, 'Export history retrieved');
}
