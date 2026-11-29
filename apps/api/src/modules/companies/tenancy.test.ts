import { CompanyStatus, MembershipStatus, UserAccountStatus } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { hashPassword } from '../../utils/crypto.js';
import { seedRbacCatalog } from '../roles-permissions/rbac.seed.js';

const app = createApp();

async function resetDb() {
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

async function seedVerifiedCompanyAndUser(params: {
  companyName: string;
  slug: string;
  email: string;
  isOwner?: boolean;
}) {
  const passwordHash = await hashPassword('Password123');
  const user = await prisma.user.create({
    data: {
      email: params.email,
      passwordHash,
      firstName: 'Test',
      lastName: 'User',
      accountStatus: UserAccountStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
  });

  const company = await prisma.company.create({
    data: {
      name: params.companyName,
      slug: params.slug,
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
      isOwner: params.isOwner ?? true,
      joinedAt: new Date(),
    },
  });

  const roleCode = params.isOwner === false ? 'MANAGEMENT_VIEWER' : 'COMPANY_ADMIN';
  const role = await prisma.role.findFirstOrThrow({ where: { companyId: null, code: roleCode } });
  await prisma.userRole.create({
    data: { companyMembershipId: membership.id, roleId: role.id },
  });

  return { user, company, membership };
}

describe('Multi-Tenancy & Cross-Company Isolation', () => {
  beforeEach(async () => {
    await resetDb();
    await seedRbacCatalog(prisma);
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('blocks Company A user from reading or updating Company B via X-Company-Id tampering', async () => {
    await seedVerifiedCompanyAndUser({
      companyName: 'Alpha Corp',
      slug: 'alpha-corp',
      email: 'alpha@corp.cm',
    });
    const { company: companyB } = await seedVerifiedCompanyAndUser({
      companyName: 'Beta Corp',
      slug: 'beta-corp',
      email: 'beta@corp.cm',
    });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      identifier: 'alpha@corp.cm',
      password: 'Password123',
    });
    const alphaToken = loginRes.body.data.accessToken as string;

    // Legitimate request succeeds for Alpha Corp
    const ownCompanyRes = await request(app)
      .get('/api/v1/companies/current')
      .set('Authorization', `Bearer ${alphaToken}`);
    expect(ownCompanyRes.status).toBe(200);
    expect(ownCompanyRes.body.data.name).toBe('Alpha Corp');

    // Tampered X-Company-Id targeting Beta Corp must fail with 403 TENANT_SCOPE_VIOLATION
    const crossRead = await request(app)
      .get('/api/v1/companies/current')
      .set('Authorization', `Bearer ${alphaToken}`)
      .set('X-Company-Id', companyB.id);
    expect(crossRead.status).toBe(403);
    expect(crossRead.body.code).toBe('TENANT_SCOPE_VIOLATION');

    const crossPatch = await request(app)
      .patch('/api/v1/companies/current')
      .set('Authorization', `Bearer ${alphaToken}`)
      .set('X-Company-Id', companyB.id)
      .send({ name: 'Hacked Beta' });
    expect(crossPatch.status).toBe(403);
    expect(crossPatch.body.code).toBe('TENANT_SCOPE_VIOLATION');

    const switchCross = await request(app)
      .post('/api/v1/auth/switch-workspace')
      .set('Authorization', `Bearer ${alphaToken}`)
      .send({ companyId: companyB.id });
    expect(switchCross.status).toBe(403);
    expect(switchCross.body.code).toBe('TENANT_SCOPE_VIOLATION');

    // Verify Beta Corp remained untouched in DB
    const betaInDb = await prisma.company.findUnique({ where: { id: companyB.id } });
    expect(betaInDb?.name).toBe('Beta Corp');
  });

  it('allows multi-company user to switch workspaces and isolates updates to the active company', async () => {
    const { user, company: companyOne } = await seedVerifiedCompanyAndUser({
      companyName: 'Workspace One',
      slug: 'workspace-one',
      email: 'multi@internio.cm',
      isOwner: true,
    });

    const companyTwo = await prisma.company.create({
      data: {
        name: 'Workspace Two',
        slug: 'workspace-two',
        status: CompanyStatus.ACTIVE,
        defaultTimezone: 'Europe/London',
        verifiedAt: new Date(),
      },
    });

    // User is Management Viewer (read-only) in Company Two
    const membershipTwo = await prisma.companyMembership.create({
      data: {
        userId: user.id,
        companyId: companyTwo.id,
        status: MembershipStatus.ACTIVE,
        isOwner: false,
        joinedAt: new Date(),
      },
    });
    const viewerRole = await prisma.role.findFirstOrThrow({
      where: { companyId: null, code: 'MANAGEMENT_VIEWER' },
    });
    await prisma.userRole.create({
      data: { companyMembershipId: membershipTwo.id, roleId: viewerRole.id },
    });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      identifier: 'multi@internio.cm',
      password: 'Password123',
    });
    const token = loginRes.body.data.accessToken as string;
    expect(loginRes.body.data.activeCompanyId).toBeNull();
    expect(loginRes.body.data.memberships).toHaveLength(2);

    const unselectedRes = await request(app)
      .get('/api/v1/companies/current')
      .set('Authorization', `Bearer ${token}`);
    expect(unselectedRes.status).toBe(400);

    const switchOne = await request(app)
      .post('/api/v1/auth/switch-workspace')
      .set('Authorization', `Bearer ${token}`)
      .send({ companyId: companyOne.id });
    expect(switchOne.status).toBe(200);

    const updateOne = await request(app)
      .patch('/api/v1/companies/current')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Workspace One Updated' });
    expect(updateOne.status).toBe(200);
    expect(updateOne.body.data.name).toBe('Workspace One Updated');

    const switchTwo = await request(app)
      .post('/api/v1/auth/switch-workspace')
      .set('Authorization', `Bearer ${token}`)
      .send({ companyId: companyTwo.id });
    expect(switchTwo.status).toBe(200);

    const readTwo = await request(app)
      .get('/api/v1/companies/current')
      .set('Authorization', `Bearer ${token}`);
    expect(readTwo.status).toBe(200);
    expect(readTwo.body.data.name).toBe('Workspace Two');

    const deniedUpdateTwo = await request(app)
      .patch('/api/v1/companies/current')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Should Fail' });
    expect(deniedUpdateTwo.status).toBe(403);
    expect(deniedUpdateTwo.body.code).toBe('PERMISSION_DENIED');
  });
});
