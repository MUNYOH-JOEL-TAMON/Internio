import { Router } from 'express';
import { asyncHandler } from '../../common/asyncHandler.js';
import { checkHealth } from './health.controller.js';

export const healthRouter = Router();

healthRouter.get('/', asyncHandler(checkHealth));
