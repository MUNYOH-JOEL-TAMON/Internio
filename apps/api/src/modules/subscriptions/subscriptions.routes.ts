import { Router } from 'express';
import { changeModulePlanSchema, PERMISSION_CODES } from '@internio/shared';
import { asyncHandler } from '../../common/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorizePermission } from '../../middleware/authorizePermission.js';
import { resolveTenantContext } from '../../middleware/resolveTenant.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import * as subscriptionsController from './subscriptions.controller.js';

export const subscriptionsRouter = Router();

subscriptionsRouter.use(authenticate, resolveTenantContext);

subscriptionsRouter.get(
  '/current',
  authorizePermission(PERMISSION_CODES.SUBSCRIPTIONS_READ),
  asyncHandler(subscriptionsController.getCurrentSubscriptions),
);

subscriptionsRouter.get(
  '/plans',
  authorizePermission(PERMISSION_CODES.SUBSCRIPTIONS_READ),
  asyncHandler(subscriptionsController.listPlans),
);

subscriptionsRouter.patch(
  '/:moduleCode',
  authorizePermission(PERMISSION_CODES.SUBSCRIPTIONS_MANAGE),
  validateRequest({ body: changeModulePlanSchema }),
  asyncHandler(subscriptionsController.changeModulePlan),
);
