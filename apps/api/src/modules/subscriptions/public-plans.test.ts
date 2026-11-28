import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';

describe('Public Plans Endpoint', () => {
  const app = createApp();

  it('GET /api/v1/public/plans returns the three core module summaries', async () => {
    const res = await request(app).get('/api/v1/public/plans');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.modules).toHaveLength(3);
    expect(res.body.data.modules.map((m: { moduleCode: string }) => m.moduleCode)).toEqual([
      'INTERN_MANAGEMENT',
      'EMPLOYEE_MANAGEMENT',
      'BRANCH_MANAGEMENT',
    ]);
  });
});
