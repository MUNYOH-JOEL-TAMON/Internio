import type { Response } from 'express';
import type { ApiSuccessResponse, PaginationMeta } from '@internio/shared';

export function sendSuccess<T>(
  res: Response,
  data: T,
  message = 'Operation completed successfully',
  statusCode = 200,
  meta?: PaginationMeta,
): Response {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    message,
    data,
    ...(meta ? { meta } : {}),
  };

  return res.status(statusCode).json(payload);
}
