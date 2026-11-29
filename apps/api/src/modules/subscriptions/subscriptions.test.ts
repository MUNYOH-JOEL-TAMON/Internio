import {
  CompanyStatus,
  MembershipStatus,
  SubscriptionStatus,
  UserAccountStatus,
} from '@prisma/client';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middleware/authenticate.js';
import { enforceEntitlement } from '../../middleware/enforceEntitlement.js';
import { errorHandler } from '../../middleware/errorHandler.js';
import { resolveTenantContext } from '../../middleware/resolveTenant.js';
import { hashPassword } from '../../utils/crypto.js';
import { seedRbacCatalog } from '../roles-permissions/rbac.seed.js';
import { seedSubscriptionCatalog } from './subscriptions.seed.js';

const app = createApp();

function createEntitledTestApp() {
  const testApp = express();
  testApp.use(express.json());
  testApp.post(
    '/test/interns',
    authenticate,
    resolveTenantContext,
    enforceEntitlement('INTERN_MANAGEMENT', {
      featureKey: 'intern.onboarding',
      usageMetricKey: 'active_interns',
      limitFeatureKey: 'max_active_interns',
      requestedIncrement: 1,
    }),
    (_req, res) => {
      res.status(200).json({ success: true, message: 'Allowed', data: {} });
    },
  );
  testApp.use(errorHandler);
  return testApp;
}

async function resetDb() {
  await prisma.subscriptionEvent.deleteMany();
  await prisma.billingTransaction.deleteMany();
  await prisma.subscriptionUsage.deleteMany();
  await prisma.companySubscription.deleteMany();
  await prisma.billingAccount.deleteMany();
  await prisma.planFeature.deleteMany();
  await prisma.subscriptionPlan.deleteMany();
  await prisma.product.deleteMany();
  await prisma.branchMembership.deleteMany();
  await prisma.userRole.deleteMany();
  await prisma.rolePermission.deleteMany();
  await prisma.role.deleteMany();
  await prisma.permission.deleteMany();
  await prisma.branch.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.emailOutbox.deleteMany();
  await prisma.verificationToken.deleteMany();
  await prisma.refreshSession.deleteMany();
  await prisma.companyMembership.deleteMany();
  await prisma.company.deleteMany();
  await prisma.user.deleteMany();
}

describe('Subscription & Trial Engine', () => {
  beforeEach(async () => {
    await resetDb();
    await seedRbacCatalog(prisma);
    await seedSubscriptionCatalog(prisma);
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('activates independent trials on verification and isolates module plan upgrades', async () => {
    await request(app).post('/api/v1/auth/register-company').send({
      companyName: 'Bamenda Builders',
      defaultTimezone: 'Africa/Douala',
      firstName: 'Clara',
      lastName: 'Ndi',
      email: 'clara@bamenda.cm',
      password: 'Password123',
    });

    const outbox = await prisma.emailOutbox.findFirst({ where: { toEmail: 'clara@bamenda.cm' } });
    const verifyUrl = (outbox!.payload as { verifyUrl: string }).verifyUrl;
    const token = new URL(verifyUrl).searchParams.get('token')!;
    await request(app).post('/api/v1/auth/verify-email').send({ token });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      identifier: 'clara@bamenda.cm',
      password: 'Password123',
    });
    const accessToken = loginRes.body.data.accessToken as string;

    const subsRes = await request(app)
      .get('/api/v1/subscriptions/current')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(subsRes.status).toBe(200);
    expect(subsRes.body.data).toHaveLength(3);
    expect(subsRes.body.data.every((s: { status: string }) => s.status === 'TRIALING')).toBe(true);

    // Upgrade ONLY INTERN_MANAGEMENT to INTERN_GROWTH
    const plansRes = await request(app)
      .get('/api/v1/subscriptions/plans')
      .set('Authorization', `Bearer ${accessToken}`);
    const internGrowth = plansRes.body.data.find(
      (p: { code: string }) => p.code === 'INTERN_GROWTH',
    );
    expect(internGrowth).toBeDefined();

    const upgradeRes = await request(app)
      .patch('/api/v1/subscriptions/INTERN_MANAGEMENT')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ planId: internGrowth.id });
    expect(upgradeRes.status).toBe(200);
    expect(upgradeRes.body.data.status).toBe('ACTIVE');
    expect(upgradeRes.body.data.planCode).toBe('INTERN_GROWTH');

    // EMPLOYEE_MANAGEMENT remains untouched (still TRIALING)
    const afterSubs = await request(app)
      .get('/api/v1/subscriptions/current')
      .set('Authorization', `Bearer ${accessToken}`);
    const empSub = afterSubs.body.data.find(
      (s: { productCode: string }) => s.productCode === 'EMPLOYEE_MANAGEMENT',
    );
    expect(empSub.status).toBe('TRIALING');
  });

  it('enforces module expiry and usage limits while keeping subscription management accessible', async () => {
    const passwordHash = await hashPassword('Password123');
    const user = await prisma.user.create({
      data: {
        email: 'owner@trial.cm',
        passwordHash,
        firstName: 'Owner',
        lastName: 'Trial',
        accountStatus: UserAccountStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
    });
    const company = await prisma.company.create({
      data: {
        name: 'Trial Expiry Co',
        slug: 'trial-expiry-co',
        status: CompanyStatus.ACTIVE,
        defaultTimezone: 'Africa/Douala',
        verifiedAt: new Date(),
      },
    });
    const membership = await prisma.companyMembership.create({
      data: {
        userId: user.id,
        companyId: company.id,
        status: MembershipStatus.ACTIVE,
        isOwner: true,
      },
    });
    const adminRole = await prisma.role.findFirstOrThrow({
      where: { companyId: null, code: 'COMPANY_ADMIN' },
    });
    await prisma.userRole.create({
      data: { companyMembershipId: membership.id, roleId: adminRole.id },
    });

    const internProduct = await prisma.product.findUniqueOrThrow({
      where: { code: 'INTERN_MANAGEMENT' },
    });
    const internStarter = await prisma.subscriptionPlan.findFirstOrThrow({
      where: { productId: internProduct.id, code: 'INTERN_STARTER' },
    });

    const sub = await prisma.companySubscription.create({
      data: {
        companyId: company.id,
        productId: internProduct.id,
        planId: internStarter.id,
        status: SubscriptionStatus.TRIALING,
        trialStartsAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
        trialEndsAt: new Date(Date.now() - 1000), // already expired
      },
    });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      identifier: 'owner@trial.cm',
      password: 'Password123',
    });
    const accessToken = loginRes.body.data.accessToken as string;

    const testApp = createEntitledTestApp();

    // Expired trial blocks operational endpoint with MODULE_NOT_ACTIVE
    const blockedRes = await request(testApp)
      .post('/test/interns')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.code).toBe('MODULE_NOT_ACTIVE');

    // Billing/subscriptions endpoint remains accessible so company can upgrade
    const canViewBilling = await request(app)
      .get('/api/v1/subscriptions/current')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(canViewBilling.status).toBe(200);
    expect(canViewBilling.body.data[0].status).toBe('EXPIRED');

    // Upgrade to ACTIVE, then test usage limit reached
    await request(app)
      .patch('/api/v1/subscriptions/INTERN_MANAGEMENT')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ planId: internStarter.id });

    await prisma.subscriptionUsage.create({
      data: {
        companySubscriptionId: sub.id,
        companyId: company.id,
        metricKey: 'active_interns',
        currentCount: 25, // at limit of INTERN_STARTER (25)
      },
    });

    const limitRes = await request(testApp)
      .post('/test/interns')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(limitRes.status).toBe(403);
    expect(limitRes.body.code).toBe('USAGE_LIMIT_REACHED');
  });
});
