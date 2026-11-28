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
