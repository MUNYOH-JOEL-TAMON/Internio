import { Router } from 'express';
import {
  createPlatformPlanSchema,
  updateCompanyStatusSchema,
  updateProductTrialPolicySchema,
} from '@internio/shared';
import { asyncHandler } from '../../common/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requirePlatformAdmin } from '../../middleware/requirePlatformAdmin.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import * as platformController from './platform-admin.controller.js';

export const platformAdminRouter = Router();

platformAdminRouter.use(authenticate, requirePlatformAdmin);

platformAdminRouter.get('/stats', asyncHandler(platformController.getStats));
platformAdminRouter.get('/companies', asyncHandler(platformController.listCompanies));
platformAdminRouter.patch(
  '/companies/:id/status',
  validateRequest({ body: updateCompanyStatusSchema }),
  asyncHandler(platformController.updateCompanyStatus),
);
platformAdminRouter.get('/products', asyncHandler(platformController.listProducts));
platformAdminRouter.patch(
  '/products/:code/trial-policy',
  validateRequest({ body: updateProductTrialPolicySchema }),
  asyncHandler(platformController.updateProductTrialPolicy),
);
platformAdminRouter.post(
  '/plans',
  validateRequest({ body: createPlatformPlanSchema }),
  asyncHandler(platformController.createPlan),
);
platformAdminRouter.get('/audit-logs', asyncHandler(platformController.listAuditLogs));
platformAdminRouter.get('/notifications', asyncHandler(platformController.listNotifications));
platformAdminRouter.get('/jobs', asyncHandler(platformController.listBackgroundJobs));
platformAdminRouter.post('/jobs/run', asyncHandler(platformController.runBackgroundJobs));
platformAdminRouter.post('/jobs/:id/retry', asyncHandler(platformController.retryBackgroundJob));
