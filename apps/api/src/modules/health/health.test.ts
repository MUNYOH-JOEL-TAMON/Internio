import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';

describe('API Health & Error Handling', () => {
  const app = createApp();

  it('GET /api/v1/health returns standardized success response', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      status: 'ok',
      service: 'internio-api',
    });
    expect(typeof res.body.data.timestamp).toBe('string');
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
