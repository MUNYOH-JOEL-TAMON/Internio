import { Router } from 'express';
import { updateCurrentCompanySchema } from '@internio/shared';
import { asyncHandler } from '../../common/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import { resolveTenantContext } from '../../middleware/resolveTenant.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import * as companiesController from './companies.controller.js';

export const companiesRouter = Router();

companiesRouter.use(authenticate, resolveTenantContext);

companiesRouter.get('/current', asyncHandler(companiesController.getCurrentCompany));
companiesRouter.patch(
  '/current',
  validateRequest({ body: updateCurrentCompanySchema }),
  asyncHandler(companiesController.updateCurrentCompany),
);
