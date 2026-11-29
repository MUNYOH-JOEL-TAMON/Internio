import { Router } from 'express';
import { updateNotificationPreferencesSchema } from '@internio/shared';
import { asyncHandler } from '../../common/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import { resolveTenantContext } from '../../middleware/resolveTenant.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import * as notificationsController from './notifications.controller.js';

export const notificationsRouter = Router();

notificationsRouter.use(authenticate, resolveTenantContext);

notificationsRouter.get('/', asyncHandler(notificationsController.listNotifications));
notificationsRouter.post('/read-all', asyncHandler(notificationsController.markAllRead));
notificationsRouter.patch('/:id/read', asyncHandler(notificationsController.markRead));
notificationsRouter.get('/preferences', asyncHandler(notificationsController.getPreferences));
notificationsRouter.patch(
  '/preferences',
  validateRequest({ body: updateNotificationPreferencesSchema }),
  asyncHandler(notificationsController.updatePreferences),
);
