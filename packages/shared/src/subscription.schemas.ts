import { z } from 'zod';
import type { ProductModuleCode } from './public-plans.js';

export const changeModulePlanSchema = z.object({
  planId: z.string().uuid('Valid plan ID is required'),
});

export type ChangeModulePlanInput = z.infer<typeof changeModulePlanSchema>;

export type SubscriptionStatusDto =
  | 'TRIALING'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'SUSPENDED';

export interface PlanFeatureDto {
  featureKey: string;
  isEnabled: boolean;
  limitValue: number | null;
}

export interface PlanSummaryDto {
  id: string;
  productCode: ProductModuleCode;
  productName: string;
  code: string;
  name: string;
  description: string | null;
  billingCycle: 'MONTHLY' | 'ANNUAL';
  priceMinor: number;
  currency: string;
  isTrialDefault: boolean;
  features: PlanFeatureDto[];
}

export interface CompanySubscriptionSummaryDto {
  id: string;
  productCode: ProductModuleCode;
  productName: string;
  planId: string;
  planCode: string;
  planName: string;
  status: SubscriptionStatusDto;
  trialStartsAt: string | null;
  trialEndsAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  features: PlanFeatureDto[];
  usage: Array<{ metricKey: string; currentCount: number }>;
}
