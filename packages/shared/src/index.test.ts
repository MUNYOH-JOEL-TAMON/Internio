import { describe, expect, it } from 'vitest';
import { buildPaginationMeta, ERROR_CODES, paginationQuerySchema } from './index.js';

describe('@internio/shared', () => {
  it('exposes canonical error codes', () => {
    expect(ERROR_CODES.TENANT_SCOPE_VIOLATION).toBe('TENANT_SCOPE_VIOLATION');
    expect(ERROR_CODES.MODULE_NOT_ACTIVE).toBe('MODULE_NOT_ACTIVE');
    expect(ERROR_CODES.VALIDATION_ERROR).toBe('VALIDATION_ERROR');
  });

  it('parses pagination defaults and computes metadata', () => {
    const parsed = paginationQuerySchema.parse({});
    expect(parsed).toEqual({ page: 1, pageSize: 20, sortOrder: 'desc' });

    const meta = buildPaginationMeta(2, 20, 45);
    expect(meta).toEqual({
      page: 2,
      pageSize: 20,
      totalItems: 45,
      totalPages: 3,
    });
  });
});
