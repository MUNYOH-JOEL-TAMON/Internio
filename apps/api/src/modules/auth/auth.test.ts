import { MembershipStatus, UserAccountStatus, VerificationTokenType } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { generateOpaqueToken, hashToken } from '../../utils/crypto.js';

const app = createApp();

async function resetTestDatabase() {
  await prisma.notification.deleteMany();
  await prisma.emailOutbox.deleteMany();
  await prisma.verificationToken.deleteMany();
  await prisma.refreshSession.deleteMany();
  await prisma.companyMembership.deleteMany();
  await prisma.company.deleteMany();
  await prisma.user.deleteMany();
  await prisma.platformSetting.deleteMany();
}

function extractVerifyTokenFromOutbox(payload: unknown): string {
  const verifyUrl = (payload as { verifyUrl?: string }).verifyUrl ?? '';
  const url = new URL(verifyUrl);
  return url.searchParams.get('token') ?? '';
}

function extractResetTokenFromOutbox(payload: unknown): string {
  const resetUrl = (payload as { resetUrl?: string }).resetUrl ?? '';
  const url = new URL(resetUrl);
  return url.searchParams.get('token') ?? '';
}

describe('Auth & Company Self-Onboarding Integration Tests', () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await resetTestDatabase();
    await prisma.$disconnect();
  });

  it('registers a company, blocks unverified login, verifies email once, notifies Central Admin, and logs in', async () => {
    await prisma.platformSetting.create({
      data: {
        key: 'trial.default_days',
        value: { days: 21 },
      },
    });

    const registerRes = await request(app).post('/api/v1/auth/register-company').send({
      companyName: 'Buea Tech Labs',
      defaultTimezone: 'Africa/Douala',
      firstName: 'Joel',
      lastName: 'Ndong',
      email: 'Joel.Admin@BueaTech.cm',
      password: 'Password123',
    });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.data.verificationRequired).toBe(true);
    expect(registerRes.body.data.email).toBe('joel.admin@bueatech.cm');

    // Unverified login must be blocked
    const blockedLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'joel.admin@bueatech.cm',
      password: 'Password123',
    });
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.body.code).toBe('EMAIL_NOT_VERIFIED');

    // Verify token stored hashed, raw token delivered to outbox
    const outbox = await prisma.emailOutbox.findFirst({
      where: { toEmail: 'joel.admin@bueatech.cm', template: 'verification' },
    });
    expect(outbox).not.toBeNull();
    const rawToken = extractVerifyTokenFromOutbox(outbox!.payload);
    expect(rawToken.length).toBeGreaterThan(20);

    const storedToken = await prisma.verificationToken.findFirst();
    expect(storedToken?.tokenHash).toBe(hashToken(rawToken));
    expect(storedToken?.tokenHash).not.toBe(rawToken);

    // Verify email activates company and reads configurable 21-day trial
    const verifyRes = await request(app).post('/api/v1/auth/verify-email').send({
      token: rawToken,
    });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.companyStatus).toBe('ACTIVE');
    expect(verifyRes.body.data.trialDaysConfigured).toBe(21);

    // Central Admin notification created
    const adminNotification = await prisma.notification.findFirst({
      where: { targetPlatformAdmin: true, type: 'company.verified' },
    });
    expect(adminNotification).not.toBeNull();

    // Token cannot be reused
    const reuseVerify = await request(app).post('/api/v1/auth/verify-email').send({
      token: rawToken,
    });
    expect(reuseVerify.status).toBe(400);
    expect(reuseVerify.body.code).toBe('TOKEN_INVALID_OR_EXPIRED');

    // Login succeeds and returns HttpOnly refresh cookie + access token
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      identifier: 'joel.admin@bueatech.cm',
      password: 'Password123',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.accessToken).toBeTruthy();
    expect(loginRes.body.data.memberships).toHaveLength(1);
    expect(loginRes.body.data.activeCompanyId).toBe(registerRes.body.data.companyId);
    expect(loginRes.headers['set-cookie']).toBeDefined();

    // /me endpoint works with Bearer access token
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('joel.admin@bueatech.cm');
  });

  it('rotates refresh tokens and revokes entire session family on token reuse', async () => {
    await request(app).post('/api/v1/auth/register-company').send({
      companyName: 'Douala Logistics',
      defaultTimezone: 'Africa/Douala',
      firstName: 'Amina',
      lastName: 'Fomba',
      email: 'amina@douala.cm',
      password: 'Password123',
    });
    const outbox = await prisma.emailOutbox.findFirst({ where: { toEmail: 'amina@douala.cm' } });
    await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: extractVerifyTokenFromOutbox(outbox!.payload) });

    const agent1 = request.agent(app);
    const loginRes = await agent1.post('/api/v1/auth/login').send({
      identifier: 'amina@douala.cm',
      password: 'Password123',
    });
    const initialCookies = loginRes.headers['set-cookie'];

    // First refresh rotates token cleanly
    const refresh1 = await agent1.post('/api/v1/auth/refresh');
    expect(refresh1.status).toBe(200);
    expect(refresh1.body.data.accessToken).toBeTruthy();

    // Replay the old (already rotated) cookie -> must trigger reuse detection & revoke family
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', initialCookies!);
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.code).toBe('TOKEN_INVALID_OR_EXPIRED');

    // Subsequent refresh on the legitimate rotated cookie must now also fail because family is revoked
    const refreshAfterRevoke = await agent1.post('/api/v1/auth/refresh');
    expect(refreshAfterRevoke.status).toBe(401);
  });

  it('supports forgot-password, single-use reset revoking active sessions, and logout', async () => {
    await request(app).post('/api/v1/auth/register-company').send({
      companyName: 'Yaounde Digital',
      defaultTimezone: 'Africa/Douala',
      firstName: 'Paul',
      lastName: 'Biya',
      email: 'paul@yaounde.cm',
      password: 'Password123',
    });
    const outbox = await prisma.emailOutbox.findFirst({ where: { toEmail: 'paul@yaounde.cm' } });
    await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: extractVerifyTokenFromOutbox(outbox!.payload) });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      identifier: 'paul@yaounde.cm',
      password: 'Password123',
    });
    const oldAccessToken = loginRes.body.data.accessToken as string;

    // Generic forgot-password works for unknown email without leaking existence
    const unknownForgot = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nobody@unknown.cm' });
    expect(unknownForgot.status).toBe(200);

    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'paul@yaounde.cm' });
    expect(forgotRes.status).toBe(200);

    const resetOutbox = await prisma.emailOutbox.findFirst({
      where: { toEmail: 'paul@yaounde.cm', template: 'passwordReset' },
    });
    const resetToken = extractResetTokenFromOutbox(resetOutbox!.payload);

    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      token: resetToken,
      newPassword: 'NewPassword456',
    });
    expect(resetRes.status).toBe(200);

    // Previous access token is immediately rejected because session was revoked
    const meWithOldToken = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${oldAccessToken}`);
    expect(meWithOldToken.status).toBe(401);

    // Old password rejected with generic error, new password works
    const wrongLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'paul@yaounde.cm',
      password: 'Password123',
    });
    expect(wrongLogin.status).toBe(401);
    expect(wrongLogin.body.code).toBe('INVALID_CREDENTIALS');

    const agent = request.agent(app);
    const newLogin = await agent.post('/api/v1/auth/login').send({
      identifier: 'paul@yaounde.cm',
      password: 'NewPassword456',
    });
    expect(newLogin.status).toBe(200);

    await agent.post('/api/v1/auth/logout');
    const meAfterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${newLogin.body.data.accessToken}`);
    expect(meAfterLogout.status).toBe(401);
  });

  it('activates an invited intern account and allows sign-in by globally unique Intern ID', async () => {
    const company = await prisma.company.create({
      data: {
        name: 'Limbe Engineering',
        slug: 'limbe-engineering',
        status: 'ACTIVE',
        defaultTimezone: 'Africa/Douala',
      },
    });
    const internUser = await prisma.user.create({
      data: {
        email: 'intern@limbe.cm',
        internLoginId: 'INT-2026-0042',
        firstName: 'Nadine',
        lastName: 'Etonde',
        accountStatus: UserAccountStatus.PENDING_ACTIVATION,
      },
    });
    await prisma.companyMembership.create({
      data: {
        userId: internUser.id,
        companyId: company.id,
        status: MembershipStatus.INVITED,
      },
    });

    const rawInviteToken = generateOpaqueToken(32);
    await prisma.verificationToken.create({
      data: {
        userId: internUser.id,
        companyId: company.id,
        type: VerificationTokenType.INVITATION,
        tokenHash: hashToken(rawInviteToken),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    const activateRes = await request(app).post('/api/v1/auth/activate').send({
      token: rawInviteToken,
      password: 'InternPass999',
    });
    expect(activateRes.status).toBe(200);

    const loginById = await request(app).post('/api/v1/auth/login').send({
      identifier: 'INT-2026-0042',
      password: 'InternPass999',
    });
    expect(loginById.status).toBe(200);
    expect(loginById.body.data.user.internLoginId).toBe('INT-2026-0042');
    expect(loginById.body.data.memberships).toHaveLength(1);
  });
});
