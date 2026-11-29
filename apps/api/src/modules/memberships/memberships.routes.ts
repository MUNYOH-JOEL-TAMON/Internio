import { Router } from 'express';
import {
  inviteCompanyUserSchema,
  PERMISSION_CODES,
  updateMembershipStatusSchema,
} from '@internio/shared';
import { asyncHandler } from '../../common/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorizePermission } from '../../middleware/authorizePermission.js';
import { resolveTenantContext } from '../../middleware/resolveTenant.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import * as membershipsController from './memberships.controller.js';

export const membershipsRouter = Router();

membershipsRouter.use(authenticate, resolveTenantContext);

membershipsRouter.get(
  '/',
  authorizePermission(PERMISSION_CODES.USERS_READ),
  asyncHandler(membershipsController.listMembers),
);

membershipsRouter.post(
  '/invite',
  authorizePermission(PERMISSION_CODES.USERS_INVITE),
  validateRequest({ body: inviteCompanyUserSchema }),
  asyncHandler(membershipsController.inviteMember),
);

membershipsRouter.patch(
  '/:id/status',
  authorizePermission(PERMISSION_CODES.USERS_MANAGE),
  validateRequest({ body: updateMembershipStatusSchema }),
  asyncHandler(membershipsController.updateMemberStatus),
);
