import { Router } from 'express';
import { PERMISSION_CODES } from '@internio/shared';
import { asyncHandler } from '../../common/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorizePermission } from '../../middleware/authorizePermission.js';
import { resolveTenantContext } from '../../middleware/resolveTenant.js';
import * as reportsController from './reports.controller.js';

export const reportsRouter = Router();

reportsRouter.use(authenticate, resolveTenantContext);

reportsRouter.get(
  '/overview',
  authorizePermission(PERMISSION_CODES.REPORTS_READ),
  asyncHandler(reportsController.getOverviewReport),
);
reportsRouter.get(
  '/attendance',
  authorizePermission(PERMISSION_CODES.REPORTS_READ),
  asyncHandler(reportsController.getAttendanceReport),
);
reportsRouter.get(
  '/interns',
  authorizePermission(PERMISSION_CODES.REPORTS_READ),
  asyncHandler(reportsController.getInternReport),
);
reportsRouter.get(
  '/employees',
  authorizePermission(PERMISSION_CODES.REPORTS_READ),
  asyncHandler(reportsController.getEmployeeReport),
);
reportsRouter.get(
  '/leave',
  authorizePermission(PERMISSION_CODES.REPORTS_READ),
  asyncHandler(reportsController.getLeaveReport),
);
reportsRouter.get(
  '/performance',
  authorizePermission(PERMISSION_CODES.REPORTS_READ),
  asyncHandler(reportsController.getPerformanceReport),
);
reportsRouter.get(
  '/exports',
  authorizePermission(PERMISSION_CODES.REPORTS_READ),
  asyncHandler(reportsController.listExportHistory),
);
reportsRouter.get(
  '/export',
  authorizePermission(PERMISSION_CODES.REPORTS_EXPORT),
  asyncHandler(reportsController.exportReport),
);
