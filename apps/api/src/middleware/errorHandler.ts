import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { ERROR_CODES, type ApiErrorDetail, type ApiErrorResponse } from '@internio/shared';
import { AppError } from '../common/AppError.js';
import { env } from '../config/env.js';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): Response {
  if (err instanceof AppError) {
    const payload: ApiErrorResponse = {
      success: false,
      message: err.message,
      code: err.code,
      errors: err.errors,
    };
    return res.status(err.statusCode).json(payload);
  }

  if (err instanceof ZodError) {
    const errors: ApiErrorDetail[] = err.issues.map((issue) => ({
      field: issue.path.join('.') || undefined,
      message: issue.message,
      code: issue.code,
    }));
    const payload: ApiErrorResponse = {
      success: false,
      message: 'Request validation failed',
      code: ERROR_CODES.VALIDATION_ERROR,
      errors,
    };
    return res.status(400).json(payload);
  }

  if (env.NODE_ENV !== 'test') {
    console.error('[UnhandledError]', err);
  }

  const payload: ApiErrorResponse = {
    success: false,
    message:
      env.NODE_ENV === 'production'
        ? 'An unexpected error occurred'
        : err instanceof Error
          ? err.message
          : 'An unexpected error occurred',
    code: ERROR_CODES.INTERNAL_ERROR,
    errors: [],
  };

  return res.status(500).json(payload);
}
