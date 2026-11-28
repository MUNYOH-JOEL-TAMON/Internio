import type { PublicPlansCatalog } from '@internio/shared';

export function getPublicPlansCatalog(): PublicPlansCatalog {
  return {
    pricingStatus: 'configurable_by_platform',
    modules: [
      {
        moduleCode: 'INTERN_MANAGEMENT',
        name: 'Intern Management',
        tagline: 'End-to-end internship programmes from invitation to final evaluation.',
        purchasableIndependently: true,
        isOptionalCapability: false,
        pricingConfigured: false,
        priceSummary: 'Module subscription (configured by platform admin)',
        trialSummary: 'Includes configurable free trial upon company verification',
        highlights: [
          'Globally unique Intern ID & invitation onboarding',
          'Supervisor assignment & training objectives',
          'Daily activity reports with draft, review & revision history',
          'Configurable evaluation criteria & completion records',
        ],
      },
      {
        moduleCode: 'EMPLOYEE_MANAGEMENT',
        name: 'Employee Management',
        tagline: 'Ongoing workforce lifecycle, leave ledgers, and performance cycles.',
        purchasableIndependently: true,
        isOptionalCapability: false,
        pricingConfigured: false,
        priceSummary: 'Module subscription (configured by platform admin)',
        trialSummary: 'Includes configurable free trial upon company verification',
        highlights: [
          'Employment records, contracts, promotions & transfer history',
          'Configurable leave types, policies & auditable balance ledgers',
          'Structured performance review cycles & feedback',
          'Private document storage with signed access controls',
        ],
      },
      {
        moduleCode: 'BRANCH_MANAGEMENT',
        name: 'Branch Management',
        tagline: 'Optional multi-office administration, local timezones, and geofencing.',
        purchasableIndependently: false,
        isOptionalCapability: true,
        pricingConfigured: false,
        priceSummary: 'Included as an optional capability with company entitlements',
        trialSummary: 'Single-office companies can operate without creating branches',
        highlights: [
          'Scoped Branch Admin & Regional Admin access',
          'Multiple physical attendance locations per branch',
          'Branch-level IANA timezones & working schedule overrides',
          'Historical record preservation across branch transfers',
        ],
      },
    ],
  };
}
