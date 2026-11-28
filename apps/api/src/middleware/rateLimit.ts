import rateLimit from 'express-rate-limit';
import { ERROR_CODES } from '@internio/shared';
import { env } from '../config/env.js';

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test' && process.env.ENABLE_TEST_RATE_LIMIT !== 'true',
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many authentication attempts. Please try again shortly.',
      code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
      errors: [],
    });
  },
});
