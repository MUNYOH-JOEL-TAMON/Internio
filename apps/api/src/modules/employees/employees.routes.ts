import { Router } from 'express';
import {
  createLeaveRequestSchema,
  createLeaveTypeSchema,
  createPerformanceCycleSchema,
  createPerformanceReviewSchema,
  PERMISSION_CODES,
  registerEmployeeSchema,
  reviewLeaveRequestSchema,
  transferEmployeeSchema,
} from '@internio/shared';
import { asyncHandler } from '../../common/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorizePermission } from '../../middleware/authorizePermission.js';
import { enforceEntitlement } from '../../middleware/enforceEntitlement.js';
import { resolveTenantContext } from '../../middleware/resolveTenant.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import * as employeesController from './employees.controller.js';

export const employeesRouter = Router();

employeesRouter.use(authenticate, resolveTenantContext);

employeesRouter.get(
  '/',
  authorizePermission(PERMISSION_CODES.EMPLOYEES_READ),
  asyncHandler(employeesController.listEmployees),
);

employeesRouter.post(
  '/',
  authorizePermission(PERMISSION_CODES.EMPLOYEES_CREATE),
  enforceEntitlement('EMPLOYEE_MANAGEMENT', {
    featureKey: 'employee.records',
    usageMetricKey: 'active_employees',
    limitFeatureKey: 'max_active_employees',
    requestedIncrement: 1,
  }),
  validateRequest({ body: registerEmployeeSchema }),
  asyncHandler(employeesController.registerEmployee),
);

employeesRouter.post(
  '/:employeeId/transfer',
  authorizePermission(PERMISSION_CODES.EMPLOYEES_UPDATE),
  enforceEntitlement('EMPLOYEE_MANAGEMENT'),
  validateRequest({ body: transferEmployeeSchema }),
  asyncHandler(employeesController.transferEmployee),
);

employeesRouter.get(
  '/leave-types',
  authorizePermission(PERMISSION_CODES.LEAVE_READ),
  asyncHandler(employeesController.listLeaveTypes),
);

employeesRouter.post(
  '/leave-types',
  authorizePermission(PERMISSION_CODES.EMPLOYEES_UPDATE),
  enforceEntitlement('EMPLOYEE_MANAGEMENT', { featureKey: 'employee.leave' }),
  validateRequest({ body: createLeaveTypeSchema }),
  asyncHandler(employeesController.createLeaveType),
);

employeesRouter.get(
  '/leave-requests',
  authorizePermission(PERMISSION_CODES.LEAVE_READ),
  asyncHandler(employeesController.listLeaveRequests),
);

employeesRouter.post(
  '/leave-requests',
  authorizePermission(PERMISSION_CODES.LEAVE_REQUEST),
  enforceEntitlement('EMPLOYEE_MANAGEMENT', { featureKey: 'employee.leave' }),
  validateRequest({ body: createLeaveRequestSchema }),
  asyncHandler(employeesController.submitLeaveRequest),
);

employeesRouter.post(
  '/leave-requests/:id/approve',
  authorizePermission(PERMISSION_CODES.LEAVE_APPROVE),
  enforceEntitlement('EMPLOYEE_MANAGEMENT', { featureKey: 'employee.leave' }),
  validateRequest({ body: reviewLeaveRequestSchema }),
  asyncHandler(employeesController.approveLeaveRequest),
);

employeesRouter.post(
  '/performance-cycles',
  authorizePermission(PERMISSION_CODES.PERFORMANCE_MANAGE),
  enforceEntitlement('EMPLOYEE_MANAGEMENT', { featureKey: 'employee.performance' }),
  validateRequest({ body: createPerformanceCycleSchema }),
  asyncHandler(employeesController.createPerformanceCycle),
);

employeesRouter.post(
  '/performance-cycles/:cycleId/reviews',
  authorizePermission(PERMISSION_CODES.PERFORMANCE_MANAGE),
  enforceEntitlement('EMPLOYEE_MANAGEMENT', { featureKey: 'employee.performance' }),
  validateRequest({ body: createPerformanceReviewSchema }),
  asyncHandler(employeesController.createPerformanceReview),
);
