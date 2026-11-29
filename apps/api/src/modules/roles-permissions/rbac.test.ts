import { CompanyStatus, MembershipStatus, UserAccountStatus } from '@prisma/client';
import { PERMISSION_CODES } from '@internio/shared';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { hashPassword } from '../../utils/crypto.js';
import { seedRbacCatalog } from './rbac.seed.js';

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

describe('RBAC & Scoped Authorization', () => {
  beforeEach(async () => {
    await resetDb();
    await seedRbacCatalog(prisma);
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('auto-assigns COMPANY_ADMIN on company email verification', async () => {
    await request(app).post('/api/v1/auth/register-company').send({
      companyName: 'Kribi Ports',
      defaultTimezone: 'Africa/Douala',
      firstName: 'Jean',
      lastName: 'Mbarga',
      email: 'jean@kribi.cm',
      password: 'Password123',
    });

    const outbox = await prisma.emailOutbox.findFirst({ where: { toEmail: 'jean@kribi.cm' } });
    const verifyUrl = (outbox!.payload as { verifyUrl: string }).verifyUrl;
    const token = new URL(verifyUrl).searchParams.get('token')!;

    await request(app).post('/api/v1/auth/verify-email').send({ token });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      identifier: 'jean@kribi.cm',
      password: 'Password123',
    });

    const rbacRes = await request(app)
      .get('/api/v1/roles/me')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`);

    expect(rbacRes.status).toBe(200);
    expect(rbacRes.body.data.isCompanyWide).toBe(true);
    expect(rbacRes.body.data.roles.map((r: { code: string }) => r.code)).toContain('COMPANY_ADMIN');
    expect(rbacRes.body.data.permissions).toContain(PERMISSION_CODES.ROLES_MANAGE);
  });

  it('enforces permissions, blocks system role mutation, and isolates custom roles & branches across tenants', async () => {
    const passwordHash = await hashPassword('Password123');
    const [adminA, memberA, adminB] = await Promise.all([
      prisma.user.create({
        data: {
          email: 'admina@compa.cm',
          passwordHash,
          firstName: 'Admin',
          lastName: 'A',
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: 'membera@compa.cm',
          passwordHash,
          firstName: 'Member',
          lastName: 'A',
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: 'adminb@compb.cm',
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
          name: 'Company A',
          slug: 'company-a',
          status: CompanyStatus.ACTIVE,
          defaultTimezone: 'Africa/Douala',
          verifiedAt: new Date(),
        },
      }),
      prisma.company.create({
        data: {
          name: 'Company B',
          slug: 'company-b',
          status: CompanyStatus.ACTIVE,
          defaultTimezone: 'Africa/Douala',
          verifiedAt: new Date(),
        },
      }),
    ]);

    const [branchA, branchB] = await Promise.all([
      prisma.branch.create({
        data: { companyId: companyA.id, name: 'Buea Branch', code: 'BUE' },
      }),
      prisma.branch.create({
        data: { companyId: companyB.id, name: 'Douala Branch', code: 'DLA' },
      }),
    ]);

    const [memAdminA, memMemberA, memAdminB] = await Promise.all([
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
          userId: memberA.id,
          companyId: companyA.id,
          status: MembershipStatus.ACTIVE,
          isOwner: false,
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
    const branchAdminRole = await prisma.role.findFirstOrThrow({
      where: { companyId: null, code: 'BRANCH_ADMIN' },
    });

    await prisma.userRole.createMany({
      data: [
        { companyMembershipId: memAdminA.id, roleId: companyAdminRole.id },
        { companyMembershipId: memAdminB.id, roleId: companyAdminRole.id },
      ],
    });

    const loginAdminA = await request(app).post('/api/v1/auth/login').send({
      identifier: 'admina@compa.cm',
      password: 'Password123',
    });
    const tokenA = loginAdminA.body.data.accessToken as string;

    const loginAdminB = await request(app).post('/api/v1/auth/login').send({
      identifier: 'adminb@compb.cm',
      password: 'Password123',
    });
    const tokenB = loginAdminB.body.data.accessToken as string;

    // Admin A creates a custom role
    const createRoleRes = await request(app)
      .post('/api/v1/roles')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Intern Coordinator',
        scopeType: 'ASSIGNED_BRANCHES',
        permissionCodes: [PERMISSION_CODES.COMPANY_PROFILE_READ, PERMISSION_CODES.INTERNS_READ],
      });
    expect(createRoleRes.status).toBe(201);
    const customRoleId = createRoleRes.body.data.id as string;

    // System role mutation is blocked
    const mutateSystemRes = await request(app)
      .patch(`/api/v1/roles/${companyAdminRole.id}/permissions`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ permissionCodes: [PERMISSION_CODES.COMPANY_PROFILE_READ] });
    expect(mutateSystemRes.status).toBe(403);
    expect(mutateSystemRes.body.code).toBe('PERMISSION_DENIED');

    // Admin B cannot update Company A's custom role
    const crossUpdateRole = await request(app)
      .patch(`/api/v1/roles/${customRoleId}/permissions`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ permissionCodes: [PERMISSION_CODES.INTERNS_READ] });
    expect(crossUpdateRole.status).toBe(404);

    // Admin A cannot assign Company B's branch to Member A
    const crossBranchAssign = await request(app)
      .post(`/api/v1/memberships/${memMemberA.id}/roles`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ roleIds: [branchAdminRole.id], branchIds: [branchB.id] });
    expect(crossBranchAssign.status).toBe(403);
    expect(crossBranchAssign.body.code).toBe('TENANT_SCOPE_VIOLATION');

    // Admin A assigns BRANCH_ADMIN + Branch A to Member A
    const assignRes = await request(app)
      .post(`/api/v1/memberships/${memMemberA.id}/roles`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ roleIds: [branchAdminRole.id], branchIds: [branchA.id] });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.isCompanyWide).toBe(false);
    expect(assignRes.body.data.assignedBranchIds).toEqual([branchA.id]);

    // Member A cannot manage roles or update company settings
    const loginMemberA = await request(app).post('/api/v1/auth/login').send({
      identifier: 'membera@compa.cm',
      password: 'Password123',
    });
    const memberToken = loginMemberA.body.data.accessToken as string;

    const deniedRoles = await request(app)
      .post('/api/v1/roles')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ name: 'Escalated', permissionCodes: [PERMISSION_CODES.ROLES_MANAGE] });
    expect(deniedRoles.status).toBe(403);
    expect(deniedRoles.body.code).toBe('PERMISSION_DENIED');

    const deniedCompanyPatch = await request(app)
      .patch('/api/v1/companies/current')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ name: 'Unauthorized Rename' });
    expect(deniedCompanyPatch.status).toBe(403);
    expect(deniedCompanyPatch.body.code).toBe('PERMISSION_DENIED');
  });
});
