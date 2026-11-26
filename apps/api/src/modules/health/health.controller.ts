import type { Request, Response } from 'express';
import { sendSuccess } from '../../common/httpResponse.js';
import { getHealthStatus } from './health.service.js';

export async function checkHealth(_req: Request, res: Response): Promise<void> {
  const health = await getHealthStatus();
  const statusCode = health.status === 'ok' ? 200 : 503;
  sendSuccess(res, health, 'Service health status retrieved', statusCode);
}
