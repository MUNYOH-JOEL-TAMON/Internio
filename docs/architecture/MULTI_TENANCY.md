# Internio Multi-Tenancy & Isolation Architecture

## Isolation Model

- **Shared Database, Tenant-Scoped Rows:** All company-owned tables include `company_id` (`UUID`).
- **Composite Branch Constraint:** `branches` defines `@@unique([id, companyId])` so branch-scoped child records can enforce composite foreign keys `(branch_id, company_id)` and prevent cross-tenant branch associations at the database level.
- **Authoritative Server-Side Context (`resolveTenantContext`):**
  1. Authenticates the user (`req.auth`).
  2. Resolves target `companyId` from `X-Company-Id` header, session `active_company_id`, or sole active membership.
  3. Verifies an `ACTIVE` `company_memberships` record and `ACTIVE` `companies` status in PostgreSQL.
  4. Rejects unauthorized or tampered company context with `403 TENANT_SCOPE_VIOLATION`.
