import type { Request, Response } from 'express';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { sendSuccess } from '../../common/httpResponse.js';
import * as notificationsService from './notifications.service.js';

export async function listNotifications(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await notificationsService.listUserNotifications(
    req.tenant.companyId,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Notifications retrieved');
}

export async function markRead(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await notificationsService.markNotificationRead(
    req.tenant.companyId,
    req.auth.userId,
    String(req.params.id ?? ''),
  );
  sendSuccess(res, data, 'Notification marked as read');
}

export async function markAllRead(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const updatedCount = await notificationsService.markAllNotificationsRead(
    req.tenant.companyId,
    req.auth.userId,
  );
  sendSuccess(res, { updatedCount }, 'Notifications marked as read');
}

export async function getPreferences(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await notificationsService.getNotificationPreferences(
    req.tenant.companyId,
    req.auth.userId,
  );
  sendSuccess(res, data, 'Notification preferences retrieved');
}

export async function updatePreferences(req: Request, res: Response): Promise<void> {
  if (!req.tenant || !req.auth) {
    throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
  }
  const data = await notificationsService.updateNotificationPreferences(
    req.tenant.companyId,
    req.auth.userId,
    req.body,
  );
  sendSuccess(res, data, 'Notification preferences updated');
}
