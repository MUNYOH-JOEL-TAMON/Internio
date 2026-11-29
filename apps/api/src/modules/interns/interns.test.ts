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

describe('Intern Management Lifecycle, Activities & Evaluations', () => {
  beforeEach(async () => {
    await resetDb();
    await seedRbacCatalog(prisma);
    await seedSubscriptionCatalog(prisma);
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('onboards an intern with global Intern ID, runs activity draft->submit->reject->resubmit->approve, evaluates, and completes internship', async () => {
    const passwordHash = await hashPassword('Password123');
    const [adminUser, supervisorUser] = await Promise.all([
      prisma.user.create({
        data: {
          email: 'admin@interns.cm',
          passwordHash,
          firstName: 'Admin',
          lastName: 'User',
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: 'sup@interns.cm',
          passwordHash,
          firstName: 'Sup',
          lastName: 'User',
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);

    const company = await prisma.company.create({
      data: {
        name: 'Douala Tech',
        slug: 'douala-tech',
        status: CompanyStatus.ACTIVE,
        defaultTimezone: 'Africa/Douala',
        verifiedAt: new Date(),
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
        status: SubscriptionStatus.ACTIVE,
      },
    });

    const [memAdmin, memSup] = await Promise.all([
      prisma.companyMembership.create({
        data: {
          userId: adminUser.id,
          companyId: company.id,
          status: MembershipStatus.ACTIVE,
          isOwner: true,
        },
      }),
      prisma.companyMembership.create({
        data: { userId: supervisorUser.id, companyId: company.id, status: MembershipStatus.ACTIVE },
      }),
    ]);

    const [adminRole, supRole] = await Promise.all([
      prisma.role.findFirstOrThrow({ where: { companyId: null, code: 'COMPANY_ADMIN' } }),
      prisma.role.findFirstOrThrow({ where: { companyId: null, code: 'SUPERVISOR' } }),
    ]);
    await prisma.userRole.createMany({
      data: [
        { companyMembershipId: memAdmin.id, roleId: adminRole.id },
        { companyMembershipId: memSup.id, roleId: supRole.id },
      ],
    });

    const adminToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'admin@interns.cm', password: 'Password123' })
    ).body.data.accessToken as string;

    // Register intern
    const regInternRes = await request(app)
      .post('/api/v1/interns')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: 'student@ubuea.cm',
        firstName: 'Nadine',
        lastName: 'Etonde',
        supervisorMembershipId: memSup.id,
        department: 'Engineering',
        educationalInstitution: 'University of Buea',
        title: 'Backend Engineering Intern',
        startDate: '2026-11-01',
        expectedEndDate: '2027-02-01',
      });
    expect(regInternRes.status).toBe(201);
    const internCode = regInternRes.body.data.internCode as string;
    const internshipId = regInternRes.body.data.activeInternship.id as string;
    expect(internCode).toMatch(/^INT-/);

    // Activate intern account and sign in using globally unique Intern ID
    const outbox = await prisma.emailOutbox.findFirst({ where: { toEmail: 'student@ubuea.cm' } });
    const rawToken = new URL(
      (outbox!.payload as { activateUrl: string }).activateUrl,
    ).searchParams.get('token')!;
    await request(app).post('/api/v1/auth/activate').send({
      token: rawToken,
      password: 'InternPass123',
    });

    const internLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: internCode,
      password: 'InternPass123',
    });
    expect(internLogin.status).toBe(200);
    const internToken = internLogin.body.data.accessToken as string;

    // Intern creates draft activity and submits
    const draftRes = await request(app)
      .post(`/api/v1/interns/internships/${internshipId}/activities`)
      .set('Authorization', `Bearer ${internToken}`)
      .send({
        activityDate: '2026-11-28',
        activitiesPerformed: 'Built initial Prisma models.',
        skillsAcquired: 'PostgreSQL',
        submitImmediately: false,
      });
    expect(draftRes.status).toBe(201);
    expect(draftRes.body.data.status).toBe('DRAFT');
    const activityId = draftRes.body.data.id as string;

    await request(app)
      .post(`/api/v1/interns/activities/${activityId}/submit`)
      .set('Authorization', `Bearer ${internToken}`);

    // Supervisor signs in and requests revision (REJECTED)
    const supToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'sup@interns.cm', password: 'Password123' })
    ).body.data.accessToken as string;

    const rejectRes = await request(app)
      .post(`/api/v1/interns/activities/${activityId}/review`)
      .set('Authorization', `Bearer ${supToken}`)
      .send({ decision: 'REVISION_REQUESTED', feedback: 'Add test coverage details.' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe('REJECTED');

    // Intern resubmits -> Supervisor approves -> Review history preserves both reviews
    await request(app)
      .post(`/api/v1/interns/activities/${activityId}/submit`)
      .set('Authorization', `Bearer ${internToken}`);
    const approveRes = await request(app)
      .post(`/api/v1/interns/activities/${activityId}/review`)
      .set('Authorization', `Bearer ${supToken}`)
      .send({ decision: 'APPROVED', feedback: 'Well documented.' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('APPROVED');
    expect(approveRes.body.data.reviews).toHaveLength(2);

    // Supervisor submits configurable evaluation
    const evalRes = await request(app)
      .post(`/api/v1/interns/internships/${internshipId}/evaluations`)
      .set('Authorization', `Bearer ${supToken}`)
      .send({
        title: 'Final Internship Assessment',
        criteriaScores: [
          { criterion: 'Code Quality', maxScore: 50, score: 45 },
          { criterion: 'Teamwork', maxScore: 50, score: 40 },
        ],
        summaryFeedback: 'Strong performance.',
        isFinal: true,
      });
    expect(evalRes.status).toBe(201);
    expect(evalRes.body.data.overallScore).toBe(85);

    // Extend and complete internship; historical data preserved
    const extendRes = await request(app)
      .post(`/api/v1/interns/internships/${internshipId}/extend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ newExpectedEndDate: '2027-03-01', reason: 'Project extension' });
    expect(extendRes.status).toBe(200);
    expect(extendRes.body.data.status).toBe('EXTENDED');

    const completeRes = await request(app)
      .post(`/api/v1/interns/internships/${internshipId}/complete`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ actualEndDate: '2027-02-28', completionNotes: 'Successfully completed.' });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.status).toBe('COMPLETED');
  });
});
