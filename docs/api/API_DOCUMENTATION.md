# Internio API Documentation

Base prefix: `/api/v1`

All responses follow the canonical JSON envelopes:

- **Success:** `{ "success": true, "message": "...", "data": ... }`
- **Error:** `{ "success": false, "message": "...", "code": "ERROR_CODE", "errors": [] }`

## Public & System Endpoints

| Method | Path                   | Auth   | Description                                                                                             |
| :----- | :--------------------- | :----- | :------------------------------------------------------------------------------------------------------ |
| `GET`  | `/api/v1/health`       | Public | Returns API status, environment, UTC timestamp, and PostgreSQL connectivity state.                      |
| `GET`  | `/api/v1/public/plans` | Public | Returns non-sensitive module catalog (`INTERN_MANAGEMENT`, `EMPLOYEE_MANAGEMENT`, `BRANCH_MANAGEMENT`). |

## Authentication & Onboarding Endpoints

| Method | Path                               | Auth                  | Description                                                                                                |
| :----- | :--------------------------------- | :-------------------- | :--------------------------------------------------------------------------------------------------------- |
| `POST` | `/api/v1/auth/register-company`    | Public (Rate-limited) | Creates user, company (`PENDING_VERIFICATION`), owner membership, and single-use email verification token. |
| `POST` | `/api/v1/auth/verify-email`        | Public (Rate-limited) | Consumes verification token, activates company, notifies Central Admin.                                    |
| `POST` | `/api/v1/auth/resend-verification` | Public (Rate-limited) | Issues a fresh verification link for pending companies without leaking account status.                     |
| `POST` | `/api/v1/auth/login`               | Public (Rate-limited) | Authenticates via email or Intern ID; issues JWT access token + `HttpOnly` refresh cookie.                 |
| `POST` | `/api/v1/auth/refresh`             | Refresh Cookie        | Rotates refresh token and detects token reuse (revokes session family on replay).                          |
| `POST` | `/api/v1/auth/logout`              | Refresh Cookie        | Revokes current refresh session and clears cookie.                                                         |
| `POST` | `/api/v1/auth/forgot-password`     | Public (Rate-limited) | Sends single-use password reset link (generic response).                                                   |
| `POST` | `/api/v1/auth/reset-password`      | Public (Rate-limited) | Consumes reset token, updates password hash, and revokes all active sessions.                              |
| `POST` | `/api/v1/auth/activate`            | Public (Rate-limited) | Consumes invitation token, sets password, and activates user & invited memberships.                        |
| `GET`  | `/api/v1/auth/me`                  | Bearer JWT            | Returns authenticated user summary, active memberships, and active company ID.                             |
| `GET`  | `/api/v1/auth/workspaces`          | Bearer JWT            | Lists active company workspaces for the authenticated user.                                                |
| `POST` | `/api/v1/auth/switch-workspace`    | Bearer JWT            | Validates membership and persists `active_company_id` on the active session.                               |

## Company Endpoints (Tenant-Scoped)

| Method  | Path                        | Auth                                            | Description                                                                       |
| :------ | :-------------------------- | :---------------------------------------------- | :-------------------------------------------------------------------------------- |
| `GET`   | `/api/v1/companies/current` | Bearer JWT + Tenant                             | Returns the active company profile (`name`, `slug`, `status`, `defaultTimezone`). |
| `PATCH` | `/api/v1/companies/current` | Bearer JWT + Tenant + `company.settings.update` | Updates company name or IANA timezone.                                            |

## RBAC & Role Assignment Endpoints

| Method  | Path                            | Auth                                 | Description                                                                             |
| :------ | :------------------------------ | :----------------------------------- | :-------------------------------------------------------------------------------------- |
| `GET`   | `/api/v1/roles/me`              | Bearer JWT + Tenant                  | Returns effective permissions, assigned roles, and branch scope for the active company. |
| `GET`   | `/api/v1/roles`                 | Bearer JWT + Tenant + `roles.read`   | Lists system role templates, custom company roles, and assignable permissions.          |
| `POST`  | `/api/v1/roles`                 | Bearer JWT + Tenant + `roles.manage` | Creates a custom company role from company-safe permissions.                            |
| `PATCH` | `/api/v1/roles/:id/permissions` | Bearer JWT + Tenant + `roles.manage` | Updates permissions for a custom role owned by the active company.                      |
| `POST`  | `/api/v1/memberships/:id/roles` | Bearer JWT + Tenant + `roles.assign` | Assigns roles and optional branch scope to a company membership.                        |

## Subscription & Entitlement Endpoints

| Method  | Path                                | Auth                                         | Description                                                                          |
| :------ | :---------------------------------- | :------------------------------------------- | :----------------------------------------------------------------------------------- |
| `GET`   | `/api/v1/subscriptions/current`     | Bearer JWT + Tenant + `subscriptions.read`   | Lists the company's module subscriptions, trial dates, features, and usage counters. |
| `GET`   | `/api/v1/subscriptions/plans`       | Bearer JWT + Tenant + `subscriptions.read`   | Lists active plans and feature limits per product module.                            |
| `PATCH` | `/api/v1/subscriptions/:moduleCode` | Bearer JWT + Tenant + `subscriptions.manage` | Activates or updates the plan for one module independently.                          |

## Subscription & Entitlement Endpoints

| Method  | Path                                | Auth                                         | Description                                                                          |
| :------ | :---------------------------------- | :------------------------------------------- | :----------------------------------------------------------------------------------- |
| `GET`   | `/api/v1/subscriptions/current`     | Bearer JWT + Tenant + `subscriptions.read`   | Lists the company's module subscriptions, trial dates, features, and usage counters. |
| `GET`   | `/api/v1/subscriptions/plans`       | Bearer JWT + Tenant + `subscriptions.read`   | Lists active plans and feature limits per product module.                            |
| `PATCH` | `/api/v1/subscriptions/:moduleCode` | Bearer JWT + Tenant + `subscriptions.manage` | Activates or updates the plan for one module independently.                          |

## Central Admin Endpoints (Platform-Scoped)

| Method  | Path                                           | Auth                        | Description                                                                 |
| :------ | :--------------------------------------------- | :-------------------------- | :-------------------------------------------------------------------------- |
| `GET`   | `/api/v1/platform/stats`                       | Bearer JWT + Platform Admin | Returns platform-wide company, user, subscription, and notification counts. |
| `GET`   | `/api/v1/platform/companies`                   | Bearer JWT + Platform Admin | Paginated list of registered companies and module statuses.                 |
| `PATCH` | `/api/v1/platform/companies/:id/status`        | Bearer JWT + Platform Admin | Suspends or reactivates a company while preserving historical records.      |
| `GET`   | `/api/v1/platform/products`                    | Bearer JWT + Platform Admin | Lists products, trial configurations, and plans.                            |
| `PATCH` | `/api/v1/platform/products/:code/trial-policy` | Bearer JWT + Platform Admin | Updates configurable trial eligibility and duration for a product.          |
| `POST`  | `/api/v1/platform/plans`                       | Bearer JWT + Platform Admin | Creates a new subscription plan under a product.                            |
| `GET`   | `/api/v1/platform/audit-logs`                  | Bearer JWT + Platform Admin | Paginated append-only audit log viewer.                                     |
| `GET`   | `/api/v1/platform/notifications`               | Bearer JWT + Platform Admin | Lists platform-level administrative notifications.                          |

## Central Admin Endpoints (Platform-Scoped)

| Method  | Path                                           | Auth                        | Description                                                                 |
| :------ | :--------------------------------------------- | :-------------------------- | :-------------------------------------------------------------------------- |
| `GET`   | `/api/v1/platform/stats`                       | Bearer JWT + Platform Admin | Returns platform-wide company, user, subscription, and notification counts. |
| `GET`   | `/api/v1/platform/companies`                   | Bearer JWT + Platform Admin | Paginated list of registered companies and module statuses.                 |
| `PATCH` | `/api/v1/platform/companies/:id/status`        | Bearer JWT + Platform Admin | Suspends or reactivates a company while preserving historical records.      |
| `GET`   | `/api/v1/platform/products`                    | Bearer JWT + Platform Admin | Lists products, trial configurations, and plans.                            |
| `PATCH` | `/api/v1/platform/products/:code/trial-policy` | Bearer JWT + Platform Admin | Updates configurable trial eligibility and duration for a product.          |
| `POST`  | `/api/v1/platform/plans`                       | Bearer JWT + Platform Admin | Creates a new subscription plan under a product.                            |
| `GET`   | `/api/v1/platform/audit-logs`                  | Bearer JWT + Platform Admin | Paginated append-only audit log viewer.                                     |
| `GET`   | `/api/v1/platform/notifications`               | Bearer JWT + Platform Admin | Lists platform-level administrative notifications.                          |

## Company Administration & Membership Endpoints (Phase 2)

| Method  | Path                                               | Auth                                         | Description                                                                                  |
| :------ | :------------------------------------------------- | :------------------------------------------- | :------------------------------------------------------------------------------------------- |
| `GET`   | `/api/v1/companies/current/notifications`          | Bearer JWT + Tenant + `company.profile.read` | Lists workspace notifications for the company/user.                                          |
| `PATCH` | `/api/v1/companies/current/notifications/:id/read` | Bearer JWT + Tenant + `company.profile.read` | Marks a workspace notification as read.                                                      |
| `GET`   | `/api/v1/memberships`                              | Bearer JWT + Tenant + `users.read`           | Paginated list of company members, roles, and branch assignments.                            |
| `POST`  | `/api/v1/memberships/invite`                       | Bearer JWT + Tenant + `users.invite`         | Invites a new or existing global user into the company with roles and optional branch scope. |
| `PATCH` | `/api/v1/memberships/:id/status`                   | Bearer JWT + Tenant + `users.manage`         | Activates, suspends, or deactivates a non-owner company membership.                          |

## Company Administration & Membership Endpoints (Phase 2)

| Method  | Path                                               | Auth                                         | Description                                                                                  |
| :------ | :------------------------------------------------- | :------------------------------------------- | :------------------------------------------------------------------------------------------- |
| `GET`   | `/api/v1/companies/current/notifications`          | Bearer JWT + Tenant + `company.profile.read` | Lists workspace notifications for the company/user.                                          |
| `PATCH` | `/api/v1/companies/current/notifications/:id/read` | Bearer JWT + Tenant + `company.profile.read` | Marks a workspace notification as read.                                                      |
| `GET`   | `/api/v1/memberships`                              | Bearer JWT + Tenant + `users.read`           | Paginated list of company members, roles, and branch assignments.                            |
| `POST`  | `/api/v1/memberships/invite`                       | Bearer JWT + Tenant + `users.invite`         | Invites a new or existing global user into the company with roles and optional branch scope. |
| `PATCH` | `/api/v1/memberships/:id/status`                   | Bearer JWT + Tenant + `users.manage`         | Activates, suspends, or deactivates a non-owner company membership.                          |

## Branch & Physical Location Endpoints (Phase 2)

| Method  | Path                                               | Auth                                                          | Description                                                             |
| :------ | :------------------------------------------------- | :------------------------------------------------------------ | :---------------------------------------------------------------------- |
| `GET`   | `/api/v1/branches`                                 | Bearer JWT + Tenant + `branches.read`                         | Lists branches (company-wide or scoped to `assignedBranchIds`).         |
| `POST`  | `/api/v1/branches`                                 | Bearer JWT + Tenant + `branches.manage` + `BRANCH_MANAGEMENT` | Creates a branch within plan `max_branches` limits.                     |
| `GET`   | `/api/v1/branches/:branchId`                       | Bearer JWT + Tenant + `branches.read`                         | Retrieves one branch (enforces `BRANCH_SCOPE_VIOLATION` if unassigned). |
| `PATCH` | `/api/v1/branches/:branchId`                       | Bearer JWT + Tenant + `branches.manage`                       | Updates branch settings, timezone, or status (`ACTIVE`/`DEACTIVATED`).  |
| `GET`   | `/api/v1/branches/:branchId/dashboard`             | Bearer JWT + Tenant + `branches.read`                         | Returns branch overview, locations, and branch-local date/time.         |
| `GET`   | `/api/v1/branches/:branchId/locations`             | Bearer JWT + Tenant + `branches.read`                         | Lists physical geofence locations for the branch.                       |
| `POST`  | `/api/v1/branches/:branchId/locations`             | Bearer JWT + Tenant + `branches.manage`                       | Creates a physical geofence location under the branch.                  |
| `PATCH` | `/api/v1/branches/:branchId/locations/:locationId` | Bearer JWT + Tenant + `branches.manage`                       | Updates location coordinates, radius, or active status.                 |

## Branch & Physical Location Endpoints (Phase 2)

| Method  | Path                                               | Auth                                                          | Description                                                             |
| :------ | :------------------------------------------------- | :------------------------------------------------------------ | :---------------------------------------------------------------------- |
| `GET`   | `/api/v1/branches`                                 | Bearer JWT + Tenant + `branches.read`                         | Lists branches (company-wide or scoped to `assignedBranchIds`).         |
| `POST`  | `/api/v1/branches`                                 | Bearer JWT + Tenant + `branches.manage` + `BRANCH_MANAGEMENT` | Creates a branch within plan `max_branches` limits.                     |
| `GET`   | `/api/v1/branches/:branchId`                       | Bearer JWT + Tenant + `branches.read`                         | Retrieves one branch (enforces `BRANCH_SCOPE_VIOLATION` if unassigned). |
| `PATCH` | `/api/v1/branches/:branchId`                       | Bearer JWT + Tenant + `branches.manage`                       | Updates branch settings, timezone, or status (`ACTIVE`/`DEACTIVATED`).  |
| `GET`   | `/api/v1/branches/:branchId/dashboard`             | Bearer JWT + Tenant + `branches.read`                         | Returns branch overview, locations, and branch-local date/time.         |
| `GET`   | `/api/v1/branches/:branchId/locations`             | Bearer JWT + Tenant + `branches.read`                         | Lists physical geofence locations for the branch.                       |
| `POST`  | `/api/v1/branches/:branchId/locations`             | Bearer JWT + Tenant + `branches.manage`                       | Creates a physical geofence location under the branch.                  |
| `PATCH` | `/api/v1/branches/:branchId/locations/:locationId` | Bearer JWT + Tenant + `branches.manage`                       | Updates location coordinates, radius, or active status.                 |

## Intern Management Endpoints (Phase 3)

| Method | Path                                                    | Auth                                                           | Description                                                                                  |
| :----- | :------------------------------------------------------ | :------------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| `GET`  | `/api/v1/interns`                                       | Bearer JWT + Tenant + `interns.read`                           | Lists interns scoped by company, assigned branches, supervisor, or own record.               |
| `POST` | `/api/v1/interns`                                       | Bearer JWT + Tenant + `interns.create` + `INTERN_MANAGEMENT`   | Registers an intern with globally unique Intern ID, internship record, and invitation email. |
| `POST` | `/api/v1/interns/internships/:internshipId/extend`      | Bearer JWT + Tenant + `interns.update` + `INTERN_MANAGEMENT`   | Extends expected end date (`EXTENDED`).                                                      |
| `POST` | `/api/v1/interns/internships/:internshipId/complete`    | Bearer JWT + Tenant + `interns.update` + `INTERN_MANAGEMENT`   | Marks internship `COMPLETED` and preserves historical records.                               |
| `POST` | `/api/v1/interns/internships/:internshipId/terminate`   | Bearer JWT + Tenant + `interns.update` + `INTERN_MANAGEMENT`   | Marks internship `TERMINATED` with audit reason.                                             |
| `GET`  | `/api/v1/interns/internships/:internshipId/activities`  | Bearer JWT + Tenant + `interns.read`                           | Lists daily activity reports and review history.                                             |
| `POST` | `/api/v1/interns/internships/:internshipId/activities`  | Bearer JWT + Tenant + `INTERN_MANAGEMENT`                      | Creates a draft or submitted daily activity report (own intern only).                        |
| `POST` | `/api/v1/interns/activities/:activityId/submit`         | Bearer JWT + Tenant + `INTERN_MANAGEMENT`                      | Submits or resubmits a daily activity report.                                                |
| `POST` | `/api/v1/interns/activities/:activityId/review`         | Bearer JWT + Tenant + `interns.update` + `INTERN_MANAGEMENT`   | Records supervisor review (`APPROVED` / `REJECTED` / `REVISION_REQUESTED`).                  |
| `GET`  | `/api/v1/interns/internships/:internshipId/evaluations` | Bearer JWT + Tenant + `interns.read`                           | Lists internship evaluations.                                                                |
| `POST` | `/api/v1/interns/internships/:internshipId/evaluations` | Bearer JWT + Tenant + `interns.evaluate` + `INTERN_MANAGEMENT` | Records configurable criteria-based intern evaluation.                                       |

## Intern Management Endpoints (Phase 3)

| Method | Path                                                    | Auth                                                           | Description                                                                                  |
| :----- | :------------------------------------------------------ | :------------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| `GET`  | `/api/v1/interns`                                       | Bearer JWT + Tenant + `interns.read`                           | Lists interns scoped by company, assigned branches, supervisor, or own record.               |
| `POST` | `/api/v1/interns`                                       | Bearer JWT + Tenant + `interns.create` + `INTERN_MANAGEMENT`   | Registers an intern with globally unique Intern ID, internship record, and invitation email. |
| `POST` | `/api/v1/interns/internships/:internshipId/extend`      | Bearer JWT + Tenant + `interns.update` + `INTERN_MANAGEMENT`   | Extends expected end date (`EXTENDED`).                                                      |
| `POST` | `/api/v1/interns/internships/:internshipId/complete`    | Bearer JWT + Tenant + `interns.update` + `INTERN_MANAGEMENT`   | Marks internship `COMPLETED` and preserves historical records.                               |
| `POST` | `/api/v1/interns/internships/:internshipId/terminate`   | Bearer JWT + Tenant + `interns.update` + `INTERN_MANAGEMENT`   | Marks internship `TERMINATED` with audit reason.                                             |
| `GET`  | `/api/v1/interns/internships/:internshipId/activities`  | Bearer JWT + Tenant + `interns.read`                           | Lists daily activity reports and review history.                                             |
| `POST` | `/api/v1/interns/internships/:internshipId/activities`  | Bearer JWT + Tenant + `INTERN_MANAGEMENT`                      | Creates a draft or submitted daily activity report (own intern only).                        |
| `POST` | `/api/v1/interns/activities/:activityId/submit`         | Bearer JWT + Tenant + `INTERN_MANAGEMENT`                      | Submits or resubmits a daily activity report.                                                |
| `POST` | `/api/v1/interns/activities/:activityId/review`         | Bearer JWT + Tenant + `interns.update` + `INTERN_MANAGEMENT`   | Records supervisor review (`APPROVED` / `REJECTED` / `REVISION_REQUESTED`).                  |
| `GET`  | `/api/v1/interns/internships/:internshipId/evaluations` | Bearer JWT + Tenant + `interns.read`                           | Lists internship evaluations.                                                                |
| `POST` | `/api/v1/interns/internships/:internshipId/evaluations` | Bearer JWT + Tenant + `interns.evaluate` + `INTERN_MANAGEMENT` | Records configurable criteria-based intern evaluation.                                       |

## Attendance & Employee Management Endpoints (Phase 4)

| Method | Path                                                    | Auth                                                               | Description                                                                                                            |
| :----- | :------------------------------------------------------ | :----------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/v1/attendance`                                    | Bearer JWT + Tenant + `attendance.read`                            | Lists branch-local attendance sessions scoped by tenant, branch, supervisor/manager, or self.                          |
| `POST` | `/api/v1/attendance/check-in`                           | Bearer JWT + Tenant + `attendance.checkin` + module entitlement    | Performs Haversine geofence check-in (accuracy/freshness verified) for an Intern or Employee.                          |
| `POST` | `/api/v1/attendance/check-out`                          | Bearer JWT + Tenant + `attendance.checkin`                         | Closes active open attendance session for the branch-local date.                                                       |
| `POST` | `/api/v1/attendance/:id/correction`                     | Bearer JWT + Tenant + `attendance.correct`                         | Applies audited manual attendance correction storing previous values and reason.                                       |
| `GET`  | `/api/v1/employees`                                     | Bearer JWT + Tenant + `employees.read`                             | Lists employees scoped by company, assigned branches, manager, or self.                                                |
| `POST` | `/api/v1/employees`                                     | Bearer JWT + Tenant + `employees.create` + `EMPLOYEE_MANAGEMENT`   | Onboards an employee (`EMP-...`), creates `EmploymentHistory`, updates `active_employees` usage, and sends invitation. |
| `POST` | `/api/v1/employees/:employeeId/transfer`                | Bearer JWT + Tenant + `employees.update` + `EMPLOYEE_MANAGEMENT`   | Transfers/promotes an employee while preserving historical attendance records and appending `EmploymentHistory`.       |
| `GET`  | `/api/v1/employees/leave-types`                         | Bearer JWT + Tenant + `leave.read`                                 | Lists configured tenant leave types.                                                                                   |
| `POST` | `/api/v1/employees/leave-types`                         | Bearer JWT + Tenant + `employees.update` + `EMPLOYEE_MANAGEMENT`   | Creates a configurable leave type.                                                                                     |
| `GET`  | `/api/v1/employees/leave-requests`                      | Bearer JWT + Tenant + `leave.read`                                 | Lists employee leave requests scoped by role.                                                                          |
| `POST` | `/api/v1/employees/leave-requests`                      | Bearer JWT + Tenant + `leave.request` + `EMPLOYEE_MANAGEMENT`      | Submits an employee leave request.                                                                                     |
| `POST` | `/api/v1/employees/leave-requests/:id/approve`          | Bearer JWT + Tenant + `leave.approve` + `EMPLOYEE_MANAGEMENT`      | Idempotently approves a pending leave request, deducting `LeaveBalance` and appending `LeaveBalanceTransaction`.       |
| `POST` | `/api/v1/employees/performance-cycles`                  | Bearer JWT + Tenant + `performance.manage` + `EMPLOYEE_MANAGEMENT` | Creates a configurable weighted performance review cycle.                                                              |
| `POST` | `/api/v1/employees/performance-cycles/:cycleId/reviews` | Bearer JWT + Tenant + `performance.manage` + `EMPLOYEE_MANAGEMENT` | Records a scored employee performance review within a cycle.                                                           |

## Reporting, Exports, Notifications & Background Jobs (Phase 5)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/reports/overview` | Bearer JWT + Tenant + `reports.read` | Consolidated workforce overview, daily attendance series, and branch comparisons. |
| `GET` | `/api/v1/reports/attendance` | Bearer JWT + Tenant + `reports.read` | Timezone-aware & branch-scoped attendance report. |
| `GET` | `/api/v1/reports/interns` | Bearer JWT + Tenant + `reports.read` | Active/completed internships, activities, and evaluations report. |
| `GET` | `/api/v1/reports/employees` | Bearer JWT + Tenant + `reports.read` | Employee headcount, status, leave, and review metrics report. |
| `GET` | `/api/v1/reports/leave` | Bearer JWT + Tenant + `reports.read` | Leave utilization report grouped by leave type. |
| `GET` | `/api/v1/reports/performance` | Bearer JWT + Tenant + `reports.read` | Performance review scores report across cycles. |
| `GET` | `/api/v1/reports/export` | Bearer JWT + Tenant + `reports.export` | Streams binary `.pdf` (`PDFKit`) or `.xlsx` (`ExcelJS`) export and logs history/audit. |
| `GET` | `/api/v1/reports/exports` | Bearer JWT + Tenant + `reports.read` | Lists past report exports for the active company. |
| `GET` | `/api/v1/notifications` | Bearer JWT + Tenant | Lists user notifications and unread count in the active workspace. |
| `PATCH` | `/api/v1/notifications/:id/read` | Bearer JWT + Tenant | Marks a single notification as read. |
| `POST` | `/api/v1/notifications/read-all` | Bearer JWT + Tenant | Marks all unread workspace notifications as read. |
| `GET` | `/api/v1/notifications/preferences` | Bearer JWT + Tenant | Retrieves user in-app/email notification preferences and muted categories. |
| `PATCH` | `/api/v1/notifications/preferences` | Bearer JWT + Tenant | Updates user notification preferences. |
| `GET` | `/api/v1/platform/jobs` | Bearer JWT + Platform Admin | Lists durable background queue jobs (`PENDING`, `FAILED`, `DEAD_LETTER`, `COMPLETED`). |
| `POST` | `/api/v1/platform/jobs/run` | Bearer JWT + Platform Admin | Enqueues scheduled reminder jobs and processes due queue items. |
| `POST` | `/api/v1/platform/jobs/:id/retry` | Bearer JWT + Platform Admin | Requeues a failed or dead-lettered background job. |

## Attendance & Employee Management Endpoints (Phase 4)

| Method | Path                                                    | Auth                                                               | Description                                                                                                            |
| :----- | :------------------------------------------------------ | :----------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/v1/attendance`                                    | Bearer JWT + Tenant + `attendance.read`                            | Lists branch-local attendance sessions scoped by tenant, branch, supervisor/manager, or self.                          |
| `POST` | `/api/v1/attendance/check-in`                           | Bearer JWT + Tenant + `attendance.checkin` + module entitlement    | Performs Haversine geofence check-in (accuracy/freshness verified) for an Intern or Employee.                          |
| `POST` | `/api/v1/attendance/check-out`                          | Bearer JWT + Tenant + `attendance.checkin`                         | Closes active open attendance session for the branch-local date.                                                       |
| `POST` | `/api/v1/attendance/:id/correction`                     | Bearer JWT + Tenant + `attendance.correct`                         | Applies audited manual attendance correction storing previous values and reason.                                       |
| `GET`  | `/api/v1/employees`                                     | Bearer JWT + Tenant + `employees.read`                             | Lists employees scoped by company, assigned branches, manager, or self.                                                |
| `POST` | `/api/v1/employees`                                     | Bearer JWT + Tenant + `employees.create` + `EMPLOYEE_MANAGEMENT`   | Onboards an employee (`EMP-...`), creates `EmploymentHistory`, updates `active_employees` usage, and sends invitation. |
| `POST` | `/api/v1/employees/:employeeId/transfer`                | Bearer JWT + Tenant + `employees.update` + `EMPLOYEE_MANAGEMENT`   | Transfers/promotes an employee while preserving historical attendance records and appending `EmploymentHistory`.       |
| `GET`  | `/api/v1/employees/leave-types`                         | Bearer JWT + Tenant + `leave.read`                                 | Lists configured tenant leave types.                                                                                   |
| `POST` | `/api/v1/employees/leave-types`                         | Bearer JWT + Tenant + `employees.update` + `EMPLOYEE_MANAGEMENT`   | Creates a configurable leave type.                                                                                     |
| `GET`  | `/api/v1/employees/leave-requests`                      | Bearer JWT + Tenant + `leave.read`                                 | Lists employee leave requests scoped by role.                                                                          |
| `POST` | `/api/v1/employees/leave-requests`                      | Bearer JWT + Tenant + `leave.request` + `EMPLOYEE_MANAGEMENT`      | Submits an employee leave request.                                                                                     |
| `POST` | `/api/v1/employees/leave-requests/:id/approve`          | Bearer JWT + Tenant + `leave.approve` + `EMPLOYEE_MANAGEMENT`      | Idempotently approves a pending leave request, deducting `LeaveBalance` and appending `LeaveBalanceTransaction`.       |
| `POST` | `/api/v1/employees/performance-cycles`                  | Bearer JWT + Tenant + `performance.manage` + `EMPLOYEE_MANAGEMENT` | Creates a configurable weighted performance review cycle.                                                              |
| `POST` | `/api/v1/employees/performance-cycles/:cycleId/reviews` | Bearer JWT + Tenant + `performance.manage` + `EMPLOYEE_MANAGEMENT` | Records a scored employee performance review within a cycle.                                                           |

## Reporting, Exports, Notifications & Background Jobs (Phase 5)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/reports/overview` | Bearer JWT + Tenant + `reports.read` | Consolidated workforce overview, daily attendance series, and branch comparisons. |
| `GET` | `/api/v1/reports/attendance` | Bearer JWT + Tenant + `reports.read` | Timezone-aware & branch-scoped attendance report. |
| `GET` | `/api/v1/reports/interns` | Bearer JWT + Tenant + `reports.read` | Active/completed internships, activities, and evaluations report. |
| `GET` | `/api/v1/reports/employees` | Bearer JWT + Tenant + `reports.read` | Employee headcount, status, leave, and review metrics report. |
| `GET` | `/api/v1/reports/leave` | Bearer JWT + Tenant + `reports.read` | Leave utilization report grouped by leave type. |
| `GET` | `/api/v1/reports/performance` | Bearer JWT + Tenant + `reports.read` | Performance review scores report across cycles. |
| `GET` | `/api/v1/reports/export` | Bearer JWT + Tenant + `reports.export` | Streams binary `.pdf` (`PDFKit`) or `.xlsx` (`ExcelJS`) export and logs history/audit. |
| `GET` | `/api/v1/reports/exports` | Bearer JWT + Tenant + `reports.read` | Lists past report exports for the active company. |
| `GET` | `/api/v1/notifications` | Bearer JWT + Tenant | Lists user notifications and unread count in the active workspace. |
| `PATCH` | `/api/v1/notifications/:id/read` | Bearer JWT + Tenant | Marks a single notification as read. |
| `POST` | `/api/v1/notifications/read-all` | Bearer JWT + Tenant | Marks all unread workspace notifications as read. |
| `GET` | `/api/v1/notifications/preferences` | Bearer JWT + Tenant | Retrieves user in-app/email notification preferences and muted categories. |
| `PATCH` | `/api/v1/notifications/preferences` | Bearer JWT + Tenant | Updates user notification preferences. |
| `GET` | `/api/v1/platform/jobs` | Bearer JWT + Platform Admin | Lists durable background queue jobs (`PENDING`, `FAILED`, `DEAD_LETTER`, `COMPLETED`). |
| `POST` | `/api/v1/platform/jobs/run` | Bearer JWT + Platform Admin | Enqueues scheduled reminder jobs and processes due queue items. |
| `POST` | `/api/v1/platform/jobs/:id/retry` | Bearer JWT + Platform Admin | Requeues a failed or dead-lettered background job. |
