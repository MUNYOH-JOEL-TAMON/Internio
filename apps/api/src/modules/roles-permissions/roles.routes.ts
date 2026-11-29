import { Router } from 'express';
import {
  assignMembershipRolesSchema,
  createCustomRoleSchema,
  PERMISSION_CODES,
  updateRolePermissionsSchema,
} from '@internio/shared';
import { asyncHandler } from '../../common/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorizePermission } from '../../middleware/authorizePermission.js';
import { resolveTenantContext } from '../../middleware/resolveTenant.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import * as rolesController from './roles.controller.js';

export const rolesRouter = Router();
export const membershipsRbacRouter = Router();

rolesRouter.use(authenticate, resolveTenantContext);
rolesRouter.get('/me', asyncHandler(rolesController.getMyRbac));
rolesRouter.get(
  '/',
  authorizePermission(PERMISSION_CODES.ROLES_READ),
  asyncHandler(rolesController.listRoles),
);
rolesRouter.post(
  '/',
  authorizePermission(PERMISSION_CODES.ROLES_MANAGE),
  validateRequest({ body: createCustomRoleSchema }),
  asyncHandler(rolesController.createCustomRole),
);
rolesRouter.patch(
  '/:id/permissions',
  authorizePermission(PERMISSION_CODES.ROLES_MANAGE),
  validateRequest({ body: updateRolePermissionsSchema }),
  asyncHandler(rolesController.updateRolePermissions),
);

membershipsRbacRouter.use(authenticate, resolveTenantContext);
membershipsRbacRouter.post(
  '/:id/roles',
  authorizePermission(PERMISSION_CODES.ROLES_ASSIGN),
  validateRequest({ body: assignMembershipRolesSchema }),
  asyncHandler(rolesController.assignMembershipRoles),
);
