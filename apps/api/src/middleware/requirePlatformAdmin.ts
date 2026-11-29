import type { NextFunction, Request, Response } from 'express';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../common/AppError.js';

export function requirePlatformAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new AppError('Authentication is required', 401, ERROR_CODES.AUTH_REQUIRED));
    return;
  }

  if (!req.auth.isPlatformAdmin) {
    next(
      new AppError(
        'Platform administrator privileges are required',
        403,
        ERROR_CODES.PERMISSION_DENIED,
      ),
    );
    return;
  }

  next();
}
