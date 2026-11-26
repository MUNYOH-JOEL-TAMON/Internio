import type { HealthStatusData } from '@internio/shared';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';

export async function getHealthStatus(): Promise<HealthStatusData> {
  let database: HealthStatusData['database'] = 'unconfigured';

  if (env.DATABASE_URL) {
    try {
      await prisma.$queryRawUnsafe('SELECT 1');
      database = 'connected';
    } catch {
      database = 'unreachable';
    }
  }

  return {
    status: database === 'unreachable' ? 'degraded' : 'ok',
    service: 'internio-api',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    database,
  };
}
