import {
  BackgroundJobStatus,
  CompanyStatus,
  MembershipStatus,
  SubscriptionStatus,
  UserAccountStatus,
} from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { hashPassword } from '../../utils/crypto.js';
import { enqueueJob, processDueJobs, registerJobHandler } from '../jobs/jobs.service.js';
import { dispatchNotification } from '../notifications/notifications.service.js';
import { seedRbacCatalog } from '../roles-permissions/rbac.seed.js';
import { seedSubscriptionCatalog } from '../subscriptions/subscriptions.seed.js';

const app = createApp();

async function resetDb() {
  await prisma.auditLog.deleteMany();
  await prisma.backgroundJob.deleteMany();
  await prisma.reportExportHistory.deleteMany();
  await prisma.notificationPreference.deleteMany();
  await prisma.attendanceCorrection.deleteMany();
  await prisma.attendanceSession.deleteMany();
  await prisma.attendancePolicy.deleteMany();
  await prisma.performanceReview.deleteMany();
  await prisma.performanceCycle.deleteMany();
  await prisma.leaveRequest.deleteMany();
  await prisma.leaveBalanceTransaction.deleteMany();
  await prisma.leaveBalance.deleteMany();
  await prisma.leaveType.deleteMany();
  await prisma.employmentHistory.deleteMany();
  await prisma.employee.deleteMany();
  await prisma.department.deleteMany();
  await prisma.internEvaluation.deleteMany();
  await prisma.internActivityReview.deleteMany();
  await prisma.internDailyActivity.deleteMany();
  await prisma.internship.deleteMany();
  await prisma.intern.deleteMany();
  await prisma.branchLocation.deleteMany();
  await prisma.branchMembership.deleteMany();
  await prisma.subscriptionEvent.deleteMany();
  await prisma.billingTransaction.deleteMany();
  await prisma.subscriptionUsage.deleteMany();
  await prisma.companySubscription.deleteMany();
  await prisma.billingAccount.deleteMany();
  await prisma.planFeature.deleteMany();
  await prisma.subscriptionPlan.deleteMany();
  await prisma.product.deleteMany();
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

describe('Phase 5: Reports, PDF/Excel Exports, Notifications & Background Jobs', () => {
  beforeEach(async () => {
    await resetDb();
    await seedRbacCatalog(prisma);
    await seedSubscriptionCatalog(prisma);
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('generates scoped timezone-aware reports, enforces branch scope, and exports valid PDF and Excel files', async () => {
    const passwordHash = await hashPassword('Password123');
    const [adminUser, branchAdminUser, platformAdminUser] = await Promise.all([
      prisma.user.create({
        data: {
          email: 'cadmin@phase5.cm',
          passwordHash,
          firstName: 'Admin',
          lastName: 'User',
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: 'branchadmin@phase5.cm',
          passwordHash,
          firstName: 'Branch',
          lastName: 'Lead',
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: 'platform@phase5.cm',
          passwordHash,
          firstName: 'Platform',
          lastName: 'Admin',
          isPlatformAdmin: true,
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);

    const company = await prisma.company.create({
      data: {
        name: 'Phase5 Analytics',
        slug: 'phase5-analytics',
        defaultTimezone: 'Africa/Douala',
        status: CompanyStatus.ACTIVE,
        verifiedAt: new Date(),
      },
    });

    const [branchA, branchB] = await Promise.all([
      prisma.branch.create({
        data: { companyId: company.id, name: 'Douala HQ', code: 'DLA', timezone: 'Africa/Douala' },
      }),
      prisma.branch.create({
        data: {
          companyId: company.id,
          name: 'New York Hub',
          code: 'NYC',
          timezone: 'America/New_York',
        },
      }),
    ]);

    const [memAdmin, memBranchAdmin] = await Promise.all([
      prisma.companyMembership.create({
        data: {
          companyId: company.id,
          userId: adminUser.id,
          status: MembershipStatus.ACTIVE,
          isOwner: true,
        },
      }),
      prisma.companyMembership.create({
        data: {
          companyId: company.id,
          userId: branchAdminUser.id,
          status: MembershipStatus.ACTIVE,
        },
      }),
    ]);

    const [companyAdminRole, branchAdminRole] = await Promise.all([
      prisma.role.findFirstOrThrow({ where: { companyId: null, code: 'COMPANY_ADMIN' } }),
      prisma.role.findFirstOrThrow({ where: { companyId: null, code: 'BRANCH_ADMIN' } }),
    ]);

    await Promise.all([
      prisma.userRole.create({
        data: { companyMembershipId: memAdmin.id, roleId: companyAdminRole.id },
      }),
      prisma.userRole.create({
        data: { companyMembershipId: memBranchAdmin.id, roleId: branchAdminRole.id },
      }),
      prisma.branchMembership.create({
        data: {
          companyId: company.id,
          companyMembershipId: memBranchAdmin.id,
          branchId: branchA.id,
        },
      }),
    ]);

    const todayLocal = new Date().toISOString().slice(0, 10);
    await prisma.attendanceSession.createMany({
      data: [
        {
          companyId: company.id,
          companyMembershipId: memAdmin.id,
          personType: 'EMPLOYEE',
          branchId: branchA.id,
          localDate: todayLocal,
          checkInAt: new Date(),
          status: 'CHECKED_IN',
          isLate: false,
        },
        {
          companyId: company.id,
          companyMembershipId: memBranchAdmin.id,
          personType: 'EMPLOYEE',
          branchId: branchB.id,
          localDate: todayLocal,
          checkInAt: new Date(),
          status: 'LATE',
          isLate: true,
        },
      ],
    });

    const [adminLogin, branchLogin] = await Promise.all([
      request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: adminUser.email, password: 'Password123' }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: branchAdminUser.email, password: 'Password123' }),
    ]);
    const adminToken = adminLogin.body.data.accessToken as string;
    const branchToken = branchLogin.body.data.accessToken as string;

    // Company Admin sees both branches & timezone
    const overviewRes = await request(app)
      .get(`/api/v1/reports/overview?from=${todayLocal}&to=${todayLocal}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.meta.timezone).toBe('Africa/Douala');
    expect(overviewRes.body.data.totals.attendanceSessions).toBe(2);
    expect(overviewRes.body.data.branchComparisons).toHaveLength(2);

    // Branch Admin is blocked from Branch B (America/New_York) with 403 BRANCH_SCOPE_VIOLATION
    const forbiddenRes = await request(app)
      .get(`/api/v1/reports/attendance?branchId=${branchB.id}&from=${todayLocal}&to=${todayLocal}`)
      .set('Authorization', `Bearer ${branchToken}`);
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.code).toBe('BRANCH_SCOPE_VIOLATION');

    // Branch Admin allowed for Branch A only
    const branchOkRes = await request(app)
      .get(`/api/v1/reports/attendance?branchId=${branchA.id}&from=${todayLocal}&to=${todayLocal}`)
      .set('Authorization', `Bearer ${branchToken}`);
    expect(branchOkRes.status).toBe(200);
    expect(branchOkRes.body.data.summary.totalSessions).toBe(1);

    // Real binary PDF export (%PDF-)
    const pdfRes = await request(app)
      .get(
        `/api/v1/reports/export?reportType=OVERVIEW&format=pdf&from=${todayLocal}&to=${todayLocal}`,
      )
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(Buffer.isBuffer(pdfRes.body)).toBe(true);
    expect(pdfRes.body.subarray(0, 4).toString('ascii')).toBe('%PDF');

    // Real binary Excel .xlsx export (PK ZIP header)
    const xlsxRes = await request(app)
      .get(
        `/api/v1/reports/export?reportType=ATTENDANCE&format=xlsx&from=${todayLocal}&to=${todayLocal}`,
      )
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers['content-type']).toContain('spreadsheetml');
    expect(Buffer.isBuffer(xlsxRes.body)).toBe(true);
    expect(xlsxRes.body[0]).toBe(0x50);
    expect(xlsxRes.body[1]).toBe(0x4b);

    // Export history recorded
    const historyRes = await request(app)
      .get('/api/v1/reports/exports')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data).toHaveLength(2);
    expect(platformAdminUser.id).toBeTruthy();
  });

  it('delivers notifications respecting preferences and processes scheduled reminders & retryable jobs with dead-letter handling', async () => {
    const passwordHash = await hashPassword('Password123');
    const [ownerUser, platformAdminUser] = await Promise.all([
      prisma.user.create({
        data: {
          email: 'owner@jobs.cm',
          passwordHash,
          firstName: 'Owner',
          lastName: 'User',
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: 'sysadmin@jobs.cm',
          passwordHash,
          firstName: 'Sys',
          lastName: 'Admin',
          isPlatformAdmin: true,
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);

    const company = await prisma.company.create({
      data: {
        name: 'Jobs Automation Ltd',
        slug: 'jobs-automation-ltd',
        defaultTimezone: 'Africa/Douala',
        status: CompanyStatus.ACTIVE,
        verifiedAt: new Date(),
      },
    });

    const ownerMembership = await prisma.companyMembership.create({
      data: {
        companyId: company.id,
        userId: ownerUser.id,
        status: MembershipStatus.ACTIVE,
        isOwner: true,
      },
    });

    const companyAdminRole = await prisma.role.findFirstOrThrow({
      where: { companyId: null, code: 'COMPANY_ADMIN' },
    });
    await prisma.userRole.create({
      data: { companyMembershipId: ownerMembership.id, roleId: companyAdminRole.id },
    });

    // Expiring internship + expiring trial
    const internProfile = await prisma.intern.create({
      data: {
        companyId: company.id,
        companyMembershipId: ownerMembership.id,
        internCode: 'INT-JOB-001',
      },
    });
    await prisma.internship.create({
      data: {
        companyId: company.id,
        internId: internProfile.id,
        title: 'QA Intern',
        startDate: new Date(Date.now() - 60 * 86_400_000),
        expectedEndDate: new Date(Date.now() + 5 * 86_400_000),
      },
    });

    const internProd = await prisma.product.findUniqueOrThrow({
      where: { code: 'INTERN_MANAGEMENT' },
    });
    const internPlan = await prisma.subscriptionPlan.findFirstOrThrow({
      where: { productId: internProd.id, code: 'INTERN_STARTER' },
    });
    await prisma.companySubscription.create({
      data: {
        companyId: company.id,
        productId: internProd.id,
        planId: internPlan.id,
        status: SubscriptionStatus.TRIALING,
        trialEndsAt: new Date(Date.now() + 2 * 86_400_000),
      },
    });

    const [ownerLogin, sysLogin] = await Promise.all([
      request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: ownerUser.email, password: 'Password123' }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: platformAdminUser.email, password: 'Password123' }),
    ]);
    const ownerToken = ownerLogin.body.data.accessToken as string;
    const sysToken = sysLogin.body.data.accessToken as string;

    // Platform Admin triggers scheduled reminders
    const runRes = await request(app)
      .post('/api/v1/platform/jobs/run')
      .set('Authorization', `Bearer ${sysToken}`);
    expect(runRes.status).toBe(200);
    expect(runRes.body.data.completed).toBeGreaterThanOrEqual(2);

    // Owner sees both notifications & unreadCount === 2
    const notifRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.unreadCount).toBe(2);

    // Re-running reminders same day is idempotent (still 2 notifications)
    await request(app).post('/api/v1/platform/jobs/run').set('Authorization', `Bearer ${sysToken}`);
    const notifResAfter = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(notifResAfter.body.data.items).toHaveLength(2);

    // Mark first notification read, then mark all read
    const firstId = notifRes.body.data.items[0].id as string;
    const readOneRes = await request(app)
      .patch(`/api/v1/notifications/${firstId}/read`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(readOneRes.status).toBe(200);

    const readAllRes = await request(app)
      .post('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(readAllRes.status).toBe(200);
    expect(readAllRes.body.data.updatedCount).toBe(1);

    // Notification preferences suppress muted categories
    const prefRes = await request(app)
      .patch('/api/v1/notifications/preferences')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ mutedCategories: ['REMINDERS'] });
    expect(prefRes.status).toBe(200);

    const suppressed = await dispatchNotification({
      companyId: company.id,
      userId: ownerUser.id,
      type: 'TEST_REMINDER',
      category: 'REMINDERS',
      title: 'Should be muted',
      message: 'Muted category',
    });
    expect(suppressed.inAppSent).toBe(false);

    // Failing background job retries with backoff -> DEAD_LETTER -> platform admin requeues
    let attemptsSeen = 0;
    registerJobHandler('ALWAYS_FAIL_TEST', async () => {
      attemptsSeen += 1;
      throw new Error('Simulated transient downstream failure');
    });

    const queued = await enqueueJob({
      jobType: 'ALWAYS_FAIL_TEST',
      companyId: company.id,
      maxAttempts: 2,
    });
    await processDueJobs(10, new Date());
    const afterFirstFail = await prisma.backgroundJob.findUniqueOrThrow({
      where: { id: queued.id },
    });
    expect(afterFirstFail.status).toBe(BackgroundJobStatus.FAILED);
    expect(afterFirstFail.attempts).toBe(1);

    // Simulate backoff elapsed -> attempt 2 exhausts maxAttempts -> DEAD_LETTER
    await processDueJobs(10, new Date(Date.now() + 10 * 60 * 1000));
    const afterSecondFail = await prisma.backgroundJob.findUniqueOrThrow({
      where: { id: queued.id },
    });
    expect(afterSecondFail.status).toBe(BackgroundJobStatus.DEAD_LETTER);
    expect(attemptsSeen).toBe(2);

    // Platform admin retries dead-lettered job back to PENDING
    const retryRes = await request(app)
      .post(`/api/v1/platform/jobs/${queued.id}/retry`)
      .set('Authorization', `Bearer ${sysToken}`);
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.status).toBe('PENDING');
  });
});
