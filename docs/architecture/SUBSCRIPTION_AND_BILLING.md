# Internio Subscription & Billing Architecture

## Independently Purchasable Modules

- **Core Modules:** `INTERN_MANAGEMENT` and `EMPLOYEE_MANAGEMENT` are licensed and tracked independently in `company_subscriptions`. Upgrading, cancelling, or expiring one module never mutates the other.
- **Optional Capability:** `BRANCH_MANAGEMENT` shares company-level entitlements and configurable branch-count limits (`max_branches`).

## Configurable Trials & Enforcement

- Trial eligibility and duration (`trial_enabled`, `trial_days`, `is_trial_default` plan) are stored in PostgreSQL (`products`, `subscription_plans`, `plan_features`) rather than hardcoded.
- Upon company email verification (`POST /api/v1/auth/verify-email`), `activateInitialTrialsForCompany` provisions `TRIALING` subscriptions and logs `TRIAL_STARTED` in `subscription_events`.
- `enforceEntitlement(productCode, options)` validates active/trialing status, feature flags, and usage limits (`USAGE_LIMIT_REACHED`) on the backend.
- **Data Preservation:** Expired trials block restricted operational writes (`403 MODULE_NOT_ACTIVE`) while keeping historical records and `/api/v1/subscriptions/*` upgrade routes accessible.
