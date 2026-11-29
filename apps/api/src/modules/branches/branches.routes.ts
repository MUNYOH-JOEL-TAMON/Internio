import { Router } from 'express';
import {
  createBranchLocationSchema,
  createBranchSchema,
  PERMISSION_CODES,
  updateBranchLocationSchema,
  updateBranchSchema,
} from '@internio/shared';
import { asyncHandler } from '../../common/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorizePermission } from '../../middleware/authorizePermission.js';
import { enforceEntitlement } from '../../middleware/enforceEntitlement.js';
import { resolveTenantContext } from '../../middleware/resolveTenant.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import * as branchesController from './branches.controller.js';

export const branchesRouter = Router();

branchesRouter.use(authenticate, resolveTenantContext);

branchesRouter.get(
  '/',
  authorizePermission(PERMISSION_CODES.BRANCHES_READ),
  asyncHandler(branchesController.listBranches),
);

branchesRouter.post(
  '/',
  authorizePermission(PERMISSION_CODES.BRANCHES_MANAGE),
  enforceEntitlement('BRANCH_MANAGEMENT', {
    featureKey: 'branches.enabled',
    usageMetricKey: 'branches',
    limitFeatureKey: 'max_branches',
    requestedIncrement: 1,
  }),
  validateRequest({ body: createBranchSchema }),
  asyncHandler(branchesController.createBranch),
);

branchesRouter.get(
  '/:branchId',
  authorizePermission(PERMISSION_CODES.BRANCHES_READ),
  asyncHandler(branchesController.getBranch),
);

branchesRouter.patch(
  '/:branchId',
  authorizePermission(PERMISSION_CODES.BRANCHES_MANAGE),
  validateRequest({ body: updateBranchSchema }),
  asyncHandler(branchesController.updateBranch),
);

branchesRouter.get(
  '/:branchId/dashboard',
  authorizePermission(PERMISSION_CODES.BRANCHES_READ),
  asyncHandler(branchesController.getBranchDashboard),
);

branchesRouter.get(
  '/:branchId/locations',
  authorizePermission(PERMISSION_CODES.BRANCHES_READ),
  asyncHandler(branchesController.listBranchLocations),
);

branchesRouter.post(
  '/:branchId/locations',
  authorizePermission(PERMISSION_CODES.BRANCHES_MANAGE),
  validateRequest({ body: createBranchLocationSchema }),
  asyncHandler(branchesController.createBranchLocation),
);

branchesRouter.patch(
  '/:branchId/locations/:locationId',
  authorizePermission(PERMISSION_CODES.BRANCHES_MANAGE),
  validateRequest({ body: updateBranchLocationSchema }),
  asyncHandler(branchesController.updateBranchLocation),
);
