import {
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
import { seedRbacCatalog } from '../roles-permissions/rbac.seed.js';
import { seedSubscriptionCatalog } from '../subscriptions/subscriptions.seed.js';

const app = createApp();

async function resetDb() {
  await prisma.auditLog.deleteMany();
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

describe('Phase 4: Geofenced Attendance, Employee Lifecycle, Leave & Performance', () => {
  beforeEach(async () => {
    await resetDb();
    await seedRbacCatalog(prisma);
    await seedSubscriptionCatalog(prisma);
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  async function setupCompanyWithSubscriptions() {
    const passwordHash = await hashPassword('Password123');
    const [adminUser, internUser] = await Promise.all([
      prisma.user.create({
        data: {
          email: 'hradmin@phase4.cm',
          passwordHash,
          firstName: 'HR',
          lastName: 'Admin',
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: 'intern@phase4.cm',
          passwordHash,
          firstName: 'Claudine',
          lastName: 'Intern',
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);

    const company = await prisma.company.create({
      data: {
        name: 'Phase4 Corp',
        slug: 'phase4-corp',
        defaultTimezone: 'Africa/Douala',
        status: CompanyStatus.ACTIVE,
        verifiedAt: new Date(),
      },
    });

    const [branchA, branchB] = await Promise.all([
      prisma.branch.create({
        data: {
          companyId: company.id,
          name: 'Douala HQ',
          code: 'DLA-HQ',
          timezone: 'Africa/Douala',
        },
      }),
      prisma.branch.create({
        data: {
          companyId: company.id,
          name: 'Yaounde Office',
          code: 'YDE-01',
          timezone: 'Africa/Douala',
        },
      }),
    ]);

    const locationA = await prisma.branchLocation.create({
      data: {
        companyId: company.id,
        branchId: branchA.id,
        name: 'Douala Gate',
        latitude: 4.0511,
        longitude: 9.7679,
        geofenceRadiusMeters: 100,
        isActive: true,
      },
    });

    const [adminMembership, internMembership] = await Promise.all([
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
          userId: internUser.id,
          status: MembershipStatus.ACTIVE,
        },
      }),
    ]);

    const [adminRole, internRole] = await Promise.all([
      prisma.role.findFirstOrThrow({ where: { companyId: null, code: 'COMPANY_ADMIN' } }),
      prisma.role.findFirstOrThrow({ where: { companyId: null, code: 'INTERN' } }),
    ]);

    await Promise.all([
      prisma.userRole.create({
        data: { companyMembershipId: adminMembership.id, roleId: adminRole.id },
      }),
      prisma.userRole.create({
        data: { companyMembershipId: internMembership.id, roleId: internRole.id },
      }),
      prisma.branchMembership.create({
        data: {
          branchId: branchA.id,
          companyMembershipId: internMembership.id,
          companyId: company.id,
        },
      }),
    ]);

    const internProfile = await prisma.intern.create({
      data: {
        companyId: company.id,
        companyMembershipId: internMembership.id,
        branchId: branchA.id,
        internCode: 'INT-CM-PHASE4',
      },
    });

    await prisma.internship.create({
      data: {
        companyId: company.id,
        internId: internProfile.id,
        branchId: branchA.id,
        title: 'Software Engineering Intern',
        startDate: new Date('2026-11-01T00:00:00.000Z'),
        expectedEndDate: new Date('2027-02-01T00:00:00.000Z'),
      },
    });

    const [internProd, employeeProd] = await Promise.all([
      prisma.product.findUniqueOrThrow({ where: { code: 'INTERN_MANAGEMENT' } }),
      prisma.product.findUniqueOrThrow({ where: { code: 'EMPLOYEE_MANAGEMENT' } }),
    ]);

    const [internPlan, employeePlan] = await Promise.all([
      prisma.subscriptionPlan.findFirstOrThrow({
        where: { productId: internProd.id, code: 'INTERN_STARTER' },
      }),
      prisma.subscriptionPlan.findFirstOrThrow({
        where: { productId: employeeProd.id, code: 'EMPLOYEE_STARTER' },
      }),
    ]);

    await Promise.all([
      prisma.companySubscription.create({
        data: {
          companyId: company.id,
          productId: internProd.id,
          planId: internPlan.id,
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: new Date(),
          currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
        },
      }),
      prisma.companySubscription.create({
        data: {
          companyId: company.id,
          productId: employeeProd.id,
          planId: employeePlan.id,
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: new Date(),
          currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
        },
      }),
    ]);

    const [adminLogin, internLogin] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({
        identifier: 'hradmin@phase4.cm',
        password: 'Password123',
      }),
      request(app).post('/api/v1/auth/login').send({
        identifier: 'intern@phase4.cm',
        password: 'Password123',
      }),
    ]);

    return {
      company,
      branchA,
      branchB,
      locationA,
      adminToken: adminLogin.body.data.accessToken as string,
      internToken: internLogin.body.data.accessToken as string,
      passwordHash,
    };
  }

  it('enforces Haversine geofencing, prevents duplicate check-ins, supports checkout and audited corrections', async () => {
    const ctx = await setupCompanyWithSubscriptions();

    // Outside geofence (~990m north of Douala Gate, radius 100m) -> 403
    const outsideRes = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${ctx.internToken}`)
      .send({
        personType: 'INTERN',
        locationId: ctx.locationA.id,
        latitude: 4.06,
        longitude: 9.7679,
        accuracyMeters: 15,
        capturedAt: new Date().toISOString(),
      });
    expect(outsideRes.status).toBe(403);
    expect(outsideRes.body.code).toBe('PERMISSION_DENIED');

    // Inside geofence (~15m away) -> 201
    const insideRes = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${ctx.internToken}`)
      .send({
        personType: 'INTERN',
        locationId: ctx.locationA.id,
        latitude: 4.0512,
        longitude: 9.768,
        accuracyMeters: 12,
        capturedAt: new Date().toISOString(),
      });
    expect(insideRes.status).toBe(201);
    expect(insideRes.body.data.personType).toBe('INTERN');
    expect(insideRes.body.data.status).toBe('CHECKED_IN');
    const sessionId = insideRes.body.data.id as string;

    // Duplicate same-day check-in -> 409
    const dupRes = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${ctx.internToken}`)
      .send({
        personType: 'INTERN',
        locationId: ctx.locationA.id,
        latitude: 4.0511,
        longitude: 9.7679,
        accuracyMeters: 10,
        capturedAt: new Date().toISOString(),
      });
    expect(dupRes.status).toBe(409);

    // Check-out -> 200
    const outRes = await request(app)
      .post('/api/v1/attendance/check-out')
      .set('Authorization', `Bearer ${ctx.internToken}`)
      .send({
        locationId: ctx.locationA.id,
        latitude: 4.0511,
        longitude: 9.7679,
        accuracyMeters: 10,
        capturedAt: new Date().toISOString(),
      });
    expect(outRes.status).toBe(200);
    expect(outRes.body.data.status).toBe('CHECKED_OUT');
    expect(outRes.body.data.checkOutAt).toBeTruthy();

    // Audited correction by HR Admin -> 200 and creates AttendanceCorrection + AuditLog
    const corrRes = await request(app)
      .post(`/api/v1/attendance/${sessionId}/correction`)
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        newStatus: 'EXCUSED',
        reason: 'Approved field visit adjustment',
      });
    expect(corrRes.status).toBe(200);
    expect(corrRes.body.data.status).toBe('EXCUSED');

    const correctionRecord = await prisma.attendanceCorrection.findFirst({
      where: { attendanceSessionId: sessionId },
    });
    expect(correctionRecord).not.toBeNull();
    expect(correctionRecord?.reason).toBe('Approved field visit adjustment');
  });

  it('onboards an employee, preserves historical attendance across transfer, manages leave ledger idempotently, and scores performance', async () => {
    const ctx = await setupCompanyWithSubscriptions();

    // 1. Register employee
    const empRes = await request(app)
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        email: 'employee1@phase4.cm',
        firstName: 'Jean',
        lastName: 'Ndongo',
        jobTitle: 'Backend Engineer',
        employmentType: 'PERMANENT',
        branchId: ctx.branchA.id,
        startDate: '2026-11-01',
      });
    expect(empRes.status).toBe(201);
    const employeeId = empRes.body.data.id as string;
    const empMembershipId = empRes.body.data.companyMembershipId as string;

    // Activate employee user with password so they can log in and check in / request leave
    await prisma.user.updateMany({
      where: { email: 'employee1@phase4.cm' },
      data: {
        passwordHash: ctx.passwordHash,
        accountStatus: UserAccountStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
    });
    await prisma.companyMembership.update({
      where: { id: empMembershipId },
      data: { status: MembershipStatus.ACTIVE },
    });

    const empLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'employee1@phase4.cm',
      password: 'Password123',
    });
    const empToken = empLogin.body.data.accessToken as string;

    // 2. Employee checks in at Branch A
    const checkInRes = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        personType: 'EMPLOYEE',
        locationId: ctx.locationA.id,
        latitude: 4.0511,
        longitude: 9.7679,
        accuracyMeters: 10,
        capturedAt: new Date().toISOString(),
      });
    expect(checkInRes.status).toBe(201);
    const sessionId = checkInRes.body.data.id as string;
    expect(checkInRes.body.data.branchId).toBe(ctx.branchA.id);

    // 3. Transfer employee to Branch B -> preserves historical attendance on Branch A
    const transferRes = await request(app)
      .post(`/api/v1/employees/${employeeId}/transfer`)
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        newBranchId: ctx.branchB.id,
        newJobTitle: 'Senior Backend Engineer',
        effectiveDate: '2026-11-29',
        notes: 'Promoted to Yaounde hub lead',
      });
    expect(transferRes.status).toBe(200);
    expect(transferRes.body.data.branchId).toBe(ctx.branchB.id);
    expect(transferRes.body.data.jobTitle).toBe('Senior Backend Engineer');

    const preservedSession = await prisma.attendanceSession.findUniqueOrThrow({
      where: { id: sessionId },
    });
    expect(preservedSession.branchId).toBe(ctx.branchA.id);

    // 4. Configurable Leave Type + Request + Idempotent Approval
    const leaveTypeRes = await request(app)
      .post('/api/v1/employees/leave-types')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        code: 'ANNUAL',
        name: 'Annual Paid Leave',
        isPaid: true,
        defaultDaysPerYear: 15,
      });
    expect(leaveTypeRes.status).toBe(201);
    const leaveTypeId = leaveTypeRes.body.data.id as string;

    const reqRes = await request(app)
      .post('/api/v1/employees/leave-requests')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        leaveTypeId,
        startDate: '2026-12-01',
        endDate: '2026-12-03',
        totalDays: 3,
        reason: 'Family travel',
      });
    expect(reqRes.status).toBe(201);
    const leaveRequestId = reqRes.body.data.id as string;

    const approveRes = await request(app)
      .post(`/api/v1/employees/leave-requests/${leaveRequestId}/approve`)
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({ comment: 'Approved' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('APPROVED');

    // Second approval must fail with 409 without double-deducting
    const secondApproveRes = await request(app)
      .post(`/api/v1/employees/leave-requests/${leaveRequestId}/approve`)
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({ comment: 'Duplicate click' });
    expect(secondApproveRes.status).toBe(409);

    const balance = await prisma.leaveBalance.findFirstOrThrow({
      where: { employeeId, leaveTypeId },
      include: { transactions: { orderBy: { createdAt: 'asc' } } },
    });
    expect(balance.balanceDays).toBe(12);
    expect(balance.transactions).toHaveLength(2);
    expect(
      balance.transactions.some((t) => t.daysDelta === 15 && t.transactionType === 'ENTITLEMENT'),
    ).toBe(true);
    expect(
      balance.transactions.some((t) => t.daysDelta === -3 && t.transactionType === 'USAGE'),
    ).toBe(true);

    // 5. Performance Cycle + Review
    const cycleRes = await request(app)
      .post('/api/v1/employees/performance-cycles')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        name: 'Q4 2026 Review',
        startDate: '2026-10-01',
        endDate: '2026-12-31',
        criteria: [
          { name: 'Delivery', weight: 60 },
          { name: 'Collaboration', weight: 40 },
        ],
      });
    expect(cycleRes.status).toBe(201);
    const cycleId = cycleRes.body.data.id as string;

    const reviewRes = await request(app)
      .post(`/api/v1/employees/performance-cycles/${cycleId}/reviews`)
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        employeeId,
        achievements: 'Delivered Phase 4 APIs ahead of schedule',
        scores: [
          { criterion: 'Delivery', maxScore: 5, score: 4.5 },
          { criterion: 'Collaboration', maxScore: 5, score: 4.0 },
        ],
        managerFeedback: 'Strong technical ownership across branches.',
      });
    expect(reviewRes.status).toBe(201);
    expect(Number(reviewRes.body.data.overallScore)).toBeCloseTo(4.25, 2);
  });
});
