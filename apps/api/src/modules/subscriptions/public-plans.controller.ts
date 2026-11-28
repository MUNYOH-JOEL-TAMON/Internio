import type { Request, Response } from 'express';
import { sendSuccess } from '../../common/httpResponse.js';
import { getPublicPlansCatalog } from './public-plans.service.js';

export async function listPublicPlans(_req: Request, res: Response): Promise<void> {
  const catalog = getPublicPlansCatalog();
  sendSuccess(res, catalog, 'Public module plans retrieved');
}
