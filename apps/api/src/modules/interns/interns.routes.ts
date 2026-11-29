import { Router } from 'express';
import {
  completeInternshipSchema,
  createDailyActivitySchema,
  createInternEvaluationSchema,
  extendInternshipSchema,
  PERMISSION_CODES,
  registerInternSchema,
  reviewDailyActivitySchema,
  terminateInternshipSchema,
} from '@internio/shared';
import { asyncHandler } from '../../common/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorizePermission } from '../../middleware/authorizePermission.js';
import { enforceEntitlement } from '../../middleware/enforceEntitlement.js';
import { resolveTenantContext } from '../../middleware/resolveTenant.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import * as internsController from './interns.controller.js';

export const internsRouter = Router();

internsRouter.use(authenticate, resolveTenantContext);

internsRouter.get(
  '/',
  authorizePermission(PERMISSION_CODES.INTERNS_READ),
  asyncHandler(internsController.listInterns),
);

internsRouter.post(
  '/',
  authorizePermission(PERMISSION_CODES.INTERNS_CREATE),
  enforceEntitlement('INTERN_MANAGEMENT', {
    featureKey: 'intern.onboarding',
    usageMetricKey: 'active_interns',
    limitFeatureKey: 'max_active_interns',
    requestedIncrement: 1,
  }),
  validateRequest({ body: registerInternSchema }),
  asyncHandler(internsController.registerIntern),
);

internsRouter.post(
  '/internships/:internshipId/extend',
  authorizePermission(PERMISSION_CODES.INTERNS_UPDATE),
  enforceEntitlement('INTERN_MANAGEMENT'),
  validateRequest({ body: extendInternshipSchema }),
  asyncHandler(internsController.extendInternship),
);

internsRouter.post(
  '/internships/:internshipId/complete',
  authorizePermission(PERMISSION_CODES.INTERNS_UPDATE),
  enforceEntitlement('INTERN_MANAGEMENT'),
  validateRequest({ body: completeInternshipSchema }),
  asyncHandler(internsController.completeInternship),
);

internsRouter.post(
  '/internships/:internshipId/terminate',
  authorizePermission(PERMISSION_CODES.INTERNS_UPDATE),
  enforceEntitlement('INTERN_MANAGEMENT'),
  validateRequest({ body: terminateInternshipSchema }),
  asyncHandler(internsController.terminateInternship),
);

internsRouter.get(
  '/internships/:internshipId/activities',
  authorizePermission(PERMISSION_CODES.INTERNS_READ),
  asyncHandler(internsController.listActivities),
);

internsRouter.post(
  '/internships/:internshipId/activities',
  authorizePermission(PERMISSION_CODES.INTERNS_READ),
  enforceEntitlement('INTERN_MANAGEMENT', { featureKey: 'intern.daily_activities' }),
  validateRequest({ body: createDailyActivitySchema }),
  asyncHandler(internsController.createActivity),
);

internsRouter.post(
  '/activities/:activityId/submit',
  authorizePermission(PERMISSION_CODES.INTERNS_READ),
  enforceEntitlement('INTERN_MANAGEMENT', { featureKey: 'intern.daily_activities' }),
  asyncHandler(internsController.submitActivity),
);

internsRouter.post(
  '/activities/:activityId/review',
  authorizePermission(PERMISSION_CODES.INTERNS_UPDATE),
  enforceEntitlement('INTERN_MANAGEMENT', { featureKey: 'intern.daily_activities' }),
  validateRequest({ body: reviewDailyActivitySchema }),
  asyncHandler(internsController.reviewActivity),
);

internsRouter.get(
  '/internships/:internshipId/evaluations',
  authorizePermission(PERMISSION_CODES.INTERNS_READ),
  asyncHandler(internsController.listEvaluations),
);

internsRouter.post(
  '/internships/:internshipId/evaluations',
  authorizePermission(PERMISSION_CODES.INTERNS_EVALUATE),
  enforceEntitlement('INTERN_MANAGEMENT', { featureKey: 'intern.evaluations' }),
  validateRequest({ body: createInternEvaluationSchema }),
  asyncHandler(internsController.createEvaluation),
);
