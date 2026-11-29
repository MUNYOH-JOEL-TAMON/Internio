import { z } from 'zod';

export const PERMISSION_CODES = {
  COMPANY_PROFILE_READ: 'company.profile.read',
  COMPANY_SETTINGS_UPDATE: 'company.settings.update',
  USERS_READ: 'users.read',
  USERS_INVITE: 'users.invite',
  USERS_MANAGE: 'users.manage',
  ROLES_READ: 'roles.read',
  ROLES_MANAGE: 'roles.manage',
  ROLES_ASSIGN: 'roles.assign',
  BRANCHES_READ: 'branches.read',
  BRANCHES_MANAGE: 'branches.manage',
  INTERNS_READ: 'interns.read',
  INTERNS_CREATE: 'interns.create',
  INTERNS_UPDATE: 'interns.update',
  INTERNS_EVALUATE: 'interns.evaluate',
  EMPLOYEES_READ: 'employees.read',
  EMPLOYEES_CREATE: 'employees.create',
  EMPLOYEES_UPDATE: 'employees.update',
  ATTENDANCE_READ: 'attendance.read',
  ATTENDANCE_CHECKIN: 'attendance.checkin',
  ATTENDANCE_CORRECT: 'attendance.correct',
  LEAVE_READ: 'leave.read',
  LEAVE_REQUEST: 'leave.request',
  LEAVE_APPROVE: 'leave.approve',
  PERFORMANCE_READ: 'performance.read',
  PERFORMANCE_MANAGE: 'performance.manage',
  REPORTS_READ: 'reports.read',
  REPORTS_EXPORT: 'reports.export',
  SUBSCRIPTIONS_READ: 'subscriptions.read',
  SUBSCRIPTIONS_MANAGE: 'subscriptions.manage',
} as const;

export type PermissionCode = (typeof PERMISSION_CODES)[keyof typeof PERMISSION_CODES];

export const ROLE_SCOPE_TYPES = ['COMPANY', 'ASSIGNED_BRANCHES', 'OWN'] as const;
export type RoleScopeTypeDto = (typeof ROLE_SCOPE_TYPES)[number];

export const createCustomRoleSchema = z.object({
  name: z.string().trim().min(2, 'Role name is required').max(80),
  description: z.string().trim().max(240).optional(),
  scopeType: z.enum(['COMPANY', 'ASSIGNED_BRANCHES', 'OWN']).default('ASSIGNED_BRANCHES'),
  permissionCodes: z
    .array(z.string().trim().min(1))
    .min(1, 'At least one permission must be selected'),
});

export const updateRolePermissionsSchema = z.object({
  permissionCodes: z
    .array(z.string().trim().min(1))
    .min(1, 'At least one permission must be selected'),
});

export const assignMembershipRolesSchema = z.object({
  roleIds: z.array(z.string().uuid()).min(1, 'At least one role is required'),
  branchIds: z.array(z.string().uuid()).optional(),
});

export type CreateCustomRoleInput = z.infer<typeof createCustomRoleSchema>;
export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsSchema>;
export type AssignMembershipRolesInput = z.infer<typeof assignMembershipRolesSchema>;

export interface RoleSummaryDto {
  id: string;
  companyId: string | null;
  code: string;
  name: string;
  description: string | null;
  scopeType: RoleScopeTypeDto;
  isSystem: boolean;
  permissionCodes: string[];
}

export interface PermissionCatalogItemDto {
  code: string;
  moduleCode: string;
  description: string;
}

export interface EffectiveRbacContextDto {
  permissions: string[];
  roles: Array<{
    id: string;
    code: string;
    name: string;
    scopeType: RoleScopeTypeDto;
  }>;
  isCompanyWide: boolean;
  assignedBranchIds: string[];
}
