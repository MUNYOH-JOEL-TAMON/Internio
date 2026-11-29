import { Router } from 'express';
import {
  attendanceCheckInSchema,
  attendanceCheckOutSchema,
  attendanceCorrectionSchema,
  PERMISSION_CODES,
} from '@internio/shared';
import { asyncHandler } from '../../common/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorizePermission } from '../../middleware/authorizePermission.js';
import { resolveTenantContext } from '../../middleware/resolveTenant.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import * as attendanceController from './attendance.controller.js';

export const attendanceRouter = Router();

attendanceRouter.use(authenticate, resolveTenantContext);

attendanceRouter.get(
  '/',
  authorizePermission(PERMISSION_CODES.ATTENDANCE_READ),
  asyncHandler(attendanceController.listAttendance),
);

attendanceRouter.post(
  '/check-in',
  authorizePermission(PERMISSION_CODES.ATTENDANCE_CHECKIN),
  validateRequest({ body: attendanceCheckInSchema }),
  asyncHandler(attendanceController.checkIn),
);

attendanceRouter.post(
  '/check-out',
  authorizePermission(PERMISSION_CODES.ATTENDANCE_CHECKIN),
  validateRequest({ body: attendanceCheckOutSchema }),
  asyncHandler(attendanceController.checkOut),
);

attendanceRouter.post(
  '/:id/correction',
  authorizePermission(PERMISSION_CODES.ATTENDANCE_CORRECT),
  validateRequest({ body: attendanceCorrectionSchema }),
  asyncHandler(attendanceController.correctAttendance),
);
