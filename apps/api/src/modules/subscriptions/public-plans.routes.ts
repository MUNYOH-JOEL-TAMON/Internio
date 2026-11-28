import { Router } from 'express';
import { asyncHandler } from '../../common/asyncHandler.js';
import { listPublicPlans } from './public-plans.controller.js';

export const publicPlansRouter = Router();

publicPlansRouter.get('/plans', asyncHandler(listPublicPlans));
