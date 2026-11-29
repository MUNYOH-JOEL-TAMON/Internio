import crypto from 'node:crypto';
import {
  CompanyStatus,
  MembershipStatus,
  Prisma,
  UserAccountStatus,
  VerificationTokenType,
} from '@prisma/client';
import {
  ERROR_CODES,
  type ActivateAccountInput,
  type AuthSessionData,
  type AuthUserSummary,
  type ForgotPasswordInput,
  type LoginInput,
  type RegisterCompanyInput,
  type RegisterCompanyResponseData,
  type ResendVerificationInput,
  type ResetPasswordInput,
  type VerifyEmailResponseData,
  type WorkspaceMembershipSummary,
} from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { queueAndDeliverEmail } from '../../services/email/email.service.js';
import { recordAuditLog } from '../audit/audit.service.js';
import { activateInitialTrialsForCompany } from '../subscriptions/subscriptions.service.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  signAccessToken,
  verifyPassword,
} from '../../utils/crypto.js';
import {
  findActiveMembershipsForUser,
  findUserByIdentifier,
  findVerificationTokenByHash,
  generateUniqueCompanySlug,
} from './auth.repository.js';

const EMAIL_VERIFICATION_HOURS = 24;
const PASSWORD_RESET_MINUTES = 60;

interface SessionClientMetadata {
  userAgent?: string;
  ipAddress?: string;
}

function mapUserSummary(user: {
  id: string;
  email: string;
  internLoginId: string | null;
  firstName: string;
  lastName: string;
  isPlatformAdmin: boolean;
  emailVerifiedAt: Date | null;
}): AuthUserSummary {
  return {
    id: user.id,
    email: user.email,
    internLoginId: user.internLoginId,
    firstName: user.firstName,
    lastName: user.lastName,
    isPlatformAdmin: user.isPlatformAdmin,
    emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
  };
}

function mapMemberships(
  memberships: Array<{
    id: string;
    companyId: string;
    status: MembershipStatus;
    isOwner: boolean;
    company: {
      name: string;
      slug: string;
      status: CompanyStatus;
      defaultTimezone: string;
    };
  }>,
): WorkspaceMembershipSummary[] {
  return memberships.map((m) => ({
    membershipId: m.id,
    companyId: m.companyId,
    companyName: m.company.name,
    companySlug: m.company.slug,
    companyStatus: m.company.status,
    defaultTimezone: m.company.defaultTimezone,
    membershipStatus: m.status,
    isOwner: m.isOwner,
  }));
}

async function getConfiguredTrialDays(tx: Prisma.TransactionClient): Promise<number> {
  const setting = await tx.platformSetting.findUnique({
    where: { key: 'trial.default_days' },
  });
  if (setting && typeof setting.value === 'object' && setting.value !== null) {
    const days = (setting.value as { days?: unknown }).days;
    if (typeof days === 'number' && Number.isInteger(days) && days > 0) {
      return days;
    }
  }
  return env.DEFAULT_TRIAL_DAYS;
}

export async function registerCompany(
  input: RegisterCompanyInput,
): Promise<RegisterCompanyResponseData> {
  const existingUser = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (existingUser) {
    throw new AppError(
      'An account with this email already exists',
      409,
      ERROR_CODES.RESOURCE_CONFLICT,
    );
  }

  const passwordHash = await hashPassword(input.password);
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + EMAIL_VERIFICATION_HOURS * 60 * 60 * 1000);

  const created = await prisma.$transaction(async (tx) => {
    const slug = await generateUniqueCompanySlug(tx, input.companyName);

    const user = await tx.user.create({
      data: {
        email: input.email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        accountStatus: UserAccountStatus.PENDING_ACTIVATION,
      },
    });

    const company = await tx.company.create({
      data: {
        name: input.companyName,
        slug,
        status: CompanyStatus.PENDING_VERIFICATION,
        defaultTimezone: input.defaultTimezone,
      },
    });

    await tx.companyMembership.create({
      data: {
        userId: user.id,
        companyId: company.id,
        status: MembershipStatus.ACTIVE,
        isOwner: true,
      },
    });

    await tx.verificationToken.create({
      data: {
        userId: user.id,
        companyId: company.id,
        type: VerificationTokenType.EMAIL_VERIFICATION,
        tokenHash,
        expiresAt,
      },
    });

    return { user, company };
  });

  const verifyUrl = `${env.APP_URL}/verify-email?token=${rawToken}`;
  await queueAndDeliverEmail(created.user.email, 'verification', {
    firstName: created.user.firstName,
    companyName: created.company.name,
    verifyUrl,
    expiresHours: EMAIL_VERIFICATION_HOURS,
  });

  return {
    companyId: created.company.id,
    companySlug: created.company.slug,
    email: created.user.email,
    verificationRequired: true,
  };
}

export async function verifyCompanyEmail(rawToken: string): Promise<VerifyEmailResponseData> {
  const tokenHash = hashToken(rawToken);
  const tokenRecord = await findVerificationTokenByHash(
    tokenHash,
    VerificationTokenType.EMAIL_VERIFICATION,
  );

  if (
    !tokenRecord ||
    tokenRecord.consumedAt !== null ||
    tokenRecord.expiresAt <= new Date() ||
    !tokenRecord.company
  ) {
    throw new AppError(
      'Verification link is invalid or has expired',
      400,
      ERROR_CODES.TOKEN_INVALID_OR_EXPIRED,
    );
  }

  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const consumed = await tx.verificationToken.updateMany({
      where: {
        id: tokenRecord.id,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });

    if (consumed.count !== 1) {
      throw new AppError(
        'Verification link has already been used',
        400,
        ERROR_CODES.TOKEN_INVALID_OR_EXPIRED,
      );
    }

    await tx.user.update({
      where: { id: tokenRecord.userId },
      data: {
        emailVerifiedAt: tokenRecord.user.emailVerifiedAt ?? now,
        accountStatus: UserAccountStatus.ACTIVE,
      },
    });

    const updatedCompany = await tx.company.update({
      where: { id: tokenRecord.companyId! },
      data: {
        status: CompanyStatus.ACTIVE,
        verifiedAt: now,
      },
    });

    await tx.companyMembership.updateMany({
      where: {
        userId: tokenRecord.userId,
        companyId: updatedCompany.id,
        joinedAt: null,
      },
      data: {
        joinedAt: now,
      },
    });

    const ownerMembership = await tx.companyMembership.findFirst({
      where: {
        userId: tokenRecord.userId,
        companyId: updatedCompany.id,
      },
    });

    const companyAdminRole = await tx.role.findFirst({
      where: { companyId: null, code: 'COMPANY_ADMIN' },
    });

    if (ownerMembership && companyAdminRole) {
      await tx.userRole.createMany({
        data: [
          {
            companyMembershipId: ownerMembership.id,
            roleId: companyAdminRole.id,
          },
        ],
        skipDuplicates: true,
      });
    }

    await activateInitialTrialsForCompany(
      tx,
      updatedCompany.id,
      tokenRecord.userId,
      tokenRecord.user.email,
    );

    await recordAuditLog(
      {
        actorUserId: tokenRecord.userId,
        companyId: updatedCompany.id,
        action: 'company.verified',
        resourceType: 'company',
        resourceId: updatedCompany.id,
        afterState: { status: updatedCompany.status },
      },
      tx,
    );

    const trialDays = await getConfiguredTrialDays(tx);

    await tx.notification.create({
      data: {
        companyId: updatedCompany.id,
        targetPlatformAdmin: true,
        type: 'company.verified',
        title: 'New company verified',
        message: `${updatedCompany.name} verified its email and entered the configured ${trialDays}-day trial.`,
      },
    });

    return { updatedCompany, trialDays };
  });

  return {
    companyId: result.updatedCompany.id,
    companyName: result.updatedCompany.name,
    companyStatus: result.updatedCompany.status,
    trialDaysConfigured: result.trialDays,
    verifiedAt: now.toISOString(),
  };
}

export async function resendVerificationEmail(input: ResendVerificationInput): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: {
      memberships: {
        where: { isOwner: true },
        include: { company: true },
      },
    },
  });

  if (!user || user.emailVerifiedAt !== null) {
    return;
  }

  const pendingMembership = user.memberships.find(
    (m) => m.company.status === CompanyStatus.PENDING_VERIFICATION,
  );
  if (!pendingMembership) {
    return;
  }

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + EMAIL_VERIFICATION_HOURS * 60 * 60 * 1000);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.verificationToken.updateMany({
      where: {
        userId: user.id,
        type: VerificationTokenType.EMAIL_VERIFICATION,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });

    await tx.verificationToken.create({
      data: {
        userId: user.id,
        companyId: pendingMembership.companyId,
        type: VerificationTokenType.EMAIL_VERIFICATION,
        tokenHash,
        expiresAt,
      },
    });
  });

  await queueAndDeliverEmail(user.email, 'verification', {
    firstName: user.firstName,
    companyName: pendingMembership.company.name,
    verifyUrl: `${env.APP_URL}/verify-email?token=${rawToken}`,
    expiresHours: EMAIL_VERIFICATION_HOURS,
  });
}

export async function login(
  input: LoginInput,
  meta: SessionClientMetadata,
): Promise<{ session: AuthSessionData; refreshToken: string }> {
  const user = await findUserByIdentifier(input.identifier);

  if (!user || !user.passwordHash) {
    throw new AppError('Invalid credentials', 401, ERROR_CODES.INVALID_CREDENTIALS);
  }

  const passwordMatches = await verifyPassword(input.password, user.passwordHash);
  if (!passwordMatches) {
    throw new AppError('Invalid credentials', 401, ERROR_CODES.INVALID_CREDENTIALS);
  }

  if (!user.emailVerifiedAt || user.accountStatus === UserAccountStatus.PENDING_ACTIVATION) {
    throw new AppError(
      'Please verify your email address before signing in',
      403,
      ERROR_CODES.EMAIL_NOT_VERIFIED,
    );
  }

  if (user.accountStatus !== UserAccountStatus.ACTIVE) {
    throw new AppError('Your account is not active', 403, ERROR_CODES.PERMISSION_DENIED);
  }

  const activeMemberships = await findActiveMembershipsForUser(user.id);
  const membershipsSummary = mapMemberships(activeMemberships);
  const activeCompanyId =
    membershipsSummary.length === 1 ? (membershipsSummary[0]?.companyId ?? null) : null;

  const rawRefreshToken = generateOpaqueToken(48);
  const refreshTokenHash = hashToken(rawRefreshToken);
  const familyId = cryptoRandomUuid();
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

  const createdSession = await prisma.refreshSession.create({
    data: {
      userId: user.id,
      familyId,
      tokenHash: refreshTokenHash,
      activeCompanyId,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
      expiresAt,
    },
  });

  const accessToken = signAccessToken({
    sub: user.id,
    sid: createdSession.id,
    isPlatformAdmin: user.isPlatformAdmin,
  });

  return {
    session: {
      accessToken,
      user: mapUserSummary(user),
      memberships: membershipsSummary,
      activeCompanyId,
    },
    refreshToken: rawRefreshToken,
  };
}

function cryptoRandomUuid(): string {
  return crypto.randomUUID();
}

export async function refreshSession(
  rawRefreshToken: string | undefined,
  meta: SessionClientMetadata,
): Promise<{ session: AuthSessionData; refreshToken: string }> {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token is missing', 401, ERROR_CODES.AUTH_REQUIRED);
  }

  const tokenHash = hashToken(rawRefreshToken);
  const existing = await prisma.refreshSession.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!existing) {
    throw new AppError('Invalid refresh session', 401, ERROR_CODES.TOKEN_INVALID_OR_EXPIRED);
  }

  const now = new Date();

  if (existing.revokedAt !== null || existing.rotatedAt !== null) {
    await prisma.refreshSession.updateMany({
      where: {
        familyId: existing.familyId,
        revokedAt: null,
      },
      data: {
        revokedAt: now,
      },
    });
    throw new AppError(
      'Refresh token reuse detected; session revoked',
      401,
      ERROR_CODES.TOKEN_INVALID_OR_EXPIRED,
    );
  }

  if (existing.expiresAt <= now) {
    await prisma.refreshSession.update({
      where: { id: existing.id },
      data: { revokedAt: now },
    });
    throw new AppError('Refresh session has expired', 401, ERROR_CODES.TOKEN_INVALID_OR_EXPIRED);
  }

  if (existing.user.accountStatus !== UserAccountStatus.ACTIVE || !existing.user.emailVerifiedAt) {
    throw new AppError('Account is not active', 403, ERROR_CODES.PERMISSION_DENIED);
  }

  const activeMemberships = await findActiveMembershipsForUser(existing.userId);
  const membershipsSummary = mapMemberships(activeMemberships);
  const validActiveCompanyId =
    existing.activeCompanyId &&
    membershipsSummary.some((m) => m.companyId === existing.activeCompanyId)
      ? existing.activeCompanyId
      : membershipsSummary.length === 1
        ? (membershipsSummary[0]?.companyId ?? null)
        : null;

  const nextRawRefreshToken = generateOpaqueToken(48);
  const nextRefreshTokenHash = hashToken(nextRawRefreshToken);
  const nextExpiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

  const nextSession = await prisma.$transaction(async (tx) => {
    const updated = await tx.refreshSession.updateMany({
      where: {
        id: existing.id,
        rotatedAt: null,
        revokedAt: null,
      },
      data: {
        rotatedAt: now,
      },
    });

    if (updated.count !== 1) {
      throw new AppError('Session rotation conflict', 401, ERROR_CODES.TOKEN_INVALID_OR_EXPIRED);
    }

    return tx.refreshSession.create({
      data: {
        userId: existing.userId,
        familyId: existing.familyId,
        tokenHash: nextRefreshTokenHash,
        activeCompanyId: validActiveCompanyId,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
        expiresAt: nextExpiresAt,
      },
    });
  });

  const accessToken = signAccessToken({
    sub: existing.user.id,
    sid: nextSession.id,
    isPlatformAdmin: existing.user.isPlatformAdmin,
  });

  return {
    session: {
      accessToken,
      user: mapUserSummary(existing.user),
      memberships: membershipsSummary,
      activeCompanyId: validActiveCompanyId,
    },
    refreshToken: nextRawRefreshToken,
  };
}

export async function logoutSession(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) return;

  const tokenHash = hashToken(rawRefreshToken);
  await prisma.refreshSession.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}

export async function forgotPassword(input: ForgotPasswordInput): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (!user || user.accountStatus !== UserAccountStatus.ACTIVE || !user.emailVerifiedAt) {
    return;
  }

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_MINUTES * 60 * 1000);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.verificationToken.updateMany({
      where: {
        userId: user.id,
        type: VerificationTokenType.PASSWORD_RESET,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });

    await tx.verificationToken.create({
      data: {
        userId: user.id,
        type: VerificationTokenType.PASSWORD_RESET,
        tokenHash,
        expiresAt,
      },
    });
  });

  await queueAndDeliverEmail(user.email, 'passwordReset', {
    firstName: user.firstName,
    resetUrl: `${env.APP_URL}/reset-password?token=${rawToken}`,
    expiresMinutes: PASSWORD_RESET_MINUTES,
  });
}

export async function resetPassword(input: ResetPasswordInput): Promise<void> {
  const tokenHash = hashToken(input.token);
  const tokenRecord = await findVerificationTokenByHash(
    tokenHash,
    VerificationTokenType.PASSWORD_RESET,
  );

  if (!tokenRecord || tokenRecord.consumedAt !== null || tokenRecord.expiresAt <= new Date()) {
    throw new AppError(
      'Password reset link is invalid or has expired',
      400,
      ERROR_CODES.TOKEN_INVALID_OR_EXPIRED,
    );
  }

  const newPasswordHash = await hashPassword(input.newPassword);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const consumed = await tx.verificationToken.updateMany({
      where: {
        id: tokenRecord.id,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });

    if (consumed.count !== 1) {
      throw new AppError(
        'Password reset link has already been used',
        400,
        ERROR_CODES.TOKEN_INVALID_OR_EXPIRED,
      );
    }

    await tx.user.update({
      where: { id: tokenRecord.userId },
      data: {
        passwordHash: newPasswordHash,
      },
    });

    await tx.refreshSession.updateMany({
      where: {
        userId: tokenRecord.userId,
        revokedAt: null,
      },
      data: {
        revokedAt: now,
      },
    });
  });
}

export async function activateInvitedAccount(input: ActivateAccountInput): Promise<void> {
  const tokenHash = hashToken(input.token);
  const tokenRecord = await findVerificationTokenByHash(
    tokenHash,
    VerificationTokenType.INVITATION,
  );

  if (!tokenRecord || tokenRecord.consumedAt !== null || tokenRecord.expiresAt <= new Date()) {
    throw new AppError(
      'Activation link is invalid or has expired',
      400,
      ERROR_CODES.TOKEN_INVALID_OR_EXPIRED,
    );
  }

  const passwordHash = await hashPassword(input.password);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const consumed = await tx.verificationToken.updateMany({
      where: {
        id: tokenRecord.id,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });

    if (consumed.count !== 1) {
      throw new AppError(
        'Activation link has already been used',
        400,
        ERROR_CODES.TOKEN_INVALID_OR_EXPIRED,
      );
    }

    await tx.user.update({
      where: { id: tokenRecord.userId },
      data: {
        passwordHash,
        accountStatus: UserAccountStatus.ACTIVE,
        emailVerifiedAt: tokenRecord.user.emailVerifiedAt ?? now,
      },
    });

    await tx.companyMembership.updateMany({
      where: {
        userId: tokenRecord.userId,
        ...(tokenRecord.companyId ? { companyId: tokenRecord.companyId } : {}),
        status: MembershipStatus.INVITED,
      },
      data: {
        status: MembershipStatus.ACTIVE,
        joinedAt: now,
      },
    });
  });
}

export async function getCurrentUserProfile(userId: string, sessionId: string) {
  const [user, session, activeMemberships] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.refreshSession.findUnique({ where: { id: sessionId } }),
    findActiveMembershipsForUser(userId),
  ]);

  if (!user) {
    throw new AppError('User not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const memberships = mapMemberships(activeMemberships);
  const activeCompanyId =
    session?.activeCompanyId && memberships.some((m) => m.companyId === session.activeCompanyId)
      ? session.activeCompanyId
      : memberships.length === 1
        ? (memberships[0]?.companyId ?? null)
        : null;

  return {
    user: mapUserSummary(user),
    memberships,
    activeCompanyId,
  };
}

export async function listUserWorkspaces(userId: string, sessionId: string) {
  const [session, activeMemberships] = await Promise.all([
    prisma.refreshSession.findUnique({ where: { id: sessionId } }),
    findActiveMembershipsForUser(userId),
  ]);

  const memberships = mapMemberships(activeMemberships);
  const activeCompanyId =
    session?.activeCompanyId && memberships.some((m) => m.companyId === session.activeCompanyId)
      ? session.activeCompanyId
      : memberships.length === 1
        ? (memberships[0]?.companyId ?? null)
        : null;

  return {
    memberships,
    activeCompanyId,
  };
}

export async function switchWorkspace(userId: string, sessionId: string, companyId: string) {
  const membership = await prisma.companyMembership.findFirst({
    where: {
      userId,
      companyId,
      status: MembershipStatus.ACTIVE,
      company: {
        status: CompanyStatus.ACTIVE,
      },
    },
    include: {
      company: true,
    },
  });

  if (!membership) {
    throw new AppError(
      'You do not have active access to the requested company workspace',
      403,
      ERROR_CODES.TENANT_SCOPE_VIOLATION,
    );
  }

  await prisma.refreshSession.update({
    where: { id: sessionId },
    data: { activeCompanyId: companyId },
  });

  return {
    activeCompanyId: companyId,
    activeCompany: mapMemberships([membership])[0]!,
  };
}
