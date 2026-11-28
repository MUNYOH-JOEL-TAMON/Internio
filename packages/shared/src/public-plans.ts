export type ProductModuleCode =
  | 'INTERN_MANAGEMENT'
  | 'EMPLOYEE_MANAGEMENT'
  | 'BRANCH_MANAGEMENT';

export interface PublicPlanSummary {
  moduleCode: ProductModuleCode;
  name: string;
  tagline: string;
  purchasableIndependently: boolean;
  isOptionalCapability: boolean;
  pricingConfigured: boolean;
  priceSummary: string;
  trialSummary: string;
  highlights: string[];
}

export interface PublicPlansCatalog {
  pricingStatus: 'configurable_by_platform' | 'active';
  modules: PublicPlanSummary[];
}
