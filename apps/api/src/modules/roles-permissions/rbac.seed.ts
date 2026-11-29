import { PrismaClient, RoleScopeType } from '@prisma/client';
import { PERMISSION_CODES } from '@internio/shared';

interface PermissionSeed {
  code: string;
  moduleCode: string;
  description: string;
  isPlatformOnly?: boolean;
}

interface RoleSeed {
  code: string;
  name: string;
  description: string;
  scopeType: RoleScopeType;
  permissions: string[];
}

export const PERMISSION_CATALOG: PermissionSeed[] = [
  {
    code: PERMISSION_CODES.COMPANY_PROFILE_READ,
    moduleCode: 'COMPANY',
    description: 'View company profile and settings',
  },
  {
    code: PERMISSION_CODES.COMPANY_SETTINGS_UPDATE,
    moduleCode: 'COMPANY',
    description: 'Update company profile, branding, and timezone',
  },
  {
    code: PERMISSION_CODES.USERS_READ,
    moduleCode: 'USERS',
    description: 'View company users and memberships',
  },
  {
    code: PERMISSION_CODES.USERS_INVITE,
    moduleCode: 'USERS',
    description: 'Invite new users into the company',
  },
  {
    code: PERMISSION_CODES.USERS_MANAGE,
    moduleCode: 'USERS',
    description: 'Activate, suspend, or deactivate company memberships',
  },
  {
    code: PERMISSION_CODES.ROLES_READ,
    moduleCode: 'RBAC',
    description: 'View roles and permission assignments',
  },
  {
    code: PERMISSION_CODES.ROLES_MANAGE,
    moduleCode: 'RBAC',
    description: 'Create and update custom company roles',
  },
  {
    code: PERMISSION_CODES.ROLES_ASSIGN,
    moduleCode: 'RBAC',
    description: 'Assign roles and branch scope to memberships',
  },
  {
    code: PERMISSION_CODES.BRANCHES_READ,
    moduleCode: 'BRANCH_MANAGEMENT',
    description: 'View branches and locations',
  },
  {
    code: PERMISSION_CODES.BRANCHES_MANAGE,
    moduleCode: 'BRANCH_MANAGEMENT',
    description: 'Create, update, and deactivate branches',
  },
  {
    code: PERMISSION_CODES.INTERNS_READ,
    moduleCode: 'INTERN_MANAGEMENT',
    description: 'View intern profiles and activities',
  },
  {
    code: PERMISSION_CODES.INTERNS_CREATE,
    moduleCode: 'INTERN_MANAGEMENT',
    description: 'Register and invite interns',
  },
  {
    code: PERMISSION_CODES.INTERNS_UPDATE,
    moduleCode: 'INTERN_MANAGEMENT',
    description: 'Manage internship lifecycle and reviews',
  },
  {
    code: PERMISSION_CODES.INTERNS_EVALUATE,
    moduleCode: 'INTERN_MANAGEMENT',
    description: 'Evaluate intern performance',
  },
  {
    code: PERMISSION_CODES.EMPLOYEES_READ,
    moduleCode: 'EMPLOYEE_MANAGEMENT',
    description: 'View employee profiles and history',
  },
  {
    code: PERMISSION_CODES.EMPLOYEES_CREATE,
    moduleCode: 'EMPLOYEE_MANAGEMENT',
    description: 'Register and invite employees',
  },
  {
    code: PERMISSION_CODES.EMPLOYEES_UPDATE,
    moduleCode: 'EMPLOYEE_MANAGEMENT',
    description: 'Manage employment records and transfers',
  },
  {
    code: PERMISSION_CODES.ATTENDANCE_READ,
    moduleCode: 'ATTENDANCE',
    description: 'View attendance records',
  },
  {
    code: PERMISSION_CODES.ATTENDANCE_CHECKIN,
    moduleCode: 'ATTENDANCE',
    description: 'Check in and check out',
  },
  {
    code: PERMISSION_CODES.ATTENDANCE_CORRECT,
    moduleCode: 'ATTENDANCE',
    description: 'Perform audited attendance corrections',
  },
  {
    code: PERMISSION_CODES.LEAVE_READ,
    moduleCode: 'EMPLOYEE_MANAGEMENT',
    description: 'View leave requests and balances',
  },
  {
    code: PERMISSION_CODES.LEAVE_REQUEST,
    moduleCode: 'EMPLOYEE_MANAGEMENT',
    description: 'Submit own leave requests',
  },
  {
    code: PERMISSION_CODES.LEAVE_APPROVE,
    moduleCode: 'EMPLOYEE_MANAGEMENT',
    description: 'Approve or reject leave requests',
  },
  {
    code: PERMISSION_CODES.PERFORMANCE_READ,
    moduleCode: 'EMPLOYEE_MANAGEMENT',
    description: 'View performance reviews',
  },
  {
    code: PERMISSION_CODES.PERFORMANCE_MANAGE,
    moduleCode: 'EMPLOYEE_MANAGEMENT',
    description: 'Manage performance cycles and reviews',
  },
  {
    code: PERMISSION_CODES.REPORTS_READ,
    moduleCode: 'REPORTS',
    description: 'View operational reports',
  },
  {
    code: PERMISSION_CODES.REPORTS_EXPORT,
    moduleCode: 'REPORTS',
    description: 'Export PDF and Excel reports',
  },
  {
    code: PERMISSION_CODES.SUBSCRIPTIONS_READ,
    moduleCode: 'SUBSCRIPTIONS',
    description: 'View module subscriptions and usage',
  },
  {
    code: PERMISSION_CODES.SUBSCRIPTIONS_MANAGE,
    moduleCode: 'SUBSCRIPTIONS',
    description: 'Manage company module subscriptions',
  },
];

const ALL_COMPANY_PERMISSIONS = PERMISSION_CATALOG.map((p) => p.code);

export const SYSTEM_ROLE_TEMPLATES: RoleSeed[] = [
  {
    code: 'COMPANY_ADMIN',
    name: 'Company Admin',
    description: 'Full administrative access across the company workspace.',
    scopeType: RoleScopeType.COMPANY,
    permissions: ALL_COMPANY_PERMISSIONS,
  },
  {
    code: 'BRANCH_ADMIN',
    name: 'Branch Admin',
    description: 'Manage people, attendance, and operations within assigned branches.',
    scopeType: RoleScopeType.ASSIGNED_BRANCHES,
    permissions: [
      PERMISSION_CODES.COMPANY_PROFILE_READ,
      PERMISSION_CODES.USERS_READ,
      PERMISSION_CODES.USERS_INVITE,
      PERMISSION_CODES.BRANCHES_READ,
      PERMISSION_CODES.INTERNS_READ,
      PERMISSION_CODES.INTERNS_CREATE,
      PERMISSION_CODES.INTERNS_UPDATE,
      PERMISSION_CODES.EMPLOYEES_READ,
      PERMISSION_CODES.EMPLOYEES_CREATE,
      PERMISSION_CODES.ATTENDANCE_READ,
      PERMISSION_CODES.ATTENDANCE_CORRECT,
      PERMISSION_CODES.LEAVE_READ,
      PERMISSION_CODES.LEAVE_APPROVE,
      PERMISSION_CODES.REPORTS_READ,
    ],
  },
  {
    code: 'REGIONAL_ADMIN',
    name: 'Regional Admin',
    description: 'Oversee operations and reports across multiple assigned branches.',
    scopeType: RoleScopeType.ASSIGNED_BRANCHES,
    permissions: [
      PERMISSION_CODES.COMPANY_PROFILE_READ,
      PERMISSION_CODES.USERS_READ,
      PERMISSION_CODES.BRANCHES_READ,
      PERMISSION_CODES.INTERNS_READ,
      PERMISSION_CODES.EMPLOYEES_READ,
      PERMISSION_CODES.ATTENDANCE_READ,
      PERMISSION_CODES.LEAVE_READ,
      PERMISSION_CODES.PERFORMANCE_READ,
      PERMISSION_CODES.REPORTS_READ,
      PERMISSION_CODES.REPORTS_EXPORT,
    ],
  },
  {
    code: 'HR_ADMIN',
    name: 'HR Admin',
    description: 'Manage employees, leave policies, performance reviews, and HR reports.',
    scopeType: RoleScopeType.COMPANY,
    permissions: [
      PERMISSION_CODES.COMPANY_PROFILE_READ,
      PERMISSION_CODES.USERS_READ,
      PERMISSION_CODES.USERS_INVITE,
      PERMISSION_CODES.EMPLOYEES_READ,
      PERMISSION_CODES.EMPLOYEES_CREATE,
      PERMISSION_CODES.EMPLOYEES_UPDATE,
      PERMISSION_CODES.ATTENDANCE_READ,
      PERMISSION_CODES.ATTENDANCE_CORRECT,
      PERMISSION_CODES.LEAVE_READ,
      PERMISSION_CODES.LEAVE_APPROVE,
      PERMISSION_CODES.PERFORMANCE_READ,
      PERMISSION_CODES.PERFORMANCE_MANAGE,
      PERMISSION_CODES.REPORTS_READ,
      PERMISSION_CODES.REPORTS_EXPORT,
    ],
  },
  {
    code: 'SUPERVISOR',
    name: 'Supervisor',
    description: 'Review assigned intern activities, provide feedback, and evaluate interns.',
    scopeType: RoleScopeType.OWN,
    permissions: [
      PERMISSION_CODES.COMPANY_PROFILE_READ,
      PERMISSION_CODES.INTERNS_READ,
      PERMISSION_CODES.INTERNS_UPDATE,
      PERMISSION_CODES.INTERNS_EVALUATE,
      PERMISSION_CODES.ATTENDANCE_READ,
      PERMISSION_CODES.LEAVE_READ,
      PERMISSION_CODES.PERFORMANCE_READ,
    ],
  },
  {
    code: 'TECHNICAL_LEAD',
    name: 'Technical Lead',
    description: 'Review technical activities and objectives for assigned people.',
    scopeType: RoleScopeType.OWN,
    permissions: [
      PERMISSION_CODES.COMPANY_PROFILE_READ,
      PERMISSION_CODES.INTERNS_READ,
      PERMISSION_CODES.INTERNS_UPDATE,
      PERMISSION_CODES.INTERNS_EVALUATE,
      PERMISSION_CODES.PERFORMANCE_READ,
    ],
  },
  {
    code: 'MANAGEMENT_VIEWER',
    name: 'Management Viewer',
    description: 'Read-only access to dashboards and operational reports.',
    scopeType: RoleScopeType.COMPANY,
    permissions: [
      PERMISSION_CODES.COMPANY_PROFILE_READ,
      PERMISSION_CODES.BRANCHES_READ,
      PERMISSION_CODES.INTERNS_READ,
      PERMISSION_CODES.EMPLOYEES_READ,
      PERMISSION_CODES.ATTENDANCE_READ,
      PERMISSION_CODES.LEAVE_READ,
      PERMISSION_CODES.PERFORMANCE_READ,
      PERMISSION_CODES.REPORTS_READ,
    ],
  },
  {
    code: 'INTERN',
    name: 'Intern',
    description: 'Access own internship profile, attendance check-in, and daily activities.',
    scopeType: RoleScopeType.OWN,
    permissions: [
      PERMISSION_CODES.COMPANY_PROFILE_READ,
      PERMISSION_CODES.INTERNS_READ,
      PERMISSION_CODES.ATTENDANCE_READ,
      PERMISSION_CODES.ATTENDANCE_CHECKIN,
    ],
  },
  {
    code: 'EMPLOYEE',
    name: 'Employee',
    description: 'Access own employment profile, attendance, leave requests, and reviews.',
    scopeType: RoleScopeType.OWN,
    permissions: [
      PERMISSION_CODES.COMPANY_PROFILE_READ,
      PERMISSION_CODES.EMPLOYEES_READ,
      PERMISSION_CODES.ATTENDANCE_READ,
      PERMISSION_CODES.ATTENDANCE_CHECKIN,
      PERMISSION_CODES.LEAVE_READ,
      PERMISSION_CODES.LEAVE_REQUEST,
      PERMISSION_CODES.PERFORMANCE_READ,
    ],
  },
];

export async function seedRbacCatalog(prismaClient: PrismaClient): Promise<void> {
  const permissionIdByCode = new Map<string, string>();

  for (const perm of PERMISSION_CATALOG) {
    const record = await prismaClient.permission.upsert({
      where: { code: perm.code },
      update: {
        moduleCode: perm.moduleCode,
        description: perm.description,
        isPlatformOnly: perm.isPlatformOnly ?? false,
      },
      create: {
        code: perm.code,
        moduleCode: perm.moduleCode,
        description: perm.description,
        isPlatformOnly: perm.isPlatformOnly ?? false,
      },
    });
    permissionIdByCode.set(record.code, record.id);
  }

  for (const roleSeed of SYSTEM_ROLE_TEMPLATES) {
    let role = await prismaClient.role.findFirst({
      where: { companyId: null, code: roleSeed.code },
    });

    if (!role) {
      role = await prismaClient.role.create({
        data: {
          companyId: null,
          code: roleSeed.code,
          name: roleSeed.name,
          description: roleSeed.description,
          scopeType: roleSeed.scopeType,
          isSystem: true,
        },
      });
    } else {
      role = await prismaClient.role.update({
        where: { id: role.id },
        data: {
          name: roleSeed.name,
          description: roleSeed.description,
          scopeType: roleSeed.scopeType,
          isSystem: true,
        },
      });
    }

    await prismaClient.rolePermission.deleteMany({
      where: { roleId: role.id },
    });

    const permissionIds = roleSeed.permissions
      .map((code) => permissionIdByCode.get(code))
      .filter((id): id is string => Boolean(id));

    if (permissionIds.length > 0) {
      await prismaClient.rolePermission.createMany({
        data: permissionIds.map((permissionId) => ({
          roleId: role.id,
          permissionId,
        })),
        skipDuplicates: true,
      });
    }
  }
}
