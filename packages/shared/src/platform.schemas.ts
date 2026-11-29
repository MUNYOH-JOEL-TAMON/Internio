import { z } from 'zod';
import type { ProductModuleCode } from './public-plans.js';

export const updateCompanyStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED']),
  reason: z.string().trim().min(3).max(240).optional(),
});

export const updateProductTrialPolicySchema = z.object({
  trialEnabled: z.boolean(),
  trialDays: z.coerce.number().int().min(1, 'Trial days must be at least 1').max(365),
});

export const createPlatformPlanSchema = z.object({
  productCode: z.enum(['INTERN_MANAGEMENT', 'EMPLOYEE_MANAGEMENT', 'BRANCH_MANAGEMENT']),
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Z0-9_]+$/, 'Plan code must be uppercase alphanumeric with underscores'),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).optional(),
  billingCycle: z.enum(['MONTHLY', 'ANNUAL']).default('MONTHLY'),
  priceMinor: z.coerce.number().int().min(0),
  currency: z.string().trim().length(3).default('XAF'),
  isPublic: z.boolean().default(true),
  isTrialDefault: z.boolean().default(false),
});

export type UpdateCompanyStatusInput = z.infer<typeof updateCompanyStatusSchema>;
export type UpdateProductTrialPolicyInput = z.infer<typeof updateProductTrialPolicySchema>;
export type CreatePlatformPlanInput = z.infer<typeof createPlatformPlanSchema>;

export interface PlatformStatsDto {
  totalCompanies: number;
  activeCompanies: number;
  suspendedCompanies: number;
  totalVerifiedUsers: number;
  trialingSubscriptions: number;
  activeSubscriptions: number;
  expiredSubscriptions: number;
  unreadPlatformNotifications: number;
}

export interface PlatformCompanySummaryDto {
  id: string;
  name: string;
  slug: string;
  status: string;
  defaultTimezone: string;
  memberCount: number;
  subscriptionStatuses: Array<{ productCode: string; status: string }>;
  verifiedAt: string | null;
  createdAt: string;
}

export interface PlatformProductDto {
  id: string;
  code: ProductModuleCode;
  name: string;
  description: string;
  trialEnabled: boolean;
  trialDays: number;
  isActive: boolean;
  plans: Array<{
    id: string;
    code: string;
    name: string;
    billingCycle: 'MONTHLY' | 'ANNUAL';
    priceMinor: number;
    currency: string;
    isTrialDefault: boolean;
  }>;
}

export interface AuditLogEntryDto {
  id: string;
  actorUserId: string | null;
  companyId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  beforeState: unknown;
  afterState: unknown;
  createdAt: string;
}

export interface PlatformNotificationDto {
  id: string;
  companyId: string | null;
  type: string;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
}
