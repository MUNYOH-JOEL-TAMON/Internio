import { CompanyStatus, MembershipStatus, UserAccountStatus } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { hashPassword } from '../../utils/crypto.js';
import { recordAuditLog } from '../audit/audit.service.js';
import { seedRbacCatalog } from '../roles-permissions/rbac.seed.js';
import { seedSubscriptionCatalog } from '../subscriptions/subscriptions.seed.js';

const app = createApp();

async function resetDb() {
  await prisma.auditLog.deleteMany();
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

describe('Central Admin Dashboard & Audit Foundation', () => {
  beforeEach(async () => {
    await resetDb();
    await seedRbacCatalog(prisma);
    await seedSubscriptionCatalog(prisma);
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('blocks non-platform admins from /api/v1/platform/* and allows Central Admin to configure trials & suspend/reactivate companies', async () => {
    const passwordHash = await hashPassword('Password123');
    await prisma.user.create({
      data: {
        email: 'central@internio.app',
        passwordHash,
        firstName: 'Central',
        lastName: 'Admin',
        isPlatformAdmin: true,
        accountStatus: UserAccountStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
    });

    const companyOwner = await prisma.user.create({
      data: {
        email: 'owner@acme.cm',
        passwordHash,
        firstName: 'Acme',
        lastName: 'Owner',
        isPlatformAdmin: false,
        accountStatus: UserAccountStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
    });
    const acme = await prisma.company.create({
      data: {
        name: 'Acme CM',
        slug: 'acme-cm',
        status: CompanyStatus.ACTIVE,
        defaultTimezone: 'Africa/Douala',
        verifiedAt: new Date(),
      },
    });
    const mem = await prisma.companyMembership.create({
      data: {
        userId: companyOwner.id,
        companyId: acme.id,
        status: MembershipStatus.ACTIVE,
        isOwner: true,
      },
    });
    const adminRole = await prisma.role.findFirstOrThrow({
      where: { companyId: null, code: 'COMPANY_ADMIN' },
    });
    await prisma.userRole.create({
      data: { companyMembershipId: mem.id, roleId: adminRole.id },
    });

    // Company Admin must receive 403 PERMISSION_DENIED on platform routes
    const ownerLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'owner@acme.cm',
      password: 'Password123',
    });
    const ownerToken = ownerLogin.body.data.accessToken as string;

    const escalatedStats = await request(app)
      .get('/api/v1/platform/stats')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(escalatedStats.status).toBe(403);
    expect(escalatedStats.body.code).toBe('PERMISSION_DENIED');

    // Central Admin signs in via unified login
    const centralLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'central@internio.app',
      password: 'Password123',
    });
    expect(centralLogin.status).toBe(200);
    expect(centralLogin.body.data.user.isPlatformAdmin).toBe(true);
    const centralToken = centralLogin.body.data.accessToken as string;

    // Central Admin updates INTERN_MANAGEMENT trial duration from 14 -> 30 days
    const updateTrialRes = await request(app)
      .patch('/api/v1/platform/products/INTERN_MANAGEMENT/trial-policy')
      .set('Authorization', `Bearer ${centralToken}`)
      .send({ trialEnabled: true, trialDays: 30 });
    expect(updateTrialRes.status).toBe(200);
    expect(updateTrialRes.body.data.trialDays).toBe(30);

    // Newly verified company gets the 30-day trial
    await request(app).post('/api/v1/auth/register-company').send({
      companyName: 'New Cohort Ltd',
      defaultTimezone: 'Africa/Douala',
      firstName: 'Sam',
      lastName: 'Eto',
      email: 'sam@newcohort.cm',
      password: 'Password123',
    });
    const outbox = await prisma.emailOutbox.findFirst({ where: { toEmail: 'sam@newcohort.cm' } });
    const verifyToken = new URL(
      (outbox!.payload as { verifyUrl: string }).verifyUrl,
    ).searchParams.get('token')!;
    await request(app).post('/api/v1/auth/verify-email').send({ token: verifyToken });

    const newCompany = await prisma.company.findUniqueOrThrow({
      where: { slug: 'new-cohort-ltd' },
    });
    const internSub = await prisma.companySubscription.findFirstOrThrow({
      where: { companyId: newCompany.id, product: { code: 'INTERN_MANAGEMENT' } },
    });
    const diffDays = Math.round(
      (internSub.trialEndsAt!.getTime() - internSub.trialStartsAt!.getTime()) /
        (24 * 60 * 60 * 1000),
    );
    expect(diffDays).toBe(30);

    // Central Admin suspends Acme CM -> tenant access blocked, data preserved
    const suspendRes = await request(app)
      .patch(`/api/v1/platform/companies/${acme.id}/status`)
      .set('Authorization', `Bearer ${centralToken}`)
      .send({ status: 'SUSPENDED', reason: 'Policy review' });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.data.status).toBe('SUSPENDED');

    const acmeBlocked = await request(app)
      .get('/api/v1/companies/current')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(acmeBlocked.status).toBe(403);

    // Reactivate restores access
    await request(app)
      .patch(`/api/v1/platform/companies/${acme.id}/status`)
      .set('Authorization', `Bearer ${centralToken}`)
      .send({ status: 'ACTIVE' });

    const acmeRestored = await request(app)
      .get('/api/v1/companies/current')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(acmeRestored.status).toBe(200);

    // Audit logs recorded and sensitive fields redacted
    await recordAuditLog({
      action: 'test.redaction',
      resourceType: 'user',
      afterState: { password: 'plaintext-secret', name: 'Safe' },
    });
    const auditRes = await request(app)
      .get('/api/v1/platform/audit-logs')
      .set('Authorization', `Bearer ${centralToken}`);
    expect(auditRes.status).toBe(200);
    const redactedEntry = auditRes.body.data.find(
      (l: { action: string }) => l.action === 'test.redaction',
    );
    expect(redactedEntry.afterState).toEqual({ password: '[REDACTED]', name: 'Safe' });
  });
});
