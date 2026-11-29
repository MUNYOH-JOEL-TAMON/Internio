import type { Request, Response } from 'express';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { sendSuccess } from '../../common/httpResponse.js';
import * as attendanceService from './attendance.service.js';

export async function checkIn(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await attendanceService.checkIn(
    req.tenant.companyId,
    req.tenant.defaultTimezone,
    req.tenant.membershipId,
    req.body,
  );
  sendSuccess(res, data, 'Checked in successfully', 201);
}

export async function checkOut(req: Request, res: Response): Promise<void> {
  if (!req.tenant) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await attendanceService.checkOut(
    req.tenant.companyId,
    req.tenant.membershipId,
    req.body,
  );
  sendSuccess(res, data, 'Checked out successfully');
}

export async function listAttendance(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac) {
    throw new AppError('Tenant or RBAC context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await attendanceService.listAttendance(
    req.tenant.companyId,
    req.tenant.membershipId,
    req.rbac,
  );
  sendSuccess(res, data, 'Attendance records retrieved');
}

export async function correctAttendance(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.rbac || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const id = String(req.params.id ?? '');
  const data = await attendanceService.correctAttendance(
    req.tenant.companyId,
    id,
    req.tenant.membershipId,
    req.rbac,
    req.body,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Attendance record corrected');
}
