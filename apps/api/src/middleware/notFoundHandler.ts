import type { NextFunction, Request, Response } from 'express';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../common/AppError.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(
    new AppError(
      `Route ${req.method} ${req.originalUrl} not found`,
      404,
      ERROR_CODES.RESOURCE_NOT_FOUND,
    ),
  );
}
