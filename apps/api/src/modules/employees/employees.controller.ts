import type { Request, Response } from 'express';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { sendSuccess } from '../../common/httpResponse.js';
import * as employeesService from './employees.service.js';

export async function listEmployees(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac) {
    throw new AppError('Tenant or RBAC context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await employeesService.listEmployees(
    req.tenant.companyId,
    req.tenant.membershipId,
    req.rbac,
  );
  sendSuccess(res, data, 'Employees retrieved');
}

export async function registerEmployee(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await employeesService.registerEmployee(
    req.tenant.companyId,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Employee registered', 201);
}

export async function transferEmployee(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const id = String(req.params.employeeId ?? '');
  const data = await employeesService.transferEmployee(
    req.tenant.companyId,
    id,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Employee record updated');
}

export async function createLeaveType(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await employeesService.createLeaveType(req.tenant.companyId, req.body);
  sendSuccess(res, data, 'Leave type created', 201);
}

export async function listLeaveTypes(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await employeesService.listLeaveTypes(req.tenant.companyId);
  sendSuccess(res, data, 'Leave types retrieved');
}

export async function submitLeaveRequest(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await employeesService.submitLeaveRequest(
    req.tenant.companyId,
    req.tenant.membershipId,
    req.body,
  );
  sendSuccess(res, data, 'Leave request submitted', 201);
}

export async function listLeaveRequests(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac) {
    throw new AppError('Tenant or RBAC context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await employeesService.listLeaveRequests(
    req.tenant.companyId,
    req.tenant.membershipId,
    req.rbac,
  );
  sendSuccess(res, data, 'Leave requests retrieved');
}

export async function approveLeaveRequest(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const id = String(req.params.id ?? '');
  const data = await employeesService.approveLeaveRequest(
    req.tenant.companyId,
    id,
    req.tenant.membershipId,
    req.body?.comment,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Leave request approved');
}

export async function createPerformanceCycle(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await employeesService.createPerformanceCycle(req.tenant.companyId, req.body);
  sendSuccess(res, data, 'Performance cycle created', 201);
}

export async function createPerformanceReview(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const cycleId = String(req.params.cycleId ?? '');
  const data = await employeesService.createPerformanceReview(
    req.tenant.companyId,
    cycleId,
    req.tenant.membershipId,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Performance review recorded', 201);
}
