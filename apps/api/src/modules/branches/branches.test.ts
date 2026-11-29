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

describe('Branch Management, Locations & Scoped Access', () => {
  beforeEach(async () => {
    await resetDb();
    await seedRbacCatalog(prisma);
    await seedSubscriptionCatalog(prisma);
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('creates branches with geofence locations, enforces branch-admin & regional-admin scope, and preserves deactivated branch data', async () => {
    const passwordHash = await hashPassword('Password123');
    const [companyAdmin, bueaAdmin, regionalAdmin] = await Promise.all([
      prisma.user.create({
        data: {
          email: 'cadmin@branches.cm',
          passwordHash,
          firstName: 'Company',
          lastName: 'Admin',
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: 'buea@branches.cm',
          passwordHash,
          firstName: 'Buea',
          lastName: 'Admin',
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: 'regional@branches.cm',
          passwordHash,
          firstName: 'Regional',
          lastName: 'Admin',
          accountStatus: UserAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);

    const company = await prisma.company.create({
      data: {
        name: 'Cameroon Operations',
        slug: 'cameroon-ops',
        status: CompanyStatus.ACTIVE,
        defaultTimezone: 'Africa/Douala',
        verifiedAt: new Date(),
      },
    });

    const branchProd = await prisma.product.findUniqueOrThrow({
      where: { code: 'BRANCH_MANAGEMENT' },
    });
    const branchPlan = await prisma.subscriptionPlan.findFirstOrThrow({
      where: { productId: branchProd.id, code: 'BRANCH_STANDARD' },
    });
    await prisma.companySubscription.create({
      data: {
        companyId: company.id,
        productId: branchProd.id,
        planId: branchPlan.id,
        status: SubscriptionStatus.ACTIVE,
      },
    });

    const [memAdmin, memBuea, memRegional] = await Promise.all([
      prisma.companyMembership.create({
        data: {
          userId: companyAdmin.id,
          companyId: company.id,
          status: MembershipStatus.ACTIVE,
          isOwner: true,
        },
      }),
      prisma.companyMembership.create({
        data: { userId: bueaAdmin.id, companyId: company.id, status: MembershipStatus.ACTIVE },
      }),
      prisma.companyMembership.create({
        data: { userId: regionalAdmin.id, companyId: company.id, status: MembershipStatus.ACTIVE },
      }),
    ]);

    const [companyAdminRole, branchAdminRole, regionalAdminRole] = await Promise.all([
      prisma.role.findFirstOrThrow({ where: { companyId: null, code: 'COMPANY_ADMIN' } }),
      prisma.role.findFirstOrThrow({ where: { companyId: null, code: 'BRANCH_ADMIN' } }),
      prisma.role.findFirstOrThrow({ where: { companyId: null, code: 'REGIONAL_ADMIN' } }),
    ]);

    await prisma.userRole.createMany({
      data: [
        { companyMembershipId: memAdmin.id, roleId: companyAdminRole.id },
        { companyMembershipId: memBuea.id, roleId: branchAdminRole.id },
        { companyMembershipId: memRegional.id, roleId: regionalAdminRole.id },
      ],
    });

    const adminToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'cadmin@branches.cm', password: 'Password123' })
    ).body.data.accessToken as string;

    // Company Admin creates Buea, Douala, and Yaounde branches
    const bueaRes = await request(app)
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Buea Branch', code: 'BUE', timezone: 'Africa/Douala' });
    expect(bueaRes.status).toBe(201);
    const bueaId = bueaRes.body.data.id as string;

    const doualaRes = await request(app)
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Douala Branch', code: 'DLA' });
    expect(doualaRes.status).toBe(201);
    const doualaId = doualaRes.body.data.id as string;

    const yaoundeRes = await request(app)
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Yaounde Branch', code: 'YDE' });
    expect(yaoundeRes.status).toBe(201);
    const yaoundeId = yaoundeRes.body.data.id as string;

    // Add geofence location to Buea
    const locRes = await request(app)
      .post(`/api/v1/branches/${bueaId}/locations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Molyko Campus Site',
        latitude: 4.1559,
        longitude: 9.2632,
        geofenceRadiusMeters: 150,
      });
    expect(locRes.status).toBe(201);

    // Assign Buea Admin -> Buea only; Regional Admin -> Buea + Douala
    await prisma.branchMembership.createMany({
      data: [
        { companyMembershipId: memBuea.id, branchId: bueaId, companyId: company.id },
        { companyMembershipId: memRegional.id, branchId: bueaId, companyId: company.id },
        { companyMembershipId: memRegional.id, branchId: doualaId, companyId: company.id },
      ],
    });

    const bueaToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'buea@branches.cm', password: 'Password123' })
    ).body.data.accessToken as string;

    const bueaList = await request(app)
      .get('/api/v1/branches')
      .set('Authorization', `Bearer ${bueaToken}`);
    expect(bueaList.status).toBe(200);
    expect(bueaList.body.data).toHaveLength(1);
    expect(bueaList.body.data[0].code).toBe('BUE');

    // Buea Admin cannot access Douala dashboard -> 403 BRANCH_SCOPE_VIOLATION
    const bueaCrossDash = await request(app)
      .get(`/api/v1/branches/${doualaId}/dashboard`)
      .set('Authorization', `Bearer ${bueaToken}`);
    expect(bueaCrossDash.status).toBe(403);
    expect(bueaCrossDash.body.code).toBe('BRANCH_SCOPE_VIOLATION');

    // Regional Admin sees Buea & Douala, blocked from Yaounde
    const regionalToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'regional@branches.cm', password: 'Password123' })
    ).body.data.accessToken as string;

    const regionalList = await request(app)
      .get('/api/v1/branches')
      .set('Authorization', `Bearer ${regionalToken}`);
    expect(regionalList.body.data).toHaveLength(2);

    const regionalBlocked = await request(app)
      .get(`/api/v1/branches/${yaoundeId}`)
      .set('Authorization', `Bearer ${regionalToken}`);
    expect(regionalBlocked.status).toBe(403);
    expect(regionalBlocked.body.code).toBe('BRANCH_SCOPE_VIOLATION');

    // Deactivate Buea -> branch and its locations are preserved
    const deactivateRes = await request(app)
      .patch(`/api/v1/branches/${bueaId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'DEACTIVATED' });
    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.data.status).toBe('DEACTIVATED');

    const preservedLocs = await prisma.branchLocation.count({ where: { branchId: bueaId } });
    expect(preservedLocs).toBe(1);
  });
});
