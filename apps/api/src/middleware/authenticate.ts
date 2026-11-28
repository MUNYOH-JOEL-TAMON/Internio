import { UserAccountStatus } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { ERROR_CODES } from '@internio/shared';
import { AppError } from '../common/AppError.js';
import { prisma } from '../lib/prisma.js';
import { verifyAccessToken } from '../utils/crypto.js';

export interface AuthRequestContext {
  userId: string;
  sessionId: string;
  isPlatformAdmin: boolean;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthRequestContext;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication is required', 401, ERROR_CODES.AUTH_REQUIRED);
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new AppError('Authentication is required', 401, ERROR_CODES.AUTH_REQUIRED);
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError(
        'Access token is invalid or expired',
        401,
        ERROR_CODES.TOKEN_INVALID_OR_EXPIRED,
      );
    }

    const session = await prisma.refreshSession.findUnique({
      where: { id: payload.sid },
      include: {
        user: {
          select: {
            id: true,
            accountStatus: true,
            emailVerifiedAt: true,
            isPlatformAdmin: true,
          },
        },
      },
    });

    if (
      !session ||
      session.userId !== payload.sub ||
      session.revokedAt !== null ||
      session.rotatedAt !== null ||
      session.expiresAt <= new Date()
    ) {
      throw new AppError('Session is no longer active', 401, ERROR_CODES.AUTH_REQUIRED);
    }

    if (
      session.user.accountStatus !== UserAccountStatus.ACTIVE ||
      !session.user.emailVerifiedAt
    ) {
      throw new AppError('Account is not active', 403, ERROR_CODES.PERMISSION_DENIED);
    }

    req.auth = {
      userId: session.user.id,
      sessionId: session.id,
      isPlatformAdmin: session.user.isPlatformAdmin,
    };

    next();
  } catch (error) {
    next(error);
  }
}
