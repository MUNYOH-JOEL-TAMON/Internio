import { Router } from 'express';
import {
  activateAccountSchema,
  forgotPasswordSchema,
  loginSchema,
  registerCompanySchema,
  resendVerificationSchema,
  resetPasswordSchema,
  switchWorkspaceSchema,
  verifyEmailSchema,
} from '@internio/shared';
import { asyncHandler } from '../../common/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authRateLimiter } from '../../middleware/rateLimit.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import * as authController from './auth.controller.js';

export const authRouter = Router();

authRouter.post(
  '/register-company',
  authRateLimiter,
  validateRequest({ body: registerCompanySchema }),
  asyncHandler(authController.registerCompany),
);

authRouter.post(
  '/verify-email',
  authRateLimiter,
  validateRequest({ body: verifyEmailSchema }),
  asyncHandler(authController.verifyEmail),
);

authRouter.post(
  '/resend-verification',
  authRateLimiter,
  validateRequest({ body: resendVerificationSchema }),
  asyncHandler(authController.resendVerification),
);

authRouter.post(
  '/login',
  authRateLimiter,
  validateRequest({ body: loginSchema }),
  asyncHandler(authController.login),
);

authRouter.post('/refresh', authRateLimiter, asyncHandler(authController.refresh));
authRouter.post('/logout', asyncHandler(authController.logout));

authRouter.post(
  '/forgot-password',
  authRateLimiter,
  validateRequest({ body: forgotPasswordSchema }),
  asyncHandler(authController.forgotPassword),
);

authRouter.post(
  '/reset-password',
  authRateLimiter,
  validateRequest({ body: resetPasswordSchema }),
  asyncHandler(authController.resetPassword),
);

authRouter.post(
  '/activate',
  authRateLimiter,
  validateRequest({ body: activateAccountSchema }),
  asyncHandler(authController.activateAccount),
);

authRouter.get('/me', authenticate, asyncHandler(authController.me));
authRouter.get('/workspaces', authenticate, asyncHandler(authController.workspaces));
authRouter.post(
  '/switch-workspace',
  authenticate,
  validateRequest({ body: switchWorkspaceSchema }),
  asyncHandler(authController.switchWorkspace),
);
