import { CompanyStatus, MembershipStatus, UserAccountStatus } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { hashPassword } from '../../utils/crypto.js';
import { seedRbacCatalog } from '../roles-permissions/rbac.seed.js';

const app = createApp();

async function resetDb() {
  await prisma.auditLog.deleteMany();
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

describe('Company Memberships & Invitations', () => {
  beforeEach(async () => {
    await resetDb();
    await seedRbacCatalog(prisma);
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('invites a new user, activates via token, reuses global identity across companies, and enforces tenant isolation', async () => {
    const passwordHash = await hashPassword('Password123');
    const [adminA, adminB] = await Promise.all([
      prisma.user.create({
        data: {
          email: 'admina@inv.cm',
          passwordHash,
          firstName: 'Admin',
          lastName: 'A',
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: 'adminb@inv.cm',
          passwordHash,
          firstName: 'Admin',
          lastName: 'B',
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);

    const [companyA, companyB] = await Promise.all([
      prisma.company.create({
        data: {
          name: 'Company Alpha',
          slug: 'company-alpha',
          status: CompanyStatus.ACTIVE,
          defaultTimezone: 'Africa/Douala',
          verifiedAt: new Date(),
        },
      }),
      prisma.company.create({
        data: {
          name: 'Company Beta',
          slug: 'company-beta',
          status: CompanyStatus.ACTIVE,
          defaultTimezone: 'Africa/Douala',
          verifiedAt: new Date(),
        },
      }),
    ]);

    const [memA, memB] = await Promise.all([
      prisma.companyMembership.create({
        data: {
          userId: adminA.id,
          companyId: companyA.id,
          status: MembershipStatus.ACTIVE,
          isOwner: true,
        },
      }),
      prisma.companyMembership.create({
        data: {
          userId: adminB.id,
          companyId: companyB.id,
          status: MembershipStatus.ACTIVE,
          isOwner: true,
        },
      }),
    ]);

    const companyAdminRole = await prisma.role.findFirstOrThrow({
      where: { companyId: null, code: 'COMPANY_ADMIN' },
    });
    const hrRole = await prisma.role.findFirstOrThrow({
      where: { companyId: null, code: 'HR_ADMIN' },
    });
    await prisma.userRole.createMany({
      data: [
        { companyMembershipId: memA.id, roleId: companyAdminRole.id },
        { companyMembershipId: memB.id, roleId: companyAdminRole.id },
      ],
    });

    const tokenA = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'admina@inv.cm', password: 'Password123' })
    ).body.data.accessToken as string;

    const tokenB = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'adminb@inv.cm', password: 'Password123' })
    ).body.data.accessToken as string;

    // Invite new HR Admin to Company Alpha
    const inviteRes = await request(app)
      .post('/api/v1/memberships/invite')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        email: 'grace@shareduser.cm',
        firstName: 'Grace',
        lastName: 'Mbah',
        roleIds: [hrRole.id],
      });

    expect(inviteRes.status).toBe(201);
    expect(inviteRes.body.data.membershipStatus).toBe('INVITED');
    const invitedUserId = inviteRes.body.data.userId as string;
    const alphaMembershipId = inviteRes.body.data.membershipId as string;

    const outbox = await prisma.emailOutbox.findFirst({
      where: { toEmail: 'grace@shareduser.cm', template: 'invitation' },
    });
    const activateUrl = (outbox!.payload as { activateUrl: string }).activateUrl;
    const rawToken = new URL(activateUrl).searchParams.get('token')!;

    // User activates account and sets password
    const activateRes = await request(app).post('/api/v1/auth/activate').send({
      token: rawToken,
      password: 'GracePassword123',
    });
    expect(activateRes.status).toBe(200);

    // Company Beta invites the SAME global user -> reuses userId without duplicating user account
    const inviteBRes = await request(app)
      .post('/api/v1/memberships/invite')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        email: 'grace@shareduser.cm',
        firstName: 'Grace',
        lastName: 'Mbah',
        roleIds: [hrRole.id],
      });
    expect(inviteBRes.status).toBe(201);
    expect(inviteBRes.body.data.userId).toBe(invitedUserId);
    expect(inviteBRes.body.data.membershipStatus).toBe('ACTIVE');

    const userCount = await prisma.user.count({ where: { email: 'grace@shareduser.cm' } });
    expect(userCount).toBe(1);

    // Cross-tenant status update by Company Beta against Alpha's membership must fail with 404
    const crossSuspend = await request(app)
      .patch(`/api/v1/memberships/${alphaMembershipId}/status`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ status: 'SUSPENDED' });
    expect(crossSuspend.status).toBe(404);

    // Company Alpha suspends Grace's Alpha membership; Beta membership remains ACTIVE
    const suspendAlpha = await request(app)
      .patch(`/api/v1/memberships/${alphaMembershipId}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'SUSPENDED' });
    expect(suspendAlpha.status).toBe(200);
    expect(suspendAlpha.body.data.membershipStatus).toBe('SUSPENDED');

    // Grace logs in -> only Company Beta is active
    const graceLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'grace@shareduser.cm',
      password: 'GracePassword123',
    });
    expect(graceLogin.status).toBe(200);
    expect(graceLogin.body.data.memberships).toHaveLength(1);
    expect(graceLogin.body.data.memberships[0].companyId).toBe(companyB.id);
  });
});
