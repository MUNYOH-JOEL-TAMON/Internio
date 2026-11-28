import type { Request, Response } from 'express';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { sendSuccess } from '../../common/httpResponse.js';
import { env } from '../../config/env.js';
import * as authService from './auth.service.js';

const REFRESH_COOKIE_NAME = 'internio_refresh_token';

function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: (env.COOKIE_SECURE ? 'none' : 'lax') as 'none' | 'lax',
    path: `${env.API_PREFIX}/auth`,
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
    ...(env.NODE_ENV !== 'test' && env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

export async function registerCompany(req: Request, res: Response): Promise<void> {
  const data = await authService.registerCompany(req.body);
  sendSuccess(
    res,
    data,
    'Company registered. Please verify your email to activate your workspace.',
    201,
  );
}

export async function verifyEmail(req: Request, res: Response): Promise<void> {
  const data = await authService.verifyCompanyEmail(req.body.token);
  sendSuccess(res, data, 'Email verified and company workspace activated.');
}

export async function resendVerification(req: Request, res: Response): Promise<void> {
  await authService.resendVerificationEmail(req.body);
  sendSuccess(
    res,
    null,
    'If an unverified company account exists for this email, a new verification link has been sent.',
  );
}

export async function login(req: Request, res: Response): Promise<void> {
  const { session, refreshToken } = await authService.login(req.body, {
    userAgent: req.get('user-agent'),
    ipAddress: req.ip,
  });

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
  sendSuccess(res, session, 'Signed in successfully');
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  const { session, refreshToken } = await authService.refreshSession(rawToken, {
    userAgent: req.get('user-agent'),
    ipAddress: req.ip,
  });

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
  sendSuccess(res, session, 'Session refreshed');
}

export async function logout(req: Request, res: Response): Promise<void> {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  await authService.logoutSession(rawToken);
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SECURE ? 'none' : 'lax',
    path: `${env.API_PREFIX}/auth`,
    ...(env.NODE_ENV !== 'test' && env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  });
  sendSuccess(res, null, 'Signed out successfully');
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  await authService.forgotPassword(req.body);
  sendSuccess(
    res,
    null,
    'If an active account exists for this email, password reset instructions have been sent.',
  );
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  await authService.resetPassword(req.body);
  sendSuccess(res, null, 'Password has been reset. Please sign in with your new password.');
}

export async function activateAccount(req: Request, res: Response): Promise<void> {
  await authService.activateInvitedAccount(req.body);
  sendSuccess(res, null, 'Account activated. You can now sign in.');
}

export async function me(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication is required', 401, ERROR_CODES.AUTH_REQUIRED);
  }
  const data = await authService.getCurrentUserProfile(req.auth.userId, req.auth.sessionId);
  sendSuccess(res, data, 'Authenticated user profile retrieved');
}

export async function workspaces(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication is required', 401, ERROR_CODES.AUTH_REQUIRED);
  }
  const data = await authService.listUserWorkspaces(req.auth.userId, req.auth.sessionId);
  sendSuccess(res, data, 'Available workspaces retrieved');
}

export async function switchWorkspace(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication is required', 401, ERROR_CODES.AUTH_REQUIRED);
  }
  const data = await authService.switchWorkspace(
    req.auth.userId,
    req.auth.sessionId,
    req.body.companyId,
  );
  sendSuccess(res, data, 'Active company workspace switched');
}
