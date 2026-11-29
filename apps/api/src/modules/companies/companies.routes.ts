import { Router } from 'express';
import { PERMISSION_CODES, updateCurrentCompanySchema } from '@internio/shared';
import { asyncHandler } from '../../common/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorizePermission } from '../../middleware/authorizePermission.js';
import { resolveTenantContext } from '../../middleware/resolveTenant.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import * as companiesController from './companies.controller.js';

export const companiesRouter = Router();

companiesRouter.use(authenticate, resolveTenantContext);

companiesRouter.get(
  '/current',
  authorizePermission(PERMISSION_CODES.COMPANY_PROFILE_READ),
  asyncHandler(companiesController.getCurrentCompany),
);
companiesRouter.patch(
  '/current',
  authorizePermission(PERMISSION_CODES.COMPANY_SETTINGS_UPDATE),
  validateRequest({ body: updateCurrentCompanySchema }),
  asyncHandler(companiesController.updateCurrentCompany),
);
companiesRouter.get(
  '/current/notifications',
  authorizePermission(PERMISSION_CODES.COMPANY_PROFILE_READ),
  asyncHandler(companiesController.listCompanyNotifications),
);
companiesRouter.patch(
  '/current/notifications/:id/read',
  authorizePermission(PERMISSION_CODES.COMPANY_PROFILE_READ),
  asyncHandler(companiesController.readCompanyNotification),
);
