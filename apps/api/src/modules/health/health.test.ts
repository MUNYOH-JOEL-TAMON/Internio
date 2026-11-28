import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';

describe('API Health & Error Handling', () => {
  const app = createApp();

  it('GET /api/v1/health returns standardized success response', async () => {
    const querySpy = vi.spyOn(prisma, '$queryRawUnsafe').mockResolvedValueOnce([{ '?column?': 1 }]);

    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      status: 'ok',
      service: 'internio-api',
    });
    expect(typeof res.body.data.timestamp).toBe('string');

    querySpy.mockRestore();
  });

  it('returns standardized 404 error payload for unknown routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      message: 'Route GET /api/v1/does-not-exist not found',
      code: 'RESOURCE_NOT_FOUND',
      errors: [],
    });
  });
});
